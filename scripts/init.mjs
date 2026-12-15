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

// 每个场景从 start 开始进入，时间单位为秒。字幕间隙保留上一镜。
const views = {}
for (const [i, cue] of cues.entries()) {
  const name = "shot" + i
  const length = Math.min(cue.end, cues[i + 1]?.start ?? tl.duration) - cue.start
  tl.scene(i ? cue.start : 0, name, { duration: Math.min(.65, length * .5) })
  tl.sound("tone", cue.start)
  views[name] = (s, t, state, ctx, w, h) => {
    const label = cue.label
    const size = Math.max(42, Math.min(88, w * .74 / [...label].length))
    s.guide(w * .1, h * .4, w * .8, h * .2)
    s.enter(t, cue.start, () => {
      s.text(label, w / 2, h / 2, size, s.ink, "center", w * .74)
    })
    s.box(w * .1, h * .6, w * .8 * t / tl.duration, 12, s.accent)
  }
}

OilVideo.mount({
  tl, ratio, accent: "${accent}",
  draw(s, t, state, ctx, w, h) {
    s.scenes(state, views)
  }
})
`,
);
