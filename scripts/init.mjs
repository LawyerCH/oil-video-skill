import { parseArgs } from "node:util";
import { mkdir, readFile, writeFile, cp, readdir } from "node:fs/promises";
import { resolve, join } from "node:path";
import "../engine/stage.js";
import { three, spatial, aurora, prism, canvas, shared, cyan, optics, repo } from "./engines.mjs";
const {
  values: { ratio, accent, srt, style, ink, background, darkSurface, onAccent },
  positionals: [target],
} = parseArgs({
  allowPositionals: true,
  options: {
    style: { type: "string", default: "cyan" },
    ratio: { type: "string", default: "16:9" },
    accent: { type: "string", default: "#00C4FF" },
    ink: { type: "string" },
    background: { type: "string" },
    darkSurface: { type: "string" },
    onAccent: { type: "string" },
    srt: { type: "string" },
  },
});
if (
  !target || !["cyan", "aurora", "prism", "3d"].includes(style) ||
  !Object.hasOwn(OilVideo.ratios, ratio) ||
  [accent, ink, background, darkSurface, onAccent].some(v => v != null && !/^#[\da-f]{6}$/i.test(v))
)
  throw Error(
    'init.mjs target [--style cyan|aurora|prism|3d] [--ratio 16:9] [--accent "#00C4FF"] [--ink "#070809"] [--background "#ffffff"] [--darkSurface "#15171a"] [--onAccent "#070809"] [--srt path]',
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

// 6 秒 4 景别 HUMAN3.0 水湖蓝工作室骨架：白展台虚线定场 → 微距指令交互 → 满屏水湖蓝英雄字拍与像素洗 → 径向波纹落定成帧。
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
tl.scene(0, "studio", { kind: "breath" })
for (const [i, cue] of cues.entries()) {
  const start = i ? cue.start : 0
  const next = cues[i + 1]?.start ?? tl.duration
  const spec = shotSpecs[i % shotSpecs.length]
  const shotKey = "shot/" + i
  tl.subject(shotKey, spec.box)
  if (i) tl.cut(start, { match: i === 2 ? "color" : "scale", from: "shot/" + (i - 1), to: shotKey, sound: true })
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
  const kind = i === 2 ? "burst" : i === 3 ? "hold" : "breath"
  tl.beat(start, kind, i === 2 ? start + .08 : undefined)
  if (i === 1 && next - start >= .4) {
    tl.sound("key", start + .12, { count: 4, interval: .085, gain: .6 })
    tl.sound("click", start + Math.min(.78, (next - start) * .56), { gain: .78 })
  } else if (i === 2) {
    tl.sound("bump", start + .04).sound("tone", start + .06, { freqs: [330, 494, 659], interval: .07 })
  } else {
    tl.sound("tone", start, { freq: [440, 554, 659, 494][i % 4], gain: .65 })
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

OilVideo.mount({
  tl, ratio, accent: "${accent}",
  ...${JSON.stringify({ ink, background, darkSurface, onAccent })},
  light: { dir: [-0.46, -0.78, 0.92], softness: 0.45 },
  finish: { grain: 0.014, halation: 0.07, vignette: 0.02, aberration: 0.3, look: "cyan" },
  draw(s, t, state, ctx, w, h) {
    let index = 0
    for (let j = 1; j < cues.length; j++) if (t >= cues[j].start) index = j
    const cue = cues[index]
    const span = Math.max(1 / 60, cue.end - cue.start)
    const u = clamp((t - cue.start) / span)
    const mode = index % 4
    const size = layout(index).size
    const cx = w * .5, cy = h * .5

    if (mode === 2) {
      // 镜 3 · 英雄拍：全屏水湖蓝爆发 + 展示级大字升起 + 24 列硬边像素洗收束。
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
      if (u > .74) {
        s.pixelWash(smoothstep((u - .74) / .26), w, h, s.white, { cols: 24, seed: 37 })
      }
      return
    }

    s.backdrop({ base: s.white, intensity: .96 })

    if (mode === 0) {
      // 镜 1 · 定场：纯白无影棚展台 + 点阵空间 + 轻量化白窗、水湖蓝高亮与工程虚线锚点。
      s.atoms.dotMatrixField(t, {
        cols: 14, rows: 8, mode: "grid", dotRadius: 2.4, focusIndex: [7, 4], opacity: .62,
      })
      const enter = ease.snap(clamp(u * 1.25))
      const win = {
        x: w * .22, y: h * .24 + (1 - enter) * d * .08,
        w: w * .56, h: h * .52,
      }
      s.panel(win.x, win.y, win.w, win.h, false, { dots: true, key: "hero/window", hero: true })
      for (let k = 0; k < 3; k++) {
        s.box(win.x + 32 + k * 24, win.y + 30, 14, 14, k ? s.ink + "30" : s.accent, 7)
      }
      s.line(win.x, win.y + 74, win.x + win.w, win.y + 74, s.ink + "1f", 1.5)
      s.guide("hero/window", { style: "draft", handle: 14, opacity: .35 + .65 * enter })
      // 水湖蓝高亮横带随进度展开，建立鲜明 HUMAN3.0 视觉锚点。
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
        cols: 12, rows: 7, mode: "grid", dotRadius: 2.2, opacity: .45,
      })
      const barW = w * .33, barH = Math.max(82, d * .108)
      const bar = { x: cx - barW * .5, y: cy - barH * .5, w: barW, h: barH, r: barH * .32 }
      const shell = { x: w * .28, y: h * .32, w: w * .44, h: h * .36 }
      s.surface(shell, { elevation: 1.35, material: "ink", radius: 26, key: "hero/macro", hero: true })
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
      // 镜 4 · 落定成帧：径向波纹自水湖蓝翻回白展台，受光画布与高亮点滑入落定。
      const flipU = .05 + .95 * smoothstep(u / .52)
      const slide = (1 - ease.snap(clamp(u * 1.45))) * d * .1
      const slab = { x: w * .23, y: h * .28 + slide, w: w * .54, h: h * .44, r: 22 }
      s.hero("hero/landing", slab.x, slab.y, slab.w, slab.h)
      s.atoms.rippleMask({ x: cx, y: cy }, flipU,
        () => {
          s.box(-w * .5, -h * .5, w * 2, h * 2, s.accent, 0, { bleed: true })
        },
        () => {
          s.backdrop({ base: s.white, intensity: .96 })
          s.atoms.dotMatrixField(t, { cols: 14, rows: 8, mode: "grid", dotRadius: 2.3, opacity: .5 })
          s.surface(slab, { elevation: 1.55 * ease.snap(clamp(u * 1.5)), material: "paper", key: "hero/landing", hero: true })
          s.guide("hero/landing", { style: "draft", handle: 12, opacity: smoothstep((u - .18) / .45) })
          const barW = slab.w * .24 * ease.snap(clamp(u * 1.6))
          s.box(cx - barW * .5, slab.y + slab.h * .32, Math.max(8, barW), 10, s.accent, 5)
          const label = cue.label
          s.text(label, cx, slab.y + slab.h * .58, Math.min(size, d * .082), s.ink, "center", slab.w * .84, 620, { key: "label/" + index })
        },
      )
    }
  },
})
`,
);

await mkdir(join(dir, "assets"));
const template = await readFile(new URL("../templates/storyboard.md", import.meta.url), "utf8");
const duration = Math.ceil(Math.max(...cues.map(c => c.end)) * 60) / 60;
const shots = cues.map(({ start, end, label }, i) => {
  const id = String(i + 1).padStart(2, "0");
  const cyanBeat = ["定场 · 白展台虚线白窗", "微距 · 炭黑指令微交互", "英雄拍 · 满屏水湖蓝与像素洗", "落定成帧 · 径向波纹回白"][i % 4];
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

` : `# HUMAN3.0 水湖蓝 · 4 景别工作室骨架

${duration}s · ${ratio} · 60 fps

## 导演六问

- **一句话**：把核心交互与视觉焦点在一镜一变化里清晰立住。
- **一个画面**：满屏 ${accent} 上的展示级主标题，随后由 24 列硬边像素洗与径向波纹翻回白展台。
- **钩子**：前 1.5 秒点阵空间与工程细虚线锚点直接锁定轻量化白窗与主标题。
- **英雄拍**：第 3.0 秒硬切满屏 ${accent}，展示字逐字遮罩升起并与低频冲击重合。
- **隐喻**：指令双光流汇合、24 列硬边像素洗与径向波纹表达从触发到落定。
- **收尾**：第 4.6 秒波纹翻回纯白展台，受光画布与高亮点滑入落定并保持微推收束。

## 工作室分镜四要素

- **视觉资产与分层清单**：按需在 assets/ 放入真实产品截图或 Nano Banana 分层图（A01/A02），保持主角造型与配色统一。
- **连续空间穿镜锚点**：镜 1 白窗中轴锚点 → 镜 2 炭黑指令条发送键 → 镜 3 水湖蓝满屏字拍 → 镜 4 中心径向波纹翻回白展台。
- **BPM 拍点与骤停留白**：116 BPM 四段弧线，镜 2 键击收束后留短呼吸，第 3.0s 英雄拍重音落地。
- **景别跳跃与收尾闭环**：定场（35mm）→ 微距侧倾（85mm）→ 特写字拍（50mm）→ 中景拉回（50mm）闭环。

## 视觉风格

纯白无影棚受光展台、${accent} 水湖蓝高亮与工程虚线角点、轻量化白/炭黑界面微交互、24 列硬边像素洗与微颗粒成片层。

`;
await writeFile(join(dir, "storyboard.md"), intro + "## 分镜与动效\n\n" + shots.join("\n\n") + "\n");
