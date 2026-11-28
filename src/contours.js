export const EPS = 0.005; // mm; only endpoint stitching, never guessed outline closure
export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export function bounds(points) {
  const min = [Infinity, Infinity], max = [-Infinity, -Infinity];
  for (const p of points) for (let i = 0; i < 2; i++) { min[i] = Math.min(min[i], p[i]); max[i] = Math.max(max[i], p[i]); }
  return { min, max, width: max[0] - min[0], height: max[1] - min[1] };
}
export function area(p) {
  return p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2;
}
export function clean(points) {
  const p = points.filter((v, i) => !i || dist(v, points[i - 1]) > 1e-7);
  if (p.length > 1 && dist(p[0], p.at(-1)) < EPS) p.pop();
  return area(p) < 0 ? p.reverse() : p;
}
export function stitch(paths) {
  const pending = paths.filter(p => p.length > 1).map(p => p.slice());
  const loops = [], open = [], smallLoops = [];
  while (pending.length) {
    let p = pending.pop();
    while (dist(p[0], p.at(-1)) > EPS) {
      // Join only unambiguous endpoints. Branches need an explicit outline layer.
      const matches = [];
      pending.forEach((q, i) => {
        if (dist(p.at(-1), q[0]) < EPS) matches.push([i, false]);
        else if (dist(p.at(-1), q.at(-1)) < EPS) matches.push([i, true]);
      });
      if (matches.length !== 1) break;
      const [i, reverse] = matches[0];
      const q = pending.splice(i, 1)[0];
      if (reverse) q.reverse();
      p.push(...q.slice(1));
    }
    if (dist(p[0], p.at(-1)) < EPS && p.length > 3) {
      p = clean(p);
      if (Math.abs(area(p)) > 0.05) loops.push(p);
      else smallLoops.push(p); // Not board candidates, but still relevant pad evidence.
    } else open.push(p);
  }
  return { loops: loops.sort((a, b) => Math.abs(area(b)) - Math.abs(area(a))), open, smallLoops };
}
export function roleOf(name, fileFunction = '') {
  // X2 attributes describe the layer, while a filename prefix may just be a
  // project name (e.g. LEDStencil-F_Cu.gbr). Also accepts X2-in-G04 attributes.
  const fn = fileFunction.split(',')[0].toLowerCase();
  if (fn === 'profile') return 'pcb';
  if (fn === 'solderpaste') return 'paste';
  if (/^(copper|soldermask|legend|drill|plated|nonplated|assemblydrawing|fabricationdrawing|glue|carbon|goldmask|peelablemask|heatsink|other)$/.test(fn)) return 'unknown';
  const base = name.split(/[\\/]/).at(-1);
  if (/(?:^|\.)(gtp|gbp|gpt|gpb)$|(?:^|[._ -])(?:[fb][._ -])?paste(?:[._ -]|$)|(?:top|bottom)[._ -]?paste|solderpaste|readypads|锡膏/i.test(base)) return 'paste';
  if (/\.(g[bt][los]|drl)$|(?:^|[._ -])(?:[fb][._ -])?(cu|copper|mask|silk(?:screen)?|legend)(?:[._ -]|$)|soldermask|silkscreen|铜层|丝印|阻焊/i.test(base)) return 'unknown';
  if (/(?:^|\.)(gko|oln|gml)$|edge[._ -]?cuts|(?:board|pcb)[._ -]?(outline|edges?)|outline[._ -]?size|profile|板框/i.test(base)) return 'pcb';
  const stem = base.replace(/\.(gbr|gerber|gbx|gbre|pho|art)$/i, '');
  if (/stencil|steel|钢网|^outline$|钢片/i.test(stem)) return 'stencil';
  return 'unknown';
}

// Strict containment: excludes coincident/touching and crossing outlines.
// Used for identifying internal PCB cutouts, not for guessing unknown layers.
export function containsPolygon(outer, inner) {
  const a = bounds(outer), b = bounds(inner);
  if (b.min.some((v,i)=>v<=a.min[i]+1e-6) || b.max.some((v,i)=>v>=a.max[i]-1e-6)) return false;
  const cross = (a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
  function inside(p) {
    let hit=false;
    for(let i=0,j=outer.length-1;i<outer.length;j=i++) {
      const a=outer[i],b=outer[j];
      if(Math.abs(cross(a,b,p))<1e-8 && p[0]>=Math.min(a[0],b[0])-1e-8 && p[0]<=Math.max(a[0],b[0])+1e-8 && p[1]>=Math.min(a[1],b[1])-1e-8 && p[1]<=Math.max(a[1],b[1])+1e-8)return false;
      if((a[1]>p[1])!==(b[1]>p[1]) && p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])hit=!hit;
    }
    return hit;
  }
  if(!inner.every(inside))return false;
  for(let i=0;i<outer.length;i++)for(let j=0;j<inner.length;j++) {
    const a=outer[i],b=outer[(i+1)%outer.length],c=inner[j],d=inner[(j+1)%inner.length];
    if(cross(a,b,c)*cross(a,b,d)<=0 && cross(c,d,a)*cross(c,d,b)<=0 &&
      Math.max(Math.min(a[0],b[0]),Math.min(c[0],d[0]))<=Math.min(Math.max(a[0],b[0]),Math.max(c[0],d[0])) &&
      Math.max(Math.min(a[1],b[1]),Math.min(c[1],d[1]))<=Math.min(Math.max(a[1],b[1]),Math.max(c[1],d[1])))return false;
  }
  return true;
}
