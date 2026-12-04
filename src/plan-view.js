// SVG viewBox changes affect only the preview; exported geometry stays at 1:1.
export function createPlanView(host,onChange=()=>{}) {
  let svg,original,center,zoom=1;
  const pointers=new Map();
  function update(){
    if(svg){const w=original[2]/zoom,h=original[3]/zoom;svg.setAttribute('viewBox',`${center[0]-w/2} ${center[1]-h/2} ${w} ${h}`);}
    onChange(zoom,!!svg);
  }
  function reset(){if(original)center=[original[0]+original[2]/2,original[1]+original[3]/2];zoom=1;update();}
  function worldPerPixel(){const box=svg.getBoundingClientRect();return Math.max(original[2]/zoom/box.width,original[3]/zoom/box.height);}
  function zoomAt(factor,x,y){
    if(!svg)return;
    const next=Math.max(.25,Math.min(16,zoom*factor));factor=next/zoom;
    const matrix=svg.getScreenCTM();if(!matrix)return;
    const anchor=x===undefined?{x:center[0],y:center[1]}:new DOMPoint(x,y).matrixTransform(matrix.inverse());
    center=[anchor.x+(center[0]-anchor.x)/factor,anchor.y+(center[1]-anchor.y)/factor];zoom=next;update();
  }
  function gesture(){
    const points=[...pointers.values()].slice(0,2);
    return {x:points.reduce((n,p)=>n+p.x,0)/points.length,y:points.reduce((n,p)=>n+p.y,0)/points.length,
      distance:points.length===2?Math.hypot(points[0].x-points[1].x,points[0].y-points[1].y):0};
  }
  host.addEventListener('wheel',e=>{if(!svg)return;e.preventDefault();zoomAt(Math.exp(-Math.max(-100,Math.min(100,e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?300:1)))*.0025),e.clientX,e.clientY);},{passive:false});
  host.addEventListener('pointerdown',e=>{
    if(!svg||e.button!==0)return;
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});host.setPointerCapture(e.pointerId);host.classList.add('panning');
  });
  host.addEventListener('pointermove',e=>{
    if(!svg||!pointers.has(e.pointerId))return;
    const before=gesture();pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});const after=gesture();
    if(before.distance>0&&after.distance>0)zoomAt(after.distance/before.distance,before.x,before.y);
    const scale=worldPerPixel();center[0]-=(after.x-before.x)*scale;center[1]-=(after.y-before.y)*scale;update();
  });
  const release=e=>{pointers.delete(e.pointerId);if(!pointers.size)host.classList.remove('panning');};
  for(const name of ['pointerup','pointercancel','lostpointercapture'])host.addEventListener(name,release);
  host.addEventListener('dblclick',reset);
  function clear(){pointers.clear();host.classList.remove('panning');host.replaceChildren();svg=null;original=null;zoom=1;update();}
  return {reset,zoomBy:zoomAt,clear,
    load(text,preserve=false){
      pointers.clear();host.classList.remove('panning');host.innerHTML=text;svg=host.querySelector('svg');original=svg.getAttribute('viewBox').split(/\s+/).map(Number);
      if(preserve&&center)update();else reset();
    }};
}
