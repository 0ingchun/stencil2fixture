import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { zipSync, strToU8 } from 'fflate';
import Module from 'manifold-3d';
import { demoCAM } from '../src/demo.js';
import { parseCam, parseGerber, candidates, autoSelect } from '../src/parsers.js';
import { buildModel, binarySTL } from '../src/model.js';
import { importFiles } from '../src/importer.js';
import { bounds, area } from '../src/contours.js';

const m=await Module();m.setup();
const close=(actual,expected,tolerance=0.0001)=>assert.ok(Math.abs(actual-expected)<tolerance,`${actual} != ${expected}`);
function selected(text=demoCAM()) {const layers=parseCam(text,'sample.cam'), c=candidates(layers), s=autoSelect(c);return {layers,stencil:c.find(x=>x.id===s.stencil).points,pcb:c.find(x=>x.id===s.pcb).points};}
const header='%FSLAX36Y36*%\n%MOMM*%\n%ADD10C,0.1*%\nD10*\n';
const square='X0Y0D02*X10000000Y0D01*X10000000Y5000000D01*X0Y5000000D01*X0Y0D01*M02*';

test('CAM 自动识别并保留偏移，原始坐标不分别归零',()=>{
  const {stencil,pcb}=selected();close(bounds(stencil).width,120);close(bounds(pcb).width,40.893998);
  close(bounds(pcb).min[0],40.304554);close(bounds(pcb).min[1],48.3795);
});
test('开放 U 形线不会变成 PCB 闭合外框',()=>{
  const text=demoCAM().replace('*END_GRAPHIC','LAYER 2\nLINE 4 0 0 500000 0 500000 500000 0 500000 0\n*END_GRAPHIC');
  const {layers}=selected(text);assert.equal(layers[1].loops.length,1);assert.equal(layers[1].open.length,1);
});
test('Gerber 毫米、前导零和模态坐标',()=>{const l=parseGerber(header+square,'board.gko')[0];assert.equal(l.loops.length,1);close(bounds(l.loops[0]).width,10);close(Math.abs(area(l.loops[0])),50);});
test('Gerber 英寸及后缀零补齐',()=>{
  const text='%FSTAX24Y24*%%MOIN*%D10*X0Y0D02*X1Y0D01*X1Y1D01*X0Y1D01*X0Y0D01*M02*';
  close(bounds(parseGerber(text,'board.gko')[0].loops[0]).width,254);
});
test('Gerber G75 整圆保留尺寸',()=>{
  const text=header+'G75*X10000000Y0D02*G03X10000000Y0I-10000000J0D01*M02*';
  const l=parseGerber(text,'board.gko')[0];assert.equal(l.loops.length,1);close(bounds(l.loops[0]).width,20,0.01);
});
test('Gerber G74 四象限圆弧和 G36 区域',()=>{
  const text=header+'G36*G74*X0Y0D02*G01X10000000Y0D01*G03X11000000Y1000000I0J1000000D01*G01X11000000Y5000000D01*X0Y5000000D01*X0Y0D01*G37*M02*';
  const l=parseGerber(text,'edge_cuts.gbr')[0];assert.equal(l.loops.length,1);close(bounds(l.loops[0]).width,11);
});
test('不把焊盘闪光当轮廓；不静默接受变换',()=>{
  const l=parseGerber(header+'X1000000Y1000000D03*M02*','paste.gbr')[0];assert.equal(l.loops.length,0);
  const bad=parseGerber(header+'%LR90*%'+square,'board.gko')[0];assert.equal(bad.blocked,true);assert.equal(candidates([bad]).length,0);
  assert.throws(()=>parseGerber('X123D01*M02*','bad.gbr'),/缺少/);
});
test('ZIP 中损坏的二进制 CAM 被报告，有效 ASCII CAM 可自动生成',()=>{
  const zip=zipSync({'sample-350.cam':strToU8(demoCAM()),'sample.cam':strToU8('BE == Binary EDIF File\x1a')});
  const r=importFiles([{name:'sample.zip',data:zip}]);assert.ok(r.selected.stencil);assert.ok(r.selected.pcb);assert.equal(r.messages.length,1);
});
test('默认夹具单实体、零干涉、STL 尺寸正确并且网格闭合',()=>{
  const {stencil,pcb}=selected(), r=buildModel(m,stencil,pcb);
  close(r.report.bounds.max[0],140);close(r.report.bounds.max[2],3.6);assert.equal(r.report.components,1);assert.ok(Math.abs(r.report.interference)<0.001);
  const stl=binarySTL(r.mesh),v=new DataView(stl),count=v.getUint32(80,true);assert.equal(stl.byteLength,84+count*50);
  const edges=new Map();let minZ=Infinity,maxZ=-Infinity;
  for(let t=0;t<count;t++) {const pts=[];for(let i=0;i<3;i++){const p=[];for(let j=0;j<3;j++)p.push(v.getFloat32(84+t*50+12+i*12+j*4,true));pts.push(p.map(x=>x.toFixed(5)).join(','));minZ=Math.min(minZ,p[2]);maxZ=Math.max(maxZ,p[2]);}
    for(let i=0;i<3;i++){const edge=[pts[i],pts[(i+1)%3]].sort().join('|');edges.set(edge,(edges.get(edge)||0)+1);}}
  assert.ok([...edges.values()].every(n=>n===2));close(minZ,0);close(maxZ,3.6);
});
test('修改板厚及间隙后仍无干涉',()=>{
  const {stencil,pcb}=selected(),r=buildModel(m,stencil,pcb,{pcbThickness:1.6,baseThickness:4,pcbGap:0.35});
  close(r.report.bounds.max[2],4.6);assert.ok(Math.abs(r.report.interference)<0.001);
});
test('零间隙和凹板轮廓也应包含参考板',()=>{
  const {stencil}=selected(),pcb=[[40,45],[70,45],[70,50],[60,50],[60,65],[40,65]];
  for(const gap of [0,0.2]){const r=buildModel(m,stencil,pcb,{pcbGap:gap});assert.ok(Math.abs(r.report.interference)<0.001);}
});
test('拒绝穿底、外框错位、自相交和无效参数',()=>{
  const {stencil,pcb}=selected();
  assert.throws(()=>buildModel(m,stencil,pcb,{pcbThickness:3}),/保留/);
  assert.throws(()=>buildModel(m,stencil,pcb,{pcbGap:NaN}),/无效/);
  assert.throws(()=>buildModel(m,stencil,pcb.map(p=>[p[0]+150,p[1]])),/不在/);
  assert.throws(()=>buildModel(m,stencil,[[10,10],[30,30],[10,30],[30,10]]),/自相交/);
});
test('缺少外框或多个同名板框时不猜测选项',()=>{
  const l=parseCam(demoCAM(),'demo.cam');l[1].loops.push(l[1].loops[0].map(p=>[p[0]+1,p[1]]));
  assert.equal(autoSelect(candidates(l)).pcb,'');assert.equal(autoSelect(candidates([l[1]])).stencil,'');
});

test('公开二进制 CAM ZIP 自动识别外框，排除内部开口并生成闭合 STL',()=>{
  const data=readFileSync(new URL('../public/examples/sample-stencil.zip',import.meta.url));
  const r=importFiles([{name:'sample-stencil.zip',data}]);
  assert.deepEqual(r.messages,[]);
  // Public sample must not regain order engraving, silkscreen or circuit data.
  assert.deepEqual(r.layers.filter(l=>l.source==='CircuitCAM binary CAM_V0').map(l=>l.name),['CuttingOutside','BoardOutline']);
  assert.equal(r.layers.find(l=>l.source==='Gerber RS-274X').loops.length,1);
  const s=r.items.find(c=>c.id===r.selected.stencil),p=r.items.find(c=>c.id===r.selected.pcb);
  assert.equal(s.name,'CuttingOutside');assert.equal(p.name,'BoardOutline');
  assert.equal(r.items.filter(c=>c.name==='BoardOutline'&&c.isInner).length,1);
  close(s.bounds.width,50.002);close(p.bounds.width,17.78);close(p.bounds.height,17.78);
  const gerber=r.layers.find(l=>l.source==='Gerber RS-274X');
  for(const key of ['min','max'])for(let i=0;i<2;i++)close(s.bounds[key][i],bounds(gerber.loops[0])[key][i],0.003);
  close(area(s.points),area(gerber.loops[0]),0.01);
  const result=buildModel(m,s.points,p.points);
  assert.equal(result.report.components,1);assert.ok(result.report.interference<0.001);
  close(result.report.bounds.max[0],70.002);close(result.report.bounds.max[2],3.6);
  const mesh=result.mesh,edges=new Map();
  for(let t=0;t<mesh.indices.length;t+=3)for(let i=0;i<3;i++){
    const key=[mesh.indices[t+i],mesh.indices[t+(i+1)%3]].sort((a,b)=>a-b).join(',');edges.set(key,(edges.get(key)||0)+1);
  }
  assert.ok([...edges.values()].every(n=>n===2));
});
