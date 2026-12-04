import { unzipSync, strFromU8 } from 'fflate';
import { parseText, candidates, autoSelect } from './parsers.js';
import { isBinaryCam, parseBinaryCam } from './binary-cam.js';
import { inferPCB } from './inference.js';
import { isManufacturingFile } from './file-types.js';

import { missingOutlineMessage } from './import-guidance.js';

const LIMIT=32*1024*1024, TOTAL=64*1024*1024;
export function importFiles(files) {
  const entries=[], messages=[];
  let total=0, archiveEntries=0;
  // Keep one budget across the entire archive tree, including inner ZIP bytes.
  // Read entries in memory; archive paths are provenance, never filesystem paths.
  function unpack(bytes,name,depth=0) {
    if(depth>3)throw new Error('ZIP 嵌套超过 3 层，请解压后导入包含 CAM/Gerber 的内层 ZIP。');
    const archive=unzipSync(bytes,{filter:entry=>{
      if(++archiveEntries>300)throw new Error('ZIP 文件数量过多。');
      if(!/\.zip$/i.test(entry.name)&&!isManufacturingFile(entry.name))return false;
      total+=entry.originalSize;
      if(entry.originalSize>LIMIT||total>TOTAL)throw new Error('ZIP 解压后超过 64 MB 限制。');
      return true;
    }});
    for(const [path,data] of Object.entries(archive)) {
      const fullName=`${name}/${path}`;
      if(/\.zip$/i.test(path))unpack(data,fullName,depth+1);
      else entries.push({name:fullName,data});
    }
  }
  if(files.length>100) throw new Error('一次最多导入 100 个文件。');
  for(const file of files) {
    const bytes=new Uint8Array(file.data);
    if(bytes.length>LIMIT) throw new Error(`${file.name} 超过 32 MB。`);
    if(/\.zip$/i.test(file.name)) {
      unpack(bytes,file.name);
    } else { total+=bytes.length; entries.push({name:file.name,data:bytes}); }
  }
  if(total>TOTAL) throw new Error('导入文件总量超过 64 MB。');
  const layers=[];
  for(const {name,data} of entries) {
    try { layers.push(...(isBinaryCam(data) ? parseBinaryCam(data,name) : parseText(strFromU8(data),name))); }
    catch(error) { messages.push(`${name.split('/').at(-1)}：${error.message}`); }
  }
  if(!layers.length) throw new Error(messages.join('\n')||'未找到可读取的 CAM/Gerber 文件。');
  const items=candidates(layers);
  const selected=inferPCB(items,layers,autoSelect(items));
  const pcb=items.find(c=>c.id===selected.pcb);
  if(pcb?.inference) messages.push(`推测 PCB 板框：${pcb.name} 中唯一闭合外框位于钢网内，并完整包围同一 CAM 的 ${pcb.inference.padCount} 个锡膏轮廓。请核对板边及尺寸。`);
  return { layers, items, selected, messages, guidance:missingOutlineMessage(items,selected,layers) };
}
