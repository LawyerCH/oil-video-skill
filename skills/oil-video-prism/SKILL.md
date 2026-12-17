---
name: oil-video-prism
description: 用真实棉纸纤维、定向自然光、光学玻璃棱镜色散与物理编辑排版制作高质感视觉短片。优先用于拥有满屏摄影、艺术插画或实体材质的品牌片、编辑专题、手作/消费品与设计叙事。
---

# Oil Video · Prism

## 1. 这套风格是什么感觉

Prism 的世界观是**纸、玻璃、棱镜色散、编辑设计**。

- 画面像一张铺在柔光窗台下的手工棉纸画册：纸面有真实的纤维质感与不平整受光，每一页印刷品都投下近硬远柔的双层定向投影。
- 真正的视觉记忆点不是「卡片换色」，而是**真实的光学玻璃体**（棱柱 `bar`、圆柱透镜 `lens`、水晶球 `sphere`）：它经过文字、摄影或抽象几何时，会真实折射扭曲背后像素、在斜边分出清晰的 RGB 色散光谱，并在下方纸面上投下细腻的彩色焦散。
- 版面不是静态网页，而是可被微距扫掠、翻页、折叠、裁切揭示的实体印刷品；相机永远带着极轻微的呼吸微推，绝不死停。
- **选型红线：Prism 优先依赖满屏级摄影或插画素材。如果题材完全没有高质量图像素材、只想展示纯后台表格或列表，不要选 Prism。**

参考[水岸暮色分镜](examples/dusk/storyboard.md)与[阅读周报分镜](examples/folio/storyboard.md)了解历史兼容实现（注意：**不要复用旧示例的「输入框 → 显影 → 扇开」固定骨架**）。共用[根工作流](../../SKILL.md)，下列命令从仓库根目录运行。

```sh
node scripts/init.mjs /tmp/prism-film --style prism --accent '#c2591a'
```

新项目会得到 6 秒 4 景别的无卡片骨架（大号编辑衬线开场 → 棱镜扫过微距 → 纸面折叠揭示 → 光束收束）。把高分辨率摄影或插画放入 `assets/`，按下面的导演流程从零设计分镜。

---

## 2. 写分镜前必须回答的 6 个导演问题

写任何 `film.js` 之前，必须在 `storyboard.md` 开头逐条写出答案：

1. **一句话**：看完这支片，观众只记住的一句话是什么？（不是功能清单。）
2. **一个画面**：如果只留一帧当海报，是哪一帧？画面里有什么？（如果答案是「一张表格卡/仪表盘」，重想。）
3. **钩子**：前 1.5 秒发生了什么让人不划走？（不能是 Logo 淡入，不能是静止标题卡。）
4. **英雄拍**：全片最重的一拍在第几秒？画面、光束/棱镜、相机、声音在这一拍各做什么？
5. **隐喻**：核心价值如何用**非界面**的材质、摄影、线条或玻璃光学来表达？（例如：讲咖啡用烘焙色纸 + 咖啡豆摄影 + 受光照亮的温度曲线，而不是产区表格。）
6. **收尾**：最后一帧是什么物理动作（翻页定格、光束收束、透镜聚焦）的结果？（禁止「居中品牌字干停 2 秒」。）

---

## 3. 镜头语法、景别与节奏

- **一镜一焦点**：每镜只保留一个绝对主角（一张满屏出血照片、一个巨型展示词、一道穿过的玻璃棱柱、或一条被光照亮的数据曲线）。
- **景别必须大跳跃**：相邻镜头的画面主体占比至少差 `2×`，全片最大与最小占比至少差 `4×`。全片至少包含一个全景版面定场、一个大号展示字拍和一个贴脸微距扫掠。
- **字要么很大，要么没有**：展示级衬线标题占短边 `16%–42%`，一眼读完（3–8 字）。禁止为解释画面而堆叠 14–18px 小字墙或章节编号眉标（如 `02 · 核心特性`）。
- **永不静止**：使用 `prism.camera(t, keyframes)` 的持续微动与 `through: true` 速度连续衔接，静读镜头也要保持缓慢微推或光束漂移；非落版处不得出现超过 `0.8s` 的死帧。
- **转场来自内容**：按动作意图挑选手法，同一种转场全片最多使用 `2` 次。

### 镜头意图 → 可选手法（非固定模板）

| 镜头意图 | 可选视觉与运动手法（每次选不同组合） |
| --- | --- |
| 震撼开场 / 钩子 | 满屏出血摄影慢推 + 遮罩升起大号衬线字；或斜向棱柱 `optic("bar")` 扫过深墨大字分出色散 |
| 材质细节 / 局部强调 | `prism.camera` 推入 `1.5×–2.2×` 微距扫掠 + 圆柱透镜 `optic("lens")` 放大局部纹理或数字 |
| 揭示新信息 / 章节切换 | 物理折纸展开 `prism.fold`；或实体翻页 `prism.pageTurn`；或纸艺裁切揭示 `prism.cropReveal` |
| 数据 / 工艺演化 | 纸面直接画受光细线曲线 `prism.dataCurve` + 单一大数字；或配可选光学显影 `prism.spectral` |
| 英雄拍 / 收束落版 | 水晶球 `optic("sphere")` 聚焦光斑收束主词；或满屏摄影退回棉纸版面定格（静止停留 `≤ 1.2s`） |

---

## 4. 声音弧线

- 音乐弧线与画面同构：克制的原声/温暖质感铺底，英雄拍前有半拍抽空，英雄拍与光束/棱镜焦点重合落地。
- 拟音匹配物理材质：翻页与折纸对齐轻柔 `slide`/`glide`，棱镜扫过与光束聚焦对齐泛音 `sheen`，展示字落地与裁切卡点对齐干脆轻触 `tick`/`tone`。
- 纯拟音验收看 `linear-peak` 约 `−11 dBTP`；含配乐或旁白看回解 `−16 ± 0.5 LUFS`、真峰 `≤ −1.5 dBTP`。

---

## 5. 原语速查（按使用优先级排序）

所有方法挂在 `OilVideo.prism`，配合根仓 `OilVideo.timeline`、`OilVideo.mount` 使用。所有图形均为 `t` 的纯函数，严禁使用 `Math.random()` 或累加状态。

### A. 纸张底座与成片质感层

- `prism.studio(c, w, h, theme, opts)`：铺设棉纸纤维纹理、定向不平整受光、随时间呼吸漂移的光晕与斜向窗光束。传入 `opts = { t, fiber: 0.085, beam: 0.16, lightDir: [-0.62, -0.78] }`。所有 `glows` 与 `accent` 须为 6 位十六进制 `#RRGGBB`。
- `prism.finish(c, w, h, { frame, grain, dither, vignette, warmth })`：确定性帧号微颗粒（中间调最强、纯黑白收敛）、三角分布去色带抖动与极克制暗角。
- `OilVideo.mount({ tl, draw, finish })`：Prism 自动包裹 `mount`，默认开启成片质感层；传 `finish: false` 或 URL 带 `?finish=off` 可关闭以核对排版。

### B. 核心记忆点：光学玻璃体与棱镜色散

```js
// 棱镜长条扫过文字或照片：真实折射偏移背后像素 + RGB 色散 + 纸面彩色焦散
prism.optic(c, {
  shape: "bar",          // "bar" 棱柱 | "lens" 圆柱透镜 | "sphere" 水晶球
  cx: w * (0.2 + 0.6 * u),
  cy: h * 0.5,
  w: d * 0.24,
  h: d * 0.92,
  angle: -0.22,
  refract: 28,
  dispersion: 0.45,
  fresnel: 0.9,
  caustics: 0.8,
  lightDir: [-0.62, -0.78],
});
```

- `shape: "sphere"` 传 `{ shape: "sphere", x, y, r, refract, dispersion, caustics }`，在纸面投射聚焦焦散与彩虹边缘。
- `prism.optic` 直接采样当前画布背后内容（支持摄影、大字、细线、几何），并自动兼容 `prism.camera` 的缩放与旋转变换。

### C. 物理相机与纸张运动

- `prism.camera(t, keyframes, opts)`：返回 `{ x, y, zoom, rotation }`。默认叠加不可通约正弦持续微动（绝不死停）；关键帧加 `through: true` 保持速度连续无停顿。配合 `prism.applyCamera(c, w, h, cam, () => { ... })` 使用。
- `prism.sheet(c, rect, { theme, elevation, lightDir, fiber, border }, slot)`：带近硬远柔双层定向投影、棉纸纤维与受光高光边的实体纸张。
- `prism.fold(c, rect, u, { axis: "vertical"|"horizontal", panels: 2|3, theme, slot })`：纸面物理折痕展开，带随开合衰减的折面受光与阴影。
- `prism.pageTurn(c, rect, u, { from, to, direction: "left"|"right", theme })`：实体书页翻页，含纸背卷边高光与扫过底页的动态投影。
- `prism.cropReveal(c, rect, u, { direction: "up"|"down"|"left"|"right"|"center", theme, slot })`：纸艺锐边裁切揭示，边缘投下微影。

### D. 编辑排版、满屏摄影与数据线

- `prism.load({ hero: "assets/hero.webp" })`：异步解码本地图片，失败时抛出包含资产编号与路径的明确错误，挂入 `window.assetsReady`。
- `prism.bleedPhoto(c, image, rect, { focus, zoom, radius, vignette })`：满屏出血摄影版面，自动裁切与克制边缘压暗。
- `prism.headline(c, { text, x, y, size, color, weight, align, maxWidth, progress, tracking, theme, mask })`：展示级衬线大字，按行遮罩上浮并收拢字距。
- `prism.dataCurve(c, rect, values, u, { theme, color, strokeWidth, grid, fillGlow, peakLabel })`：直接落于纸面的受光细线数据曲线，带发光笔尖与峰值衬线标。

### E. 可选光学转场（降级为手法之一，非默认流程）

- `prism.spectral(a, b, { w, h, theme, focus, seed, refract, dispersion })`：带像素折射扭曲与 RGB 色散焦散前沿的光学显影（仅在真正需要前后状态演变时使用，每片至多一次）。
- `prism.compare(a, b, opts)`：同位分屏对照。

### F. 附录：兼容容器原语（默认不用）

- `prism.prompt(c, opts)`：磨砂玻璃输入框，**仅限 AI 提示词/创作工具题材**，严禁放进非 AI 产品片。
- `prism.cardSlot(c, rect, opts, slot)` / `prism.slotSurface(w, h, drawSlot, theme)` / `prism.cardFan(c, rect, slots, u, opts)`：保留向后兼容，仅在确实需要承载真实产品素材的局部时使用。

---

## 6. 禁用清单与陌生题材演练

### 禁用清单（默认禁止，除非分镜明确论证）

- 整片用同一张卡片/仪表盘从头演到尾、缺乏景别变化。
- 在非 AI 创作工具题材中出现 `prism.prompt` 输入框。
- 以表格卡片或 14–18px 小字墙作为镜头主体超过 `1s`。
- 用「居中品牌字静止超过 `1.2s`」做片尾落版。
- 出现章节编号眉标（如 `01 / 品牌理念`）或与题材无关的占位图。
- 复用旧示例「输入框 → 显影 → 拉帘 → 三卡扇开」的流水线骨架。

### 陌生题材演练（开写代码前自检）

试着为以下三个完全无关的题材只写「6 个导演问题答案 + 4–6 镜景别与手法清单」，对照禁用清单通过后再动代码：

1. **一款木质调香水**：满屏琥珀光影瓶身特写 → 棱柱 `bar` 扫过香调衬线大字分出色散 → 纸面折痕展开原料摄影与留香曲线 → 水晶球 `sphere` 聚焦收束。
2. **一个开源时序数据库**：深墨印刷风巨型延迟数字微距 → `cropReveal` 切入真实压测受光曲线 → `pageTurn` 翻过架构蓝图稿 → 棱镜扫过最终吞吐量数字收尾。
3. **一场独立爵士音乐节**：满屏胶片感乐手剪影 → 圆柱透镜 `lens` 沿演出阵容大字微距滑过 → 双折纸海报展开时间线 → 窗光扫过场地与日期定格。

---

## 7. 审阅与交付

```sh
export OIL_VIDEO_SFX_CACHE=/tmp/oil-video-sfx-cache
film=/tmp/prism-film
node scripts/review.mjs "$film" --out /tmp/prism-proof/review.html
node scripts/render.mjs "$film" --sheet --out /tmp/prism-proof/wide/grid.jpg
node scripts/render.mjs "$film" --sheet --ratio 9:16 --out /tmp/prism-proof/tall/grid.jpg
node scripts/render.mjs "$film" --export --fps 60 --strict --out /tmp/prism-proof/master/final.mp4
```

验收须逐项核对：直看 1080p 关键帧与 60fps 带声成片，检查棉纸质感、光学棱镜折射色散、景别大跳跃、无色带/无裁字，以及 `check.json` 零错误零告警。
