[English](README.md) · 中文

<p align="center">
  <img src="./assets/readme/readme-hero-zh.png" width="100%" alt="CH Video：让 AI 写出干净流畅的动效视频——白色画布上把文字、猫咪照片、录音条和山雾胶片连入多模态模型，右侧便签写出它看懂的内容。">
</p>

# CH Video

[![GitHub Stars](https://img.shields.io/github/stars/LawyerCH/ch-video-skill?style=flat-square&color=0b0b0c)](https://github.com/LawyerCH/ch-video-skill/stargazers) [![License: MIT](https://img.shields.io/github/license/LawyerCH/ch-video-skill?style=flat-square&color=0077b6)](LICENSE) [![Version](https://img.shields.io/badge/version-1.0.1-0b7285?style=flat-square)](skills/ch-video/SKILL.md)

给 Claude Code、Codex、Cursor 及任意兼容 `SKILL.md` 的 AI 助手用的开源动效视频 Skill。说清楚想讲什么，AI 自己写脚本、定画面、排节奏、配声音，最后用 `look` 检查成片。

默认走**中文口播快路**：一次交付三样东西——**成片 `final.mp4`、播客音频 `final.mp3`、独立字幕 `final.srt`**。也可以只用画面、文字和音效；需要时再指定一套内置风格。

**[交付物](#一次交付三样)** · **[内置风格](#内置-4-套风格)** · **[快速开始](#快速开始)** · **[核心能力](#核心能力)** · **[开发规范](DEVELOPMENT.md)** · **[许可与署名](#许可与署名)**

---

## 一次交付三样

`deliver` 默认把同一条时间线一起导出成三件套：

| 产物 | 路径 | 用途 |
| --- | --- | --- |
| 成片 | `out/final.mp4` | 16:9 / 竖屏按需，1080p 或 4K，60 fps，H.264 + AAC |
| 播客音频 | `out/final.mp3` | 整条混音（口播、拟音、配乐），48 kHz 立体声，可直接上传播客平台 |
| 独立字幕 | `out/final.srt` | UTF-8 SRT，时间轴与画面字幕同源；也可单独运行 `subtitles` 导出 |

字幕有两种来源：优先使用工程根目录的 `subtitles.srt`；没有时，从页面里可见的 `[data-oil-subtitle]` 字幕元素按真实 `renderAt(t)` 采样生成。三件套核验（字幕条目数、末条时间、非空音轨、响度）通过后才算交付完成。

口播音频可以是你自己的录音，也可以用百炼 CLI（`bl speech synthesize`，需自行登录并承担调用费用）合成；只用画面时交付 `final.mp4`，有声音时才生成 `final.mp3`。

---

## 内置 4 套风格

在提示词里点名风格即可使用；不指定时由 AI 按题材自由发挥。四套均随仓库以 MIT 许可提供：

### 1. 法典批注（`legal-brief`，已验证）

法典纸页上的红笔批注、横线、边注与印章，适合普法、法律文书指导、政策解读。六种摆法换着用：法条拆解、时限提醒、条款改写、风险清单、政策双纸对照、流程时间轴。

<p align="center">
  <img src="./skills/ch-video/styles/legal-brief/scenes.jpg" width="100%" alt="法典批注风格六个示例场景：法条拆解、时限提醒、劳动合同试用期改写、借条风险清单、育儿补贴双纸对照、医保家庭共济时间轴。">
</p>

### 2. 无边白板（`freeform-canvas`，已验证）

照片、纸条、录音、胶片、便签各用自己的样子贴在白色画布上，一边讲一边添，适合知识解说和产品演示。

<p align="center">
  <img src="./assets/readme/freeform-canvas-zh.gif" width="100%" alt="无边白板预览：白色画布上依次贴出带标签的猫狗照片、撕纸条、光标拖出「不对，这是狗」把 AI 猜猫狗的滑块调准、一万张照片胶片、没见过的新柴犬贴纸和黄色便签，讲清 AI 怎么学会认猫狗。">
</p>

### 3. macOS 风格（`macos-desktop`，已验证）

电脑桌面视角，半透明窗口叠在壁纸上实时呈现界面变化，适合软件演示和职场故事。

<p align="center">
  <img src="./assets/readme/macos-desktop.gif" width="100%" alt="macOS 风格预览：桌面上的照片窗口里点击「增强」按钮，昏暗的城市夜景照片瞬间变为明亮清晰的 AI 夜景增强效果。">
</p>

### 4. iOS 风格（`ios-mobile`，候选）

全屏手机触控界面，用轻点、拖拽、滑动和缩放手势串联界面变化，适合 App 演示、来电与聊天场景和竖屏短片。候选风格使用前请按题材和画幅试拍。

<p align="center">
  <img src="./assets/readme/ios-mobile.gif" width="100%" alt="iOS 风格预览：手机屏幕弹出第 3 次陌生号码来电，手指按住滑块交给 AI 接听，绿色通话画面里自动回复快递对话。">
</p>

---

## 快速开始

### 1. 安装

```bash
npx skills add LawyerCH/ch-video-skill
```

Windows PowerShell 用 `npx.cmd skills add LawyerCH/ch-video-skill`。

<details>
<summary>手动安装</summary>

克隆本仓库后，把 `skills/ch-video` 整个目录复制到 AI 助手的 Skill 目录即可，不需要拆包。

</details>

### 2. 发一句话试一试

- **普法口播（法典批注）：**
  ```text
  用 CH Video 的法典批注风格，做一条 25 秒普法口播短片，讲清《民法典》第 587 条定金罚则，交付成片、MP3 和 SRT。
  ```
- **AI 科普（无边白板）：**
  ```text
  用 CH Video 的无边白板风格，做一条 15 秒的 AI 科普短片，用照片、纸条、胶片和便签讲清楚 AI 是怎么学会分辨猫和狗的。
  ```
- **软件演示（macOS 风格）：**
  ```text
  用 CH Video 的 macOS 风格，用这几张截图做一条 15 秒的功能演示，保留真实界面原貌。
  ```
- **手机演示（iOS 风格）：**
  ```text
  用 CH Video 的 iOS 风格，做一条 12 秒的手机场景短片，演示滑动让 AI 代接陌生来电并自动回复快递。
  ```

### 运行环境

需要 **Node.js 22+**、**Chrome / Chromium**、**FFmpeg** 和 **ffprobe**（校验自建风格另需 **Ruby** 与 YAML）。口播合成可选百炼 CLI（`bl`），不合成、使用自己的录音则不需要。已在 macOS 和 Windows 11 验证出片，Linux 待实机验证。详见[运行环境与依赖](skills/ch-video/README.md#兼容性与依赖)。

---

## 核心能力

1. **口播快路与三件套交付。** 默认中文口播讲清一件事：口播稿 → 口播音轨 → 逐句时间轴 → 画面与字幕同源 → `deliver` 同时产出 `final.mp4`、`final.mp3`、`final.srt`。
2. **让变化自然发生。** 元素按速度曲线有快有慢地运动，不生硬弹出，也不机械匀速；同一个元素可以一镜到底衔接下一镜。
3. **光标真的会动手操作。** 在无边白板、macOS 等带光标的风格里，光标能叼走、甩开、点按，被碰到的元素会跟着动。
4. **自动视频评审。** `look` 自动排查小字、字幕停留过短、声音错位和画面问题，并给出可疑帧与对比；改完再查一次，也可以直接检查现成的 mp4。
5. **版面先给字幕留位。** 底部 1/4（75%–100% 高度）只放背景和可被遮住的氛围元素，保证口播字幕和手机观看都读得清。
6. **素材、抠图与画布。** 内置免联网 CC0 音效、配乐与壁纸；照片自动抠图、撕纸/贴纸等效果；网页抓拍；先在脚本画布上核对结构再渲染。
7. **可扩展风格。** 支持导入自己有权使用的参考视频学习配色与节奏，或按风格协议自建专属风格包。

---

## 开发与贡献

CH Video 的仓库结构、版本规则、编码约定、测试清单、文档规范与许可合规要求见 **[开发规范](DEVELOPMENT.md)**。

- Skill 入口：[skills/ch-video/SKILL.md](skills/ch-video/SKILL.md)
- 口播快路：[skills/ch-video/references/voiceover.md](skills/ch-video/references/voiceover.md)
- 网页动画引擎：[skills/ch-video/references/api-cheatsheet.md](skills/ch-video/references/api-cheatsheet.md)
- 风格协议：[skills/ch-video/references/style-spec.md](skills/ch-video/references/style-spec.md)
- 排障与底层命令：[skills/ch-video/references/troubleshooting.md](skills/ch-video/references/troubleshooting.md)

---

## 许可与署名

- 源码、文档与原创壁纸：[MIT 许可](LICENSE)。本项目基于 [Oil Video](https://github.com/oil-oil/oil-video)（MIT，Copyright (c) 2026 oil-oil）改造，原始版权声明与许可保留；CH Video 的修改见 [NOTICE](NOTICE.md)。
- 内置音效、配乐（CC0 1.0）与图标声明：[第三方许可清单](skills/ch-video/kit/THIRD_PARTY_LICENSES.md)
- 无边白板随包字体子集（SIL OFL 1.1——思源黑体、思源宋体、按要求改名后的 IBM Plex Mono 子集、Instrument Serif 斜体）：[字体说明](skills/ch-video/styles/freeform-canvas/fonts/README.md)
- 顶部横图与 iOS 风格 `scenes.jpg` 猫咪照片：[*Cat in Efremov, Russia1*](https://commons.wikimedia.org/wiki/File:Cat_in_Efremov,_Russia1.jpg) by Юрий Д.К.（[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)，已裁切）
- iOS 风格 `scenes.jpg` 小狗照片：[*Dog in Wae Rebo village, Flores Island, Indonesia, 20250824 0720 2989*](https://commons.wikimedia.org/wiki/File:Dog_in_Wae_Rebo_village,_Flores_Island,_Indonesia,_20250824_0720_2989.jpg) by Jakub Hałun（[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)，已裁切）
- macOS 风格 `scenes.jpg` 照片：
  - [*Porto Alegre - Brazil Landscape-Night*](https://commons.wikimedia.org/wiki/File:Porto_Alegre_-_Brazil_Landscape-Night.jpg) by Felipe Valduga（[CC BY 2.0](https://creativecommons.org/licenses/by/2.0/)，已裁切、调色，并抹掉一块广告屏）
  - [*Latte art at Balzac's*](https://commons.wikimedia.org/wiki/File:Latte_art_at_Balzac%27s.jpg) by Linda N.（[CC BY 2.0](https://creativecommons.org/licenses/by/2.0/)，已裁切）
  - [*Pre-roasted Coffee Beans (11516809276)*](https://commons.wikimedia.org/wiki/File:Pre-roasted_Coffee_Beans_(11516809276).jpg) by Paul Galow（[CC BY 2.0](https://creativecommons.org/licenses/by/2.0/)，已裁切）
  - [*Madagascar’s southwestern coast along the Mozambique Channel*](https://images.nasa.gov/details/iss075e0085243) by NASA / Jessica Meir（`iss075e0085243`，NASA 公开素材，不代表 NASA 认可本产品）
- 各风格完整样片照片清单（含 CC0 与公有领域素材）：[无边白板](skills/ch-video/styles/freeform-canvas/CREDITS.md) · [macOS 风格](skills/ch-video/styles/macos-desktop/CREDITS.md) · [iOS 风格](skills/ch-video/styles/ios-mobile/CREDITS.md) · [法典批注](skills/ch-video/styles/legal-brief/CREDITS.md)
- 商标说明：macOS、iOS、Windows 仅用来说明画面对应的界面风格，CH Video 与 Apple、Microsoft 无关。
