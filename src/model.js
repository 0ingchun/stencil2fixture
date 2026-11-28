import { area, bounds, clean } from './contours.js';

export const defaults = { pcbThickness: 1, baseThickness: 3, rimHeight: 0.6, margin: 10,
  pcbGap: 0.2, stencilGap: 0.4, pcbEarRadius: 3, stencilEarRadius: 8, earExtra: 1, stencilEarDepth: 2 };

function validPolygon(p, label) {
  if (p.length < 3 || p.length > 5000 || !p.every(v => v.every(Number.isFinite))) throw new Error(`${label}轮廓无效或超过 5000 个点。`);
  const b = bounds(p);
  if (Math.min(b.width, b.height) < 2 || Math.max(b.width, b.height) > 1000) throw new Error(`${label}尺寸超出 2–1000 mm，请核对单位。`);
  // Reject proper crossings instead of letting a polygon library silently repair them.
  const orient = (a,b,c) => (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
  for (let i=0;i<p.length;i++) for (let j=i+2;j<p.length;j++) {
    if (i===0 && j===p.length-1) continue;
    const a=p[i],b=p[(i+1)%p.length],c=p[j],d=p[(j+1)%p.length];
    if (orient(a,b,c)*orient(a,b,d)<-1e-12 && orient(c,d,a)*orient(c,d,b)<-1e-12) throw new Error(`${label}轮廓自相交，请选择独立闭合外框。`);
  }
  return b;
}

export function buildModel(module, stencilInput, pcbInput, options = {}) {
  const cfg = { ...defaults, ...options };
  for (const [k,v] of Object.entries(cfg)) if (!Number.isFinite(v) || v < 0 || v > 100) throw new Error(`参数 ${k} 无效。`);
  if (cfg.pcbThickness < 0.2 || cfg.pcbThickness > 10) throw new Error('PCB 厚度应在 0.2–10 mm 之间。');
  if (cfg.baseThickness - Math.max(cfg.pcbThickness + cfg.earExtra, cfg.stencilEarDepth) < 0.8) throw new Error('最深取件槽底部需保留至少 0.8 mm，请增加底座厚度或减小槽深。');
  if (cfg.rimHeight < 0.2 || cfg.margin < 2 || cfg.margin <= cfg.stencilEarRadius + cfg.stencilGap + 0.8) throw new Error('边距需大于钢网取件槽半径 + 钢网间隙 + 0.8 mm；挡边至少高 0.2 mm。');
  if (cfg.pcbGap > 2 || cfg.stencilGap > 3) throw new Error('定位间隙过大：PCB 最大 2 mm，钢网最大 3 mm。');
  const sb = validPolygon(stencilInput, '钢网'), pb = validPolygon(pcbInput, 'PCB');
  if (cfg.pcbEarRadius > Math.min(pb.width,pb.height)/3) throw new Error('PCB 取件槽半径过大，请减小至板子短边的 1/3 以内。');
  const offset = [cfg.margin - sb.min[0], cfg.margin - sb.min[1]];
  const stencil = clean(stencilInput.map(p=>p.map((v,i)=>v+offset[i])));
  const pcb = clean(pcbInput.map(p=>p.map((v,i)=>v+offset[i])));
  const width = sb.width + 2*cfg.margin, height = sb.height + 2*cfg.margin;
  const { CrossSection: CS } = module;
  const owned = [], own = obj => { owned.push(obj); return obj; };
  try {
    const section = p => own(new CS([p], 'NonZero'));
    const s = section(stencil), p = section(pcb);
    for (const [cs,points,label] of [[s,stencil,'钢网'],[p,pcb,'PCB']]) {
      const parts = cs.decompose(); parts.forEach(own);
      if (parts.length !== 1 || Math.abs(cs.area()-Math.abs(area(points)))>0.02) throw new Error(`${label}轮廓不单一或存在重叠，请选择有效外框。`);
    }
    if (own(p.subtract(s)).area() > 0.001) throw new Error('PCB 不在钢网外框内。请核对选择的轮廓以及原文件是否使用相同坐标原点。');
    // Exact directional Minkowski sweep by [0,gap] in X then Y. Keeps left/bottom
    // datum and contains the original contour, including rounded/concave edges.
    function clearance(cs, gap) {
      if (!gap) return cs;
      for (let axis=0; axis<2; axis++) {
        const pieces=[cs];
        for (const poly of cs.toPolygons()) for (let i=0; i<poly.length; i++) {
          const a=poly[i], b=poly[(i+1)%poly.length];
          const aa=a.slice(),bb=b.slice(); aa[axis]+=gap; bb[axis]+=gap;
          const quad=clean([a,b,bb,aa]);
          if (Math.abs(area(quad))>1e-10) pieces.push(section(quad));
        }
        cs=own(CS.union(pieces));
      }
      return own(cs.simplify(0.00001));
    }
    const seat=clearance(s,cfg.stencilGap), pocket=clearance(p,cfg.pcbGap);
    if (own(pocket.subtract(seat)).area()>0.001) throw new Error('PCB 定位槽越过钢网支撑区，请检查间隙或轮廓选择。');
    const r=Math.min(3,cfg.margin/2);
    const base2=own(own(own(CS.square([width-2*r,height-2*r])).offset(r,'Round',2,64)).translate([r,r]));
    const total=cfg.baseThickness+cfg.rimHeight;
    let solid=own(base2.extrude(total));
    function cut(cs, bottom) {
      const tool=own(own(cs.extrude(total-bottom+1)).translate([0,0,bottom]));
      solid=own(solid.subtract(tool));
    }
    cut(seat,cfg.baseThickness);
    cut(pocket,cfg.baseThickness-cfg.pcbThickness);
    function earCenters(points, axis) {
      const b=bounds(points), other=1-axis, mid=(b.min[other]+b.max[other])/2;
      const hits=[];
      for(let i=0;i<points.length;i++) {
        const a=points[i],c=points[(i+1)%points.length];
        if ((a[other]<=mid && c[other]>mid)||(c[other]<=mid && a[other]>mid)) hits.push(a[axis]+(c[axis]-a[axis])*(mid-a[other])/(c[other]-a[other]));
      }
      if(hits.length<2) throw new Error('无法为此轮廓定位取件槽。');
      return [Math.min(...hits),Math.max(...hits)].map(v=>axis===0?[v,mid]:[mid,v]);
    }
    for (const [cs,axis,radius,bottom] of [[seat,0,cfg.stencilEarRadius,cfg.baseThickness-cfg.stencilEarDepth],
      [pocket,1,cfg.pcbEarRadius,cfg.baseThickness-cfg.pcbThickness-cfg.earExtra]]) {
      if(radius===0) continue;
      const polys=cs.toPolygons();
      if(polys.length!==1) throw new Error('轮廓偏移后包含多个区域，无法自动放置取件槽。');
      for(const c of earCenters(polys[0],axis)) {
        const ear=own(own(CS.circle(radius,64)).translate(c));
        if(own(ear.subtract(base2)).area()>0.0001) throw new Error('取件槽越过底座边缘，请增加边距或减小半径。');
        cut(ear,bottom);
      }
    }
    if(solid.status()!=='NoError' || solid.volume()<=0) throw new Error('夹具实体构建失败。');
    const parts=solid.decompose(); parts.forEach(own);
    if(parts.length!==1) throw new Error('夹具变成多个分离实体，请调整参数。');
    const pcbRef=own(own(p.extrude(cfg.pcbThickness)).translate([0,0,cfg.baseThickness-cfg.pcbThickness]));
    const steelRef=own(own(s.extrude(0.12)).translate([0,0,cfg.baseThickness]));
    const interference=Math.abs(own(solid.intersect(pcbRef)).volume())+Math.abs(own(solid.intersect(steelRef)).volume());
    if(interference>0.001) throw new Error('参考 PCB 或钢网与底座发生体积干涉，请调整间隙。');
    function meshOf(m) {
      const mesh=m.getMesh(), positions=new Float32Array(mesh.numVert*3);
      for(let i=0;i<mesh.numVert;i++) for(let j=0;j<3;j++) positions[i*3+j]=mesh.vertProperties[i*mesh.numProp+j];
      return { positions, indices: new Uint32Array(mesh.triVerts) };
    }
    return { mesh:meshOf(solid), pcbMesh:meshOf(pcbRef), stencilMesh:meshOf(steelRef),
      contours:{stencil,pcb,seat:seat.toPolygons(),pocket:pocket.toPolygons()},
      report:{units:'mm', parameters:cfg, bounds:solid.boundingBox(), volume:solid.volume(), triangles:solid.numTri(),
        components:parts.length, interference, pcbSize:[pb.width,pb.height], stencilSize:[sb.width,sb.height],
        pcbOffset:[(pb.min[0]+pb.max[0]-sb.min[0]-sb.max[0])/2,(pb.min[1]+pb.max[1]-sb.min[1]-sb.max[1])/2],
        sourceOrigin:sb.min, physicalFitTested:false} };
  } finally { for(let i=owned.length-1;i>=0;i--) owned[i].delete(); }
}

export function binarySTL({positions,indices}) {
  const count=indices.length/3, buffer=new ArrayBuffer(84+count*50), view=new DataView(buffer);
  new Uint8Array(buffer).set(new TextEncoder().encode('stencil2fixture | millimeters | base only'));
  view.setUint32(80,count,true);
  for(let t=0;t<count;t++) {
    let cursor=84+t*50;
    const a=Array.from(positions.slice(indices[t*3]*3,indices[t*3]*3+3));
    const b=Array.from(positions.slice(indices[t*3+1]*3,indices[t*3+1]*3+3));
    const c=Array.from(positions.slice(indices[t*3+2]*3,indices[t*3+2]*3+3));
    const u=b.map((v,i)=>v-a[i]),v=c.map((x,i)=>x-a[i]);
    const normal=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]], length=Math.hypot(...normal)||1;
    for(const x of [...normal.map(n=>n/length),...a,...b,...c]) {view.setFloat32(cursor,x,true);cursor+=4;}
  }
  return buffer;
}
