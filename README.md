English · [中文](README.zh-CN.md)

<p align="center">
  <img src="./assets/readme/readme-hero-en.png" width="100%" alt="CH Video: Motion videos with real craft — a whiteboard explainer placing a torn line of text, a cat photo cutout, a voice waveform strip, and a misty mountain filmstrip wired into a multimodal model with a sticky note showing what it found.">
</p>

# CH Video

[![GitHub Stars](https://img.shields.io/github/stars/LawyerCH/ch-video-skill?style=flat-square&color=0b0b0c)](https://github.com/LawyerCH/ch-video-skill/stargazers) [![License: MIT](https://img.shields.io/github/license/LawyerCH/ch-video-skill?style=flat-square&color=0077b6)](LICENSE) [![Version](https://img.shields.io/badge/version-1.0.1-0b7285?style=flat-square)](skills/ch-video/SKILL.md)

An open-source motion graphics video skill for Claude Code, Codex, Cursor, and other `SKILL.md`-compatible AI agents. Describe what you want to say, and the agent writes the script, designs the visuals, paces the motion, scores the sound, and reviews the finished film with `look`.

The default path is a **Chinese voiceover short**: one `deliver` run produces three deliverables — **the film `final.mp4`, a podcast-ready audio track `final.mp3`, and a standalone subtitle file `final.srt`**. You can also make silent motion videos with text and sound effects, and pick a built-in style when you want one.

**[Deliverables](#three-deliverables-in-one-run)** · **[Built-in Styles](#4-built-in-styles)** · **[Quick Start](#quick-start)** · **[Core Capabilities](#core-capabilities)** · **[Development Guide](DEVELOPMENT.md)** · **[License & Credits](#license--credits)**

---

## Three deliverables in one run

`deliver` exports the same timeline into three files:

| Deliverable | Path | Purpose |
| --- | --- | --- |
| Film | `out/final.mp4` | 16:9 or vertical as needed, 1080p or 4K, 60 fps, H.264 + AAC |
| Podcast audio | `out/final.mp3` | Full mix (voiceover, foley, music), 48 kHz stereo, ready for podcast upload |
| Standalone subtitles | `out/final.srt` | UTF-8 SRT on the same timeline as on-screen captions; can also be exported alone with `subtitles` |

Subtitles come from one of two sources: the project's `subtitles.srt` if present, otherwise the visible `[data-oil-subtitle]` caption element is sampled against the real `renderAt(t)` timeline. Delivery passes a three-file check (subtitle cue count, last cue timing, non-empty audio track, loudness) before it counts as done.

The voiceover track can be your own recording or synthesized with Alibaba Cloud Bailian CLI (`bl speech synthesize`, using your own account and billed calls). For silent videos only `final.mp4` is delivered; `final.mp3` is generated when there is audio.

---

## 4 built-in styles

Name a style in your prompt to apply it, or leave the style open and let the agent choose. All four ship under the MIT license:

### 1. Legal Brief (`legal-brief`, verified)

Red-pen annotations, rules, margin notes, and seals on a codex page. Built for legal explainers, legal-document coaching, and policy briefings. Six interchangeable layouts: statute breakdown, deadline reminder, clause rewrite, risk checklist, two-sheet policy comparison, and process timeline.

<p align="center">
  <img src="./skills/ch-video/styles/legal-brief/scenes.jpg" width="100%" alt="Legal Brief style examples: statute breakdown, deadline reminder, employment-contract clause rewrite, loan-note risk checklist, childcare-subsidy two-sheet comparison, and medical-insurance timeline.">
</p>

### 2. Infinite Whiteboard (`freeform-canvas`, verified)

Photos, torn notes, audio strips, filmstrips, and sticky notes placed on a clean white canvas in their own native forms, building up as the story unfolds. For explainers and product demos.

<p align="center">
  <img src="./assets/readme/freeform-canvas-en.gif" width="100%" alt="Infinite Whiteboard preview: labeled cat and dog photos, a torn paper note, a cursor dragging a correction badge to adjust an AI guessing slider, a 10,000-photo filmstrip, a cutout of an unseen Shiba Inu, and a sticky note explain how AI learns cats and dogs.">
</p>

### 3. macOS Style (`macos-desktop`, verified)

Desktop view with translucent windows over wallpaper, showing live cursor and UI changes. For software demos and workplace stories.

<p align="center">
  <img src="./assets/readme/macos-desktop.gif" width="100%" alt="macOS Style preview: clicking Enhance inside a desktop Photos window transforms a dim city skyline into a bright, detailed night photo.">
</p>

### 4. iOS Style (`ios-mobile`, candidate)

Full-screen mobile interface driven by tap, drag, swipe, and pinch gestures. For app demos, messaging flows, and vertical shorts. As a candidate style, preview it against your subject and aspect ratio before relying on it.

<p align="center">
  <img src="./assets/readme/ios-mobile.gif" width="100%" alt="iOS Style preview: an incoming unknown call appears on a mobile screen, a swipe hands the call to an AI assistant, and chat bubbles handle a package delivery automatically.">
</p>

---

## Quick Start

### 1. Install

```bash
npx skills add LawyerCH/ch-video-skill
```

On Windows PowerShell use `npx.cmd skills add LawyerCH/ch-video-skill`.

<details>
<summary>Manual installation</summary>

Clone this repository and copy the whole `skills/ch-video` folder into your agent's skills directory; no splitting needed.

</details>

### 2. Try a prompt

- **Legal explainer voiceover (Legal Brief):**
  ```text
  Use CH Video with Legal Brief to make a 25-second Chinese voiceover explainer on Article 587 of the PRC Civil Code (the deposit penalty rule), and deliver the film, MP3, and SRT.
  ```
- **AI explainer (Infinite Whiteboard):**
  ```text
  Use CH Video with Infinite Whiteboard to make a 15-second AI explainer showing how AI learns to tell cats and dogs apart, using photos, paper notes, a filmstrip, and a sticky note.
  ```
- **Software demo (macOS Style):**
  ```text
  Use CH Video with macOS Style to make a 15-second feature demo from these screenshots, keeping the real UI intact.
  ```
- **Mobile demo (iOS Style):**
  ```text
  Use CH Video with iOS Style to make a 12-second mobile demo showing a swipe-to-answer AI call screen handling a delivery automatically.
  ```

### Requirements

Requires **Node.js 22+**, **Chrome / Chromium**, **FFmpeg**, and **ffprobe** (plus **Ruby** and YAML only for validating custom styles). Voiceover synthesis optionally uses the Bailian CLI (`bl`); it is not needed if you use your own recording or make a silent film. Verified on macOS and Windows 11; Linux has not yet been verified on real hardware. See [Environment & Dependencies](skills/ch-video/README.md#兼容性与依赖).

---

## Core Capabilities

1. **Voiceover fast path with three deliverables.** Write a script, synthesize or supply a voice track, pace the visuals and captions to that timeline, and let `deliver` emit `final.mp4`, `final.mp3`, and `final.srt` together.
2. **Motion that feels natural.** Elements ease with real acceleration instead of popping in or moving robotically; one element can carry seamlessly into the next shot.
3. **A cursor that actually moves things.** In cursor-driven styles such as Infinite Whiteboard and macOS Style, the cursor grabs, carries, flicks, or presses items, and whatever it touches reacts.
4. **Automatic video review.** `look` checks for tiny text, rushed captions, mistimed audio, and visual suspects with flagged frames and comparisons. Rerun it after fixes, or review any existing mp4.
5. **Subtitles get room first.** The bottom quarter of the frame (75%–100% height) is reserved for background or disposable atmosphere; captions sit over it, so phone viewers can read every word.
6. **Assets, cutouts, and a storyboard canvas.** Built-in offline CC0 sound effects, music, and wallpapers; automatic photo cutouts and paper/sticker looks; web capture; and a board canvas to review structure before rendering.
7. **Extensible styles.** Learn color and pacing from reference videos you have the rights to use, or build your own style package with the style specification.

---

## Development & Contributing

Repository layout, versioning, coding conventions, the test checklist, documentation rules, and license compliance are documented in the **[Development Guide](DEVELOPMENT.md)**.

- Skill entry: [skills/ch-video/SKILL.md](skills/ch-video/SKILL.md)
- Voiceover fast path: [skills/ch-video/references/voiceover.md](skills/ch-video/references/voiceover.md)
- Web animation engine: [skills/ch-video/references/api-cheatsheet.md](skills/ch-video/references/api-cheatsheet.md)
- Style specification: [skills/ch-video/references/style-spec.md](skills/ch-video/references/style-spec.md)
- Troubleshooting & low-level commands: [skills/ch-video/references/troubleshooting.md](skills/ch-video/references/troubleshooting.md)

---

## License & Credits

- Code, documentation & original wallpapers: [MIT License](LICENSE). This project is adapted from [Oil Video](https://github.com/oil-oil/oil-video) (MIT, Copyright (c) 2026 oil-oil); the original copyright and permission notice are retained, and CH Video modifications are listed in [NOTICE](NOTICE.md).
- Built-in audio (CC0 1.0) & icon notices: [Third-Party Licenses](skills/ch-video/kit/THIRD_PARTY_LICENSES.md)
- Bundled Infinite Whiteboard font subsets (SIL OFL 1.1 — Noto Sans SC, Noto Serif SC, renamed IBM Plex Mono subset, Instrument Serif Italic): [freeform-canvas/fonts/README.md](skills/ch-video/styles/freeform-canvas/fonts/README.md)
- Header hero & iOS Style `scenes.jpg` cat photo: [*Cat in Efremov, Russia1*](https://commons.wikimedia.org/wiki/File:Cat_in_Efremov,_Russia1.jpg) by Юрий Д.К. ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)), cropped
- iOS Style `scenes.jpg` dog photo: [*Dog in Wae Rebo village, Flores Island, Indonesia, 20250824 0720 2989*](https://commons.wikimedia.org/wiki/File:Dog_in_Wae_Rebo_village,_Flores_Island,_Indonesia,_20250824_0720_2989.jpg) by Jakub Hałun ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)), cropped
- macOS Style `scenes.jpg` photos:
  - [*Porto Alegre - Brazil Landscape-Night*](https://commons.wikimedia.org/wiki/File:Porto_Alegre_-_Brazil_Landscape-Night.jpg) by Felipe Valduga ([CC BY 2.0](https://creativecommons.org/licenses/by/2.0/)), cropped, retouched, billboard removed
  - [*Latte art at Balzac's*](https://commons.wikimedia.org/wiki/File:Latte_art_at_Balzac%27s.jpg) by Linda N. ([CC BY 2.0](https://creativecommons.org/licenses/by/2.0/)), cropped
  - [*Pre-roasted Coffee Beans (11516809276)*](https://commons.wikimedia.org/wiki/File:Pre-roasted_Coffee_Beans_(11516809276).jpg) by Paul Galow ([CC BY 2.0](https://creativecommons.org/licenses/by/2.0/)), cropped
  - [*Madagascar’s southwestern coast along the Mozambique Channel*](https://images.nasa.gov/details/iss075e0085243) by NASA / Jessica Meir (`iss075e0085243`, NASA public media; does not imply NASA endorsement)
- Full per-style sample photo credits (including CC0 & public domain photos): [freeform-canvas](skills/ch-video/styles/freeform-canvas/CREDITS.md) · [macos-desktop](skills/ch-video/styles/macos-desktop/CREDITS.md) · [ios-mobile](skills/ch-video/styles/ios-mobile/CREDITS.md) · [legal-brief](skills/ch-video/styles/legal-brief/CREDITS.md)
- Trademark notice: macOS, iOS, and Windows are used purely to describe visual interface styles; CH Video is not affiliated with Apple or Microsoft.
