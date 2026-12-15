---
name: oil-video
description: 用 JS 时间轴、Canvas 和 WebGL 制作产品演示或 MG 动效，检查分镜并导出带程序化拟音的 MP4。适用于脚本、SRT 或产品需求。
---

# Oil Video v4

在技能根目录运行。需要 Node 22.19+、Chrome（可设 CHROME_PATH）、ffmpeg 和 ffprobe。用新空目录，可追加 `--srt file.srt`。

```sh
node scripts/init.mjs /tmp/shot --ratio 3:4 --accent '#00C4FF'
# 编辑 /tmp/shot/film.js
node scripts/render.mjs /tmp/shot --sheet --out /tmp/shot/grid.jpg
node scripts/render.mjs /tmp/shot --export --fps 60 --out /tmp/shot/final.mp4
```

先定最后一帧。每拍约 2–4 秒，先写清「动作前看到什么、什么改变、结果在哪」，结果停留至少半秒。只改 film.js。字幕工程保留 cues（start、end、label），把占位绘制和 tone 换成实际场景。无字幕可直接用下面整段。

## 一条时间轴，一组场景

```js
const ratio = new URLSearchParams(location.search).get("ratio") || "3:4"
const [w, h] = OilVideo.ratios[ratio]
const tl = OilVideo.timeline(9, w, h)
const card = { x: w * .1, y: h * .26, w: w * .8 }
const copy = OilVideo.buttonPoint(card.x + card.w - 220, card.y + 26, 184, 78)
const start = 0.7, end = 1.9, hit = 2.45
tl.scene(0, "read")
  .scene(3.5, "save")
  .scene(6.8, "done", { wash: true, duration: 1.1 })
  .focus(0, { x: w / 2, y: h / 2, zoom: 1.02, roll: 2, pitch: 4, yaw: 6 })
  .focus(hit - 0.1, { x: copy.x - 120, y: copy.y + 50, zoom: 1.48, roll: -4, pitch: 8, yaw: -11 })
  .focus(3.65, { x: w / 2, y: h / 2, zoom: 1, roll: -2, pitch: 4, yaw: -6 })
  .focus(5.3, { x: w * .62, y: h * .7, zoom: 1.2, roll: 3, pitch: -6, yaw: 9 })
  .focus(7.35, { x: w / 2, y: h / 2, zoom: 1, roll: 0, pitch: 0, yaw: 0 })
  .focus(8.1, { roll: -3, pitch: 2, yaw: -4 })
  .cursor([{ t: .2, x: w * .72, y: h * .58 }, { t: 2.1, x: copy.x - 140, y: copy.y + 180 }])
  .selectText("quote", { start, end })
  .click(hit, copy.x, copy.y)
  .sound("slide", start, { duration: end - start })
  .drag("card", {
    start: 4.3, end: 5.5,
    from: { x: w * .12, y: h * .24 }, to: { x: w * .44, y: h * .64 },
    anchor: { x: 180, y: 70 }
  })

const views = {
  read(s, t, state) {
    s.promptCard(card.x, card.y, card.w, ["听一场雨，", "留一段声音。"], {
      title: "摘录", selection: state.selection("quote"), copied: t >= hit
    })
  },
  save(s, t, state) {
    const d = state.drag("card")
    const settled = OilVideo.ease.settle((t - 5.5) / 0.4)
    s.panel(w * .38, h * .57, w * .52, h * .31)
    s.text(d.landed ? "已收录 1 条" : "拖入灵感库", w * .64, h * .61, 34, d.landed ? s.accent : "#66707a", "center")
    s.reveal(w * .42, h * .63, 420, 6, settled, () => {
      s.box(w * .42, h * .63, 420, 6, s.accent, 3)
    })
    s.draggable(d, () => {
      s.box(0, 0, 360, 140, s.accent, 22)
      s.text("雨声", 180, 70, 48, s.ink, "center")
    })
  },
  done(s, t) {
    ["已收藏", "雨声 · 01"].forEach((label, i) => {
      s.enter(t, 7.45, () => s.text(label, w / 2, h * .45 + i * 96, 64, s.ink, "center"), { layer: i })
    })
  }
}
OilVideo.mount({ tl, ratio, accent: "#00C4FF", draw(s, t, state, ctx, w, h) {
  s.scenes(state, views)
}})
```

## 编排规则

先画关键姿势，再逐帧检查弧线与节奏。构图突出一个主动作，用透视交代体积。预备轻、起落缓，挤压时横向略展，附属元素晚半拍跟随。只夸张关键反馈，让次要动作衬托主体，停帧时轮廓仍清晰有吸引力。

- 时间用秒，在 mount 前登记。draw 和场景函数均接收 `(s, t, state, ctx, w, h)`，t 为全片时间，可乱序采样。ctx 是 Canvas 2D，变换配对 save/restore。禁止墙钟、随机数和累加状态。
- **景别反差与景深**：阅读全景保留四周 8% 留白；在关键点击、拖拽落位或结果确认前，主动用 `tl.focus` 偏轴推近（`zoom 1.25–1.6`、配 `pitch/yaw` 约 `5°–16°`），允许已读背景大胆出框，确认后再拉回全景。**只有 `pitch` 或 `yaw` 非零才会激活 WebGL2 景深**；`tl.click` 默认仅微推 2.5%，不能替代关键特写。
- **同一对象的因果反馈**：点击或拖拽要直接改变原对象状态（按钮切换文案与颜色、目标面板随 `drag.landed` 或 `OilVideo.smoothstep((t - t0) / 0.3)` 变形更新），不要在点击瞬间另弹多块新信息抢走视线。多条能力展示避免纯文字列表长时间静置，可用同一预览区轮换演示状态变化；纯阅读段允许适度静止。
- 同主题用 `s.enter` 和状态变化原地演进，跨主题再用 `scene()`，相邻转场交替使用滑动、纵深或冲刷。两镜底色相近且用 `direction: "in"` 时，先让旧前景退场再进新景，避免前 40% 叠化期文字重叠。
- `tl.scene(start, name, {duration: .65, direction: "left"})` 首镜从 0 开始，后续 start 为转场起点。方向 left/right/up/down 会先蓄力再加速滑动，自动按速度开快门。`direction: "in"` 让旧层放大淡出、新层从 90% 回弹淡入。换场自动隐藏光标并配 sheet，像素冲刷自带 sheen。留够过渡时间，避免手写 if/else 硬切。
- `{wash:true, duration:1}` 自动在品牌色全盖时换镜并揭开。自定义时用 `tl.wash(a,b,{color}).wash(b,c,{color,reverse:true})`，同色同一交界秒 b 换底图，镜头回正居中。
- `s.enter(t,start,draw,{x,y,rise:54})` 默认绕画布中心微缩放、上滑回弹和淡入。包住 badge 时色块先擦入、文字随后显现。同一 start 下传 `{layer: i}`，容器、标题、正文依次取 0、1、2，每层晚 65ms。禁止用 `if (t < appear) return` 让元素硬闪现。
- `tl.drag(id,{start,end,from,to,anchor,rotation})` 用不同 id，end 早于片尾。from/to 是物体左上角的绝对设计坐标，anchor 是物体内部的局部抓点，rotation 单位为弧度（如 -0.06 ≈ -3.4°）。用 `s.draggable(state.drag(id),draw)` 从局部 (0,0) 开画。拾起前 50ms 绕抓点轻压，再放大、旋转并给首个 box 或 panel 加深投影、配抓取滑动释放声、松手留在 to。状态含 x/y、dx/dy、rotation（弧度）、lift（抬升进度）、active、landed。操作期间不插入光标路径点。
- `tl.selectText(id,{start,end,fromLine:0,toLine:2})` 行号从 0 起，含末行，省略范围选全部。交给 promptCard，I-beam 从首行左端斜向右下连续拖选至末行右端，跨行时上方整行自动选中、活动行高亮边缘与光标横坐标同步。前后各放路径点。title 可省，选区保留至停止传 selection。

## 速查

左上角 (0,0)，右下角 (w,h)，白底，全景四周留 8%（特写允许已读背景出框）。3:4 为 1152×1536，16:9 为 1920×1080，9:16 为 1080×1920，1:1 为 1200×1200。用 --ratio 重排，固定尺寸的 timeline 等比居中。

- `OilVideo.ease` 各曲线传入归一化时间，超界停在端点。smooth 均匀缓入缓出，settle 快进柔停，whip 蓄力甩镜。anticipate 先退约 1.6%，pop 微过冲约 1.6%，后两者适合位置和缩放，透明度用 smooth。
- 同位对照先画底图，再用 `s.reveal(x,y,w,h,u,draw)` 从左向右裁出新版，draw 沿用原坐标，返回分界线 x。框选用 `s.region(x,y,w,h,u)` 从左上展开。逐项配对用 `s.link(x,y,X,Y,u,color)`，如 `s.link(180,320,720,420,OilVideo.ease.smooth((t-1)/.5))`。三者 u 取 0–1，传 1-u 可反向。
- `tl.focus(t,{x,y,zoom,roll,pitch,yaw})` 按时间顺序登记，省略字段继承。焦点映至中心，zoom > 0，角度用度（pitch/yaw 非零触发 WebGL2 景深）。0 秒立即到位，其余提前 tl.lookahead（默认 0.27 秒）启动，大动作自动配 glide。到位后沿运动方向继续慢推，tl.drift=0 关闭慢推。单独快速运动用 `tl.blur(start,end)`。
- `tl.cursor([{t,x,y,cx,cy}])` 的 cx、cy 是可选曲线控制点。长停自动淡出。用 `tl.hideCursor(start,end)` 隐藏。取 `const p=OilVideo.buttonPoint(x,y,w,h)` 后 `tl.click(t,p.x,p.y)` 自动微推 2.5%、落点、按压命中的 button、显示圆环并配音。
- `tl.sound(type,t,{pan,endPan,duration,freq,gain})` 选项可省，声像 -1 到 1。支持 key、click、bump、tone、grab、release、glide、sheet、sheen、slide。未指定 freq 的 key 自动微调音高和增益。用 `tl.sound("tone", 1, {count:4, interval:0.12, rise:2})` 连发四次，间隔 0.12 秒，每次升两个半音。tl.masterGain 默认 0.3，给旁白留余量。
- `s.box(x,y,w,h,color,r=0)`、`s.line(x,y,X,Y,color,width=2)`、`s.text(str,x,y,size=36,color=s.ink,align="left",maxWidth=Infinity,weight=750,font)`。文本 y 为垂直中心，支持 center/right，长句手动拆行。
- `s.panel(x,y,w,h,dark=false)`、`s.chrome(x,y,w,title,dark=false)`、`s.button(x,y,w,h,label,color=s.accent,size=42)`、`s.badge(str,x,y,size=52)`、`s.guide(x,y,w,h)`、`s.arrow(x,y,w,color)`（w 为箭头长度，非终点横坐标）、`s.check(x,y,color)`。
- 进度与交互组件：`s.progressGrid(x,y,w,u,cols=20,rows=4)`（u 为已亮比例）、`s.flowNodes(x,y,w,labels,u,targetY)`（u 为 0–labels.length 连续进度驱动连线生长与勾选弹出）、`s.codeCard(x,y,w,lines,count)`（高 210+72×行数，count 可带小数）、`s.promptCard(x,y,w,lines,{title,selection,copied})`（高 250+86×行数，复制按钮 (x+w-220,y+26,184,78)）。任意自定义图形可用 `OilVideo.smoothstep` / `OilVideo.springStep` 由事件时刻驱动连续变化。更多示例见 examples/demo-cyan。

## 验收

打开 index.html，空格播放，拖进度条审帧。检查 grid.jpg 和 check.json，处理 errors 至退出 0，核对 warnings。默认抽 16 个区间中点，建议设 `window.sheetTimes` 把关键动作的「前 0.3s / 触发 / 确认后 0.2s / 停稳」都抽进网格，重点核对三件事：遮住光标是否仍能一眼看出对象变化、特写中的目标控件是否完整、确认反馈是否集中在同一视觉重心。体检提示抓点贴边、过短转场、常规图文越界和压缩，放行像素洗顶点附近的同色纯帧。人工连看划选、松手、切镜与入场，抽帧无法证明流畅或发现全部遮挡。导出后核对 probe.json、播放 MP4 检查声画。init 复制引擎，旧工程不会自动升级。
