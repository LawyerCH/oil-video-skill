# Oil Video

用一份 JavaScript 时间轴编排产品动效、镜头和立体声拟音。内置 20 秒原创短片「声纹工坊」。浏览器直接运行，无 npm 运行依赖，无需打包。

## 快速验证

使用 Node 22.4+（建议 22.19+）、本机 Chrome、带 libx264 和 AAC 的 FFmpeg 与 ffprobe。macOS 自动使用标准安装位置，其他路径可设 CHROME_PATH。字体随系统变化，中文画面建议安装苹方或等宽度中文字体。

```sh
npm test
node scripts/render.mjs examples/demo-cyan --sheet --out /tmp/oil-video-mvp/demo-grid.jpg
node scripts/render.mjs examples/demo-cyan --export --fps 60 --out /tmp/oil-video-mvp/demo-video.mp4
```

## 制作新片

```sh
node scripts/init.mjs shot --ratio 3:4 --accent '#00C4FF' --srt examples/demo-cyan/demo.srt
node scripts/render.mjs shot --sheet --out shot/grid.jpg
node scripts/render.mjs shot --export --out shot/final.mp4
```

可省略 SRT。生成器复制本仓库引擎到空目录，字幕转为可编辑的 cues。双击 index.html 可静音预览，空格切换播放，拖动进度条定位。编辑 film.js 时参阅 [导演手册](SKILL.md)。页面公开 draw(t)、duration 和 exportAudioPlan()。命令行合成并封装声音，单独试听可用 `node scripts/sound.mjs plan.json mix.wav`。

| 目录 | 职责 |
| --- | --- |
| engine/ | IIFE 挂载 OilVideo。motion、timeline、camera、cursors、stage 分别负责运动、事件、投影、光标与绘制 |
| scripts/ | init 生成工程，chrome 启动隔离 CDP，sound 合成 WAV，render 服务本地文件并流式编码 |
| examples/demo-cyan/ | HTML、film.js、七拍 SRT，共用仓库引擎 |
| tests/ | node:test 覆盖数学、事件、音频、真实浏览器、故障退出和短片导出 |

默认输出在当前目录。指定 --out 后，同目录写 grid.jpg、check.json，导出时另写 mix.wav 和 probe.json。文件名用 demo-grid.jpg 或 demo-video.mp4 时附属文件沿用 demo- 前缀。同名输出会覆盖。体检发现错误返回 1。仅抽查 16 帧，仍需目视审片。仅渲染可信工程。

| --ratio | 像素 |
| --- | --- |
| 3:4 | 1152×1536 |
| 16:9 | 1920×1080 |
| 9:16 | 1080×1920 |
| 1:1 | 1200×1200 |

固定设计尺寸的时间轴按比例居中。需要横版重排时用目标宽高初始化 timeline，按 draw 的 w、h 定位。WebGL2 不可用时自动降级为平面缩放、旋转和快门叠加，预览可用 ?flat 强制验证。

## 开发约定

使用浏览器原生 API 与 Node 内置模块，变更前后运行 npm test。按绝对时间求值，避免跨帧可变状态。引擎、光标路径、着色器、程序音效和示范画面均独立编写，未引入参考工程源码或图片。更多约定见 [AGENTS.md](AGENTS.md)。
