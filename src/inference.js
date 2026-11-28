import { area, bounds, containsPolygon } from './contours.js';

// Fallback only within one CAM coordinate system. Keep the original layer role:
// an inferred enclosing outline is evidence, not an explicit board-layer label.
export function inferPCB(items, layers, selected) {
  if (selected.pcb || !selected.stencil || layers.some(l => l.role === 'pcb')) return selected;
  const stencil = items.find(c => c.id === selected.stencil);
  const source = layers[stencil.layerIndex];
  if (!['CircuitCAM binary CAM_V0', 'CAM350 ASCII'].includes(source.source)) return selected;
  const paste = layers.filter(l => l.file === stencil.file && l.role === 'paste');
  // Missing open/flash geometry must not silently weaken the enclosure check.
  if (!paste.length || paste.some(l => l.blocked || l.open.length || l.flashes)) return selected;
  const pads = paste.flatMap(l => [...l.loops, ...(l.smallLoops ?? [])]);
  if (pads.length < 3 || pads.some(p => Math.abs(area(p)) < 1e-8)) return selected;
  const padBounds = pads.map(bounds);
  const extent = bounds(padBounds.flatMap(b => [b.min, b.max]));
  const largestPadArea = pads.reduce((max, p) => Math.max(max, Math.abs(area(p))), 0);
  const possible = items.filter(c => c.file === stencil.file && c.role === 'unknown' &&
    !/text|silk|铜|copper|toplayer|bottomlayer|线路|丝印|文字|钻孔|drill|measure|fiducial|inscomp|hatch/i.test(c.name) &&
    c.bounds.min.every((v, i) => v < extent.min[i]) && c.bounds.max.every((v, i) => v > extent.max[i]) &&
    extent.width >= c.bounds.width * 0.5 && extent.height >= c.bounds.height * 0.5 &&
    Math.abs(area(c.points)) > largestPadArea * 4);
  // Bound expensive polygon checks; ambiguous or overly complex imports retain
  // manual selection instead of making a guess from only part of the geometry.
  const padPointCount = pads.reduce((n, p) => n + p.length, 0);
  const work = possible.reduce((n, c) => n + c.points.length * (padPointCount + stencil.points.length), 0);
  if (work > 10000000) return selected;
  const matches = possible.filter(c => containsPolygon(stencil.points, c.points) &&
    pads.every(p => containsPolygon(c.points, p)));
  if (matches.length !== 1) return selected;
  const pcb = matches[0];
  pcb.inference = { method: 'encloses-paste-contours', layers: paste.map(l => l.name), padCount: pads.length };
  return { ...selected, pcb: pcb.id };
}
