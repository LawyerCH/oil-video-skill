# CH Video

做视频用的 Skill 与工具箱。说清想讲什么，AI 自己写脚本、定画面、配声音，做完用 `look` 查错并交付成片。

默认中文口播，`deliver` 一次交付三样：**成片 `out/final.mp4`、播客音频 `out/final.mp3`、独立字幕 `out/final.srt`**。也可以只做画面、文字和音效，或套用内置风格（法律人风格、无边白板、macOS、iOS）。

## 安装

```bash
npx skills add LawyerCH/ch-video-skill
```

Windows PowerShell 用 `npx.cmd skills add LawyerCH/ch-video-skill`。也可以把整个 `ch-video` 目录放进 AI 助手的 Skill 目录。更新时整包替换；自建风格放在 `~/.oil-video/styles/`，不会受影响。

## 使用

从 [SKILL.md](SKILL.md) 开始。做动画时用 `try` 试一段、`cues` 排声音、`deliver` 出三件套，`look` 查画面和声音。口播见 [voiceover.md](references/voiceover.md)，风格与参考片学习见 [style-spec.md](references/style-spec.md) 和 [replication.md](references/replication.md)，底层命令见 [troubleshooting.md](references/troubleshooting.md)。

- `deliver` 输出 `out/final.mp4`、有声音时的 `out/final.mp3` 与 `out/final.srt`。字幕优先取工程根目录 `subtitles.srt`，否则从页面可见的 `[data-oil-subtitle]` 实时采样；单独导出用 `node kit/ch.mjs subtitles <工程目录>`。
- 兼容名保留：`~/.oil-video/`、`/__kit__/oil-runtime.js`、`OIL_*` 环境变量、风格协议的 `base_skill: oil-video-v2`。
- `blocking` 与必需核验决定退出码，`advisory` 只是建议。草稿会明确标识，24 fps 可正式交付；旧版在再次交付时自动收进 `versions/`。

## 依赖与配置

需要 Node.js 22+、Chrome 或 Chromium、`ffmpeg`、`ffprobe`（校验自建风格另需 Ruby 与 YAML）。口播可用自己的录音，或百炼 CLI `bl speech synthesize`（自行登录并承担费用）。已在 macOS 和 Windows 11 验证，Linux 待验证；照片抠图三平台可用，视频抠像仅 macOS 14+。

可选环境变量 `PEXELS_API_KEY`、`PIXABAY_API_KEY` 用于外部图库；不配置也能用内置 CC0 音效、曲库、网页抓拍与开源公版素材。抓网页、下载素材和首次抠图模型需联网。

## 许可与边界

CH Video 原创部分采用 [CH Video 非商业许可证 1.0](LICENSE)：非商业免费，**商业使用须事先取得授权**（GitHub @LawyerCH）。基于 Oil Video 的上游部分仍为 [MIT](OIL-VIDEO-LICENSE.txt)，详见 [NOTICE](NOTICE.md)、[第三方清单](kit/THIRD_PARTY_LICENSES.md) 与根目录 [开发规范](../../DEVELOPMENT.md)。

用于普法、政策解读、法律文书指点、产品片与科普等动态短片；不用于静态海报或普通网页开发。成片与素材只写进你指定的工程目录，不上传给 CH Video；AI 助手会读取文案与画面，使用第三方 TTS 时文案会发给对应服务。普法、政策内容请按官方现行文本复核。
