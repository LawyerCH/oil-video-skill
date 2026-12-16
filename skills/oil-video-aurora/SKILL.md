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

优先使用 `OilVideo.lightSequence(beats)`。每拍给整数 frames，选择 draw、title 或 plate。让极光和尘埃沿全片绝对时间推进。先找下一拍还看得见的物件或亮边，再决定相机怎么走。所有动作和声音登记在 film.js，等待 assetsReady 后按绝对秒采样。

```js
const beats = [
  { frames: 90, draw: opening },
  { frames: 120, draw: product, join: "dive", wash: .28, light: "#50E9D7", accent: true },
  { frames: 60, draw: product, join: "relay" },
];
OilVideo.mount({ ...OilVideo.lightSequence(beats), ratio: "9:16", images,
  aurora: { strength: .34 }, dust: { density: 86 }, bloom: { strength: .105, threshold: .63 } });
```

### 逐个切点选择接法

在**入镜拍**写 `join`，`wash` 是切点每侧的秒数，默认 .32，最多取前后两拍各自时长的一半。比如第 04 拍从 4.30 秒开始，`wash:.28` 的穿行覆盖 4.02–4.58 秒。两侧共用同一条相位曲线，每个采样只调用所在拍的画法。`light` 取六位十六进制色，默认沿用场景首色。旧片省略 `join` 仍走 `wave`，新片建议逐处标明。

| join | 画面关系和动作 | 图鉴里的落点 |
| --- | --- | --- |
| `rack` | 切换焦面，前景失焦溶入散射光，新字在近处回清 | 日出 → 潮汐 |
| `dive` | 沿纵深加速，近点拉成长迹，远处物件继续放大 | 潮汐球 → 星盘 |
| `pan` | 相机横移，近处竖向亮边越过画心，两侧作品依次出入画 | 星盘 → 青瓷 |
| `wave` | 斜向光浪上下交接，用在色温或段落转折 | 静水 → 暖色字拍 |
| `slit` | 上下遮片合成一条水平亮线，再从中间打开 | 金色弧光 → 熔岩图表 |
| `iris` | 圆形视野收成一点再打开，周围留出暗场 | 折叠门 → 品牌 |
| `relay` | 原位延续，交给镜内绘制共享物件，不占用 wash 时间 | 字下长出球面、曲线抽丝、丝束折框、门面显影 |

**连续形变**也可写 `relay:true`。两拍的局部时间 `t` 分别计时，共享物件按 `s.at` 计算。示例 02–03 拍共用 `flow`，前拍用 `cameraOffset:-.8` 对齐球面相机。07 拍末先让热流从图表升起，08–09 拍按相同编号把点束折成框，10 拍在框内显出原作。检查切点前后一个采样的中心、大小、速度和受光，留意局部时钟归零带来的跳动。

**连看三拍，再回看全片**。分镜先记每次留下的轮廓、移动轴、速度峰值与读图停顿。如果相邻两次都是整窗退场再入场，挑一处让内容留在原位生长，或沿一个明确的空间方向穿过去。换色或改角度仍算同一手法。连续使用 relay 时也要逐拍看物件具体做了什么。静音看运动，开声核对到达点和音乐重拍，慢放复查遮片边缘、字形叠影和切点两侧。

### 画面与声音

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
