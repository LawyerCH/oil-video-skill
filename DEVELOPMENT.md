# CH Video 开发规范

本文件是 CH Video 仓库的开发约定：结构、版本、编码、测试、文档与许可合规。做片子时的创作规范不在本文件，见 `skills/ch-video/SKILL.md` 与 `skills/ch-video/references/`。

当前版本：**1.0.1**（以 `skills/ch-video/SKILL.md` frontmatter 的 `metadata.version` 为准）。

## 1. 项目定位

- 兼容 `SKILL.md` 的开源动效视频 Skill，面向 Claude Code、Codex、Cursor 等 AI 助手。
- 默认走**中文口播快路**：`deliver` 一次交付 `out/final.mp4`、`out/final.mp3`、`out/final.srt` 三件套。
- 内置 4 套风格：`freeform-canvas`（已验证）、`macos-desktop`（已验证）、`legal-brief`（已验证）、`ios-mobile`（候选）。
- 普法、法律文书指点、政策解读是重点使用场景；`legal-brief` 法典批注风格为此维护。
- 不依赖 npm 发布；仓库即发行包，通过 GitHub 安装与更新。

## 2. 仓库结构

```text
README.md / README.zh-CN.md   对外说明，两种语言保持同步
DEVELOPMENT.md                本开发规范
NOTICE.md                     上游来源与 CH Video 修改说明
LICENSE                       MIT 许可（保留原始版权声明）
skills/ch-video/              可直接复制/安装的 Skill 目录
  SKILL.md                    运行时入口与默认工作方式
  README.md                   安装、依赖、使用边界、数据权限
  LICENSE / NOTICE.md         分发包也必须携带的许可与来源说明
  kit/ch.mjs                  唯一对外 CLI 入口
  kit/_internal/              各子命令与渲染、交付、字幕、风格校验实现
  references/                 按需读取的口播、引擎、风格、排障规范
  styles/                     4 套内置风格、总览 README 与 catalog.html
```

`kit/_internal/` 和 `styles/` 下的文件名属于兼容接口，除专门的重命名版本外不要随手改动。

## 3. 基本原则

1. **先能交付，再谈打磨。** 只给主题时，默认做中文口播 + 画面 + 字幕 + 声音，不要默认交静音说明卡片。
2. **字幕优先留位。** 画面底部 1/4（75%–100% 高度）只放背景或可被遮住的氛围元素；关键文字、图表、按钮放在 75% 线以上。
3. **风格不是模板填空。** 同一套风格按题材换构图、换动作，不把同一版式连用整片。
4. **事实与法条准确。** 普法、政策、法律文书内容须注明依据并提示以现行官方文本为准；不编造条文、数字、生效时间或政府印章。
5. **原生能力优先。** 能用现有 kit 命令、渲染与审计链路解决，就不另起一套流程或引入新依赖。
6. **改动聚焦。** 只改与本任务相关的文件；发现范围外的问题先记录，不顺手重写。
7. **仓库即开发环境。** 开发机只在仓库目录内修改、测试和发版，不另外安装本机 Skill 副本；需要验证安装效果时用临时目录并在结束后清理。

## 4. 版本与兼容

- Skill 版本只写在 `skills/ch-video/SKILL.md` 的 `metadata.version`；当前为 `1.0.1`。
- 对外文档里出现的版本徽章（`README.md`、`README.zh-CN.md` 顶部 shields.io `version-1.0.1`）随版本同步更新。
- 语义化版本：修复与文档调整升 patch；新增向后兼容能力升 minor；破坏 CLI、风格协议或输出契约升 major。
- 各风格包有自己的版本（写在各自 `style.tokens.json` 与 `SKILL.md` 的 `metadata.version`，两者必须一致）；`min_base_version` 与当前底座版本保持对齐（`1.0.1`）。
- **兼容名称不要改**：`oil-runtime.js`、全局对象 `OilKit`、`~/.oil-video/`、`OIL_*` 环境变量、`base_skill: oil-video-v2`、`[data-oil-subtitle]` 字幕标记。它们已写入风格包、用户工程与文档。
- 默认交付契约保持稳定：`deliver` 输出 `out/final.mp4`、有声音时的 `out/final.mp3`、以及 `out/final.srt`；再次交付时旧版收进 `versions/`。

## 5. 改动流程

1. 从 `main` 开始，先读相关 `SKILL.md`、`references/` 与 `kit/_internal/` 实现，确认现有参数与输出契约。
2. 代码、文档、许可说明在同一组提交里同步修改；新增用户可见能力时同时更新 `SKILL.md`、对应 reference、中文/英文 README（如适用）。
3. 按第 9 节跑完检查；涉及画面或交付的改动必须走一次真实工程小样，不只看静态语法。
4. 提交信息写清范围，直接推送到自有仓库 `main`：

   ```bash
   git add -A
   git commit -m "<type>: <summary>"
   git push origin main
   git ls-remote origin refs/heads/main
   ```

5. 推送后确认工作区干净、`ls-remote` 与本地 `HEAD` 一致。临时目录、测试 `.srt`、小样图不要提交进仓库。

## 6. 编码约定

- 运行时：Node.js 22+，ESM（`.mjs`）；优先使用 Node 内置模块，不引入不必要的新依赖。确需引入时必须是 MIT/Apache-2.0/BSD/CC0 等兼容许可，并在 `skills/ch-video/kit/THIRD_PARTY_LICENSES.md` 登记。
- CLI 入口为 `skills/ch-video/kit/ch.mjs`；子命令放 `kit/_internal/`，新命令沿用现有路由与参数解析方式。
- 命令输出保留机器可读约定：JSON 结果包含 `ok`、`stage`、`error`；退出码由 `blocking` 与必需核验决定，`advisory` 不阻断交付。
- 错误信息用清楚的中文，说明失败阶段与可执行的下一步；不要静默吞掉阻断错误。
- 渲染确定性：`motion.js` 与页面动画禁止 `Math.random`、`Date.now`、`performance.now`、定时器与网络请求；只通过 `renderAt(t)` 驱动画面。
- 字幕：页面字幕元素使用 `[data-oil-subtitle]`，只保留当前一句；`deliver`/`subtitles` 优先读取工程根目录 `subtitles.srt`，否则按真实 `renderAt(t)` 采样生成 SRT。
- 音频：`deliver` 的 MP3 从同一条混音导出（48 kHz、立体声、MP3 192 kbps、按视频帧数对齐采样数）；有 `--vo` 时不自动抬高弱拟音，短音效上限 −24 dBFS。
- 风格扩展遵循 `references/style-spec.md`；不得引用其他风格 ID，不得在 `motion.js` 使用被校验器禁止的 API。

## 7. 文档规范

- **对外定位统一为 CH Video、自有仓库 `LawyerCH/ch-video-skill`。** 不在用户说明里写上游的 Pro 版本、价格、购买链接、官网活动或上游安装命令；上游来源与 MIT 归属只写在 `NOTICE.md`、`LICENSE`、`THIRD_PARTY_LICENSES.md` 与各风格 `CREDITS.md` / `LICENSE` 中。
- `README.md` 与 `README.zh-CN.md` 内容同步：风格列表、版本、安装命令、交付物、功能描述、许可与署名一起改。
- 只写已验证的事实。支持平台、候选风格、许可范围、网络调用与收费调用要写清楚；没有实测的能力不要写成已支持。
- `SKILL.md` 是给 Agent 的运行时入口：短、可执行、优先写默认行为与关键红线，细节放 `references/` 按需加载。
- 引用路径用仓库相对路径；安装后仍可用的相对链接必须保持在 Skill 目录内。`skills/ch-video/README.md` 指向根目录文件的链接使用 `../../`。
- 普法、政策文案写明“以现行官方文本为准”；示例里的条款、数字、时间必须能对应到来源，示意图不要做成伪造公文或政府印章。
- 改版本时同步更新本文件第 1 节、`SKILL.md`、README 徽章与 `min_base_version`。

## 8. 风格包规范

- 内置风格放在 `skills/ch-video/styles/<id>/`；用户自建风格放在 `~/.oil-video/styles/<id>/`，可用环境变量 `OIL_VIDEO_STYLES_DIR` 调整。
- 每套风格至少包含：`SKILL.md`、`VIDEO_STYLE.md`、`style.tokens.json`、`motion.js`、`preview.jpg`（960×540）、`signature.mp4`（2.5–20 秒）、`scenes.jpg`（示例摆法拼版）、`CREDITS.md`、`LICENSE`、`evidence.json`。
- `SKILL.md` frontmatter 的 `base_skill` 固定为 `oil-video-v2`，`metadata.version` 与 `style.tokens.json` 的 `version` 一致；`VIDEO_STYLE.md` 必须覆盖意图、视觉、运动/节奏、反模式四类标题，并提到 `motion.js` 导出的每个 `S.*`。
- 状态用 `verified` 或 `single-video-candidate`；候选风格在 README 和风格总览里明确标注“候选/使用前试拍”。
- `legal-brief` 的额外约定：六种摆法（法条拆解、时限提醒、条款改写、风险清单、政策双纸对照、流程时间轴）轮换使用；画面以系统字体与自绘 SVG/HTML/CSS 为主，不引入外部位图与字体文件；底部 1/4 留空；不伪造公章、不出现真实当事人信息；改动示例文案或版式后重新生成 `scenes.jpg`、`preview.jpg`、`signature.mp4` 与 `catalog.html`。
- 新增或大改风格后执行：

  ```bash
  cd skills/ch-video
  node kit/ch.mjs style validate-all styles
  node kit/ch.mjs build-explorer --build-catalog --styles-dir "$PWD/styles" --out "$PWD/styles/catalog.html" --force
  ```

## 9. 测试清单

每次提交前至少运行：

```bash
cd skills/ch-video
node --check kit/ch.mjs
node --check kit/_internal/deliver.mjs
node --check kit/_internal/subtitles.mjs
node --check kit/_internal/style-pack.mjs
node kit/ch.mjs --help >/dev/null
node kit/ch.mjs style validate-all styles
```

`style validate-all styles` 必须返回 `ok: true`，四套内置风格全部通过。

涉及交付、口播、字幕、音频的改动，另用一个真实工程做冒烟：

```bash
# 单独检查字幕采样（输出放到临时目录，别留在仓库里）
node kit/ch.mjs subtitles <工程目录> --out <临时目录>/check.srt

# 完整三件套交付
node kit/ch.mjs deliver <工程目录> --vo <工程目录>/voice.wav --ratio 16:9 --fps 60 --crf 12
# 交付后核对：out/final.mp4、out/final.mp3、out/final.srt 均存在；
# ffprobe 核对三种文件时长一致；ffmpeg volumedetect 核对响度与非空音轨；
# 打开 SRT 检查 UTF-8 可读、条目数与起止时间合理。
```

- 画面改动先在真实工程上跑 `try --range <起>..<止>` 看小样，再看 `look` 的总览图与可疑帧；口播或字幕改动要在成片上抽帧核对字幕与口播时间对齐（误差 ≤ 0.1 秒）。
- 调用百炼 `bl speech synthesize` 是付费调用：同一工程最多试两次，不在测试循环里重复合成。
- 不把测试产物、临时 `.srt`、`out/look-*` 留在仓库或共享工程目录。

## 10. 许可与合规

- CH Video 以 **MIT** 发布，源自 [Oil Video](https://github.com/oil-oil/oil-video)（Copyright (c) 2026 oil-oil）。根目录 `LICENSE`、`skills/ch-video/LICENSE` 与各风格 `LICENSE` 必须同时保留原始版权声明和 CH Video 修改者版权声明；不得删除、覆盖或改写原 MIT 许可正文。
- `NOTICE.md` 与 `skills/ch-video/NOTICE.md` 说明上游来源、修改内容与不隶属/不受其背书；重大修改或新增原创资产时同步更新。
- 第三方内容（图标、字体、配乐、音效、示例照片、壁纸等）各自的许可与署名继续有效，不得移除：`kit/THIRD_PARTY_LICENSES.md`、`kit/sound-library/LICENSES.md`、`kit/music-library/LICENSES.md`、风格 `fonts/README.md`、各风格 `CREDITS.md`，以及 README 中 CC BY / CC0 / NASA 署名。新引入的第三方素材必须记录来源、作者、许可与改动（裁切/调色），不用来源不明或许可冲突的素材。
- 对外只以 CH Video 名义介绍本项目；说明里不出现上游品牌、官网、Pro 售卖信息，也不暗示 Oil Video 或 oil-oil 对 CH Video 的认可或合作。
- 同步上游更新时，把上游当功能来源而非整树覆盖：保留 CH Video 的口播快路、三件套交付/字幕采样、`legal-brief`、版本号与文档；合并后重新检查版权声明、第三方许可与 `style validate-all`。
- 发布前最后确认：`git status` 干净、无临时文件入库、许可与 NOTICE 完整、版本号一致。
