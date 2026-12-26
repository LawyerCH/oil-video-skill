[English](README.en.md) · 中文

# CH Video

给 AI 用的视频制作技能。装好之后，把想做的视频告诉 AI，它会自己完成画面、配音和字幕，最后交给你三样东西：

- **视频** `final.mp4`
- **音频** `final.mp3`
- **字幕** `final.srt`

## 第一步：安装

**提示词（复制给 AI）**

```text
请帮我安装 CH Video 视频制作技能：
npx skills add LawyerCH/ch-video-skill
安装完成后告诉我，并列出它支持的风格。
```

## 第二步：挑一种风格，复制提示词

### 预设 1：法典批注

**提示词**

```text
用 CH Video 的法典批注风格，做一条约 25 秒的普法口播短片，讲清《民法典》第 587 条定金罚则。交付成片、配音音频和字幕文件。
```

**做出来的效果**

把法条、合同条款或政策做成纸页上的红笔批注、边注和印章。下面是这个风格能做出的六种版式：

<img src="./skills/ch-video/styles/legal-brief/scenes.jpg" width="100%" alt="法典批注风格效果：法条拆解、时限提醒、条款改写、风险清单、政策双纸对照、流程时间轴。">

### 预设 2：无边白板

**提示词**

```text
用 CH Video 的无边白板风格，做一条约 15 秒的科普短片，用照片、纸条、胶片和便签讲清楚 AI 是怎么学会分辨猫和狗的。交付成片、配音音频和字幕文件。
```

**做出来的效果**

照片、纸条、录音、胶片和便签一边讲一边贴到白色画布上：

<img src="./assets/readme/freeform-canvas-zh.gif" width="100%" alt="无边白板风格效果。">

### 预设 3：macOS 风格

**提示词**

```text
用 CH Video 的 macOS 风格，用这几张截图做一条约 15 秒的软件功能演示，保留真实界面。交付成片、配音音频和字幕文件。
```

**做出来的效果**

从电脑桌面看软件窗口操作，真实界面原样呈现：

<img src="./assets/readme/macos-desktop.gif" width="100%" alt="macOS 风格效果。">

### 预设 4：iOS 风格

**提示词**

```text
用 CH Video 的 iOS 风格，做一条约 12 秒的手机短片，演示滑动让 AI 代接陌生来电并自动回复快递消息。交付成片、配音音频和字幕文件。
```

**做出来的效果**

全屏手机操作界面，适合 App 演示和竖屏短片：

<img src="./assets/readme/ios-mobile.gif" width="100%" alt="iOS 风格效果。">

## 许可

非商业用途免费；商业使用需事先取得授权。详见 [LICENSE](LICENSE) 与 [NOTICE](NOTICE.md)。
