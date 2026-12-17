---
name: oil-video
description: 用水湖蓝工程制图风格导演并制作产品发布片、概念演绎与技术讲解。先回答导演六问定画面与景别，以无影棚受光白场、制图生长、局部微距、展示大字与单次水湖蓝爆发组织镜头，输出带声 60 fps 工作室级成片。
---

# Oil Video · 水湖蓝（工程制图与单次蓝色爆发）

## 1. 这套风格是什么感觉

水湖蓝是**精密工程制图片**：在带极缓明度梯度的无影棚白场上，墨黑字与受光物理表面建立秩序，细虚线构造线与尺寸标注先按时间生长，再长出实体。全片 95% 的时间保持克制的黑白灰与纸面微颗粒，只在全片最重的**英雄拍**爆发一次大面积 `#00C4FF` 水湖蓝；其余时刻蓝色只是角点、游标或一个落点。

它**不是**「纯白背景放圆角卡片、光标反复点按钮变色打勾的后台截图录屏」。每一镜都要能单独截出来当海报——主角是一个数字、一个词、一个被放大的局部细节或一个抽象形态，而不是塞满 14px 小字的界面列表。

风格家族：
- [Aurora 深色极光](skills/oil-video-aurora/SKILL.md)：大面积近黑与有方向性的体积光学，共用成片层、分镜、慢放与导出管线。
- [Prism 光谱显影](skills/oil-video-prism/SKILL.md)：纸张纹理、玻璃折射与棱镜色散编辑设计（需要真实高质图像素材）。
- [Three.js 3D 产品片](skills/oil-video-3d/SKILL.md)：以有体积的实体物件为主角的影棚级 3D 渲染。

运行环境需要 Node 22、Chrome、FFmpeg 与 ffprobe。命令从仓库根目录执行，中间产物与成片放在仓库外。

---

## 2. 导演流程（写任何 `film.js` 之前必须先回答）

新建分镜 `storyboard.md` 时，开头必须先写清以下 **6 个导演问题**，全部答实后再列镜头清单与写代码：

1. **一句话**：看完这支片，观众唯一记住的一句话是什么？（不是功能清单。）
2. **一个画面（海报帧测试）**：如果全片只能留一帧当海报，是哪一帧？画面里只有哪一个主体？（如果答案是「一张仪表盘 / 列表卡」，重想。）
3. **钩子（前 1.5 秒）**：前 1.5 秒发生什么视觉事件让人不划走？（禁止 Logo 淡入，禁止居中静态标题卡。）
4. **英雄拍**：全片最重的一拍在第几秒？画面主体、相机运动、大面积水湖蓝与声音落点在这一拍各自做什么？
5. **隐喻**：核心价值如果不靠界面截图，用什么非界面的几何/制图/粒子形态来表达？
6. **收尾**：最后一个画面是哪一个物理或视觉动作的自然结果？（禁止「品牌名居中静止 2 秒」。）

起片与审阅命令：

```sh
node scripts/init.mjs /tmp/film --ratio 16:9 --accent '#00C4FF'
node scripts/review.mjs /tmp/film --out /tmp/proof/review.html
node scripts/serve.mjs /tmp/film --watch
```

> 默认 `init.mjs` 生成 6 秒 4 景别无控件骨架（定场 → 微距 → 英雄大字 → 动作落点）。全片换色支持 `--accent`、`--background`、`--ink`、`--darkSurface`、`--onAccent`（六位十六进制），有字幕加 `--srt /tmp/voice.srt`。真实素材编号 `A01/A02` 存入 `assets/`，禁止放入与题材无关的占位截图。

---

## 3. 镜头语法与景别跳跃（8 条硬原则）

1. **一镜一焦点**：每镜有且仅有一个主体，必须登记为 `hero`（`s.hero(...)` 或原语选项 `{ hero: true }`）。其余元素要么出画、要么虚化、要么根本不画。
2. **景别必须跳**：相邻两镜主体屏幕占比至少差 **2 倍**；全片最大与最小主体占比至少差 **4 倍**（`check.json` `studio.scaleRange`）。每片至少包含一个**定场**（`establishing`）和一个**微距**（`macro`）。
3. **界面只露局部**：展示真实产品界面时，默认用 `s.detail(asset, region, dest)` 把一个数字、一条曲线或一个关键控件放大到满屏微距；完整界面只允许作为不超过 **1 秒**的定场一闪而过。
4. **字要么很大，要么没有**：画面文字只用展示级三档（`display` / `headline` / `caption`），一眼读完（3–8 字）；禁止为了「解释画面」叠加密密麻麻的小字标签。任意单帧清晰焦内小于画面短边 2% 字高的字符不得超过 **60 字**（`studio.density`）。
5. **永不静止**：任何非落版时刻，相机或主体至少有一个在持续运动。阅读拍必须开启持续低频微动（`drift`）或缓慢推拉，禁止超过 **0.8 秒**的完全静止（`studio.stillness`）；运动跨镜优先用 `through: true` 速度连续衔接，消除「走、停、走、停」的 PPT 翻页感。
6. **转场来自内容**：用 `tl.cut(t, { match: "position" | "scale" | "motion" | "color" })` 驱动硬切匹配，或用像素洗家族承接跨度大的场景切换。同一种转场全片最多用 **2 次**。
7. **强调色稀缺**：大面积 `#00C4FF` 水湖蓝全片只出现 **1 次**，留给英雄拍；其余镜头 95% 保持黑白灰与受光纸面。
8. **声画同构**：英雄拍必须与音乐/拟音的最重落点严格对齐；落点前留出 0.3–0.5 秒抽空（`breath` / 短静音），切点前收束尾音。

### 镜头意图 → 可选手法（按剧情组合，不套固定流程）

| 镜头意图 | 可选手法（任选其一，勿逐片照搬顺序） |
| --- | --- |
| **开场破题** | `s.blueprint` 构造线先画再长出实体 / `s.detail` 直接贴脸微距后急拉定场 / `s.pixelMorph` 1-bit 像素聚合成大数字 |
| **抽象隐喻** | `s.form.flowLines` 信号流 / `s.form.morphGrid` 空间拓扑变形 / `s.form.morphPath` 几何形变 / `s.form.swarm` 粒子汇聚分裂 |
| **核心证据** | `s.detail` 满屏锐利局部微距 / `s.odometer` 机械滚轮大数字 / 受光物理表面 `s.surface` 配合定向投影与移轴推近 |
| **情绪高潮（英雄拍）** | 单次满屏水湖蓝 + `s.type({ tier: "display", mode: "rise" })` 逐字遮罩升起 / `s.pixelScan` 扫描揭示大字结论 |
| **动作收尾** | 运动实体落定成铭牌 / 像素洗反卷显出最终状态 / 微距急拉回全景并保持微推收束（静止 ≤ 1.2s） |

---

## 4. 声音弧线

- **四段戏剧结构**：起（稀疏单色 / 构造轻音）→ 推（密度与频段打开 / 速度峰气流）→ 落（落点前短抽空 + 英雄拍重音冲击）→ 收（长尾收束，不戛然而止）。
- **两套声源**：轻触点与几何节奏默认程序化 `tl.sound(...)`（`key / click / bump / tone / glide / sheet / sheen / slide`）；物理质感（纸张、机械开关）用 CC0 采样 `tl.tap(role, key, at)` / `tl.cue(id, key, at)`。
- **配乐与响度**：`mount({ bgm: { preset: "editorial-groove", bpm: 116, energy: 0.55, gain: -6, duck: true } })` 配合 `tl.beat(t, "burst" | "breath" | "hold", accentTime)`。纯拟音片走线性峰值归一化约 `-11 dBTP`（`normalization.mode !== "dynamic"`）；带配乐或旁白达 `-16 ± 0.5 LUFS`、真峰 `≤ -1.5 dBTP`。

---

## 5. 原语速查（先成片与导演，界面容器在附录）

### 5.1 成片层 `finish`（消除矢量塑料感，默认开启）

在合成终端施加确定性（按帧号 + 像素坐标哈希）亮度相关胶片微颗粒、8-bit 去色带三角抖动、高光微光晕、极克制边缘暗角与微色差、风格调色 `look`（`cyan / neutral / warm-paper / noir / aurora / prism / 3d`）：

```js
OilVideo.mount({
  tl, ratio, accent: "#00C4FF",
  finish: { grain: 0.015, halation: 0.075, vignette: 0.025, aberration: 0.35, look: "cyan" },
  light: { dir: [-0.48, -0.76, 0.92], softness: 0.45 },
  draw,
});
```

排版排错时可传 URL `?finish=off` 或命令行 `--finish off` 临时关闭；各项参数自动记录在 `check.json` 的 `finish` 字段。

### 5.2 物理相机与导演语法（`timeline.js` + `camera.js`）

```js
tl.springCamera({ freq: 3.85, damping: 0.84, depthBlur: 1.8, drift: 0.65 });
tl.subject("core", { x: 420, y: 220, w: 1080, h: 640 });
tl.shot(0,   { end: 1.5, size: "establishing", subject: "core", angle: "level", move: "push", focal: 35 });
tl.cut(1.5,  { match: "scale", from: "core", to: "gauge" });
tl.shot(1.5, { end: 3.0, size: "macro", subject: "gauge", angle: "left", move: "arc", focal: 85 });
tl.focus(3.0, { x: 960, y: 540, zoom: 1.15, yaw: 0, pitch: 0, roll: 0, focal: 50 }, { through: true });
```

- `tl.cameraDrift(opts)`：不可通约多频正弦持续微动，纯函数 `t`，静读镜头永远活着。
- `tl.focus(t, pose, { through: true })`：速度连续穿越关键帧不归零；`focal`（12–200mm，默认 50mm）将透视压缩与 `zoom` 放大分离；`depthBlur` 自动启用光圈散景核并保形高光。
- `tl.shot(t, { size, subject, angle, move, end, focal })`：`size` 取 `establishing | wide | medium | close | macro`；`move` 取 `push | pull | arc | crane | whip | lock`。
- `tl.cut(t, { match, from, to, color })`：`match` 取 `position | scale | motion | color`，自动做帧量化硬切隔离快门。

### 5.3 展示级排版 `s.type` & `s.odometer`（`engine/type.js`）

只提供 `display`（短边 18–45%）、`headline`（6.5–16%）、`caption`（2.6–5.5%）三档，**不提供正文档**。内置中西文光学基线对齐、混排细空格与标点挤压：

```js
s.type({
  text: "一帧[成型]", tier: "display", x: W / 2, y: H / 2, u,
  align: "center", font: "swiss", mode: "rise", unit: "char",
  highlightStyle: "color", lit: true, hero: true,
});
s.odometer({ from: 12.4, to: 99.8, decimals: 1, suffix: "%", x: W / 2, y: H / 2, u, tier: "display", hero: true });
```

- 动画模式：`mode: "rise"`（逐字/逐词遮罩升起）、`"track"`（字距收拢）、`"weight"`（字重插值 `weightFrom -> weightTo`），配合 `[方括号]` 或 `highlight` 局部强调。
- **字体配对原则**：打破全仓单一 `Geist 540` 惯性，每片按气质选定一对「展示字 + 功能字」栈（内置 `swiss / grotesk / editorial / technical`，也支持自定义可变字重字体栈，字重在 `300–760` 间拉出对比）。

### 5.4 2D 受光与物理表面（`engine/light.js`）

```js
s.backdrop({ base: s.white, intensity: 1 }); // 无影棚极缓明度梯度底幕
s.surface({ x: 320, y: 200, w: 1280, h: 680, r: 20 }, {
  elevation: 1.4, material: "paper", hero: true, key: "slab",
});
```

- `material` 支持 `paper`、`frostedGlass`、`brushedMetal`、`ink` 四种物理表面：按场景 `light.dir` 与当前相机位姿连续算出定向双层影（紧贴接触影 + 柔和投影）、受光侧 1px 高光边、背光暗边与面内微梯度。

### 5.5 抽象图形原语 `s.form`（`engine/form.js`）

全部为 `(t, seed)` 纯函数，让无界面拍子具备强视觉叙事力：
- `s.form.dotField(rect, t, { cols, rows, seed, mode: "wave" | "converge" | "pulse" | "radial", progress })`
- `s.form.flowLines(rect, t, { count, steps, seed, curl, progress })`
- `s.form.morphGrid(rect, t, { cols, rows, seed, amplitude, progress })`
- `s.form.morphPath(pathA, pathB, u, { stroke, fill, lineWidth })`（配合 `s.form.shapePoints("circle" | "diamond" | "square" | "hexagon" | "wave", rect)`）
- `s.form.swarm(rect, t, { count, seed, formation: "orbit" | "converge" | "split" | "grid" | "stream", shape })`

### 5.6 水湖蓝专属制图语言（`engine/stage.js`）

- `s.blueprint(rect, u, { unit, material, elevation, grid, hero, paint })`：虚线构造线与角点先按 `t` 生长，尺寸标注数字滚动，随后实体在框内显形。
- `s.pixelMorph(textOrPaint, rect, u, { cols, seed, reverse, hero })`：1-bit 硬边像素散落并聚合成大数字或图形轮廓。
- `s.pixelDissolve(rect, u, paint, { cols, seed, reverse })`：确定性 1-bit 像素格溶解与前沿蓝闪。
- `s.pixelScan(rect, u, paint, { axis, cols, seed })`：1-bit 像素扫描线揭示。
- `s.detail(assetOrPaint, region, destRect, { draft, radius, hero })`：界面或矢量局部满屏微距锐利呈现。
- `tl.scene(t, name, { wash: true, duration })` / `s.pixelWash(u, W, H)`：全屏像素洗转场。

---

## 6. 反过拟合禁用清单与陌生题材演练

### 默认禁用清单（除非分镜中写明不可替代的理由，否则禁止）

1. 以「点击按钮，按钮变色打勾」作为叙事推进手段超过 **1 次**。
2. 把进度条、加载网格作为镜头主体。
3. 片尾居中或左对齐品牌字静止落版超过 **1.2 秒**且缺乏前序动作结果。
4. 「左标题、右卡片」构图连续出现 **2 镜**。
5. 完整仪表盘、后台列表或表格作为主体持续超过 **1 秒**。
6. 章节编号眉标（如 `02 · 并行执行流` 这类工程目录抬头）。
7. 使用与题材无关的占位截图或第三方无关素材。

> 仓库内示例仅用于说明引擎能力，**严禁复用示例的镜头顺序与骨架**。

### 陌生题材自测演练

写新片前，可用以下三个与软件后台无关的题材做 2 分钟心智演练——先写导演六问与 4 镜景别跳跃清单，对照上面 7 条禁用清单全部过关后再落代码：
- **题材 A · 一款冷杉香水**：构图能否用 `s.blueprint` 瓶身比例线 → `s.form.flowLines` 气味扩散 → 单次蓝色爆发大字 → 玻璃质感表面落定，全程零控件？
- **题材 B · 一个开源时序数据库**：能否用 `s.form.dotField` 亿级点阵汇聚 → `s.odometer` 微距延迟数字滚落 → `s.detail` 单条查询曲线微距 → 像素扫描收束？
- **题材 C · 一场城市建筑音乐节**：能否用 `s.form.morphGrid` 声波建筑网格 → `s.pixelMorph` 日期大数字聚合 → 满屏水湖蓝主视觉字拍 → 声场构图落定？

---

## 7. 工作室验收标尺与命令行核验

```sh
node scripts/render.mjs /tmp/film --sheet --fast-sheet --out /tmp/proof/fast.jpg --report /tmp/proof/fast.json
node scripts/render.mjs /tmp/film --sheet --out /tmp/proof/grid.jpg --report /tmp/proof/check.json
node scripts/render.mjs /tmp/film --sheet --finish off --out /tmp/proof/nofinish.jpg --report /tmp/proof/nofinish.json
node scripts/render.mjs /tmp/film --beat 01 --slow 4 --export --out /tmp/proof/slow/01.mp4 --report /tmp/proof/slow/01.json
node scripts/render.mjs /tmp/film --export --ratio 16:9 --fps 60 --out /tmp/proof/wide/final.mp4
```

每次交付前同时核验两套标尺：
- **机检 `check.json`**：
  - `ok === true`、`errors === []`、`finish.enabled === true`；
  - 读取 `studio` 守卫：`focus.heroFrameRatio`（每镜有明确 hero）、`density.maxSmallChars ≤ 60`、`scaleRange.ratio ≥ 4`、`stillness.intervals` 为空、`repeat.maxConsecutive < 3`、`studio.warnings` 逐条清零或有明确导演理由；
  - 带声导出核对 `audio.sync`、`audio.encoded.lufs`（`-16 ± 0.5`）与 `truePeak ≤ -1.5 dBTP`。
- **直看直听六维（参照商业工作室片）**：
  - **D1 海报帧与焦点**：随机抽 6 帧至少 4 帧可直接当海报，0.5s 内看懂唯一主体；
  - **D2 景别与剪辑**：定场/中景/特写/微距跳跃明显，静音看连拍能看出节奏；
  - **D3 材质与成片质感**：受光有方向、接触影贴地、大渐变无色带、颗粒克制不塑料；
  - **D4 运动与相机**：有惯性与持续微动、转场由内容驱动、字级动效无整块淡入；
  - **D5 声音与弧线**：起推落收明确，英雄拍与音乐落点严丝合缝；
  - **D6 原创性与反过拟合**：同风格两片接触表并排看不出模板复用。

---

## 附录：界面容器原语（降级 · 仅用于承载真实产品素材局部）

以下原语仍保留并完全兼容旧片，但**不再作为水湖蓝默认主招式**；使用时必须先在场景内登记 `hero` 焦点，避免堆砌后台卡片：

- `s.cardSlot(x, y, w, h, { dark, title, dots, guide, padding, key, hero }, (ui, rect) => ...)`（`ui.text` `y` 基线为 `middle`；安全区默认内缩 32，有标题再让 86）
- `s.panel` / `s.chrome` / `s.codeCard` / `s.promptCard` / `s.selectedText` / `s.progressGrid` / `s.flowNodes` / `s.button`
- `OilVideo.worldSpace(origin, tl)` / `OilVideo.moveContainer` / `morphRect` / `unpack` / `expandToBleed` / `handoff`
- `fit / device / deck / orbit / stepped / ornaments` 通用辅助模块

> 跨风格 Slot 文字基线速查：水湖蓝 `cardSlot`（位置参数，`middle`）、Aurora `glassSlot`（对象参数，`middle`）、Prism `cardSlot`（`ui.title/body`，`alphabetic`）、3D `canvasScreen`（`middle`）。
