[English](README.md) · 中文

<p align="center">
  <img src="./assets/readme/readme-hero-zh.png" width="100%" alt="Oil Video：让 AI 写出干净流畅的动效视频——白色画布上把文字、猫咪照片、录音条和山雾胶片连入多模态模型，右侧便签写出它看懂的内容。">
</p>

<p align="center">
  <a href="https://video.oiloil.org">▶ 看 40 秒介绍</a>
</p>

# Oil Video

[![GitHub Stars](https://img.shields.io/github/stars/oil-oil/oil-video?style=flat-square&color=0b0b0c)](https://github.com/oil-oil/oil-video/stargazers) [![License: MIT](https://img.shields.io/github/license/oil-oil/oil-video?style=flat-square&color=0077b6)](LICENSE) [![官网](https://img.shields.io/badge/官网-video.oiloil.org-00c4ff?style=flat-square)](https://video.oiloil.org)

给 Claude Code、Codex、Cursor 及任意兼容 `SKILL.md` 的 AI 助手用的开源动效视频 Skill。发一句需求、选一套风格，就能生成带配乐和动效的宣传片、产品演示和知识解说视频。免费版自带 **3 套风格**（MIT 许可可商用）；**Pro** 含全部 **6 套官方风格**（另加 **Notion 风格**、**复古 Windows 风格**、**彩色 3D** 及后续更新）与口播自动配画面、字幕。

**[免费风格](#免费版自带-3-套风格)** · **[快速开始](#快速开始)** · **[核心能力](#核心能力)** · **[免费版与 Pro](#免费版与-pro)** · **[官网](https://video.oiloil.org)**

---

## 免费版自带 3 套风格

在提示词里写上风格名即可使用；不指定风格时，AI 助手也能自由发挥。免费版自带 **3 套风格**（MIT 许可可商用）：

### 1. 无边白板（`freeform-canvas`）

真实的物件和照片贴在白色画布上，配数字、曲线和连线讲清关系，适合知识解说和产品演示。

<p align="center">
  <img src="./assets/readme/freeform-canvas.gif" width="100%" alt="无边白板预览：画布上贴出咖啡杯、小床和盆栽照片，用时间轴、衰减曲线、数字标注和红绿连线依次讲清咖啡代谢与养花问题。">
</p>

### 2. macOS 风格（`macos-desktop`）

电脑桌面视角，半透明窗口叠在壁纸上实时呈现界面变化，适合软件演示和职场故事。

<p align="center">
  <img src="./assets/readme/macos-desktop-zh.gif" width="100%" alt="电脑桌面上不断弹出修改意见，海报连改八版后，最后还是用回了第一版夜跑海报。">
</p>

### 3. iOS 风格（`ios-mobile`）

全屏手机触控界面，用轻点、拖拽、滑动和缩放手势串联界面变化，适合 App 演示、来电与聊天场景和竖屏短片。

<p align="center">
  <img src="./assets/readme/ios-mobile.gif" width="100%" alt="iOS 风格预览：手机屏幕弹出第 3 次陌生号码来电，手指按住滑块交给 AI 接听，绿色通话画面里自动回复快递对话。">
</p>

---

## 快速开始

### 1. 安装

```bash
npx skills add oil-oil/oil-video
```

自动装好 Skill 和免费版 3 套风格。

<details>
<summary>手动安装</summary>

克隆本仓库后，把仓库里的 Skill 目录复制到 AI 助手的 Skill 目录即可。

</details>

### 2. 发一句话试一试

- **知识解说（无边白板）：**
  ```text
  用 Oil Video 的无边白板风格，做一条 15 秒的知识解说，用时间轴和曲线讲清楚下午喝咖啡为什么会影响晚上睡觉。
  ```
- **软件演示（macOS 风格）：**
  ```text
  用 Oil Video 的 macOS 风格，用这几张截图做一条 15 秒的功能演示，保留真实界面原貌。
  ```
- **手机演示（iOS 风格）：**
  ```text
  用 Oil Video 的 iOS 风格，做一条 12 秒的手机场景短片，演示滑动让 AI 代接陌生来电并自动回复快递。
  ```

### 运行环境

需要 **Node.js**、**Chrome / Chromium**、**FFmpeg** 和 **ffprobe**（校验自建风格还需 **Ruby**）。目前已在 macOS 验证，Linux 与 Windows 尚未实机验证。详见[运行环境与依赖](skills/oil-video/README.md#兼容性与依赖)。

---

## 核心能力

1. **让变化自然发生。** 元素按速度曲线有快有慢地运动，不生硬弹出，也不机械匀速。
2. **同元素一镜到底转场。** 上一镜的元素直接衔接为下一镜主角，不黑屏、不硬切。
3. **镜头对齐口播（Pro）。** 说到哪个关键词，镜头、画面和字幕就在那一刻精准到位，支持按句局部重做。
4. **自动进行视频评审。** 做完自动排查小字、字幕过快和声音错位，改好再交付，也能检查已有视频。

包内自带可商用音效、配乐（CC0 1.0，无需署名）和原创壁纸；支持导入自己有权使用的参考视频提取配色和节奏，也支持自建风格。

---

## 免费版与 Pro

| 内容 | 免费版（MIT） | Pro |
| --- | :---: | :---: |
| 宣传片、产品演示与知识解说视频 + 内置可商用音效、配乐与壁纸 | ✓ | ✓ |
| 自动进行视频评审：找出并修正小字、字幕停留太短和声音错位 | ✓ | ✓ |
| 导入自己有权使用的参考视频提取配色和节奏，或自建专属风格 | ✓ | ✓ |
| 商用许可（代码与导出视频） | ✓ | ✓（导出视频） |
| 官方视频风格（在提示词里指定风格名即可使用） | **3 套**（无边白板、macOS 风格、iOS 风格） | **全部 6 套**（另加 Notion 风格、复古 Windows 风格、彩色 3D + 后续更新） |
| **口播自动配画面与字幕：** 导入剪好的口播视频或纯音频，按字同步配图、加字幕和人像同屏排版，支持按句局部重做 | | ✓ |

> **口播说明（Pro）：** 使用前请先剪掉口误和多余气口（暂不自动粗剪）。所有音视频文件只在本机处理，听写文字仅交由你自己配置的 AI 模型使用；目前已在 macOS 中文口播场景验证。

**Pro 价格：** **¥99 一次买断**（无续费），**即将开放购买**，详见 **[video.oiloil.org](https://video.oiloil.org)**。

---

## 许可与署名

- 源码与原创壁纸：[MIT 许可](LICENSE)
- 内置音效、配乐（CC0 1.0，无需署名）与图标声明：[第三方许可清单](skills/oil-video/kit/THIRD_PARTY_LICENSES.md)
- 顶部横图含猫咪照片：[*Cat in Efremov, Russia1*](https://commons.wikimedia.org/wiki/File:Cat_in_Efremov,_Russia1.jpg) by Юрий Д.К.（[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)，已裁切）
- macOS 风格预览图含城市夜景照片：*Porto Alegre - Brazil Landscape-Night* by Felipe Valduga（[CC BY 2.0](https://creativecommons.org/licenses/by/2.0/)，已裁切调色）
- 商标说明：macOS、iOS、Windows、Notion 仅用来说明画面对应的界面风格，Oil Video 与 Apple、Microsoft、Notion 无关。
- 官网：[video.oiloil.org](https://video.oiloil.org)
