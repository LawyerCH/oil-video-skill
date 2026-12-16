---
name: oil-video-aurora
description: 为 AI 产品发布、数据演示和交互流程制作流动暗幕、透视磨砂玻璃、真实截图特写与轻拟音的 Aurora 视频。
---

# Oil Video Aurora · 深色极光

按题材挑选 3–4 种光学 join，构图与节奏自定，不必照抄示例 7 镜结构。参考 [Aurora Studio](examples/aurora-studio/film.js) 与 [Optical Gallery](examples/optical-gallery/film.js) 了解外层材质镜头与内层业务状态的分层方式。

沿用[根 Skill](../../SKILL.md) 的审阅和交付流程，需要支持 WebGL2 的 Chrome。以下命令从仓库根目录执行。

## ① 明确观众要看懂的动作

先写下用户输入、系统反馈、结果和下一步。每拍只让一个变化占据视线。把获准使用的本地截图放在 assets/，分镜按 A01 编号登记来源和可裁范围。全页用于识别产品，读数用特写。示例里的语音、选择与发布是演示状态，Astrom、Ignis 是实际截图。

```sh
node scripts/init.mjs /tmp/night --style aurora --ratio 9:16 --accent '#50E9D7'
film=skills/oil-video-aurora/examples/aurora-studio
out=/tmp/night-proof
node scripts/review.mjs "$film" --out "$out/review.html"
node scripts/serve.mjs "$film" --watch
```

新项目将 film 改为 /tmp/night。可加 `--srt` 初始化字幕。脚手架的玻璃卡展示当前字幕片段与序号，把它换成产品实际动作。对白较长时拆成短句，按短边 s.d 定字号，分别看横竖屏的边距。

## ② 让暗幕、玻璃、内容各管一层

在 mount 里用近黑底，`colors:["#57F5CF","#457DFF","#9778FF"]`、`aurora:{strength:.7,speed:.71}` 和 `bloom:{strength:.105,threshold:.66}` 可作起点。暗幕沿绝对时间流动，留暗中心托白字。第二种产品色只在对应结果出现时接入边缘反光。主标题用 s.kineticText 或 OilVideo.opticalBeat，给内容留一块安静的阅读区。

```js
function metric(s,t) {
  const settle = OilVideo.ease.snap(t/.7);
  s.glassSlot({
    key:"latency", w:.84*s.d, h:.49*s.d, y:.55*s.h,
    yaw:-19+16*settle, pitch:3, roll:-1, focus:.43, aperture:.47-.38*settle,
    edgeLight:.78, spill:.2, scan:{at:.1,duration:1.1,gain:.08},
    slot(ui,{w,h}) {
      ui.text("请求耗时",{x:w*.08,y:h*.2,size:ui.type.title});
      ui.pill({x:w*.64,y:h*.12,w:w*.28,h:h*.16,label:"近 1 小时",active:true});
      ui.sparkline({x:w*.09,y:h*.38,w:w*.82,h:h*.48,
        values:[.78,.66,.74,.34,.38,.25,.3,.19]});
    },
  });
}
```

`s.glassSlot` 为 s.frame 预设磨砂边框、受光边缘、环境反光、扫光和阅读焦面，默认宽度按画幅自适应 `min(.84*s.w, 1.35*s.d)`、高度 `min(.72*s.h, w*.625)`，并按 `key + 尺寸` 复用离屏画布避免长片逐帧分配。需要暖色、浅色或品牌自定义 Slot 配色时，传 `palette: { white, muted, accent, ink, surface, inputBg, pillBg, rowBg }` 覆盖默认色板。回调同步画在独立 Canvas 上，按两倍分辨率取样，长边上限 4096。纹理跟随三维投影与景深，再由 WebGL2 合成曝光。外框 x、y 是中心，rect 是扣除 pad 后的局部区域，左上角为 (0,0)。回调使用逻辑像素，无需自行缩放。返回的映射函数把局部点 [x,y] 投影到外层，适合对齐触点。

| 内容 | 调用和取值 |
| --- | --- |
| 字阶与色板 | ui.text(value,{x,y,size,color,weight,width,align}) 以 y 为字行中线；省略 width 时按 align 自动扣除安全内边距推导默认宽度，实测文字超宽压缩（> maxWidth / 0.88）会触发 compressed text 告警。ui.type 提供 title、body、small，ui.palette 提供 white、muted、accent、ink。 |
| 交互控件 | 以下控件均传对象，x、y 是左上角，w、h 是宽高。pill 用 label、active，input 用 value、caret、size，row 用 label、detail、active。行高亮 active 可从 0 连续变化到 1。 |
| 数据和音量 | eqBars 与 sparkline 读取归一化 values 数组，可指定 color。真实录音用预分析的包络，统计曲线用产品指标。演示数据在分镜写明用途。用离散竖条清楚呈现起伏，装饰性正弦带容易抢走注意力。 |
| 实图 | 在 mount.images 声明本地图片。ui.media({src:"page",zoom:1.8,panY:.72,dim:.25,feather:.06}) 默认铺满，按需给 x、y、w、h、radius。panX、panY 从 0 到 1，dim 压白，feather 在边缘向暗底过渡。 |
| 其他业务图形 | ui.ctx 提供局部 Canvas 2D，用 save/restore 隔离样式。先检查暗底对比，再叠一个强调色。ui.t 是镜内秒，ui.at 是全片秒。 |

只有静态截图时直接写 `s.glassSlot({src:"page",exposure:.8,focus:.5})`，也可沿用 `s.frame({src:"page"})`。同一窗需要图和标注时用 slot 内的 ui.media。白底产品页先收曝光再加反光，focus 表示从左至右的焦点比例，aperture 越小越清晰。读数时让 yaw 靠近零，扫光错开小字和操作峰值。

## ③ 安排衔接、声音与验收

所有动作与声音在 film.js 定时。`OilVideo.lightSequence(beats)` 每拍给整数 frames，在 draw、title、plate 中选一个。入镜拍写 join，wash 是切点每侧秒数，默认 .32，最多各占相邻镜头的一半。light 可指定六位十六进制色。按动作选接法，连续操作可以一直用同一个窗口。

| join | 镜头意图 | 旗舰用法 |
| --- | --- | --- |
| dive | 沿纵深穿过前缘，近点拉长 | 声球进入输入框 |
| pan | 竖向亮边横移，带动视差 | 从描述进入选项 |
| wave | 借斜向光扫揭幕 | 展示第一版 |
| slit | 沿水平缝隙收拢再展开 | 两个页面切换 |
| rack | 焦面散开再回清 | 从数据回到发布键 |
| iris | 收成圆点再打开 | 落版 |
| relay | 保留同一个物件、轨迹和焦面，省去遮片 | 见[连续镜头示例](examples/optical-gallery/film.js)的节点读数 |

### 构图多样性（避免整片「上标题 + 中卡 + 下编号」）

同一支片或同系列多支片应交替使用不同构图，防止镜头趋同：

| 构图 | 布局要点 | 适用拍型 |
| --- | --- | --- |
| 偏置大字 + 小卡 | 左侧大号 `kineticText`（`align: "left"`），右侧偏置 `glassSlot` 实时指标或状态 | 功能亮点、数据结论 |
| 全屏截图出血 | `s.frame({ src, w: s.w, h: s.h, bleed: true, zoom, panY })` 局部微距推扫 | 产品界面细节展示 |
| 双卡对位 | 两张 `glassSlot` 左右或上下错位透视（反向 `yaw`），用 `ambient` 区分对比项 | 前后对比、双端协同 |
| 纯字拍 / 粒子拍 | 仅 `opticalBeat` 或 `s.points` 占据主画幅，不强加玻璃卡片 | 章节开场、核心观点、落版 |
| 居中玻璃卡 | 大占比横/竖卡（横屏高 60–72%），顶部标题留足 `≥ 6%` 安全边距 | 交互演示、核心面板 |

收尾落版静止停留控制在 `≤ 1.2s`，多支同风格作品应交替采用不同落版形态（主物/粒子定格 + 铭牌、大字数据结论、界面状态回扣或品牌落版），避免全部使用相同的纯字落版模板。

relay 也可写 relay:true。绝对时间 s.at 穿过拍界，局部 t 会归零。相机跨拍用 cameraOffset 对齐。按编号和时间独立推导每颗点的位置；用同一规则处理手势、字幕与控件，确保从 300 秒附近回跳仍可逐像素复现。扫光默认使用局部 t，跨拍延续时调整 scan.at 或设 scan:false。

`bgm:{preset:"aurora-pulse",bpm:96,energy:.47,duck:true}` 留出轻触空间。阅读和持续操作显式写 kind:"breath"，短镜头也适用。只给关键结果和落版加 accent:true，尾拍可用 kind:"hold"。旗舰在 6.5 和 12.9 秒各落一次重拍。实录 whoosh 与低击按 atFrame 放置，触键用镜内 sounds。用 --bgm none 单听拟音，混音回解核对 −16 ± 0.5 LUFS、真峰 ≤ −1.5 dBTP。

```sh
export OIL_VIDEO_SFX_CACHE=/tmp/oil-video-sfx-cache
node scripts/render.mjs "$film" --sheet --ratio 9:16 --out "$out/vertical/grid.jpg"
node scripts/render.mjs "$film" --sheet --ratio 16:9 --out "$out/landscape/grid.jpg"
node scripts/render.mjs "$film" --beat 04 --slow 4 --export --out "$out/04/slow.mp4"
node scripts/render.mjs "$film" --export --ratio 9:16 --fps 60 --out "$out/master/final.mp4"
```

看接触表和 check.json，核对标题、玻璃边缘与安全区。用 video_view 直看直听成片，再看 0.25× 慢放，检查字形、遮片、焦面和扫光有无跳变。用 ffprobe 复查流规格。结束后关闭自己启动的服务。
