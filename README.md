# Oil Video

[![Website](https://img.shields.io/badge/website-video.oiloil.org-00a8dd?style=flat-square)](https://video.oiloil.org) [![skills.sh](https://img.shields.io/badge/skills.sh-install-0b0e14?style=flat-square)](https://www.skills.sh/oil-oil/oil-video/oil-video) [![License: MIT](https://img.shields.io/badge/license-MIT-526071?style=flat-square)](LICENSE)

**让 AI 用代码做超有设计感的动画效果。** 装上 Oil Video 后，直接用自然语言跟 Claude Code、Cursor、Codex、Antigravity 等 Agent 对话，就能做出 60fps 产品宣传片、交互演示与带克制拟音的成品视频。

**[访问官网 video.oiloil.org →](https://video.oiloil.org)** · **[快速开始](#快速开始)** · **[效果展示](#效果展示)**

<p align="center">
  <a href="https://video.oiloil.org"><img src="./assets/readme/hero.webp" width="100%" alt="Oil Video · Piko：让 AI 用代码做超有设计感的动画效果"></a>
</p>

---

## 快速开始

### 1. 安装 Skill

```bash
npx skills add oil-oil/oil-video
```

或者直接发给支持安装 Skill 的 Agent：

```text
请帮我安装 oil-video：运行 npx skills add oil-oil/oil-video
```

<details>
<summary>按宿主安装（Claude Code / Cursor / Codex / Antigravity）</summary>

```bash
npx skills add oil-oil/oil-video -a claude-code
npx skills add oil-oil/oil-video -a cursor
npx skills add oil-oil/oil-video -a codex
```

其他兼容 `SKILL.md` 的 Agent 可直接克隆本仓库放到对应的 Skills 目录。

</details>

### 2. 直接告诉 AI 你想拍什么

- **做一条产品介绍片：**
  ```text
  用 oil-video 给我的产品做一条 15 秒横屏介绍动画，先出分镜给我确认，再导出 60fps 成片。
  ```
- **按品牌色做竖屏演示：**
  ```text
  用 oil-video 做一条 9:16 竖屏功能演示，主色换成 #5431BA，把这几张产品截图放进镜头里做对比。
  ```
- **跟着配音节奏对拍：**
  ```text
  用 oil-video 按这段配音和字幕节奏，做一条干脆利落的 Piko 风格演示短片。
  ```

---

## 效果展示

<p align="center">
  <a href="https://video.oiloil.org"><img src="./assets/readme/piko-demo.gif" width="100%" alt="Piko 动效高光演示"></a><br>
  <sub>动效精华预览 · <a href="https://video.oiloil.org">前往 video.oiloil.org 观看完整 39 秒 60 fps 有声实时体验 →</a></sub>
</p>

<p align="center">
  <a href="https://video.oiloil.org"><img src="./assets/readme/piko-frames.webp" width="100%" alt="Piko 实渲四宫格"></a>
</p>

- **先看分镜再开拍**：正式生成前先给你看每拍画面、节奏与素材清单，确认满意再动手。
- **真实素材入画**：优先接入你的品牌图标、真实产品界面截图与分层图，告别廉价占位图。
- **风格统一、自由换色**：默认 **Piko** 风格（亮白无影棚、1px 工程虚线、3D 微距运镜与干脆动效），全片支持按品牌色一键换色，适配 16:9 横屏、9:16 / 3:4 竖屏与 1:1 方形。
- **自带拟音，成片直出**：自动配齐克制干脆的交互拟音并导出 60fps 成品视频，无需二次剪辑。

---

## 运行前提与开源许可

- 本机需具备 **Node.js 22+**、**Chrome / Chromium** 与 **FFmpeg**（全程由 AI 自动调用完成预览与导出，无需手动敲渲染命令）。
- 代码采用 [MIT License](LICENSE) 开源；音效与内置示例来源见 [SOURCES.md](SOURCES.md)。
