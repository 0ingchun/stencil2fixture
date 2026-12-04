import test from 'node:test';
import assert from 'node:assert/strict';
import {zipSync,strToU8} from 'fflate';
import {parseCam,parseGerber,candidates,autoSelect} from '../src/parsers.js';
import {importFiles} from '../src/importer.js';
import {bounds,roleOf} from '../src/contours.js';
import {fileAccept,isManufacturingFile} from '../src/file-types.js';
const header='%FSLAX36Y36*%%MOMM*%%ADD10C,0.1*%D10*';
const rect=(x,y,w,h)=>[[x,y],[x+w,y],[x+w,y+h],[x,y+h],[x,y]].map((p,i)=>`X${p[0]*1e6}Y${p[1]*1e6}D0${i?1:2}*`).join('');
const gerber=(x,y,w,h)=>header+rect(x,y,w,h)+'M02*';
const file=(name,s)=>({name,data:strToU8(s)});
const selected=r=>Object.fromEntries(Object.entries(r.selected).map(([k,id])=>[k,r.items.find(c=>c.id===id)]));

test('旧式 G70/G71 和重复单位声明保留真实尺寸，拒绝冲突和过晚声明',()=>{
  const body='D10*X0Y0D02*X10000Y0D01*X10000Y10000D01*X0Y10000D01*X0Y0D01*M02*';
  for(const [unit,size] of [['G70*',25.4],['G71*',1],['%MOIN*%G70*',25.4]]){
    const l=parseGerber('%FSLAX24Y24*%'+unit+body,'board.oln')[0];
    assert.equal(l.blocked,false);assert.equal(bounds(l.loops[0]).width,size);
  }
  assert.throws(()=>parseGerber('%FSLAX24Y24*%%MOMM*%G70*'+body,'board.gbr'),/冲突/);
  assert.throws(()=>parseGerber('%FSLAX24Y24*%'+body+'G70*','board.gbr'),/之前缺少/);
  assert.throws(()=>parseGerber('%FSLAX24Y24*%G04 G70*'+body,'board.gbr'),/缺少/);
  assert.throws(()=>parseGerber('%FSLAX24Y24*%%MOMM*%%MOXX*%'+body,'board.gbr'),/无效/);
});

test('Allegro 合并扩展块逐项处理，不能吞掉隐藏的变换',()=>{
  const h='%FSLAX36Y36*MOMM*%%IR0*IPPOS*OFA0.000B0.000*MIA0B0*SFA1.000B1.000*%';
  const l=parseGerber(h+rect(0,0,25,28)+'M02*','OUTLINE_SIZE.art')[0];
  assert.equal(l.blocked,false);assert.equal(l.role,'pcb');assert.equal(bounds(l.loops[0]).height,28);
  const bad=parseGerber(h.replace('IR0','IR90')+rect(0,0,25,28)+'M02*','board.gko')[0];
  assert.equal(bad.blocked,true);assert.match(bad.warnings.join(' '),/IR90/);
});

test('X2 属性和具体层名优先于项目名，支持 G04 中的 X2',()=>{
  assert.equal(roleOf('Stencil.TopPaste.gbr'),'paste');
  for(const [name,role] of [['LEDStencil-Edge_Cuts.gbr','pcb'],['LEDStencil-F_Cu.gbr','unknown'],['LEDStencil-F_Mask.gbr','unknown'],['LEDStencil-F_Silkscreen.gbr','unknown'],['钢网.GTP','paste'],['stencil.GPT','paste'],['stencil.GPB','paste'],['PCB_Edges.oln','pcb'],['OutLine','stencil'],['gko','pcb']])assert.equal(roleOf(name),role,name);
  for(const attribute of ['%TF.FileFunction,Profile,NP*%','G04 #@! TF.FileFunction,Profile,NP*']){
    assert.equal(parseGerber(header+attribute+rect(0,0,30,20)+'M02*','stencil.gbr')[0].role,'pcb');
  }
  assert.equal(parseGerber(header+'%TF.FileFunction,Copper,L1,Top*%'+rect(0,0,30,20)+'M02*','stencil-outline.gbr')[0].role,'unknown');
});

test('原名 ZIP 中的 .oln 板框自动选中，焊盘不能生成钢片外框',()=>{
  const zip=zipSync({'manufacturing/PCB_Edges.oln':strToU8(gerber(20,30,40,20)),'manufacturing/top.GPT':strToU8(header+'X25000000Y35000000D03*M02*')});
  const r=importFiles([{name:'manufacturing.zip',data:zip}]);
  assert.equal(selected(r).pcb.bounds.width,40);assert.equal(r.selected.stencil,'');assert.match(r.guidance,/钢网外框/);
  assert.ok(fileAccept.includes('.oln'));assert.ok(fileAccept.includes('.gpt'));
  assert.equal(isManufacturingFile('legacy.GM99'),true);
  const complete=importFiles([{name:'manufacturing.zip',data:zip},file('stencil-outline.gbr',gerber(0,0,100,100))]);
  assert.ok(complete.selected.pcb);assert.ok(complete.selected.stencil);assert.equal(complete.guidance,'');
});

test('无闭环与禁用层仍返回诊断，不静默吞掉失败原因',()=>{
  const pads=importFiles([file('paste.gtp',header+'X0Y0D03*M02*')]);
  assert.equal(pads.items.length,0);assert.equal(pads.layers[0].flashes,1);assert.match(pads.guidance,/焊盘/);
  const blocked=importFiles([file('outline.gbr',header+'%LR90*%'+rect(0,0,30,20)+'M02*')]);
  assert.equal(blocked.items.length,0);assert.match(blocked.layers[0].warnings.join(' '),/LR90/);assert.match(blocked.guidance,/未支持/);
});

test('相同坐标的重复板框只选一次；尺寸相同但位置不同不合并',()=>{
  const r=importFiles([file('stencil.gbr',gerber(0,0,100,100)),file('board.gko',gerber(10,20,30,20)),file('copy.oln',gerber(10,20,30,20))]);
  assert.ok(r.selected.pcb);assert.equal(r.items.filter(c=>c.duplicateOf).length,1);
  const ambiguous=importFiles([file('stencil.gbr',gerber(0,0,100,100)),file('board.gko',gerber(10,20,30,20)),file('second.oln',gerber(60,20,30,20))]);
  assert.equal(ambiguous.selected.pcb,'');assert.match(ambiguous.guidance,/多个候选/);
});

test('多文件中只有一对轮廓完整包含时自动配对；凹口不按包围盒误选',()=>{
  const r=importFiles([file('stencil.gbr',gerber(0,0,100,100)),file('board.gko',gerber(10,20,30,20)),file('elsewhere.oln',gerber(160,20,30,20))]);
  assert.equal(selected(r).pcb.name,'board.gko');
  const layer=(role,points)=>({file:'one.cam',name:role,role,loops:[points]});
  const items=candidates([layer('stencil',[[0,0],[100,0],[100,100],[60,100],[60,30],[40,30],[40,100],[0,100]]),layer('pcb',[[35,40],[65,40],[65,50],[35,50]]),layer('pcb',[[10,40],[20,40],[20,50],[10,50]])]);
  assert.equal(autoSelect(items).pcb,'2:0');
});

test('CAM350 已核对版本读取圆弧机械边界，未知版本和组合结构仍拒绝',()=>{
  const cam=v=>`*STATUSB\nVERSION ${v}\n*END_STATUS\n*LAYERSWID5\n9 OUTLINE_SIZE.art 4\n*END_LAYERS\n*GRAPHIC\nLAYER 9\nLINE 2 500000 0 9500000 0 0\nARC 9500000 500000 9500000 0 10000000 500000 500000 0\nLINE 2 10000000 500000 10000000 4500000 0\nARC 9500000 4500000 10000000 4500000 9500000 5000000 500000 0\nLINE 2 9500000 5000000 500000 5000000 0\nARC 500000 4500000 500000 5000000 0 4500000 500000 0\nLINE 2 0 4500000 0 500000 0\nARC 500000 500000 0 500000 500000 0 500000 0\n*END_GRAPHIC\n`;
  for(const v of ['7.5.2','9.5.1','10.7']){
    const l=parseCam(cam(v),'board.cam')[0];assert.equal(l.blocked,false);assert.equal(l.role,'pcb');assert.equal(l.open.length,0);
    assert.equal(bounds(l.loops[0]).width,20);assert.equal(bounds(l.loops[0]).height,10);
  }
  assert.throws(()=>parseCam(cam('14.0'),'board.cam'),/尚未验证/);
  assert.throws(()=>parseCam(cam('10.7')+'*COMPOSITES\nINSTANCE 1\n*END_COMPOSITES','board.cam'),/组合/);
  const bad=parseCam(cam('10.7').replace('500000 0\nLINE','500000 1\nLINE'),'board.cam')[0];assert.equal(bad.blocked,true);
  const pads=parseCam(cam('10.7')+'*PADS2 1\n0 0 0 0 0 0 0\n*END_PADS','board.cam')[0];assert.ok(pads.flashes);assert.match(pads.warnings.join(' '),/不完整焊盘/);
  assert.throws(()=>parseCam('{"output_type":"directory","outputs":[]}','job.cam'),/EAGLE 导出作业配置/);
});


test('嵌套 ZIP 读取标准板框和锡膏，重复内包不造成歧义，也不凭 PCB 造钢网',()=>{
  const inner=zipSync({'Gerber_BoardOutlineLayer.GKO':strToU8(gerber(0,-87,93,87)),
    'Gerber_TopPasteMaskLayer.GTP':strToU8(header+'X2000000Y-2000000D03*M02*')});
  const data=zipSync({'original/board.zip':inner,'original/copy.ZIP':inner,'processed/project.ddw':strToU8('unsupported'),
    'processed/ko':strToU8(gerber(0,0,93,87)),'order.json':strToU8('{}')});
  const result=importFiles([{name:'manufacturing.zip',data}]), pcb=selected(result).pcb;
  assert.equal(pcb.bounds.width,93);assert.equal(pcb.bounds.height,87);
  assert.equal(pcb.file,'manufacturing.zip/original/board.zip/Gerber_BoardOutlineLayer.GKO');
  assert.equal(result.items.filter(c=>c.duplicateOf).length,1);
  assert.equal(result.selected.stencil,'');assert.match(result.guidance,/尚未识别钢网外框/);
  assert.equal(result.layers.length,4);
  const complete=importFiles([{name:'manufacturing.zip',data},file('stencil.gbr',gerber(-10,-97,113,107))]);
  assert.ok(complete.selected.stencil);assert.ok(complete.selected.pcb);
});

test('ZIP 深度与总条目限制覆盖全部内层，不能通过分包绕过',()=>{
  let data=zipSync({'board.gko':strToU8(gerber(0,0,30,20))});
  for(let i=0;i<3;i++)data=zipSync({'inner.zip':data});
  assert.ok(importFiles([{name:'outer.zip',data}]).selected.pcb);
  data=zipSync({'inner.zip':data});assert.throws(()=>importFiles([{name:'outer.zip',data}]),/嵌套超过 3 层/);
  const many=zipSync(Object.fromEntries(Array.from({length:151},(_,i)=>[`ignored-${i}.txt`,strToU8('x')])));
  assert.throws(()=>importFiles([{name:'outer.zip',data:zipSync({'one.zip':many,'two.zip':many})}]),/文件数量过多/);
});

test('嵌套 ZIP 解压大小沿用单文件和累计限制',()=>{
  const huge=zipSync({'oversize.gko':new Uint8Array(32*1024*1024+1)});
  assert.throws(()=>importFiles([{name:'outer.zip',data:zipSync({'inner.zip':huge})}]),/64 MB/);
  const chunk=zipSync({'large.gbr':new Uint8Array(22*1024*1024)});
  assert.throws(()=>importFiles([{name:'outer.zip',data:zipSync({'a.zip':chunk,'b.zip':chunk,'c.zip':chunk})}]),/64 MB/);
});
