---
name: "obsidian-depth"
description: "指定「暗黑纵深」风格制作视频或比较方向时，提供画面与运动规则。用远近讲事情：近的挡住远的，镜头一动才露出后面那层。适合由外到内、由近到远、由热闹到要紧的内容，照片和真实界面都行。"
license: MIT
metadata:
  version: "2.2.0"
  oil_video_extension: true
  style_id: "obsidian-depth"
  base_skill: oil-video-v2
  min_base_version: "8.0.1"
---

# 暗黑纵深

黑里只亮一处，中间隔着好几层，镜头一动，近的让开，后面那层才露出来。每件事的空间现想，这里只带让远近、快慢、虚实对得上的工具，外加一套可用可不用的走廊。

先看 [scenes.jpg](scenes.jpg) 里六种空间，再读 [VIDEO_STYLE.md](VIDEO_STYLE.md)，然后想画面。动起来什么样看 [signature.mp4](signature.mp4)。颜色与尺寸的确切数值在 [style.tokens.json](style.tokens.json)。真实产品保持原貌。

在 Oil Video 安装目录运行。STYLE 指向本包目录，PROJ 指向项目目录，RATIO 使用约定画幅。先套用风格，按说明把整片做完，再出片、检查，按发现的问题改。

```sh
node kit/oil.mjs style use "$PROJ" --style "$STYLE"
node kit/oil.mjs style cues "$PROJ"
node kit/oil.mjs deliver "$PROJ" --ratio "$RATIO" --style "$STYLE"
node kit/oil.mjs look "$PROJ/out/final.mp4"
```
