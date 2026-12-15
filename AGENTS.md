# Oil Video 工作约定

- engine/ 使用浏览器原生 IIFE，统一挂载 OilVideo。scripts/ 和 tests/ 使用 Node 22 内置 ESM。保持无 npm 依赖、无打包步骤。
- examples/ 存放原创示例。只在 film.js 定义动作时间和音效事件，draw(t) 须支持任意顺序采样。避免全局随机数、墙钟和累加式动画。
- 两空格缩进，使用有意义的命名。图形、物理公式、Shader、音效和素材须独立创作。禁止复制第三方工程或参考图资产。
- 提交前运行 npm test。改动画须跑 --sheet，目视检查并读 check.json。改导出须核验 --export 与 ffprobe。产物放在仓库外。
- 仅访问项目、明确指定的输入和临时输出。禁止递归扫描主目录、Library、云盘、归档、挂载视图或符号链接。不得停止用户的浏览器进程。
