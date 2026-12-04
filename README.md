# stencil2fixture

[在线使用](https://0ingchun.github.io/stencil2fixture/) · [GitHub 仓库](https://github.com/0ingchun/stencil2fixture)

将钢网 CAM / Gerber 文件转换为可 3D 打印的刷锡膏夹具。文件解析、三维预览和 STL 生成均在浏览器本地完成，无需服务器或账号。

## 使用

1. 上传钢网 ZIP、CAM 或多个 Gerber 文件。
2. 自动识别钢网外框与 PCB 板框，优先使用 Gerber 图层属性及板框层名；重复外框会合并，存在唯一包含关系时自动配对。缺少明确板框层时，可从同一 CAM 的混合图层推测唯一外框；页面会注明“已推测板框”，请核对板边及尺寸。有多个候选时选择实际使用的轮廓。
3. 确认“PCB 实际厚度”，按需调整总间隙、“支撑面高度”和取件槽。
4. 检查预览，下载 STL，以 **毫米（mm）** 导入切片软件。

支持三维预览、平面定位图，以及 STL、SVG、PNG 和 JSON 检查报告导出。“载入示例”直接读取下方可下载的公开样本 ZIP，使用与手动上传相同的解析和建模流程。所有长度输入框和识别尺寸均标有 mm 单位。

## 平面缩放与纸张比对

切换到“平面定位”后，可用滚轮或 + / − 按钮缩放、拖动平移，触屏支持双指缩放。“重置视角”或双击恢复完整视图；100% 表示适应预览窗口，并非屏幕实物尺寸。缩放范围为 25%–1600%，不改变参数、模型或导出比例。

“纸张比对 → 导出定位图 PNG”生成白底轮廓图：PCB 为实线、钢网为虚线、底座为灰色，保留圆角和相对位置。附横向 50 mm、纵向 10 mm 校准尺，页面和文件名标明**含校准尺的整图尺寸**。通常输出 300 dpi，并写入 PNG 的物理像素密度；大图会降低分辨率以控制内存，实际 dpi 会显示，实物比例不变。

打印时选择 **实际大小 / 100%**，关闭“适应纸张”；图片软件若忽略 DPI，按标注的整图宽、高设置打印尺寸。图大于可打印区域时用更大纸张或 100% 分块打印。先用尺测量两个校准尺，再与 PCB / 钢网比对；PNG 不含焊盘开口，主要核对外框、圆角和位置。此功能不等于实物打印精度验证。

**Paper comparison:** Pan and zoom the 2D preview with a mouse or touch gestures. Export a white-background PNG with 50 mm horizontal and 10 mm vertical rulers, normally at 300 dpi with physical density metadata. Print at **Actual size / 100%**, disable Fit to page, and verify both rulers. If your print app ignores DPI, set the full image dimensions shown on the page and in the filename. Preview zoom does not change export scale. Large sheets use a lower displayed dpi to limit memory.

右上角语言默认选择 **自动（系统）**，按浏览器语言偏好使用中文或 English，并在浏览器发出语言变化事件时自动切换。可手动选择中文或 English，或切回自动；手动选择会被记住。切换语言会保留已导入文件、轮廓选择、打印参数及生成模型。按钮、表单、解析诊断和纠正提示均随语言切换；原始文件名、图层名和 JSON 报告字段名保持原样。

参数报错使用与输入项完全一致的名称，标红相关选项并自动展开“调整间隙与底座”，可点击提示中的按钮直接定位。例如 PCB 实际厚度为 1.6 mm、PCB 槽下额外深度为 1 mm 时，会提示将“支撑面高度”增加至至少 3.4 mm，保证槽底保留 0.8 mm；不应为了消除报错而修改实测板厚。

**English:** Language defaults to **Auto (system)** and follows the browser’s language preferences, updating on language-change events. You can choose 中文 or English manually, or return to Auto. Your choice is remembered; switching preserves imported files, selected outlines, settings and the generated model. Validation messages use the exact field labels, highlight the relevant controls, open advanced settings when needed, and provide buttons that jump to each setting. For example, a 1.6 mm PCB with 1 mm extra slot depth requires a **Support height** of at least 3.4 mm. Keep **PCB thickness** equal to the measured board thickness. File names, layer names and JSON report keys retain their original values.

外观默认 **跟随系统**，随系统浅色 / 深色变化即时更新，也可手动选择浅色或深色并记住选择。语言和主题切换都不会重置文件或打印参数。旧版本自动保存的语言快照不再阻止自动语言切换。

**Theme:** Defaults to **System**, follows light/dark changes immediately, and supports remembered **Light / Dark** overrides. Theme changes preserve your files and print settings.

## 自定义钢网外框

只有 PCB 板框、没有钢片外框时，可在“识别结果”将“钢网外框来源”切换为“自定义钢网外框”，或点击“缺少钢网外框？手动设置”。填写钢片实测宽、高和圆角半径（0 为直角）；宽、高不会从 PCB 尺寸自动猜测。

“钢网厚度”默认 **0.12 mm**，支持 0.01–5 mm，请按实物修改。开启“显示 PCB / 钢网参考”可查看实际输入厚度的钢网模型；厚度参与参考体积干涉检查，并记录在 JSON 的 `source.stencil.thickness` 和 `parameters.stencilThickness` 中。钢网放在支撑面上，厚度改变不会改变底座 STL 或平面图；PCB 槽深仍由“PCB 实际厚度”决定，挡边高度保持独立设置。文件外框模式继续使用 0.12 mm 的参考厚度，未从二维文件推断实际厚度。

**Stencil thickness:** In custom mode, enter the measured thickness in mm (default 0.12; range 0.01–5). It controls the 3D stencil reference and interference check, and is saved in the JSON report. The base STL and 2D outlines remain unchanged; PCB thickness controls the pocket depth. File mode uses an assumed 0.12 mm reference thickness.

PCB 中心默认与钢网中心对齐。X / Y 偏移表示 PCB 中心相对钢网中心的位置，正 X 向右，正 Y 向上，单位 mm；“恢复中心对齐”将两项置零。中心按 PCB 外框的包围框计算。预览、STL、SVG 和 JSON 报告使用相同的轮廓和相对位置，报告注明外框为自定义及其参数。圆角过大、PCB 越界或定位槽越界会提示对应输入项并禁用导出。

此模式仍需有效 PCB 板框。切回“从文件读取”恢复原始文件坐标；重新导入文件会退出自定义模式并清空自定义尺寸，避免误用上一块钢片的设置。打印参数仍保留。自定义外框和居中仅是用户指定的位置，需按实际钢网开口核对。

**Custom stencil:** Under **Detected outlines**, select **Custom stencil outline** and enter the measured width, height and corner radius. The PCB is centered by default; offsets are measured from the stencil center to the PCB bounding-box center (+X right, +Y up). **Center PCB** resets the offsets. Invalid radii and out-of-bounds placement block export. The report records the custom geometry; importing another file resets these custom settings.

## 公开测试文件

[下载公开测试 ZIP](public/examples/sample-stencil.zip)。网页导入区也提供下载入口。

这份样本可直接上传，自动读取二进制 CAM 并生成夹具：

ZIP 仅保留二进制 CAM、钢网外框 Gerber 和 `README.txt`。已移除订单编号、项目名、署名、日期、电脑路径，以及含这些信息的矢量雕刻和丝印；不保留电路层、DXF、LMD 或原订单说明。钢网外框和 PCB 板框几何保持不变。该精简样本仅用于解析和夹具测试，不作为制造文件。

- 钢网 `CuttingOutside` 外框约 **50.002 × 50.002 mm**，与同包 Gerber 外框交叉校验一致。
- PCB `BoardOutline` 外框约 **17.780 × 17.780 mm**；板内矩形开口不会被误选为外框，底座仍保持支撑。
- 默认生成底座约 **70.002 × 70.002 × 3.6 mm**。
- 样本说明中的 0.12 mm 是钢片厚度，PCB 实际厚度尚未提供。

默认 PCB 厚度 1 mm 是试用设置，并非从文件读取或实测值，打印前需确认。在打印参数相同时，“载入示例”和手动上传公开 ZIP 的模型一致；两种入口均保留当前打印参数。合成 CAM 仅用于自动化测试。

## 部署到 GitHub Pages

1. 将项目推送到 GitHub 仓库的 `main` 或 `master` 分支。
2. 打开仓库 **Settings → Pages → Build and deployment → Source**，选择 **GitHub Actions**。
3. 在 **Actions** 中等待 `Test and deploy GitHub Pages` 工作流完成。
4. 从仓库的 **Pages** 页面打开网站地址。

工作流会自动安装依赖、测试、构建并发布 `dist/`。构建固定使用 Ubuntu 24.04，通过运行机预装 Chrome 执行全部浏览器测试，避免再次下载浏览器及系统依赖。后续推送自动更新网站，PR 只运行检查。其他默认分支需修改 [工作流](.github/workflows/pages.yml) 中的分支名。

## 本地开发

需要 Node.js 22 和 npm。

```sh
npm ci
npm run dev
```

打开终端显示的地址，默认是 `http://127.0.0.1:5173`。

```sh
npm run build     # 生成 dist/
npm run preview   # 预览生产构建
```

构建产物采用相对资源路径，可部署在 GitHub Pages 仓库子路径或其他静态托管服务。Web Worker / WASM 需要 HTTP 服务，不能直接双击 HTML 运行。

## 支持范围

- **CircuitCAM 二进制 CAM_V0**：通过文件头识别，读取符号表、对象引用、图层、直线及有向圆弧、闭合轮廓、多边形、矩形和圆。支持单个非空布局中的直接机械轮廓；变换图形、布局实例、阵列和未知结构明确拒绝。闪光焊盘不作为外框。具体边界与验证依据见 [解析说明](docs/binary-cam.md)。
- **CAM350 ASCII 7.x、9.5.1、10.7**：读取 `LINE`、正多边形及已验证的正半径逆时针 `ARC` 机械轮廓。坐标刻度为 1/500000 mm；9.5.1 与公开 Eagle 源文件的焊盘相对位置交叉核对，10.7 的板框与同项目 Gerber 核对。未验证的版本、圆弧编码、组合实例、圆形记录及多边形空洞仍会拒绝或禁用对应层；独立焊盘记录不参与混层板框推测。厂家 ZIP 中含 `-350.cam` 时可直接导入整包。EAGLE `.cam` 作业配置不含几何，需要导入其输出的 Gerber。
- **Gerber RS-274X**：支持绝对坐标、毫米 / 英寸、零省略、直线、圆弧和区域边界。兼容旧式 `G70/G71` 单位声明及 Allegro 合并扩展块；单位冲突或中途切换明确拒绝。旋转、镜像、缩放、重复阵列、负片等未支持指令会报错。
- **嵌套 ZIP**：可直接导入含内层 Gerber ZIP 的工程包，最多向内读取 3 层；所有内层共用 300 个条目、单文件 32 MB、累计解压 64 MB 的限制。保留完整内包路径，重复板框仍按原坐标去重。只包含 PCB 板框和锡膏层的包会显示已识别的 PCB 尺寸，并提示补充钢网外框，不会用 PCB 尺寸代替钢片尺寸。专有 `.ddw`、`.tgz` 及无后缀层文件仍不支持。
- **ZIP 自动选层**：支持 `.oln`、`.gml`、`.gko` 等板框和 `.gtp/.gbp/.gpt/.gpb` 锡膏文件。标准 X2 与 `G04 #@!` 中的图层属性优先于文件名；`LEDStencil-Edge_Cuts.gbr` 归为 PCB 板框，项目名中的 `Stencil` 不再覆盖铜层、丝印、阻焊或锡膏的具体层名。重复轮廓必须在原始坐标中逐点一致，不能只凭宽高合并。
- 使用文件外框时，必须提供使用同一坐标原点的钢网外框与 PCB 板框；缺少钢片外框时，可使用自定义外框并手动核对相对位置。只有焊盘开口的文件不能恢复板子外形，开放辅助线和钻孔不作为外框。
- 仅有焊盘、缺少外框或部分图层不支持时，仍显示已读到的图层与原因，并说明缺少哪种轮廓；不会把焊盘包围盒当成钢片尺寸。
- **混层板框推测**：没有明确 PCB 板框层时，在同一 CAM 中查找钢网内部、完整包围锡膏图形的现有闭合外框。至少需 3 个有效锡膏轮廓，其分布在横纵方向均覆盖候选外框的一半，且外框面积大于最大焊盘面积的 4 倍。排除文字、丝印、铜层、测量及钻孔层。仅在候选唯一且依据完整时自动选中，并在页面及 JSON 报告中标明推测来源。不会用焊盘包围盒新造板框，也不会跨文件拼接依据；缺失、歧义或过于复杂时仍需选择。
- 采用所选外轮廓，不做底面元件避空，适用于底面无元件的裸板。单个轮廓最多 5000 点；单文件最多 32 MB，解压累计最多 64 MB。
- PCB 厚度默认 1 mm，需要按实物确认。钢网与 PCB 均靠左下基准，间隙仅向右、上增加。
- 导出前检查单个实体及参考体积干涉。实际打印后仍需试装，确认板面平齐、方向和焊盘对位，再用胶带固定钢网。

## 测试

```sh
npm test
npx playwright install chromium
npm run build
npm run test:browser
```

测试使用合成数据及上述公开 ZIP，无需私人样本。浏览器测试验证仓库子路径下的资源加载、文件导入、下载、参数修改、手机布局、无 WebGL 降级，以及无法识别板框时禁止导出。测试输出在 `tmp/`，不会提交到 Git。

2026-11-29 的本地公开语料复测覆盖 13 个仓库、33 组输入（含格式样例及负对照）：23 组能读取候选轮廓，11 组自动选中 PCB 板框；9 组没有可用闭合外框，1 组 EAGLE 作业配置明确拒绝。外部样本均未提供可自动确认的一对钢网与 PCB 外框，因此没有计为完整夹具生成成功。原文件、许可记录、校验值及逐项结果保存在本地 `tmp/`，没有随源码再分发。

兼容性核对来源：[Ucamco Gerber 规范（旧式单位指令）](https://www.ucamco.com/files/downloads/file_en/399/the-gerber-file-format-specification-revision-2020-09_en.pdf)、[NightIoT CAM / Gerber 固定版本](https://github.com/nightseas/NightIoT/tree/7f80d9f757da62298e1edabe6072517b9be067e4/Hardware/NightIoT_uBus_Sensor_AMG_PIR)、[Open-Source-RKS CAM / Eagle 固定版本](https://github.com/fryefryefrye/Open-Source-RKS/tree/455796985776fdc8e76efb8511591af76643fb4d/PCB)。这些是已验证的样本覆盖范围，不代表所有版本、图元均已支持。

## 项目结构

```text
.github/workflows/  GitHub Pages 自动部署
public/            静态资源
src/               文件解析、建模和网页界面
tests/             核心与浏览器测试
scripts/           测试用静态服务器
```

主要依赖：Three.js、Manifold WASM、fflate、Vite。第三方依赖许可证见对应 npm 包。
