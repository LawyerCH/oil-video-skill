English · [中文](README.zh-CN.md)

<p align="center">
  <img src="./assets/readme/readme-hero-en.png" width="100%" alt="Oil Video: Motion videos with real craft — a whiteboard explainer placing a torn line of text, a cat photo cutout, a voice waveform strip, and a misty mountain filmstrip wired into a multimodal model with a sticky note showing what it found.">
</p>

<p align="center">
  <a href="https://video.oiloil.org">▶ Watch 40-second intro</a>
</p>

# Oil Video

[![GitHub Stars](https://img.shields.io/github/stars/oil-oil/oil-video?style=flat-square&color=0b0b0c)](https://github.com/oil-oil/oil-video/stargazers) [![License: MIT](https://img.shields.io/github/license/oil-oil/oil-video?style=flat-square&color=0077b6)](LICENSE) [![Website](https://img.shields.io/badge/website-video.oiloil.org-00c4ff?style=flat-square)](https://video.oiloil.org)

A motion graphics video skill for Claude Code, Codex, Cursor, and other `SKILL.md`-compatible AI agents. Describe your video, pick a visual style, and generate promos, product demos, and explainers with sound. Free ships with **3 styles** (commercial use under MIT); **Pro** includes **6 official styles** (adding **Notion Style**, **Retro Windows Style**, and **Color 3D**, plus future updates) and voiceover visuals with subtitles.

**[Styles](#included-free-styles)** · **[Quick Start](#quick-start)** · **[Core Capabilities](#core-capabilities)** · **[Free vs. Pro](#free-vs-pro)** · **[Website](https://video.oiloil.org)**

---

## Included Free Styles

Name any style below in your prompt to apply its visual look and motion—or leave the style open and let your agent decide. Free includes **3 styles** under MIT:

### 1. Infinite Whiteboard (`freeform-canvas`)

Real objects and photos placed on a clean white canvas, paired with numbers, curves, and callout lines. For explainers and product demos.

<p align="center">
  <img src="./assets/readme/freeform-canvas.gif" width="100%" alt="Infinite Whiteboard preview: a coffee cup, a bed, and a potted succulent photo placed on an open canvas with a timeline, decay curve, percentage callout, and curved annotation lines.">
</p>

### 2. macOS Style (`macos-desktop`)

Desktop view with translucent windows over wallpaper, showing live cursor and UI changes. For software demos and workplace stories.

<p align="center">
  <img src="./assets/readme/macos-desktop-en.gif" width="100%" alt="Eight versions of a poster pile up on a desktop as notification messages keep asking for edits, before returning to the original night-run poster.">
</p>

### 3. iOS Style (`ios-mobile`)

Full-screen mobile interface driven by tap, drag, swipe, and pinch gestures. For app demos, messaging flows, and vertical shorts.

<p align="center">
  <img src="./assets/readme/ios-mobile.gif" width="100%" alt="iOS Style preview: an incoming unknown call appears on a mobile screen, a swipe hands the call to an AI assistant, and chat bubbles handle a package delivery automatically.">
</p>

---

## Quick Start

### 1. Install

```bash
npx skills add oil-oil/oil-video
```

Installs the skill and all 3 free styles together.

<details>
<summary>Manual installation</summary>

Clone this repository and copy the skill folders into your agent's skills directory.

</details>

### 2. Try a prompt

- **Explainer (Infinite Whiteboard):**
  ```text
  Use Oil Video with Infinite Whiteboard to make a 15-second explainer showing how afternoon caffeine affects sleep, with a timeline and decay curve.
  ```
- **Software demo (macOS Style):**
  ```text
  Use Oil Video with macOS Style to make a 15-second feature demo from these screenshots, keeping the real UI intact.
  ```
- **Mobile demo (iOS Style):**
  ```text
  Use Oil Video with iOS Style to make a 12-second mobile demo showing a swipe-to-answer AI call screen handling a delivery automatically.
  ```

### Requirements

Requires **Node.js**, **Chrome / Chromium**, **FFmpeg**, and **ffprobe** (plus **Ruby** only for validating custom styles). Verified on macOS; Linux and Windows are not yet verified on real hardware. See [Environment & Dependencies](skills/oil-video/README.md#兼容性与依赖).

---

## Core Capabilities

1. **Motion that feels natural.** Elements ease smoothly with realistic acceleration instead of popping in or moving robotically.
2. **Seamless match cuts.** An element from one shot carries directly into the next—no black gaps or jarring cuts.
3. **Synced to your voiceover (Pro).** Camera zooms, visuals, and subtitles arrive on the word, with line-by-line re-renders.
4. **Automatic video review.** Automatically catches and fixes tiny text, rushed captions, and mistimed audio before delivery—also works on existing videos.

Includes commercially usable sound effects and music (CC0 1.0, no attribution required) and original wallpapers. You can also extract color and pacing from reference videos you have the rights to use, or build custom styles.

---

## Free vs. Pro

| Included | Free (MIT) | Pro |
| --- | :---: | :---: |
| Promos, product demos & explainers + commercially usable sound effects, music & wallpapers | ✓ | ✓ |
| Automatic video review: catch and fix tiny text, rushed captions & mistimed sound | ✓ | ✓ |
| Extract color & pacing from reference videos you have the rights to use, or build custom styles | ✓ | ✓ |
| Commercial use (skill code & exported videos) | ✓ | ✓ (exported videos) |
| Official styles (name a style in your prompt to apply it) | **3 styles** (Infinite Whiteboard, macOS Style, iOS Style) | **All 6 styles** (+Notion Style, Retro Windows Style, Color 3D & future updates) |
| **Voiceover visuals & subtitles:** import an edited video or audio track for word-synced visuals, subtitles & speaker layouts, with line-by-line re-renders | | ✓ |

> **Voiceover note (Pro):** Edit out mistakes and long silences before importing (auto rough-cut is not included). Audio and video stay local; transcribed text goes only to your configured AI model. Currently verified on macOS with Chinese narration.

**Pro pricing:** **¥99 one-time** (no subscription), **coming soon** at **[video.oiloil.org](https://video.oiloil.org)**.

---

## License & Credits

- Code & original wallpapers: [MIT License](LICENSE)
- Built-in audio (CC0 1.0, no attribution required) & icon notices: [Third-Party Licenses](skills/oil-video/kit/THIRD_PARTY_LICENSES.md)
- Header hero cat photo: [*Cat in Efremov, Russia1*](https://commons.wikimedia.org/wiki/File:Cat_in_Efremov,_Russia1.jpg) by Юрий Д.К. ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)), cropped
- macOS Style preview photo: *Porto Alegre - Brazil Landscape-Night* by Felipe Valduga ([CC BY 2.0](https://creativecommons.org/licenses/by/2.0/)), cropped and retouched
- Trademark notice: macOS, iOS, Windows, and Notion are used purely to describe visual interface styles; Oil Video is not affiliated with Apple, Microsoft, or Notion.
- Website: [video.oiloil.org](https://video.oiloil.org)
