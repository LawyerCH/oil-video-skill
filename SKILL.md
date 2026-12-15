---
name: oil-video
description: 用 JS 时间轴、Canvas 和 WebGL 制作产品演示或 MG 动效，检查分镜并导出带程序化拟音的 MP4。适用于脚本、SRT 或产品需求。
---

# Oil Video 导演手册

1. 在技能根目录执行 `node scripts/init.mjs shot --ratio 3:4 --accent '#00C4FF'`。有字幕就追加 `--srt file.srt`。目标目录须为空。
2. 按需求或字幕合并成每拍 2–4 秒的表格。列出起止秒、唯一焦点、操作、停留结果。先定最后一帧。
3. 只改 `shot/film.js`。沿用生成的画幅和 cues。给关键时间起名，绘制和事件共用变量。打开 index.html，空格播放，拖进度条审帧。
4. 执行 `node scripts/render.mjs shot --sheet --out shot/grid.jpg`。看图并读 check.json，修到退出码为 0。逐格检查裁字、空白、焦点、光标落点与前后变化。短动作可用 window.sheetTimes 指定 16 个秒数。
5. 执行 `node scripts/render.mjs shot --export --fps 60 --out shot/final.mp4`。核对 probe.json 时长、画幅和双声道，播放成片检查声画同步。

## API 速查

以下为可直接替换 film.js 的 3:4 单拍示例。时间用秒，角度用度，坐标为设计像素。

```js
const tl = OilVideo.timeline(3)
const hit = 1.6
tl.focus(0, {roll:-4, yaw:10}).focus(.7, {zoom:1.24, roll:0})
  .cursor([{t:.4,x:930,y:1190}]).click(hit,680,786)
OilVideo.mount({tl, draw(s,t) {
  s.guide(300,690,552,156)
  s.box(300,690,552,156,s.accent)
  s.text(t<hit?'生成':'已完成',576,768,72,s.ink,'center',480)
}})
```

- `timeline(seconds,w,h)` 默认 1152×1536。用 `OilVideo.mount({tl,ratio,accent,draw(s,t,state,ctx,w,h){…}})`。绘制必须支持任意顺序跳帧。不要在 draw 内追加事件。设置 state.hideCursor 可隐藏光标。
- `tl.focus(t,{x,y,zoom,roll,pitch,yaw})` 按时间递增，省略字段沿用上次值。大动作自动生成滑音。
- `tl.cursor([{t,x,y,cx,cy}])` 的控制点可省。`tl.click(t,x,y,{pan})` 自带落点、微震、圆环和双层拟音。`tl.drag(t0,t1,{x,y},{x,y})` 自带抓手、滑动和释放，被拖物体可跟随 state.cursor。
- `tl.wash(t0,t1,{color})` 自动覆盖像素并配音，结束时切新画面。补音用 `tl.sound('key',t,{pan,gain,freq})`，可选 tone、sheet、sheen 等。pan 取 -1 到 1，事件起点须在片长内。
- `s.panel(x,y,w,h,dark)`、`s.chrome(x,y,w,title,dark)`、`s.guide(x,y,w,h)`、`s.badge(label,x,y,size)`、`s.arrow(x,y,width)`、`s.check(x,y)`。
- `s.codeCard(x,y,w,lines,count)` 和 `s.promptCard(x,y,w,lines,selection,copied)` 用小数行数推进。`s.flowNodes(x,y,w,labels,activeCount)`、`s.progressGrid(x,y,w,u)`、`s.pixelWash(u,w,h,color)` 中进度 u 取 0 到 1。

## 视觉克制铁律

深墨 #070809、白、一个品牌色。边缘留 8% 安全区，文字设 maxWidth。每拍一个动作，结果停留至少半秒。近景允许切掉次要面板，保留操作目标。大幅推拉后安排静帧。参考 examples/demo-cyan。

基础版提供本地渲染、原语、拟音与抽帧体检。Pro 可扩展模板、配音、协作，目前均未提供。
