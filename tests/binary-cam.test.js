import test from 'node:test';
import assert from 'node:assert/strict';
import { decodeBinaryCam, parseBinaryCam } from '../src/binary-cam.js';
import { bounds, containsPolygon } from '../src/contours.js';
import { candidates, autoSelect } from '../src/parsers.js';

const n=(type,...values)=>({type,values});
const point=(x,y)=>n('ptr',x/1000,y/1000);
const rect=(x,y,w,h)=>n('closedCurve',point(x,y),point(x+w,y),point(x+w,y+h),point(x,y+h));
function fixture(pcb=rect(20,20,20,20), steel=rect(0,0,80,80)) {
  return n('CAM_V0',{id:0,name:'test'},
    n('levels',n('designLevel',{id:1,name:'BoardOutline'}),n('designLevel',{id:2,name:'CuttingOutside'})),
    n('layouts',n('layout',{id:3,name:'Main'},n('instances'),n('levelObjects',
      n('levelObject',{ref:1},pcb),n('levelObject',{ref:2},steel)))));
}
// Independent tiny encoder exercises symbol-table relocation and references.
function encode(root) {
  const names=new Set(),ids=[];
  function scan(x){if(x?.type){names.add(x.type);x.values.forEach(scan);}else if(x?.id!==undefined)ids.push(x.id);}
  scan(root);const symbols=[...names].reverse(),parts=[];
  const byte=v=>parts.push(Buffer.from([v])),str=s=>parts.push(Buffer.from(s+'\0'));
  const uint=v=>{const b=Buffer.alloc(4);b.writeUInt32LE(v);parts.push(b);};
  parts.push(Buffer.from('BE == Binary EDIF File\x1a'));uint(0);uint(symbols.length);symbols.forEach(str);uint(ids.length);
  function emit(x){
    if(x?.type){byte(0x55);byte(symbols.indexOf(x.type));x.values.forEach(emit);byte(0x20);}
    else if(x?.id!==undefined){byte(2);uint(x.id);str(x.name);}
    else if(x?.ref!==undefined){byte(3);uint(x.ref);}
    else if(typeof x==='number'){byte(10);const b=Buffer.alloc(4);b.writeFloatLE(x);parts.push(b);}
    else throw new Error('Unsupported test fixture value');
  }
  emit(root);return new Uint8Array(Buffer.concat(parts));
}
const close=(a,b)=>assert.ok(Math.abs(a-b)<0.001,`${a} != ${b}`);
test('符号表顺序不同仍能解析，按米转换毫米并保留坐标',()=>{
  const layers=parseBinaryCam(encode(fixture()),'test.cam'),list=candidates(layers),s=autoSelect(list);
  close(list.find(c=>c.id===s.pcb).bounds.min[0],20);close(list.find(c=>c.id===s.stencil).bounds.width,80);
  assert.equal(decodeBinaryCam(encode(fixture())).objects.size,4);
});
test('圆弧正半径逆时针、负半径顺时针',()=>{
  for(const sign of [1,-1]){
    const p=n('curve',point(10,0),n('circle',point(10,10),sign*0.01),point(10,20));
    const layer=parseBinaryCam(encode(fixture(p)),'arc.cam')[0];
    assert.equal(layer.blocked,false);assert.equal(layer.open.length,1);
    const b=bounds(layer.open[0]);close(sign>0?b.max[0]:b.min[0],sign>0?20:0);close(b.height,20);
  }
});
test('闭合曲线末尾圆弧闭合回起点，单独圆与矩形可读',()=>{
  const p=n('closedCurve',point(10,10),point(0,10),n('circle',point(5,10),0.005));
  const l=parseBinaryCam(encode(fixture(p,n('rectangle',point(-10,-10),point(40,40)))),'test.cam');
  assert.equal(l[0].loops.length,1);close(bounds(l[1].loops[0]).width,50);
  const full=parseBinaryCam(encode(fixture(n('circle',point(30,30),0.01))),'circle.cam');
  close(bounds(full[0].loops[0]).width,20);
});
test('内部开口不作为第二块板，分离板仍需选择',()=>{
  const pcb=n('polygon',rect(10,10,40,40),rect(20,20,5,5));
  const list=candidates(parseBinaryCam(encode(fixture(pcb)),'inner.cam'));
  assert.equal(list.filter(c=>c.isInner).length,1);assert.ok(autoSelect(list).pcb);
  const separate=candidates(parseBinaryCam(encode(fixture(n('polygon',rect(10,10,10,10),rect(40,40,10,10)))),'two.cam'));
  assert.equal(autoSelect(separate).pcb,'');
  assert.equal(containsPolygon([[0,0],[10,0],[10,10],[6,10],[6,4],[4,4],[4,10],[0,10]],[[2,2],[8,2],[8,8],[2,8]]),false);
});
test('截断、未知版本/标记、非法对象引用和重复编号都拒绝',()=>{
  const valid=encode(fixture());
  for(const len of [0,22,40,valid.length-1])assert.throws(()=>decodeBinaryCam(valid.slice(0,len)));
  const version=valid.slice();new DataView(version.buffer).setUint32(23,1,true);assert.throws(()=>decodeBinaryCam(version),/版本/);
  const tail=new Uint8Array([...valid,0x1f]);assert.throws(()=>decodeBinaryCam(tail),/标记/);
  const bad=fixture();bad.values[2].values[0].values[2].values[0].values[0].ref=99;
  assert.throws(()=>decodeBinaryCam(encode(bad)),/引用/);
  const duplicate=fixture();duplicate.values[1].values[1].values[0].id=1;
  assert.throws(()=>decodeBinaryCam(encode(duplicate)),/重复/);
});
test('未知几何及不一致圆弧禁用所在层，不静默导出',()=>{
  for(const shape of [n('transform',point(0,0)),n('curve',point(10,0),n('circle',point(10,10),0.001),point(10,20)),n('flash')]){
    const l=parseBinaryCam(encode(fixture(shape)),'bad.cam');assert.equal(l[0].blocked,true);assert.equal(candidates(l).filter(c=>c.role==='pcb').length,0);
  }
});
test('布局实例拒绝，不能忽略坐标变换或重复板',()=>{
  const root=fixture();root.values[2].values[0].values[1].values.push(n('instance'));
  assert.throws(()=>parseBinaryCam(encode(root),'array.cam'),/实例/);
});
