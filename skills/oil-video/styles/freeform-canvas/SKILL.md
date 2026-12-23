---
name: "freeform-canvas"
description: "用户指定「无边白板」或无限画布风格制作视频，或比较方向时加载。一块画布边讲边往上添，题目里的东西用照片、截图或真材质的物件贴上来，和卡片、便签、连线一起讲清楚。"
license: MIT
metadata:
  version: "7.0.0"
  oil_video_extension: true
  style_id: "freeform-canvas"
  base_skill: oil-video-v2
  min_base_version: "9.1.0"
---

# 无边白板

从空画布开始，讲到什么就添一样什么。题目里的东西贴上来，和卡片、便签、连线摆在一起，手一拖，相关的当场跟着变。画面为每道题现写，这里带了光标、拖画布、手感曲线和拼物件的工具。

先看 [steps.jpg](steps.jpg) 和 `signature.mp4`，再读 [VIDEO_STYLE.md](VIDEO_STYLE.md)，然后想画面。参考数值在 [style.tokens.json](style.tokens.json)。真实产品保持原貌。

在 Oil Video 安装目录运行。STYLE 指向本包目录，PROJ 指向项目目录，RATIO 使用约定画幅。先套用风格，按说明把整片做完，再出片、检查，按发现的问题改。

```sh
node kit/oil.mjs style use "$PROJ" --style "$STYLE"
node kit/oil.mjs style cues "$PROJ"
node kit/oil.mjs deliver "$PROJ" --ratio "$RATIO" --style "$STYLE"
node kit/oil.mjs look "$PROJ/out/final.mp4"
```
