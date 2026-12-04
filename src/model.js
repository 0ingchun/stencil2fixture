import { area, bounds, clean } from './contours.js';

import { defaults, customStencilParameters, validateParameters, ValidationError } from './parameters.js';
export { defaults } from './parameters.js';

function validPolygon(p, label) {
  if (p.length < 3 || p.length > 5000 || !p.every(v => v.every(Number.isFinite))) throw new ValidationError('polygon',[label]);
  const b = bounds(p);
  if (Math.min(b.width, b.height) < 2 || Math.max(b.width, b.height) > 1000) throw new ValidationError('size',[label]);
  // Reject proper crossings instead of letting a polygon library silently repair them.
  const orient = (a,b,c) => (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
  for (let i=0;i<p.length;i++) for (let j=i+2;j<p.length;j++) {
    if (i===0 && j===p.length-1) continue;
    const a=p[i],b=p[(i+1)%p.length],c=p[j],d=p[(j+1)%p.length];
    if (orient(a,b,c)*orient(a,b,d)<-1e-12 && orient(c,d,a)*orient(c,d,b)<-1e-12) throw new ValidationError('crossing',[label]);
  }
  return b;
}

export function buildModel(module, stencilInput, pcbInput, options = {}) {
  const thicknessParameter=customStencilParameters.customThickness;
  const cfg = { ...defaults, stencilThickness:thicknessParameter.value, ...options };
  validateParameters(cfg);
  if(!Number.isFinite(cfg.stencilThickness)||cfg.stencilThickness<thicknessParameter.min||cfg.stencilThickness>thicknessParameter.max)
    throw new ValidationError('range',['customThickness'],{min:thicknessParameter.min,max:thicknessParameter.max});
  const sb = validPolygon(stencilInput, 'stencil-select'), pb = validPolygon(pcbInput, 'pcb-select');
  if (cfg.pcbEarRadius > Math.min(pb.width,pb.height)/3) throw new ValidationError('radius',['pcbEarRadius'],{limit:Math.floor(Math.min(pb.width,pb.height)/3*1000)/1000});
  const offset = [cfg.margin - sb.min[0], cfg.margin - sb.min[1]];
  const stencil = clean(stencilInput.map(p=>p.map((v,i)=>v+offset[i])));
  const pcb = clean(pcbInput.map(p=>p.map((v,i)=>v+offset[i])));
  const width = sb.width + 2*cfg.margin, height = sb.height + 2*cfg.margin;
  const { CrossSection: CS } = module;
  const owned = [], own = obj => { owned.push(obj); return obj; };
  try {
    const section = p => own(new CS([p], 'NonZero'));
    const s = section(stencil), p = section(pcb);
    for (const [cs,points,label] of [[s,stencil,'stencil-select'],[p,pcb,'pcb-select']]) {
      const parts = cs.decompose(); parts.forEach(own);
      if (parts.length !== 1 || Math.abs(cs.area()-Math.abs(area(points)))>0.02) throw new ValidationError('overlap',[label]);
    }
    if (own(p.subtract(s)).area() > 0.001) throw new ValidationError('outside',['pcb-select','stencil-select']);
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
    if (own(pocket.subtract(seat)).area()>0.001) throw new ValidationError('pocket',['pcbGap','stencil-select','pcb-select']);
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
    function earCenters(points, axis, fields) {
      const b=bounds(points), other=1-axis, mid=(b.min[other]+b.max[other])/2;
      const hits=[];
      for(let i=0;i<points.length;i++) {
        const a=points[i],c=points[(i+1)%points.length];
        if ((a[other]<=mid && c[other]>mid)||(c[other]<=mid && a[other]>mid)) hits.push(a[axis]+(c[axis]-a[axis])*(mid-a[other])/(c[other]-a[other]));
      }
      if(hits.length<2) throw new ValidationError('earPosition',fields);
      return [Math.min(...hits),Math.max(...hits)].map(v=>axis===0?[v,mid]:[mid,v]);
    }
    for (const [cs,axis,radius,bottom] of [[seat,0,cfg.stencilEarRadius,cfg.baseThickness-cfg.stencilEarDepth],
      [pocket,1,cfg.pcbEarRadius,cfg.baseThickness-cfg.pcbThickness-cfg.earExtra]]) {
      if(radius===0) continue;
      const fields=axis===0?['stencil-select','stencilEarRadius']:['pcb-select','pcbEarRadius'];
      const polys=cs.toPolygons();
      if(polys.length!==1) throw new ValidationError('earRegions',fields);
      for(const c of earCenters(polys[0],axis,fields)) {
        const ear=own(own(CS.circle(radius,64)).translate(c));
        if(own(ear.subtract(base2)).area()>0.0001) throw new ValidationError('earOutside',['margin',fields[1]]);
        cut(ear,bottom);
      }
    }
    if(solid.status()!=='NoError' || solid.volume()<=0) throw new ValidationError('solid',['stencil-select','pcb-select']);
    const parts=solid.decompose(); parts.forEach(own);
    if(parts.length!==1) throw new ValidationError('disconnected',['margin','pcbEarRadius','stencilEarRadius']);
    const pcbRef=own(own(p.extrude(cfg.pcbThickness)).translate([0,0,cfg.baseThickness-cfg.pcbThickness]));
    const steelRef=own(own(s.extrude(cfg.stencilThickness)).translate([0,0,cfg.baseThickness]));
    const interference=Math.abs(own(solid.intersect(pcbRef)).volume())+Math.abs(own(solid.intersect(steelRef)).volume());
    if(interference>0.001) throw new ValidationError('interference',['pcbGap','stencilGap','stencil-select','pcb-select']);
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
