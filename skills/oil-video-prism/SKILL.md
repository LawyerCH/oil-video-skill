---
name: oil-video-prism
description: 用暖纸柔光、玻璃控件、光谱显影和画廊浮卡制作前后对照、数据演绎与多镜故事。适合界面改版、品牌升级、编辑专题、照片与创意工具演示。
---

# Oil Video · Prism

先选观众要追踪的对象。暖纸底幕上保留两团扩散柔光，圆角画框与柔影托住内容。衬线字展示标题和大数字，无衬线字标注动作、单位与来源。磨砂玻璃框承接输入，光谱前沿只在关键变化时扫过。

看[阅读周报分镜](examples/folio/storyboard.md)和[纯 Slot 实例](examples/folio/film.js)，或看[水岸暮色分镜](examples/dusk/storyboard.md)和[双图实例](examples/dusk/film.js)。共用[根工作流](../../SKILL.md)，下列命令从仓库根目录运行。

## ① 采集能对照的素材

照片项目收齐输入 A01、结果 A02、原始指令和获准使用的品牌名，记录来源、权限与裁切焦点。数据项目先核实单位、范围和口径，模拟数字写入分镜说明。对齐关键物件，检查横竖画幅里的脸、字和边缘。完整界面优先等比装进画框。只有两件独立作品时，像样片一样从首帧写明「概念演示」，分镜记录模拟环节。

```sh
node scripts/init.mjs /tmp/prism --style prism --accent '#6754ee'
```

空目录会得到可拖动的色卡显影练习，样例指令沿用改画主题。按题材替换生成的 film.js 中的 study 和 cues，可加 `--ratio 9:16` 和 `--srt /tmp/voice.srt`。将原图放入项目的 assets/，按实物重写分镜和动作。

## ② 写分镜，打开白蓝审阅页

| 题材 | 保持对齐的对象 | 变化与收尾 |
|---|---|---|
| UI 改造 | 线框与成品的同一主按钮 | 聚焦按钮，显影新版，停读再拉帘 |
| 品牌升级 | 字标的基线和中心 | 旧标与新标同位对照，再扇开展示包装和名片 |
| 数据报告 | 相同日期、单位与数值 | 表格显影为图表，缩回后展开总量和峰值 |
| 编辑部故事 | 照片主体与署名 | 照片进版心，焦点移到引语，静读后换页 |
| AI 创作工具 | 提示词指定的局部 | 键入、提交、显影、拖柄回看原貌 |
| 产品选型 | 同规格侧视图 | 三款错峰展开，选中卡推近，只比较一处差异 |

每镜写清素材、占比、操作、声音和下一镜承接的对象。先定比较与落版的阅读时间。用同一画框从满幅退到纸上，键音跟字，提交时按键下沉。显影只在变化最重要的一拍使用，随后让手柄横向揭开原景。连看全片，遇到连续推拉或反复扫光，换成静读、交互或一次向外展开。

```sh
film=skills/oil-video-prism/examples/dusk
node scripts/review.mjs "$film" --out /tmp/prism-proof/review.html
node scripts/serve.mjs "$film" --watch
```

示例从服务读取共享引擎。换成自己的工程时把 film 指向 /tmp/prism。先在离线页核对图片与时码，编码后用服务预览拖动。

## ③ 按绝对时间编码，慢放后带声导出

在 film.js 用根仓的 timeline、mount、morphRect 与下列 `OilVideo.prism` 方法。时间、节拍和音效只写在片内。把加载与显影准备挂入 `window.assetsReady`，等待解码后补画首帧。

- `load({ a: "assets/A01.webp", b: "assets/A02.webp" })` 返回图片字典的 Promise。解码错误会带上编号和路径。
- `studio(c, w, h, theme)` 接受纸色字符串或主题对象。默认暖杏与粉紫，可配 `{ warm, cool, glows: [[x, y, tint], ...], paper, card, ink, line, shadow, accent, rim: [c1, c2, ...], serif, sans, promptBg, promptText }` 完整换肤。光晕与强调色必须为六位十六进制（`#RRGGBB`），非法色值会直接抛错。
- `prompt(c, { x, y, w, h, label, count, press, accent, theme })` 读取 `theme` 的 `rim / promptBg / promptText / sans / accent`；先量整行再按 `count` 显示，长字幕字号缩放下限 `0.55×` 并自动折行截断保护。

### 让画框、内容与时序分开

Slot 是同步函数 `(ui, rect) => ...`，局部原点在左上角，rect 含 x、y、w、h。用 ui.c 画任意内容，ui.palette 读取合并后的主题。`ui.title(label, x, y, size, color, { weight, align, maxWidth })` 与 `ui.body(...)` 均以 `y` 为字母基线，支持防溢出 `maxWidth` 与对齐。**务必在字体与图片就绪后再创建离屏画布**，通过 `window.assetsReady` 串接（避免 Web 字体未加载时把回退字体永久烤进画布）：

```js
const theme = { accent: "#514596", serif: 'Georgia, "Songti SC", serif' };
const options = { w: 1200, h: 800, theme, focus: [.5, .5] };
const before = (ui, r) => {
  ui.title("Field Notes", 72, 150, 86, ui.palette.ink, { maxWidth: r.w - 144 });
  ui.rule(72, 211, r.w - 144, 2);
  ui.body("春季特刊", 72, 304, 42);
};
const after = (ui, r) => {
  before(ui, r);
  ui.pill("本期精选", 72, 360, 32);
};
let paint, wipe;
window.assetsReady = document.fonts.ready.then(() => {
  const a = prism.slotSurface(1200, 800, before, theme);
  const b = prism.slotSurface(1200, 800, after, theme);
  paint = prism.spectral(a, b, options);
  wipe = prism.compare(a, b, options);
});
```

两个工厂的任一端也能直接传函数或已解码 Image，例如 `prism.spectral(photo, after, options)`。传函数时自动准备并复用离屏画布，双函数默认 1200 × 800，混合时默认跟随图片尺寸。显式创建的 surface 可在多个工厂间共享，初始化后保持内容不变。需要实时数字、选中态或动效时，在 cardSlot 内按 t 叠画。**长片内存规范**：`spectral` / `slotSurface` 按镜头懒建或复用（不要一次为 20 个镜头预建全尺寸显影器），传入 `spectral` 的原图先缩放到 `≤ 2×` 画框像素（如画框 1200×800 则原图长边 `≤ 2400px`），避免 4000×3000 照片反复占用大量显存与内存。

```js
// draw 内，frame 取自当前画幅，t 是片内绝对秒数。
const move = (a, b) => OilVideo.velocityCurve((t - a) / (b - a));
const split = .52 * (move(4, 4.7) - move(5.6, 6.2));
prism.cardSlot(c, frame, { theme }, (ui, box) => {
  paint(ui.c, box, move(2, 3.3), split);
});
```

显影进度从 0 到 1，完成后 split 指定左侧原版占比。只做同位对照时用 `wipe(ui.c, box, split)` 替换 paint 调用。focus 控制等比铺满的裁边分配，seed 控制光谱纹理。用 `ui.media(image, { x, y, w, h, radius }, focus)` 安全裁切内图。title、body 的 y 为基线，pill 的 x、y 为左上角。

### 编排多镜

- 空间收放用 `morphRect(full, plate, u)` 改变画框。cardSlot 读取 radius 与弧度 rotation，opts.shadow 是阴影模糊半径。只放大内容时传 `{ theme, zoom: 1 + .12 * u, focus: [.7, .4] }`。
- `prism.cardFan(c, plate, [left, main, right], u, { theme, spread: .8, angle: .13, lag: .25, clampMargin: .03 })` 从中间卡错峰展开。u 传线性 0–1，内部缓动，反向求值即可收拢。spread 是最外侧偏移占卡宽比例，angle 是弧度，lag 是错峰占比。在 `9:16` / `3:4` 等竖屏画幅下，`cardFan` 会按当前画宽与安全边距（默认 `clampMargin: .03`，传 `false` 可禁用）自动收紧 `spread` 防止侧卡与大号数字出画，并把侧卡包围盒同步登记到安全区检查。侧卡的要点放在外缘可见区。
- 键音跟字、短触点对齐按下、泛音跟显影、滑音对齐拉帘或扇开起步。短片选一次主要变化，长片在分镜逐行记录入镜方式，相邻镜头换动作，章节间留无转场的阅读拍。收尾落版静止停留控制在 `≤ 1.2s`，多支同风格作品应交替采用主物定格 + 铭牌、大字结论、界面/显影状态回扣或品牌落版，避免千篇一律的静态落版。

```sh
export OIL_VIDEO_SFX_CACHE=/tmp/oil-video-sfx-cache
node scripts/render.mjs "$film" --beat 03 --handles .2 --slow 4 --export --out /tmp/prism-proof/slow/03.mp4
node scripts/render.mjs "$film" --sheet --out /tmp/prism-proof/wide/grid.jpg
node scripts/render.mjs "$film" --sheet --ratio 9:16 --out /tmp/prism-proof/tall/grid.jpg
node scripts/render.mjs "$film" --export --fps 60 --strict --out /tmp/prism-proof/master/dusk.mp4
```

样片用 essentials25 实录库，首次准备见 [README](../../README.md)。逐镜直看 0.25× 静音慢放，复查按键、前沿、拖柄和裁边。直看直听 1× 全片，核对每份 check.json 的错误、警告和声音同步。纯拟音看 linear-peak 约 −11 dBTP，配乐或旁白看回解 −16 ± 0.5 LUFS、真峰 ≤ −1.5 dBTP。
