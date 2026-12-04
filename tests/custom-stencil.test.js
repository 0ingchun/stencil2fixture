import test from 'node:test';
import assert from 'node:assert/strict';
import Module from 'manifold-3d';
import { makeCustomStencil, customStencilError } from '../src/custom-stencil.js';
import { buildModel, binarySTL } from '../src/model.js';
import { bounds, area } from '../src/contours.js';
import { customStencilParameters, validationMessage } from '../src/parameters.js';

const m=await Module();m.setup();
const pcb={points:[[100,-287],[193,-287],[193,-200],[100,-200]]};
const options={customWidth:120,customHeight:120,customThickness:0.12,customRadius:3,customOffsetX:0,customOffsetY:0};
const close=(a,b)=>assert.ok(Math.abs(a-b)<0.0001,`${a} != ${b}`);

test('钢网实测厚度用于参考实体和报告，支撑面及 PCB 定位槽保持不变',()=>{
  let original;
  for(const thickness of [.01,.12,.3,1.2,5]){
    const stencil=makeCustomStencil(pcb,{...options,customThickness:thickness});
    assert.equal(stencil.custom.thickness,thickness);
    const result=buildModel(m,stencil.points,pcb.points,{stencilThickness:stencil.custom.thickness});
    const z=Array.from(result.stencilMesh.positions).filter((_,i)=>i%3===2);
    close(Math.min(...z),result.report.parameters.baseThickness);close(Math.max(...z)-Math.min(...z),thickness);
    assert.equal(result.report.parameters.stencilThickness,thickness);assert.ok(result.report.interference<.001);
    const stl=new Uint8Array(binarySTL(result.mesh));if(original)assert.deepEqual(stl,original);else original=stl;
  }
  const stencil=makeCustomStencil(pcb,options);
  for(const value of [0,-1,NaN,Infinity,5.01]){
    assert.throws(()=>makeCustomStencil(pcb,{...options,customThickness:value}),e=>e.fields[0]==='customThickness');
    assert.throws(()=>buildModel(m,stencil.points,pcb.points,{stencilThickness:value}),e=>e.fields[0]==='customThickness');
  }
  assert.ok(!customStencilError({code:'outside'}).fields.includes('customThickness'));
});

test('自定义圆角钢网以 PCB 包围框中心对齐，保持 PCB 原坐标且生成闭合单实体',()=>{
  const original=JSON.stringify(pcb), stencil=makeCustomStencil(pcb,options);
  close(stencil.bounds.width,120);close(stencil.bounds.height,120);
  assert.deepEqual(stencil.custom.center,[146.5,-243.5]);assert.equal(JSON.stringify(pcb),original);
  close(stencil.points[0][0],206.5);close(stencil.points[0][1],-186.5);
  assert.ok(Math.abs(area(stencil.points)-(120*120-(4-Math.PI)*9))<0.1);
  const result=buildModel(m,stencil.points,pcb.points);
  assert.deepEqual(result.report.pcbOffset,[0,0]);assert.equal(result.report.components,1);assert.ok(result.report.interference<0.001);
  const edges=new Map(), mesh=result.mesh;
  for(let i=0;i<mesh.indices.length;i+=3)for(let j=0;j<3;j++){
    const edge=[mesh.indices[i+j],mesh.indices[i+(j+1)%3]].sort((a,b)=>a-b).join(',');edges.set(edge,(edges.get(edge)||0)+1);
  }
  assert.ok([...edges.values()].every(n=>n===2));assert.ok(binarySTL(mesh).byteLength>84);
});
test('正负偏移方向对应 PCB 相对钢网中心，修改尺寸后偏移保持不变',()=>{
  for(const [x,y,width] of [[5,-7,120],[-5,7,140],[0,0,150]]){
    const stencil=makeCustomStencil(pcb,{...options,customWidth:width,customOffsetX:x,customOffsetY:y});
    const result=buildModel(m,stencil.points,pcb.points);
    close(result.report.pcbOffset[0],x);close(result.report.pcbOffset[1],y);
    close(result.report.stencilSize[0],width);close(result.report.pcbSize[0],93);
  }
});
test('直角、最大圆角和胶囊形均保持宽高，点数有界',()=>{
  for(const [width,height,radius] of [[120,120,0],[120,120,60],[160,120,60],[1000,1000,500]]){
    const s=makeCustomStencil(pcb,{...options,customWidth:width,customHeight:height,customRadius:radius});
    const b=bounds(s.points);close(b.width,width);close(b.height,height);assert.ok(s.points.length<5000);assert.ok(area(s.points)>0);
    if(radius===0)assert.equal(s.points.length,4);
  }
});
test('空值、非法圆角、越界位置都定位自定义输入项',()=>{
  for(const id of Object.keys(customStencilParameters))assert.throws(()=>makeCustomStencil(pcb,{...options,[id]:NaN}),e=>e.code==='range'&&e.fields[0]===id);
  assert.throws(()=>makeCustomStencil(pcb,{...options,customRadius:61}),e=>e.code==='customRadius'&&e.params.limit===60);
  for(const cfg of [{customWidth:90},{customOffsetX:80},{customRadius:60}]){
    const s=makeCustomStencil(pcb,{...options,...cfg});
    assert.throws(()=>buildModel(m,s.points,pcb.points),e=>{
      const error=customStencilError(e);assert.equal(error.code,'customOutside');assert.ok(error.fields.includes('customOffsetX'));
      assert.ok(validationMessage(error,'en').includes('Stencil width'));return true;
    });
  }
});
