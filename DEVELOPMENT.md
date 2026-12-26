# 开发规范

CH Video 基于 Oil Video（MIT）改造。CH Video 原创部分采用非商业许可证：非商业免费，任何商业使用须事先取得授权。对外统一使用 CH Video 名义，中文为默认文档语言。

## 仓库与版本

```text
README.md（中文默认）     README.en.md
DEVELOPMENT.md            本规范
NOTICE.md                 上游与修改说明
skills/ch-video/          Skill 本体：SKILL.md、README.md、kit/、references/、styles/
```

- 底座版本只在 `skills/ch-video/SKILL.md` 的 `metadata.version` 维护（当前 `1.0.1`），README 徽章同步，按语义化版本递增。
- 各风格独立版本写在风格 `SKILL.md`，其 `min_base_version` 不低于底座当前版本。
- 兼容名不要改：`~/.oil-video/`、`OilKit`、`/__kit__/oil-runtime.js`、`OIL_*`、`base_skill: oil-video-v2`、`[data-oil-subtitle]`。

## 代码约定

- Node.js 22+ ESM，不新增运行时依赖；CLI 失败输出 `{ok:false, stage, error}` 并非零退出。
- 渲染必须确定性：禁止 `Math.random`、`Date.now`、`performance.now`、定时器等；页面暴露 `window.DURATION` 与 `renderAt(t)`。
- 改动后先 `node --check` 改过的文件，再跑 `node kit/ch.mjs --help` 和 `node kit/ch.mjs style validate-all styles`。
- 直接提交并推送到 `LawyerCH/ch-video-skill` 的 `main`，推后核对远程哈希。
- 临时产物不进仓库。

## 三件套契约

- `deliver` 输出 `out/final.mp4`、有声音时的 `out/final.mp3`、`out/final.srt`。字幕优先用工程根目录 `subtitles.srt`，否则从可见的 `[data-oil-subtitle]` 按 `renderAt(t)` 采样生成。
- MP3 与混音帧对齐，48 kHz 立体声 192 kbps；字幕 UTF-8、按句断行、最多两行。
- 口播音轨、拟音与配乐一起进混音；口播模式不抬高弱拟音，短音效上限 −24 dBFS。
- 封面与字幕不得进入底部 1/4（75%–100% 高度），该区域只放背景或氛围元素。
- 再次交付时旧版收进 `versions/`，且只保留最近 3 版。

## 风格包

每套风格含 `SKILL.md`、`VIDEO_STYLE.md`、`style.tokens.json`、`motion.js`、`signature.mp4`、`preview.jpg`、`scenes.jpg`、`evidence.json`、`CREDITS.md`、`LICENSE`。

- `VIDEO_STYLE.md` 必须有意图、视觉、运动节奏、反模式四类标题，且提到所有导出的 `S.*`。
- 状态分 `verified` 与 `single-video-candidate`；`verified` 要求六种以上摆法与完整凭证。
- 法典批注（`legal-brief`）必须保持六种摆法：法条拆解、时限提醒、条款改写、风险清单、政策双纸对照、流程时间轴；法条、政策内容按官方现行文本核对，示例数字标来源。
- 新增或改动风格后跑 `style validate`，再重建目录（必须用绝对路径）：

```bash
cd skills/ch-video
node kit/ch.mjs build-explorer --build-catalog --styles-dir "$PWD/styles" --out "$PWD/styles/catalog.html" --force
```

## 文档规范

- `README.md` 是中文默认说明，`README.en.md` 为英文版；两者同步但保持简短。操作细节放 [skills/ch-video/README.md](skills/ch-video/README.md)。
- 对外说明不写上游官网、Pro 版本、价格、购买链接或上游安装命令；这些只出现在 `NOTICE.md`、`LICENSE`、第三方许可与风格 `CREDITS.md` 中。
- 对外许可写“CH Video 非商业许可证 1.0，商用需授权”；MIT 只用于描述上游 Oil Video 部分，不能写成项目整体是 MIT。
- 开源说明与注意事项集中在一小节并链接完整清单，不在 README 重复大段署名。
- 相对链接必须可打开；安装后可用的链接不能指向 Skill 目录之外。

## 发布前检查

```bash
cd skills/ch-video
node --check kit/ch.mjs kit/_internal/deliver.mjs kit/_internal/subtitles.mjs kit/_internal/style-pack.mjs
node kit/ch.mjs style validate-all styles
```

- `git diff --check` 通过，工作树没有测试残留。
- 需要冒烟时：用 `deliver` 跑一条带 `--vo` 的短片，验 `final.mp4`、`final.mp3`、`final.srt` 齐全，再 ffprobe/volumedetect 核对。
- 付费 TTS 一次任务最多试两次；测试完删除临时目录与字幕。

## 许可

- CH Video 原创代码、修改、文档与 `legal-brief` 采用 [LICENSE](LICENSE)（CH Video 非商业许可证 1.0）；`skills/ch-video/LICENSE` 与 `styles/legal-brief/LICENSE` 同步。非商业免费，**任何商业使用须事先取得版权所有者书面授权**（GitHub @LawyerCH）。
- 上游 Oil Video 部分保持 MIT：根与 `skills/ch-video/OIL-VIDEO-LICENSE.txt` 保留 `Copyright (c) 2026 oil-oil` 与 MIT 全文；`freeform-canvas`、`ios-mobile`、`macos-desktop` 的 `LICENSE` 保持 MIT。不要移除上游版权，也不要把上游 MIT 部分改成非商业条款。
- 源码公开但限制商用，不是 OSI 认可的开源许可；对外不要称项目整体为 MIT 或开源许可。
- 上游来源与修改写进根 `NOTICE.md` 与 `skills/ch-video/NOTICE.md`；第三方图标、字体、音效、配乐、照片的许可与署名（含 `THIRD_PARTY_LICENSES.md`、`sound-library/LICENSES.md`、`music-library/LICENSES.md`、风格 `CREDITS.md` 与 `fonts/README.md`）不得删除。
- 同步上游时手动挑选提交，不整树覆盖自有功能。
