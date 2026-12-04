// Labels, limits and defaults are shared by the form and model validation.
export const parameters = {
  pcbThickness: {zh:'PCB 实际厚度',en:'PCB thickness',min:0.2,max:10,step:0.1,value:1},
  pcbGap: {zh:'PCB 总间隙',en:'PCB clearance',min:0,max:2,step:0.05,value:0.2},
  stencilGap: {zh:'钢网总间隙',en:'Stencil clearance',min:0,max:3,step:0.05,value:0.4},
  baseThickness: {zh:'支撑面高度',en:'Support height',min:1,max:30,step:0.2,value:3},
  rimHeight: {zh:'挡边高度',en:'Rim height',min:0.2,max:5,step:0.2,value:0.6},
  margin: {zh:'外围边距',en:'Outer margin',min:2,max:50,step:1,value:10},
  pcbEarRadius: {zh:'PCB 取件槽半径',en:'PCB removal slot radius',min:0,max:15,step:0.5,value:3},
  stencilEarRadius: {zh:'钢网取件槽半径',en:'Stencil removal slot radius',min:0,max:25,step:0.5,value:8},
  earExtra: {zh:'PCB 槽下额外深度',en:'Extra depth below PCB',min:0,max:10,step:0.2,value:1},
  stencilEarDepth: {zh:'钢网取件槽深度',en:'Stencil removal slot depth',min:0,max:10,step:0.2,value:2},
};
export const defaults=Object.fromEntries(Object.entries(parameters).map(([id,p])=>[id,p.value]));
export const customStencilParameters={
  customWidth:{zh:'钢网宽度',en:'Stencil width',min:2,max:1000,step:1,value:''},
  customHeight:{zh:'钢网高度',en:'Stencil height',min:2,max:1000,step:1,value:''},
  customThickness:{zh:'钢网厚度',en:'Stencil thickness',min:0.01,max:5,step:0.01,value:0.12},
  customRadius:{zh:'钢网圆角半径',en:'Stencil corner radius',min:0,max:500,step:0.5,value:0},
  customOffsetX:{zh:'PCB 中心偏移 X',en:'PCB center offset X',min:-1000,max:1000,step:0.5,value:0},
  customOffsetY:{zh:'PCB 中心偏移 Y',en:'PCB center offset Y',min:-1000,max:1000,step:0.5,value:0},
};
export function fieldLabel(id,lang='zh') {
  return parameters[id]?.[lang] ?? customStencilParameters[id]?.[lang] ?? ({'stencil-mode':{zh:'钢网外框来源',en:'Stencil outline source'},'stencil-select':{zh:'钢网外框',en:'Stencil outline'},'pcb-select':{zh:'PCB 板框',en:'PCB outline'}}[id]?.[lang]) ?? id;
}
const number=v=>Number(v.toFixed(3));
export function validationMessage(error,lang='zh') {
  const p=error.params||{}, f=id=>`“${fieldLabel(id,lang)}”`, field=f(error.fields?.[0]);
  const alternatives=(error.fields||[]).slice(1).map(f);
  const messages={
    customRadius:[`${f('customRadius')}不能大于钢网宽、高较小值的一半（${p.limit} mm）。请减小圆角或增大宽、高。`,`${f('customRadius')} must not exceed half the shorter stencil side (${p.limit} mm). Reduce the radius or increase the width and height.`],
    customOutside:[`PCB 不在自定义钢网外框内。请增大${f('customWidth')}或${f('customHeight')}，减小${f('customRadius')}，或调整${f('customOffsetX')}和${f('customOffsetY')}。`,`The PCB is not inside the custom stencil outline. Increase ${f('customWidth')} or ${f('customHeight')}, reduce ${f('customRadius')}, or adjust ${f('customOffsetX')} and ${f('customOffsetY')}.`],
    customPocket:[`PCB 定位槽越过自定义钢网支撑区。请减小${f('pcbGap')}，增大钢网宽、高，或调整 PCB 中心偏移。`,`The PCB pocket extends beyond the custom stencil support area. Reduce ${f('pcbGap')}, increase the stencil width and height, or adjust the PCB center offsets.`],
    range:[`${field}无效，请输入 ${p.min}–${p.max} mm 之间的数值。`,`${field} is invalid. Enter a value from ${p.min} to ${p.max} mm.`],
    floor:[`定位槽及取件槽底部需保留至少 0.8 mm。请将${f('baseThickness')}增加至至少 ${p.required} mm${alternatives.length?`；或减小${alternatives.join('、')}`:''}。请勿为消除报错而修改实测的${f('pcbThickness')}。`,`Leave at least 0.8 mm below the PCB pocket and removal slots. Increase ${f('baseThickness')} to at least ${p.required} mm${alternatives.length?`, or reduce ${alternatives.join(' / ')}`:''}. Keep ${f('pcbThickness')} equal to the measured board thickness.`],
    margin:[`${f('margin')}需大于 ${p.required} mm（${f('stencilEarRadius')} + ${f('stencilGap')} + 0.8 mm）。请增加${f('margin')}或减小后两项。`,`${f('margin')} must exceed ${p.required} mm (${f('stencilEarRadius')} + ${f('stencilGap')} + 0.8 mm). Increase ${f('margin')} or reduce the other two settings.`],
    radius:[`${f('pcbEarRadius')}过大，请减小至 ${p.limit} mm 以内（PCB 短边的 1/3）。`,`${f('pcbEarRadius')} is too large. Reduce it to at most ${p.limit} mm (one third of the shorter PCB side).`],
    same:[`${f('stencil-select')}与${f('pcb-select')}不能选择同一条轮廓。请在“识别结果”中更正。`,`${f('stencil-select')} and ${f('pcb-select')} cannot use the same contour. Correct the selection under “Detected outlines”.`],
    polygon:[`${field}轮廓无效或超过 5000 个点，请重新选择有效外框。`,`${field} is invalid or exceeds 5,000 points. Select a valid outline.`],
    size:[`${field}尺寸超出 2–1000 mm，请核对原文件单位并重新导入。`,`${field} is outside 2–1,000 mm. Check the source file units and import it again.`],
    crossing:[`${field}轮廓自相交，请选择独立闭合外框。`,`${field} intersects itself. Select a separate closed outline.`],
    overlap:[`${field}轮廓不单一或存在重叠，请选择有效外框。`,`${field} contains multiple regions or overlaps. Select a valid outline.`],
    outside:[`${f('pcb-select')}不在${f('stencil-select')}内。请核对这两个选项；原文件需使用相同坐标原点。`,`${f('pcb-select')} is not inside ${f('stencil-select')}. Check both selections and ensure the source files share the same coordinate origin.`],
    pocket:[`PCB 定位槽越过钢网支撑区。请减小${f('pcbGap')}，或核对${f('stencil-select')}与${f('pcb-select')}。`,`The PCB pocket extends beyond the stencil support area. Reduce ${f('pcbGap')} or check ${f('stencil-select')} and ${f('pcb-select')}.`],
    earPosition:[`无法为${field}自动定位取件槽，请核对轮廓，或将${f(error.fields?.[1])}设为 0。`,`Cannot place removal slots on ${field}. Check the outline or set ${f(error.fields?.[1])} to 0.`],
    earRegions:[`${field}偏移后包含多个区域。请核对轮廓，或将${f(error.fields?.[1])}设为 0。`,`${field} has multiple regions after applying clearance. Check the outline or set ${f(error.fields?.[1])} to 0.`],
    earOutside:[`取件槽越过底座边缘，请增加${f('margin')}或减小${f(error.fields?.[1])}。`,`A removal slot extends beyond the base. Increase ${f('margin')} or reduce ${f(error.fields?.[1])}.`],
    solid:[`夹具实体构建失败，请核对${f('stencil-select')}与${f('pcb-select')}。`,`Could not build a solid fixture. Check ${f('stencil-select')} and ${f('pcb-select')}.`],
    disconnected:[`夹具变成多个分离实体，请增加${f('margin')}，或减小${f('pcbEarRadius')}和${f('stencilEarRadius')}。`,`The fixture contains disconnected solids. Increase ${f('margin')} or reduce ${f('pcbEarRadius')} and ${f('stencilEarRadius')}.`],
    interference:[`参考 PCB 或钢网与底座发生体积干涉，请核对${f('pcbGap')}、${f('stencilGap')}及所选轮廓。`,`The reference PCB or stencil intersects the base. Check ${f('pcbGap')}, ${f('stencilGap')} and the selected outlines.`],
  };
  return messages[error.code]?.[lang==='en'?1:0] ?? error.message;
}
export class ValidationError extends Error {
  constructor(code,fields,params={}) {
    const detail={code,fields,params};super(validationMessage(detail));
    Object.assign(this,detail);this.name='ValidationError';
  }
}
export function validationHint(error,id,lang='zh') {
  const label=fieldLabel(id,lang), p=error.params||{};
  if(error.code==='floor')return id==='baseThickness'
    ?(lang==='en'?`Increase ${label} to at least ${p.required} mm.`:`请将“${label}”增加至至少 ${p.required} mm。`)
    :(lang==='en'?`Reduce ${label} to leave at least 0.8 mm below the slot.`:`可减小“${label}”，使槽底保留至少 0.8 mm。`);
  if(error.code==='margin')return id==='margin'
    ?(lang==='en'?`${label} must exceed ${p.required} mm.`:`“${label}”需大于 ${p.required} mm。`)
    :(lang==='en'?`Reduce ${label}, or increase Outer margin.`:`可减小“${label}”，或增加“外围边距”。`);
  return validationMessage(error,lang);
}
export function validateParameters(cfg) {
  for(const [id,p] of Object.entries(parameters)) {
    if(!Number.isFinite(cfg[id])||cfg[id]<p.min||cfg[id]>p.max)throw new ValidationError('range',[id],{min:p.min,max:p.max});
  }
  const pcbDepth=cfg.pcbThickness+(cfg.pcbEarRadius>0?cfg.earExtra:0);
  const steelDepth=cfg.stencilEarRadius>0?cfg.stencilEarDepth:0;
  const required=Math.max(pcbDepth,steelDepth)+0.8;
  if(cfg.baseThickness+1e-9<required) {
    const fields=['baseThickness'];
    if(cfg.pcbEarRadius>0&&cfg.earExtra>0&&cfg.baseThickness-pcbDepth<0.8-1e-9)fields.push('earExtra');
    if(cfg.stencilEarRadius>0&&cfg.baseThickness-steelDepth<0.8-1e-9)fields.push('stencilEarDepth');
    throw new ValidationError('floor',fields,{required:Math.ceil((required-1e-9)*1000)/1000});
  }
  const margin=cfg.stencilEarRadius+cfg.stencilGap+0.8;
  if(cfg.margin<=margin)throw new ValidationError('margin',['margin','stencilEarRadius','stencilGap'],{required:number(margin)});
}
