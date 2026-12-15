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
    ratio: { type: "string", default: "3:4" },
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
    'init.mjs target [--ratio 3:4] [--accent "#00C4FF"] [--srt path]',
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
      { start: 0, end: 3, label: "Oil Video" },
      { start: 3, end: 6, label: "开始创作" },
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
const tl = OilVideo.timeline(Math.max(...cues.map(c => c.end)), w, h)

// 在这里按秒登记焦点、路径、点击和声音。左上角 (0,0)，右下角 (w,h)。
// tl.focus(0, { x: w / 2, y: h / 2, zoom: 1, roll: 0, pitch: 0, yaw: 0 })
// tl.cursor([{ t: 0, x: w * .8, y: h * .7 }]).click(tl.duration / 2, w / 2, h / 2)
for (const cue of cues) tl.sound("tone", cue.start)

OilVideo.mount({
  tl, ratio, accent: "${accent}",
  draw(s, t, state, ctx) {
    // 任意顺序采样。只画当前秒的状态，光标和点击反馈由引擎后绘。
    const cue = cues.find(c => t >= c.start && t < c.end)
    const label = cue?.label || "Oil Video"
    const size = Math.max(42, Math.min(88, w * .74 / [...label].length))
    s.guide(w * .1, h * .4, w * .8, h * .2)
    // text(文字, 横坐标, 垂直中心, 字号, 颜色, 对齐, 最大宽度)
    s.text(label, w / 2, h / 2, size, s.ink, "center", w * .74)
    s.box(w * .1, h * .6, w * .8 * t / tl.duration, 12, s.accent)
  }
})
`,
);
