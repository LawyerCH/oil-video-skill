# Oil Video

[![Website](https://img.shields.io/badge/website-video.oiloil.org-00a8dd?style=flat-square)](https://video.oiloil.org) [![skills.sh](https://img.shields.io/badge/skills.sh-install-0b0e14?style=flat-square)](https://www.skills.sh/oil-oil/oil-video/oil-video) [![License: MIT](https://img.shields.io/badge/license-MIT-526071?style=flat-square)](LICENSE)

**让 AI 用代码做超有设计感的动画效果。** 基于确定性 JavaScript 时间轴与 WebGL2 / Canvas2D 引擎，以 **Piko** 为默认视觉风格，让 Claude Code、Cursor、Codex、Antigravity 等 Agent 直接写出可复现的 60 fps 产品片、交互演绎与立体声拟音视频——无 npm 运行依赖，无需打包。

**[访问官网 video.oiloil.org →](https://video.oiloil.org)** · **[快速安装](#快速安装)** · **[Piko 效果与工作流](#piko-效果与核心能力)** · **[常用命令](#常用命令)** · **[本地验证](#本地验证)**

<p align="center">
  <a href="https://video.oiloil.org"><img src="./assets/readme/hero.webp" width="100%" alt="Oil Video · Piko：让 AI 用代码做超有设计感的动画效果，展示无底板场记板标志、1px 工程虚线与水湖蓝角点，以及三张真实 1080p 60fps Piko 动效截帧"></a>
</p>

---

## 快速安装

### 1. 安装 Skill

```bash
npx skills add oil-oil/oil-video
```

或者把这句话直接发给支持安装 Skill 的 Agent：

```text
请帮我安装 oil-video：运行 npx skills add oil-oil/oil-video
```

<details>
<summary>按宿主安装（Claude Code / Cursor / Codex / Antigravity）或手动安装</summary>

- **安装到指定宿主**（加 `-g` 为全局安装，默认项目级）：
  ```bash
  npx skills add oil-oil/oil-video -a claude-code
  npx skills add oil-oil/oil-video -a cursor
  npx skills add oil-oil/oil-video -a codex
  ```
- **Antigravity / 任意兼容 `SKILL.md` 的 Agent**：克隆本仓库，将仓库目录链接或复制到对应宿主的 Skills 目录（例如 `~/.claude/skills/oil-video`、`.cursor/skills/oil-video` 或 `~/.gemini/config/skills/oil-video`）。

</details>

### 2. 发一条提示词开始做片

- **软件 / AI 产品介绍片（默认 16:9 Piko 风格）：**
  ```text
  用 oil-video 给我的产品做一条 15 秒 16:9 的 Piko 风格介绍动画。先写分镜 storyboard.md 和素材清单给我确认，再生成代码并导出 60fps 成片。
  ```
- **竖屏功能演示（9:16 + 自定义品牌色）：**
  ```text
  用 oil-video 做一条 9:16 竖屏交互演示，把主高亮色换成 #5431BA，把这三张产品截图放进镜头里做拉帘对比。
  ```
- **配合字幕节奏对拍：**
  ```text
  用 oil-video 按这份 voice.srt 的时码生成 Piko 分镜草稿和审阅页，确认节奏后再合成动画和拟音。
  ```

---

## Piko 效果与核心能力

<p align="center">
  <a href="https://video.oiloil.org"><img src="./assets/readme/piko-demo.gif" width="100%" alt="Piko 动效高光演示：3D 侧倾与双色版画扇形卡、24 列对角像素洗、交叉连线点击解缠、100 格像素导出进度与代码高亮逐行打字"></a><br>
  <sub>动效精华预览 · <a href="https://video.oiloil.org">前往 video.oiloil.org 观看完整 39 秒 60 fps 有声实时体验 →</a></sub>
</p>

<p align="center">
  <a href="https://video.oiloil.org"><img src="./assets/readme/piko-frames.webp" width="100%" alt="Piko 真实引擎直出四宫格：01 纯白无影棚与双色版画，02 真实产品截图与分屏对比，03 交互状态演进与连线解缠，04 代码高亮与工程虚线坐标"></a>
</p>

**Piko** 是 Oil Video 的默认风格：高明度纯白无影棚展台、贯穿画面的 `1px` 工程虚线与水湖蓝（`#00C4FF`）角点、轻阴影白窗与炭黑代码面交替、3D 弹簧微距运镜，并支持通过 `--accent`、`--background`、`--ink`、`--darkSurface` 与 `--theme` 全片自由换色。

整条制作流程按真实短片管线拆成四步，每一步都能被 Agent 和人共同核对：

1. **分镜先确认**：动笔写代码前先生成 `storyboard.md` 和离线单文件审阅页，把每拍文案、景别、转场锚点和素材缺口摆清楚，确认无误再进实现。
2. **真实素材入片**：优先接入真实的品牌 Logo、产品界面截图或分层图（编号 `A01 / A02` 放进工程 `assets/`），不用简陋图形硬画复杂界面。
3. **60 fps 代码运镜**：全部画面由纯函数 `draw(t)` 按绝对时间求值，支持任意帧跳转与复现；内置原生推滑转场、景深穿镜、命名槽位接力、双色版画、连线解缠与 24 列像素洗，浏览器直接打开即可 60 fps 预览。
4. **拟音与逐帧自检**：导出时用 Node 合成并混音立体声物理拟音（可选叠加配乐或旁白自动闪避），同时输出 16 格接触表与 `check.json`，自动检查空白帧、JS 异常、元素越界、对比度、音画同步与循环接缝。

> 完整导演手册、镜头语法与原语说明见 [SKILL.md](SKILL.md)。仓库内的双画幅 Piko 示例见 [examples/oil-ui-cyan/storyboard.md](examples/oil-ui-cyan/storyboard.md)。

---

## 常用命令

```sh
# 1. 初始化一个 16:9 Piko 工程（支持 --ratio 16:9 / 9:16 / 3:4 / 1:1，以及 --accent 换色）
node scripts/init.mjs /tmp/my-shot --ratio 16:9 --accent '#00C4FF'

# 2. 生成离线分镜审阅页，或启动本地热更新预览
node scripts/review.mjs /tmp/my-shot --out /tmp/proof/review.html
node scripts/serve.mjs /tmp/my-shot --watch --port 0

# 3. 导出 16 格视觉接触表（附带 check.json 工程体检）
node scripts/render.mjs /tmp/my-shot --sheet --out /tmp/proof/grid.jpg

# 4. 针对单拍导出 4 倍慢放细看手感
node scripts/render.mjs /tmp/my-shot --beat 02 --slow 4 --export --out /tmp/proof/slow.mp4

# 5. 导出 60 fps 带声成片（中间产物与成片请放在仓库外）
node scripts/render.mjs /tmp/my-shot --export --fps 60 --strict --out /tmp/proof/final.mp4
```

<details>
<summary>可选：准备 CC0 离线拟音缓存、字幕导入与混音参数</summary>

- **首次准备离线音效缓存**（放在仓库外，渲染时只读本地缓存）：
  ```sh
  export OIL_VIDEO_SFX_CACHE=/tmp/oil-video-sfx-cache
  node scripts/sfx-prepare.mjs --pack essentials25 --cache "$OIL_VIDEO_SFX_CACHE"
  ```
- **按字幕起片**：`init.mjs` 支持 `--srt voice.srt` 自动对齐时码生成分镜草稿。
- **混音与循环**：`render.mjs --export` 支持 `--audio voice.wav --duck` 旁白闪避、`--bgm <preset|path>` 叠配乐、`--poster [秒数]` 导出封面图、`--loop` 校验首尾循环。
- **支持画幅**：`16:9`（1920×1080）、`9:16`（1080×1920）、`3:4`（1152×1536）、`1:1`（1080×1080）。

</details>

---

## 目录结构

| 路径 | 说明 |
| --- | --- |
| [`SKILL.md`](SKILL.md) | 主 Skill 指令与 Piko 导演手册（供 Agent 读取） |
| `engine/` | 浏览器原生 IIFE 引擎（`OilVideo`），含运动曲线、时间轴、3D 物理相机、光标、舞台、原子镜头与成片后处理 |
| `scripts/` | Node 22 ESM CLI 工具：工程初始化（`init.mjs`）、分镜审阅（`review.mjs`）、热更新预览（`serve.mjs`）、拟音混音（`sound.mjs` / `music.mjs`）与 Chrome + FFmpeg 导出（`render.mjs`） |
| `examples/` | 原创示例工程，含 Piko 双画幅演示 `examples/oil-ui-cyan/` 及竖屏、循环片等示例 |
| `templates/` | 中文分镜草稿模板 |
| `skills/` | 同仓扩展风格子 Skill（共用分镜、审阅、慢放与音画导出管线） |
| `tests/` | 基于 `node:test` 的单元测试与真实浏览器渲染、音画导出集成测试 |

---

## 本地验证

运行环境需要 **Node.js 22.4+**（推荐 22.19+）、本机 **Chrome / Chromium**（非默认路径可设 `CHROME_PATH`），以及带 `libx264` 与 `AAC` 编码器的 **FFmpeg / ffprobe**。

```sh
# 运行全量测试（数学、时间轴、音频、真实浏览器渲染与短片导出）
npm test

# 渲染仓库内置的 Piko 示例接触表
node scripts/render.mjs examples/oil-ui-cyan --sheet --ratio 16:9 --out /tmp/oil-video-check/grid.jpg
```

开发约定与提交前检查清单见 [AGENTS.md](AGENTS.md)。

---

## 开源许可与致谢

- 代码采用 [MIT License](LICENSE) 开源。
- 离线拟音包清单遵循 CC0 1.0，详见 [`assets/sfx-kit/LICENSE`](assets/sfx-kit/LICENSE)。
- 内置示例素材与第三方库来源详见 [`SOURCES.md`](SOURCES.md)。
