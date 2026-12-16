---
name: oil-video-aurora
description: 用深色极光、三维粒子、光学字拍和真实作品特写制作科技产品发布片、数据演示与设计作品集，复用 oil-video 分镜审阅与带声导出。
---

# Oil Video Aurora · 深色极光

从一处亮边开始。它可以是屏幕边缘、图表峰线，也可以是作品里的地平线。让相机跟着这条线，观众就能从抽象光效找到真实产品。参考 [风格图鉴分镜](examples/optical-gallery/storyboard.md) 和 [镜头代码](examples/optical-gallery/film.js)。

沿用[根 Skill](../../SKILL.md) 的三步工作流。命令从仓库根目录运行，需要支持 WebGL2 的 Chrome。示例的三处实录拟音读取根仓 essentials25 缓存。

## ① 采集素材，找光源和切点

问清观众要记住的产品动作、画幅和时长。将获准使用的截图、作品、录屏放入项目 assets/，按 A01 编号，记录来源与可以裁掉的区域。先看缩略图里的明暗和轮廓，找两幅作品都具备的形状。比如用一颗粒子球引向星盘，让曲线图的波峰变成发光丝束。

```sh
node scripts/init.mjs /tmp/night --style aurora --ratio 9:16 --accent '#50E9D7'
```

脚手架会复制本片需要的引擎，可加 `--srt`。下面用现成样片演示，新项目把 film 改为 /tmp/night。

## ② 写分镜，打开白蓝审阅页

在 storyboard.md 标出片长、画幅和帧率，每拍写下素材编号、主体占比、焦点、运动方向、声音落点和下一镜的接法。先在白蓝页核对原图、文案和切点，再进暗场看发光边缘与小字。

```sh
film=skills/oil-video-aurora/examples/optical-gallery
out=/tmp/night-proof
node scripts/review.mjs "$film" --out "$out/review.html"
node scripts/serve.mjs "$film" --watch
```

## ③ 编排光学镜头，慢放验收，带声导出

优先使用 `OilVideo.lightSequence(beats)`。每拍给整数 frames，选择 draw、title 或 plate。让极光和尘埃沿全片绝对时间推进。同一空间里，用光浪遮住物件交接，用连续形变保留同一物件。所有动作和声音登记在 film.js，等待 assetsReady 后按绝对秒采样。

```js
const beats = [
  { frames: 90, draw: opening },
  { frames: 120, draw: product, wash: .32, light: "#50E9D7", accent: true },
  { frames: 60, draw: product, relay: true },
];
OilVideo.mount({ ...OilVideo.lightSequence(beats), ratio: "9:16", images,
  aurora: { strength: .34 }, dust: { density: 86 }, bloom: { strength: .105, threshold: .63 } });
```

- **极光光浪过桥**。入镜拍的 `wash` 表示切点每侧的秒数，默认各 .32 秒，短拍收至半拍。上一件向上退远，下一件从下方滑入，亮带峰值覆盖交接。用 `light` 选主色，bloom 控制光晕。节奏需要明确断句时再用 `opticalSequence`，为硬切提供 world、intent 与锚点，隔离快门。
- **连续空间形变**。给接力拍设置 `relay:true`，两拍共用绘制函数、相机轨迹和 `s.at`。示例 10.5–11.95 秒按相同点编号把热流折成门框，保留速度和受光方向。镜内时间 `t` 会在拍头清零，用它安排局部动作。
- **真实物料入场**。保留截图信息与布局，容器、光影、色温和聚焦跟随极光。示例第 04、07 拍用 `s.frame({src:"page",glass:.94,edgeLight:.92,ambient:"#50E9D7",spill:.39,scan:{at:.1,duration:1.2,gain:.12},tint:.14,exposure:.82,falloff:.32,focus:.45})`。玻璃边框托住原图，环境色染亮近侧，反光延伸到外部。白底先压曝光并收暗焦外，再减小 aperture 让细字回清。用 zoom、panY 从图表近景拉回全页。

- **暗场和光学**。从近黑 `#020205`、冷青轮廓和一处暖色高光试起。先让主体遮住背光，再用窄亮线交代边缘，最后叠宽而淡的辉光。Canvas 画底片，WebGL2 在线性光中合成曝光和高光。可从 `bloom: {strength: .105, threshold: .63}`、`shutter: {angle: 126, taps: 7}` 起步。小字发灰时先抬高阈值，再看背景是否需要降亮度。
- **粒子穿行**。用 `s.points` 的 sphere、terrain 或 ribbon。自定义 shape(i) 返回三维位置与亮度，用点编号和 t 推导相位。让近点遮住远点，焦距随前缘走。第 03 拍把相机 z 从 −4.53 推到 −1.82，focus 从 3.74 收到 1.19，近景自然撑出画面。
- **字拍和实图**。`opticalBeat` 的 beam 沿字外侧扫过，travel 控制纵移。`opticalStage` 用 panX、panY 选裁切中心，用 drift 延续微推。横图入竖屏可用 strips 按原图留白分条，保留标题、图表与标注的关系。装框图加 reflection 时让倒影向下衰减。需要展示空间厚度时可换侧倾的 `s.frame`。
- **音画配合**。`bgm: "aurora-pulse"` 以 96 BPM 铺底。给关键镜加 `accent: true` 让低鼓对准入点。镜内 `sounds: [[.07, "air", {duration: 1.98, pan: -.15, endPan: .18}]]` 跟住推镜。pad 托住弧光，sheen 提亮字拍，tone 收尾。用 `--bgm none` 单听拟音，纯拟音走 linear-peak；有配乐或旁白走两遍 loudnorm，回解目标 −16 ± 0.5 LUFS、真峰 ≤ −1.5 dBTP。

```sh
export OIL_VIDEO_SFX_CACHE=/tmp/oil-video-sfx-cache
node scripts/render.mjs "$film" --sheet --out "$out/sheet/grid.jpg"
node scripts/render.mjs "$film" --beat 03 --slow 4 --export --out "$out/03/slow.mp4"
node scripts/render.mjs "$film" --range 11.88..12.03 --strip --out "$out/cut/strip.jpg"
node scripts/render.mjs "$film" --export --ratio 9:16 --fps 60 --out "$out/master/final.mp4"
```

逐拍用 video_view 直看 0.25× 静音慢放，复核焦面、粒子闪烁和切点残影。直看直听 1× 成片，检查暗部层次、触点同步和尾音。结合接触表、check.json、probe.json 复核，快动作再看逐帧 strip。结束时关闭自己启动的服务。
