import { dist, roleOf, stitch } from './contours.js';

const MAGIC = 'BE == Binary EDIF File\x1a';
const decoder = new TextDecoder('gb18030');
export function isBinaryCam(bytes) {
  return bytes.length >= MAGIC.length && [...MAGIC].every((c, i) => bytes[i] === c.charCodeAt(0));
}

// CircuitCAM CAM_V0 token stream. Symbols and named-object references are local
// to each file; do not use fixed symbol IDs, record offsets, or inferred sizes.
export function decodeBinaryCam(input) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  if (!isBinaryCam(bytes)) throw new Error('不是 CircuitCAM 二进制 CAM 文件。');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let pos = MAGIC.length, tokens = 0;
  function fail(message) { throw new Error(`二进制 CAM：${message}（字节 ${pos}）`); }
  function need(n) { if (pos + n > bytes.length) fail('文件截断'); }
  function number(method, size) { need(size); const v = view[method](pos, true); pos += size; if (!Number.isFinite(v)) fail('数值无效'); return v; }
  const u32 = () => number('getUint32', 4);
  function string() {
    const start = pos;
    while (pos < bytes.length && bytes[pos] !== 0) { if (pos - start > 65536) fail('字符串过长'); pos++; }
    need(1); const value = decoder.decode(bytes.subarray(start, pos)); pos++; return value;
  }
  if (u32() !== 0) fail('不支持的文件版本');
  const symbolCount = u32();
  if (!symbolCount || symbolCount > 256) fail('不支持的符号表大小');
  const symbols = Array.from({ length: symbolCount }, string);
  const objectCount = u32();
  if (objectCount > 500000) fail('对象数量过多');
  const roots = [], stack = [], objects = new Map(), refs = [];
  function symbol() {
    const index = number('getUint8', 1);
    if (index >= symbols.length) fail('符号引用越界');
    return symbols[index];
  }
  while (pos < bytes.length) {
    if (++tokens > 2000000) fail('记录数量过多');
    const offset = pos, tag = number('getUint8', 1), type = tag & 31, start = tag & 192;
    let value;
    switch (type) {
      case 0: if (tag !== 32) fail('未知控制标记'); break;
      case 1: value = { symbol: string() }; break;
      case 2: value = { id: u32(), name: string() }; break;
      case 3: value = { ref: u32() }; refs.push(value.ref); break;
      case 4: value = string(); break;
      case 5: value = { symbol: symbol() }; break;
      case 7: value = number('getInt8', 1); break;
      case 8: value = number('getInt16', 2); break;
      case 9: value = number('getInt32', 4); break;
      case 10: value = number('getFloat32', 4); break;
      case 11: value = number('getFloat64', 8); break;
      case 21: value = { keyword: symbol() }; if (!start) fail('缺少节点起始标记'); break;
      default: fail(`不支持的标记 0x${tag.toString(16)}`);
    }
    if (type === 21) {
      if (![64, 128].includes(start) || stack.length >= 128) fail('不支持的节点类型或嵌套过深');
      const node = { type: value?.keyword ?? '$list', values: value?.keyword ? [] : [value], offset };
      if (stack.length) stack.at(-1).values.push(node); else roots.push(node);
      stack.push(node);
    } else if (value !== undefined) {
      // 0x40 on an integer scalar denotes an integral real, not a new list.
      if (start && !(start === 64 && [7,8,9].includes(type))) fail('不支持的标量类型');
      if (!stack.length) fail('节点外存在数据');
      stack.at(-1).values.push(value);
      if (value?.id !== undefined) {
        if (value.id >= objectCount || objects.has(value.id)) fail('对象编号重复或越界');
        objects.set(value.id, stack.at(-1));
      }
    }
    if (tag & 32) { if (!stack.length) fail('多余的结束标记'); stack.pop(); }
  }
  if (stack.length || roots.length !== 1 || roots[0].type !== 'CAM_V0') fail('根节点或结束标记无效');
  if (objects.size !== objectCount || refs.some(id => !objects.has(id))) fail('对象表不完整或引用无效');
  return { root: roots[0], objects };
}

const children = (node, type) => node.values.filter(v => v?.type && (!type || v.type === type));
const identity = node => node.values.find(v => v?.id !== undefined);

export function parseBinaryCam(input, filename) {
  const { root, objects } = decodeBinaryCam(input);
  // Coordinates and signed circle radii are in metres, independent of the
  // Gerber/Excellon output-config units. Positive radius means CCW, negative CW.
  const MM = 1000, tolerance = 0.005;
  function error(message) { throw new Error(`二进制 CAM：${message}`); }
  function point(node) {
    if (node?.type !== 'ptr' || node.values.length !== 2 || !node.values.every(v => typeof v === 'number')) error('无效二维坐标');
    const p = node.values.map(v => v * MM);
    if (!p.every(v => Number.isFinite(v) && Math.abs(v) < 1000000)) error('坐标超出范围');
    return p;
  }
  function arc(points, node, end) {
    if (node.values.length !== 2 || typeof node.values[1] !== 'number') error('圆弧记录无效');
    const center = point(node.values[0]), signedRadius = node.values[1] * MM, radius = Math.abs(signedRadius);
    if (radius < 1e-7 || !points.length) error('圆弧半径或起点无效');
    const begin = points.at(-1);
    if ([begin, end].some(p => Math.abs(dist(p, center) - radius) > Math.max(tolerance, radius * 0.00001))) error('圆弧起终点与半径不一致');
    const start = Math.atan2(begin[1] - center[1], begin[0] - center[0]);
    let sweep = Math.atan2(end[1] - center[1], end[0] - center[0]) - start;
    if (signedRadius > 0) { while (sweep <= 1e-10) sweep += 2 * Math.PI; }
    else { while (sweep >= -1e-10) sweep -= 2 * Math.PI; }
    const step = Math.min(Math.PI / 36, 2 * Math.acos(Math.max(-1, 1 - tolerance / radius)));
    const n = Math.max(2, Math.ceil(Math.abs(sweep) / step));
    if (points.length + n > 100000) error('圆弧点数超过限制');
    for (let i = 1; i < n; i++) points.push([center[0] + radius * Math.cos(start + sweep * i / n), center[1] + radius * Math.sin(start + sweep * i / n)]);
    points.push(end);
  }
  function curve(node) {
    const points = [], items = node.values;
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item?.type === 'ptr') points.push(point(item));
      else if (item?.type === 'circle') {
        const next = items[i + 1];
        if (next?.type === 'ptr') { arc(points, item, point(next)); i++; }
        else if (i === items.length - 1 && node.type === 'closedCurve' && points.length) arc(points, item, points[0]);
        else error('圆弧缺少终点');
      } else error(`未支持的曲线图元 ${item?.type ?? '数值'}`);
    }
    if (points.length < 2) error('曲线点数不足');
    if (node.type === 'closedCurve' && dist(points[0], points.at(-1)) > 1e-7) points.push(points[0]);
    return points;
  }
  const layoutGroups = children(root, 'layouts');
  if (layoutGroups.length !== 1) error('布局表缺失或重复');
  if (layoutGroups[0].values.some(v=>v?.type!=='layout')) error('布局表含未知记录');
  const layouts = children(layoutGroups[0], 'layout').filter(l => children(l).some(g => ['levelObjects','instances'].includes(g.type) && g.values.length));
  if (layouts.length !== 1) error('需要一个非空主布局；暂不支持多布局拼装');
  const layout = layouts[0];
  if (layout.values.some(v=>v?.id===undefined && !['nets','instances','levelObjects'].includes(v?.type))) error('布局含未支持的数据或变换');
  if (children(layout, 'instances').some(g => g.values.length)) error('暂不支持布局实例或阵列');
  const layers = [];
  for (const group of children(layout, 'levelObjects')) {
    if (group.values.some(v=>v?.type!=='levelObject')) error('图层对象表含未知记录');
    for (const entry of children(group, 'levelObject')) {
    const ref = entry.values[0]?.ref, definition = objects.get(ref);
    if (definition?.type !== 'designLevel' || !identity(definition)) error('图形缺少有效图层引用');
    const name = identity(definition).name, paths = [], warnings = [];
    let blocked = false, flashes = 0;
    function geometry(node) {
      switch (node.type) {
        case 'curve': case 'closedCurve': paths.push(curve(node)); break;
        case 'path': {
          const curves = children(node).filter(n => ['curve', 'closedCurve'].includes(n.type));
          if (!curves.length || children(node).some(n => !['curve','closedCurve','drawAttribute','configItemRef'].includes(n.type))) error('路径包含未支持的图元或变换');
          curves.forEach(geometry); break;
        }
        case 'polygon':
          if (!node.values.length || node.values.some(v => v?.type !== 'closedCurve')) error('多边形包含未支持的图元');
          node.values.forEach(geometry); break;
        case 'rectangle': {
          if (node.values.length !== 2) error('矩形记录无效');
          const [a,b] = node.values.map(point); paths.push([a,[b[0],a[1]],b,[a[0],b[1]],a]); break;
        }
        case 'circle': {
          if (node.values.length !== 2 || typeof node.values[1] !== 'number') error('圆记录无效');
          const center = point(node.values[0]), r = Math.abs(node.values[1] * MM), start = [center[0] + r,center[1]], p = [start];
          arc(p,node,start); paths.push(p); break;
        }
        case 'flash': flashes++; break; // Aperture flashes are not mechanical outlines.
        default: error(`未支持的图形 ${node.type}`);
      }
    }
    for (const node of entry.values.slice(1)) {
      try { if (!node?.type) error('图层含未知数据'); geometry(node); }
      catch (e) { warnings.push(e.message); blocked = true; }
    }
    const role = /^CuttingOutside$/i.test(name) ? 'stencil' : roleOf(name);
    if (flashes) {
      warnings.push(`${flashes} 组闪光焊盘不作为机械轮廓。`);
      if (role === 'pcb' || role === 'stencil') blocked = true;
    }
    layers.push({ file: filename, name, layer: ref, source: 'CircuitCAM binary CAM_V0', role,
      ...stitch(paths), warnings: [...new Set(warnings)], blocked, flashes });
    }
  }
  if (!layers.length) error('没有可读取的图层');
  return layers;
}
