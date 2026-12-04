import { bounds, clean } from './contours.js';
import { customStencilParameters, ValidationError } from './parameters.js';

export function makeCustomStencil(pcb,values) {
  for(const [id,p] of Object.entries(customStencilParameters)) {
    if(!Number.isFinite(values[id])||values[id]<p.min||values[id]>p.max)throw new ValidationError('range',[id],{min:p.min,max:p.max});
  }
  const {customWidth:width,customHeight:height,customThickness:thickness,customRadius:radius,customOffsetX:offsetX,customOffsetY:offsetY}=values;
  if(radius>Math.min(width,height)/2)throw new ValidationError('customRadius',['customRadius','customWidth','customHeight'],{limit:Math.min(width,height)/2});
  // Keep PCB vertices in their original frame. Offset means PCB center minus
  // stencil center; moving the generated stencil preserves source provenance.
  const pb=bounds(pcb.points), pcbCenter=pb.min.map((v,i)=>(v+pb.max[i])/2);
  const center=[pcbCenter[0]-offsetX,pcbCenter[1]-offsetY];
  const left=center[0]-width/2,right=center[0]+width/2,bottom=center[1]-height/2,top=center[1]+height/2;
  let points;
  if(radius===0)points=[[left,bottom],[right,bottom],[right,top],[left,top]];
  else {
    // Include cardinal endpoints exactly; chord error is at most 0.005 mm.
    const steps=Math.max(2,Math.ceil((Math.PI/2)/Math.min(Math.PI/36,2*Math.acos(Math.max(-1,1-0.005/radius)))));
    const centers=[[right-radius,top-radius],[left+radius,top-radius],[left+radius,bottom+radius],[right-radius,bottom+radius]];
    points=[];
    for(let corner=0;corner<4;corner++)for(let i=0;i<=steps;i++){
      const a=(corner+i/steps)*Math.PI/2;
      points.push([centers[corner][0]+radius*Math.cos(a),centers[corner][1]+radius*Math.sin(a)]);
    }
    points=clean(points);
  }
  return {id:'custom-stencil',role:'stencil',name:'Custom stencil',file:null,index:null,points,bounds:bounds(points),
    custom:{width,height,thickness,radius,offsetX,offsetY,center,alignment:'pcb-bounds-center',units:'mm'}};
}

export function customStencilError(error) {
  if(error.code==='outside')return new ValidationError('customOutside',['customWidth','customHeight','customRadius','customOffsetX','customOffsetY']);
  if(error.code==='pocket')return new ValidationError('customPocket',['pcbGap','customWidth','customHeight','customRadius','customOffsetX','customOffsetY']);
  return error;
}
