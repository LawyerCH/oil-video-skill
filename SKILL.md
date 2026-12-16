---
name: oil-video
description: 用水湖蓝风格制作软件、AI 工具与知识内容的产品发布片、工作流演示与功能讲解。采集真实素材，审分镜，逐镜慢放验收，输出带声 60 fps 成片。
---

# Oil Video · 水湖蓝

默认采用 HUMAN3.0 水湖蓝。纯白展台上，墨黑字讲清动作，`#00C4FF` 标记焦点和反馈。
离轴针孔相机配合操作，细虚线定位，白窗与炭黑画布承接连续流程，用清脆操作音交代结果。
可参考 `examples/oil-ui-cyan/storyboard.md` 与 `film.js` 了解用法，再按实际内容安排结构。

风格子 Skill · [Aurora 深色极光](skills/oil-video-aurora/SKILL.md) 用 WebGL2 合成粒子与高光，共用分镜、审阅、慢放和音画导出。

[Three.js 3D 产品片](skills/oil-video-3d/SKILL.md) 支持离线建模、真实截图贴屏和绝对时间运镜。用 `node scripts/init.mjs /tmp/lens --style 3d` 起片，或查看 [IRIS 镜组拆解](skills/oil-video-3d/examples/iris/storyboard.md)。

[Prism 光谱显影](skills/oil-video-prism/SKILL.md) 用玻璃输入框、显影和同位对照展示一句指令带来的变化。用 `node scripts/init.mjs /tmp/prism --style prism` 起步，参考[水岸暮色](skills/oil-video-prism/examples/dusk/storyboard.md)。

需要 Node 22、Chrome、FFmpeg 和 ffprobe。以下命令从仓库根目录运行，输出放在仓库外。
引擎直接挂载 `OilVideo`，无需打包。新片可从空目录开始，也可先生成脚手架。

## ① 收集素材并编号

先确认要讲清的核心信息、目标观众、画幅和时长。
核对已有文件，优先使用真实 Logo、产品截图、网页画面、同位对照或操作录屏；给了网址时可先采真实内容与页面截图。
把获准使用的原件放进项目 `assets/`，用 A01、A02 编号，参考资料用 R01、R02，记录来源、用途与裁切范围。
缺少辅助画面时再用 AI 生图或生视频并标明来源；缺 Logo 就先用文字占位，不伪造商标。
区分真实界面与流程演绎。只有确有前后关系的图才标改造前后。
真实素材保留原有信息、字形和操作关系。容器、光影、色温和聚焦跟随当前场景。白场用细虚线和浅阴影定位，暗场用染色玻璃边和环境反光接住亮屏。优先调视窗曝光和周边压暗，保住界面里的高亮与小字。

```sh
node scripts/init.mjs /tmp/film --ratio 3:4 --accent '#00C4FF'
```

目标目录需为空。有字幕可加 `--srt /tmp/voice.srt`。脚手架会复制引擎，旧项目更新时核对本地版本。

### 全片品牌色

水湖蓝脚手架支持 `--accent '#5431BA' --background '#FFF6E9' --ink '#1B1430' --darkSurface '#27163A'`，需要固定反白色时加 `--onAccent '#FFFFFF'`。在已有项目中直接写进 `mount`，颜色用六位十六进制。

```js
OilVideo.mount({ tl, ratio, accent: "#5431BA", background: "#FFF6E9",
  ink: "#1B1430", darkSurface: "#27163A", bgm: "clean-pluck", draw });
```

`background` 同时控制相机底色和亮面板，省略时保留白色渐变。深面板用 `s.darkSurface`，主字用 `s.ink`。按钮、徽章和 `cyanTag` 选中段共用 `s.onAccent`，按相对亮度为深底挑白字、亮底挑深墨字。自绘高亮也用这组颜色。显式 `onAccent` 优先，换色后检查小字对比度至少 4.5∶1。

深窗上用 `s.accentOnDark` 画关键词、连线和进度。引擎会计入活跃行底光，按需提亮主色。亮面划选用 `s.selectedText(str, x, y, fills[i], maxWidth)` 画 42 px 正文，已选字随高亮边缘逐像素改为 `s.onAccent`，光标仍由 `selection.lock` 定位。
`render.mjs --theme oil-ui` 将主题名传给项目的 `?theme=oil-ui`。主题表由各片定义，例如 `examples/oil-ui-cyan` 省略参数用水湖蓝，选 `oil-ui` 用米白与苔藓绿。保留原始截图中的产品配色。

## ② 写 storyboard.md，打开白蓝审阅页

开头写片名、秒数、画幅和帧率。镜号按时间递增，相邻镜共用同一切点。
每镜写清素材编号、主视觉占比、构图、镜头运动（平正或侧倾时机）、交互触点、声音节点、过渡和落点。
让上一镜的结果自然引出下一镜。制作 180–300 秒长片时，分镜蓝图建议逐镜包含「镜头内容 / 新增信息 / 转场衔接」三列，确保每镜都推进新信息，避免模块循环凑时长。先审素材、文案和分镜，再写动作代码。

```md
# 产品名 · 选择方向
2.2s · 3:4 · 60fps

## 素材
A01 [真实三案](assets/A01.png) | 产品截图 | 比较首屏

## 分镜
### 01 | 0–2.2s | 选定方向
A01 占宽八成。平正进入后推向分隔线，0.45 秒按住拖开，1.36 秒松手收柄。1.82 秒轻侧倾推近点击确认，双响后回稳。
```

```sh
node scripts/review.mjs /tmp/film --out /tmp/proof/review.html
node scripts/serve.mjs /tmp/film --watch
```

打开离线 HTML 核对缩略图和时间段。视频素材与热更新用服务打印的本地地址，结束时关闭自己启动的服务。

## ③ 逐镜编码、慢放直看、带声导出

动作时间和声音事件只在 `film.js` 定义。创建时间轴时登记事件，`draw(t)` 按绝对秒采样。
等待 `assetsReady`，不要依赖上次绘制、墙钟或随机数。快门会在一帧内多次请求不同时间。
以 60 fps 为主时钟。3:4 用 1152×1536，9:16 用 1080×1920，16:9 用 1920×1080。
按目标宽高布局。相机焦点、光标热点和按钮共用同一坐标变换，检查倾斜后的四角与文字安全区。

```js
const tl = OilVideo.timeline(2.2, 1152, 1536).springCamera({
  freq: 3.85, damping: .84, zetaBack: .76, lookahead: .069, recoil: .028, depthBlur: 1.6
});
tl.focus(0, { x: 576, y: 768, zoom: 1, yaw: 0, pitch: 0, roll: 0 });
tl.focus(.92, { x: 650, y: 780, zoom: 1.48, yaw: -11, pitch: 8, roll: -4 });
tl.cursor([{ t: .3, x: 420, y: 650 }]).click(1.1, 705, 810);
tl.focus(1.86, { x: 576, y: 768, zoom: 1, yaw: 0, pitch: 0, roll: 0 });
```

### 镜头、节奏与画面下限

- **平正与侧倾交替**：平正（`0°` 或 `2–3°` 轻偏）适合信息阅读、代码输入与精细操作；3D 侧倾（`yaw ±8°–14°`、`pitch ±5°–10°`、`roll ±3°–6°`）留给有明确动机的时刻——如关键转场切入、空间纵深展示或 2–3 处 `1.45–1.85×` 高潮特写（全片 `zoom ≥ 1.35` 可参考 20%–35%）。有动机的侧倾与平正稳读交替出现，避免整片同幅左右来回晃动。
- **连续呼吸与特写铺垫**：`springCamera` 在相邻关键帧间连续插值、点击自带微震；大段阅读可放 1–2 个柔和微推或轻移保持呼吸，推近微距前先交代整体位置，局部强调时别让光标或标签挡住目标文字。
- **一拍一变化、快慢错开**：短促操作拍（0.7–1.5 秒）与展示阅读拍（2.2–3.4 秒）交错；结果落地后留 0.35–0.5 秒稳态让观众读完。
- **视觉克制与缩图可读**：纯白展台配墨黑主字，`#00C4FF` 只留给当前焦点、高亮块与点击反馈；优先靠留白、明度面块和 `draft` 细虚线参考线分层。主画面大胆占屏（竖版 ≥ 80% 宽、横版 60–75% 高），横版按宽屏延展双栏或横向排版；16:9 横屏（1920 宽）正文建议 `≥ 20px`、核心结论数字 `≥ 32px`，主要文字缩到 320 px 宽仍清晰。
- **收尾落版多样性**：片尾静止停留控制在 `≤ 1.2s`；同风格多支作品应交替采用不同落版形态（如主物定格 + 铭牌、大字结论、界面状态回扣、品牌落版），避免清一色纯字落版或相同骨架。

### 通用工艺与水湖蓝招式库

**通用工艺底线**：
- 字体优先 `Geist / Helvetica Neue / HarmonyOS Sans SC / PingFang SC`，字重克制在 `480–620`（少用 `900` 粗黑）；白窗、黑窗都可用 `draft` 细虚线参考线与实心水湖蓝角点定位。
- 点击前略停顿，点击后同时翻转按钮文案与底色，随后让光标平滑滑离淡出；勾选、徽章弹入，拖拽手柄松手后淡出。
- 多行划选按累计字宽用 `selection.rows(widths)` 逐行推进，I 形光标紧贴高亮末端；同位换景用裁切滚字或让旧标题先移开，避免交叉淡化透字。

**水湖蓝可选招式（按内容剧情挑 2–4 个组合，不必每片全套照搬）**：
- **开场抓角点定位**：抓手光标拖住右下水湖蓝角点收拢，锁定品牌或主题标题。
- **白窗清单与卡片揭晓**：用分区底板、状态图标、弹性勾选和等待占位框承接步骤触发。
- **炭黑画布参考连线**：给来源命名并在预览外留接口，`s.link(..., {pulse})` 让白光脉冲沿曲线汇入。
- **同位拉帘对比**：`s.reveal` 配拖拽抓手，在同一位置左右拉开两种状态或方案。
- **代码/规范窗与进度**：`codeCard` 带 Tab 栏、活跃行底光、词法高亮与底部状态栏。
- **1-bit 硬边像素洗**：`washGrid` 默认锐利二值散点（柔边传 `{alpha:true}`），满屏纯蓝时可亮出品牌符号无缝落版。

### 自绘卡片与邻窗坐标

自定义图表、控件或素材时，用 `s.cardSlot` 复用窗体。回调拿到当前主题的 `ui` 和安全区 `rect`，函数也返回 `{ui, rect}`。安全区沿用所在画布的坐标，默认内缩 32，填标题时再让出 86。回调绘制会裁切到安全区，辅助线在内容完成后绘制。

```js
// 建时间轴时登记邻窗原点和动作
const next = OilVideo.worldSpace({ x: 1200, y: 160 }, tl)
next.focus(.8, { x: 480, y: 360, zoom: 1.2 })
  .cursor([{ t: .9, x: 350, y: 390 }]).click(1.2, 480, 403)

// 在 draw(s, t, state, c) 中调用
next.draw(c, () => {
  s.cardSlot(120, 180, 720, 360, {
    key: "result", dark: true, title: "导出", dots: true, guide: true
  }, (ui, r) => {
    ui.text("预览已就绪", r.x, r.y + 36)
    ui.button(r.x + r.w / 2 - 120, r.y + 64, 240, 82, "确认")
  })
})
```

白窗可省略 `dark`。用 `ui.surface / foreground / accent` 取面色、字色和强调色，配合 `ui.box / line / text / image / button / check`。暗窗下 `ui.button` 默认使用 `accentOnDark` 与高对比文字色。拖拽用 `next.drag(id, opts)`，起终点和控制点随窗口平移，抓手 `anchor` 保持物件局部坐标。在 `next.draw` 内绘制拖拽物件时传 `s.draggable(next.localDrag(state.drag(id)), paint)`。自绘选区用 `next.lock(state.selection(id), x, y)`，内置 `s.promptCard` 直接传原始 selection，它会自行读取画布变换。

#### 四套 Slot 文字与基线速查表

跨风格写片时务必按目标 Skill 传参，注意 `y` 基线差异（中线 vs 字母基线差约 0.35 em）：

| Skill / Slot | 文字调用签名 | `y` 基线 |
| --- | --- | --- |
| 水湖蓝 `s.cardSlot` | `ui.text(str, x, y, size=36, color, align, maxWidth, weight, font)`（位置参数） | `middle`（字行中线） |
| Aurora `s.glassSlot` | `ui.text(value, { x, y, size, color, weight, width, align })`（对象参数） | `middle`（字行中线） |
| Prism `prism.cardSlot` | `ui.title(label, x, y, size, color, { weight, align, maxWidth })` / `ui.body(...)` | `alphabetic`（字母基线） |
| 3D `canvasScreen` / `hud` | `text(value, x, y, size, { color, weight, align, family, maxWidth })` | `middle`（字行中线） |

### 按内容编排相邻转场

先连看三个镜头，写下每个切点「什么留下、什么移动、落在哪里」。如果连续两次都是整窗滑出、下一窗滑入，试着保留一个内容锚点。一个切点让缩略图脱离原窗飞到下一窗，另一个切点拉远相机展示两个工作区的位置关系。再把交互动作与停顿穿插进去。粗剪时静音连看，检查方向、速度、画面占比和相机推拉有没有连续重复。换画幅后复看中间帧，特别留意两窗之间的空隙。

水湖蓝示例依次使用标题折线展开、第三案移交、双窗移镜、选框收成数字、斜线检查和片尾像素洗。自绘过渡用 `tl.scene(t, name, {cut:true})` 标记场次，在 `draw` 的过渡区间按绝对时间绘制两侧，另配触点音与快门区间。共享物件在两侧暂时让出，由独立图层只画一次。使用 `s.scenes(state, views)` 分发场景时，每个视图回调都会收到完整 6 个参数 `(s, t, state, c, W, H)`；如需传递额外业务参数，请通过闭包或独立 options 对象传入，不要直接给视图函数追加第 5/6 个位置参数以免误接画布宽高。

- 需要交代空间关系时，给 `mount` 传 `world: {x:-200, y:-200, w:3*W, h:2*H}`。排版检查和滑屏裁切沿世界边界执行，相机只拍当前视口。用 `tl.focus` 先拉远到两窗同屏，再沿对角线推近邻窗。每窗用一个 `OilVideo.worldSpace(origin, tl)` 统一平移。水湖蓝示例 7.55–8.56 秒在同一层画两窗。
- 用 `OilVideo.moveContainer(c, from, to, u, paint, arc)` 运送整窗，起止点为 `{x,y}`，正弧高使路径中段上抬。传 `u = OilVideo.ease.whip((t-start)/span)` 蓄力爆发，短促揭晓用 `ease.crisp`。两条曲线分别为 `bezier(.67,0,.18,1)` 和 `bezier(.17,.86,.16,1)`。
- 同屏让位撑框时，`morphRect(a,b,u)` 同步插值位置、宽高、圆角和旋转，保持容器 key。多卡用 `unpack(fromSlots,toSlots,u,{spread:.18})` 错峰展开。穿窗用 `expandToBleed(box,frontView(pose,W,H),u).apply(c)` 等比放大整个图层。上下接力用 `handoff(u,H,"y")` 的 `out.y` 和 `in.y`。标题接代码窗时，在原位裁切滚字，再把标题缩成左上眉标，给编辑器留出空间。
- 场景跨度大时可用像素洗，示例把它留给片尾 `tl.scene(17.12,"finish",{wash:true,duration:.96,sound:false})`。通常留 0.75–1.1 秒给涌出、满蓝、剥落。时间轴自动为两半分配独立种子，24 列方格经屏幕空间 maskGrid 合成。单独编排可用 `tl.wash(a,m).wash(m,b,{reverse:true})`，传相同 `seed` 可精确反向。满蓝时 `mount({overlay(c,t,W,H){…}})` 可按输出坐标画品牌符号，参考示例 17.6 秒。局部装饰可用 `s.pixelWash`。

`tl.focus(tl.duration, pose)` 可作为终点。声音触发点放在片尾之前。导出把小数秒向上补到完整帧，音轨同步补齐，最后一帧采样在终点之前。

### 音效心法

分镜表每镜写三项。先选一个主声（讲解句、按键或确认音），再标出谁退让（旁白期间压低配乐，确认点让气流提前淡出），最后把尾音结束时间写到下一句或切点之前。用实录按键替换默认点击时写 `tl.click(t, x, y, {sound:false, bump:false})`，再在同一触点登记一次 `tl.tap("press", key, t)`，保留视觉反馈。

- **两套声源按需选**：轻交互、UI 与知识拆解默认用程序化 `tl.sound(...)`（`key / click / bump / tone / glide / sheet / sheen / slide`，零外部文件依赖）；需要真实纸张摩擦、物理开关或环境声时，再用 Wyzowl CC0 采样库 `tl.tap(role, key, at)` / `tl.cue(id, key, at)`（配 `OIL_VIDEO_SFX_CACHE` 与 `scripts/sfx-prepare.mjs --pack essentials25`）。
- **高频保脆与音阶悦耳**：程序化按放双敲保留 6–8 kHz 脆瞬态、乐音纯正弦无粉噪（实录样本低通留 6.5–8 kHz 避开 1.6 kHz 木质嗡鸣）。勾选、连线与扫屏用大调或五声音阶（`scale: "major" | "pentatonic"` 或显式 `freqs: [440, 554, 659]`），不用等步长半音或减和弦。
- **物理对齐与防撞车**：确认点配 `click + bump`（`tl.click` / `tl.drag` 已自带触点声，避免重复叠音）；大幅 `focus` 与滑屏 `scene` 自动带 0.25 秒去重气流声，第三参数传 `{sound:false}` 可关闭；气流峰值压在点击下 ≥ 15 dB；拖动与划选配 `pan / endPan`（如 `-0.3 → +0.2`）跟画面走；打字按词留句读停顿，像素扫屏可用约 19 颗轻键点叠五声音阶，结果落地后留 0.3–0.4 秒安静空气。
- **响度分流与三轨优先级**：无旁白且无 BGM 的纯操作音片，线性峰值归一化到约 `−11 dBTP`（核对 `normalization.mode` 不能是 `dynamic`）；带旁白（`--audio voice.wav --duck`）或配乐（如 `--bgm clean-pluck --bgm-gain=-8`）时，按「旁白 > 交互声 > 配乐」避让，两遍 `loudnorm` 内部预留 `TP=-2.0`，编码回解达 `−16 ± 0.5 LUFS`、真峰 `≤ −1.5 dBTP`。

### 节拍配乐

| 预设 | 默认 BPM | 适合的段落 |
| --- | --- | --- |
| `clean-pluck` | 114 | 轻拨弦配清单、勾选 |
| `editorial-groove` | 116 | 图文编排和案例巡览 |
| `kinetic-beat` | 120 | 快速交互、连续切换 |
| `aurora-pulse` | 96 | 暗场空间与低频推进 |

`mount({bgm:{preset:"editorial-groove", bpm:116, energy:.55, gain:-6, duck:true}})` 读取 beatPlan。用 `tl.beat(t,"burst",accentTime)` 标重拍，breath 留呼吸，hold 留尾音。命令行 `--bgm kinetic-beat --bgm-bpm 120 --bgm-gain=-6` 覆盖片内设置，`--bgm none` 关配乐。使用获授权本地音轨时传 `--bgm /tmp/music.wav` 或 `bgm:{file:"/tmp/music.wav", gain:-8}`，外部音轨保持原速。

程序化拟音干轨默认 `masterGain=.30`。有旁白或配乐时默认提高到 `.85`，给 `--audio voice.wav --duck` 的最多 6 dB 语音避让留余量。显式设置 `tl.masterGain` 可固定两种模式的增益。用 check.json 的 foleyGain 和 audio.encoded 核对实际结果。

### 工具速查

| 调用 | 用法 |
| --- | --- |
| `tl.springCamera()`、`tl.focus(t, pose, {sound})` | 开启跟随，登记六轴位姿（角度用度数），`sound:false` 关自动气流 |
| `s.panel(x,y,w,h,dark,{dots,key})`、`s.chrome(...)` | 白/炭黑点阵窗，三圆点、居中标题与右侧菜单 |
| `s.guide("app",{style:"draft"})`、`s.cyanTag("[AI] 写代码",x,y,64,{u})` | 细虚线工程参考线、方括号内水湖蓝裁切高亮块 |
| `s.link(x,y,X,Y,u,color,{pulse})`、`s.reveal(x,y,w,h,u,paint)` | 脉动贝塞尔连线、同位拉帘并返回分隔边 |
| `s.codeCard(...)`、`s.progressGrid(...)` | 带 Tab/活跃行/词法高亮/状态栏代码窗、网格进度条 |
| `tl.selectText(id,{start,end})`、`selection.rows(widths)` | 逐行累加字宽划选并锁定 I 形光标末端 |
| `s.scenes(state, views)` | 按当前场次分发视图，回调完整签名为 `(s, t, state, c, W, H)`（额外参数用闭包或对象传） |
| `s.pixelWash(u,w,h)`、`tl.scene(t,name,{wash,sound})` | 1-bit 硬边像素洗或整屏滑切转场 |
| `tl.sound(type,t,{freqs,scale,pan,endPan})` / `tl.tap` / `tl.cue` | 程序化拟音或 CC0 真实物理采样（`tl.click/drag` 自带触点声） |
| `fit / device / deck / orbit / stepped / ornaments` | 通用可选工具：安全区排版、设备框、卡组、轨道、硬阶梯、微符号 |

### 视频验收

```sh
node scripts/render.mjs /tmp/film --sheet --fast-sheet --out /tmp/proof/fast.jpg --report /tmp/proof/fast.json
node scripts/render.mjs /tmp/film --sheet --range 0..60 --out /tmp/proof/seg-01.jpg --report /tmp/proof/seg-01.json
node scripts/render.mjs /tmp/film --beat 01 --slow 4 --export --out /tmp/proof/slow/01.mp4 --report /tmp/proof/slow/01.json
node scripts/render.mjs /tmp/film --range 0.3..1.8 --sample-fps 30 --strip --out /tmp/proof/strip.jpg
node scripts/render.mjs /tmp/film --sheet --ratio 3:4 --out /tmp/proof/sheet/grid.jpg
node scripts/render.mjs /tmp/film --export --ratio 3:4 --fps 60 --out /tmp/proof/tall/final.mp4
node scripts/render.mjs /tmp/film --export --ratio 16:9 --fps 60 --out /tmp/proof/wide/final.mp4
```

自定接触表时，`window.sheetTimes` 恰好填 16 个有限秒数，含 0、早于片尾。省略时自动等分取样。`--fast-sheet` 只画 16 格，跳过全片统计与音频计划，适合改布局。长片（如 180–300 秒）按每 60 秒分段执行 `--sheet --range 0..60`、`--sheet --range 60..120` 依次出 16 格分段接触表，避免全片 16 格漏镜；关键动作再配合 `--range a..b --sample-fps 15 --strip` 或 `--slow 4` 细看。验收用普通 `--sheet`，严格或循环检查也走完整模式。同目录反复慢放或分段出表时用 `--report 路径.json` 分开保存（`--report` 路径必须以 `.json` 结尾），默认仍用 `check.json` 和原有前缀规则。长片或 4K 单帧耗时较长时，可用环境变量 `OIL_VIDEO_CDP_TIMEOUT_MS` 调高 CDP 超时（默认 30000 ms）。

带声导出后看 `audio.sync` 的声道、采样率、时长、母带和回解折单声道能量、延迟与填充。短静音没有相关峰，延迟标空。配乐或旁白片达到 3 秒后，查看 `audio.encoded.normalization_type` 与 `deviationLU`，超出 −16 ± 0.5 LUFS 会有试听提示。纯拟音按峰值复核。

逐镜用 `--slow 4` 编码 30 fps 静音慢放（2 秒变 8 秒，可加 `--handles 0.2` 看衔接）。
优先直接用视频读取工具（Antigravity `read_file`、Codex `video_understanding` / `video_view`）直看 0.25× 慢放并直看直听 1× 带声成片；视觉侧内部仍为采样帧，快动效与惯性配合 `--slow 4` 或高密 `--strip` 复核。无视频工具时退回 `--strip` 并交由支持视频的工具或人工核验。
- **看片核对**：倾斜是否有动机且克制、有无单帧跳变/叠影/手柄闪失/跨行跳选、点击前后状态是否翻转且光标离场、读 `framing` 复看特写占比。
- **听片核对**：点击与打字是否清脆不发闷、密集音有无嗡鸣、动作触点与声音是否严丝合缝、纯拟音 `normalization.mode` 是否非 `dynamic`（有配乐时是否不盖操作声）。
- 核对各目录 `check.json`、`probe.json` 与接触表；修改仓库代码后运行 `npm test`。
