# CH Video

做视频用的 Skill 与工具箱。说清想讲什么，AI 自己写脚本、定画面、排节奏、配声音；做完用 `look` 看片、听声音、查错，再交付成片。也可以只检查任意一条现成的 mp4。

默认走中文口播快路：`deliver` 一次交付三样东西——**成片 `out/final.mp4`、播客音频 `out/final.mp3`、独立字幕 `out/final.srt`**。不选风格也能用；需要时再套内置风格（无边白板、macOS 风格、iOS 风格、法典批注），或自建、学习外部参考视频。

## 交付与兼容入口

- 在任意目录调用安装包的 `kit/ch.mjs`。旧 `style-spec.mjs`、`audio-kit.mjs`、`dom-render.mjs` 分别迁移到 `node kit/ch.mjs style`、`audio`、`render`，其余常用脚本去掉扩展名作为子命令。浏览器引用 `/__kit__/oil-runtime.js`。
- 三件套：`deliver` 输出 `out/final.mp4`、`out/final.mp3`（有声音时）与 `out/final.srt`。字幕优先取工程根目录 `subtitles.srt`，否则从页面可见的 `[data-oil-subtitle]` 实时采样；单出字幕用 `node kit/ch.mjs subtitles <工程目录>`。
- `blocking` 和必需核验缺失决定退出码。静态讲解、停顿、节奏与风格建议见 `advisory`，无需改动即可导出。草稿显式标识，24 fps 可正式交付。如何登记留白、核验主体变化和处理旧报告见[排障](references/troubleshooting.md)。
- 口播模式不自动抬高弱拟音，短音效上限 −24 dBFS，可不配拟音。
- 草片与正式版以画面时长为准，`--vo` 要求非静音口播。包络无法定位时按 `voice-unverified` 回听。再次交付时，上一版自动收进 `versions/`。外部预混单独传 `--premix`。
- 发行许可见 [MIT 正文](LICENSE)、[上游说明](NOTICE.md) 与[第三方清单](kit/THIRD_PARTY_LICENSES.md)。

## 安装与更新

整个包是一个目录，原样放进宿主的 Skill 目录即可，不用拆开。带风格的版本把风格放在 `styles/`，用浏览器打开里面的 `catalog.html` 可以看图挑选。

```bash
npx skills add LawyerCH/ch-video-skill
```

Windows 的 PowerShell 里，装好 Node.js 22+ 和 Git 后运行 `npx.cmd skills add LawyerCH/ch-video-skill`。

更新时整包替换。自建风格放在 `~/.oil-video/styles/`，不在包内，更新不会碰到。开发机只在仓库内修改、测试和发版，不另行安装本机副本；流程见[开发规范](../../DEVELOPMENT.md)。

## 兼容性与依赖

- 出片需要 Node.js 22+、Chrome 或 Chromium、`ffmpeg` 和 `ffprobe`。只有校验扩展风格才需要 Ruby 和 YAML。
- 中文口播默认可用百炼 CLI（`bl speech synthesize`，需要自行登录并承担调用费用）合成音轨；也可以直接使用自己的录音，或做纯画面短片。
- Windows 11 也能用自带的 Edge。PowerShell 拦下 `npx` 时可用 `npx.cmd`。FFmpeg 解压后，在同一窗口运行 `$env:Path = "C:\工具\ffmpeg\bin;$env:Path"`，把目录换成实际路径。
- 已在 macOS 和 Windows 11 验证出片。照片三个系统都能自动抠，视频抠像只有 macOS 14 以上能用。Windows 需手动核对画面文字和人脸裁切。Linux 待实机验证。
- **内置免联网资产**：21 条 CC0 1.0 真实物理 Foley 实录、6 首实听精选 CC0 商业乐曲；网页抓拍与免 Key 开源素材检索（Wikimedia / NASA / Archive / Freesound CC0）按需联网。

## 配置

- `--style` 写风格名或目录，查找顺序见[风格协议](references/style-spec.md)。内置四套风格均随包提供。
- **可选外部素材密钥**：若需接入 Pexels / Pixabay 高清图库与视频库，设置环境变量 `PEXELS_API_KEY` 或 `PIXABAY_API_KEY`；不配置亦可免 Key 使用内置实录、曲库、高清网页抓拍与开源公版通道。
- 少数内部名称沿用旧前缀以保持兼容：`~/.oil-video/`、`/__kit__/oil-runtime.js`、`OIL_*` 环境变量、风格协议里的 `base_skill: oil-video-v2`。

## 使用

从 [SKILL.md](SKILL.md) 开始。检查成片用 `look`。用自带引擎做动画时，`try` 试一段或出粗片，`cues` 排声音，`deliver` 出成片三件套。

每个画幅各用一个项目目录。专项调试见[底层命令](references/troubleshooting.md)。口播制作见[口播快路](references/voiceover.md)，风格包与参考片学习见[风格协议](references/style-spec.md)和[学习流程](references/replication.md)。

## 许可与上游说明

CH Video 以 MIT 许可发布。它基于 [Oil Video](https://github.com/oil-oil/oil-video)（MIT，Copyright (c) 2026 oil-oil）改造，原始版权与许可声明保留；改名、中文口播快路、三件套交付、法典批注风格等修改见 [NOTICE](NOTICE.md)。完整许可与第三方素材、字体、照片署名见根目录 [LICENSE](../../LICENSE)、[NOTICE](../../NOTICE.md) 与本目录 [THIRD_PARTY_LICENSES.md](kit/THIRD_PARTY_LICENSES.md)。

## 适用边界与数据权限

- **适用范围**：普法与政策解读、法律文书指点、产品发布片、口播补充镜头、原理科普、外部视频无源码学习复刻与跨题材风格复用；不用于静态图文海报、传统 PPT 演示稿或普通网页业务开发。
- **写到哪里**：渲染、审片页、字幕与日志写进你指定的工程目录 `<PROJ>`，不改原始视频、录音和别的代码仓库。工程之外只用 `~/.oil-video/`，放自建风格、抠图和听写用的模型。
- **谁会看到内容**：工程和素材不会传给 CH Video，渲染、抠图和听写都在你的电脑上做。你用的 AI 会读文案和口播的文字稿，检查画面时会看截图，能看视频的 AI 还可能打开原片，这些内容会交给它背后的模型；使用百炼等第三方 TTS 时，文案会发给对应服务。
- **要联网的地方**：搜图和下载素材、第一次自动抠图下载模型、抓网页，以及你主动调用的第三方 TTS/模型服务。
- **发布前**：核对 `CREDITS.md` 和外部素材的授权。标了 `layer: "product"` 的真实截图与录屏保持原貌，不会被风格改动。普法、政策类文案须按现行官方文本复核，示例数字与条款须标清来源。
