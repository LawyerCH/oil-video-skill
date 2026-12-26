---
name: "legal-brief"
description: "用户指定「法典批注」风格制作普法、法律文书指点或政策解读视频，或比较方向时加载。案头摊开一份原文，红笔划出要紧处，批注写在页边，改稿、依据与方印逐条落下。"
license: LicenseRef-CH-Video-NonCommercial-1.0
metadata:
  version: "2.0.0"
  oil_video_extension: true
  style_id: "legal-brief"
  base_skill: oil-video-v2
  min_base_version: "1.0.1"
---

# 法典批注

案头一份原文，红笔划出要紧处，批注落在页边，改法与依据当场落下。普法、法律文书指点、政策解读共用这一张桌子、一支红笔，但每件事换一种摆法。

先看 [scenes.jpg](scenes.jpg) 和 [signature.mp4](signature.mp4)，再读 [VIDEO_STYLE.md](VIDEO_STYLE.md)，然后想画面。参考数值在 [style.tokens.json](style.tokens.json)，可用组件与动作在 [motion.js](motion.js)。

在 CH Video 安装目录运行。STYLE 指向本包目录，PROJ 指向项目目录，RATIO 使用 16:9（目前按横屏 1920×1080 设计）。套用风格，按说明搭建页面，再出片、检查，按发现的问题改。

```sh
node kit/ch.mjs style use "$PROJ" --style "$STYLE"
node kit/ch.mjs style cues "$PROJ"
node kit/ch.mjs deliver "$PROJ" --ratio "$RATIO" --style "$STYLE"
node kit/ch.mjs look "$PROJ/out/final.mp4"
```

## 三类场景，六种摆法

- **普法 · 法条拆解**：一张法条纸，红笔划出关键句，黄色便签解释，绿章「现行有效」。
- **普法 · 时限提醒**：短条文里红圈圈住期限，红边便签补一句“超期了怎么办”，红章「注意时限」，纸下压一条时间轴。
- **文书 · 条款改写**：左边改稿面板（原文划掉 → 建议改为 → 依据），右边原纸红圈指出问题，下面批注说“为什么”。
- **文书 · 风险清单**：借条或合同上红勾、荧光、红线各拆一处，右侧三张便签逐条说风险，红章「风险提示」。
- **政策 · 双纸对照**：左边“谁能领”、右边“发多少”，一支红箭头把两件事连起来，页边补一句“怎么领”，绿章「现行有效」。
- **政策 · 流程时间轴**：一张宽纸讲规则，纸下三节点时间轴说步骤，绿章「线上可办」。

这六种是起手式，不是填空模板。每换一个话题、换一条原文，先问“这件事里什么最先被看见、什么跟着被解释”，再决定纸、批注、印章、时间轴放在哪。同一条片子里不要连续两页用同一种摆法。

## 交付前的硬要求

- 底部 1/4（75%–100% 高度）只留给桌面背景和字幕；纸、批注、印章、时间轴都放在 75% 高度以上。
- 法条、文号、日期、政策口径写清楚来源；拿不准就不写，标“示意”或“以官方现行文本为准”。不编造条文，不承诺胜诉或收益。
- 示意文书隐去当事人信息；不仿官方公章、国徽、法徽，方印只做编辑性的「已核对 / 建议修改 / 风险提示 / 现行有效」。
- 无口播时用拟音加可选轻 groove；有口播走底座 `references/voiceover.md`，口播期间降低配乐。
- 交付前用 `style validate` 校验本包，用 `try` / `look` 看每一页（尤其底部 1/4 与文字碰撞），再 `deliver`。

## 状态与验收

本包 v2.0.0 已通过 `style validate`、`validate-all`，招牌样片与六个场景页均经过 1080p 静帧与 `look` 检查。竖屏比例和长口播成套叙事尚未验证，详见 `VIDEO_STYLE.md` 的「未确认项」。
