import './style.css';
import { defaults, binarySTL } from './model.js';
import { createViewer } from './viewer.js';
import { fileAccept } from './file-types.js';
import { missingOutlineMessage } from './import-guidance.js';
import { parameters, customStencilParameters, fieldLabel, ValidationError, validationMessage, validationHint } from './parameters.js';
import { translate } from './i18n.js';
import { initTheme } from './theme.js';
import { makeCustomStencil, customStencilError } from './custom-stencil.js';
import { alignmentSVG, alignmentPNG, bitmapSize } from './alignment.js';
import { createPlanView } from './plan-view.js';
import { language, languageMode, setLanguage, refreshLanguage, setText, setAttribute, localizedOption, bindStaticText } from './ui-language.js';

const icon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="3"/><rect x="8" y="9" width="8" height="6" rx="1"/><path d="M12 3v3m0 12v3M3 12h3m12 0h3"/></svg>';
document.querySelector('#app').innerHTML=`
<header class="topbar"><a class="brand" href="./">${icon}<span>stencil2fixture<small>钢网到夹具</small></span></a><span class="topnote">从制造文件，到你的工作台。</span><nav class="header-actions" aria-label="项目链接"><span class="local-badge">浏览器本地处理</span><a class="source-link" href="https://github.com/0ingchun/stencil2fixture" target="_blank" rel="noopener noreferrer">GitHub 开源 ↗</a><label class="preference-control"><span>语言</span><select id="language" class="language-select" aria-label="Language / 语言"><option value="auto">自动（系统）</option><option value="zh">中文</option><option value="en">English</option></select></label><label class="preference-control"><span>外观</span><select id="theme" class="language-select" aria-label="外观"><option value="auto">跟随系统</option><option value="light">浅色</option><option value="dark">深色</option></select></label></nav></header>
<main>
  <section class="intro"><div><p class="eyebrow">CAM / GERBER TO 3D PRINT</p><h1>为你的钢网，生成专属夹具。</h1><p>上传文件，自动读取外框与 PCB 位置。确认板厚，即可导出打印模型。</p></div><button id="demo" class="button subtle">载入示例</button></section>
  <div class="workspace">
    <aside class="sidebar">
      <section class="panel"><div class="panel-heading"><h2>导入制造文件</h2><span class="tag">本地解析</span></div>
        <label class="dropzone" id="dropzone" tabindex="0" role="button" aria-label="选择 CAM、Gerber 或 ZIP 文件">
          <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M8 11V5h11l6 6v16H8V21m11-16v7h6M3 16h14m-5-5 5 5-5 5"/></svg>
          <strong>拖入文件，或点击选择</strong><span>CircuitCAM · CAM350 · Gerber · ZIP</span><small>支持多文件 · 单文件不超过 32 MB</small>
          <input id="files" type="file" multiple accept="${fileAccept}" />
        </label>
        <div id="file-summary" class="file-summary">文件仅在你的浏览器内处理，不上传服务器。</div>
        <div class="public-sample"><a id="sample-download" href="./examples/sample-stencil.zip" download="sample-stencil.zip">下载公开测试样本 ZIP</a><p class="hint">上传样本即可解析二进制 CAM 并生成夹具。示例板厚暂用 1 mm，打印前请按实物确认。</p></div>
      </section>
      <section class="panel"><div class="panel-heading"><h2>识别结果</h2><span id="recognition" class="tag">等待文件</span></div>
        <label class="field">钢网外框来源<select id="stencil-mode"><option value="file">从文件读取</option><option value="custom">自定义钢网外框</option></select></label>
        <label class="field">钢网外框<select id="stencil-select" disabled><option value="">等待导入</option></select></label>
        <label class="field">PCB 板框<select id="pcb-select" disabled><option value="">等待导入</option></select></label>
        <button id="use-custom-stencil" class="text-button" hidden>缺少钢网外框？手动设置</button>
        <div id="custom-stencil-panel" class="custom-stencil-panel" hidden><p class="hint">宽、高请填写钢片实测尺寸；圆角半径为 0 表示直角。</p><div id="custom-stencil-fields" class="parameter-grid"></div><button id="center-pcb" class="text-button">恢复中心对齐</button><p class="hint">偏移表示 PCB 中心相对钢网中心的位置：正 X 向右，正 Y 向上；0 / 0 为中心对齐。请按实际钢网的开口位置核对。</p></div>
        <div class="dimensions"><div><span>钢网尺寸</span><span class="dimension-value"><strong id="stencil-size">—</strong> mm</span></div><div><span>PCB 尺寸</span><span class="dimension-value"><strong id="pcb-size">—</strong> mm</span></div><div><span>中心偏移 X / Y</span><span class="dimension-value"><strong id="pcb-offset">—</strong> mm</span></div></div>
        <p id="recognition-hint" class="hint">保留文件中的共同坐标原点。若图层含多个外框，请选择实际使用的一组。</p>
      </section>
      <section class="panel"><div class="panel-heading"><h2>打印设置</h2><span class="unit">mm</span></div>
        <label class="field primary-field">PCB 实际厚度<div class="number-wrap"><input id="pcbThickness" data-param type="number" min="0.2" max="10" step="0.1" value="1"/><span>mm</span></div></label>
        <p class="hint">二维文件通常不含板厚，默认 1.0 mm。槽深将跟随板厚，使 PCB 顶面与钢网支撑面齐平。</p>
        <details id="advanced"><summary>调整间隙与底座</summary><div id="advanced-fields" class="parameter-grid"></div><button id="reset" class="text-button">恢复默认参数</button></details>
      </section>
    </aside>
    <section class="main-column">
      <div class="preview-card"><div class="preview-toolbar"><div class="view-tabs"><button id="view3d" class="active" aria-pressed="true">三维模型</button><button id="view2d" aria-pressed="false">平面定位</button></div><span id="preview-label">尚未导入</span><button id="fit" class="viewer-action" title="重置视角">重置视角</button></div>
        <div class="viewport"><div id="viewer"></div><div id="plan" hidden></div><div id="plan-controls" hidden><button id="plan-out" class="viewer-action" aria-label="缩小平面图" disabled>−</button><output id="plan-scale" aria-label="相对适应窗口的缩放比例">100%</output><button id="plan-in" class="viewer-action" aria-label="放大平面图" disabled>+</button></div><div id="empty"><span>${icon}</span><h3>夹具预览将在这里生成</h3><p>导入你的钢网文件，或先载入示例。</p></div><div class="axis"><b class="axis-z">Z</b><b class="axis-y">Y</b><b class="axis-x">X</b></div><div id="preview-caption">拖动旋转 · 滚轮缩放 · 右键平移</div></div>
        <div class="preview-footer"><label><input id="show-refs" type="checkbox"/>显示 PCB / 钢网参考</label><span>只导出底座</span></div>
      </div>
      <div id="status" role="status" aria-live="polite" class="status neutral"><span id="status-message">准备就绪。支持带有钢网外框和 PCB 板框的文件。</span><div id="error-actions" hidden></div></div>
      <section class="output-card"><div><p class="eyebrow">READY FOR YOUR WORKBENCH</p><h2>打印你的夹具</h2><p id="output-summary">生成后可下载 STL，按毫米导入切片软件。</p></div><div class="export-actions"><button id="download-stl" class="button primary" disabled>下载打印 STL</button><div><button id="download-report" class="text-button" disabled>参数与检查报告</button><button id="download-svg" class="text-button" disabled>定位图 SVG</button></div></div></section>
      <section class="paper-card"><div class="panel-heading"><h2>纸张比对</h2><button id="download-png" class="button subtle" disabled>导出定位图 PNG</button></div><p id="paper-size" class="hint">生成后可导出带校准尺的白底位图。</p><p class="hint">按“实际大小 / 100%”打印，关闭“适应纸张”。先量图中横向 50 mm、纵向 10 mm 校准尺，再比对实物。图片软件若忽略分辨率，请按标注的整图尺寸设置；超出纸张时选大纸或等比例分块打印。预览缩放不影响导出。</p><p id="paper-status" class="hint" role="status" aria-live="polite"></p></section>
      <section class="usage"><div><span class="usage-icon">⌖</span><h3>靠左下定位</h3><p>钢网和 PCB 都贴紧左侧、下侧基准。间隙只向右、上增加。</p></div><div><span class="usage-icon">▱</span><h3>平底朝下打印</h3><p>一体底座与盲取件槽。先试装，确认顶面平齐，再固定钢网。</p></div><div><span class="usage-icon">⊞</span><h3>核对后再刷膏</h3><p>透过钢网核对焊盘位置，用胶带固定。适用于底面无元件的裸板。</p></div></section>
      <details class="diagnostics"><summary>文件解析详情与支持范围</summary><p>支持 CircuitCAM 二进制 CAM_V0、CAM350 7.x / 9.5.1 / 10.7 ASCII 的机械轮廓，以及 Gerber 直线、圆弧和区域边界（兼容旧式 G70/G71 单位声明）。未知 CAM 格式、变换 / 重复阵列等未支持结构会明确报错。开放线、焊盘和钻孔不作为外框；只使用所选外轮廓，不挖 PCB 内孔。</p><ul id="messages"><li>尚未导入文件。</li></ul></details>
    </section>
  </div>
</main><footer><span>stencil2fixture / 钢网到夹具</span><span>尺寸单位 mm · 本地生成 · 无需账号</span></footer>`;

const $=s=>document.querySelector(s), fmt=n=>Number(n).toFixed(3).replace(/\.?0+$/,'');
for(const [key,p] of Object.entries(parameters)) {
  if(key==='pcbThickness') {
    Object.assign($('#pcbThickness'),{min:p.min,max:p.max,step:p.step,value:p.value});continue;
  }
  const l=document.createElement('label');l.className='field';
  const label=document.createElement('span');setText(label,p.zh);l.append(label);
  const i=document.createElement('input');Object.assign(i,{id:key,type:'number',min:p.min,max:p.max,step:p.step,value:p.value});i.dataset.param='';l.append(i);$('#advanced-fields').append(l);
}
for(const [key,p] of Object.entries(customStencilParameters)) {
  const label=document.createElement('label');label.className='field';
  const title=document.createElement('span');setText(title,p.zh);label.append(title);
  const input=document.createElement('input');Object.assign(input,{id:key,type:'number',min:p.min,max:p.max,step:p.step,value:p.value});input.dataset.customStencil='';label.append(input);$('#custom-stencil-fields').append(label);
}
const thicknessHint=document.createElement('p');thicknessHint.className='hint';
setText(thicknessHint,'钢网厚度默认 0.12 mm，请按实物修改。厚度用于三维钢网参考模型及干涉检查，并写入报告；PCB 槽深由“PCB 实际厚度”决定。');
$('#custom-stencil-fields').after(thicknessHint);
// Use the same unit suffix for every length input, including custom geometry.
for(const input of document.querySelectorAll('input[type="number"]')) {
  let wrap=input.closest('.number-wrap');
  if(!wrap){wrap=document.createElement('div');wrap.className='number-wrap';input.replaceWith(wrap);wrap.append(input,document.createElement('span'));}
  const unit=wrap.querySelector('span');unit.textContent='mm';unit.id=`${input.id}-unit`;
  input.dataset.unitId=unit.id;input.setAttribute('aria-describedby',unit.id);
}
// Error descriptions must not become part of a control's accessible name.
for(const input of document.querySelectorAll('.field input,.field select')) {
  const field=input.closest('.field');let label=field.firstChild;
  if(label.nodeType===Node.TEXT_NODE){const span=document.createElement('span');field.replaceChild(span,label);span.append(label);label=span;}
  label.id=`${input.id}-label`;setText(label,fieldLabel(input.id));input.setAttribute('aria-labelledby',label.id);
}
const planView=createPlanView($('#plan'),(zoom,ready)=>{
  setText('#plan-scale',`${Math.round(zoom*100)}%`);$('#plan-out').disabled=!ready||zoom<=.25;$('#plan-in').disabled=!ready||zoom>=16;
});
let viewer, activeView='3d';
try {viewer=createViewer($('#viewer'));} catch {$('#view3d').disabled=true;setAttribute('#view3d','title','此浏览器没有可用的 WebGL，仍可使用平面预览和 STL 导出。');setView('2d');}
let worker, seq=0, pending=new Map();
function startWorker(){worker=new Worker(new URL('./worker.js',import.meta.url),{type:'module'});worker.onmessage=({data})=>{
  const task=pending.get(data.id);if(!task)return;clearTimeout(task.timer);pending.delete(data.id);data.error?task.reject(Object.assign(new Error(data.error.message),data.error)):task.resolve(data.result);
};worker.onerror=()=>resetWorker('后台处理失败，请重新导入文件。');}
function resetWorker(message){worker?.terminate();for(const task of pending.values()){clearTimeout(task.timer);task.reject(new Error(message));}pending.clear();startWorker();}
function request(type,payload){return new Promise((resolve,reject)=>{const id=++seq;const timer=setTimeout(()=>resetWorker('文件处理超时，请减少文件或选择更简单的轮廓。'),45000);pending.set(id,{resolve,reject,timer});worker.postMessage({id,type,payload});});}
startWorker();
let imported=null,result=null,revision=0,importRevision=0,timer,isDemo=false,svgText='',customStencil=null,pngBusy=false;
function clearFieldErrors(){
  for(const el of document.querySelectorAll('[aria-invalid="true"]')){el.removeAttribute('aria-invalid');if(el.dataset.unitId)el.setAttribute('aria-describedby',el.dataset.unitId);else el.removeAttribute('aria-describedby');}
  for(const note of document.querySelectorAll('.field-error'))note.remove();
  $('#error-actions').replaceChildren();$('#error-actions').hidden=true;
}
function status(message,kind='neutral',fields=[],hint){
  clearFieldErrors();setText('#status-message',message);$('#status').className=`status ${kind}`;
  for(const id of [...new Set(fields)]) {
    const input=document.getElementById(id);if(!input||input.disabled)continue;
    const details=input.closest('details');if(details)details.open=true;
    input.setAttribute('aria-invalid','true');
    const note=document.createElement('small');note.id=`${id}-error`;note.className='field-error';setText(note,hint?()=>hint(id):message);
    input.closest('.field').append(note);input.setAttribute('aria-describedby',[input.dataset.unitId,note.id].filter(Boolean).join(' '));
    const button=document.createElement('button');button.className='error-link';
    setText(button,()=>`${translate('跳转到选项',language)} · ${fieldLabel(id,language)}`);
    button.onclick=()=>{if(details)details.open=true;input.scrollIntoView({block:'center',behavior:'smooth'});input.focus({preventScroll:true});};
    $('#error-actions').append(button);
  }
  $('#error-actions').hidden=!$('#error-actions').childElementCount;
}
function showError(error){status(()=>error.code?validationMessage(error,language):translate(error.message,language),'error',error.fields||[],id=>validationHint(error,id,language));}

function invalidate(){clearFieldErrors();revision++;result=null;svgText='';clearTimeout(timer);for(const id of ['download-stl','download-report','download-svg','download-png'])$('#'+id).disabled=true;setText($('#output-summary'),'等待生成有效模型。');setText('#paper-size','生成后可导出带校准尺的白底位图。');setText('#paper-status','');}
function updateStats(){const a=chosen('stencil'),b=chosen('pcb');setText($('#stencil-size'),a?`${fmt(a.bounds.width)} × ${fmt(a.bounds.height)}`:'—');setText($('#pcb-size'),b?`${fmt(b.bounds.width)} × ${fmt(b.bounds.height)}`:'—');setText($('#pcb-offset'),a&&b?[0,1].map(i=>fmt((b.bounds.min[i]+b.bounds.max[i]-a.bounds.min[i]-a.bounds.max[i])/2)).join(' / '):'—');}
function isCustomStencil(){return $('#stencil-mode').value==='custom';}
function chosen(role){return role==='stencil'&&isCustomStencil()?customStencil:imported?.items.find(c=>c.id===$(`#${role}-select`).value);}
function updateStencilMode(){
  const custom=isCustomStencil();$('#custom-stencil-panel').hidden=!custom;
  $('#stencil-select').closest('.field').hidden=custom;$('#stencil-select').disabled=custom||!imported;
  for(const input of document.querySelectorAll('[data-custom-stencil]'))input.disabled=!custom;
  $('#use-custom-stencil').hidden=custom||!chosen('pcb')||!!chosen('stencil');
}
function resetCustomStencil(){
  $('#stencil-mode').value='file';customStencil=null;
  for(const [id,p] of Object.entries(customStencilParameters))$('#'+id).value=p.value;
  updateStencilMode();
}
function updateRecognition(){
  const a=chosen('stencil'),b=chosen('pcb');
  setText($('#recognition'),a&&b&&a.custom?'自定义钢网':!a||!b?(imported?.items.length?'待补全轮廓':'缺少外框'):b.inference?'已推测板框':a.id===imported.selected.stencil&&b.id===imported.selected.pcb?'已自动识别':'已手动选择');
  setText($('#recognition-hint'),isCustomStencil()?'钢网外框由手动参数生成，PCB 使用所选板框。请核对钢片尺寸与摆放位置。':b?.inference?`从“${b.name}”层推测 PCB 外框：完整包围同一 CAM 的锡膏轮廓。请核对板边及尺寸；需要时可用下拉框更正。`:'保留文件中的共同坐标原点。已选中的轮廓无需重复选择；有多个外框时可手动更正。');
}
function showMessages(){const ul=$('#messages');ul.replaceChildren();
  const messages=[...imported.messages,...imported.layers.flatMap(l=>[`${l.file.split('/').at(-1)} / ${l.name}：${l.loops.length} 个闭合轮廓，${l.open.length} 条开放路径${l.blocked?'（不可用于建模）':''}`, ...l.warnings])];
  for(const message of messages){const li=document.createElement('li');setText(li,message);ul.append(li);}
}
async function loadFiles(files,demo=false){
  // Snapshot live FileLists before yielding or clearing the file input.
  // A loader lets the public sample use the same import lifecycle, including
  // invalidation and revision checks if another file is chosen during fetch.
  if(typeof files!=='function')files=Array.from(files);
  const token=++importRevision;invalidate();isDemo=demo;imported=null;resetCustomStencil();viewer?.clear();planView.clear();$('#empty').hidden=false;
  for(const role of ['stencil','pcb']){$(`#${role}-select`).replaceChildren(localizedOption('正在解析…',''));$(`#${role}-select`).disabled=true;}
  updateStats();setText($('#recognition'),'解析中');setText($('#preview-label'),'解析中');status('正在读取文件与拼接闭合轮廓…','busy');
  setText($('#recognition-hint'),'正在识别钢网和 PCB 外框…');
  try {
    if(typeof files==='function')files=await files();
    if(token!==importRevision)return;
    const payload=await Promise.all(Array.from(files).map(async f=>({name:f.name,data:await f.arrayBuffer()})));
    if(token!==importRevision)return;
    const data=await request('import',payload);if(token!==importRevision)return;
    imported=data;setText($('#file-summary'),`${demo?'示例 · ':''}${files.map(f=>f.name).join('、')} · ${data.items.length} 个候选轮廓`);
    for(const role of ['stencil','pcb']) {
      const select=$(`#${role}-select`);select.replaceChildren(localizedOption(`选择${role==='stencil'?'钢网外框':'PCB 板框'}`,''));select.disabled=false;
    }
  }catch(error){if(token!==importRevision)return;showError(error);setText($('#recognition'),'未识别');setText($('#preview-label'),'导入失败');setText($('#file-summary'),'文件未能导入，请查看提示。');setText($('#recognition-hint'),'请查看文件解析详情，补充支持的制造文件。');const li=document.createElement('li');setText(li,error.message);$('#messages').replaceChildren(li);for(const role of ['stencil','pcb'])$(`#${role}-select`).replaceChildren(localizedOption('未找到可用轮廓',''));return;}
  // Keep file names as text nodes, never interpolate untrusted names into HTML.
  for(const role of ['stencil','pcb']) {
    const select=$(`#${role}-select`);select.disabled=false;
    const sorted=imported.items.filter(c=>!c.duplicateOf&&(role!=='pcb'||!c.isInner)).sort((a,b)=>Number(!!(b.role===role||role==='pcb'&&b.inference))-Number(!!(a.role===role||role==='pcb'&&a.inference))||b.bounds.width*b.bounds.height-a.bounds.width*a.bounds.height);
    for(const c of sorted)select.add(localizedOption(`${c.name}${c.inference?'（推测板框）':''} · #${c.index+1} · ${fmt(c.bounds.width)} × ${fmt(c.bounds.height)} mm · ${c.file.split('/').at(-1)}`,c.id));
    select.value=imported.selected[role]||'';
  }
  showMessages();
  scheduleBuild();
}
function scheduleBuild(){
  invalidate();customStencil=null;updateStencilMode();viewer?.clear();planView.clear();$('#empty').hidden=false;
  const pcb=chosen('pcb');let customError;
  if(isCustomStencil()&&pcb){
    try {customStencil=makeCustomStencil(pcb,Object.fromEntries([...document.querySelectorAll('[data-custom-stencil]')].map(el=>[el.id,el.value===''?NaN:Number(el.value)])));}
    catch(error){customError=error;}
  }
  updateStats();updateRecognition();
  if(customError){showError(customError);setText('#preview-label','需要调整');return;}
  const a=chosen('stencil'),b=pcb;
  if(!a||!b){
    setText('#preview-label','等待轮廓');
    const message=isCustomStencil()&&!b?'自定义钢网需要先选定 PCB 板框。':imported?missingOutlineMessage(imported.items,{stencil:a?.id,pcb:b?.id},imported.layers):'请先导入制造文件。';
    status(()=>translate(message,language)+(!a&&b&&!isCustomStencil()?translate('也可以选择“自定义钢网外框”，填写钢片尺寸和 PCB 相对位置。',language):''),imported?'error':'neutral',imported?.items.length?[...(!a&&!isCustomStencil()?['stencil-select']:[]),...(!b?['pcb-select']:[])]:[]);return;
  }
  const rev=revision;status('正在生成夹具并检查实体…','busy');setText('#preview-label','生成中');
  timer=setTimeout(()=>generate(rev,a,b),180);
}
async function generate(rev,a,b){
  try {
    if(a.id===b.id)throw new ValidationError('same',['stencil-select','pcb-select']);
    const options=Object.fromEntries([...document.querySelectorAll('[data-param]')].map(el=>[el.id,el.value===''?NaN:Number(el.value)]));
    if(a.custom)options.stencilThickness=a.custom.thickness;
    const data=await request('build',{stencil:a.points,pcb:b.points,options});if(rev!==revision)return;
    result=data;result.report.source={stencil:a.custom?{type:'custom',...a.custom}:{file:a.file,layer:a.name,contour:a.index},pcb:{file:b.file,layer:b.name,contour:b.index,inferred:!!b.inference,inference:b.inference??null},demo:isDemo};
    $('#empty').hidden=true;viewer?.show(data);viewer?.references($('#show-refs').checked);makePlan(data);
    setText($('#preview-label'),isDemo?'示例 · mm':'你的夹具 · mm');
    const size=data.report.bounds.max.map(fmt).join(' × ');
    setText($('#output-summary'),`${size} mm · ${(data.report.volume/1000).toFixed(1)} cm³ · ${data.report.triangles.toLocaleString()} 个三角面`);
    for(const id of ['download-stl','download-report','download-svg'])$('#'+id).disabled=false;
    $('#download-png').disabled=pngBusy;
    const message=`${isDemo?'示例模型':'夹具'}已生成：单个实体，参考模型无体积干涉。${b.inference?'PCB 板框为自动推测，请核对板边及尺寸。':''}${isDemo?'请上传自己的文件后再打印。':'请在实际打印后试装核对尺寸。'}`;
    status(()=>translate(message,language)+(a.custom?translate('当前使用自定义钢网外框，请按实物核对尺寸与摆放位置。',language):''),'success');
  }catch(error){if(rev!==revision)return;showError(a.custom?customStencilError(error):error);setText($('#preview-label'),'需要调整');}
}
function makePlan(data,preserve=false){
  svgText=alignmentSVG(data,language).svg;planView.load(svgText,preserve);
  const paper=alignmentSVG(data,language,true),size=bitmapSize(paper.width,paper.height);
  setText('#paper-size',()=>`${translate('整图打印尺寸（含校准尺）',language)}: ${fmt(paper.width)} × ${fmt(paper.height)} mm · ${size.dpi} dpi · ${size.width} × ${size.height} px`);
}
function setView(view){activeView=view;$('#viewer').hidden=view!=='3d';$('#plan').hidden=view!=='2d';$('#plan-controls').hidden=view!=='2d';$('.axis').hidden=view==='2d';for(const id of ['3d','2d']){$('#view'+id).classList.toggle('active',id===view);$('#view'+id).setAttribute('aria-pressed',String(id===view));}setText($('#preview-caption'),view==='3d'?'拖动旋转 · 滚轮缩放 · 右键平移':'拖动平移 · 滚轮 / 双指缩放 · 橙色为左下基准');}
function download(data,type,name){const url=URL.createObjectURL(new Blob([data],{type}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),10000);}
$('#files').addEventListener('change',e=>{if(e.target.files.length)loadFiles(e.target.files);e.target.value='';});
const zone=$('#dropzone');zone.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();$('#files').click();}});
zone.addEventListener('dragover',e=>{e.preventDefault();zone.classList.add('dragging');});zone.addEventListener('dragleave',()=>zone.classList.remove('dragging'));zone.addEventListener('drop',e=>{e.preventDefault();zone.classList.remove('dragging');if(e.dataTransfer.files.length)loadFiles(e.dataTransfer.files);});
window.addEventListener('dragover',e=>e.preventDefault());window.addEventListener('drop',e=>e.preventDefault());
$('#demo').onclick=()=>loadFiles(async()=>{
  let response;
  // Request the complete range so download managers leave this in-app read alone.
  try { response=await fetch($('#sample-download').href,{headers:{Range:'bytes=0-'},signal:AbortSignal.timeout(15000)}); }
  catch { throw new Error('公开样本下载失败，请检查网络后重试，或手动导入已下载的样本 ZIP。'); }
  if(!response.ok)throw new Error(`公开样本下载失败（HTTP ${response.status}），请稍后重试。`);
  const data=await response.arrayBuffer();
  if(!data.byteLength)throw new Error('公开样本下载为空，请重试或手动导入已下载的样本 ZIP。');
  return [new File([data],'sample-stencil.zip',{type:'application/zip'})];
},true);
for(const role of ['stencil','pcb'])$(`#${role}-select`).onchange=scheduleBuild;
$('#stencil-mode').onchange=scheduleBuild;
$('#use-custom-stencil').onclick=()=>{$('#stencil-mode').value='custom';scheduleBuild();$('#customWidth').focus();};
for(const input of document.querySelectorAll('[data-custom-stencil]'))input.addEventListener('input',scheduleBuild);
$('#center-pcb').onclick=()=>{$('#customOffsetX').value=0;$('#customOffsetY').value=0;scheduleBuild();};
document.querySelectorAll('[data-param]').forEach(el=>el.addEventListener('input',scheduleBuild));
$('#reset').onclick=()=>{for(const [key,value]of Object.entries(defaults))$('#'+key).value=value;scheduleBuild();};
$('#view3d').onclick=()=>setView('3d');$('#view2d').onclick=()=>setView('2d');$('#fit').onclick=()=>activeView==='2d'?planView.reset():viewer?.fit();$('#show-refs').onchange=e=>viewer?.references(e.target.checked);
$('#plan-in').onclick=()=>planView.zoomBy(1.25);$('#plan-out').onclick=()=>planView.zoomBy(.8);
$('#download-stl').onclick=()=>{if(result)download(binarySTL(result.mesh),'model/stl',`${isDemo?'DEMO_':''}PRINT_stencil2fixture_mm.stl`);};
$('#download-report').onclick=()=>{if(result)download(JSON.stringify(result.report,null,2),'application/json','stencil2fixture-report.json');};
$('#download-svg').onclick=()=>{if(result)download(svgText,'image/svg+xml','stencil2fixture-alignment.svg');};
$('#download-png').onclick=async()=>{
  if(!result||pngBusy)return;
  const rev=revision,paper=alignmentSVG(result,language,true);pngBusy=true;$('#download-png').disabled=true;setText('#paper-status','正在生成定位位图…');
  try {
    const png=await alignmentPNG(paper);if(rev!==revision)return;
    download(png.bytes,'image/png',`stencil2fixture-alignment_${fmt(paper.width)}x${fmt(paper.height)}mm_${png.dpi}dpi.png`);
    setText('#paper-status','位图已导出。请按整图尺寸打印，并先核对校准尺。');
  }catch{if(rev===revision)setText('#paper-status','位图导出失败，请重试；也可以下载定位图 SVG。');}
  finally{pngBusy=false;$('#download-png').disabled=!result;}
};

// Apply translations without recreating inputs, reimporting files or rebuilding geometry.
updateStencilMode();
bindStaticText(document.querySelector('#app'));
$('#language').value=languageMode;refreshLanguage();
$('#language').onchange=e=>setLanguage(e.target.value);
window.addEventListener('stencil2fixture-languagechange',()=>{if(result)makePlan(result,true);});
initTheme();
