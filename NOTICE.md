# NOTICE · 来源与许可说明

CH Video 是基于 Oil Video 改造的衍生发行版。**CH Video 的原创部分采用非商业许可证，商业使用须事先取得授权**；来自 Oil Video 的上游部分继续按 MIT 提供。

## CH Video 许可

- CH Video 的原创代码、修改、文档、中文口播快路、三件套交付与 `legal-brief`（法典批注）风格：采用 [CH Video 非商业许可证 1.0](LICENSE)。可免费用于个人学习、研究、教学、公益普法与政策宣传等非商业用途；**任何商业使用须事先取得版权所有者书面授权**（联系 GitHub @LawyerCH）。
- 分发包内副本：`skills/ch-video/LICENSE`、`skills/ch-video/styles/legal-brief/LICENSE`。
- CH Video 不是 OSI 认可的开源许可项目；源码公开，但商用受限。`skills/ch-video/SKILL.md` 的 `license` 字段标为 `LicenseRef-CH-Video-NonCommercial-1.0`。

## 上游 Oil Video（MIT）

- 项目：[Oil Video](https://github.com/oil-oil/oil-video)
- 原始版权：Copyright (c) 2026 oil-oil
- 许可：MIT。原始许可全文见 [OIL-VIDEO-LICENSE.txt](OIL-VIDEO-LICENSE.txt)（分发包内：`skills/ch-video/OIL-VIDEO-LICENSE.txt`）。
- 该 MIT 许可适用于上游原有代码及 `freeform-canvas`、`ios-mobile`、`macos-desktop` 三套风格目录（各自 `LICENSE` 为 MIT）。上游 MIT 部分不因 CH Video 的非商业许可证而改变；就上游 MIT 部分，MIT 授予的权利（包括商业使用）仍然有效。完整 CH Video 集成、自有风格与新功能的商业授权请联系版权所有者。

## CH Video 的修改

Copyright (c) 2026 CH Video contributors：

- 更名为 CH Video（仓库 `LawyerCH/ch-video-skill`、Skill 目录 `skills/ch-video`、Skill 名 `ch-video`、CLI `kit/ch.mjs`），重写说明与开发规范；
- 新增中文口播快路、`deliver` 三件套交付（`out/final.mp4`、有声音时的 `out/final.mp3`、`out/final.srt`）与 `subtitles` 命令；
- 新增并重做 `legal-brief`（法典批注）v2 风格，面向普法、法律文书指点与政策解读；
- 补齐 `deliver` 参数转发、安全区与交付闸门。

CH Video 与 Oil Video、oil-oil 不存在隶属、合作或背书关系。

## 第三方内容

第三方图标、字体、配乐、音效、示例照片与壁纸按其各自许可使用，不得移除其署名：详见 [THIRD_PARTY_LICENSES.md](skills/ch-video/kit/THIRD_PARTY_LICENSES.md)、[sound-library/LICENSES.md](skills/ch-video/kit/sound-library/LICENSES.md)、[music-library/LICENSES.md](skills/ch-video/kit/music-library/LICENSES.md)、各风格 `CREDITS.md` 与 `fonts/README.md`。
