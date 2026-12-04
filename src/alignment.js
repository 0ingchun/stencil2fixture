import { bounds } from './contours.js';
import { translate } from './i18n.js';

const fmt=n=>Number(n.toFixed(3));
const path=p=>'M'+p.map(v=>v.map(n=>n.toFixed(5)).join(',')).join(' L')+' Z';

// Both views use the original model contours in millimeters, never the camera.
export function alignmentSVG(data,language='zh',paper=false) {
  const [w,h]=data.report.bounds.max, pb=bounds(data.contours.pcb);
  const center=pb.min.map((v,i)=>(v+pb.max[i])/2), radius=Math.min(3,data.report.parameters.margin/2);
  const width=paper?Math.max(100,w+10):w+10, height=h+(paper?42:10);
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${width}mm" height="${height}mm" viewBox="-5 ${paper?-10:-5} ${width} ${height}" font-family="Arial, Microsoft YaHei, sans-serif"><title>${translate('钢网与 PCB 定位图，毫米；左下角为底座原点',language)}</title>
${paper?`<rect x="-5" y="-10" width="${width}" height="${height}" fill="white"/><text x="0" y="-4" font-size="3.5">stencil2fixture · 1:1</text>`:''}
<g transform="translate(0 ${h}) scale(1 -1)">
<rect width="${w}" height="${h}" rx="${radius}" fill="${paper?'none':'#243c49'}" stroke="${paper?'#888':'#7b929f'}" stroke-width="0.2"/>
<path d="${path(data.contours.stencil)}" fill="${paper?'none':'#507580'}" stroke="${paper?'#333':'#b7cbd4'}" stroke-width="0.2" ${paper?'stroke-dasharray="2 1"':''}/>
<path d="${path(data.contours.pcb)}" fill="${paper?'none':'#dbb069'}" stroke="${paper?'#111':'#ffdb9d'}" stroke-width="0.2"/>
<path d="M0,12 V0 H12" fill="none" stroke="${paper?'#555':'#ee804f'}" stroke-width="${paper?0.3:0.8}"/></g>
<text x="${center[0]}" y="${h-center[1]}" text-anchor="middle" fill="#17232d" font-size="3.2">PCB</text>
${paper?`<g fill="#111" font-size="3">
<text x="0" y="${h+5}">${translate('底座',language)} ${fmt(w)} × ${fmt(h)} mm</text>
<text x="0" y="${h+11}">${translate('实线：PCB · 虚线：钢网 · 灰色：底座',language)}</text>
<path d="M0,${h+22} h50 M0,${h+20} v4 M10,${h+21} v2 M20,${h+21} v2 M30,${h+21} v2 M40,${h+21} v2 M50,${h+20} v4 M60,${h+17} v10 M58,${h+17} h4 M58,${h+27} h4" fill="none" stroke="#111" stroke-width="0.2"/>
<text x="25" y="${h+29}" text-anchor="middle">50 mm</text><text x="64" y="${h+23}">10 mm</text></g>`:`<text x="${w/2}" y="${h-1}" text-anchor="middle" fill="#dce4e8" font-size="2.8">${fmt(w)} × ${fmt(h)} mm</text>`}</svg>`;
  return {svg,width,height};
}

// Bound canvas memory for large steel sheets without changing physical scale.
export function bitmapSize(width,height) {
  if(![width,height].every(v=>Number.isFinite(v)&&v>0))throw new Error('Invalid print dimensions');
  const dpi=Math.max(1,Math.min(300,Math.floor(25.4*Math.min(11999/width,11999/height,Math.sqrt(31990000/(width*height))))));
  const pixelsPerMeter=Math.round(dpi/0.0254);
  return {dpi,pixelsPerMeter,width:Math.round(width*pixelsPerMeter/1000),height:Math.round(height*pixelsPerMeter/1000)};
}

// PNG pHYs: equal pixels per meter on both axes, unit=1 (meters).
// https://www.w3.org/TR/png-3/#11pHYs
export function withPrintDensity(png,pixelsPerMeter) {
  const signature=[137,80,78,71,13,10,26,10];
  if(!signature.every((v,i)=>png[i]===v)||!Number.isInteger(pixelsPerMeter)||pixelsPerMeter<=0)throw new Error('Invalid PNG density');
  const chunk=new Uint8Array(21), view=new DataView(chunk.buffer);
  view.setUint32(0,9);chunk.set([112,72,89,115],4);
  view.setUint32(8,pixelsPerMeter);view.setUint32(12,pixelsPerMeter);chunk[16]=1;
  let crc=0xffffffff;
  for(const byte of chunk.subarray(4,17)){crc^=byte;for(let bit=0;bit<8;bit++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}
  view.setUint32(17,(crc^0xffffffff)>>>0);
  const chunks=[png.subarray(0,8)], source=new DataView(png.buffer,png.byteOffset,png.byteLength);
  let inserted=false;
  for(let pos=8;pos<png.length;) {
    if(pos+12>png.length)throw new Error('Truncated PNG');
    const end=pos+12+source.getUint32(pos);
    if(end>png.length)throw new Error('Truncated PNG');
    const type=String.fromCharCode(...png.subarray(pos+4,pos+8));
    if(type!=='pHYs')chunks.push(png.subarray(pos,end));
    if(type==='IHDR'){chunks.push(chunk);inserted=true;}
    pos=end;
  }
  if(!inserted)throw new Error('Missing PNG header');
  const output=new Uint8Array(chunks.reduce((n,c)=>n+c.length,0));
  let pos=0;for(const c of chunks){output.set(c,pos);pos+=c.length;}return output;
}

export async function alignmentPNG(plan) {
  const size=bitmapSize(plan.width,plan.height), canvas=document.createElement('canvas');
  canvas.width=size.width;canvas.height=size.height;
  const url=URL.createObjectURL(new Blob([plan.svg],{type:'image/svg+xml'}));
  try {
    const img=new Image();img.src=url;await img.decode();
    const ctx=canvas.getContext('2d');if(!ctx)throw new Error('Canvas unavailable');
    ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
    if(!blob)throw new Error('PNG encoding failed');
    return {bytes:withPrintDensity(new Uint8Array(await blob.arrayBuffer()),size.pixelsPerMeter),...size};
  }finally{URL.revokeObjectURL(url);canvas.width=canvas.height=1;}
}
