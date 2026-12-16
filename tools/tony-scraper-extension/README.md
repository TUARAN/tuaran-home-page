# 东尼抓取

v0.3.0（2026-12-10，本地测试）新增 OCR：云桌面（VMware Horizon、Citrix 网页版等）和 canvas 画的界面，DOM 里没有文字，改为截屏后在本机识别，表格按行列重建，可以边滚边识别并合并。识别引擎是 Tesseract.js，模型和代码都打包在扩展里，不联网。

v0.2.0（2026-12-10，本地测试）各个 iframe / frame 都单独注入、各自抓取，结果汇总到顶层面板。内网 OA、HR 这类把整个应用嵌在框架里的系统也能抓到。表格边滚边长时按行合并，只保留一张表；Element UI 这类表头、表体分开的表会合回一张，固定列副本不重复抓。更新扩展后要先在 `chrome://extensions` 点重新加载，再刷新目标页面。

v0.1.0（2026-12-10，本地测试）Chrome / Edge 扩展。抓取任意网页当前 DOM 里的内容，导出 Markdown 或 JSON。支持自动滚动、自动点「展开 / 查看更多」、弹窗打开后追加抓取。未打包、未发布。

## 安装

1. 打开 `chrome://extensions`（Edge 为 `edge://extensions`），开启「开发者模式」。
2. 点「加载已解压的扩展程序」，选择本目录 `tools/tony-scraper-extension`。
3. 可把图标固定到工具栏。

## 用法

点工具栏图标或按 `Alt+Shift+S`，页面右下角出现抓取面板（可拖动、收起）。

| 按钮 | 作用 |
| --- | --- |
| 重新抓取 | 清空缓存，抓当前 DOM |
| 追加抓取 | 把当前 DOM 合并进缓存，已有内容去重 |
| 3 秒后追加 | 倒数 3 秒再追加，期间去页面里打开弹窗、下拉或悬停菜单 |
| 自动滚动抓取 | 逐屏滚动，每一步都抓一次并合并；连续 3 次没有新高度即认为到底 |
| 展开一次 | 点一遍「展开全文 / 查看更多 / 加载更多 / Show more」等按钮，并展开 `<details>` |
| 复制 / 下载 MD、JSON | 下载到「下载/东尼抓取/标题_时间.md / .json」 |

### OCR：云桌面 / 画布

面板提示「这里是画布」或抓出来是空的，就用面板下方「画布 / 云桌面（OCR）」这一栏。

| 按钮 | 作用 |
| --- | --- |
| 框选区域 | 在页面上拖一个框，只识别框里那块（建议框住表格，去掉菜单栏）；Esc 取消。再点一次「取消框选」恢复整屏 |
| OCR 抓取 | 截当前画面识别一次，合并进缓存 |
| OCR 滚动抓取 | 识别一屏 → 往框选区域中心发滚轮 → 等待 → 再识别，连续两屏没有新行就停 |

快捷键 `Alt+Shift+O`：不碰面板直接 OCR 当前画面并追加。云桌面不接受模拟滚轮时，就自己滚一屏、按一次。

选项：

- 水印阈值（默认 200）：比它亮的像素刷成白色，去掉浅色水印。水印太深去不掉就调小（如 180），正文被吃掉就调大或设 0。
- 滚轮格数（默认 5）、等待 ms（默认 1500）：每次滚多少、滚完等多久再截图。云桌面画面刷新慢就把等待调大。
- 过滤：含这些词的识别结果丢掉，逗号分隔，填水印里的姓名、工号即可。

识别方式：整屏识别后按字的位置排成行、列，折行的单元格并回同一格；置信度低于 80 的格子和整行唯独空着的格子会单独裁出来再认一次。第一次识别要加载约 100MB 的模型，慢几秒；空闲 3 分钟后自动释放。

准确度：本地样例里表头、工号、金额基本正确，但仍会认错个别姓名（认成英文字母或漏字）和月份（2026-11 → 2026-1）。导出的 Markdown 开头带「OCR 识别结果」提示，JSON 的 `cellConf` 给出每格置信度，`stats.ocrLowConfidenceCells` 是低于 60 的格数。**数字、姓名请对照原画面核对后再用。**

合规：公司云桌面带员工水印、禁止复制，本身就是防数据外流的设计。截屏识别等于把画面内容带出云桌面，用之前确认公司制度允许；涉及他人薪资、个人信息的，只在授权范围内使用。

快捷键 `Alt+Shift+A`：不碰面板直接追加抓取。很多弹窗点外部就会关，用快捷键或「3 秒后追加」更稳。快捷键可在 `chrome://extensions/shortcuts` 改。

选项：

- 滚动前回到顶部（默认开）。
- 自动点「展开/更多」（默认开）：只点文字匹配的按钮。带真实跳转地址的链接不点，避免离开页面。
- 跳过导航/页眉页脚：去掉 `nav`、`header`、`footer`、`aside` 及对应 ARIA 角色。
- 包含隐藏元素：连 `display:none` 的内容也抓。
- 最多步数、每步间隔：慢站点把间隔调大。

有弹窗开着时，自动滚动优先滚弹窗里的列表；页面本身不滚、内容在内部滚动区（如很多 SPA 的主栏）时，自动找面积最大的滚动区域。

## 输出格式

**Markdown**：标题、来源 URL、抓取时间，然后是正文。支持标题层级、段落、加粗/斜体/行内代码、链接、图片、嵌套列表、表格、代码块（带语言）、引用。弹窗内容前后有「〔弹窗内容〕」标记。

**JSON**：

```json
{
  "tool": "东尼抓取", "version": "0.3.0", "url": "...", "title": "...", "capturedAt": "ISO 时间",
  "meta": { "description": "", "keywords": "", "lang": "", "canonical": "", "openGraph": {}, "twitter": {}, "jsonLd": [] },
  "stats": { "blocks": 0, "headings": 0, "paragraphs": 0, "lists": 0, "tables": 0, "links": 0, "images": 0, "dialogBlocks": 0, "ocrBlocks": 0, "ocrLowConfidenceCells": 0 },
  "ocr": { "engine": "Tesseract.js 7 · chi_sim+eng", "region": null, "columns": [[0, 0]], "lowConfidenceBelow": 60 },
  "outline": [{ "level": 1, "text": "..." }],
  "blocks": [{ "type": "heading|paragraph|list|table|code|quote", "text": "纯文本", "md": "Markdown", "region": "page|dialog" }],
  "links": [{ "text": "", "href": "" }],
  "images": [{ "alt": "", "src": "" }],
  "tables": [{ "caption": "", "rows": [["..."]] }],
  "frames": 1,
  "unreadableIframes": ["..."]
}
```

OCR 来的块带 `"ocr": true`、`"region": "ocr"`，表格块另带 `cellConf`（与 `rows` 同形的置信度）。没用过 OCR 时 `ocr` 为 `null`。

`list` 块带 `items`（嵌套项为 `{ text, children }`），`table` 块带 `rows`，`code` 块带 `lang`，`heading` 块带 `level`。

## 能抓到什么、抓不到什么

- 能抓：普通 DOM、open 模式的 Shadow DOM、所有 iframe / frame（含跨域；每个框架的块在 JSON 里带 `frameUrl`）、弹窗（`dialog`、`role=dialog`、`aria-modal`）、虚拟列表滚动过程中出现过的内容（每步合并，所以滚出视野被回收的条目也保留）。
- canvas、云桌面画面：DOM 抓不到，用 OCR。图片里的文字也可以框选后 OCR。
- 抓不到：closed 模式的 Shadow DOM、PDF 查看器、`chrome://` 和扩展商店等浏览器保护页面（图标上会显示红色 ×）。
- 按钮、输入框、SVG、脚本样式不进正文。
- 追加抓取按「内容 + 类型」去重；同一段内容在一次抓取里重复出现会保留重复。被「展开」前的截断段落如果已被抓过，会和展开后的全文同时保留；想要干净结果就先「展开一次」再「重新抓取」。

## 权限

`scripting`、`webNavigation`、`<all_urls>`：要进到页面里的各个框架（含跨域 iframe）必须有这几项。安装时 Chrome 会提示「读取和更改所有网站上的数据」，但脚本只在你点图标或按快捷键的那个标签页注入，不常驻任何网站。`downloads`：保存文件。`storage`：记住选项。`clipboardWrite`：复制。`offscreen`：在后台离屏页里跑 OCR。扩展不联网、不上传任何内容；OCR 截图只在本机内存里处理。

清单里的 `'wasm-unsafe-eval'` 是 Tesseract 的 WebAssembly 识别核心必须的，只作用于扩展自己的页面。

## 文件

- `manifest.json`：MV3 清单与快捷键。
- `background.js`：按需注入、快捷键转发、下载。
- `content.js`：DOM 遍历、Markdown/JSON 生成、自动滚动与展开、面板 UI、OCR 结果合并。
- `offscreen.html` / `offscreen.js`：截图预处理（放大、灰度、去水印）、调用 Tesseract、低置信度格复核。
- `ocr-layout.js`：把识别出的词按坐标重建成段落和表格。
- `vendor/tesseract/`：Tesseract.js 7.0.0 与 tesseract.js-core 7.0.0（Apache-2.0，许可证在同目录），`lang/` 是简体中文、英文识别模型（tessdata 4.0.0_best_int）。共约 16MB。
