import test from 'node:test';
import assert from 'node:assert/strict';
import { importFiles } from '../src/importer.js';
import { parseCam, candidates, autoSelect } from '../src/parsers.js';
import { inferPCB } from '../src/inference.js';
import { mixedLayers, mixedCAM, rect } from './fixtures/mixed-layer-cam.js';
const run=(layers=mixedLayers())=>importFiles([{name:'mixed.cam',data:new TextEncoder().encode(mixedCAM(layers))}]);

test('混层外框完整包围锡膏时自动选中，并保留推测依据及原始图层',()=>{
  const r=run(),p=r.items.find(c=>c.id===r.selected.pcb);
  assert.equal(p.name,'4 阻焊');assert.equal(p.role,'unknown');assert.equal(p.bounds.width,52);
  assert.deepEqual(p.inference,{method:'encloses-paste-contours',layers:['SolderPasteTop'],padCount:3});
  assert.match(r.messages[0],/推测 PCB/);
});
test('明确板框优先，存在多个明确板框时不以推测覆盖歧义',()=>{
  const l=mixedLayers();l.push({name:'BoardOutline',loops:[rect(-24,-11,48,22)]});
  let r=run(l),p=r.items.find(c=>c.id===r.selected.pcb);assert.equal(p.name,'BoardOutline');assert.equal(p.inference,undefined);
  l.at(-1).loops.push(rect(-23,-10,48,22));r=run(l);assert.equal(r.selected.pcb,'');
  l.at(-1).loops=[];l.at(-1).open=[[[0,0],[10,0],[10,10]]];assert.equal(run(l).selected.pcb,'');
});
test('多个包围轮廓、开放外框及非机械文字层不猜测',()=>{
  const a=mixedLayers();a[1].loops.push(rect(-25,-11,50,22));assert.equal(run(a).selected.pcb,'');
  const b=mixedLayers();b[1].open=[b[1].loops.shift()];assert.equal(run(b).selected.pcb,'');
  for(const name of ['TextBottom','SilkScreenTop','QuickMeasure','2 BottomLayer','钻孔']){
    const l=mixedLayers();l[1].name=name;assert.equal(run(l).selected.pcb,'');
  }
});
test('不能从焊盘包围盒造板框，缺少充分锡膏依据时不猜测',()=>{
  const noOutline=mixedLayers();noOutline[1].loops=[];assert.equal(run(noOutline).selected.pcb,'');
  const noPaste=mixedLayers();noPaste.pop();assert.equal(run(noPaste).selected.pcb,'');
  const tiny=mixedLayers();tiny[2].loops=[rect(0,0,.2,.2),rect(1,0,.2,.2),rect(0,1,.2,.2)];assert.equal(run(tiny).selected.pcb,'');
  const outside=mixedLayers();outside[2].loops.push(rect(30,0,.2,.2));assert.equal(run(outside).selected.pcb,'');
});
test('即使小于候选轮廓最小尺寸的焊盘也必须完整包含',()=>{
  const l=mixedLayers();l[2].loops.push(rect(25.9,0,.2,.2));assert.equal(run(l).selected.pcb,'');
  const separate=mixedLayers();separate.push({name:'SolderPasteBottom',loops:[rect(30,0,.2,.2)]});assert.equal(run(separate).selected.pcb,'');
});
test('凹口穿过焊盘时不能仅凭包围盒接受外框',()=>{
  const l=mixedLayers();l[1].loops[0]=[[-26,-12],[26,-12],[26,12],[.5,12],[.5,6],[-.5,6],[-.5,12],[-26,12]];
  assert.equal(run(l).selected.pcb,'');
});
test('锡膏开放路径、忽略的闪光或损坏层不能提供不完整依据',()=>{
  for(const issue of [{open:[[[0,0],[1,1]]]},{flashes:1},{blocked:true}]){
    const layers=parseCam(mixedCAM(),'mixed.cam');Object.assign(layers[2],issue);
    const items=candidates(layers);assert.equal(inferPCB(items,layers,autoSelect(items)).pcb,'');
  }
});
test('不跨 CAM 文件拼接证据，也不把 Gerber 焊盘汇总猜成板框',()=>{
  const layers=parseCam(mixedCAM(),'mixed.cam'),items=candidates(layers);
  layers[2].file='unrelated.cam';assert.equal(inferPCB(items,layers,autoSelect(items)).pcb,'');
  layers[2].file='mixed.cam';layers[0].source='Gerber RS-274X';assert.equal(inferPCB(items,layers,autoSelect(items)).pcb,'');
});
