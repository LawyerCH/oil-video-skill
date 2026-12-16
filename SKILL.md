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
| 初次看到页面 | 为什么要改 | 首帧放旧界面、指针与一句痛点。用 OilVideo.bubbles 按权重错帧弹出、随层级提前收起 | 没有真实痛点时直接给操作。虚构评论与流程标「概念演示」 |
| 读完一句话 | 要去哪里 | 先停 ≥0.35 秒，贯穿操作目标用 24–42 帧移动，焦点、旋转和对数缩放同步收稳 | 前后比较用同位对照，15 秒主峰最多三次 |
| 眼睛跟着指针 | 发生了哪个改变 | 每拍只改一件事。镜头预看约 130 ms，主体到位后 65–90 ms 再落辅助层。主读停 ≥0.35 秒，说明行每字 ≥0.12 秒 | 微距拍看局部时先收起无关文字 |
| 等待结果 | 动作是否生效 | 气流峰贴主体投影速度峰，点击跟触点。落地后让成稿兑现结果，再留 ≥0.4 秒无拟音 | 同类密集动作只配主手，避免落位和点击重叠 |

## 镜头语法

- 同一镜头内相机分支边界两侧的位姿和速度要连续。预看跟随要混入前镜位置，逐帧检查 cameraJumps。
- 指针或抓手不得盖住被操作的彩色目标。抓点靠边，抬起后至少露出六成，缩至 320 px 复看。

- 禁止黑场淡入。首帧放完整主体，进入操作时再给出指针，缩至 480×270 仍应能读出动作。
- 禁止连续三拍等长。爆发镜 0.6–1.2 秒、呼吸镜 2.4–3.4 秒交替，读完结果再切。
- 禁止全景到底。全片至少 30% 的时间 zoom ≥ 1.35，至少一次 zoom ≥ 1.6 的微距，微距前后交代对象的位置。交互连续时直接切到下一控件，避免在导出前先拉回全景又推近。
- 禁止旁白逐句换卡片。保留同一对象，依次改变选区、字重、颜色。彩色只给操作目标，其他层压到白和灰。
- 用 `tl.bridge("pickup", 4.2, {key:"coral", peakKey:"coral", pre:20, post:20})` 登记主峰和延续对象。在对应的 `s.box` 传入 `{key:"coral", role:"swatch"}`。异名对象使用 carry 显式绑定。普通控件可用 `s.entity(key,role,x,y,w,h,{host,focus})` 在同一个画布变换下登记。
- 用 `tl.pose(from,to,OilVideo.velocityCurve(u),pivot)` 反求焦点。pivot 是目标的设计坐标，u 是跨越整段的归一化时间。已有速度的相邻段用 `OilVideo.continuity.track` 统一切线。不要用旧 peakCut.offset 驱动新镜头。
- 用 `tl.trackCut({at}, () => pivot)` 绑定主体，检查 k−2 到 k+2 的四步实际投影，邻速比 0.8–1.25、夹角小于 30°。曝光按绝对时间重算两侧几何，移动桥中点至少 5 个不同采样。用 k−4 到 k+6 连拍复核边缘、文字和跟手。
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
| 节奏 | 跨峰复用同一条运动曲线 |

## 通用镜头原语与调用位置

用 `node scripts/init.mjs /tmp/oil-guide-demo` 生成可直接运行的模板。只在生成的 `film.js` 编排时序、动作和音效。以下相机代码放在创建 `tl` 后、调用 `mount` 前。区间单位为秒，角度单位为度。

```js
const tilt = OilVideo.studioTilt({
  enter: [.3, .8], exit: [tl.duration - .8, tl.duration - .3],
  yaw: -14, pitch: 4, roll: -5.5,
});
const cameraAt = tl.camera;
tl.camera = t => ({ ...cameraAt(t), ...tilt(t) });
```

- `engine/camera.js` 提供 `studioTilt`。只传 enter 会从侧倾回正并锁定，只传 exit 会从正视转向指定侧。两者都传时，入镜结束不得晚于收镜开始，两个区间共用同一侧倾方向。默认 timing 为 `"symmetric"`，切入可用 `"snap"` 或 `"settle"`。循环片逐轴比对首末位姿及速度。
- `engine/stage.js` 提供 `s.guide` 和 `s.typographyBeat`。以下示例放在 `draw(s, t, state, c)` 内。同一曝光先登记宿主，再画参考线，最后画遮挡参考线的前景。仅控制参考线消失时用 `opacity: 0`。可见参考线找不到宿主会报错。四个数字的旧签名仅用于兼容 demo-cyan。

```js
s.box(400, 360, 280, 96, "#17202C", 48, { key: "action", role: "button" });
s.guide("action", {
  opacity: OilVideo.ease.snap(t / .25), extension: 420,
  color: "#8DAEFF", lineColor: "#AFCCFF88", handleFill: "#17202C", handle: 12,
});
```

字标镜单独绘制。先在时间轴用 `tl.hideCursor(start, end)` 隐藏指针，再在绘制回调中单独调用 `s.typographyBeat("Studio", (t - start) / .4, {background:"#101112", color:"#FFFFFF", size:220})`。背景默认纯白。字标在居中位置按 snap 落定，随后保持到切出。不要在这一拍绘制工具栏或提示。

`engine/studio.js` 只负责等比裁切。`OilVideo.coverCrop(image, w, h, .5, .5)` 返回可直接传给 `s.image` 的 crop。最后两个参数是水平方向和垂直方向的裁切锚点，0 为左或上，1 为右或下。图片解码前先检查 naturalWidth。全幅作品按 `s.viewport` 确定画幅，使用 `fullBleed: true` 并确保设计区和输出画幅的四角都落在图内。

### 可运行示例

`examples/showcase-9x16/film.js` 是一条一镜到底的样片，包含相机、布局、手势和画展。成品页三幅画用 unpack 收成扇形三卡，发送键收拢请求后展开成字标，字标与编辑器用 handoff 同向推移。换色完成后画布折成第一张样张，色板胶囊变形为导出工具栏。点击导出后，第二张样张用 expandToBleed 放大铺满，在满版遮挡下做唯一一次匹配剪，把相机倍率重设为 1。两幅画在 `exhibition` 内叠化，标题各有至少 1.2 秒完全静止的阅读时间。最后《水边》满版回到页面，页面绕它收拢成带参考线的侧倾卡片。

### 同舞台衔接（硬规范）

同一白底舞台上禁止硬切幻灯片：不得在一帧内撤掉整组元素，再换上一批无关元素。主体切换必须由共享元素、容器形变或镜头穿越承接，观众的视线要能一路跟着同一个对象走。`engine/studio.js` 提供以下纯函数，输入均为进度值，任意顺序采样都能复现。

| 原语 | 用途 |
| --- | --- |
| `OilVideo.morphRect(from, to, u)` | 同一个 key 在两个布局槽之间移动，插值位置、尺寸、圆角和旋转 |
| `OilVideo.unpack(froms, tos, u, {spread, curve})` | 一组元素按顺序错开，从容器里解包到新布局，例如页面图片收成扇形卡 |
| `OilVideo.stagger(u, i, n, spread)` | 组内单个元素的进度 |
| `OilVideo.expandToBleed(slot, view, u)` | 返回图层变换，让槽位均匀放大到盖满视野，周边元素随之出画。反向传 `1 - u` 即收拢回槽 |
| `OilVideo.bleedRect(slot, view)`、`OilVideo.frontView(pose, w, h)` | 满版终点框和正视相机的可见世界框，用于匹配剪两侧算出同一个输出框 |
| `OilVideo.handoff(u, distance, axis)` | 出场层和入场层沿同一向量推移，动量连成一次推送 |
| `s.transit(draw)` | 声明本帧元素可刻意越过画框。字号与压扁检查照常执行 |

- 共享元素在整段衔接中保持同一个 key。改名会造成可见度突变，被 objectPop 拦下。
- 衔接曲线两端速度为零（例如 `ease.smooth`）。突然起速会被 motionDiscontinuity 拦下。
- 文字在缩小到 0.72 倍前淡出。进出画的文字先降透明度，避免一两帧内整块出现。
- 相机推近只走一个方向。若必须回到 1 倍，只能在满版画面完全遮挡时做匹配剪：登记 `tl.bridge({id, kind:"cut", atFrame, fromAnchor, toAnchor, intent, shutterIsolation:true})`，两侧锚点在输出画面上的外框交并比须 ≥ 0.9。
- `scripts/art.mjs` 的 stageCuts 逐个检查同世界的 cut，外框交并比低于 0.9 即报 `art.stageCut`。这一项不可豁免。换世界用 worldCut。

读 `check.json` 的 diagnostics.pingPong、art.stageCuts、`continuity.ndjson` 的 cameraPose、objects 和 taps。逐镜比较每个相机轴的总行程与净行程绝对值，另看投影和衔接连拍，将手势按压与相机换向分开核对。

## 完整示例 · 录制一次波形

用 Node 22、Chrome、FFmpeg 和 ffprobe。在技能根目录运行，目标用新空目录。首拍 0.9 秒，1.68 倍微距在 0.32 秒按下录制。生成的 film.js 已实现上表五拍，可直接严格检查。

```sh
node scripts/init.mjs /tmp/oil-rec --accent '#00C4FF'
node scripts/render.mjs /tmp/oil-rec --sheet --strict --out /tmp/oil-rec/grid.jpg
node scripts/render.mjs /tmp/oil-rec --export --poster --strict --out /tmp/oil-rec/final.mp4
```

## 退回与修正

即使没有报错或裁切，构图和节奏平庸仍会失败。严格模式逐帧检查所有时长，8 秒起同时检查构图和节奏。先看 check.json.art 和 grid.jpg，修完再导出。
- evenPacing 要求最长拍至少为最短拍的 2.5 倍，含 ≤1.2 秒和 ≥2 秒的拍。把拾起、落位写成独立拍。
- flatMotion 用强动作拉开帧差，P95 至少为中位数的 5 倍，保留 20%–65% 静读帧。
- burst 逐拍量相邻帧平均亮度绝对差，局部峰值要达到全片中位数的 5 倍。peakCut 同时测量跨越峰值的一步。
- flatScale 推近到操作细节，再退到全景，最大与最小 zoom 之比至少 1.5。
- deadCenter 把动作从边缘带到另一侧，质心跨至少三格，居中小构图最多占半数拍。
- noBleed 让大主体同时抵住两边，至少占全片 8%。
- weakOpen 放大首帧墨迹和对比度。常规显著面积至少 12%，亮度标准差至少 18。白底高反差字样标准差 ≥24 时面积下限为 1.7%。
- 只有明确创作限制才设 window.artWaiver，例如按原字幕时码固定拍长。每项写具体原因，豁免记警告，严格模式仍失败。

## API 速查

- 用一张铺满画面的白底承载全部动作。OilVideo.timeline(duration,w,h) 默认 1920×1080，OilVideo.mount({tl,draw,ratio,accent,fps}) 挂载。draw(s,t,state,ctx,w,h) 在投影前绘制。
- 整幅沿操作方向滑入，局部动作只加拍。tl.scene(0,name,{kind}) 后接 tl.beat(t,kind)，s.scenes(state,views) 分发。无共同主体时选 direction 指定滑动方向或用 wash 盖住换景。
- 微距先于手势抵达，让边缘自然虚化。tl.focus(t,{x,y,zoom,pitch,yaw,roll}) 角度用度，默认提前 0.30 秒，tl.blur(a,b) 开快门，tl.auditFraming() 返回近景占比。
- 白卡占宽六成，近处留接触阴影。s.panel(x,y,w,h) 或 s.box(x,y,w,h,color,r,{material:true})。
- 正文随卡入画，锁版大字可切边。s.text(str,x,y,size,color,align,maxWidth,weight,font,{bleed:true})。
- 光标从目标外移入，只在按下时压缩。tl.cursor([{t,x,y}])、tl.click(t,x,y)、tl.hideCursor(a,b)。
- 斜划横跨多行，活动边与 I 形光标锁定。tl.selectText(id,{start,end}) 后将 state.selection(id) 交给 s.promptCard 或调用 selection.lock(x,y)。
- 色片从托盘抬起，手指始终抓住同一点。tl.drag(id,{start,end,from,to,anchor,rotation,inertia:true,control}) 使用左上角和局部抓点，240 Hz 悬摆只改变角度。s.draggable(state.drag(id),draw) 画内容。
- 局部从左到右显色，整屏用像素洗遮挡复位。s.reveal(x,y,w,h,u,draw) 返回边界，tl.wash(a,b,{color,reverse,swap:true}) 在整层交换时校验每格与曝光内覆盖率。格子固定在屏幕，单格用约 7 帧逐步覆盖。
- 输入代码时给 `s.codeCard(x,y,w,lines,{id,time:t,starts,end,fps:60})` 传每行绝对秒数，给字素留 90–140 ms 稳定时间。旧行数参数按整行揭示。真实拖选用字形测量与 selection.lock，保留原文，不重复键入或配键声。手形、箭头与 I 形在同一热点用六帧换形。
- 拟音落在触点并随左右移动。tl.sound(type,t,{pan,endPan,gain,duration})，click、drag 自动带声。
- 默认 16:9，另有 3:4、9:16、1:1（1080×1080）。init 支持 --srt file，render 支持 --ratio、--fps、--audio file --duck、--poster [秒数]。
- 循环片设置 tl.loop=true 并复位内容，导出加 --loop。检查首末 RGB 平均差 ≤3、定长 PCM 跨缝保留尾音。用 ffprobe 和成片解码接触表复核。

## 连续性体检

`--sheet --strict --fps 60` 在输出比例逐帧采样，16 格只用来找镜头。非严格分镜为快速预览。查看 `check.json.art.continuity` 中的失败帧、对象、候选和快门直方图，按帧号读 `continuity.ndjson`。严格导出另保留 `canvas.ndjson`。编码后还会复核最终候选的时间戳、BT.709、亮度、色度与局部闪烁，失败保留旧 MP4。切点、短片和 artWaiver 均不能跳过连续性检查。

## 联动配乐与交付

Wyzowl SFX Kit 的 CC0 索引和许可在 `assets/sfx-kit`。预先设 `OIL_VIDEO_SFX_CACHE` 指向已准备的缓存。首次准备可以用 `node scripts/sfx-prepare.mjs --pack essentials25 --cache "$OIL_VIDEO_SFX_CACHE"`，此命令在缺文件时联网，离线环境用 `--import` 指定本地缓存来源。渲染器本身只读缓存，缺失或哈希不符时报错。

- 交互声优先用语义预设 `tl.tap(role, key, at, {point})`。role 取 type、enter、press、tap、tick、snap、deal、knock、glint、air、release，预设见 `OilVideo.tapPresets`。点击、打字、吸附的低通在 6500–8000 Hz，电平高于音乐床。需要换素材时用 `tl.cue(id, key, at, {point, gainDb, lowpass})`，同一动作只设一条主声。
- 点击、键盘和 data-tick 类瞬态不得低通到 3000 Hz 以下，gainDb 不得低于 −18，否则 `tl.cue` 直接报错。打字每个字一声，间隔略有出入，避免机械等距。气流和闪光层可以更轻。音乐用 `bgm.gain` 下调约 6 dB，并保持 duck。点击设 `sound:false,bump:false`，拖动设 `contacts:false` 可替换原接触声，同时保留连续摩擦。辅声声明 layerOf。
- `tl.projectedPeak([start,end],point,fps)` 取投影速度峰。按素材 sync.meets 对齐，禁把文件峰值当触点。kit 按语音单独避让一次，旧拟音再走 --duck。混合后按实际瞬态压音乐，统一输出 48 kHz 浮点总线。核对 `sfx-cues.json` 的实际样本、速率、声像、频谱和编码延迟。


在 mount 传入 `bgm: {preset: "clean-pluck", bpm: 114, energy: .47, duck: true}`。默认关闭。也可直接用命令行覆盖。beatPlan 的 burst 触发重音，breath 收低频，hold 留和声，时长与镜头同源。

```sh
node scripts/render.mjs examples/showcase-9x16 --sheet --ratio 9:16 --loop --strict --out /tmp/oil-product/grid.jpg
node scripts/render.mjs examples/showcase-9x16 --export --ratio 9:16 --fps 60 --poster 0.44 --loop --strict --bgm clean-pluck --out /tmp/oil-product/booth.mp4
node scripts/render.mjs /tmp/oil-rec --export --audio voice.wav --duck --bgm editorial-groove --bgm-gain -3 --out /tmp/oil-rec/narrated.mp4
```

- 内置 clean-pluck 114、editorial-groove 116、kinetic-beat 120、aurora-pulse 96 BPM。--bgm none 强制关闭。--bgm-bpm 40–240，--bgm-gain −60 至 +12 dB。传本地已授权音频时不改速，已有配乐的解说避免叠加。
- 先保人声，再保触点，最后给音乐让位。--duck 允许人声压拟音，bgm.duck 独立控制音乐避让。配乐合成采用低通软起音，禁止裸正弦、高频窄带提示、机械等距连击。
- 拟音用三模态噪声与短反射，等功率声像跟投影横坐标，低频体声居中。检查 1.45–5 kHz 单频尖峰和同刻低频叠加，逐个拆听点击、摩擦、回环。
- 配乐导出混后两遍 loudnorm。复测最终 AAC −20±0.5 LUFS、≤−2 dBTP，另查 check.json 的 PCM 接缝和编码结果。循环基准为 round(duration×48000) 对采样，解码器尾部可能有补齐。
- 审片保留原尺寸海报、16 格、切点 11 帧连拍、最密三帧、频谱与事件表。按几何、构图、节奏、声音、真实性和适配性逐项核对。记录耳机与手机真人试听，机器通过不能代签。
