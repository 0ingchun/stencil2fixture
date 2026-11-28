import Module from 'manifold-3d';
import wasmURL from 'manifold-3d/manifold.wasm?url';
import { buildModel } from './model.js';
import { importFiles } from './importer.js';
let engine;
self.onmessage=async({data})=>{
  const {id,type,payload}=data;
  try {
    let result;
    if(type==='import') result=importFiles(payload);
    else {
      engine ??= Module({locateFile:()=>wasmURL}).then(m=>{m.setup();return m;});
      result=buildModel(await engine,payload.stencil,payload.pcb,payload.options);
    }
    const transfer=type==='build' ? ['mesh','pcbMesh','stencilMesh'].flatMap(k=>[result[k].positions.buffer,result[k].indices.buffer]):[];
    self.postMessage({id,result},transfer);
  } catch(error) {self.postMessage({id,error:{message:error.message||String(error),code:error.code,fields:error.fields,params:error.params}});}
};
