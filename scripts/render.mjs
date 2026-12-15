import { launch } from "./chrome.mjs";
import { validate, synth } from "./sound.mjs";
import { createServer } from "node:http";
import { readFile, writeFile, mkdir, realpath, stat } from "node:fs/promises";
import { resolve, dirname, extname, join, sep, basename } from "node:path";
import { spawn, execFileSync } from "node:child_process";
import { once } from "node:events";
import { parseArgs } from "node:util";
import { setTimeout as sleep } from "node:timers/promises";
import "../engine/stage.js";

const {
  values: options,
  positionals: [dir],
} = parseArgs({
  allowPositionals: true,
  options: {
    sheet: { type: "boolean" },
    export: { type: "boolean" },
    out: { type: "string" },
    ratio: { type: "string" },
    fps: { type: "string", default: "60" },
  },
});
const fps = Number(options.fps);
if (
  !dir ||
  !!options.sheet === !!options.export ||
  !Number.isInteger(fps) ||
  fps <= 0 ||
  (options.ratio && !Object.hasOwn(OilVideo.ratios, options.ratio))
)
  throw Error(
    "render.mjs project --sheet | --export [--ratio 3:4] [--fps 60] [--out path]",
  );
const out = resolve(options.out || (options.sheet ? "grid.jpg" : "final.mp4"));
const prefix =
  basename(out).match(/^(.*-)(?:video|grid|final)\.[^.]+$/)?.[1] ?? "";
const sibling = (name) => join(dirname(out), prefix + name);
const grid = options.sheet ? out : sibling("grid.jpg");
if (!out.toLowerCase().endsWith(options.sheet ? ".jpg" : ".mp4"))
  throw Error("use .jpg or .mp4");
const root = await realpath(dir),
  repo = await realpath(new URL("../", import.meta.url)),
  localEngine = await stat(join(root, "engine")).then(
    () => true,
    () => false,
  );
await mkdir(dirname(out), { recursive: true });
const server = createServer(async (req, res) => {
  try {
    const name = decodeURIComponent(
      new URL(req.url, "http://localhost").pathname,
    );
    if (req.method !== "GET") throw Error();
    const base =
      /^\/engine\/(motion|timeline|camera|cursors|stage)\.js$/.test(name) &&
      !localEngine
        ? repo
        : root;
    const p = await realpath(join(base, name === "/" ? "index.html" : name));
    if (
      !p.startsWith(base + sep) ||
      p
        .slice(base.length)
        .split(sep)
        .some((s) => s.startsWith("."))
    )
      throw Error();
    const body = await readFile(p);
    res.writeHead(200, {
      "content-type":
        { ".js": "text/javascript", ".html": "text/html", ".css": "text/css" }[
          extname(p)
        ] || "application/octet-stream",
    });
    res.end(body);
  } catch {
    res.writeHead(404);
    res.end();
  }
});
const errors = [],
  report = { errors, warnings: [], fps, frames: [] };
let browser, encoder;
const json = (file, obj) =>
  writeFile(file, JSON.stringify(obj, null, 2) + "\n");
async function encode(evalJS, plan) {
  const audio = sibling("mix.wav");
  await writeFile(audio, synth(plan));
  const args = [
    "-v",
    "error",
    "-y",
    "-f",
    "image2pipe",
    "-framerate",
    String(fps),
    "-vcodec",
    "mjpeg",
    "-i",
    "pipe:0",
    "-i",
    audio,
    "-vf",
    "scale=in_range=full:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p",
    "-c:v",
    "libx264",
    "-x264-params",
    "colorprim=bt709:transfer=bt709:colormatrix=bt709",
    "-preset",
    "veryfast",
    "-crf",
    "15",
    "-colorspace",
    "bt709",
    "-color_primaries",
    "bt709",
    "-color_trc",
    "bt709",
    "-c:a",
    "aac",
    "-b:a",
    "224k",
    "-movflags",
    "+faststart",
    out,
  ];
  encoder = spawn("ffmpeg", args, { stdio: ["pipe", "ignore", "inherit"] });
  encoder.stdin.on("error", (e) => errors.push(e.message));
  const done = once(encoder, "close").catch((e) => {
    errors.push(e.message);
    return [-1];
  });
  const n = Math.round(plan.duration * fps);
  for (let i = 0; i < n; i++) {
    const data = await evalJS(
      "draw(" +
        i / fps +
        ');document.querySelector("canvas").toDataURL("image/jpeg",.975).split(",")[1]',
    );
    if (errors.length || encoder.exitCode !== null)
      throw Error("export interrupted");
    if (!encoder.stdin.write(Buffer.from(data, "base64")))
      await Promise.race([once(encoder.stdin, "drain"), done]);
    if (i % 120 === 0) console.log(i + "/" + n);
  }
  encoder.stdin.end();
  if ((await done)[0] !== 0) throw Error("ffmpeg failed");
  const probe = JSON.parse(
    execFileSync("ffprobe", [
      "-v",
      "error",
      "-show_entries",
      "stream=codec_name,width,height,pix_fmt,color_space,color_transfer,color_primaries,r_frame_rate,nb_frames,duration,sample_rate,channels,bit_rate",
      "-of",
      "json",
      out,
    ]),
  );
  console.log(probe);
  await json(sibling("probe.json"), probe);
}
try {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  browser = await launch(errors);
  const evaluate = browser.evaluate;
  const params = new URLSearchParams({ render: "1", fps });
  if (options.ratio) params.set("ratio", options.ratio);
  await browser.call("Page.navigate", {
    url: "http://127.0.0.1:" + server.address().port + "/?" + params,
  });
  for (let i = 0; i < 120; i++) {
    await sleep(50);
    if (
      await evaluate(
        'document.readyState==="complete" && typeof draw==="function"',
      )
    )
      break;
    if (errors.length) throw Error("page failed");
  }
  const meta = await evaluate(`document.fonts.ready.then(()=>{
 const canvas=document.querySelector('canvas')
 return {width:canvas.width,height:canvas.height,renderer:canvas.dataset.renderer,duration:window.duration,plan:window.exportAudioPlan()}
 })`);
  const { width, height, duration, plan } = meta;
  Object.assign(report, {
    width,
    height,
    duration,
    renderer: meta.renderer,
    events: plan.events?.length,
  });
  const sizes = options.ratio
    ? [OilVideo.ratios[options.ratio]]
    : Object.values(OilVideo.ratios);
  if (!sizes.some(([w, h]) => width === w && height === h))
    throw Error("invalid canvas dimensions");
  if (duration !== plan.duration) errors.push("duration mismatch");
  try {
    validate(plan);
  } catch (e) {
    errors.push(e.message);
  }
  const issues = await evaluate("window.auditTimeline?.(" + fps + ") ?? []");
  if (issues.length) report.warnings.push({ warnings: issues });
  const times = await evaluate("window.sheetTimes??null");
  if (
    times &&
    (!Array.isArray(times) ||
      times.length !== 16 ||
      times.some((t) => !Number.isFinite(t) || t < 0 || t >= duration))
  )
    throw Error("invalid sheetTimes");
  await evaluate(
    `window.contact=document.createElement('canvas');contact.width=1440;contact.height=4*Math.round(360*${height / width});true`,
  );
  for (let i = 0; i < 16; i++) {
    const t = times?.[i] ?? ((i + 0.5) * duration) / 16;
    const { range, warnings, covered } = await evaluate(`(()=>{
 const issues=new Set()
 draw(${t},issues)
 const a=document.querySelector('canvas'),ctx=contact.getContext('2d',{willReadFrequently:true}),h=contact.height/4,x=360*${i % 4},y=h*${i >> 2}
 if(a.width!==${width}||a.height!==${height})throw Error('canvas resized')
 ctx.drawImage(a,x,y,360,h)
 const d=ctx.getImageData(x,y,360,h).data
 let r=0
 for(let j=4;j<d.length;j+=4)r=Math.max(r,Math.abs(d[j]-d[0]),Math.abs(d[j+1]-d[1]),Math.abs(d[j+2]-d[2]))
 const warnings=[...issues].slice(0,10)
 const color = window.washColor?.(${t})
 let covered = false
 if (color && r < 5) {
   const swatch = document.createElement("canvas").getContext("2d")
   swatch.fillStyle = color
   swatch.fillRect(0,0,1,1)
   const rgb = swatch.getImageData(0,0,1,1).data
   covered = [0,1,2].every(i => Math.abs(rgb[i]-d[i]) < 5)
 }
 return {range:r,warnings,covered}
 })()`);
    if (warnings.length) report.warnings.push({ t, warnings });
    report.frames.push({ t, range });
    if (range < 5 && !covered) errors.push("blank frame at " + t);
  }
  await writeFile(
    grid,
    Buffer.from(
      await evaluate('contact.toDataURL("image/jpeg",.94).split(",")[1]'),
      "base64",
    ),
  );
  if (options.export && !errors.length) await encode(evaluate, plan);
} catch (e) {
  errors.push(e.message);
} finally {
  server.close();
  server.closeAllConnections();
  if (encoder && encoder.exitCode === null) encoder.kill();
  await browser?.close();
  report.ok = !errors.length;
  await json(sibling("check.json"), report);
  console.log({ grid, ok: report.ok, errors, renderer: report.renderer });
  if (!report.ok) process.exitCode = 1;
}
