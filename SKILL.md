---
name: oil-video
description: 用 Canvas、WebGL 景深、程序化立体声拟音和可选联动配乐制作纯白微距交互短片。适用于软件演示、操作流程和 SRT 配音。
---
先填张力表再写代码。若两行的时长与占比都相近，重填其中一行。
| 拍号 | 起止秒 | burst/breath/hold | 主体占画面比例 | 镜头动势方向 | 本拍唯一的变化 |
| --- | --- | --- | --- | --- | --- |
| 1 | 0–0.9 | burst | 44% | 斜推向右 | 按下录制 |
| 2 | 0.9–3.7 | breath | 36% | 向右拉开 | 波形生长 |
| 3 | 3.7–4.8 | burst | 46% | 推向右侧 | 停止录制 |
| 4 | 4.8–8 | breath | 27% | 拉远回左 | 播放扫过 |
| 5 | 8–10 | hold | 26% | 回正 | 确认保存 |

## 节奏四法则

| 观众此刻在做什么 | 要看懂什么 | 动作与拍点 | 何时省略 |
| --- | --- | --- | --- |
| 初次看到页面 | 为什么要改 | 首帧放旧界面、指针与一句痛点。用 OilVideo.bubbles 按权重错帧弹出、上浮 8 px 再坠落 | 没有真实痛点时直接给操作。虚构评论与流程标「概念演示」 |
| 读完一句话 | 要去哪里 | 先停 ≥0.35 秒，反向预备 2%–4% 用 7 帧，slam 出镜 10–16 帧，峰值硬切，snap 同向收稳 24–36 帧 | 前后比较用同位对照，15 秒峰切最多三次 |
| 眼睛跟着指针 | 发生了哪个改变 | 每拍只改一件事。镜头预看约 130 ms，主体到位后 65–90 ms 再落辅助层。主读停 ≥0.35 秒，说明行每字 ≥0.12 秒 | 微距拍看局部时先收起无关文字 |
| 等待结果 | 动作是否生效 | 气流峰贴切点，低频轻击贴 snap 90%，点击跟触点。落地后让成稿兑现结果，再留 ≥0.4 秒无拟音 | 同类密集动作只配主手，避免落位和点击重叠 |

## 镜头语法

- 除已声明的硬切，相机分支边界两侧位姿必须相等。预看跟随要混入前镜位置，逐帧检查 cameraJumps。
- 指针或抓手不得盖住被操作的彩色目标。抓点靠边，抬起后至少露出六成，缩至 320 px 复看。

- 禁止黑场淡入。首帧放完整主体和即将按下的指针，缩至 480×270 仍应能读出动作。
- 禁止连续三拍等长。爆发镜 0.6–1.2 秒、呼吸镜 2.4–3.4 秒交替，读完结果再切。
- 禁止全景到底。全片至少 30% 的时间 zoom ≥ 1.35，至少一次 zoom ≥ 1.6 的微距，微距前后各接全景。
- 禁止旁白逐句换卡片。保留同一对象，依次改变选区、字重、颜色。彩色只给操作目标，其他层压到白和灰。
- 速度峰切镜在 film.js 创建 `const cut = OilVideo.peakCut({at: 4.2, out: {dur: 16/60, dist: 140, dir: "down"}, in: {dur: .4, dist: 188}, prep: .03})`。在 tl.camera 内将 cut.offset(t) 的 x、y 分别除以 zoom 后从焦点减去。两镜各自定位，切前最后一帧与切后第一帧的主体位移也要同向。
- 调用 `tl.trackCut(cut, t => ({x, y}))` 绑定真实主体的设计坐标，快门锁在同一镜。两侧投影速度比 0.8–1.25，夹角小于 30°。检查原尺寸切点三连帧，静止或切前刹车须重排。
- 禁止无意裁字。正文离设计边至少 4%，缩放 ≥ 0.7、横纵比 ≥ 0.88。刻意出血的标题声明 bleed，仍查压扁。
- 竖屏用 timeline(14,1080,1920) 和 ratio:"9:16"。主要读数与落点放在 x 72–936、y 180–1520。预留右侧平台按钮区。主读 ≥64 px，次行 40–56 px，出处签 36 px。
- 逐帧复查投影后的字框、线和蒙版，文字不能相交、压线或被遮。标尺贴宿主外缘，大小与标值成比例。短边 320 px 再看一遍封面。
- 禁止累加状态和随机数。时间、动作与声音只写在 film.js，任意顺序调用 draw(t) 必须逐字节复现。

| 动画原则 | 曲线与用法 |
| --- | --- |
| 预备 | anticipate |
| 缓入缓出 | smooth |
| 跟随与重叠 | settle 加 65 ms 层延迟 |
| 夸张 | pop 或 snap |
| 挤压拉伸 | springStep |
| 节奏 | slam 接硬切 |

## 完整示例 · 录制一次波形

用 Node 22、Chrome、FFmpeg 和 ffprobe。在技能根目录运行，目标用新空目录。首拍 0.9 秒，1.68 倍微距在 0.32 秒按下录制。生成的 film.js 已实现上表五拍，可直接严格检查。

```sh
node scripts/init.mjs /tmp/oil-rec --accent '#00C4FF'
node scripts/render.mjs /tmp/oil-rec --sheet --strict --out /tmp/oil-rec/grid.jpg
node scripts/render.mjs /tmp/oil-rec --export --poster --strict --out /tmp/oil-rec/final.mp4
```

## 退回与修正

即使没有报错或裁切，构图和节奏平庸仍会失败。8 秒起同时检查构图和节奏。先看 check.json.art 和 grid.jpg，修完再导出。
- evenPacing 要求最长拍至少为最短拍的 2.5 倍，含 ≤1.2 秒和 ≥2 秒的拍。把拾起、落位写成独立拍。
- flatMotion 用强动作拉开帧差，P95 至少为中位数的 5 倍，保留 20%–65% 静读帧。
- burst 逐拍量相邻帧平均亮度绝对差，局部峰值要达到全片中位数的 5 倍。peakCut 单独量切前、切后各两帧的位置差。
- flatScale 推近到操作细节，再退到全景，最大与最小 zoom 之比至少 1.5。
- deadCenter 把动作从边缘带到另一侧，质心跨至少三格，居中小构图最多占半数拍。
- noBleed 让大主体同时抵住两边，至少占全片 8%。
- weakOpen 放大首帧墨迹和对比度。常规显著面积至少 12%，亮度标准差至少 18。白底高反差字样标准差 ≥24 时面积下限为 1.7%。
- 只有明确创作限制才设 window.artWaiver，例如按原字幕时码固定拍长。每项写具体原因，豁免记警告，严格模式仍失败。

## API 速查

- 用一张铺满画面的白底承载全部动作。OilVideo.timeline(duration,w,h) 默认 1920×1080，OilVideo.mount({tl,draw,ratio,accent,fps}) 挂载。draw(s,t,state,ctx,w,h) 在投影前绘制。
- 整幅沿操作方向滑入，局部动作只加拍。tl.scene(0,name,{kind}) 后接 tl.beat(t,kind)，s.scenes(state,views) 分发。遮挡时可用 cut:true。
- 微距先于手势抵达，让边缘自然虚化。tl.focus(t,{x,y,zoom,pitch,yaw,roll}) 角度用度，默认提前 0.27 秒，tl.blur(a,b) 开快门，tl.auditFraming() 返回近景占比。
- 白卡占宽六成，近处留接触阴影。s.panel(x,y,w,h) 或 s.box(x,y,w,h,color,r,{material:true})。
- 正文随卡入画，锁版大字可切边。s.text(str,x,y,size,color,align,maxWidth,weight,font,{bleed:true})。
- 光标从目标外移入，只在按下时压缩。tl.cursor([{t,x,y}])、tl.click(t,x,y)、tl.hideCursor(a,b)。
- 斜划横跨多行，活动边与 I 形光标锁定。tl.selectText(id,{start,end}) 后将 state.selection(id) 交给 s.promptCard 或调用 selection.lock(x,y)。
- 色片从托盘抬起，手指始终抓住同一点。tl.drag(id,{start,end,from,to,anchor,rotation,inertia:true,control}) 使用左上角和局部抓点，240 Hz 悬摆只改变角度。s.draggable(state.drag(id),draw) 画内容。
- 局部从左到右显色，整屏用像素洗遮挡复位。s.reveal(x,y,w,h,u,draw) 返回边界，tl.wash(a,b,{color,reverse})。
- 拟音落在触点并随左右移动。tl.sound(type,t,{pan,endPan,gain,duration})，click、drag 自动带声。
- 默认 16:9，另有 3:4、9:16、1:1（1080×1080）。init 支持 --srt file，render 支持 --ratio、--fps、--audio file --duck、--poster [秒数]。
- 循环片设置 tl.loop=true 并复位内容，导出加 --loop。检查首末 RGB 平均差 ≤3、定长 PCM 跨缝保留尾音。用 ffprobe 和成片解码接触表复核。

## 联动配乐与交付

在 mount 传入 `bgm: {preset: "clean-pluck", bpm: 114, energy: .47, duck: true}`。默认关闭。也可直接用命令行覆盖。beatPlan 的 burst 触发重音，breath 收低频，hold 留和声，时长与镜头同源。

```sh
node scripts/render.mjs examples/showcase-9x16 --sheet --ratio 9:16 --loop --strict --out /tmp/oil-product/grid.jpg
node scripts/render.mjs examples/showcase-9x16 --export --ratio 9:16 --fps 60 --poster --loop --strict --bgm clean-pluck --out /tmp/oil-product/booth.mp4
node scripts/render.mjs /tmp/oil-rec --export --audio voice.wav --duck --bgm editorial-groove --bgm-gain -3 --out /tmp/oil-rec/narrated.mp4
```

- 内置 clean-pluck 114、editorial-groove 116、kinetic-beat 120、aurora-pulse 96 BPM。--bgm none 强制关闭。--bgm-bpm 40–240，--bgm-gain −60 至 +12 dB。传本地已授权音频时不改速，已有配乐的解说避免叠加。
- 先保人声，再保触点，最后给音乐让位。--duck 允许人声压拟音，bgm.duck 独立控制音乐避让。配乐合成采用低通软起音，禁止裸正弦、高频窄带提示、机械等距连击。
- 拟音用三模态噪声与短反射，等功率声像跟投影横坐标，低频体声居中。检查 1.45–5 kHz 单频尖峰和同刻低频叠加，逐个拆听点击、摩擦、回环。
- 配乐导出混后两遍 loudnorm。复测最终 AAC −20±0.5 LUFS、≤−2 dBTP，另查 check.json 的 PCM 接缝和编码结果。循环基准为 round(duration×48000) 对采样，解码器尾部可能有补齐。
- 审片保留原尺寸海报、16 格、切点三连帧、最密三帧、频谱与事件表。按几何、构图、节奏、声音、真实性和适配性逐项核对。记录耳机与手机真人试听，机器通过不能代签。
