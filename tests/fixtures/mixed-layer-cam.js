// Entirely synthetic: no customer file names, identifiers or board geometry.
export const rect=(x,y,w,h)=>[[x,y],[x+w,y],[x+w,y+h],[x,y+h]];
export function mixedLayers(){return [
  {name:'OutLine',loops:[rect(-50,-50,100,100)]},
  {name:'4 阻焊',loops:[rect(-26,-12,52,24),rect(-1,-1,2,2)]},
  {name:'SolderPasteTop',loops:[rect(-22,-9,2,2),rect(19,-9,2,2),rect(-1,7,2,2)]},
];}
export function mixedCAM(layers=mixedLayers()){
  const line=(p,closed)=>`LINE ${p.length+(closed?1:0)} ${(closed?[...p,p[0]]:p).flat().map(v=>Math.round(v*500000)).join(' ')} 0`;
  return '*STATUSB\nVERSION 7.5.2\n*END_STATUS\n*LAYERSWID4\n'+
    layers.map((l,i)=>`${i+1} "${l.name}" 4`).join('\n')+'\n*END_LAYERS\n*GRAPHIC\n'+
    layers.map((l,i)=>`LAYER ${i+1}\n`+[...l.loops.map(p=>line(p,true)),...(l.open??[]).map(p=>line(p,false))].join('\n')).join('\n')+'\n*END_GRAPHIC\n';
}
