# Oil Video

用一份 JavaScript 时间轴编排产品动效、镜头和立体声拟音。内置 9:16 的「水边 · 做一个线上画展」、16:9 的 14 秒循环片「Glyph · 字体试排台」和 20 秒原创短片「声纹工坊」。浏览器直接运行，无 npm 运行依赖，无需打包。

## 快速验证

使用 Node 22.4+（建议 22.19+）、本机 Chrome、带 libx264 和 AAC 的 FFmpeg 与 ffprobe。macOS 自动使用标准安装位置，其他路径可设 CHROME_PATH。字体随系统变化，中文画面建议安装苹方或等宽度中文字体。

```sh
# 旗舰的 WAV 保存在仓库外。首次准备允许联网时运行下一条 prepare。
export OIL_VIDEO_SFX_CACHE=/tmp/oil-video-sfx-cache
node scripts/sfx-prepare.mjs --pack essentials25 --cache "$OIL_VIDEO_SFX_CACHE"
npm test
node scripts/render.mjs examples/showcase-9x16 --sheet --ratio 9:16 --strict --loop --out /tmp/oil-product/grid.jpg
node scripts/render.mjs examples/showcase-9x16 --export --ratio 9:16 --fps 60 --loop --poster 0.44 --strict --out /tmp/oil-product/booth.mp4
node scripts/render.mjs examples/flagship --export --loop --poster --strict --out /tmp/oil-video-mvp/booth.mp4
node scripts/render.mjs examples/demo-cyan --sheet --out /tmp/oil-video-mvp/demo-grid.jpg
node scripts/render.mjs examples/demo-cyan --export --fps 60 --out /tmp/oil-video-mvp/demo-video.mp4
```

## 制作新片

```sh
node scripts/init.mjs shot --ratio 16:9 --accent '#00C4FF'
node scripts/render.mjs shot --sheet --out shot/grid.jpg
node scripts/render.mjs shot --export --out shot/final.mp4
```

默认 16:9 五拍工程。可加 `--srt file.srt` 导入字幕时码，改写动作后复核节奏。导出可用 `--audio voice.wav --duck` 混音、`--poster [秒数]` 输出 JPEG 与 WebP，`--loop` 检查画面循环并保留合成音尾，`--strict` 将警告计入失败。

配乐默认关闭。可传 `--bgm clean-pluck`、`editorial-groove`、`kinetic-beat`、`aurora-pulse` 或本地音乐文件，用 `--bgm-gain -3` 微调。样片自带配乐时用 `--bgm none` 关闭。导出混音和真峰复测写入 check.json。

双击 index.html 可静音预览，空格切换播放，拖动进度条定位。编辑 film.js 时参阅 [导演手册](SKILL.md)。页面公开 draw(t)、duration、assetsReady、beatPlan、scaleTrack(t)、loop 和 exportAudioPlan()。命令行合成并封装声音，单独试听可用 `node scripts/sound.mjs plan.json mix.wav`。

| 目录 | 职责 |
| --- | --- |
| engine/ | IIFE 挂载 OilVideo。motion、timeline、camera、cursors、stage 分别负责运动、事件、投影、光标与绘制 |
| scripts/ | init 生成工程，chrome 启动隔离 CDP，sound 合成拟音，music 编排配乐与三轨混音，render 服务本地文件并流式编码 |
| examples/demo-cyan/ | HTML、film.js、七拍 SRT，共用仓库引擎 |
| tests/ | node:test 覆盖数学、事件、音频、真实浏览器、故障退出和短片导出 |

默认输出在当前目录。指定 --out 后，同目录写 grid.jpg、check.json，导出时另写 probe.json，临时 WAV 在完成后清理。文件名用 demo-grid.jpg 或 demo-video.mp4 时附属文件沿用 demo- 前缀。同名输出会覆盖。体检发现错误返回 1。非严格分镜另采每秒最多 30 帧。严格分镜与导出按输出时钟逐帧检查对象轨迹、曝光、遮罩与原比例亮色差。严格导出在原子替换前复核候选片的帧时间与解码像素，写入 continuity.ndjson、canvas.ndjson 与 sfx-cues.json，仍需目视审片。仅渲染可信工程。

| --ratio | 像素 |
| --- | --- |
| 3:4 | 1152×1536 |
| 16:9 | 1920×1080 |
| 9:16 | 1080×1920 |
| 1:1 | 1080×1080 |

固定设计尺寸的时间轴按比例居中。需要横版重排时用目标宽高初始化 timeline，按 draw 的 w、h 定位。WebGL2 不可用时自动降级为平面缩放、旋转和快门叠加，预览可用 ?flat 强制验证。

严格检查在 `check.json` 的 `diagnostics` 下提供折返候选 `pingPong` 与节奏摘要 `rhythmSummary`。逐帧的 `continuity.ndjson` 保留原生 `cameraPose` 和各次快门采样的实际时间、可见对象及内容。

单一画布默认使用 `paper`。需要切换世界时，用 `tl.worldAt(time, state)` 返回绘制所用的世界名，在 `draw` 中读取 `state.world`。另用 `tl.bridge({ id, kind: "worldCut", atFrame, fromWorld, toWorld, intent, shutterIsolation: true })` 声明切点，`atFrame` 为切入首帧。检查器会核对声明、绘制结果与像素变化。

## 开发约定

使用浏览器原生 API 与 Node 内置模块，变更前后运行 npm test。按绝对时间求值，避免跨帧可变状态。引擎、光标路径、着色器、程序音效和乐谱独立编写。`continuity-v2.lock.json`、`sfx-v1.lock.json` 锁定共享引擎和 CC0 素材索引。渲染只读取已校验的离线缓存，素材许可见 [LICENSE](assets/sfx-kit/LICENSE)。竖屏样片使用自有 Oil UI 画廊的标志和三幅画作，演示虚构的线上画展设计流程。首尾共用成品画面，操作时相机回正并保持锁定。更多约定见 [AGENTS.md](AGENTS.md)。
