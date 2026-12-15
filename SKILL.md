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

先定最后一帧。每拍约 2–4 秒，写下焦点、操作和结果，结果停留至少半秒。只改 film.js。字幕工程保留 cues（start、end、label），把占位绘制和 tone 换成实际场景。无字幕可直接用下面整段。

## 一条时间轴，一组场景

```js
const ratio = new URLSearchParams(location.search).get("ratio") || "3:4"
const [w, h] = OilVideo.ratios[ratio]
const tl = OilVideo.timeline(8, w, h)
const start = 0.8, end = 2.3
tl.scene(0, "read")
  .scene(3, "save")
  .scene(6, "done", { wash: true, duration: 1 })
  .cursor([{ t: .2, x: w * .7, y: h * .6 }, { t: 2.8, x: w * .6, y: h * .5 }])
  .selectText("quote", { start, end })
  .sound("slide", start, { duration: end - start })
  .drag("card", {
    start: 4, end: 5.3,
    from: { x: w * .1, y: h * .25 }, to: { x: w * .45, y: h * .65 },
    anchor: { x: 180, y: 70 }
  })

const views = {
  read(s, t, state) {
    s.promptCard(w * .1, h * .26, w * .8, ["听一场雨，", "留一段声音。"], {
      title: "摘录", selection: state.selection("quote"), copied: t >= end
    })
  },
  save(s, t, state) {
    s.panel(w * .4, h * .6, w * .5, h * .3)
    s.draggable(state.drag("card"), () => {
      s.box(0, 0, 360, 140, s.accent, 22)
      s.text("雨声", 180, 70, 48, s.ink, "center")
    })
  },
  done(s, t) {
    ["已收藏", "雨声 · 01"].forEach((label, i) => {
      s.enter(t, 6.6 + i * .16, () => s.text(label, w / 2, h * .45 + i * 96, 64, s.ink, "center"))
    })
  }
}
OilVideo.mount({ tl, ratio, accent: "#00C4FF", draw(s, t, state, ctx, w, h) {
  s.scenes(state, views)
}})
```

## 编排规则

- 时间用秒，在 mount 前登记。draw 和场景函数均接收 `(s, t, state, ctx, w, h)`，t 为全片时间，可乱序采样。ctx 是 Canvas 2D，变换配对 save/restore。禁止墙钟、随机数和累加状态。
- 同主题用 `s.enter` 和状态变化原地演进，跨主题再用 `scene()`，相邻转场交替使用滑动、纵深或冲刷。
- `tl.scene(start, name, {duration: .65, direction: "left"})` 首镜从 0 开始，后续 start 为转场起点。方向 left/right/up/down 会先蓄力再加速滑动，自动按速度开快门。`direction: "in"` 让旧层放大淡出、新层从 90% 回弹淡入。换场自动隐藏光标并配 sheet，像素冲刷自带 sheen。留够过渡时间，避免手写 if/else 硬切。
- `{wash:true, duration:1}` 自动在品牌色全盖时换镜并揭开。自定义时用 `tl.wash(a,b,{color}).wash(b,c,{color,reverse:true})`，同色同一交界秒 b 换底图，镜头回正居中。
- `s.enter(t,start,draw,{x,y,rise:54})` 默认绕画布中心微缩放、上滑回弹和淡入。包住 badge 时色块先擦入、文字随后显现。列表用 start + i × 间隔。禁止用 `if (t < appear) return` 让元素硬闪现。
- `tl.drag(id,{start,end,from,to,anchor,rotation})` 用不同 id，end 早于片尾。from/to 是物体左上角的绝对设计坐标，anchor 是物体内部的局部抓点，rotation 单位为弧度（如 -0.06 ≈ -3.4°）。用 `s.draggable(state.drag(id),draw)` 从局部 (0,0) 开画。自动绕抓点放大、旋转并给首个 box 或 panel 加深投影、配抓取滑动释放声、松手留在 to。状态含 x/y、dx/dy、rotation（弧度）、lift（抬升进度）、active、landed。操作期间不插入光标路径点。
- `tl.selectText(id,{start,end,fromLine:0,toLine:2})` 行号从 0 起，含末行，省略范围选全部。交给 promptCard，I-beam 从首行左端斜向右下连续拖选至末行右端，跨行时上方整行自动选中、活动行高亮边缘与光标横坐标同步。前后各放路径点。title 可省，选区保留至停止传 selection。

## 速查

左上角 (0,0)，右下角 (w,h)，白底，四周留 8%。3:4 为 1152×1536，16:9 为 1920×1080，9:16 为 1080×1920，1:1 为 1200×1200。用 --ratio 重排，固定尺寸的 timeline 等比居中。

- `tl.focus(t,{x,y,zoom,roll,pitch,yaw})` 按时间顺序登记，省略字段继承。焦点映至中心，zoom > 0，角度用度。0 秒立即到位，其余提前 tl.lookahead（默认 0.27 秒）启动，大动作自动配 glide。到位后沿运动方向继续慢推，tl.drift=0 关闭慢推。单独快速运动用 `tl.blur(start,end)`。
- `tl.cursor([{t,x,y,cx,cy}])` 的 cx、cy 是可选曲线控制点。长停自动淡出。用 `tl.hideCursor(start,end)` 隐藏。取 `const p=OilVideo.buttonPoint(x,y,w,h)` 后 `tl.click(t,p.x,p.y)` 自动推近、落点、按压命中的 button、显示圆环并配音。
- `tl.sound(type,t,{pan,endPan,duration,freq,gain})` 选项可省，声像 -1 到 1。支持 key、click、bump、tone、grab、release、glide、sheet、sheen、slide。未指定 freq 的 key 自动微调音高和增益。用 `tl.sound("tone", 1, {count:4, interval:0.12, rise:2})` 连发四次，间隔 0.12 秒，每次升两个半音。tl.masterGain 默认 0.3，给旁白留余量。
- `s.box(x,y,w,h,color,r=0)`、`s.line(x,y,X,Y,color,width=2)`、`s.text(str,x,y,size=36,color=s.ink,align="left",maxWidth=Infinity,weight=750,font)`。文本 y 为垂直中心，支持 center/right，长句手动拆行。
- `s.panel(x,y,w,h,dark=false)`、`s.chrome(x,y,w,title,dark=false)`、`s.button(x,y,w,h,label,color=s.accent,size=42)`、`s.badge(str,x,y,size=52)`、`s.guide(x,y,w,h)`、`s.arrow(x,y,w,color)`（w 为箭头长度，非终点横坐标）、`s.check(x,y,color)`。
- `s.promptCard(x,y,w,lines,{title,selection,copied})` 高 250+86×行数，复制按钮 (x+w-220,y+26,184,78)。`s.codeCard(x,y,w,lines,count)` 高 210+72×行数，count 可带小数。更多示例见 examples/demo-cyan。

## 验收

打开 index.html，空格播放，拖进度条审帧。检查 grid.jpg 和 check.json，处理 errors 至退出 0，核对 warnings。默认抽 16 个区间中点，可设 window.sheetTimes 为 16 个片内秒数。体检提示抓点贴边、过短转场、常规图文越界和压缩，放行像素洗顶点附近的同色纯帧。人工连看划选、松手、切镜与入场，抽帧无法证明流畅或发现全部遮挡。导出后核对 probe.json、播放 MP4 检查声画。init 复制引擎，旧工程不会自动升级。
