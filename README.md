# Paul 画板

Mac 上随手记笔记的本地画板。绘图由 MIT 许可的 Excalidraw 提供；笔记、画板管理、可靠保存、知识库归档和 Mac 容器为本项目实现。

## 打开

- 应用：`~/Applications/Paul 画板.app`，Spotlight 搜索「Paul 画板」。
- 浏览器：<http://127.0.0.1:43821/>。
- 服务异常时双击项目内 `启动Paul画板.command`。

## 已有功能

| 场景 | 功能 |
| --- | --- |
| 画图与表达 | 无限画布、画笔、橡皮、文字、矩形/菱形/椭圆、连线/箭头、便签、颜色/填充/线型、图片拖入或粘贴 |
| 编辑与整理 | 多选、移动/缩放/旋转、复制粘贴、撤销重做、分组、图层顺序、对齐、锁定、缩放/平移/全览、可复用图形素材库 |
| 随手记录 | 独立文字笔记，保留 Markdown、待办文本和 Obsidian 双链；标题、分类、标签；全文搜索、置顶、收起与恢复 |
| 模板 | 空白、学习笔记、思维导图、流程图、行动看板。模板里的文字可双击编辑 |
| 留存与分享 | 自动保存、浏览器恢复草稿、历史快照、PNG/SVG/Markdown/原画板/Excalidraw 导出、完整备份导入导出、手动或自动知识库归档 |

画布中的待办清单为可编辑文字；此版本没有录音转写、OCR、AI 生成、多人协作或 PDF 导入。这些不影响本地画板和笔记使用。

## 存入知识库

默认：`~/总知识库/05白板/Paul画板/画板名称-唯一编号/`。可以在设置中更改知识库与库内目录。

1. 点击「存入知识库」；会先等待当前内容保存成功。
2. 入口 Markdown 包含文字笔记、画板文字和 PNG 预览。源图、附件及 Obsidian Canvas 保存在 `版本/` 下。
3. 点击成功提示中的「在 Obsidian 中打开」，或直接在知识库搜索标题和正文。

归档的版本包含 `.excalidraw`，可导回本工具或在 Excalidraw 中编辑。`.canvas` 以预览图和文字卡片显示，并非逐图形编辑格式。画板改名后沿用首次归档的文件名，正文标题随归档更新。

这是指定目录内的机械文件导出（多个文件、二进制图片和独立版本），由本机服务直接写文件；不用 Obsidian CLI 逐件创建，也不读取或改写其他知识内容。

## 保存与恢复

- 数据：`~/Library/Application Support/PaulWhiteboard/boards/`，每张画板一个 JSON，包含图片数据。
- 更新先写临时文件并 fsync，再原子替换；并发旧版本返回冲突提示，防止静默覆盖。
- 编辑停顿 850 毫秒后保存到文件；浏览器 IndexedDB 另外保留短间隔恢复草稿。
- 历史快照至少间隔 2 分钟，最多 20 份；恢复历史生成副本。
- 「收起」不删除文件；导入也会生成新编号，不覆盖现有画板。
- 完整备份包含全部画板和素材库。归档附件及历史快照由磁盘文件保留，不包含在这份可移植备份中。
- 原生应用关闭时等待保存成功；保存失败则留在窗口中，提供重试和备份。

## 快捷键

顶部绘图栏、底部快捷栏和左侧样式栏均可拖动、折叠。拖动工具栏标题左侧的点状手柄调整位置，点击「收起/展开」折叠工具，点击回转图标恢复默认位置。位置和折叠状态会在本机记住，窗口变小时自动限制在画布内。手柄支持方向键微调，Shift 加速，Home 复位。

`⌘N` 新建（Mac 应用）；`⌘S` 保存；`⌘⇧S` 归档（Mac 应用）；`⌘K` 搜索；`T` 文字；`P` 画笔；`R` 矩形；`A` 箭头；空格拖动画布；`⌘Z` 撤销。完整列表见界面右下帮助。

## 本机服务

LaunchAgent：`~/Library/LaunchAgents/com.paulus.whiteboard.plist`，登录后只启动后台服务，不打开窗口。
日志：`~/Library/Logs/PaulWhiteboard/`。服务只监听 `127.0.0.1:43821`；写操作校验本机来源与会话标识。

## 从源码安装

使用现代 Node.js 与 npm；本项目使用 Node.js 26 验证。安装 Mac 应用还需要 Xcode Command Line Tools（提供 Swift 编译器）。

```sh
git clone https://github.com/paulussamvel-lang/paul-whiteboard.git
cd paul-whiteboard
npm ci
npm run build
npm test
npm start
```

`npm start` 用于浏览器使用。若要安装 Mac 应用，先停止手动启动的服务，再运行 `node scripts/install-mac.mjs`。安装器遇到已有应用或同名服务会停止，避免覆盖。
已安装后修改网页部分：重新构建；修改服务部分：重新启动该 LaunchAgent。原生壳需要重新编译并签名，先备份现有应用。

仓库只保存程序源码、依赖锁文件和通用文档。画板、图片、恢复草稿、知识库笔记、本机启动脚本及个人配置不会随 Git 上传；备份这些内容请使用应用内的「备份全部画板」。

## 调研来源

- [Excalidraw 功能和许可](https://github.com/excalidraw/excalidraw)
- [嵌入与字体本地托管](https://docs.excalidraw.com/docs/@excalidraw/excalidraw/installation)
- [导出接口](https://docs.excalidraw.com/docs/@excalidraw/excalidraw/api/utils/export)
- [Obsidian Canvas](https://help.obsidian.md/Plugins/Canvas)
- [JSON Canvas 规范](https://jsoncanvas.org/spec/1.0/)

## 开源许可

本项目采用 [MIT License](LICENSE)。第三方依赖和字体保留各自许可证，见 [第三方软件说明](THIRD_PARTY_NOTICES.md)。
