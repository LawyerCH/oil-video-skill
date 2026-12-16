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
  freq: 3.85, damping: .84, zetaBack: .76, lookahead: .069, recoil: .028, depthBlur: 1.6
});
tl.focus(0, { x: 576, y: 768, zoom: 1 });
tl.focus(.92, { x: 650, y: 780, zoom: 1.32, yaw: -12, pitch: 9, roll: -4 });
tl.cursor([{ t: .3, x: 420, y: 650 }]).click(1.1, 705, 810);
tl.focus(1.86, { x: 576, y: 768, zoom: 1, yaw: 0, pitch: 0, roll: 0 });
```

相机沿六轴预采样，点击会自动微震。让相机先带出目标，再让指针落下，保留刹车回弹的时间。
可从 yaw ±8°–16°、pitch ±6°–12°、roll ±3°–7°、zoom 1–1.85 起调。每镜给 2–3 个微动关键帧，停留时轻推或横移。相邻目标连续插值，回程阻尼用 zetaBack。
滑屏和推拉用反向侧倾接力，仅在不透明遮罩盖满屏幕时回正。安排 2–3 次 1.45–1.85× 特写，zoom ≥ 1.35 的时间建议占 20%–35%。
WebGL2 按深度柔焦，中心主体保持清晰。将 depthBlur 设为 0 可关掉柔焦。平面预览用 `?flat`。
在标题、主窗或关键按钮外延伸浅灰细虚线，四角点实心水湖蓝方块。切换焦点时让旧参考线退场。
白窗适合展示产品、提示词和验收。炭黑画布适合节点连线、代码生成和作品对比。
每个勾选、划选、点击、键入、进度增长和像素扫屏都按动作时间配声。音阶短促，连续键击留出句读。

### 节奏与画面下限

- 一拍只交代一个变化。同一秒内不要同时让观众读长句、追光标、又消化整屏版面重构。
- 快慢交替。短促操作拍（0.7–1.5 秒）与阅读展示拍（2.2–3.4 秒）错开，避免连续多拍等长；结果落地后留 0.35–0.5 秒稳态让观众读完。
- 先全局再微距。推近到 `zoom ≥ 1.4` 前先交代窗口整体位置；局部强调时，光标与标签不要盖住目标文字或按钮。
- 视觉克制。纯白展台配墨黑主字，`#00C4FF` 只留给当前焦点、高亮块和点击反馈；优先靠留白、明度面块和通屏虚线参考线分层，不堆砌多层描边框。
- 画面够大且缩图可读。产品截图与拉帘对比大胆占屏（竖版 ≥ 80% 宽、横版 60–75% 高），主要文字缩到 320 px 宽仍清晰可辨。

### 逐镜工艺

- 先用 Geist、Helvetica Neue、HarmonyOS Sans SC、PingFang SC，正文和标题取 480–620，避开 900 粗黑。开场让抓手拖住蓝角点收拢。白窗、黑窗和代码窗都挂 draft，细虚线从四角向外延伸。
- 白窗用分区底板、图标、状态和等待占位框。黑窗为来源命名，在预览外留接口，连线用 `s.link(x,y,X,Y,u,s.accent,{pulse})` 让白点沿曲线走。代码窗带 Tab、活跃行、词法高亮和状态栏。横版拓宽双栏、横排标题或增加预览，避免整片居中缩小。
- 点击前悬停，点击后同时改变文案和底色，再滑离淡出。勾选和徽章弹入，拉帘手柄松手后收掉。划选按字宽逐行推进，用 `selection.rows(widths)` 返回的 row、offset 和 fills 同步绘制，光标锁在当前高亮末端。
- 同位变形用裁切滚字，标题移开才露出下一窗，避免交叉淡化透字。像素洗默认 1-bit 散点，满屏时用品牌符号接落版。需要柔边时显式传 `{alpha:true}` 给 washGrid。

### 音效心法

- **两套声源按需选**：水湖蓝 UI、代码与轻交互默认用程序化 `tl.sound(...)`（`key / click / bump / tone / glide / sheet / sheen / slide`，零外部文件依赖，清脆带音阶）；需要真实纸张摩擦、物理开关或环境气流时，再启用 Wyzowl CC0 采样库 `tl.tap(role, key, at)` / `tl.cue(id, key, at)`（预先设 `OIL_VIDEO_SFX_CACHE` 并跑 `node scripts/sfx-prepare.mjs --pack essentials25 --cache "$OIL_VIDEO_SFX_CACHE"`）。
- **高频保脆，防发闷和嗡鸣**：程序化按下和弹起保留 6–8 kHz 瞬态，乐音只用正弦和轻二次泛音（实录样本建议留在 6.5–8 kHz 保持「哒哒」脆感，避开原始键盘样本在 1.6 kHz 的木质嗡鸣；用 `tl.tap` 预设即可避坑）。
- **声画物理对齐**：确认按钮配 `click + bump` 才有扎实回弹（`tl.click` / `tl.drag` 已自带触点声，避免同拍手动重叠）；相机大推拉和滑屏切景配 `glide` / `sheet` 贴速度峰；连续打字留轻微间距与音高起伏、句读停顿，不写成机械机关枪；勾选、网格进度和像素扫屏用短促上行 `tone`（`scale:"major"` 或 `scale:"pentatonic"`）推起爽感；结果落地后留 0.3–0.4 秒空气，不把全片塞满。
- **立体声像（`pan`）跟画面走**：拉帘拖动、逐行划选或横扫转场时，给 `pan` / `endPan`（如 `-0.3 → +0.2`）跟着光标与动势左右移动。
- **三轨优先级**：旁白（`--audio voice.wav --duck`）最优先，其次操作交互声，配乐最轻。水湖蓝默认纯操作音；加配乐时用 `--bgm clean-pluck --bgm-gain=-8` 并保持 `duck`，绝不让音乐糊掉交互声。

- 大幅 focus 自动发 glide，滑屏 scene 发 sheet，0.25 秒内自动气流去重。第三参数传 `{sound:false}` 可关闭。气流峰值比点击低至少 15 dB。像素扫屏用约 19 个轻键点叠一组大调或五声音阶，关掉自动亮音。键入按词停顿，进度只在里程碑发声。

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
| `tl.sound("tone",t,{interval:.12,freqs:[440,554,659]})` | 程序化拟音（key/click/bump/tone/glide/sheet/sheen/slide），支持 pan/endPan |
| `tl.tap(role,key,at)`、`tl.cue(id,key,at,{lowpass,gainDb})` | CC0 真实物理采样（按素材 sync.at 对齐，需 `OIL_VIDEO_SFX_CACHE`） |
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
优先直接用环境提供的视频读取工具（如 Antigravity 的 `read_file`、Codex 的 `video_understanding` / `video_view`）直看 0.25× 慢放片段并直看直听 1× 带声成片；两类工具均可直接输入本地 `.mp4` 并听取完整音轨，视觉侧内部仍按时序抽样，所以快动作、惯性与点击回弹务必配合 `--slow 4` 慢放或高密 `--strip` 复核。无视频工具的环境再退回高密 `--strip` 并交由支持视频的工具或人工核验。
听片重点核对四项：点击与打字够不够脆（有无发闷）、密集操作音有无糊成嗡鸣、每个动作触点与声音是否严丝合缝、配乐有无盖掉交互声。
无旁白且无 BGM 时只按峰值线性调到约 −11 dBTP，核对 normalization.mode 不能是 dynamic。带旁白或配乐时才用两遍 loudnorm，内部 TP 预留 −2.0，回解 AAC 应为 −16 ± 0.5 LUFS、真峰 ≤ −1.5 dBTP。
逐镜慢放检查单帧突变、手柄闪失、跨行高亮跳变、叠影、按钮点击前后状态和末帧光标滞留。读 framing，低于 20% 时复看特写是否足够，结合实际画幅记录取舍。这些工艺判断由作者审片。
逐张检查每版接触表，读取各目录 check.json 和 probe.json。交付前运行 npm test，保留故障与修正记录。
