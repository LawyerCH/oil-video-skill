[中文](README.md) · English

# CH Video

[![GitHub Stars](https://img.shields.io/github/stars/LawyerCH/ch-video-skill?style=flat-square&color=0b0b0c)](https://github.com/LawyerCH/ch-video-skill/stargazers) [![License: Non-Commercial](https://img.shields.io/badge/license-non--commercial-d97706?style=flat-square)](LICENSE) [![Version](https://img.shields.io/badge/version-1.0.1-0b7285?style=flat-square)](skills/ch-video/SKILL.md)

A source-available motion-video Skill for Claude Code, Codex, Cursor and other AI assistants that support `SKILL.md` (free for non-commercial use; commercial use requires permission). Describe what you want to say; the assistant writes the script, designs the visuals, adds sound and checks the result with `look`.

By default it produces a Chinese voiceover in one run and delivers three files: **`out/final.mp4`**, **`out/final.mp3`** and **`out/final.srt`**. Silent visual-only videos and built-in visual styles are also supported.

## Quick start

```bash
npx skills add LawyerCH/ch-video-skill
```

On Windows PowerShell use `npx.cmd skills add LawyerCH/ch-video-skill`. Or copy `skills/ch-video` into your assistant's skills directory.

Then try a prompt:

- Legal explainer: Use CH Video's legal-brief style to make a 25-second explainer on Article 587 of China's Civil Code, delivering MP4, MP3 and SRT.
- AI explainer: Use CH Video's freeform-canvas style to make a 15-second primer using photos, paper strips, film and sticky notes.
- Software demo: Use CH Video's macOS style and these screenshots to make a 15-second feature demo.
- Mobile demo: Use CH Video's iOS style to make a 12-second clip showing an AI answering an unknown call.

Requirements: **Node.js 22+**, **Chrome / Chromium**, **FFmpeg** and **ffprobe** (Ruby and YAML only for validating custom styles). Voiceover can use your own recording or the optional Bailian CLI (`bl speech synthesize`, login and usage fees required). Verified on macOS and Windows 11; Linux is untested. See the [Skill README](skills/ch-video/README.md).

## Built-in styles (4)

**legal-brief (verified)** — legal explainers, document guidance and policy explainers, with six reusable layouts.

<p align="center">
  <img src="./skills/ch-video/styles/legal-brief/scenes.jpg" width="100%" alt="legal-brief style: six example scenes.">
</p>

**freeform-canvas (verified)** — photos, paper strips, recordings, film and notes on a white canvas.

<p align="center">
  <img src="./assets/readme/freeform-canvas-en.gif" width="100%" alt="freeform-canvas style preview.">
</p>

**macos-desktop (verified)** — software demos and workplace stories from a desktop point of view.

<p align="center">
  <img src="./assets/readme/macos-desktop.gif" width="100%" alt="macos-desktop style preview.">
</p>

**ios-mobile (candidate)** — mobile UI demos and vertical clips driven by touch gestures.

<p align="center">
  <img src="./assets/readme/ios-mobile.gif" width="100%" alt="ios-mobile style preview.">
</p>

## Deliverables & features

- **Subtitles**: prefer `subtitles.srt` in the project root; otherwise sample `[data-oil-subtitle]` from the page. `subtitles` can also export SRT on its own.
- **Audio**: own recording or Bailian TTS, mixed with foley and music into `final.mp3` (48 kHz stereo). Silent films skip MP3.
- **Features**: natural motion, real cursor interactions, automatic `look` review, a bottom-quarter subtitle safe zone, material capture and cutouts, delivery checks, and custom or reference-based styles.

## Development

See [DEVELOPMENT.md](DEVELOPMENT.md) (Chinese). Entry points: [SKILL.md](skills/ch-video/SKILL.md) · [voiceover.md](skills/ch-video/references/voiceover.md) · [api-cheatsheet.md](skills/ch-video/references/api-cheatsheet.md) · [style-spec.md](skills/ch-video/references/style-spec.md) · [troubleshooting.md](skills/ch-video/references/troubleshooting.md)

## License & credits

CH Video's original code, docs and `legal-brief` style are under the [CH Video Non-Commercial License 1.0](LICENSE) (Chinese text): free for non-commercial use; **commercial use requires prior written permission** from the copyright holder (contact GitHub @LawyerCH). Portions from [Oil Video](https://github.com/oil-oil/oil-video) remain under the [MIT License](OIL-VIDEO-LICENSE.txt). Upstream, third-party and photo credits are in [NOTICE](NOTICE.md), [THIRD_PARTY_LICENSES.md](skills/ch-video/kit/THIRD_PARTY_LICENSES.md) and each style's `CREDITS.md`. macOS and iOS refer only to interface styles and are not affiliated with Apple.
