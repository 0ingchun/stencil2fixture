import { bounds, clean, dist, roleOf, stitch, containsPolygon } from './contours.js';

export function parseCam(text, filename) {
  if (!/^\*STATUS/m.test(text) || !/\*GRAPHIC\s/.test(text)) {
    if (/^\s*\{/.test(text) && /"outputs"\s*:/.test(text) && /"output_type"\s*:/.test(text)) throw new Error('此 .cam 是 EAGLE 导出作业配置，不包含钢网几何。请导入该作业输出的 Gerber 文件。');
    throw new Error('此 CAM 不是支持的 CAM350 ASCII 格式。请使用压缩包里的 “-350.cam”，或从 CAM 软件导出 ASCII CAM / Gerber 轮廓。');
  }
  // Database ticks, not display units. The 9.5.1 and 10.7 public samples were
  // cross-checked against their Eagle source / matching Allegro Gerber.
  const version = text.match(/^VERSION\s+(\S+)/m)?.[1];
  if (!/^7\./.test(version || '') && !['9.5.1','10.7'].includes(version)) throw new Error(`CAM350 ${version || '未知版本'} 的坐标格式尚未验证，请导出 RS-274X Gerber 轮廓。`);
  // Assembly/composite geometry needs transform support, not just a version
  // whitelist. Refuse nonempty instance sections instead of dropping them.
  for (const section of ['COMPOSITES','SYMBOL_LIBRARY','CMP_LIST']) {
    const contents = text.match(new RegExp(`\\*${section}[^\\r\\n]*\\r?\\n([\\s\\S]*?)\\*END_${section}`))?.[1];
    if (contents?.trim()) throw new Error(`CAM 含未支持的组合 / 实例结构：${section}，请导出 Gerber 轮廓。`);
  }
  const scale = 0.000002;
  const layerBlock = text.match(/\*LAYERS[^\r\n]*\r?\n([\s\S]*?)\*END_LAYERS/);
  if (!layerBlock) throw new Error('CAM 缺少图层表。');
  const layers = new Map();
  for (const line of layerBlock[1].split(/\r?\n/)) {
    const m = line.match(/^(\d+)\s+("[^"]+"|\S+)/);
    if (m) layers.set(Number(m[1]), { name: m[2].replaceAll('"', ''), paths: [], unsupported: new Set() });
  }
  const graphic = text.match(/\*GRAPHIC\s*\r?\n([\s\S]*?)\*END_GRAPHIC/);
  if (!graphic) throw new Error('CAM 图形块不完整。');
  const records = graphic[1].replace(/\r/g, '').split(/\n(?=[A-Z*])/);
  let layer = null;
  for (const record of records) {
    const tokens = record.trim().split(/\s+/), cmd = tokens[0];
    if (cmd === 'LAYER') layer = layers.get(Number(tokens[1]));
    else if (cmd === 'LINE' || cmd === 'POLYGON') {
      const n = Number(tokens[1]);
      if (!Number.isInteger(n) || n < 2 || n > 200000 || tokens.length < 2 + n * 2) throw new Error('CAM 点列长度无效。');
      if (tokens.slice(2+n*2).some(t=>t!=='0')) throw new Error('CAM 点列含未支持的附加属性，请导出 Gerber 轮廓。');
      const p = [];
      for (let i = 0; i < n; i++) {
        const x = Number(tokens[2 + i * 2]) * scale, y = Number(tokens[3 + i * 2]) * scale;
        if (!Number.isFinite(x + y)) throw new Error('CAM 含无效坐标。');
        p.push([x, y]);
      }
      if (cmd === 'POLYGON' && dist(p[0], p.at(-1)) > 0.005) p.push(p[0]);
      layer?.paths.push(p);
    } else if (cmd === 'ARC') {
      // Verified record: center XY, start XY, end XY, positive CCW radius, 0.
      // Other arc encodings remain blocked until independently verified.
      const v=tokens.slice(1).map(Number);
      if(v.length!==8 || !v.every(Number.isFinite) || v[6]<=0 || v[7]!==0){layer?.unsupported.add('ARC 附加属性或方向');continue;}
      const center=v.slice(0,2).map(n=>n*scale),start=v.slice(2,4).map(n=>n*scale),end=v.slice(4,6).map(n=>n*scale),radius=v[6]*scale;
      if(Math.abs(dist(start,center)-radius)>0.005 || Math.abs(dist(end,center)-radius)>0.005)throw new Error('CAM 圆弧半径与端点不一致。');
      const angle=Math.atan2(start[1]-center[1],start[0]-center[0]);
      let sweep=Math.atan2(end[1]-center[1],end[0]-center[0])-angle;
      while(sweep<=1e-10)sweep+=Math.PI*2;
      const steps=Math.max(2,Math.ceil(sweep/Math.min(Math.PI/36,2*Math.acos(Math.max(-1,1-0.005/radius)))));
      if(!Number.isFinite(steps)||steps>20000)throw new Error('CAM 圆弧超过处理限制。');
      const p=[start];for(let i=1;i<steps;i++){const a=angle+sweep*i/steps;p.push([center[0]+radius*Math.cos(a),center[1]+radius*Math.sin(a)]);}p.push(end);layer?.paths.push(p);
    } else if (cmd === 'POLYTYPE' && tokens.length === 2 && tokens[1] === '0') {
      // Plain positive polygon. Voids and other polygon modes block the layer.
    } else if (!['APERID', 'WIDTH', 'FILL', 'GR_ID', ''].includes(cmd)) layer?.unsupported.add(cmd);
  }
  // PADS is a separate graphics section. Omitted flashes cannot serve as
  // complete evidence for mixed-layer PCB inference (but do not hide outlines).
  const hasPads = /\*PADS\d*\s+[1-9]\d*/.test(text);
  return [...layers.entries()].map(([id, l]) => {
    const result = stitch(l.paths);
    return { file: filename, name: l.name, source: 'CAM350 ASCII', role: roleOf(l.name), layer: id,
      ...result, flashes:hasPads?1:0, warnings: [...l.unsupported].map(c => `未支持的 CAM 图元：${c}`).concat(hasPads?['CAM 含独立焊盘记录，仅提取机械轮廓；不以不完整焊盘推测板框。']:[]), blocked: l.unsupported.size > 0 };
  }).filter(l => l.loops.length || l.smallLoops.length || l.open.length || l.blocked);
}

export function parseGerber(text, filename) {
  // Older Allegro writers put several extended commands inside one % block.
  // Aperture macros must stay intact: their bodies are not graphics commands.
  const commands = (text.match(/%[\s\S]*?%|[^%*]+\*/g) || []).flatMap(raw => {
    const s = raw.trim();
    if (!s.startsWith('%') || /^%\s*AM/.test(s)) return [s];
    return s.slice(1, -1).split('*').filter(p => p.trim()).map(p => `%${p.trim()}*%`);
  });
  const formats = commands.filter(s => /^%FS/.test(s));
  const fmt = formats[0]?.match(/^%FS([LT])([AI])X(\d)(\d)Y(\d)(\d)\*%$/);
  const units = commands.flatMap(s => {
    const mo = s.match(/^%MO(MM|IN)\*%$/);
    if (mo) return [mo[1]];
    if (s.startsWith('%') || /^G0?4/.test(s)) return [];
    return [...s.matchAll(/G(70|71)(?!\d)/g)].map(m => m[1] === '70' ? 'IN' : 'MM');
  });
  if (!fmt || !units.length) throw new Error('Gerber 缺少 FS 坐标格式或 MO / G70 / G71 单位声明；不猜测尺寸。请导出 RS-274X。');
  if (new Set(formats).size > 1 || new Set(units).size > 1) throw new Error('Gerber 坐标格式或单位声明冲突 / 中途切换，不猜测尺寸。');
  let hasFormat=false,hasUnit=false;
  for(const s of commands){
    if(s.startsWith('%FS'))hasFormat=true;
    if(/^%MO/.test(s)){
      if(!/^%MO(MM|IN)\*%$/.test(s))throw new Error('Gerber 单位声明无效。');
      hasUnit=true;
    }
    if(s.startsWith('%')||/^G0?4/.test(s))continue;
    if(/G(?:70|71)(?!\d)/.test(s))hasUnit=true;
    if(/[XY][+-]?[\d.]/.test(s)&&(!hasFormat||!hasUnit))throw new Error('Gerber 在坐标之前缺少格式或单位声明。');
  }
  if (fmt[2] !== 'A') throw new Error('暂不支持增量坐标 Gerber，请导出绝对坐标。');
  const scale = units[0] === 'IN' ? 25.4 : 1;
  function coord(raw, axis) {
    if (raw === undefined) return undefined;
    if (raw.includes('.')) return Number(raw) * scale;
    const dec = Number(fmt[axis === 'X' ? 4 : 6]), integer = Number(fmt[axis === 'X' ? 3 : 5]);
    const sign = raw.startsWith('-') ? -1 : 1;
    let s = raw.replace(/^[+-]/, '');
    if (fmt[1] === 'T') s = s.padEnd(integer + dec, '0');
    return sign * Number(s) / 10 ** dec * scale;
  }
  const paths = [], warnings = [], problems = [];
  let current = [0, 0], path = [], mode = 1, operation = 2, multi = false, flashes = 0;
  const flush = () => { if (path.length > 1) paths.push(path); path = []; };
  // Extended blocks remain intact, so aperture macro bodies cannot become geometry.
  let functionName = '';
  const setFunction = value => {
    if(functionName && functionName!==value)problems.push('FileFunction 图层属性冲突');
    functionName=value;
  };
  for (const raw of commands) {
    const s = raw.trim();
    if (s.startsWith('%')) {
      const ext = s.replace(/\s/g, '');
      const f = ext.match(/^%TF\.FileFunction,([^*]+)/); if (f) setFunction(f[1]);
      if (/^%(FS|MO|AD|AM|TF|TA|TO|TD|LN|IN)/.test(ext) || /^%LPD\*%$/.test(ext)) continue;
      if (/^%SF/.test(ext) && /^%SFA1(?:\.0+)?B1(?:\.0+)?\*%$/.test(ext)) continue;
      if (/^%MIA0B0\*%$|^%IPPOS\*%$|^%IR0\*%$|^%LMN\*%$|^%LR0(?:\.0+)?\*%$|^%LS1(?:\.0+)?\*%$|^%SR\*%$|^%OFA0(?:\.0+)?B0(?:\.0+)?\*%$/.test(ext)) continue;
      problems.push(`暂不支持指令 ${ext.slice(0, 50)}`); continue;
    }
    const cmd = s.replace(/\s/g, '').replace(/\*$/, '');
    if (/^G0?4/.test(cmd)) {
      const f = s.match(/^G0?4\s*#@!\s*TF\.FileFunction,([^*]+)/);
      if (f) setFunction(f[1].replace(/\s/g,''));
      continue;
    }
    if (/^M0?2$/.test(cmd)) { flush(); break; }
    const gs = [...cmd.matchAll(/G(\d+)/g)].map(m => Number(m[1]));
    for (const g of gs) {
      if ([1, 2, 3].includes(g)) mode = g;
      else if (g === 74) multi = false;
      else if (g === 75) multi = true;
      else if ([36, 37].includes(g)) flush();
      else if (![54, 55, 70, 71, 90].includes(g)) problems.push(`暂不支持 G${g}`);
    }
    const dm = cmd.match(/D(\d+)/), d = dm ? Number(dm[1]) : null;
    if (d !== null && d >= 10) continue;
    if (d !== null) {
      if (![1, 2, 3].includes(d)) { problems.push(`未知 D${d}`); continue; }
      operation = d;
    }
    const x = coord(cmd.match(/X([+-]?[\d.]+)/)?.[1], 'X');
    const y = coord(cmd.match(/Y([+-]?[\d.]+)/)?.[1], 'Y');
    if (x === undefined && y === undefined && d === null) continue;
    const target = [x ?? current[0], y ?? current[1]];
    if (!target.every(Number.isFinite)) throw new Error('Gerber 坐标无效。');
    if (operation === 2) { flush(); path = [target]; }
    else if (operation === 3) { flush(); flashes++; }
    else {
      if (!path.length) path = [current];
      if (mode === 1) path.push(target);
      else {
        const i = coord(cmd.match(/I([+-]?[\d.]+)/)?.[1] ?? '0', 'X');
        const j = coord(cmd.match(/J([+-]?[\d.]+)/)?.[1] ?? '0', 'Y');
        const options = multi ? [[i, j]] : [[i,j],[-i,j],[i,-j],[-i,-j]];
        let best = null;
        for (const [ox, oy] of options) {
          const center = [current[0] + ox, current[1] + oy], radius = dist(current, center);
          if (radius < 1e-8) continue;
          const start = Math.atan2(current[1] - center[1], current[0] - center[0]);
          let sweep = Math.atan2(target[1] - center[1], target[0] - center[0]) - start;
          if (mode === 2) { while (sweep >= -1e-10) sweep -= Math.PI * 2; }
          else { while (sweep <= 1e-10) sweep += Math.PI * 2; }
          if (!multi && Math.abs(sweep) > Math.PI / 2 + 0.002) continue;
          const err = Math.abs(dist(target, center) - radius);
          if (!best || err < best.err) best = { center, radius, start, sweep, err };
        }
        if (!best || best.err > Math.max(0.01, best.radius * 0.0001)) throw new Error('Gerber 圆弧起终点与圆心不一致。');
        const { center, radius, start, sweep } = best;
        const steps = Math.max(2, Math.ceil(Math.abs(sweep) / Math.min(Math.PI / 36, 2 * Math.acos(Math.max(-1, 1 - 0.005 / radius)))));
        if (steps > 20000) throw new Error('圆弧过大，超过处理限制。');
        for (let n = 1; n < steps; n++) path.push([center[0] + radius * Math.cos(start + sweep * n / steps), center[1] + radius * Math.sin(start + sweep * n / steps)]);
        path.push(target);
      }
    }
    current = target;
  }
  flush();
  if (!/M0?2\s*\*/.test(text)) problems.push('文件缺少 M02 结束标记');
  if (flashes) warnings.push(`${flashes} 个闪光焊盘不作为板框；只提取闭合线轮廓。`);
  const result = stitch(paths);
  const layerName = filename.split(/[\\/]/).at(-1);
  return [{ file: filename, name: layerName, source: 'Gerber RS-274X',
    role: roleOf(layerName, functionName), ...result, flashes, warnings: [...new Set([...warnings, ...problems])], blocked: problems.length > 0 }];
}

export function parseText(text, name) {
  return /^\*STATUS/m.test(text) || /\.cam$/i.test(name) ? parseCam(text, name) : parseGerber(text, name);
}

export function candidates(layers) {
  const items = layers.flatMap((l, layerIndex) => l.blocked ? [] : l.loops.map((p, index) => ({
    id: `${layerIndex}:${index}`, points: clean(p), bounds: bounds(p), layerIndex, index,
    role: l.role, file: l.file, name: l.name,
  })).filter(c => c.bounds.width >= 1 && c.bounds.height >= 1));
  const seen = new Map();
  for (const item of items.filter(c=>c.role==='pcb'||c.role==='stencil')) {
    // Only merge identical vertices in the same coordinate system/role. Never
    // deduplicate by size alone or align origins of separate files.
    const p=item.points;let start=0;
    for(let i=1;i<p.length;i++)if(p[i][0]<p[start][0]||(p[i][0]===p[start][0]&&p[i][1]<p[start][1]))start=i;
    const key=item.role+':'+JSON.stringify([...p.slice(start),...p.slice(0,start)]);
    if(seen.has(key))item.duplicateOf=seen.get(key);else seen.set(key,item.id);
    item.isInner = items.some(other=>other!==item && other.layerIndex===item.layerIndex && containsPolygon(other.points,item.points));
  }
  return items;
}

export function autoSelect(items) {
  items = items.filter(item=>!item.isInner&&!item.duplicateOf);
  // Prefer a pair from one CAM; never align origins of unrelated files independently.
  const ss = items.filter(c => c.role === 'stencil');
  const ps = items.filter(c => c.role === 'pcb');
  const work=ss.reduce((n,s)=>n+s.points.length*ps.reduce((k,p)=>k+p.points.length,0),0);
  if(work<=10000000){
    const pairs=ss.flatMap(s=>ps.filter(p=>containsPolygon(s.points,p.points)).map(p=>({stencil:s.id,pcb:p.id,sameFile:s.file===p.file})));
    const local=pairs.filter(p=>p.sameFile), choices=local.length?local:pairs;
    if(choices.length===1)return {stencil:choices[0].stencil,pcb:choices[0].pcb};
  }
  return { stencil: ss.length === 1 ? ss[0].id : '', pcb: ps.length === 1 ? ps[0].id : '' };
}
