---
name: oil-video-prism
description: 用奶油暖纸棉纤维、柔和呼吸弥散光晕、悬浮磨砂光谱指令栏、真实折射 RGB 色散光谱显影、同位拉帘对照与动态编辑相机制作高质感视觉短片。适合界面改版、AI 创意转化、品牌升级、摄影对比、数据演绎与编辑专题。
---

# Oil Video · Prism

## 1. 这套风格是什么感觉

Prism 的第一招牌灵魂是：**奶油暖纸质感 + 柔和流动弥散光晕 + 光学折射光谱显影 / 同位对照 + 优雅编辑排版**。

- **暖纸与呼吸弥散光晕**：画面铺陈在温润的奶油手工棉纸（`#f8f3ea`）上，纸面带有细腻的程序化棉纤维质感与定向不平整受光；两团或多团柔和弥散光晕（桃金 / 粉紫 / 杏暖 / 鼠尾草，或暗室定制配色）随绝对时间缓慢呼吸漂移，卡片与印刷页投下近硬远柔的双层定向投影。
- **光学折射光谱显影与同位对照**：`prism.spectral` 不再是平面渐变擦除，而是沿亮度弯曲波前产生**真实像素折射偏移 + Cauchy RGB 色散光脊**的魔法显影（Before → After），紧接同位拉帘（`prism.compare`）丝滑回看原貌与成品差异。在 AI 创作、改图、排版改造等转化叙事中，可自然搭配标志性的**悬浮磨砂光谱指令栏**（`prism.prompt`）触发显影。
- **动态相机与玻璃光学点缀**：全程用 `prism.camera(t, keyframes)` 的推拉微距扫掠与持续微动打破「12 秒纹丝不动的静态卡片」，告别静止 25% 尾巴；按需叠入真实光学玻璃体（`prism.optic` 棱柱 `bar` / 圆柱透镜 `lens` / 水晶球 `sphere` 的折射色散与纸面焦散）以及实体折纸/翻页/裁切（`fold` / `pageTurn` / `cropReveal`）作为高级光学与编辑点缀。
- **成片质感层**：`OilVideo.mount` 自动叠加确定性帧号微颗粒、三角分布去色带抖动与极克制暗角（`prism.finish`，传 `finish: false` 或 `?finish=off` 可关）。

参考[水岸暮色分镜](examples/dusk/storyboard.md)（双图实拍 + 指令显影 + 拉帘）与[阅读周报分镜](examples/folio/storyboard.md)（纯 Slot 数据演化 + 扇开），结合下方工作室级动态镜头与光学升级使用（注意：**不要把整片做成纹丝不动的静态表格图，也严禁手画简陋矢量物件冒充摄影资产**）。共用[根工作流](../../SKILL.md)，下列命令从仓库根目录运行。

```sh
node scripts/init.mjs /tmp/prism-film --style prism --accent '#6754ee'
```

新项目会得到 8 秒地道 Prism 工作室起手骨架（暖纸棉纤维 + 柔光晕呼吸 + 动态相机推近微距 → 悬浮磨砂光谱指令栏触发真实折射色散 `spectral` 显影 → 同位拉帘局部精览 → 玻璃棱柱轻掠与动势优雅收尾）。将高保真摄影或精修产品界面放入 `assets/`，按下方导演流程定制分镜。

---

## 2. 写分镜前必须回答的 6 个导演问题

写任何 `film.js` 之前，必须在 `storyboard.md` 开头逐条写出答案：

1. **一句话**：看完这支片，观众只记住的一句话是什么？（不是功能清单。）
2. **一个画面**：如果只留一帧当海报，是哪一帧？画面里有什么？（如果是「整屏密密麻麻的小字表格卡」或「简陋手画矢量图标」，重想。）
3. **钩子**：前 1.5 秒发生了什么让人不划走？（暖纸柔光中满幅摄影推近、大号衬线字遮罩升起，或焦点局部已准备发生魔法变化。）
4. **英雄拍**：全片最重的一拍在第几秒？折射色散 `spectral` 波前、玻璃棱镜光带、相机景别与音乐 `drop` 落点如何重合？
5. **对照与资产**：观众要追踪哪个同位对齐的对象（摄影画面、产品界面、品牌字标或核心数据曲线）？高保真摄影或精修 UI 资产从哪来？
6. **收尾**：最后一帧是什么相机或光学动势的结果？（静止停留 `≤ 1.2s`，严禁末尾 25% 纹丝不动干停。）

---

## 3. 镜头语法、景别变化与节奏

- **景别必须有推拉呼吸**：告别整片同一机位呆看一张卡片！用 `prism.camera` 在全景定场（`1.0×`）与局部微距（`1.2×–1.8×`）之间穿插推扫，用 `through: true` 保持跨段速度连续，静读段也保留轻微呼吸微动。
- **高保真摄影 / 精修 UI 优先**：有实拍或精修设计稿时优先满幅出血（`prism.bleedPhoto`）或大占比画框呈现；数据题材用高对比受光细线曲线（`prism.dataCurve`）或极简色块/大数字，**绝不手画粗糙矢量咖啡豆、简陋小图标或堆叠 14–18px 后台表格墙**。
- **克制使用核心大招**：
  - `prism.spectral` 折射色散显影只在最关键的 Before → After 魔法变化拍使用（每支短片 1 次最惊艳）；
  - `prism.prompt` 悬浮磨砂光谱指令栏按需用于 AI 创作、改图、自然语言指令或转化叙事；非指令型品牌/纯摄影短片可省略，改用光学触点或大字直接引出变化；
  - `prism.optic`（棱柱 / 透镜 / 水晶球）与 `fold` / `pageTurn` / `cropReveal` 作为画龙点睛的光学与编辑点缀，不喧宾夺主。
- **收尾多样化**：交替采用同位回看后玻璃光带收束、满幅摄影退回暖纸画册、三卡错峰扇开（`cardFan`）微动定格、或大号衬线字落版，尾拍静止停留 `≤ 1.2s`。

### 镜头意图 → 可选手法（自由组合，不套死固定流水线）

| 镜头意图 | 可选视觉与运动手法 |
| --- | --- |
| 定场 / 钩子 | 奶油暖纸呼吸光晕 + 满幅出血摄影微推；或动态相机推近画框局部 + 展示级衬线大字 `prism.headline` |
| 指令触发 / 状态准备 | 悬浮磨砂光谱指令栏 `prism.prompt` 逐字键入与按键回弹（适合 AI / 转化叙事）；或光学透镜 `optic("lens")` 锁定局部 |
| 魔法显影（英雄拍） | 真实像素折射 + RGB 色散波前 `prism.spectral` 斜向显影（Before → After），伴随相机舒展与声画高潮 |
| 同位验证 / 局部精览 | 同位拉帘 `prism.compare` 滑柄对比原貌与成品 + `prism.camera` 微距推近焦点 |
| 光学 / 编辑点缀 | 棱柱 `optic("bar")` 扫过分出色散焦散、物理翻页 `pageTurn` / 折纸 `fold` / 裁切 `cropReveal`、或受光曲线 `dataCurve` |
| 优雅收尾 | 三卡错峰扇开 `cardFan` + 持续微动、水晶球 `optic("sphere")` 聚光收束、或暖纸留白落版（静止 `≤ 1.2s`） |

---

## 4. 声音弧线（配合新情绪弧线音乐引擎）

- 配乐优先选用温暖克制的新情绪弧线预设：`bgm: { preset: "warm-atelier", bpm: 102, energy: .48, duck: true }`（轻快产品演示也可用 `"clean-pluck"` 或 `"editorial-groove"`）。
- 在 `timeline` 上标注情绪拍型驱动音乐弧线：`tl.beat(0, "breath")`（柔光起势与键入蓄力）→ 显影前留短促呼吸抽空 → `tl.beat(tReveal, "burst", tReveal)`（情绪高潮落点）→ `tl.beat(tCompare, "breath")`（拉帘精读）→ `tl.beat(tOutro, "hold")`（动势收尾）。
- 拟音匹配物理材质：键入配 `key`，发送按下配 `press`，折射色散显影配左右平移 `sheen`，拉帘配 `slide`，回弹配 `tick`，翻页或棱柱扫过配 `glide` / `tone`。
- 纯拟音验收看 `linear-peak` 约 `−11 dBTP`；含配乐或旁白看回解 `−16 ± 0.5 LUFS`、真峰 `≤ −1.5 dBTP`。

---

## 5. 原语速查

所有方法挂在 `OilVideo.prism`，配合根仓 `OilVideo.timeline`、`OilVideo.mount`、`OilVideo.morphRect` 使用。所有图形须为 `t` 的纯函数，严禁使用 `Math.random()` 或累加状态。

### A. 奶油暖纸、呼吸弥散光晕与成片质感

- `prism.studio(c, w, h, theme, opts)`：铺设奶油棉纸、程序化棉纤维纹理、定向不平整受光、随时间缓慢呼吸漂移的柔光晕（默认桃金 `#ebb98e` + 粉紫 `#b4aedd`，支持 `{ paper, warm, cool, glows: [[x, y, "#RRGGBB"], ...], card, ink, accent, rim, serif, sans }` 完整换肤）与柔和窗光束。传入 `opts = { t, fiber: 0.085, beam: 0.14, lightDir: [-0.62, -0.78] }`。所有 `glows` 与 `accent` 须为 6 位十六进制 `#RRGGBB`。
- `prism.finish(c, w, h, { frame, grain, dither, vignette, warmth })`：确定性帧号微颗粒、三角去色带抖动与极克制暗角；`OilVideo.mount` 自动启用，传 `finish: false` 或 `?finish=off` 可关闭。

### B. 招牌核心：折射色散光谱显影、同位拉帘与悬浮光谱指令栏

```js
// 务必在字体与图片就绪后通过 window.assetsReady 创建离屏画布与显影器
let paint, wipe;
window.assetsReady = document.fonts.ready.then(() => {
  const a = prism.slotSurface(1200, 760, drawBefore, theme);
  const b = prism.slotSurface(1200, 760, drawAfter, theme);
  paint = prism.spectral(a, b, { w: 1200, h: 760, theme, refract: 15, dispersion: 0.044 });
  wipe = prism.compare(a, b, { w: 1200, h: 760, theme });
});
```

- `prism.spectral(a, b, { w, h, theme, focus, seed, refract, dispersion })`：返回 `paint(c, rect, u, split)`。`u` 从 `0` 到 `1` 推进真实像素折射 + Cauchy RGB 色散焦散波前；`u >= 1` 时直接无缝切入同位拉帘 `split`。
- `prism.compare(a, b, opts)`：纯同位拉帘对照 `wipe(c, rect, split)`。
- `prism.prompt(c, { x, y, w, h, label, count, press, accent, theme })`：悬浮磨砂光谱指令栏，带彩虹光谱外框、顶部磨砂玻璃反光、逐字显示与自动防溢出缩放折行保护。
- `prism.cardSlot(c, rect, { theme, shadow, zoom, focus }, slot)` / `prism.sheet(c, rect, { theme, elevation, lightDir, fiber }, slot)`：带近硬远柔双层定向投影的实体画框与棉纸页。
- `prism.cardFan(c, rect, [left, main, right], u, { theme, spread, angle, lag, clampMargin })`：三卡错峰扇开，竖屏自动安全收紧防出画。
- **长片内存规范**：`spectral` / `slotSurface` 按镜头懒建或复用，原图先缩放到 `≤ 2×` 画框像素。

### C. 动态相机（告别静态死帧）

- `prism.camera(t, keyframes, opts)`：返回 `{ x, y, zoom, rotation }`。默认叠加不可通约正弦持续微动；关键帧加 `through: true` 保持速度连续无停顿。配合 `prism.applyCamera(c, w, h, cam, () => { ... })` 使用。

### D. 光学玻璃体与实体编辑点缀（加分项）

- `prism.optic(c, { shape: "bar"|"lens"|"sphere", cx, cy, w, h, angle, refract, dispersion, fresnel, caustics })`：真实采样背后画布像素产生折射偏移、RGB 色散与纸面彩色焦散，适合作为光带掠过或局部放大点缀。
- `prism.fold(c, rect, u, { axis, panels, theme, slot })` / `prism.pageTurn(c, rect, u, { from, to, direction, theme })` / `prism.cropReveal(c, rect, u, { direction, theme, slot })`：纸面折痕展开、实体翻页与锐边裁切。
- `prism.load(files)` / `prism.bleedPhoto(c, image, rect, opts)` / `prism.headline(c, opts)` / `prism.dataCurve(c, rect, values, u, opts)`：资产解码、满幅出血摄影、遮罩衬线大字与受光细线数据曲线。

---

## 6. 禁用清单与陌生题材演练

### 禁用清单（默认禁止，除非分镜明确论证）

- 整片 10–12 秒同一机位纹丝不动看一张静态表格或小字卡片墙，或末尾 25% 完全静止死停。
- 手画简陋矢量物件（如粗糙矢量咖啡豆、廉价矢量图标）代替高保真摄影或精修 UI 资产。
- 强行把每支片做成「折纸翻页 + 玻璃棒滚过纯文字」而丢失 Prism 的暖纸弥散光晕与优雅对照感。
- 在完全不涉及指令/转化的纯摄影短片里硬塞 `prism.prompt` 输入框。
- 出现章节编号眉标（如 `01 / 核心亮点`）或与题材无关的第三方占位图。
- 用「居中品牌字干停超过 `1.2s`」做收尾落版。

### 陌生题材演练（开写代码前自检）

1. **一款 AI 建筑渲染工具**：奶油暖纸 + 柔光晕中，建筑线稿满幅推近 → 底部悬浮 `prism.prompt` 键入「黄昏暖光，混凝土与橡木」→ `prism.spectral` 折射色散波前将线稿瞬间显影为写实建筑摄影 → 相机微距推近立面，同位拉帘滑过对照材质 → 暖纸回落定格。
2. **一款个人阅读与笔记应用改版**：动态相机从柔和粉紫/桃金光晕中推入旧版杂乱摘录页 → 光学棱柱 `optic("bar")` 轻掠触发 `prism.spectral` 显影出通透的编辑排版新版 → 同位拉帘展示留白与字阶变化 → 三卡错峰 `cardFan` 优雅展示高亮、标签与周报汇总微动收束。
3. **一份年度气候与海洋摄影特刊**：满幅出血深海摄影配暖纸画册外框 → `prism.camera` 推近海面细节，折射色散波前叠加十年温度受光细线 `prism.dataCurve` → 实体 `pageTurn` 翻入关键摄影与大号衬线结论 → 玻璃棱柱轻掠收束落版。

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

验收须逐项核对：直看 1080p 关键帧与 60fps 带声成片，确认具备奶油暖纸棉纤维与呼吸弥散光晕、惊艳的折射色散 `spectral` 显影与同位拉帘、持续微动的相机景别、优雅无裁字排版，且 `check.json` 零错误零告警。
