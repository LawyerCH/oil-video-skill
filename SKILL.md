---
name: oil-video
description: 用水湖蓝风格制作软件、AI 工具的产品发布片、工作流演示与功能讲解。采集真实素材，审分镜，逐镜慢放验收，输出带声 60 fps 成片。
---

# Oil Video · 水湖蓝

默认采用 HUMAN3.0 水湖蓝。纯白展台上，墨黑字讲清动作，#00C4FF 标记焦点和反馈。
离轴针孔相机跟随操作，虚线定位，白窗与炭黑画布承接连续工作流。用清脆操作音交代结果。
先看 `examples/oil-ui-cyan/storyboard.md` 和 `film.js`，再按产品实际流程安排镜头。

需要 Node 22、Chrome、FFmpeg 和 ffprobe。以下命令从仓库根目录运行，输出放在仓库外。
引擎直接挂载 `OilVideo`，无需打包。新片可从空目录开始，也可先生成脚手架。

## ① 收集素材并编号

先确认用户要展示的操作、观众看完能做什么、画幅和时长。
核对已提供的文件。缺什么就向用户要什么，优先真实 Logo、产品截图、同位对照、操作录屏或官网地址。
把选中的原件复制到项目 `assets/`，用 A01、A02 编号，参考资料用 R01、R02。记录来源、用途和裁切范围。
缺少辅助画面时才用 AI 生图或生视频，标注生成内容。缺 Logo 就先用产品名占位，绝不伪造商标。
区分真实截图和流程演绎。同一需求的不同方案可做拉帘比选，只有确有前后关系的图才标改造前后。

```sh
node scripts/init.mjs /tmp/film --ratio 3:4 --accent '#00C4FF'
```

目标目录需为空。有字幕可加 `--srt /tmp/voice.srt`。脚手架会复制引擎，旧项目更新时核对本地版本。

## ② 写 storyboard.md，打开白蓝审阅页

开头写片名、秒数、画幅和帧率。镜号按时间递增，相邻镜使用同一切点。
每镜写清素材编号、主视觉占比、构图、侧倾方向、交互触点、声音节点、过渡和落点。
让人从一镜的结果看懂下一镜为什么发生。先审素材、文案和分镜，再写动作代码。

```md
# 产品名 · 选择方向
2.2s · 3:4 · 60fps

## 素材
A01 [真实三案](assets/A01.png) | 产品截图 | 比较首屏

## 分镜
### 01 | 0–2.2s | 选定方向
A01 占宽八成。左倾推向分隔线，0.45 秒按住，1.36 秒松开，气流跟手。1.82 秒点击确认，双响后回正。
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
按目标宽高布局。相机焦点、光标热点和按钮共用同一坐标变换。检查倾斜后的四角和文字安全区。

```js
const tl = OilVideo.timeline(2.2, 1152, 1536).springCamera({
  freq: 3.85, damping: .84, response: .76, lookahead: .069, recoil: .028, depthBlur: 1.6
});
tl.focus(0, { x: 576, y: 768, zoom: 1 });
tl.focus(.92, { x: 650, y: 780, zoom: 1.32, yaw: -12, pitch: 9, roll: -4 });
tl.cursor([{ t: .3, x: 420, y: 650 }]).click(1.1, 705, 810);
tl.focus(1.86, { x: 576, y: 768, zoom: 1, yaw: 0, pitch: 0, roll: 0 });
```

相机沿六轴预采样，点击会自动微震。让相机先带出目标，再让指针落下，保留刹车回弹的时间。
可从 yaw ±8°–16°、pitch ±6°–12°、roll ±3°–7°、zoom 1–1.75 起调。全屏换场先回正再起势。
WebGL2 按深度柔焦，中心主体保持清晰。将 depthBlur 设为 0 可关掉柔焦。平面预览用 `?flat`。
在标题、主窗或关键按钮外延伸浅灰细虚线，四角点实心水湖蓝方块。切换焦点时让旧参考线退场。
白窗适合展示产品、提示词和验收。炭黑画布适合节点连线、代码生成和作品对比。
每个勾选、划选、点击、键入、进度增长和像素扫屏都按动作时间配声。音阶短促，连续键击留出句读。

### 工具速查

| 调用 | 用法 |
| --- | --- |
| `tl.springCamera()`、`tl.focus(t, pose)` | 开启跟随，按时间登记位姿，角度用度数 |
| `s.panel(x,y,w,h,true,{dots:true,key:"app"})` | 炭黑点阵窗，白窗用 false |
| `s.chrome(x,y,w,title,dark)` | 三圆点、居中标题与右侧菜单 |
| `s.guide("app",{style:"draft"})` | 跟随已登记组件，也可传 x,y,w,h 和第五个选项 |
| `s.cyanTag("[AI] 写代码",x,y,64,{u})` | 方括号内高亮，u 从 0 到 1 裁切展开 |
| `s.progressGrid(x,y,w,u,16,2)` | 按格点亮，按列增长时每次推进 1/16 |
| `s.link(x,y,X,Y,u)`、`s.reveal(x,y,w,h,u,paint)` | 连接节点、同位拉帘，返回的拉帘边界可放手柄 |
| `s.codeCard(x,y,w,lines,{time,starts,end,title})` | 开始秒数逐行对应，可给每行 startFrames 字素帧数组 |
| `tl.selectText(id,{start,end})`、`s.promptCard(x,y,w,lines,{selection:state.selection(id)})` | 对齐选区与 I 形光标 |
| `s.pixelWash(u,w,h)`、`tl.scene(t,name,{wash:true})` | 局部像素洗或整屏覆盖换场 |
| `tl.sound("tone",t,{count:3,interval:.12,freq:490,rise:2})` | 上行音阶。另有 key、click、bump、glide、sheet、sheen |
| `tl.click(t,x,y)`、`tl.drag(id,opts)` | 自带按压、放射环或抓手及触点声，避免重复叠音 |
| fit / device / deck | fitRect 安全区、deviceFrame 设备框、cardDeck 卡组 |
| orbit / stepped / ornaments | orbitPoses 轨道、onN 停格、microGlyphs 避让装饰 |

### 视频验收

```sh
node scripts/render.mjs /tmp/film --beat 01 --slow 4 --export --out /tmp/proof/slow/01.mp4
node scripts/render.mjs /tmp/film --range 0.3..1.8 --sample-fps 30 --strip --out /tmp/proof/strip.jpg
node scripts/render.mjs /tmp/film --sheet --ratio 3:4 --out /tmp/proof/sheet/grid.jpg
node scripts/render.mjs /tmp/film --export --ratio 3:4 --fps 60 --out /tmp/proof/tall/final.mp4
node scripts/render.mjs /tmp/film --export --ratio 16:9 --fps 60 --out /tmp/proof/wide/final.mp4
```

逐镜用 `--slow 4` 编码 30 fps 静音 MP4，2 秒变 8 秒。可加 `--handles 0.2` 看跨镜衔接。
视频原生 Agent 用 `read_file` 直看 0.25× 慢放。按约 2 fps 读取时，相当于原时间每秒看约 8 张大图。
检查惯性、侧倾、参考线、点击热点、选区和转场。仅能读图时看高密度 strip，把视频交给能看视频的审片方。
再看并听 1× 带声全片。默认纯操作音，可选 `--bgm clean-pluck --bgm-gain=-8`，有旁白用 `--audio /tmp/voice.wav --duck`。
两遍 loudnorm 内部 TP 为 −2.0，复测 AAC 目标 −16 ±0.5 LUFS、真峰 ≤ −1.5 dBTP。
逐张检查每版接触表，读取各目录 check.json 和 probe.json。交付前运行 npm test，保留故障与修正记录。
