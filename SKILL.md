---
name: oil-video
description: 用 JS 时间轴、Canvas 和 WebGL 制作产品演示或 MG 动效，检查分镜并导出带程序化拟音的 MP4。适用于脚本、SRT 或产品需求。
---

# Oil Video 导演手册

在技能根目录运行，需要 Node 22.19+、Chrome（可设 CHROME_PATH）、ffmpeg 和 ffprobe。把 /tmp/shot 换成新的空目录。可追加 `--srt file.srt`。

```sh
node scripts/init.mjs /tmp/shot --ratio 3:4 --accent '#00C4FF'
# 编辑 /tmp/shot/film.js 后运行
node scripts/render.mjs /tmp/shot --sheet --out /tmp/shot/grid.jpg
node scripts/render.mjs /tmp/shot --export --fps 60 --out /tmp/shot/final.mp4
```

1. 先定最后一帧。每拍约 2–4 秒，写下起止秒、焦点、操作、结果，结果停留至少半秒。
2. 只改 film.js。保留生成的 cues、ratio、w、h、tl 和 mount 外壳。cues 是 {start,end,label} 数组，默认片长取最大 end。替换占位绘制与每条字幕的 tone。动作与音效共用时间常量。
3. 打开 index.html 静音预览，空格播放，拖进度条审帧。看 grid.jpg 和 check.json。处理 errors 直到退出 0，逐条核对 warnings。再导出并检查 probe.json 画幅、时长与双声道，播放 MP4 检查声画同步。

## 最小完整 film.js

仅在无字幕时整段替换。按项目改默认比例和品牌色。脚本为普通浏览器 JS，无需 import。

```js
const ratio = new URLSearchParams(location.search).get("ratio") || "3:4"
const [w, h] = OilVideo.ratios[ratio]
const tl = OilVideo.timeline(3, w, h)
const hit = 1.6
tl.focus(0, {roll: -4, yaw: 10}).focus(.7, {zoom: 1.18, roll: 0, yaw: 0})
  .cursor([{t: .4, x: w * .8, y: h * .74}]).click(hit, w * .66, h * .53)
OilVideo.mount({tl, ratio, accent: "#00C4FF", draw(s, t, state, ctx, w, h) {
  s.box(w * .27, h * .43, w * .46, h * .14, s.accent, 20)
  s.text(t < hit ? "生成" : "已完成", w / 2, h / 2, 64, s.ink, "center", w * .3)
}})
```

## 坐标与时间

- OilVideo.ratios 对应 3:4 1152×1536、16:9 1920×1080、9:16 1080×1920、1:1 1200×1200。左上角 (0,0)，向右 +x、向下 +y，单位设计像素。默认白底。用 w、h 比例定位。render 的 --ratio 会让上述骨架重新布局，固定尺寸的 timeline 则等比居中留白。
- `OilVideo.timeline(seconds,w=1152,h=1536)` 返回 tl。片长和尺寸须为正。所有时间用秒。事件起点满足 0 ≤ t < tl.duration。以下登记方法均返回 tl。在 mount 前调用，禁止在 draw 内注册。
- `OilVideo.mount({tl,ratio,accent,fps,draw})` 必传 tl、draw。ratio 默认 "3:4"，accent 默认 "#00C4FF"，fps 默认 60。渲染命令的 fps 优先。draw(s,t,state,ctx,w,h) 可被乱序、多次调用，ctx 是 Canvas 2D，变换用 save/restore 配对。禁止墙钟、随机数、累加状态。
- `tl.focus(t,{x,y,zoom,roll,pitch,yaw})` 按时间顺序，省略字段继承。初始焦点 (w/2,h/2) 映到画面中心，zoom=1 且须大于 0，三个角度默认 0 度。roll 顺时针，pitch 上下倾，yaw 左右转。0 秒立即到位，其余以 t 为到达拍，弹簧默认提前 tl.lookahead=0.27 秒启动。停留时有轻微漂移，可设 tl.drift=0。大动作自动配 glide。2D 降级无透视与景深。
- `tl.cursor([{t,x,y,cx,cy}])` 允许末点恰好在片尾。首点前光标为空，长间隔自动淡出并在下一落点前淡入。用 `tl.hideCursor(t,end)` 隐藏纯文字或换场时的光标。cx、cy 是进入本点的可选二次曲线控制点。`tl.click(t,x,y,{pan})` 第四参可省，自动落点、微震、圆环和双层声音。pan 默认按 x 推算。
- `tl.drag(t,end,from,to,{id:"card"})` 用两个 {x,y} 登记拖动，end 小于片长。绘制时取 `const {x,y,rotation}=state.dragOffset("card")`，给物体加位移并绕抓点旋转（弧度）。自动跟手、释放、回弹。勿在中途插入无关路径点。
- `tl.selectText("q",{start:1,end:2,fromLine:0,toLine:2})` 按完整字形划选，行号从 0 起、包含末行，默认全部。绘制时传 `s.promptCard(x,y,w,lines,{selection:state.selection("q"),copied:t>=3})`。内置 ibeam 光标以竖线中心锁定实测边缘。只在前后放路径点，选区保留至卡片退出或停止传 selection。
- 换场留 0.5–0.75 秒重叠。登记 `tl.transition("cut",2,2.6,{dx:0,dy:960})`，在 draw 里调用 `s.transition(state.transition("cut"),drawOld,drawNew)`。两个无参绘制函数共用同一条缓动曲线。正 dy 向上移，正 dx 向左移，间距按内容外框设。快门自动五采样，单独滑动物件用 `tl.blur(t,end)`。
- `tl.wash(t,end,{color})` 像素覆盖至结束时刻，之后画同色底。在收尾画面上用 `tl.wash(t2,end2,{reverse:true})` 揭开。默认品牌色，覆盖时镜头回正居中。
- `tl.sound(type,t,opts={})` 可用 key、click、bump、tone、grab、release、glide、sheet、sheen、slide。opts 支持 pan（默认 0，范围 -1 到 1）、endPan（默认同 pan）、duration（秒）、freq（Hz，均按音色默认）、gain（相对增益，默认 1）。尾音在片尾截断。tl.masterGain 是归一化后总增益，范围 0 到 1，默认 0.3 为旁白留空间。
- 常用纯函数在 OilVideo 上，含 clamp(u)、lerp(a,b,u)、smoothstep(u)、velocityCurve(u)、springStep(已过秒数,频率参数=15,阻尼比=0.8)。弹簧可能超过 1。tl.camera(t)、tl.at(t)、tl.exportAudioPlan() 分别读取镜头、状态、声音计划。

## 绘制速查

以下用位置参数，等号表示默认值。s.ink、s.white、s.accent 分别为深墨、白、品牌色。四周留 8%，特写允许裁去次要内容，逐格确认操作目标完整。

- `s.box(x,y,w,h,color,r=0)` 左上角矩形，r 为圆角。`s.line(x1,y1,x2,y2,color,width=2)`。
- `s.text(str,x,y,size=36,color=s.ink,align="left",maxWidth=Infinity,weight=750,font='Arial, "PingFang SC", sans-serif')`。y 是垂直中心，align 取 left、center、right。单行超宽会压扁，长句手动拆行。
- `s.panel(x,y,w,h,dark=false)`、`s.chrome(x,y,w,title,dark=false)`（仅 86 高标题栏，w > 260）、`s.guide(x,y,w,h)`、`s.badge(str,x,y,size=52)`、`s.arrow(x,y,w,color=s.ink)` 向右、`s.check(x,y,color=s.ink)` 以中心定位。
- `s.button(x,y,w,h,label,color=s.accent,size=42)` 返回右下区域点击点。登记前用 `const p=OilVideo.buttonPoint(x,y,w,h)` 取得相同位置，再 `tl.click(t,p.x,p.y)`。
- `s.codeCard(x,y,w,lines,count)` 高 210+72×行数，count 为已输入行数，可带小数。`s.promptCard(x,y,w,lines,{selection,copied})` 高 250+86×行数，复制按钮矩形为 (x+w-220,y+26,184,78)。
- `s.flowNodes(x,y,w,labels,activeCount,targetY)` 首行中心 y，行距 135，连到 (x+w,targetY)，默认居中。`s.progressGrid(x,y,w,u,cols=20,rows=4)`、`s.pixelWash(u,w,h,color=s.accent,{reverse:true})` 的 u 从 0 到 1。省略末尾选项即正向覆盖。

## 体检边界

默认等距抽 16 个区间中点。短动作可写 `window.sheetTimes = [...]`，必须恰好 16 个片长内的秒数。纯色帧会被判空。警告检查设计空间中常规矩形与文字的越界、文字压缩超过 20%，允许有意出血。不会检测镜头裁切、文字互挡、原生 ctx 自绘或未采样时刻。若改用 demo-video.mp4 或 demo-grid.jpg，附属文件也带 demo- 前缀。init 会复制引擎，旧工程不会自动更新。完整示例见 examples/demo-cyan。
