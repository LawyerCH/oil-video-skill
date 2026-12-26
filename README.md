[English](README.en.md) · 中文

<p align="center">
  <img src="./assets/readme/readme-hero-zh.png" width="100%" alt="CH Video：AI 编写的动效视频，白色画布上把文字、照片、录音条和胶片连入多模态模型。">
</p>

# CH Video

[![GitHub Stars](https://img.shields.io/github/stars/LawyerCH/ch-video-skill?style=flat-square&color=0b0b0c)](https://github.com/LawyerCH/ch-video-skill/stargazers) [![License: MIT](https://img.shields.io/github/license/LawyerCH/ch-video-skill?style=flat-square&color=0077b6)](LICENSE) [![Version](https://img.shields.io/badge/version-1.0.1-0b7285?style=flat-square)](skills/ch-video/SKILL.md)

给 Claude Code、Codex、Cursor 等支持 `SKILL.md` 的 AI 助手用的开源动效视频 Skill。说清楚想讲什么，AI 自己写脚本、做画面、配声音，再用 `look` 检查成片。

默认中文口播，一次交付三样：成片 **`out/final.mp4`**、播客音频 **`out/final.mp3`**、独立字幕 **`out/final.srt`**。也可以只做画面、文字和音效，或指定一套内置风格。

## 快速开始

```bash
npx skills add LawyerCH/ch-video-skill
```

Windows PowerShell 用 `npx.cmd skills add LawyerCH/ch-video-skill`。也可以把 `skills/ch-video` 整个目录放进 AI 助手的 Skill 目录。

然后发一句话：

- 普法口播：用 CH Video 的法典批注风格，做一条 25 秒普法口播短片，讲清《民法典》第 587 条定金罚则，交付成片、MP3 和 SRT。
- AI 科普：用 CH Video 的无边白板风格，做一条 15 秒科普短片，用照片、纸条、胶片和便签讲清 AI 怎么学会分辨猫和狗。
- 软件演示：用 CH Video 的 macOS 风格，用这几张截图做一条 15 秒功能演示，保留真实界面原貌。
- 手机演示：用 CH Video 的 iOS 风格，做一条 12 秒手机短片，演示滑动让 AI 代接陌生来电。

需要 **Node.js 22+**、**Chrome / Chromium**、**FFmpeg** 和 **ffprobe**（校验自建风格另需 Ruby 与 YAML）。口播可选百炼 CLI（`bl speech synthesize`，需自行登录并承担费用），也可以用自己的录音。已在 macOS 和 Windows 11 验证出片，Linux 待验证。详见 [Skill 说明](skills/ch-video/README.md)。

## 内置风格（4 套）

**法典批注（`legal-brief`，已校验）**：普法、法律文书指点、政策解读。六种摆法换着用：法条拆解、时限提醒、条款改写、风险清单、政策双纸对照、流程时间轴。

<p align="center">
  <img src="./skills/ch-video/styles/legal-brief/scenes.jpg" width="100%" alt="法典批注风格六个示例场景。">
</p>

**无边白板（`freeform-canvas`，已校验）**：照片、纸条、录音、胶片、便签贴着讲，适合知识解说和产品演示。

<p align="center">
  <img src="./assets/readme/freeform-canvas-zh.gif" width="100%" alt="无边白板风格预览。">
</p>

**macOS 风格（`macos-desktop`，已校验）**：从电脑桌面看窗口和界面变化，适合软件演示和职场故事。

<p align="center">
  <img src="./assets/readme/macos-desktop.gif" width="100%" alt="macOS 风格预览。">
</p>

**iOS 风格（`ios-mobile`，候选）**：手机触控界面演示，适合 App 场景和竖屏短片。

<p align="center">
  <img src="./assets/readme/ios-mobile.gif" width="100%" alt="iOS 风格预览。">
</p>

## 三件套与能力

- **字幕**：优先用工程根目录的 `subtitles.srt`，没有时从画面里的 `[data-oil-subtitle]` 采样；也可单独运行 `subtitles` 导出。
- **口播**：自己的录音或百炼 TTS；口播音轨、拟音与配乐一起混进 `final.mp3`（48 kHz 立体声）。纯画面不生成 MP3。
- **能力**：自然运动、光标真实操作界面、`look` 自动评审、底部 1/4 字幕安全区、素材抓拍与抠图、三件套交付核验、支持自建和学习参考风格。

## 开发与文档

仓库结构、版本规则、编码约定与发布检查见 **[开发规范](DEVELOPMENT.md)**。

入口：[SKILL.md](skills/ch-video/SKILL.md) · [口播快路](skills/ch-video/references/voiceover.md) · [动画 API](skills/ch-video/references/api-cheatsheet.md) · [风格协议](skills/ch-video/references/style-spec.md) · [排障](skills/ch-video/references/troubleshooting.md)

## 许可与署名

源码与文档以 [MIT](LICENSE) 发布，基于 [Oil Video](https://github.com/oil-oil/oil-video) 改造，原始版权保留，修改见 [NOTICE](NOTICE.md)。第三方素材、字体与照片署名见 [第三方清单](skills/ch-video/kit/THIRD_PARTY_LICENSES.md) 与各风格 `CREDITS.md`。macOS、iOS 仅指界面风格，与 Apple 无关。
