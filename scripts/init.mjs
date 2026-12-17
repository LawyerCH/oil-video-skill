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
      { start: 0, end: 1.5, label: "构造生长" },
      { start: 1.5, end: 3.0, label: "0.01 mm" },
      { start: 3.0, end: 4.6, label: "精确成型" },
      { start: 4.6, end: 6.0, label: "落定成帧" },
    ];
await mkdir(dir, { recursive: true });
if ((await readdir(dir)).length) throw Error("target must be empty");
if (depth) await cp(join(three, "engine/THREE-LICENSE.txt"), join(dir, "engine/THREE-LICENSE.txt"));
const child = depth ? three : glass ? prism : dark ? aurora : null;
const studioCyan = [
  ...shared, "trace", "studio", "finish", "light", "type", "form",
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

// 6 秒 4 景别无控件水湖蓝骨架：定场（制图生长）→ 微距（精度刻度）→ 英雄大字（单次满屏蓝）→ 动作落点。
const shotSpecs = [
  { size: "establishing", angle: "level", move: "push", focal: 35,
    box: { x: w * .22, y: h * .24, w: w * .56, h: h * .52 } },
  { size: "macro", angle: "left", move: "arc", focal: 85,
    box: { x: w * .34, y: h * .34, w: w * .32, h: h * .32 } },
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
  if (i === 2) tl.sound("bump", start + .04).sound("tone", start + .06, { freqs: [330, 494, 659], interval: .07 })
  else tl.sound("tone", start, { freq: [440, 554, 659, 494][i % 4], gain: .65 })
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
      // 英雄拍：全片唯一一次大面积水湖蓝爆发 + 展示级大字。
      s.box(-w * .5, -h * .5, w * 2, h * 2, s.accent, 0, { bleed: true })
      s.form.dotField({ x: w * .08, y: h * .14, w: w * .84, h: h * .72 }, t, {
        cols: 18, rows: 9, seed: 23, mode: "radial", progress: smoothstep(u * 2.2),
        color: s.onAccent, accent: s.white, radius: 2.6,
      })
      s.type({
        text: cue.label, tier: "display", x: cx, y: cy, u: smoothstep(u * 1.6),
        size: Math.min(d * .22, (w * .8) / Math.max(2, [...cue.label].length)),
        color: s.onAccent, align: "center", font: "swiss", mode: "rise", hero: true, key: "hero/title",
      })
      return
    }

    s.backdrop({ base: s.white, intensity: .95 })

    if (mode === 0) {
      // 镜 1 · 定场：工程制图构造线生长 + 受光物理表面显形。
      const rect = { x: w * .22, y: h * .24, w: w * .56, h: h * .52 }
      s.form.morphGrid({ x: w * .08, y: h * .12, w: w * .84, h: h * .76 }, t, {
        cols: 12, rows: 7, seed: 11, amplitude: 18, progress: .28 + .72 * smoothstep(u * 1.4),
      })
      s.blueprint(rect, .18 + .82 * u, {
        key: "hero/blueprint", hero: true, unit: "mm", material: "paper", elevation: 1.2, radius: 18,
        paint(ui, r, bodyU) {
          const pA = ui.form.shapePoints("diamond", { x: r.x + r.w * .25, y: r.y + r.h * .16, w: r.w * .5, h: r.h * .44 })
          const pB = ui.form.shapePoints("hexagon", { x: r.x + r.w * .25, y: r.y + r.h * .16, w: r.w * .5, h: r.h * .44 })
          ui.form.morphPath(pA, pB, bodyU, { stroke: ui.ink, lineWidth: 3.5 })
        },
      })
      const label = cue.label
      ctx.save()
      ctx.globalAlpha *= .35 + .65 * smoothstep(u * 2.2)
      s.text(label, cx, rect.y + rect.h * .78, Math.min(size, d * .068), s.ink, "center", rect.w * .86, 620, { key: "label/" + index })
      ctx.restore()
    } else if (mode === 1) {
      // 镜 2 · 微距：精度标尺局部放大 + 机械数字滚轮。
      const dest = { x: w * .24, y: h * .22, w: w * .52, h: h * .56 }
      s.detail((dc, rw, rh) => {
        dc.fillStyle = s.darkSurface
        dc.fillRect(0, 0, rw, rh)
        dc.strokeStyle = "#ffffff28"
        dc.lineWidth = 1.5
        for (let k = 0; k <= 24; k++) {
          const x = (rw * k) / 24
          const tall = k % 4 === 0 ? rh * .26 : rh * .14
          dc.beginPath()
          dc.moveTo(x, rh * .76)
          dc.lineTo(x, rh * .76 - tall)
          dc.stroke()
        }
        const cursorX = rw * (.22 + .56 * ease.snap(u))
        dc.strokeStyle = s.accent
        dc.lineWidth = 3
        dc.beginPath()
        dc.moveTo(cursorX, rh * .18)
        dc.lineTo(cursorX, rh * .82)
        dc.stroke()
      }, { x: 0, y: 0, w: 640, h: 420 }, dest, { key: "hero/macro", hero: true, radius: 18, draft: true })
      s.odometer({
        from: 0.84, to: 0.01, decimals: 2, suffix: " mm",
        x: cx, y: dest.y + dest.h * .42, u: smoothstep(u * 1.3),
        tier: "headline", size: d * .11, color: s.white, accent: s.accent,
      })
    } else {
      // 镜 4 · 动作落点：像素扫描揭示受光物理板落定。
      const slide = (1 - ease.snap(clamp(u * 1.45))) * d * .12
      const slab = { x: w * .22, y: h * .28 + slide, w: w * .56, h: h * .44, r: 22 }
      s.pixelScan({ x: slab.x - 16, y: slab.y - 16, w: slab.w + 32, h: slab.h + 32 }, .08 + .92 * smoothstep(u * 1.5), () => {
        s.surface(slab, { elevation: 1.6 * ease.snap(clamp(u * 1.5)), material: "paper", key: "hero/landing", hero: true })
        s.form.flowLines({ x: slab.x + 36, y: slab.y + 32, w: slab.w - 72, h: slab.h * .42 }, t, {
          count: 8, steps: 26, seed: 37, progress: smoothstep(u * 1.4),
        })
        const label = cue.label
        s.text(label, cx, slab.y + slab.h * .72, Math.min(size, d * .076), s.ink, "center", slab.w * .84, 620, { key: "label/" + index })
      }, { cols: 28, seed: 53 })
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
  const cyanBeat = ["定场 · 构造生长", "微距 · 精度标尺", "英雄拍 · 单次满屏水湖蓝", "动作落点 · 物理板落定"][i % 4];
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

` : `# 工程制图 · 4 景别骨架

${duration}s · ${ratio} · 60 fps

## 导演六问

- **一句话**：把抽象精度变成可感知的几何成形。
- **一个画面**：满屏 ${accent} 上的一句展示级大字，配合极克制点阵。
- **钩子**：前 1.5 秒虚线构造线与尺寸标尺直接从无影棚白场生长出实体。
- **英雄拍**：第 3.0 秒硬切满屏 ${accent}，展示字逐字遮罩升起并与低频冲击重合。
- **隐喻**：网格变形与几何形变代表从草图到精密成型。
- **收尾**：第 4.6 秒像素扫描揭示受光物理板滑入落定，保持微推收束。

## 视觉风格

无影棚受光白场、工程制图生长线、局部微距标尺与单次 ${accent} 满屏爆发。

`;
await writeFile(join(dir, "storyboard.md"), intro + "## 分镜与动效\n\n" + shots.join("\n\n") + "\n");
