[中文](README.md) · English

# CH Video

A video-making skill for AI assistants. Once installed, just tell your AI what video you want; it builds the visuals, voiceover and subtitles and gives you three files:

- **Video**: `final.mp4`
- **Audio**: `final.mp3`
- **Subtitles**: `final.srt`

## Step 1: Install

Copy this message to your AI:

```text
Please install the CH Video skill:
npx skills add LawyerCH/ch-video-skill
When it is installed, tell me and list the available styles.
```

## Step 2: Pick a style and copy a prompt

Prompts are in Chinese because the default voiceover is Chinese.

### Style 1: legal-brief

Legal and policy topics presented as red-pen notes, margin comments and stamps on a paper page.

<img src="./skills/ch-video/styles/legal-brief/scenes.jpg" width="100%" alt="legal-brief style examples.">

```text
用 CH Video 的法典批注风格，做一条约 25 秒的普法口播短片，讲清《民法典》第 587 条定金罚则。交付成片、配音音频和字幕文件。
```

### Style 2: freeform-canvas

Photos, paper strips, recordings, film and sticky notes added to a white canvas as the story unfolds.

<img src="./assets/readme/freeform-canvas-en.gif" width="100%" alt="freeform-canvas style example.">

```text
用 CH Video 的无边白板风格，做一条约 15 秒的科普短片，用照片、纸条、胶片和便签讲清楚 AI 是怎么学会分辨猫和狗的。交付成片、配音音频和字幕文件。
```

### Style 3: macOS style

Software windows shown from a desktop view, great for feature demos and workplace stories.

<img src="./assets/readme/macos-desktop.gif" width="100%" alt="macos-desktop style example.">

```text
用 CH Video 的 macOS 风格，用这几张截图做一条约 15 秒的软件功能演示，保留真实界面。交付成片、配音音频和字幕文件。
```

### Style 4: iOS style

Full-screen phone interface, great for app demos and vertical clips.

<img src="./assets/readme/ios-mobile.gif" width="100%" alt="ios-mobile style example.">

```text
用 CH Video 的 iOS 风格，做一条约 12 秒的手机短片，演示滑动让 AI 代接陌生来电并自动回复快递消息。交付成片、配音音频和字幕文件。
```

## License

Free for non-commercial use. Commercial use requires prior authorization. See [LICENSE](LICENSE) and [NOTICE](NOTICE.md).
