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
    ] : [
      { start: 0, end: .9, label: "录制" },
      { start: .9, end: 3.7, label: "正在录制" },
      { start: 3.7, end: 4.8, label: "停止" },
      { start: 4.8, end: 8, label: "回放" },
      { start: 8, end: 10, label: "已保存" },
    ];
await mkdir(dir, { recursive: true });
if ((await readdir(dir)).length) throw Error("target must be empty");
const dark = style === "aurora";
const depth = style === "3d";
if (depth) await cp(join(three, "engine/THREE-LICENSE.txt"), join(dir, "engine/THREE-LICENSE.txt"));
const child = depth ? three : glass ? prism : dark ? aurora : null;
const modules = depth ? ["stage", "sfx-events", ...spatial] : glass ? [...canvas, "prism"] : dark ? [...shared, ...optics] : cyan;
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
const { ease, velocityCurve, lerp, continuity } = OilVideo
tl.loop = tl.duration >= 2
tl.springCamera()
const d = Math.min(w, h)

// 首拍 0.9 秒，按下录制。切到全景再放大波形。
const shots = [
  [.35, .53, 1.68, -8],
  [.57, .50, 1.37, 5],
  [.65, .48, 1.78, 10],
  [.48, .55, 1.04, -6],
  [.5, .5, 1, 0],
]
tl.scene(0, "recorder", { kind: "burst" })
for (const [i, cue] of cues.entries()) {
  const t = i ? cue.start : 0
  const [x, y, zoom, yaw] = shots[i % shots.length]
  if (i) tl.bridge("cue/" + i, t, { key: "recorder", pre: 12, post: 12 })
  // 相邻目标连续插值。阅读时微推，跨镜运动集中在文案交接前后。
  const next = cues[i + 1]?.start ?? tl.duration
  const arrival = t + (i ? Math.min(.18, (next - t) * .25) : 0)
  tl.focus(arrival, { x: w * x, y: h * y, zoom, yaw, pitch: -.72 * yaw, roll: .38 * yaw })
  const depart = next - (i + 1 === cues.length && tl.loop ? .8 : .29)
  if (depart > arrival + .24)
    tl.focus(depart, { zoom: zoom * 1.018, yaw: yaw * .91 }, { sound: false })
  tl.beat(t, i === 4 ? "hold" : i % 2 ? "breath" : "burst")
  if (cue.end - cue.start >= .5) {
    const contact = { x: w * x + d * .07, y: h * y + d * .04 }
    if (!i) tl.cursor([{ t: 0, ...contact }])
    tl.click(t + .32, contact.x, contact.y)
  }
  else tl.sound("tone", cue.start)
}

if (tl.loop) {
  tl.cursor([{ t: tl.duration - .08, x: w * shots[0][0] + d * .07, y: h * shots[0][1] + d * .04 }])
  tl.bridge("loop", tl.duration - .4, { key: "recorder", pre: 22, post: 22 })
}
function layout(i) {
  const { label } = cues[i]
  const [x, y] = shots[i % shots.length]
  const size = Math.min(d * .076, w * .42 / [...label].length)
  return { x: w * x, y: h * y, size, width: Math.max(w * .26, size * [...label].length + d * .12),
    split: [.38, .82, 1.38, .72, .18][i % 5] }
}

OilVideo.mount({
  tl, ratio, accent: "${accent}",
  ...${JSON.stringify({ ink, background, darkSurface, onAccent })},
  draw(s, t, state, ctx, w, h) {
    let i = 0, next = 0, mix = 0
    for (let j = 1; j < cues.length; j++) {
      const span = Math.min(.28, (cues[j].start - cues[j-1].start) * .38, (cues[j].end - cues[j].start) * .38)
      const start = cues[j].start - span
      if (t < start) break
      i = j - 1
      next = j
      mix = velocityCurve((t - start) / (2 * span))
    }
    if (tl.loop && t >= tl.duration - .8) {
      i = cues.length - 1
      next = 0
      mix = velocityCurve((t - tl.duration + .8) / .72)
    }
    const a = layout(i), b = layout(next)
    const cx = lerp(a.x, b.x, mix), cy = lerp(a.y, b.y, mix)
    const width = Math.exp(lerp(Math.log(a.width), Math.log(b.width), mix))
    const sway = Math.sin(2 * Math.PI * t / 1.44) * ease.smooth(t / .5) * ease.smooth((tl.duration - t) / .6)
    const split = lerp(a.split, b.split, mix) + .035 * sway
    s.box(w * (split - .84), -h, .84 * w, 3 * h, s.ink, 0, { bleed: true, key: "split" })
    s.box(cx - width / 2, cy - d * .098, width, d * .196, s.accent, d * .098,
      { material: true, key: "recorder", role: "button" })
    s.guide("recorder", { style: "draft" })
    function caption(index, alpha, offset) {
      if (alpha <= 0) return
      const { label } = cues[index]
      const size = layout(index).size
      ctx.save()
      ctx.globalAlpha *= alpha
      ctx.translate(0, offset * d * .06)
      s.text(label, cx, cy, size, s.onAccent, "center", Infinity, 580, { key: "label/" + index })
      ctx.restore()
    }
    caption(i, 1 - ease.smooth(mix / .55), -mix)
    caption(next, ease.smooth((mix - .45) / .55), 1 - mix)
    const phase = t / tl.duration
    const v = ease.smooth(phase * 1.25) * (tl.loop ? ease.smooth((1 - phase) * 8) : 1)
    const u = ease.smooth(t / .48) * (tl.loop ? ease.smooth((tl.duration - t) / .5) : 1)
    for (let j = 0; j < 37; j++) {
      const amplitude = .016 + u * (.095 + .07 * Math.sin(j * 4.14 + v * 15))
      s.box(w * (.20 + j * .016), h * .78 - d * amplitude / 2,
        w * .008, d * amplitude, continuity.color("#CCD0D7", s.accent, ease.smooth((v - j / 37) * 15)), 4)
    }
  }
})
`,
);

await mkdir(join(dir, "assets"));
const template = await readFile(new URL("../templates/storyboard.md", import.meta.url), "utf8");
const duration = Math.ceil(Math.max(...cues.map(c => c.end)) * 60) / 60;
const shots = cues.map(({ start, end, label }, i) => {
  const id = String(i + 1).padStart(2, "0");
  return `### ${id} | ${start}–${end}s | ${label}（${Number((end - start).toFixed(6))}s）\n\n${srt ? "字幕" : depth ? "屏幕" : glass ? "输入框" : dark ? "字拍" : "按钮文案"}「${label}」。`;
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

` : template.split("## 分镜与动效")[0]
  .replace("15s · 16:9", duration + "s · " + ratio)
  .replace(/- A01[^]*?## 视觉风格/, "## 视觉风格");
await writeFile(join(dir, "storyboard.md"), intro + "## 分镜与动效\n\n" + shots.join("\n\n") + "\n");
