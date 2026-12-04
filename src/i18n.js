import { parameters, customStencilParameters } from './parameters.js';
import { readPreference, systemLanguage } from './preferences.js';

// Chinese source messages remain stable for parser consumers. Translate only
// complete known messages/templates; file and layer names are opaque values.
export const messages = [
  ['钢网厚度默认 0.12 mm，请按实物修改。厚度用于三维钢网参考模型及干涉检查，并写入报告；PCB 槽深由“PCB 实际厚度”决定。','Stencil thickness defaults to 0.12 mm; enter the measured value. It sets the 3D stencil reference thickness, is used in interference checks and is recorded in the report. PCB thickness determines the PCB pocket depth.'],
  ['缩小平面图','Zoom out'],['放大平面图','Zoom in'],['相对适应窗口的缩放比例','Zoom relative to fit view'],
  ['拖动平移 · 滚轮 / 双指缩放 · 橙色为左下基准','Drag to pan · Scroll / pinch to zoom · Orange: lower-left datum'],
  ['纸张比对','Compare on paper'],['导出定位图 PNG','Export alignment PNG'],
  ['生成后可导出带校准尺的白底位图。','Generate a model to export a white-background bitmap with calibration rulers.'],
  ['按“实际大小 / 100%”打印，关闭“适应纸张”。先量图中横向 50 mm、纵向 10 mm 校准尺，再比对实物。图片软件若忽略分辨率，请按标注的整图尺寸设置；超出纸张时选大纸或等比例分块打印。预览缩放不影响导出。','Print at Actual size / 100%, with Fit to page off. Measure the horizontal 50 mm and vertical 10 mm rulers before comparing with the part. If your image app ignores resolution, set the full image dimensions shown here. For large drawings, use larger paper or tiled printing at 100%. Preview zoom does not affect exports.'],
  ['整图打印尺寸（含校准尺）','Full print size (including rulers)'],
  ['正在生成定位位图…','Generating alignment bitmap…'],
  ['位图已导出。请按整图尺寸打印，并先核对校准尺。','Bitmap exported. Print at the full image dimensions and check the rulers first.'],
  ['位图导出失败，请重试；也可以下载定位图 SVG。','Bitmap export failed. Try again or download the alignment SVG.'],
  ['底座','Base'],['实线：PCB · 虚线：钢网 · 灰色：底座','Solid: PCB · Dashed: stencil · Gray: base'],
  ['钢网外框来源','Stencil outline source'],['从文件读取','Read from files'],['自定义钢网外框','Custom stencil outline'],
  ['缺少钢网外框？手动设置','Missing stencil outline? Set it manually'],
  ['宽、高请填写钢片实测尺寸；圆角半径为 0 表示直角。','Enter the measured steel sheet width and height. A corner radius of 0 gives square corners.'],
  ['恢复中心对齐','Center PCB'],
  ['偏移表示 PCB 中心相对钢网中心的位置：正 X 向右，正 Y 向上；0 / 0 为中心对齐。请按实际钢网的开口位置核对。','Offsets locate the PCB center relative to the stencil center: positive X is right, positive Y is up; 0 / 0 centers the PCB. Check against the actual stencil openings.'],
  ['自定义钢网','Custom stencil'],
  ['钢网外框由手动参数生成，PCB 使用所选板框。请核对钢片尺寸与摆放位置。','The stencil outline uses your manual settings; the PCB uses the selected contour. Check the steel sheet dimensions and placement.'],
  ['自定义钢网需要先选定 PCB 板框。','Select a PCB outline before using a custom stencil.'],
  ['也可以选择“自定义钢网外框”，填写钢片尺寸和 PCB 相对位置。',' You can also choose “Custom stencil outline” and enter the steel sheet dimensions and PCB offsets.'],
  ['当前使用自定义钢网外框，请按实物核对尺寸与摆放位置。',' A custom stencil outline is in use. Verify its dimensions and placement against the actual steel sheet.'],
  ['语言','Language'],['外观','Theme'],['跟随系统','System'],['自动（系统）','Auto (system)'],['浅色','Light'],['深色','Dark'],
  ['钢网到夹具','Stencil to fixture'],
  ['从制造文件，到你的工作台。','From manufacturing files to your workbench.'],
  ['项目链接','Project links'],['浏览器本地处理','Processed in your browser'],['GitHub 开源 ↗','GitHub ↗'],
  ['为你的钢网，生成专属夹具。','Make a fixture for your stencil.'],
  ['上传文件，自动读取外框与 PCB 位置。确认板厚，即可导出打印模型。','Upload files to detect outlines and PCB position. Confirm the board thickness, then export a printable model.'],
  ['载入示例','Load example'],['导入制造文件','Import manufacturing files'],['本地解析','Local processing'],
  ['选择 CAM、Gerber 或 ZIP 文件','Choose CAM, Gerber or ZIP files'],
  ['拖入文件，或点击选择','Drop files here or click to browse'],
  ['支持多文件 · 单文件不超过 32 MB','Multiple files · Up to 32 MB per file'],
  ['文件仅在你的浏览器内处理，不上传服务器。','Files stay in your browser and are never uploaded.'],
  ['下载公开测试样本 ZIP','Download public sample ZIP'],
  ['上传样本即可解析二进制 CAM 并生成夹具。示例板厚暂用 1 mm，打印前请按实物确认。','Import this sample to parse binary CAM and build a fixture. The example uses a 1 mm board thickness; confirm the actual thickness before printing.'],
  ['识别结果','Detected outlines'],['等待文件','Waiting for files'],['钢网外框','Stencil outline'],['PCB 板框','PCB outline'],
  ['等待导入','Waiting for import'],['钢网尺寸','Stencil size'],['PCB 尺寸','PCB size'],['中心偏移 X / Y','Center offset X / Y'],
  ['保留文件中的共同坐标原点。若图层含多个外框，请选择实际使用的一组。','The shared file origin is preserved. If there are multiple outlines, select the pair you will use.'],
  ['打印设置','Print settings'],
  ['二维文件通常不含板厚，默认 1.0 mm。槽深将跟随板厚，使 PCB 顶面与钢网支撑面齐平。','2D files usually omit board thickness; the default is 1.0 mm. The pocket follows this thickness so the PCB top sits flush with the stencil support.'],
  ['调整间隙与底座','Clearances and base'],['恢复默认参数','Reset parameters'],
  ['三维模型','3D model'],['平面定位','2D alignment'],['尚未导入','No files imported'],['重置视角','Reset view'],
  ['夹具预览将在这里生成','Your fixture preview will appear here'],
  ['导入你的钢网文件，或先载入示例。','Import your stencil files or load the example.'],
  ['拖动旋转 · 滚轮缩放 · 右键平移','Drag to rotate · Scroll to zoom · Right-drag to pan'],
  ['显示 PCB / 钢网参考','Show PCB / stencil references'],['只导出底座','Only the base is exported'],
  ['准备就绪。支持带有钢网外框和 PCB 板框的文件。','Ready. Import files containing both a stencil outline and a PCB outline.'],
  ['打印你的夹具','Print your fixture'],
  ['生成后可下载 STL，按毫米导入切片软件。','Download the generated STL and import it into your slicer in millimeters.'],
  ['下载打印 STL','Download STL'],['参数与检查报告','Parameters and checks'],['定位图 SVG','Alignment SVG'],
  ['靠左下定位','Align to the lower left'],
  ['钢网和 PCB 都贴紧左侧、下侧基准。间隙只向右、上增加。','Seat the stencil and PCB against the left and bottom edges. Clearance extends only to the right and top.'],
  ['平底朝下打印','Print with the flat base down'],
  ['一体底座与盲取件槽。先试装，确认顶面平齐，再固定钢网。','One-piece base with blind removal slots. Test the fit and check that the top surfaces are flush before securing the stencil.'],
  ['核对后再刷膏','Check alignment before applying paste'],
  ['透过钢网核对焊盘位置，用胶带固定。适用于底面无元件的裸板。','Check pad alignment through the stencil and secure it with tape. For bare boards with no components on the underside.'],
  ['文件解析详情与支持范围','Parsing details and supported formats'],
  ['支持 CircuitCAM 二进制 CAM_V0、CAM350 7.x / 9.5.1 / 10.7 ASCII 的机械轮廓，以及 Gerber 直线、圆弧和区域边界（兼容旧式 G70/G71 单位声明）。未知 CAM 格式、变换 / 重复阵列等未支持结构会明确报错。开放线、焊盘和钻孔不作为外框；只使用所选外轮廓，不挖 PCB 内孔。','Supports mechanical outlines in CircuitCAM binary CAM_V0, CAM350 7.x / 9.5.1 / 10.7 ASCII, and Gerber lines, arcs and region boundaries, including legacy G70/G71 units. Unsupported CAM formats, transforms and repeated arrays are reported. Open paths, pads and drill holes are not outlines. Only the selected outer contour is used; PCB internal holes are not cut.'],
  ['尚未导入文件。','No files imported yet.'],['stencil2fixture / 钢网到夹具','stencil2fixture / Stencil to fixture'],
  ['尺寸单位 mm · 本地生成 · 无需账号','Dimensions in mm · Generated locally · No account needed'],
  ['此浏览器没有可用的 WebGL，仍可使用平面预览和 STL 导出。','WebGL is unavailable. You can still use the 2D preview and export STL.'],
  ['夹具三维预览，拖动旋转，滚轮缩放','3D fixture preview. Drag to rotate and scroll to zoom.'],
  ['后台处理失败，请重新导入文件。','Background processing failed. Import the files again.'],
  ['文件处理超时，请减少文件或选择更简单的轮廓。','Processing timed out. Import fewer files or choose a simpler outline.'],
  ['等待生成有效模型。','Waiting for a valid model.'],['待补全轮廓','Select missing outlines'],['缺少外框','Missing outlines'],
  ['已推测板框','PCB outline inferred'],['已自动识别','Detected automatically'],['已手动选择','Selected manually'],
  ['保留文件中的共同坐标原点。已选中的轮廓无需重复选择；有多个外框时可手动更正。','The shared file origin is preserved. Keep the detected selections, or correct them if there are multiple outlines.'],
  ['正在解析…','Parsing…'],['解析中','Parsing'],['正在读取文件与拼接闭合轮廓…','Reading files and joining closed contours…'],
  ['正在识别钢网和 PCB 外框…','Detecting stencil and PCB outlines…'],['选择钢网外框','Select stencil outline'],['选择PCB 板框','Select PCB outline'],
  ['未识别','Not detected'],['导入失败','Import failed'],['文件未能导入，请查看提示。','Could not import the files. See the message below.'],
  ['请查看文件解析详情，补充支持的制造文件。','See parsing details and add supported manufacturing files.'],
  ['未找到可用轮廓','No usable outlines'],['等待轮廓','Waiting for outlines'],['请先导入制造文件。','Import manufacturing files first.'],
  ['正在生成夹具并检查实体…','Building the fixture and checking the solid…'],['生成中','Building'],
  ['示例 · mm','Example · mm'],['你的夹具 · mm','Your fixture · mm'],['需要调整','Adjust settings'],
  ['俯视定位 · 橙色标记为左下基准','Top view · Orange marks the lower-left datum'],
  ['钢网与 PCB 定位图，毫米；左下角为底座原点','Stencil and PCB alignment in millimeters; the base origin is the lower-left corner'],
  ['公开样本下载失败，请检查网络后重试，或手动导入已下载的样本 ZIP。','Could not download the public sample. Check your connection and retry, or import the downloaded ZIP manually.'],
  ['公开样本下载为空，请重试或手动导入已下载的样本 ZIP。','The sample download was empty. Retry or import the downloaded ZIP manually.'],
  ['跳转到选项','Go to setting'],['在此修改','Adjust here'],
  ['一次最多导入 100 个文件。','Import no more than 100 files at a time.'],['ZIP 文件数量过多。','The ZIP contains too many files.'],
  ['ZIP 解压后超过 64 MB 限制。','The ZIP exceeds the extraction limits (32 MB per file, 64 MB total).'],
  ['ZIP 嵌套超过 3 层，请解压后导入包含 CAM/Gerber 的内层 ZIP。','The ZIP exceeds 3 nested levels. Extract it and import the inner ZIP containing CAM/Gerber files.'],
  ['导入文件总量超过 64 MB。','The imported files exceed 64 MB in total.'],['未找到可读取的 CAM/Gerber 文件。','No readable CAM/Gerber files found.'],
  ['不是 CircuitCAM 二进制 CAM 文件。','This is not a CircuitCAM binary CAM file.'],
  ['文件截断','File truncated'],['数值无效','Invalid number'],['字符串过长','String too long'],
  ['不支持的文件版本','Unsupported file version'],['不支持的符号表大小','Unsupported symbol table size'],['对象数量过多','Too many objects'],
  ['符号引用越界','Symbol reference out of range'],['记录数量过多','Too many records'],['未知控制标记','Unknown control tag'],
  ['缺少节点起始标记','Missing node start tag'],['不支持的节点类型或嵌套过深','Unsupported node type or excessive nesting'],
  ['不支持的标量类型','Unsupported scalar type'],['节点外存在数据','Data outside a node'],['对象编号重复或越界','Duplicate or out-of-range object ID'],
  ['多余的结束标记','Unexpected end tag'],['根节点或结束标记无效','Invalid root node or end tag'],['对象表不完整或引用无效','Incomplete object table or invalid reference'],
  ['无效二维坐标','Invalid 2D coordinates'],['坐标超出范围','Coordinates out of range'],['圆弧记录无效','Invalid arc record'],
  ['圆弧半径或起点无效','Invalid arc radius or start point'],['圆弧起终点与半径不一致','Arc endpoints do not match the radius'],
  ['圆弧点数超过限制','Arc point count exceeds the limit'],['圆弧缺少终点','Missing arc endpoint'],['数值','number'],['曲线点数不足','Too few curve points'],
  ['布局表缺失或重复','Missing or duplicate layout table'],['布局表含未知记录','Unknown record in layout table'],
  ['需要一个非空主布局；暂不支持多布局拼装','One nonempty main layout is required; multiple layouts are unsupported'],
  ['布局含未支持的数据或变换','Unsupported layout data or transform'],['暂不支持布局实例或阵列','Layout instances and arrays are unsupported'],
  ['图层对象表含未知记录','Unknown record in layer object table'],['图形缺少有效图层引用','Geometry has no valid layer reference'],
  ['路径包含未支持的图元或变换','Path contains an unsupported primitive or transform'],['多边形包含未支持的图元','Polygon contains an unsupported primitive'],
  ['矩形记录无效','Invalid rectangle record'],['圆记录无效','Invalid circle record'],['图层含未知数据','Unknown data in layer'],['没有可读取的图层','No readable layers'],
  ['此 .cam 是 EAGLE 导出作业配置，不包含钢网几何。请导入该作业输出的 Gerber 文件。','This .cam is an EAGLE export job configuration, not stencil geometry. Import the Gerber files produced by that job.'],
  ['此 CAM 不是支持的 CAM350 ASCII 格式。请使用压缩包里的 “-350.cam”，或从 CAM 软件导出 ASCII CAM / Gerber 轮廓。','This CAM is not a supported CAM350 ASCII file. Use the “-350.cam” file in the archive, or export ASCII CAM / Gerber outlines from your CAM software.'],
  ['未知版本','unknown version'],['CAM 缺少图层表。','CAM layer table is missing.'],['CAM 图形块不完整。','CAM graphics block is incomplete.'],
  ['CAM 点列长度无效。','Invalid CAM point count.'],['CAM 点列含未支持的附加属性，请导出 Gerber 轮廓。','CAM points have unsupported extra attributes. Export Gerber outlines.'],
  ['CAM 含无效坐标。','CAM contains invalid coordinates.'],['ARC 附加属性或方向','ARC extra attributes or direction'],
  ['CAM 圆弧半径与端点不一致。','CAM arc radius does not match its endpoints.'],['CAM 圆弧超过处理限制。','CAM arc exceeds processing limits.'],
  ['CAM 含独立焊盘记录，仅提取机械轮廓；不以不完整焊盘推测板框。','CAM has separate pad records. Only mechanical contours are extracted; incomplete pad data is not used to infer the PCB outline.'],
  ['Gerber 缺少 FS 坐标格式或 MO / G70 / G71 单位声明；不猜测尺寸。请导出 RS-274X。','Gerber is missing FS coordinates or MO / G70 / G71 units. Dimensions will not be guessed. Export RS-274X.'],
  ['Gerber 坐标格式或单位声明冲突 / 中途切换，不猜测尺寸。','Gerber coordinate formats or units conflict or change within the file. Dimensions will not be guessed.'],
  ['Gerber 单位声明无效。','Invalid Gerber units declaration.'],['Gerber 在坐标之前缺少格式或单位声明。','Gerber format or units are missing before the coordinates.'],
  ['暂不支持增量坐标 Gerber，请导出绝对坐标。','Incremental Gerber coordinates are unsupported. Export absolute coordinates.'],
  ['FileFunction 图层属性冲突','Conflicting FileFunction layer attributes'],['Gerber 坐标无效。','Invalid Gerber coordinates.'],
  ['Gerber 圆弧起终点与圆心不一致。','Gerber arc endpoints do not match the center.'],['圆弧过大，超过处理限制。','Arc is too large and exceeds processing limits.'],
  ['文件缺少 M02 结束标记','Missing M02 end-of-file marker'],
  ['已读取文件，但没有可用于定位的闭合外框。焊盘开口和开放线不能确定钢片及 PCB 外形，请补充同一坐标系的外框文件。','Files were read, but no usable closed outlines were found. Paste openings and open paths cannot define stencil or PCB edges. Add outline files using the same coordinate system.'],
];
for(const p of [...Object.values(parameters),...Object.values(customStencilParameters)])messages.push([p.zh,p.en]);
for(const demo of [false,true])for(const inferred of [false,true])messages.push([
  `${demo?'示例模型':'夹具'}已生成：单个实体，参考模型无体积干涉。${inferred?'PCB 板框为自动推测，请核对板边及尺寸。':''}${demo?'请上传自己的文件后再打印。':'请在实际打印后试装核对尺寸。'}`,
  `${demo?'Example':'Fixture'} generated: one solid, with no intersections with the reference models. ${inferred?'The PCB outline was inferred; check its edges and dimensions. ':''}${demo?'Import your own files before printing.':'Print a test and check the physical fit.'}`,
]);

const templates=[
  ['从“{layer}”层推测 PCB 外框：完整包围同一 CAM 的锡膏轮廓。请核对板边及尺寸；需要时可用下拉框更正。','PCB outline inferred from layer “{layer}”, enclosing the paste contours in the same CAM. Check edges and dimensions; correct the selection if needed.'],
  ['示例 · {files} · {count} 个候选轮廓','Example · {files} · {count} candidate contours'],
  ['{files} · {count} 个候选轮廓','{files} · {count} candidate contours'],
  ['{layer}（推测板框） · #{index} · {size} mm · {file}','{layer} (inferred PCB outline) · #{index} · {size} mm · {file}'],
  ['{file} / {layer}：{loops} 个闭合轮廓，{open} 条开放路径（不可用于建模）','{file} / {layer}: {loops} closed contours, {open} open paths (blocked for modeling)'],
  ['{file} / {layer}：{loops} 个闭合轮廓，{open} 条开放路径','{file} / {layer}: {loops} closed contours, {open} open paths'],
  ['{size} mm · {volume} cm³ · {count} 个三角面','{size} mm · {volume} cm³ · {count} triangles'],
  ['公开样本下载失败（HTTP {status}），请稍后重试。','Could not download the public sample (HTTP {status}). Try again later.'],
  ['{file} 超过 32 MB。','{file} exceeds 32 MB.'],
  ['推测 PCB 板框：{layer} 中唯一闭合外框位于钢网内，并完整包围同一 CAM 的 {count} 个锡膏轮廓。请核对板边及尺寸。','PCB outline inferred: the only closed contour in {layer} lies inside the stencil and encloses all {count} paste contours in the same CAM. Check its edges and dimensions.'],
  ['不支持的标记 0x{tag}','Unsupported tag 0x{tag}'],['未支持的曲线图元 {type}','Unsupported curve primitive {type}'],
  ['未支持的图形 {type}','Unsupported geometry {type}'],['{count} 组闪光焊盘不作为机械轮廓。','{count} groups of flashed pads are excluded from mechanical outlines.'],
  ['CAM350 {version} 的坐标格式尚未验证，请导出 RS-274X Gerber 轮廓。','The CAM350 {version} coordinate format has not been verified. Export RS-274X Gerber outlines.'],
  ['CAM 含未支持的组合 / 实例结构：{section}，请导出 Gerber 轮廓。','CAM contains unsupported composites / instances: {section}. Export Gerber outlines.'],
  ['未支持的 CAM 图元：{primitive}','Unsupported CAM primitive: {primitive}'],['暂不支持指令 {command}','Unsupported command {command}'],
  ['暂不支持 G{code}','Unsupported G{code}'],['未知 D{code}','Unknown D{code}'],
  ['{count} 个闪光焊盘不作为板框；只提取闭合线轮廓。','{count} flashed pads are excluded from board outlines; only closed line contours are extracted.'],
];
for(const [zh,en] of [['钢网外框','Stencil outline'],['PCB 板框','PCB outline'],['钢网外框和PCB 板框','Stencil outline and PCB outline']])templates.push(
  [`${zh}存在多个候选，无法唯一确定。请核对后选择实际使用的轮廓。`,`${en} has multiple candidates. Check and select the contour to use under “Detected outlines”.`],
  [`尚未识别${zh}；部分图层含未支持的结构，详见文件解析详情。请补充同一坐标系的有效外框文件。`,`${en} was not detected. Some layers have unsupported structures; see parsing details. Add valid outlines using the same coordinate system.`],
  [`尚未识别${zh}。请补充同一坐标系的外框文件，或在候选轮廓中核对选择。`,`${en} was not detected. Add outlines using the same coordinate system or select a candidate under “Detected outlines”.`],
);
const exact=new Map(messages);
const patterns=templates.map(([zh,en])=>{
  const names=[];
  const pattern=zh.split(/(\{\w+\})/).map(part=>{
    if(/^\{\w+\}$/.test(part)){names.push(part.slice(1,-1));return '([\\s\\S]*?)';}
    return part.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  }).join('');
  return {re:new RegExp('^'+pattern+'$'),names,en};
});
export function translate(message,lang='zh') {
  const text=String(message);
  if(text==='invalid zip data')return lang==='en'?'Invalid ZIP data. Download the ZIP again and import it.':'ZIP 数据无效，请重新下载 ZIP 后导入。';
  if(lang!=='en')return text;
  if(exact.has(text))return exact.get(text);
  for(const {re,names,en} of patterns){
    const match=text.match(re);if(!match)continue;
    const values=Object.fromEntries(names.map((name,i)=>[name,match[i+1]]));
    // These values are parser reason codes, never user file/layer names.
    for(const name of ['type','version','primitive'])if(name in values)values[name]=exact.get(values[name])??values[name];
    return en.replace(/\{(\w+)\}/g,(_,name)=>values[name]);
  }
  if(text.includes('\n'))return text.split('\n').map(line=>translate(line,lang)).join('\n');
  const binary=text.match(/^二进制 CAM：(.+?)(?:（字节 (\d+)）)?$/);
  if(binary)return `Binary CAM: ${translate(binary[1],lang)}${binary[2]?` (byte ${binary[2]})`:''}`;
  // Importer prefixes diagnostics with the original file name; preserve it.
  const file=text.match(/^(.+\.[^：]+)：([\s\S]+)$/);
  if(file)return `${file[1]}: ${translate(file[2],lang)}`;
  return text;
}

export function initialLanguage(storage, browserLanguage='zh') {
  const mode=readPreference(storage,'stencil2fixture-language-mode',['auto','zh','en']);
  return mode==='auto'?systemLanguage(browserLanguage):mode;
}
