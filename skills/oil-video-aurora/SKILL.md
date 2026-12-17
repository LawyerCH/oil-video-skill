---
name: oil-video-aurora
description: 用大面积真黑留白、因果体积光束、真实折射光学玻璃、自发光暗场大字与光圈散景失焦制作电影级深色光学短片。
---

# Oil Video · Aurora

## 1. 这套风格是什么感觉

Aurora 的核心法则是：**大面积真黑、一处光**。

- 画面默认保留 **60% 以上深邃真黑**（如 `#03050A`），告别均匀铺满全屏的廉价紫青渐变。
- 极光不是背景壁纸，而是有结构、有因果关系的**定向体积光源**（`s.volumetricBeam`、`s.focalLight`）：前景物体遮挡光束产生明暗光隙，多层暗雾随相机视差缓慢流动；光的位置与色彩由叙事焦点驱动。
- 光学玻璃（`s.glassSlot`）真实折射背后光束与暗幕，边缘带 RGB 色散、随相机倾角变化的菲涅尔高光与玻璃厚度感；绝不再作为居中的后台列表容器使用。
- 展示级大字（`s.luminousText`）本身就是暗场里的发光体，会照亮周围暗雾与玻璃；转场失焦（`rack`）采用真实光圈散景核，高光保形为光斑并带微色差；WebGL2 末端默认叠加确定性胶片微颗粒、三角去色带抖动与极克制暗角。

参考 [Aurora Studio](examples/aurora-studio/film.js) 与 [Optical Gallery](examples/optical-gallery/film.js) 了解底层光学管线（注意：**不要复用旧示例的「左标题 + 右卡片」或固定 7 镜骨架**）。共用[根 Skill](../../SKILL.md)，需要支持 WebGL2 的 Chrome，下列命令从仓库根目录运行。

```sh
node scripts/init.mjs /tmp/night-film --style aurora --ratio 16:9 --accent '#50E9D7'
```

新项目会得到 6 秒 4 景别的无列表卡骨架（真黑光束起势 → 粒子汇聚微距 → 偏置光学聚焦 → 动势收束）。

---

## 2. 写分镜前必须回答的 6 个导演问题

写任何 `film.js` 之前，必须在 `storyboard.md` 开头逐条写出答案：

1. **一句话**：看完这支片，观众只记住的一句话是什么？（不是功能清单。）
2. **一个画面**：如果只留一帧当海报，是哪一帧？画面里有什么？（如果答案是「右边一张后台列表玻璃卡」，重想。）
3. **钩子**：前 1.5 秒发生了什么让人不划走？（不能是 Logo 淡入，不能是静止标题卡。）
4. **英雄拍**：全片最重的一拍在第几秒？哪一束体积光、哪个主体动作与音乐落点在这一拍重合？
5. **隐喻**：核心能力如何用粒子汇聚、信号流、光束穿透遮挡物或暗场大字来视觉化，而非后台界面？
6. **收尾**：最后一个画面是什么物理/光学动势的结果？（禁止「居中或左对齐品牌名静止 2 秒」。）

---

## 3. 镜头语法、景别与节奏

- **一镜一焦点**：每镜只立一个绝对主角，其余区域交给深黑负空间或散景虚化。
- **景别必须大跳跃**：相邻镜头主体屏幕占比至少差 `2×`，全片最大与最小占比至少差 `4×`；必须包含全景定场、贴脸微距与大字拍。
- **字要么很大，要么没有**：主字采用自发光展示级大字（短边 `18%–42%`，3–8 字一眼读完）；禁止在玻璃卡里堆叠 14–18px 列表行、进度条或章节眉标（如 `02 · 并行执行流`）。
- **永不静止**：每镜配连续相机轨迹 `camera: [{ t: 0, ... }, { t: dur, ... }]` 或持续粒子/光束运动，杜绝超过 `0.8s` 的死帧。
- **声画同构**：英雄拍前留出呼吸抽空，英雄拍同时触发 `accent: true` 与重量级拟音/低击。

### 光学衔接 `join`（按镜头意图选用，不绑死题材）

所有动作与声音在 `film.js` 定时。`OilVideo.lightSequence(beats)` 每拍给整数 `frames`，入镜拍声明 `join`（`wash` 默认 `.32`，最多占相邻镜头各一半；同一种转场全片最多用 `2` 次）：

| join | 镜头意图与光学特征 |
| --- | --- |
| `rack` | 真实光圈散景失焦再回清：高光保形为光斑并伴随微色差，适合情绪转换或焦点重聚 |
| `dive` | 沿纵深穿过前缘、近点径向拉长，适合从宏观潜入微观粒子或细节 |
| `pan` | 竖向高光竖棂横移并带动视差，适合空间横向切换 |
| `wave` | 斜向体积光扫过揭幕，适合强情绪起势或高潮揭示 |
| `slit` | 沿水平光缝收拢再展开，适合利落的对比切换 |
| `iris` | 光圈收束成点再打开，适合聚光收尾或独立章节 |
| `relay` | 保留同一主体、轨迹与焦面连续衔接，省去遮片 |

---

## 4. 声音弧线

- `bgm: { preset: "aurora-pulse", bpm: 96, energy: .47, duck: true }` 或按情绪指定预设；阅读与留白拍显式标 `kind: "breath"`，关键落点标 `accent: true`，尾拍用 `kind: "hold"` 且静止停留 `≤ 1.2s`。
- 拟音与音乐共空间：过渡配实录 whoosh / 低击（`sfxEvents`），焦点与光束汇聚配镜内 `sounds`。
- 纯拟音用 `--bgm none` 验收 `linear-peak` 约 `−11 dBTP`；混音回解核对 `−16 ± 0.5 LUFS`、真峰 `≤ −1.5 dBTP`。

---

## 5. 原语速查（按使用优先级排序）

### A. 成片质感与真黑体积光底座

- `OilVideo.mount({ ..., background: "#03050A", aurora: false, finish: { grain: 0.018, dither: 1, vignette: 0.14 } })`：
  - WebGL2 末端默认开启亮度相关胶片微颗粒（中间调最强、纯黑白收敛）、三角分布去色带抖动与克制暗角；传 `finish: false` 或 URL 带 `?finish=off` 可关闭以核对排版。
  - 建议片级设 `aurora: false` 或 `aurora: { direction: "volumetric" | "focal", strength: .58 }`，将光作为镜头里的因果要素而非铺满全屏的渐变背景。
- `s.volumetricBeam({ x, y, angle, spread, length, color, secondary, strength, occluders, fogLayers, parallax, clock })`：
  - 绘制定向体积光束与多层视差暗雾；传入 `occluders: [{ x, y, w, h }]` 或 `[{ x, y, r }]` 可让前景物体真实遮挡光束、投出明暗光隙。
- `s.focalLight({ x, y, color, secondary, radius, strength, beamAngle })`：在叙事焦点或结果位置点亮局部因果光源，四周保持真黑。

### B. 自发光暗场展示大字

```js
s.luminousText({
  key: "hero-word",
  text: "ZERO LATENCY",
  x: s.w * 0.10,
  y: s.h * 0.52,
  align: "left",
  size: s.d * 0.21,
  glowColor: s.colors[0],
  intensity: 0.88,
  progress: OilVideo.ease.snap(t / 0.55),
});
```

- `s.luminousText` 自动向周围暗雾散发多层柔光，并将自身登记为场景光源，照亮临近的光学玻璃面。也可配合 `OilVideo.opticalBeat` 做纵深推进字拍。

### C. 有目的的粒子群集

- `s.points({ shape: "converge", converge: u, lightSource: "auto", ... })`：粒子从深黑空间沿螺旋引力轨迹聚合成核心或环体（可叠加 `morph: "glyph", targetText` 聚合成字形）。
- `s.points({ shape: "stream", strands: 5, lightSource: { x, y, color, radius, boost }, ... })`：多束流线沿三维路径高速流动，进入体积光区域的粒子被真实照亮提辉，暗区保持深沉克制。

### D. 真光学玻璃与非对称构图预设

`s.glassSlot` 默认启用真实背景折射（`refract`）、RGB 色散边缘（`dispersion`）、随相机倾角变化的菲涅尔高光边、玻璃厚度侧边（`thickness`）与细微表面纹理（`surfaceGrain`）。**不要再使用默认居中大卡，务必指定 `layout` 构图预设或显式极端偏置坐标：**

- `layout` 预设：`"bleed-right"`、`"bleed-left"`、`"offset-right"`、`"offset-left"`、`"foreground-occlude"`、`"depth-back"`、`"depth-front"`、`"macro-corner"`。

```js
// 偏置出血光学玻璃：只承载一个巨型指标或局部实图，不堆列表与进度条
s.glassSlot({
  key: "peak-metric",
  layout: "offset-right",
  ambient: s.colors[0],
  slot(ui, { w, h }) {
    ui.text("0.4 ms", { x: w * 0.10, y: h * 0.44, size: w * 0.24, weight: 700 });
    ui.text("P99 端到端", { x: w * 0.10, y: h * 0.72, size: w * 0.068, color: ui.palette.muted });
  },
});
```

- 实图特写可用 `s.frame({ src: "page", w: s.w, h: s.h, bleed: true, zoom: 1.8, panY: .4 })` 或在 `slot` 内调用 `ui.media({ src, zoom, panX, panY, dim, feather })`。

### E. 附录：兼容界面控件（默认不用）

- `ui.row`、`ui.input`、`ui.pill`、`ui.eqBars`、`ui.sparkline`、`s.promptBox`、`s.wheelList`、`s.tabs` 保留向后兼容，仅用于承载真实产品界面的微距局部，严禁用来拼装整屏后台卡片。

---

## 6. 禁用清单与陌生题材演练

### 禁用清单（默认禁止，除非分镜明确论证）

- 均匀铺满全屏、缺乏真黑对比与方向性的紫青背景渐变。
- 「左标题、右玻璃卡」构图连续出现两镜。
- 在 `glassSlot` 内堆叠多行后台列表、加载进度条或 14–18px 小字墙超过 `1s`。
- 章节编号眉标（如 `02 · 算力监控`）或与题材无关的第三方占位截图。
- 居中或左对齐品牌字干停超过 `1.2s` 落版。
- 用整屏均匀糊掉替代真实光圈散景失焦。

### 陌生题材演练（开写代码前自检）

试着为以下三个完全无关的题材只写「6 个导演问题答案 + 4–6 镜景别与光学手法清单」，对照禁用清单通过后再动代码：

1. **一款木质调香水**：真黑中一束暖琥珀体积光被瓶身剪影遮出光隙 → 微距颗粒流 `stream` 模拟香气扩散 → `rack` 散景转入偏置玻璃折射香调大字 → 光束收束定格。
2. **一个开源时序数据库**：自发光巨型吞吐量数字点亮暗雾 → `dive` 潜入 `converge` 粒子写入汇聚流 → `foreground-occlude` 光学玻璃折射实时延迟微距峰值 → `wave` 光扫落版。
3. **一场独立电子音乐节**：低频同步体积光柱切开暗雾 → `stream` 声场粒子沿弧线穿行 → `bleed-left` 玻璃折射主视觉大字与日期 → `iris` 聚光收束。

---

## 7. 审阅与交付

```sh
export OIL_VIDEO_SFX_CACHE=/tmp/oil-video-sfx-cache
film=/tmp/night-film
node scripts/review.mjs "$film" --out /tmp/night-proof/review.html
node scripts/render.mjs "$film" --sheet --ratio 16:9 --out /tmp/night-proof/wide/grid.jpg
node scripts/render.mjs "$film" --sheet --ratio 9:16 --out /tmp/night-proof/tall/grid.jpg
node scripts/render.mjs "$film" --export --ratio 16:9 --fps 60 --out /tmp/night-proof/master/final.mp4
```

直看 1080p 关键帧与 60fps 带声成片，确认画面拥有 ≥60% 真黑负空间、清晰体积光束与光隙、真实玻璃折射与散景光斑、无暗部色带、无小字墙，且 `check.json` 零错误。
