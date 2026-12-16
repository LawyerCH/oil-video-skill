---
name: oil-video
description: 用 Node 22、Chrome 和 FFmpeg 制作可逐帧复现的产品演示和创意短片。从本地素材审阅、逐拍对照到 60 fps 双画幅导出，默认纯白配蓝色。
---

# Oil Video

先想清观众看完能复述哪个变化。白蓝是起点，品牌、题材和真实素材决定镜头。按需取用工具，允许整镜静止、直接硬切、满版影像或自绘场景。仓库示例见 `examples/relay-white/`。

## 一、采集并编号

先问用户有没有成品图、录屏、品牌包或官网网址。已有输入直接整理。获准后从官网采集缺少的产品状态，仍有空缺再用 AI 生成原创图或视频。记录来源、许可、用途与需要保留的主体范围。参考片只量节奏、画幅比例、运动和声音落点。把获准使用的文件放进项目 `assets/`，成片素材编号 A01 起，审阅参考编号 R01 起。渲染只读本地文件。

可从空目录起步。需要独立引擎副本、起始页面或 SRT 时间轴时，先用 `node scripts/init.mjs /tmp/film --ratio 16:9 --accent '#1763ff'`，有字幕可加 `--srt /tmp/voice.srt`。生成的代码只是脚手架。

## 二、先写导演分镜，打开审阅页

写 `storyboard.md`，让接手的人能据此画出关键帧。每拍讲清入画状态、主角位置和占屏、观众先看哪里、何时触发变化、停在哪一帧、声音与下一拍怎样衔接。可用这样的短段落。

```md
# 第二次曝光
2s · 60 fps · 16:9
## 素材
- A01 [成品](assets/A01.webp) | 自摄 | 最终展示
## 风格
纯白背景，选中态用钴蓝。
## 分镜
### 01 0–2 对焦
A01 居中占画高 75%。前 5 帧由虚入实，图外四角定位。合焦时轻响，余下时间让观众读图。
```

`scripts/storyboard.mjs` 的 `readStoryboard(root)` 读取镜号、时间、素材引用和缺失提示。无需先写 film.js。离线页内嵌图片预览，视频用本地服务查看。打开终端打印的地址确认选料和分镜，结束后关闭服务。

```sh
node scripts/review.mjs /tmp/film --out /tmp/proof/review.html
node scripts/serve.mjs /tmp/film --watch
```

## 三、逐镜编码和快验，最后导出

在 `film.js` 统一编排时间与音效。用 `OilVideo.ratios` 取当前画幅，按真实 W、H 排版。位置、缩放和透明度从时间直接求值。任意顺序调用 draw(t) 都应得到同一帧，避免墙钟、全局随机数和逐帧累加。等素材解码完再取样。

每写完一拍就看连拍，先看入场、触点前后两帧和停稳帧，再看与前后拍的衔接。对照模式上排参考、下排本片，输出目录含 strip.jpg 与 sbs.mp4。

```sh
node scripts/render.mjs /tmp/film --beat 01 --sample-fps 15 --strip --out /tmp/proof/01.jpg
node scripts/render.mjs /tmp/film --beat 01 --compare /tmp/ref.mp4 --ref-range 0..2 --sample-fps 15 --strip --out /tmp/proof/compare01
```

### 白蓝镜头的起点

- 白纸上用墨黑正文，蓝色指示刚发生的变化。开场短句用画高 5–6%，新词先蓝约 0.2 秒再转黑，尾词可以留在原位。长句按实测字宽折行。
- 大主图取画高 60–75%，外角标距图约 1% H，虚焦用 4–6 帧收干净。提示词胶囊可取 36% W × 9.7% H，蓝点直径 7% H，字高 3.5% H。竖屏优先保证可读宽度。1.5% H 的微符号退到内容外侧。
- 运动快起稳停。单向 3D 侧倾时让参考线、光标和组件共用坐标。星座可高速旋入后用约 0.4 秒刹停。附件先在单行框内落位，框向上展开时带着缩略图走。
- 卡组先对齐再扇开。翻页时近侧边长于远侧边，下一张同步接顶。切暗场可让前卡加速倾斜甩出，再接错峰推入与合焦。收尾试三级硬阶梯，每级完全静止，用主帧决定跳变。
- 打字、按下、落槽、翻页在动作触点给清晰短瞬态。用 `tl.tap(role, key, at)` 或 `tl.cue(id, key, at)` 预先登记，让素材的 sync.at 对准触点。轻拨弦可从 `bgm: { preset: "clean-pluck", gain: -2, duck: true }` 起步。给停顿留空气，有旁白用 `--audio /tmp/voice.wav --duck`。

### 按需查用 OilVideo

| 模块 | 可直接调用的入口 |
| --- | --- |
| fit | safeRect、fitRect 先按全帧比例定尺寸再钳到安全区。ratio 为宽高比数值，margin 为单边比例。typeScale(H) 给六档字号，measureWrap(ctx, text, maxWidth, font) 返回行数组 |
| orbit | orbitAngle、orbitPoses(count, u, { w, h, turns, duration, exit }) 返回弧度、位置、速度和曝光弧长。运动段交给 tl.blur 启用一次宿主快门 |
| device | deviceFrame → composerLayout(rect, { attachU, expandU }) 得到 box、thumb、plus、send、text。promptPill 返回胶囊、圆点和字号 |
| deck | heroFrame、cardDeck、darkStageEnter。按返回顺序由后向前画，deckEdge(pose, u) 投影卡面纵线，整张投影完成再虚焦 |
| stepped | onN(state.frameIndex, startFrame, step) 量化中心帧。stepScale(frame, initial, [[at, scale], …]) 按时间升序直接换档 |
| ornaments | microGlyphs(bounds, exclusionRect, opts) 可传多个避让框，ambientDust(w, h, t) 按时间取样 |
| studio / camera | coverCrop、morphRect、stagger、unpack 做裁图和组件展开。studioTilt、pivotPose、shutter 管侧倾、支点和曝光 |
| stage / timeline | timeline(duration, w, h) 编排 beat、focus、blur、tap。mount({ tl, draw, assets, bgm }) 接入画布、预览和 exportAudioPlan() |

### 交付检查

需要离线拟音时设置 `OIL_VIDEO_SFX_CACHE` 指向已准备的 WAV 缓存。把输出放在项目外，各画幅分目录保存检查结果。

```sh
node scripts/render.mjs /tmp/film --sheet --out /tmp/proof/sheet/grid.jpg
node scripts/render.mjs /tmp/film --export --fps 60 --ratio 16:9 --out /tmp/proof/wide/final.mp4
node scripts/render.mjs /tmp/film --export --fps 60 --ratio 9:16 --out /tmp/proof/tall/final.mp4
ffprobe -hide_banner /tmp/proof/wide/final.mp4
```

目检两版画面和 check.json，排查空帧、异常、越界、误遮挡和对比度问题。母带两遍 loudnorm 预留至 −2 dBTP，回解成片检查 audio.encoded，目标 −16 ± 0.5 LUFS、真峰 ≤ −1.5 dBTP。核对声画同步、削波、持续纯音，循环片再检查接缝。修改仓库后运行 npm test。
