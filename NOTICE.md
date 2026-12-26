# NOTICE · 上游来源与修改说明

CH Video 是基于 Oil Video 改造的衍生发行版，遵守原项目的 MIT 许可。

## 上游项目

- 项目：**Oil Video**
- 仓库：<https://github.com/oil-oil/oil-video>
- 原始版权：Copyright (c) 2026 oil-oil
- 许可：MIT（原始版权声明与许可全文保留在根目录 [LICENSE](LICENSE)；分发包内见 [skills/ch-video/LICENSE](skills/ch-video/LICENSE) 与各风格目录的 `LICENSE`）

## CH Video 的修改

以下修改的版权归 Copyright (c) 2026 CH Video contributors：

- 更名为 **CH Video**（仓库 `LawyerCH/ch-video-skill`、Skill 目录 `skills/ch-video`、Skill 名 `ch-video`、CLI `kit/ch.mjs`），重写对外说明与开发规范；
- 新增中文口播快路（`SKILL.md`、`references/voiceover.md` 与安全区约定），`deliver` 同步交付 `out/final.mp3`（播客音频）与 `out/final.srt`（独立字幕），新增 `subtitles` 字幕采样与导出命令；
- 新增并重做 `legal-brief`（法典批注）风格 v2：六种场景摆法、纸页/边注/红笔/印章/时间轴等组件，面向普法、法律文书指点与政策解读；
- `deliver` 参数转发补齐（`--fps`、`--crf`、画幅与标题等），文档补充三件套交付与交付闸门；
- 版本体系调整为 1.0.x（当前 `1.0.1`），风格包 `min_base_version` 与底座对齐。

CH Video 与 Oil Video、oil-oil 不存在隶属、合作或背书关系；上游名称仅用于说明来源。

## 继续保留的第三方内容

以下内容的原许可与署名保持不变，详见对应文件：

- 第三方图标、字体、配乐、音效、示例照片与壁纸：根目录 README 的“许可与署名”一节、[skills/ch-video/kit/THIRD_PARTY_LICENSES.md](skills/ch-video/kit/THIRD_PARTY_LICENSES.md)、[sound-library/LICENSES.md](skills/ch-video/kit/sound-library/LICENSES.md)、[music-library/LICENSES.md](skills/ch-video/kit/music-library/LICENSES.md)、[freeform-canvas/fonts/README.md](skills/ch-video/styles/freeform-canvas/fonts/README.md) 以及各风格的 `CREDITS.md`。
- 各内置风格目录的 `LICENSE` 同时保留原始版权声明与 CH Video 修改者版权声明。
