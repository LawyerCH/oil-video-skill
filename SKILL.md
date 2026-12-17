---
name: oil-video
description: 用 Piko（默认 #00C4FF，style 兼容 piko / cyan / whitebox，支持 --accent / --background / --ink / --darkSurface / --theme 全片自由换色）工作室风格制作软件、AI 工具、产品发布片、概念演绎与工作流演示。纯白通透无影棚展台、#00C4FF 高亮、工程虚线锚点、轻阴影白/炭黑界面微交互、3D 弹簧侧倾、原生 tl.scene()+s.scenes() 物理推滑/景深穿镜、命名槽位接力、双色版画 duotone、交叉连线解缠 untangle 与 24 列硬边像素洗，输出干净克制的带声 60 fps 成片。
---

# Oil Video · Piko

## 1. 这套风格是什么感觉

主风格对外统一称为 **Piko（默认 `#00C4FF`，`style: "piko"` 与 `"cyan"` / `"whitebox"` 兼容，支持 `--accent / --background / --ink / --darkSurface / --theme` 全片自由换色）**：在极高明度通透的**纯白无影棚展台**上，墨黑主字讲清动作，`#00C4FF` 高亮块与实心角点标记焦点与反馈；工程细虚线参考线（`draft`）建立空间坐标，轻阴影白窗与炭黑画布靠锐利轮廓与极轻贴合接触影立住（不拖灰黑投影雾），离轴 3D 弹簧相机在平正稳读与有动机的侧倾特写间交替呼吸，跨大场首选原生 **`tl.scene()` + `s.scenes()` 物理推滑/景深穿镜、命名槽位接力（`OilVideo.slotRelay` / `s.relay`）与 24 列 1-bit 硬边像素洗**，配留白克制的清脆物理触点音。

在守住 Piko 通透轻盈灵魂的同时，全片默认叠加工作室成片管线：
- **成片层 `finish.js`**：极克制微颗粒（`grain: 0.008–0.010`）、8-bit 去色带三角抖动、零暗角或极轻暗角（`vignette: 0` 或 `≤ 0.008`）与轻高光微光晕，保留微胶片质感同时维持纯白底幕透亮不发脏；
- **物理相机 `camera.js`**：持续不可通约微动（`drift`）、关键帧速度穿越（`through: true`）、焦段与放大分离（`focal`）和光圈散景（`depthBlur`）；离线导出（`?render=1` / `__OIL_VIDEO_EXPORT__`）自动走 5-tap 快门，浏览器实时预览自动默认单次 1-tap 60fps 并缓存 `tl.plan`（零多余参数，仍支持显式 `maxTaps` 覆盖）；
- **声音留白与克制配乐 `music.mjs`**：软件微距/操作演示短片优先**纯干拟音 + 留白**（线性峰值 `-11 dBTP`），或低声量脆脉冲预设 `"whitebox-crisp"`（`gain: -14..-12, energy: 0.24–0.30`，短促低频点脉冲 + 清脆微木鱼/开关拍点 + 大量空气留白，无绵软长尾 pad）；概念发布/情绪演绎短片按需用 `"whitebox-minimal"` 或其余预设；每拍只留 1–2 个与动作强绑定的干脆触点音。

### 核心创作边界（精品产品片 vs 廉价后台录屏）

- **软件/产品界面完全可以是主角**，但必须是**精炼单焦点**：一镜只看 **1 个核心交互或局部微距**（如一支带双光流汇合的指令输入框、一次视口从桌面拖成手机的阻尼吸附、一次径向波纹换色、一块真实界面局部微距），**绝不堆砌 14px 密集后台表格、绝不机械循环 4 次「光标点按钮变色打勾」**。
- **高保真视觉资产优先**：凡涉及真实产品界面、真实摄影、人物、插画或复杂成品页，**优先接入真实截图或 Nano Banana 生图 + 分层抠图补底**（编号 `A01 / A02` 存入 `assets/`），绝不用 Canvas2D 简陋手画写实人物或复杂成品网页。

风格家族：
- [Aurora 深色极光](skills/oil-video-aurora/SKILL.md)：大面积近黑与有方向性的体积光学，共用成片层、分镜、慢放与导出管线。
- [Prism 光谱显影](skills/oil-video-prism/SKILL.md)：纸张纹理、玻璃折射与棱镜色散编辑设计（需要真实高质图像素材）。
- [Three.js 3D 产品片](skills/oil-video-3d/SKILL.md)：以有体积的实体物件为主角的影棚级 3D 渲染。

运行环境需要 Node 22、Chrome、FFmpeg 与 ffprobe。命令从仓库根目录执行，中间产物与成片放在仓库外。

### Piko 统一设计体系（全镜头铁律）

所有 Piko 镜头共用同一套视觉秩序，新增镜头先过这 5 条再谈创意：

1. **底幕与坐标**：纯净亮白（或 `--background` 暖纸）无影棚底 + 贯穿全片的 `1px` 工程细虚线（`s.guide(..., { style: "draft" })`）与实心主题色角点。容器显影用 `s.pixelScan` 默认的**左上→右下对角 1-bit 像素波前**，与全屏 24 列 `pixelWash` 同源；穿镜用 `portalZoom` 时开 `guide: true`（或 `portal.guide()`），让虚线锚框和 4 枚角点锁在被穿入的画框上随推入飞出视口。
2. **浅色优先**：白窗为主，`promptBar` 默认浅色（纯白底、`1px #DCE2EA` 边、墨黑主字、浅灰占位字）。炭黑面只用于代码编辑器或明暗翻转的「暗面」一拍，不做全片底色。
3. **鼠标指针是交互主角**：用 `tl.cursor` / `click` / `drag` / `selectText` 讲动作——带惯性移入、悬停反馈、点击涟漪、阻尼拖拽、拉帘比选、对角划选、点亮双光流发送键与径向波纹，动作完成后利落滑出画框留白。禁止的是「机械连点 4 次表单按钮」，不是指针本身；一镜至少要有一个由指针或手势触发的因果动作。
4. **色彩与阴影**：只用极轻贴合接触影与锐利 1px 轮廓，不画脏灰投影、不铺廉价半透明填色几何；主题色只给焦点、角点、波前与反馈。
5. **镜头精选（宁缺毋滥）**：`s.form.dotField + flowLines` 杂乱波浪线、`morphGrid + morphPath + swarm` 扭曲灰格纸与半透明填色多边形**不进 Piko 推荐镜头清单**（代码保留兼容旧片，但 Piko 短片不要用）。需要抽象隐喻时，优先 `dotMatrixField` 点阵图海、`s.blueprint` 构造线、`pixelScan` 像素显影、`s.duotone` 双色版画、`s.untangle` 交叉连线解缠与 `rippleMask` 波纹（建议采用 **0.55–0.65s 干脆波纹节奏**，快起利落收束，避免 >0.85s 拖泥带水）。

---

## 2. 导演级分镜设计（`storyboard.md`）

开工写任何 `film.js` 之前，必须先完成 `storyboard.md` 并请用户确认，写实以下 **4 项导演蓝图**（并对照「一句话 / 海报帧 / 前 1.5s 钩子 / 英雄拍 / 隐喻 / 收尾」六问自检）：

> **给用户看的分镜与沟通铁律（内外双轨，绝不说黑话）**：`storyboard.md`、离线审阅页和发给用户确认的每一句方案，**都是写给真人看的，不是写给引擎看的**。
> - **严禁出现**：引擎函数与 API 名（如 `promptBar`、`s.relay`、`portalZoom`、`dampedDrag`、`rippleMask`、`s.odometer`、`s.untangle`、`tl.scene`、`check.json`、`drift`）、内部工程/校验术语（如「反过拟合底线」「具名槽位」「1:1 几何锁死」「景别跨度 >6 倍」「24 列硬边像素波前」「0.58s 波纹」「3D 离轴侧倾微距」）和命令行参数（`--accent`、`--theme`）。
> - **必须用画面大白话讲清三件事**：① 屏幕上**看见什么**（哪几个字、哪张图、什么底色）；② 画面**怎么动**（鼠标点了哪、窗口往哪滑、镜头怎么放大钻进去、颜色怎么漫开）；③ 这一幕**想让观众记住什么**。
> - **分镜留弹性空间，不写死细碎微操作**：分镜写清**大方向、核心信息、大致节奏与可选镜头倾向**即可（例如「节奏干脆一点」「这一幕可用大字高亮或波纹切场」），**不要具体到非常细碎或写死偏激的微操作细节**（如精确到毫秒的偏移像素、强行锁死每帧曲线与琐碎动作顺序），给后续视觉编排与动效打磨留出合理弹性空间。
> - 所有引擎原语映射、参数、帧数与自检红线，**由 Agent 在写 `film.js` 时内部消化执行**，不倒给用户读。

1. **视觉资产与分层清单（主角一致性）**
   - 优先采集真实 Logo、产品截图、操作录屏或用 Nano Banana 生成高保真主视觉并拆出**背景补底层 + 前景抠像层**（用于 `layeredParallax` 文字夹层），编号 `A01 / A02` 放进 `assets/`，参考资料编号 `R01 / R02`。
   - 锁定全片主角造型、品牌色板与「展示字 + 功能字」字体配对，禁止使用与题材无关的占位截图或伪造商标。
2. **连续空间穿镜与原生切场锚点**
   - Piko 跨大场首选引擎原生 **`tl.scene(t, name, { direction: "in" | "left" | "up", duration })` + `s.scenes(state, views)`** 物理推滑与景深推进、**命名槽位跨镜接力**（`OilVideo.slotRelay(slots, fromKey, toKey, t, { start, duration, ease })` / `s.relay(...)`，免去手算像素坐标）及底层 **`morphRect / moveContainer / expandToBleed`** 与 **24 列像素洗**（`tl.scene(t, name, { wash: true, duration })`），**严禁单 scene 里靠手写 `if (t < ...)` 硬切或粗暴叠化替代转场**。
   - **`portalZoom` 硬规则（防误用）**：`portalZoom` 只允许用于**前后两镜存在真实视觉/物理包含关系的锚点**（例如从 `dotMatrixField` 图海中的真实缩略卡片冲进去展开成全屏画面，或冲进窗口/画框内部），**严禁把背景里一颗与下一镜无视觉包含关系的圆点放大成粗环再叠化**。
3. **BPM 拍点与骤停留白点**
   - 定好全片 BPM（如 `114 / 116 / 120`）与四段情绪弧线（起 → 推 → 落 → 收）。
   - 标明全片最重英雄拍的时间点，在其前留出 **0.3–0.5 秒骤停留白**（`tl.beat(t, "breath")` 或短抽空），让重音冲击与视觉爆发严丝合缝。
4. **景别跳跃与收尾闭环**
   - 逐镜标注景别（`establishing` 定场 / `wide` 全景 / `medium` 中景 / `close` 特写 / `macro` 微距），相邻景别主体占比至少差 **2 倍**、全片至少差 **4 倍**（`check.json` `studio.scaleRange`）。
   - 设计自然物理收尾或首尾闭环（例如开场点阵展开图海、片尾图海收束回点阵，或由 24 列像素洗翻出最终状态），禁止「品牌名居中静止 2 秒」。

起片与审阅命令：

```sh
node scripts/init.mjs /tmp/film --ratio 16:9 --accent '#00C4FF'
node scripts/review.mjs /tmp/film --out /tmp/proof/review.html
node scripts/serve.mjs /tmp/film --watch
```

> 默认 `init.mjs` 生成 6 秒 4 景别 Piko 工作室骨架（白展台虚线定场 → 局部微距指令交互 → 品牌色英雄字拍与像素洗 → 纯白展台落定成帧）。有字幕可加 `--srt /tmp/voice.srt`。`--style piko` 与旧版 `--style cyan` / `whitebox` 及 `look: "cyan"` 100% 兼容。

### 全片品牌色与 `--theme`

Piko 脚手架默认 `#00C4FF`，支持 `--accent '#5431BA' --background '#FFF6E9' --ink '#1B1430' --darkSurface '#27163A'` 全片自由换色，需要固定反白色时加 `--onAccent '#FFFFFF'`（六位十六进制）：

```js
OilVideo.mount({
  tl, style: "piko", ratio, accent: "#5431BA", background: "#FFF6E9",
  ink: "#1B1430", darkSurface: "#27163A",
  finish: { grain: 0.009, halation: 0.04, vignette: 0, aberration: 0.2, look: "piko" },
  bgm: { preset: "whitebox-crisp", bpm: 108, energy: 0.26, gain: -13, duck: true },
  draw,
});
```

- `background` 控制无影棚底幕与亮窗面色，`s.darkSurface` 控制炭黑画布，`s.ink` 为主墨字，`s.onAccent` 自动按对比度为高亮底挑深墨或纯白字，`s.accentOnDark` 自动保证暗窗高亮文字 ≥ 4.5∶1 对比度。
- `render.mjs --theme oil-ui` 会透传 `?theme=oil-ui`，可在片内按主题表一键换肤（如 `examples/oil-ui-cyan`），同时保留真实产品截图原有配色。

---

## 3. 镜头语法、节奏与反过拟合底线

1. **一镜一焦点**：每镜有且仅有一个核心焦点并登记为 `hero`（`s.hero(...)` 或 `{ hero: true }`），不把 3 张卡片和一屏说明塞进同一帧。
2. **平正与 3D 侧倾交替**：信息阅读、精准交互与文字排版用平正（`0°` 或 `2–3°` 轻偏）；关键转场切入、空间纵深展示与 2–3 处 `1.45–1.85×` 局部微距特写用 3D 弹簧侧倾（`yaw ±8°–14°`、`pitch ±5°–10°`、`roll ±3°–6°`）。
3. **永不死停**：阅读拍保持低频微动（`drift`）或柔和微推，避免超过 **0.8 秒**完全静止（`studio.stillness`）；跨镜运镜优先用 `through: true` 速度连续衔接。
4. **字级克制**：主标题用展示级 `s.type`（`display` / `headline` / `caption`）或 `s.cyanTag`，一眼读完（3–8 字）；任意单帧焦内小于画面短边 2% 的小字不得超过 **60 字**（`studio.density`），16:9 正文建议 `≥ 20px`。
5. **品牌高亮克制有度**：纯白展台与墨黑字建立主秩序，默认 `#00C4FF`（或 `--accent` 品牌色）留给当前焦点、高亮块、工程角点、波纹/光流反馈，以及英雄拍的大面积爆发或 24 列像素洗，避免满屏铺满高饱和底色。
6. **反过拟合禁用清单**：
   - 禁止以「点击按钮变色打勾」作为叙事推进手段超过 **1 次**；
   - 禁止把密集 14px 后台列表/表格作为主体持续超过 **1 秒**；
   - 禁止用进度条或加载网格充当镜头主角；
   - 禁止「左标题、右卡片」构图连续出现 **2 镜**，禁止照抄仓库示例镜头顺序；
   - 禁止片尾纯品牌字无动机静止超过 **1.2 秒**。

---

## 4. 通用原子镜头与可选交互积木库（`engine/atoms.js`）

全部原语为纯函数 `t` 确定性、零外部依赖，既可通过 `OilVideo.atoms.*` 跨风格调用，也在 Piko `draw(s, ...)` 内自动绑定主题为 `s.atoms.*`。严格区分**全风格通用物理/运镜原子**与**软件产品片可选交互原子**：

### A. 全风格通用空间与光学运镜原子（任何题材可用）

| 原子 | 核心能力与典型场景 |
| --- | --- |
| `portalZoom(t, anchor, opts)` | 指数级穿镜推入/退出，内置光射线防偏移聚焦与速度峰动静分离模糊系数（`blur / bgBlur / fgBlur`）及 `apply(c)` / `applyIncoming(c)`。矩形锚点默认推到恰好铺满视口，`applyIncoming` 与锚框实时投影**同一矩阵**（交接窗口内四角误差 `< 1e-3`，零双影零跳变）；`s.atoms.portalZoom` 另给 `portal.paint(world, inner)`（按「外层世界不透明 → 锁在锚框里的内镜渐显 → 虚线锚框」正确排序，推入/拉出通用）与 `portal.outgoing / incoming(paint)`（自动带透明度与 `s.transit()` 免小字误报）和 `guide: true` / `portal.guide()` 工程虚线锚框。**硬规则：只允许用于前后两镜存在真实视觉/物理包含关系的锚点（如 `dotMatrixField` 图海中的真实缩略卡片冲进去展开成全屏，或冲进窗口/画框内部），严禁把背景里一颗与下一镜无视觉包含关系的圆点放大成粗环再叠化** |
| `dotMatrixField(c, w, h, t, opts)` | 点阵圆点空间与 3D 悬浮图海聚散（`mode: "grid" \| "expand" \| "sea" \| "collapse"`），支持填入真实截图/渲染回调、指定 `focusIndex` 导出 `focusRect` 衔接 `portalZoom`，`expand(0)` 与 `collapse(1)` 精确重合实现首尾闭环，自适应亮白底与深暗底 |
| `layeredParallax(c, layers, t, opts)` | 分层多平面视差与**文字夹层合成**（`{ bg, mid, fg, overlay }` 或数组），把巨型展示字夹在背景补底层与 Nano Banana 抠像前景主体层之间，随推拉与微动产生真实空间纵深 |
| `rippleMask(c, origin, progress, drawBefore, drawAfter, opts)` | 以点击或焦点坐标为圆心的径向波纹扩散切换（带光晕前缘环与轻回波），适合一键换色、明暗主题翻转或局部状态切换；**节奏建议 `0.55–0.65s` 干脆波纹**，快速扩散收束、不拖长尾 |
| `lenticularCard(c, rect, tilt, drawFaces, opts)` | 3D 柱镜光栅卡翻转，随倾角在 2–4 套媒介/画面间以光学条纹平滑切换，静止落点内置死区锁止（`resting: true`），**零条纹撕裂** |

```js
// 示例 1：点阵图海聚焦某张真实缩略卡片 → 穿镜推入展开成下一幕全屏画面
const field = s.atoms.dotMatrixField(t, {
  cols: 12, rows: 7, mode: "sea", focusIndex: [6, 3], items: screenshots,
});
const portal = s.atoms.portalZoom(t, field.focusRect, { start: 1.4, duration: 0.7, roll: 3, guide: true });
portal.paint(
  ui => drawField(ui),    // 图海（目标卡片就在 focusRect 里）
  ui => drawNextShot(ui), // 下一镜，严格锁在目标卡片同一像素矩形内渐显
);

// 示例 2：具名布局槽位跨镜接力（零手算像素插值，自动算矩形/圆角/中心/对数缩放）
const slots = {
  card: { x: 240, y: 240, w: 620, h: 380, r: 24 },
  focus: { x: 160, y: 120, w: 1600, h: 840, r: 16 },
};
s.relay(slots, "card", "focus", t, { start: 1.4, duration: 0.55, ease: "settle", hero: true }, (ui, pose) => {
  ui.surface(pose, { material: "paper", elevation: 1.0 });
});

// 示例 3：背景层 → 巨型展示字 → 抠像人物前景层（文字夹层）
s.atoms.layeredParallax({
  bg: { image: bgPlate, depth: 0.2 },
  mid: { text: "FLOAT", depth: 0.56, textOpts: { tier: "display", color: s.ink } },
  fg: { image: subjectCutout, depth: 1.0, fit: "contain" },
}, t, { pan: { x: 40, y: 0 }, zoom: 1.06 });
```

### B. 可选可换肤产品交互原子（仅用于 AI / 软件产品片，绝不强塞非软件题材）

| 原子 | 核心能力与典型场景 |
| --- | --- |
| `promptBar(c, rect, state, theme)` | 高还原 AI 指令输入框：拖入缩略图弹性弹入（`attachment.pop`）、不均匀自然打字节奏、冷暖/品牌双光流沿圆角边框相向汇合于发送键并激起波纹（`beam` / `ripple`，波纹节奏建议 `0.55–0.65s`）、发送箭头平滑变形为停止方块（`sending`）。**默认浅色 Piko**：纯白底、`1px #DCE2EA` 边、极轻接触影、墨黑主字、浅灰占位、附件细边框，双光流用主题色与其高光色；`{ dark: true }` 仅留给暗面镜头 |
| `dampedDrag(t, from, to, opts)` | 带物理阻尼与刻度吸附（`detents` / `snapRadius` / `snapStrength`）的手势拖拽轨道计算器，支持标量、点坐标与矩形（可用于拖动视口边缘从桌面吸附成手机竖屏、拖动滑块或光线控制器） |

```js
// 示例 3：AI 产品片微距指令条 + 双光流汇合触发发送
s.atoms.promptBar({ x: 420, y: 470, w: 1080, h: 124, r: 30 }, {
  text: "把主视觉展开成 3D 悬浮画廊", t, typeStart: 0.1, typeEnd: 1.0,
  attachment: { image: thumbA01, pop: attachU },
  beam: beamU, ripple: rippleU, sending: sendU, hero: true,
}); // 默认浅色；暗面镜头才传 { dark: true }

// 示例 4：视口宽度从桌面拖到竖屏并吸附刻度
const drag = s.atoms.dampedDrag(t, { w: 1280, h: 720 }, { w: 420, h: 760 }, {
  start: 0.3, duration: 0.9, detents: [0, 0.5, 1],
});
```

---

## 5. Piko 与引擎原语速查

### 5.1 成片层、灯光与物理相机

- **成片层 `finish`**：`mount({ style: "piko", finish: { grain: 0.009, halation: 0.04, vignette: 0, aberration: 0.2, look: "piko" } })`（Piko 默认 `vignette: 0` 或 `≤ 0.008`、`grain: 0.008–0.010`，`style`/`look` 均兼容 `"piko"` / `"cyan"` / `"whitebox"`）；排错可用 `?finish=off` 或 `--finish off` 临时关闭。
- **2D 受光与表面 `light.js`**：`s.backdrop({ base: s.white, intensity: 0.92 })` 极高明度纯白无影棚底幕；`s.surface(rect, { elevation, material: "paper" | "frostedGlass" | "brushedMetal" | "ink", hero })` 轻盈贴合接触影与锐利轮廓（不拖厚重灰黑弥散雾）。
- **物理相机 `timeline.js` + `camera.js`**：
  - `tl.springCamera({ freq: 3.85, damping: 0.84, depthBlur: 1.6, drift: 0.55 })`
  - `tl.focus(t, { x, y, zoom, yaw, pitch, roll, focal }, { through: true, sound })`
  - `tl.subject(key, rect)` + `tl.shot(t, { end, size, subject, angle, move, focal })` + `tl.cut(t, { match, from, to })`
  - 零多余参数性能自适应：离线导出（`?render=1` / `__OIL_VIDEO_EXPORT__`）自动 5-tap 快门，浏览器实时预览自动 1-tap 60fps 并缓存 `tl.plan`（仍支持显式 `maxTaps` 覆盖）。

### 5.2 Piko 招牌原语与排版（`stage.js` + `type.js` + `form.js` + `continuity.js`）

| 原语 | 用法 |
| --- | --- |
| `s.type` / `s.odometer` | 展示级三档字（`display / headline / caption`），支持 `mode: "rise" \| "track" \| "weight"`、`[高亮段]` 与机械滚轮数字；按片选字体栈 `swiss / grotesk / editorial / technical` |
| `s.cyanTag("[AI] 写代码", x, y, 56, { u })` | Piko 招牌方括号裁切高亮块，自动配高对比 `s.onAccent` |
| `s.guide("host", { style: "draft", handle: 14 })` | 工程细虚线参考线 + 四角实心品牌锚点，随容器变换实时跟随 |
| `s.panel` / `s.chrome` / `s.cardSlot` | 轻量化白/炭黑窗口与安全区槽位（`ui.text` `y` 基线为 `middle`，内缩 32，有标题再让 86）；配合 `OilVideo.worldSpace(origin, tl)` 编排跨窗空间移镜 |
| `OilVideo.duotone` / `s.duotone` | 双色版画位图映射，默认用当前主题 `ink + accent` 把插画/图片映射为双色版画并内置 WeakMap 离屏缓存（避免逐帧重算像素）；`s.duotone(img, x, y, w, h, opts)` 可一步映射并绘制 |
| `s.untangle(leftLabels, rightLabels, u, opts)` | 交叉连线解缠：左右标签胶囊、错乱交叉贝塞尔连线与中心叉号，随 `u (0→1)` 解缠成平行直线并点亮右侧胶囊与流动脉冲光点，复用主题色 |
| `s.detail(assetOrPaint, region, dest, { draft, hero })` | 真实界面截图或矢量微距局部放大，锐利呈现单个核心细节 |
| `s.pixelWash` / `s.pixelMorph` / `s.pixelDissolve` / `s.pixelScan` | 24 列 1-bit 硬边像素洗转场（`tl.scene(t, name, { wash: true, duration })`）及像素聚合/溶解/扫描家族；`s.pixelScan(rect, u, paint)` 默认左上→右下对角像素波前（`direction: "horizontal" \| "vertical"` 保留旧扫描线） |
| `s.blueprint` | 制图构造线生长（`s.form.*` 生成图形仅为旧片兼容保留，不推荐用于 Piko 短片，见「Piko 统一设计体系」第 5 条） |
| `s.reveal` / `s.link` / `s.codeCard` / `s.promptCard` / `s.selectedText` | 同位拉帘对比、脉动贝塞尔参考连线、词法高亮代码窗、逐行累计字宽划选 |
| `OilVideo.slotRelay` / `s.relay` | 具名布局槽位跨镜接力（`slotRelay(slots, fromKey, toKey, t, { start, duration, ease })`），自动算起止矩形、圆角、中心与缩放进度，纯函数 `f(t)`；`s.relay(..., paint)` 自动包 `s.transit()` |
| `OilVideo.moveContainer / morphRect / unpack / expandToBleed / handoff` | 底层共享元素连续转场与跨屏接力原语 |

> 跨风格 Slot 文字基线速查：Piko `cardSlot`（位置参数，`middle`）、Aurora `glassSlot`（对象参数，`middle`）、Prism `cardSlot`（`ui.title/body`，`alphabetic`）、3D `canvasScreen`（`middle`）。

---

## 6. 声音克制、留白与响度规范

- **Piko 声音克制纪律**：优先干净留白与少量干脆清脆的物理触点音——**每拍仅放 1–2 个与真实动作强绑定的触点音**（`click / key / bump` 与转场轻气声 `sheet`），**去掉冗余 `tone` 和弦与高频 `sheen` 堆砌**，绝不让软件演示片「咋咋呼呼」。
- **Piko 音频选型原则**：
  - **软件微距 / 操作演示短片**：优先**纯干拟音 + 留白**（不传 `bgm`，走线性峰值归一化约 `-11 dBTP`，`normalization.mode !== "dynamic"`）；需要极轻节拍托底时选用脆脉冲预设 **`"whitebox-crisp"`**（`gain: -14` 到 `-12`，`energy: 0.24–0.30`；极短促干净的低频点脉冲 + 清脆干爽的微木鱼/开关式拍点 + 大量干净空气留白，无绵软长尾 pad 和弦）：
    `mount({ bgm: { preset: "whitebox-crisp", bpm: 108, energy: 0.26, gain: -13, duck: true } })`
  - **概念发布 / 情绪演绎短片**：按需选用温润极简铺底 **`"whitebox-minimal"`**（`bpm: 98, energy: 0.28, gain: -12`），或强情绪预设 `"editorial-groove" | "clean-pluck" | "kinetic-beat" | "aurora-pulse" | "confident-minimal" | "warm-atelier" | "precision-cold" | "cinematic-reveal"`，配合 `tl.beat(t, "burst" | "breath" | "hold", accentTime)`。
- **两套声源**：默认程序化 `tl.sound(...)`（`key / click / bump / glide / sheet / slide`，保留 6–8 kHz 清脆瞬态）；需要实录纸张或物理开关质感时叠加 CC0 采样 `tl.tap / tl.cue`。
- **响度分流**：无旁白/配乐的纯拟音片走线性峰值归一化约 `-11 dBTP`；带配乐或旁白走两遍 `loudnorm` 达 `-16 ± 0.5 LUFS`、真峰 `≤ -1.5 dBTP`。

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
  - `studio` 指标：`focus.heroFrameRatio`（每镜有明确 hero）、`density.maxSmallChars ≤ 60`、`scaleRange.ratio ≥ 4`、`stillness.intervals` 为空、`repeat.maxConsecutive < 3`；
  - 带声导出核对 `audio.sync`、`audio.encoded.lufs`（`-16 ± 0.5`）与 `truePeak ≤ -1.5 dBTP`（纯拟音核对 `linear-peak` 约 `-11 dBTP`）。
- **原生直看直听六维（优先用 `read_file` 直看慢放与带声成片）**：
  - **D1 海报帧与焦点**：抽帧可直接当海报，0.5s 内看懂唯一主体，无密集小字堆砌；
  - **D2 景别与连续穿镜**：定场/中景/特写/微距跳跃清晰，镜间有空间穿镜或内容锚点；
  - **D3 Piko 质感与成片层**：纯白展台受光自然、虚线角点克制利落、微颗粒无塑料感、无色带；
  - **D4 运动与微交互**：弹簧 3D 侧倾有动机、持续微动不死停、交互状态翻转干脆；
  - **D5 声音与留白**：起推落收分明、骤停留白与重音落点精准对齐、操作音清脆不发闷；
  - **D6 原创性与资产一致**：真实截图/分层视觉统一，与旧模板无雷同。
