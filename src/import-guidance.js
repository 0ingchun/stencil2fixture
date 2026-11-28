export function missingOutlineMessage(items, selected, layers) {
  if (selected.stencil && selected.pcb) return '';
  const missing = ['stencil','pcb'].filter(role => !selected[role]);
  const labels = { stencil:'钢网外框', pcb:'PCB 板框' };
  const ambiguous = missing.filter(role => items.filter(c => c.role === role && !c.isInner && !c.duplicateOf).length > 1);
  if (ambiguous.length) return `${ambiguous.map(r=>labels[r]).join('和')}存在多个候选，无法唯一确定。请核对后选择实际使用的轮廓。`;
  if (layers.some(l => l.blocked)) return `尚未识别${missing.map(r=>labels[r]).join('和')}；部分图层含未支持的结构，详见文件解析详情。请补充同一坐标系的有效外框文件。`;
  if (!items.length) return '已读取文件，但没有可用于定位的闭合外框。焊盘开口和开放线不能确定钢片及 PCB 外形，请补充同一坐标系的外框文件。';
  return `尚未识别${missing.map(r=>labels[r]).join('和')}。请补充同一坐标系的外框文件，或在候选轮廓中核对选择。`;
}

