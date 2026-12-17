import { parseArgs } from "node:util";
import { mkdir, readFile, writeFile, cp, readdir } from "node:fs/promises";
import { resolve, join } from "node:path";
import "../engine/stage.js";
import { three, spatial, aurora, prism, canvas, shared, cyan, optics, repo } from "./engines.mjs";
const {
  values: { ratio, accent, srt, style: rawStyle, ink, background, darkSurface, onAccent },
  positionals: [target],
} = parseArgs({
  allowPositionals: true,
  options: {
    style: { type: "string", default: "piko" },
    ratio: { type: "string", default: "16:9" },
    accent: { type: "string", default: "#00C4FF" },
    ink: { type: "string" },
    background: { type: "string" },
    darkSurface: { type: "string" },
    onAccent: { type: "string" },
    srt: { type: "string" },
  },
});
const style = rawStyle === "piko" || rawStyle === "whitebox" ? "cyan" : rawStyle;
if (
  !target || !["cyan", "aurora", "prism", "3d"].includes(style) ||
  !Object.hasOwn(OilVideo.ratios, ratio) ||
  [accent, ink, background, darkSurface, onAccent].some(v => v != null && !/^#[\da-f]{6}$/i.test(v))
)
  throw Error(
    'init.mjs target [--style piko|cyan|whitebox|aurora|prism|3d] [--ratio 16:9] [--accent "#00C4FF"] [--ink "#070809"] [--background "#ffffff"] [--darkSurface "#15171a"] [--onAccent "#070809"] [--srt path]',
  );
if (style === "aurora" && (darkSurface != null || onAccent != null))
  throw Error("style aurora does not support --darkSurface/--onAccent; use --accent, --background, --ink");
if (style === "prism" && (darkSurface != null || onAccent != null))
  throw Error("style prism does not support --darkSurface/--onAccent; use --accent, --background, --ink");
if (style === "3d" && onAccent != null)
  throw Error("style 3d does not support --onAccent; use --accent, --ink, --background, --darkSurface");
const dir = resolve(target);
const seconds = (s) =>
  s.split(":").reduce((a, b) => a * 60 + Number(b.replace(",", ".")), 0);
const glass = style === "prism";
const dark = style === "aurora";
const depth = style === "3d";
const cues = srt
  ? (await readFile(srt, "utf8"))
      .trim()
      .split(/\r?\n\s*\r?\n/)
      .map((block) => {
        const [, a, b, label] =
          block.match(/([\d:,\.]+)\s*-->\s*([\d:,\.]+).*\r?\n([\s\S]+)/) || [];
        if (!label || !(seconds(a) < seconds(b))) throw Error("bad SRT");
        return {
          start: seconds(a),
          end: seconds(b),
          label: label.replace(/\s+/g, " "),
        };
      })
  : glass ? [
      { start: 0, end: 1.5, label: "选一张原图" },
      { start: 1.5, end: 4, label: "保留暮色，画成油画" },
      { start: 4, end: 6, label: "对照原景" },
    ] : dark || depth ? [
      { start: 0, end: .9, label: "录制" },
      { start: .9, end: 3.7, label: "正在录制" },
      { start: 3.7, end: 4.8, label: "停止" },
      { start: 4.8, end: 8, label: "回放" },
      { start: 8, end: 10, label: "已保存" },
    ] : [
      { start: 0, end: 1.5, label: "聚焦起点" },
      { start: 1.5, end: 3.0, label: "轻触响应" },
      { start: 3.0, end: 4.6, label: "一帧成型" },
      { start: 4.6, end: 6.0, label: "落定成帧" },
    ];
await mkdir(dir, { recursive: true });
if ((await readdir(dir)).length) throw Error("target must be empty");
if (depth) await cp(join(three, "engine/THREE-LICENSE.txt"), join(dir, "engine/THREE-LICENSE.txt"));
const child = depth ? three : glass ? prism : dark ? aurora : null;
const studioCyan = [
  ...shared, "trace", "studio", "finish", "light", "type", "form", "atoms",
  "timeline", "camera", "cursors", "stage",
  "fit", "orbit", "device", "deck", "stepped", "ornaments",
];
const modules = depth ? ["stage", "sfx-events", ...spatial] : glass ? [...canvas, "prism"] : dark ? [...shared, ...optics] : studioCyan;
for (const key of modules) {
  const base = depth && spatial.includes(key) ? three : key === "prism" ? prism : dark && optics.includes(key) ? aurora : repo;
  await cp(join(base, "engine", key + ".js"), join(dir, "engine", key + ".js"));
}
await writeFile(
  join(dir, "index.html"),
  `<!doctype html>
<html lang="zh"><meta charset="UTF-8"><title>Oil Video</title>
<link rel="icon" href="data:,">
<style>body{margin:0;background:#18191a;display:grid;justify-items:center}canvas{max-width:100vw;max-height:94vh}input{width:75vw;accent-color:${accent}}</style>
<canvas></canvas><input aria-label="播放位置" type="range" min="0" value="0" step=".001">
${modules.map((k) => '<script src="engine/' + k + '.js"></script>').join("\n")}
<script src="film.js"></script>
<script>
if(!new URLSearchParams(location.search).has('render')){
 ${dark || depth || glass ? "window.assetsReady.then(() => draw(0))" : ""}
 const bar=document.querySelector('input')
 bar.max=window.duration
 let play=false,previous
 bar.oninput=()=>{play=false;draw(+bar.value)}
 onkeydown=e=>{
 if(e.code!=='Space'||e.repeat)return
 e.preventDefault()
 if(+bar.value>=duration)bar.value=0
 play=!play;previous=performance.now()
 }
 function tick(now){
 if(play){bar.value=+bar.value+Math.max(0,now-previous)/1000;previous=now;draw(+bar.value);if(+bar.value>=duration)play=false}
 requestAnimationFrame(tick)
 }
 requestAnimationFrame(tick)
}
</script></html>`,
);
const stylePreamble = (() => {
  if (dark) {
    const lines = [];
    if (background != null) lines.push(`const background = ${JSON.stringify(background)};`);
    if (ink != null) lines.push(`const slotPalette = ${JSON.stringify({ ink })};`);
    return lines.join("\n") + (lines.length ? "\n" : "");
  }
  if (glass) {
    const overrides = {};
    if (background != null) overrides.paper = background;
    if (ink != null) overrides.ink = ink;
    return Object.keys(overrides).length
      ? `const themeOverrides = ${JSON.stringify(overrides)};\n` : "";
  }
  if (depth) {
    const overrides = {};
    if (background != null) overrides.base = background;
    if (darkSurface != null) overrides.panel = darkSurface;
    if (ink != null) overrides.ink = ink;
    return Object.keys(overrides).length
      ? `const palette = ${JSON.stringify(overrides)};\n` : "";
  }
  return "";
})();
await writeFile(
  join(dir, "film.js"),
  child ? `const cues = ${JSON.stringify(cues, null, 2)};
const ratio = "${ratio}", accent = "${accent}";
${stylePreamble}${await readFile(join(child, "starter.js"), "utf8")}` : `const cues = ${JSON.stringify(cues, null, 2)}
const ratio = new URLSearchParams(location.search).get("ratio") || "${ratio}"
const [w, h] = OilVideo.ratios[ratio]
const tl = OilVideo.timeline(Math.ceil(Math.max(...cues.map(c => c.end)) * 60) / 60, w, h)
const { ease, clamp, smoothstep, lerp } = OilVideo
const d = Math.min(w, h)
tl.loop = tl.duration >= 2
tl.springCamera({ freq: 3.9, damping: .84, depthBlur: 1.5, drift: .55 })

// 6 秒 4 景别白盒子（Whitebox，原水湖蓝，默认 #00C4FF，支持 --accent/--background/--ink/--darkSurface/--theme 全片换色）工作室骨架：
// 用 tl.scene() + s.scenes() 原生景深穿镜/物理推滑/24 列像素洗串联全片，跨镜共享元素可用 OilVideo.slotRelay / s.relay。
const shotSpecs = [
  { size: "establishing", angle: "level", move: "push", focal: 35,
    box: { x: w * .22, y: h * .24, w: w * .56, h: h * .52 } },
  { size: "macro", angle: "left", move: "arc", focal: 85,
    box: { x: w * .30, y: h * .37, w: w * .40, h: h * .26 } },
  { size: "close", angle: "level", move: "push", focal: 50,
    box: { x: w * .18, y: h * .28, w: w * .64, h: h * .44 } },
  { size: "medium", angle: "right", move: "pull", focal: 50,
    box: { x: w * .24, y: h * .28, w: w * .52, h: h * .44 } },
]
let prevSceneEnd = 0
for (const [i, cue] of cues.entries()) {
  const start = i ? cue.start : 0
  const next = cues[i + 1]?.start ?? tl.duration
  const span = Math.max(1 / 60, next - start)
  const spec = shotSpecs[i % shotSpecs.length]
  const shotKey = "shot/" + i
  const kind = i === 2 ? "burst" : i === 3 ? "hold" : "breath"
  if (i === 0) {
    tl.scene(0, "s0", { kind })
    prevSceneEnd = 0
  } else {
    const mode = i % 4
    const useWash = mode === 3
    const rawDur = useWash ? Math.min(.48, span * .42) : Math.min(.46, span * .42)
    const transStart = Math.max(prevSceneEnd + 1 / 60, start)
    const transDur = Math.max(2 / 60, Math.min(rawDur, tl.duration - transStart - 1 / 60))
    if (transStart < tl.duration - 2 / 60 && transDur >= 2 / 60) {
      tl.scene(transStart, "s" + i, useWash
        ? { wash: true, duration: transDur, kind }
        : { direction: mode === 1 ? "in" : mode === 2 ? "up" : "left", duration: transDur, kind })
      prevSceneEnd = transStart + transDur
    } else {
      tl.scene(Math.max(prevSceneEnd + 1 / 60, start), "s" + i, { cut: true, kind, sound: false })
      prevSceneEnd = Math.max(prevSceneEnd + 1 / 60, start)
    }
  }
  tl.subject(shotKey, spec.box)
  if (i) tl.cut(start, { match: i === 2 ? "color" : "scale", from: "shot/" + (i - 1), to: shotKey, sound: false })
  const end = i + 1 === cues.length && tl.loop ? Math.max(start + .05, tl.duration - .45) : next
  tl.shot(start, {
    end,
    size: spec.size,
    subject: shotKey,
    angle: spec.angle,
    move: spec.move,
    focal: spec.focal,
    drift: .55,
    sound: false,
  })
  // 白盒子声音克制纪律：优先留白，仅在关键动作落点放置少量清脆物理触点音。
  if (i === 1 && span >= .4) {
    tl.sound("key", start + .16, { count: 4, interval: .09, gain: .52 })
    tl.sound("click", start + Math.min(.78, span * .58), { gain: .72 })
  } else if (i === 2) {
    tl.sound("bump", start + .04, { gain: .85 })
  }
}
if (tl.loop) {
  tl.focus(tl.duration, { x: w * .5, y: h * .5, zoom: 1, yaw: 0, pitch: 0, roll: 0, focal: 35 }, { sound: false })
  tl.bridge("loop", tl.duration - .35, { key: "studio", pre: 18, post: 18 })
}

function layout(index) {
  const { label } = cues[index]
  const len = Math.max(1, [...label].length)
  const size = Math.min(d * .095, (w * .74) / len)
  return { x: w * .5, y: h * .5, size }
}

function drawShot(index, s, t, state, ctx, w, h) {
  const cue = cues[index] ?? cues[0]
  const span = Math.max(1 / 60, cue.end - cue.start)
  const u = clamp((t - cue.start) / span)
  const mode = index % 4
  const size = layout(index).size
  const cx = w * .5, cy = h * .5

  if (mode === 2) {
    // 镜 3 · 英雄拍：全屏品牌色爆发 + 展示级大字升起（下一镜由引擎原生 24 列像素洗翻出）。
    s.box(-w * .5, -h * .5, w * 2, h * 2, s.accent, 0, { bleed: true })
    s.atoms.dotMatrixField(t, {
      cols: 14, rows: 8, mode: "grid", dotRadius: 2.6,
      color: s.onAccent + "38", accent: s.white, focusIndex: [7, 4],
    })
    s.type({
      text: cue.label, tier: "display", x: cx, y: cy, u: smoothstep(u * 1.55),
      size: Math.min(d * .22, (w * .8) / Math.max(2, [...cue.label].length)),
      color: s.onAccent, align: "center", font: "swiss", mode: "rise", hero: true, key: "hero/title",
    })
    return
  }

  s.backdrop({ base: s.white, intensity: .92 })

  if (mode === 0) {
    // 镜 1 · 定场：纯白无影棚展台 + 点阵空间 + 轻量化白窗、品牌高亮与工程虚线锚点。
    s.atoms.dotMatrixField(t, {
      cols: 14, rows: 8, mode: "grid", dotRadius: 2.4, focusIndex: [7, 4], opacity: .55,
    })
    const enter = ease.snap(clamp(u * 1.25))
    const win = {
      x: w * .22, y: h * .24 + (1 - enter) * d * .08,
      w: w * .56, h: h * .52,
    }
    s.surface(win, { elevation: 1.0, material: "paper", radius: 24, key: "hero/window", hero: true })
    for (let k = 0; k < 3; k++) {
      s.box(win.x + 32 + k * 24, win.y + 30, 14, 14, k ? s.ink + "30" : s.accent, 7)
    }
    s.line(win.x, win.y + 74, win.x + win.w, win.y + 74, s.ink + "1f", 1.5)
    s.guide("hero/window", { style: "draft", handle: 14, opacity: .35 + .65 * enter })
    const bandW = (win.w - 96) * enter
    if (bandW > 2) {
      s.box(win.x + 48, win.y + 102, bandW, win.h * .28, s.accent, 14)
    }
    const label = cue.label
    ctx.save()
    ctx.globalAlpha *= .2 + .8 * smoothstep(u * 1.6)
    s.text(label, cx, win.y + win.h * .68, Math.min(size, d * .084), s.ink, "center", win.w * .84, 620, { key: "label/" + index })
    ctx.restore()
  } else if (mode === 1) {
    // 镜 2 · 微距：3D 侧倾聚焦单条炭黑指令交互条（自然打字 + 双光流汇合 + 发送变形）。
    s.atoms.dotMatrixField(t, {
      cols: 12, rows: 7, mode: "grid", dotRadius: 2.2, opacity: .42,
    })
    const barW = w * .33, barH = Math.max(82, d * .108)
    const bar = { x: cx - barW * .5, y: cy - barH * .5, w: barW, h: barH, r: barH * .32 }
    const shell = { x: w * .28, y: h * .32, w: w * .44, h: h * .36 }
    s.surface(shell, { elevation: 1.05, material: "ink", radius: 26, key: "hero/macro", hero: true })
    s.guide("hero/macro", { style: "draft", handle: 12 })
    const beamU = smoothstep((u - .42) / .34)
    const rippleU = smoothstep((u - .64) / .32)
    const sendU = smoothstep((u - .66) / .18)
    s.atoms.promptBar(bar, {
      text: cue.label, t, typeProgress: smoothstep(u / .56),
      attachment: { color: s.accent, pop: smoothstep(u / .28) },
      beam: beamU, ripple: rippleU, sending: sendU,
    }, { dark: false })
  } else {
    // 镜 4 · 落定成帧：像素洗翻出纯白展台，受光画布与高亮点滑入落定。
    s.atoms.dotMatrixField(t, { cols: 14, rows: 8, mode: "grid", dotRadius: 2.3, opacity: .45 })
    const slide = (1 - ease.snap(clamp(u * 1.45))) * d * .08
    const slab = { x: w * .23, y: h * .28 + slide, w: w * .54, h: h * .44, r: 22 }
    s.surface(slab, { elevation: 1.15 * ease.snap(clamp(u * 1.5)), material: "paper", key: "hero/landing", hero: true })
    s.guide("hero/landing", { style: "draft", handle: 12, opacity: smoothstep((u - .18) / .45) })
    const barW = slab.w * .24 * ease.snap(clamp(u * 1.6))
    s.box(cx - barW * .5, slab.y + slab.h * .32, Math.max(8, barW), 10, s.accent, 5)
    const label = cue.label
    s.text(label, cx, slab.y + slab.h * .58, Math.min(size, d * .082), s.ink, "center", slab.w * .84, 620, { key: "label/" + index })
  }
}

const views = new Proxy({}, {
  get(_, name) {
    const idx = Number(String(name).replace(/^s/, ""))
    return (s, t, state, ctx, w, h) => drawShot(Number.isInteger(idx) && cues[idx] ? idx : 0, s, t, state, ctx, w, h)
  },
})

OilVideo.mount({
  tl, ratio, accent: "${accent}",
  ...${JSON.stringify({ ink, background, darkSurface, onAccent })},
  light: { dir: [-0.46, -0.78, 0.92], softness: 0.45 },
  // 极克制微颗粒 + 零暗角保持纯白通透；软件微距演示优先纯干拟音留白，需低声量脆脉冲可加：
  // bgm: { preset: "whitebox-crisp", bpm: 108, energy: 0.26, gain: -13, duck: true },
  // 概念/情绪短片可改用 whitebox-minimal（98 BPM，energy 0.28，gain -12）。
  finish: { grain: 0.009, halation: 0.04, vignette: 0, aberration: 0.2, look: "cyan" },
  draw(s, t, state, ctx, w, h) {
    s.scenes(state, views)
  },
})
`,
);

await mkdir(join(dir, "assets"));
const template = await readFile(new URL("../templates/storyboard.md", import.meta.url), "utf8");
const duration = Math.ceil(Math.max(...cues.map(c => c.end)) * 60) / 60;
const shots = cues.map(({ start, end, label }, i) => {
  const id = String(i + 1).padStart(2, "0");
  const cyanBeat = ["纯白画面里弹出主标题和参考线，快速抓住注意力", "镜头拉近到输入框，展示一条指令如何触发画面变化", "大字铺满主题色，把最核心的一句话打出来", "蓝色方块斜着扫过清场，回到干净的纯白画面落版"][i % 4];
  return `### ${id} | ${start}–${end}s | ${label}（${Number((end - start).toFixed(6))}s）\n\n${srt ? "字幕" : depth ? "屏幕" : glass ? "输入框" : dark ? "字拍" : cyanBeat}「${label}」。`;
});
const intro = depth ? `# 旋转屏幕

${duration}s · ${ratio} · 60 fps

## 视觉风格

金属屏框随字拍倾转，${accent} 字色。

` : glass ? `# Prism · 输入与反馈

${duration}s · ${ratio} · 60 fps

## 视觉风格

暖纸、光谱玻璃与 ${accent} 提交键。

` : dark ? `# 一段声音的旅程

${duration}s · ${ratio} · 60 fps

## 视觉风格

暗场白字，${accent} 点阵随声音展开。

` : `# Piko · 短片分镜草案

${duration}s · ${ratio} · 60 fps

## 导演六问

- **一句话**：把产品最核心的亮点，用干净利落的镜头变化讲清楚。
- **最吸睛的画面**：铺满主题色的大字高潮帧，随后一整片像素方块斜着扫过，切回干净的纯白画面。
- **开头怎么抓人**：前 1.5 秒白底加极细参考线，主标题直接立住焦点。
- **高潮怎么出**：推镜进入满屏主题色，大字逐字浮现并配一声干脆重音。
- **视觉节奏**：从拉近交互、放大细节，到铺满高亮、清爽收尾，全程有远近对比。
- **怎么收尾**：方块扫过回到纯白展台，品牌与核心信息轻轻落定。

## 视觉风格

Piko 风格：通透纯白底、细虚线参考与主题色（${accent}）高亮焦点，干净克制的微交互与干脆拟音。

`;
await writeFile(join(dir, "storyboard.md"), intro + "## 分镜与动效\n\n" + shots.join("\n\n") + "\n");
