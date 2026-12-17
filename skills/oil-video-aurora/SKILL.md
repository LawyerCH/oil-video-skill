---
name: oil-video-aurora
description: 用深邃暗黑中心、流动边缘极光溢色、真实折射暗玻璃产品视窗、呼吸点阵声球、柔和极光光幕与光圈散景转场制作电影级深色科技短片。
---

# Oil Video · Aurora

## 1. 这套风格是什么感觉

Aurora 的核心灵魂是：**深邃暗黑中心 + 流动边缘极光 + 通透折射暗玻璃 + 呼吸粒子声球 + 丝滑光学转场**。

- **暗黑中心与边缘极光**：底幕取深邃近黑（如 `#02050C` / `#03050A`），中心保持深沉安静以托住内容与发光大字；青、电光蓝、紫罗兰（以及高潮镜切入的暖珊瑚）沿画幅边缘缓慢呼吸流动（`aurora` + 边缘 `s.glow`），必要时配合从画外柔边漫射进来的宽幅极光光幕（`s.volumetricBeam`）与前景光隙——**绝不是纯黑背景里射出一道尖锐三角形舞台激光灯**。
- **真实折射暗玻璃产品视窗**：`s.glassSlot` / `s.frame` 具备真实背景折射（`refract`）、随倾角变化的 RGB 菲涅尔色散边、玻璃厚度与微颗粒质感，用来承载真实产品界面微距、单焦点核心指标或交互动作；配合 `OilVideo.glassLayouts` 非对称构图，彻底告别千篇一律的居中后台列表壳。
- **呼吸粒子与展示级暗场大字**：`s.points` 既能呈现经典的三维呼吸点阵声球（`sphere` / 自定义球面波），也能做引力汇聚（`converge`）与三维信号流线（`stream`）；主字用 `s.luminousText` 或 `s.kineticText` / `OilVideo.opticalBeat`，发光大字本身作为暗场光源微微照亮周围暗雾与玻璃。
- **丝滑光学衔接与成片质感**：内置 6 种光学转场（`dive` / `pan` / `wave` / `slit` / `rack` / `iris`）与连续镜头 `relay`，其中 `rack` 采用 24-tap 光圈散景核保留高光光斑并带微色差；WebGL2 末端默认叠加确定性胶片微颗粒、三角去色带抖动与克制暗角。

参考 [Aurora Studio](examples/aurora-studio/film.js) 与 [Optical Gallery](examples/optical-gallery/film.js) 体会地道 `refA` 的流动边缘极光、声球穿越、折射玻璃与光学转场节奏（注意：**不要套抄旧示例的固定 7 镜模板或「上标题 + 居中列表卡」循环**）。共用[根 Skill](../../SKILL.md)，需要支持 WebGL2 的 Chrome，下列命令从仓库根目录运行。

```sh
node scripts/init.mjs /tmp/night-film --style aurora --ratio 16:9 --accent '#50E9D7'
```

新项目会得到 8 秒地道 Aurora 工作室起手骨架（流动边缘极光 + 呼吸点阵声球 → `dive` 穿越进入汇聚粒子流 → `rack` 光圈散景落入偏置折射暗玻璃焦点交互 → `iris` 动势收束，无尖锥激光、无密集列表卡）。

---

## 2. 写分镜前必须回答的 6 个导演问题

写任何 `film.js` 之前，必须在 `storyboard.md` 开头逐条写出答案：

1. **一句话**：看完这支片，观众只记住的一句话是什么？（不是功能清单。）
2. **一个画面**：如果只留一帧当海报，是哪一帧？画面里有什么？（如果答案是「居中一张多行后台列表卡」，重想。）
3. **钩子**：前 1.5 秒发生了什么让人不划走？（呼吸粒子声球起势、真实产品微距推扫或边缘极光掠过展示大字，不能是静止 Logo 淡入。）
4. **英雄拍**：全片最重的一拍在第几秒？边缘极光/暖色切入、主体交互、折射玻璃与音乐 `drop` 落点如何同步？
5. **隐喻与资产**：哪些镜头用真实产品截图/高精视觉资产做透视特写，哪些镜头用呼吸声球、粒子汇聚或柔光光幕表达核心能力？
6. **收尾**：最后一个画面是什么光学或物理动势的结果？（静止停留 `≤ 1.2s`，禁止干停 2–3 秒纯字落版。）

---

## 3. 镜头语法、构图多样性与节奏

- **一镜一焦点**：每镜只立一个绝对主角，中心保持深沉暗场，边缘由流动极光托住空气感。
- **打破单一居中套壳**：交替使用呼吸粒子球、全屏出血实图推扫（`s.frame({ bleed: true })`）、偏置/出血折射暗玻璃（`glassLayouts`）、双深度错位玻璃（`depth-back` + `depth-front`）与纯大字拍；禁止连续两镜重复同一居中卡片构图。
- **景别大跳跃**：相邻镜头主体屏幕占比至少差 `2×`，全片包含宏观定场、粒子或产品微距特写与高反差展示字拍。
- **真实资产优先，拒绝小字墙**：真实产品截图放进 `assets/` 并用 `ui.media` 或 `s.frame` 做局部特写；展示大字一眼读完（3–8 字），绝不在暗玻璃里堆叠 14–18px 后台列表、进度条或章节编号眉标（如 `02 · 算力监控`）。
- **永不死停**：每镜配连续 `camera: [{ t: 0, ... }, { t: dur, ... }]` 与绝对时间 `s.at` 流动极光，非落版处杜绝超过 `0.8s` 的静止帧。

### 光学衔接 `join`（按镜头意图选用，同一种全片最多用 `2` 次）

所有动作与声音在 `film.js` 定时。`OilVideo.lightSequence(beats)` 每拍给整数 `frames`，入镜拍声明 `join`（`wash` 默认 `.32`，最多占相邻镜头各一半）：

| join | 镜头意图与光学特征 |
| --- | --- |
| `dive` | 沿纵深穿过前缘、近点径向拉长，适合从呼吸声球潜入细节或进入产品视窗 |
| `rack` | 24-tap 光圈散景失焦再回清，高光保形为光斑并带微色差，适合情绪切换或焦点落到折射玻璃 |
| `pan` | 竖向高光竖棂横移并带动视差，适合空间横向切换 |
| `wave` | 斜向极光柔波扫过揭幕，适合强情绪起势或版本亮相 |
| `slit` | 沿水平光缝收拢再展开，适合双视图或双状态利落切换 |
| `iris` | 光圈收束成点再打开，适合聚光收尾或独立章节 |
| `relay` | 保留同一主体、轨迹与焦面连续衔接，省去遮片 |

---

## 4. 声音弧线（配合新情绪弧线音乐引擎）

- 配乐优先选用新情绪弧线预设：`bgm: { preset: "aurora-pulse", bpm: 96, energy: .50, duck: true }`（或偏电影史诗用 `"cinematic-reveal"`、偏冷峻精密用 `"precision-cold"`）。
- 显式标注拍型驱动音乐情绪弧线：`kind: "breath"`（极光呼吸起势与推进）→ 英雄拍前留短促呼吸抽空 → `kind: "burst", accent: true`（情绪高潮落点）→ `kind: "breath"`（精读留白）→ `kind: "hold"`（动势收尾且静止 `≤ 1.2s`）。
- 拟音与音乐共空间：关键转场与高潮落点配实录 whoosh / 低击（`sfxEvents`），镜内交互与光束聚焦配 `sounds`。
- 纯拟音用 `--bgm none` 验收 `linear-peak` 约 `−11 dBTP`；含配乐回解核对 `−16 ± 0.5 LUFS`、真峰 `≤ −1.5 dBTP`。

---

## 5. 原语速查

### A. 流动边缘极光、柔边极光光幕与成片质感

- `OilVideo.mount({ ..., background: "#02050C", colors: [accent, "#457DFF", "#9778FF"], aurora: { strength: .66, speed: .72 }, bloom: { strength: .115, threshold: .62 }, finish: { grain: 0.018, dither: 1, vignette: 0.14 } })`：
  - 默认 `aurora`（`"horizontal"` / `"vertical"`）沿画幅边缘柔和流动、中心保留深邃真黑；也可在场景里叠加按 `s.at` 漂移的边缘 `s.glow`（在高潮拍切入暖珊瑚 `#FF6E40` 制造冷暖边缘张力）。
  - WebGL2 末端默认开启亮度相关胶片微颗粒（中间调最强、纯黑白收敛）、三角去色带抖动与克制暗角；传 `finish: false` 或 URL 带 `?finish=off` 可关闭核对。
- `s.volumetricBeam({ x, y, angle, spread, length, color, secondary, strength, occluders, fogLayers, parallax, clock })`：
  - 从画外宽幅羽化漫射进来的**有机极光光幕 / 柔边光束**（无尖锐顶点、无硬边三角形），自带波纹光带与相机视差暗雾层，可与边缘 `aurora` / `glow` 自然叠加；传入 `occluders: [{ x, y, w, h }]` 或 `[{ x, y, r }]` 可让前景物体在光幕中切出柔和明暗光隙。
- `s.focalLight({ x, y, color, secondary, radius, strength, beamAngle })`：在声球、大字或核心产品视窗背后托起局部因果光晕，四周保持深黑。

### B. 呼吸点阵声球与有目的的粒子流

- **呼吸声球（`refA` 招牌）**：`s.points({ key: "orb", x, y, radius, count: 3600, bleed: true, colors, shape(i, n) { ... } })` 或 `shape: "sphere"`，配合 `s.focalLight` 做呼吸膨胀并接 `dive` 穿越。
- **引力汇聚 / 信号流**：`s.points({ shape: "converge", converge: u, lightSource: "auto", ... })` 与 `s.points({ shape: "stream", strands: 5, lightSource: "auto", ... })`，粒子进入光区自然提辉，暗区深沉克制。

### C. 真实折射暗玻璃视窗与非对称构图

`s.glassSlot` 默认启用真实背景折射（`refract`）、RGB 菲涅尔色散边（`dispersion`）、玻璃厚度侧边（`thickness`）与表面微纹理（`surfaceGrain`）。通过 `layout` 构图预设打破居中套壳：

- `layout` 预设：`"offset-right"`、`"offset-left"`、`"bleed-right"`、`"bleed-left"`、`"foreground-occlude"`、`"depth-back"`、`"depth-front"`、`"macro-corner"`。

```js
// 偏置折射暗玻璃：承载真实产品实图或单一焦点指标，透出背后的流动极光
s.glassSlot({
  key: "hero-glass",
  layout: "offset-right",
  ambient: "#FF6E40",
  refract: 0.78,
  slot(ui, { w, h }) {
    ui.text("0.4 ms", { x: w * 0.10, y: h * 0.36, size: w * 0.21, weight: 700 });
    ui.sparkline({ x: w * 0.10, y: h * 0.56, w: w * 0.80, h: h * 0.28,
      values: [.64, .58, .62, .38, .41, .26, .22, .16], color: ui.palette.accent });
  },
});
```

- 真实产品截图特写可用 `s.frame({ src: "page", w: s.w, h: s.h, bleed: true, zoom: 1.7, panY: .4 })` 或 `slot` 内的 `ui.media({ src, zoom, panX, panY, dim, feather })`。

### D. 暗场发光大字与动能字

- `s.luminousText({ key, text, x, y, align, size, maxWidth, glowColor, intensity, progress })`：自发光展示大字，自动向暗雾散发光晕并照亮临近玻璃。
- `s.kineticText(...)` 与 `OilVideo.opticalBeat(...)`：适合利落的纵深推字与品牌收束。

### E. 附录：兼容界面控件（仅用于真实产品微距局部）

- `ui.row`、`ui.input`、`ui.pill`、`ui.eqBars`、`ui.sparkline`、`s.promptBox`、`s.wheelList`、`s.tabs` 保留向后兼容，只用于真实交互微距，严禁拼装整屏后台列表卡。

---

## 6. 禁用清单与陌生题材演练

### 禁用清单（默认禁止，除非分镜明确论证）

- 从画面内单点射出的尖锐三角形激光束、舞台锥形聚光灯或生硬几何光锥。
- 铺满整屏、淹没暗黑中心的廉价均匀渐变背景。
- 连续两镜使用「上标题 + 居中卡片」或「左标题 + 右卡片」重复构图。
- 在暗玻璃里堆叠多行 14–18px 后台列表、进度条或章节编号眉标（如 `02 · 并行执行流`）。
- 静止停留超过 `1.2s` 的纯字落版，或无镜头运动的 2–3 秒死帧。
- 用整屏均匀高斯糊替代 `rack` 光圈散景失焦。

### 陌生题材演练（开写代码前自检）

1. **一款声学降噪耳机**：深黑中心呼吸点阵声球随低频脉动 + 边缘电蓝极光 → `dive` 潜入 `stream` 噪声抵消粒子流 → `rack` 光圈散景落入 `bleed-right` 暗玻璃折射实时降噪曲线与 `-48 dB` 巨型读数 → `iris` 光圈收束收尾。
2. **一个 AI 代码推理引擎**：宽幅青紫柔边极光光幕掠过自发光巨字 → `wave` 极光扫入真实编辑器局部全屏出血推扫 → `slit` 切入 `offset-right` 折射玻璃展示单焦点延迟骤降与暖珊瑚边缘反光 → 信号流线环绕品牌动势收尾。
3. **一场午夜电子音乐节**：低频同步边缘极光呼吸 + 呼吸粒子声球扩张 → `dive` 穿越进入 `converge` 环形声场微距 → `rack` 散景切入 `foreground-occlude` 暗玻璃折射主视觉大字与演出日期 → `iris` 聚光定格。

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

直看 1080p 关键帧与 60fps 带声成片，确认拥有深黑中心与流动边缘极光溢色、无尖锥激光伪影、通透暗玻璃真实折射与光圈散景光斑、清晰情绪音乐弧线，且 `check.json` 零错误。
