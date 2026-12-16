---
name: oil-video-prism
description: 用暖纸、玻璃输入框和光谱显影制作设计工具的功能短片，适合演示一句指令怎样改变画面，留出同位对照与作品落版时间。
---

# Oil Video · Prism

让观众看清一句输入改了什么。参考 [水岸暮色分镜](examples/dusk/storyboard.md) 与 [film.js](examples/dusk/film.js)。共用[根工作流](../../SKILL.md)，下列命令从仓库根目录运行。

## ① 采集能对照的素材

收齐输入 A01、结果 A02、原始指令和获准使用的品牌名，记录来源、权限与裁切焦点。对齐关键物件，检查横竖画幅里的脸、字和边缘。完整界面优先等比装进画框。只有两件独立作品时，像样片一样从首帧写明「概念演示」，分镜记录模拟环节。

```sh
node scripts/init.mjs /tmp/prism --style prism --accent '#6754ee'
```

空目录会得到可拖动的输入练习，可加 `--ratio 9:16` 和 `--srt /tmp/voice.srt`。将原图放入项目的 assets/，按实物重写分镜和动作。

## ② 写分镜，打开白蓝审阅页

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
- `studio(c, w, h)` 铺暖纸。用 `prompt(c, { x, y, w, h, label, count, press, accent })` 先量整行，再按已输入字数显示，按压量取 0–1。
- 初始化一次 `paint = spectral(a, b, { seed: 47, focus: [.9, .54] })`。每帧 `paint(c, rect, u, split)`，rect 给出 x、y、w、h。进度 0–1 对应原图到结果，1 时 split 控制左边露出的原图比例。focus 指定等比铺满时的横纵裁边分配，圆角由外层裁切。

```sh
export OIL_VIDEO_SFX_CACHE=/tmp/oil-video-sfx-cache
node scripts/render.mjs "$film" --beat 03 --handles .2 --slow 4 --export --out /tmp/prism-proof/slow/03.mp4
node scripts/render.mjs "$film" --sheet --out /tmp/prism-proof/wide/grid.jpg
node scripts/render.mjs "$film" --sheet --ratio 9:16 --out /tmp/prism-proof/tall/grid.jpg
node scripts/render.mjs "$film" --export --fps 60 --strict --out /tmp/prism-proof/master/dusk.mp4
```

样片用 essentials25 实录库，首次准备见 [README](../../README.md)。逐镜直看 0.25× 静音慢放，复查按键、前沿、拖柄和裁边。直看直听 1× 全片，核对每份 check.json 的错误、警告和声音同步。纯拟音看 linear-peak 约 −11 dBTP，配乐或旁白看回解 −16 ± 0.5 LUFS、真峰 ≤ −1.5 dBTP。
