import { parseArgs } from "node:util";
import { mkdir, readFile, writeFile, cp, readdir } from "node:fs/promises";
import { resolve, join } from "node:path";
import "../engine/stage.js";
const {
  values: { ratio, accent, srt },
  positionals: [target],
} = parseArgs({
  allowPositionals: true,
  options: {
    ratio: { type: "string", default: "16:9" },
    accent: { type: "string", default: "#00C4FF" },
    srt: { type: "string" },
  },
});
if (
  !target ||
  !Object.hasOwn(OilVideo.ratios, ratio) ||
  !/^#[\da-f]{6}$/i.test(accent)
)
  throw Error(
    'init.mjs target [--ratio 16:9] [--accent "#00C4FF"] [--srt path]',
  );
const dir = resolve(target);
const seconds = (s) =>
  s.split(":").reduce((a, b) => a * 60 + Number(b.replace(",", ".")), 0);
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
  : [
      { start: 0, end: .9, label: "录制" },
      { start: .9, end: 3.7, label: "正在录制" },
      { start: 3.7, end: 4.8, label: "停止" },
      { start: 4.8, end: 8, label: "回放" },
      { start: 8, end: 10, label: "已保存" },
    ];
await mkdir(dir, { recursive: true });
if ((await readdir(dir)).length) throw Error("target must be empty");
await cp(new URL("../engine/", import.meta.url), join(dir, "engine"), {
  recursive: true,
});
await writeFile(
  join(dir, "index.html"),
  `<!doctype html>
<html lang="zh"><meta charset="UTF-8"><title>Oil Video</title>
<link rel="icon" href="data:,">
<style>body{margin:0;background:#18191a;display:grid;justify-items:center}canvas{max-width:100vw;max-height:94vh}input{width:75vw;accent-color:${accent}}</style>
<canvas></canvas><input aria-label="播放位置" type="range" min="0" value="0" step=".001">
${["motion", "timeline", "camera", "cursors", "stage"].map((k) => '<script src="engine/' + k + '.js"></script>').join("\n")}
<script src="film.js"></script>
<script>
if(!new URLSearchParams(location.search).has('render')){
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
await writeFile(
  join(dir, "film.js"),
  `const cues = ${JSON.stringify(cues, null, 2)}
const ratio = new URLSearchParams(location.search).get("ratio") || "${ratio}"
const [w, h] = OilVideo.ratios[ratio]
const tl = OilVideo.timeline(Math.ceil(Math.max(...cues.map(c => c.end)) * 60) / 60, w, h)
const { ease } = OilVideo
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
  tl.focus(t, { x: w * x, y: h * y, zoom, yaw })
  tl.beat(t, i === 4 ? "hold" : i % 2 ? "breath" : "burst")
  if (cue.end - cue.start >= .5) tl.click(t + .32, w * x + d * .07, h * y + d * .04)
  else tl.sound("tone", cue.start)
}

OilVideo.mount({
  tl, ratio, accent: "${accent}",
  draw(s, t, state, ctx, w, h) {
    const i = Math.max(0, cues.findLastIndex(c => c.start <= t))
    const { label, start, end } = cues[i]
    const age = t - start
    const u = ease.snap((age - .32) / .55)
    // Hold cue edges for reading while keeping short subtitle cues continuous.
    const v = end - start < .5 ? ease.smooth(age / (end - start))
      : ease.smooth((age - .10) / (end - start - .32))
    const [x, y] = shots[i % shots.length]
    const side = i % 2 ? 1 : -1
    const split = side > 0 ? .91 - .34 * v : .38 - .28 * v
    s.box(side > 0 ? w * split : w * (split - 1), -h, w, 3 * h, s.ink, 0, { bleed: true })
    const size = Math.min(d * .076, w * .42 / [...label].length)
    const width = Math.max(w * .26, size * [...label].length + d * .12)
    const cx = w * x, cy = h * y - d * .085 * u
    s.box(cx - width / 2, cy - d * .098, width, d * .196, s.accent, d * .098, { material: true })
    s.text(label, cx, cy, size, s.ink, "center")
    for (let j = 0; j < 37; j++) {
      const amplitude = .016 + u * (.095 + .07 * Math.sin(j * 4.14 + v * 15))
      s.box(w * (.20 + j * .016), h * .78 - d * amplitude / 2,
        w * .008, d * amplitude, j / 37 < v ? s.accent : "#CCD0D7", 4)
    }
  }
})
`,
);
