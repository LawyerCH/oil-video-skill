import { audit } from "./art.mjs";
import { launch } from "./chrome.mjs";
import { validate, synth } from "./sound.mjs";
import { createServer } from "node:http";
import { readFile, writeFile, mkdir, realpath, stat } from "node:fs/promises";
import { resolve, dirname, extname, join, sep, basename } from "node:path";
import { spawn, spawnSync, execFileSync } from "node:child_process";
import { once } from "node:events";
import { parseArgs } from "node:util";
import { setTimeout as sleep } from "node:timers/promises";
import "../engine/stage.js";

const {
  values: options,
  positionals: [dir],
} = parseArgs({
  args: process.argv.slice(2).map((arg, i, args) =>
    arg === "--poster" && !Number.isFinite(Number(args[i + 1])) ? "--poster=0" : arg),
  allowPositionals: true,
  options: {
    poster: { type: "string" },
    loop: { type: "boolean" },
    strict: { type: "boolean" },
    audio: { type: "string" },
    duck: { type: "boolean" },
    sheet: { type: "boolean" },
    export: { type: "boolean" },
    out: { type: "string" },
    ratio: { type: "string" },
    fps: { type: "string", default: "60" },
  },
});
const fps = Number(options.fps);
if (
  !dir || (options.duck && !options.audio) || (options.poster != null && !options.export) ||
  !!options.sheet === !!options.export ||
  !Number.isInteger(fps) ||
  fps <= 0 ||
  (options.ratio && !Object.hasOwn(OilVideo.ratios, options.ratio))
)
  throw Error(
    "render.mjs project --sheet | --export [--audio file [--duck]] [--poster [seconds]] [--strict] [--loop] [--ratio 16:9] [--fps 60] [--out path]",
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
  report = { errors, warnings: [], fps, frames: [], loop: null, poster: null, art: null };
let browser, encoder;
const json = (file, obj) =>
  writeFile(file, JSON.stringify(obj, null, 2) + "\n");
async function encode(evalJS, plan) {
  const audio = sibling("mix.wav");
  const effects = sibling("effects.wav");
  await writeFile(effects, synth(plan));
  const input = ["-i", effects];
  let graph = "[0:a]anull";
  if (options.audio) {
    input.push("-i", resolve(options.audio));
    const pre = "[1:a]aresample=48000,aformat=channel_layouts=stereo,apad,atrim=duration=" + plan.duration;
    graph = pre + (options.duck
      ? ",asplit=2[main][key];[0:a][key]sidechaincompress=threshold=0.016:ratio=8:attack=12:release=260[bed];[bed][main]"
      : "[main];[0:a][main]") + "amix=inputs=2:duration=longest:normalize=0";
  }
  if (options.loop || options.audio) graph += ",loudnorm=I=-20:TP=-3:LRA=11,aresample=48000";
  if (options.loop) graph += ",afade=in:d=0.02,afade=out:st=" +
    Math.max(0, plan.duration - .25) + ":d=" + Math.min(.25, plan.duration);
  execFileSync("ffmpeg", ["-v", "error", "-y", ...input, "-filter_complex", graph,
    "-ar", "48000", "-ac", "2", "-t", String(plan.duration), audio]);
  // Short effects separated by silence can shift the loudness gate after normalization.
  const correction = [];
  if (options.loop || options.audio) {
    const { stderr } = spawnSync("ffmpeg", ["-hide_banner", "-i", audio, "-af",
      "ebur128=peak=true:framelog=verbose", "-f", "null", "-"], { encoding: "utf8" });
    const integrated = Number(stderr.match(/I:\s+([-\d.]+) LUFS/)?.[1]);
    const peak = Number(stderr.match(/Peak:\s+([-\d.]+) dBFS/)?.[1]);
    const gain = Math.min(-20 - integrated, -3 - peak);
    if (Number.isFinite(gain)) correction.push("-af", "volume=" + gain + "dB");
  }
  const apple = process.platform === "darwin" &&
    execFileSync("ffmpeg", ["-hide_banner", "-encoders"], { encoding: "utf8" }).includes("aac_at ");
  // Drop the encoder padding packet and trim the last packet to the movie timebase.
  const samples = Math.round(plan.duration * 48000);
  const codec = apple ? ["aac_at", "-aac_at_mode", "cbr", "-bsf:a",
    `noise=drop='gte(pts,${samples})',setts=duration='min(DURATION,${samples}-PTS)'`] : ["aac"];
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
    "18",
    "-profile:v", "high",
    "-g", String(fps),
    "-colorspace",
    "bt709",
    "-color_primaries",
    "bt709",
    "-color_trc",
    "bt709",
    ...correction,
    "-c:a",
    ...codec,
    "-b:a",
    "160k",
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
    const data = await sample(evalJS, i / fps, true);
    if (encoder.exitCode !== null || encoder.stdin.destroyed)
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
      "stream=codec_name,profile,width,height,pix_fmt,color_space,color_transfer,color_primaries,r_frame_rate,nb_frames,duration,sample_rate,channels,bit_rate",
      "-of",
      "json",
      out,
    ]),
  );
  console.log(probe);
  await json(sibling("probe.json"), probe);
}
const frames = [], scale = [], seen = new Set();
function record(t, warnings) {
  for (const message of warnings) {
    if (seen.has(message)) continue;
    seen.add(message);
    if (message.startsWith("text out of bounds")) errors.push(message + " at " + t);
    else report.warnings.push({ t, message });
  }
}
// Runs in the page. Read the art sample and encoded image from a single draw.
function capture(t, encode, endpoint) {
  const issues = new Set();
  window.draw(t, issues);
  const canvas = document.querySelector("canvas");
  const ctx = window.thumbnail.getContext("2d", { willReadFrequently: true });
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(canvas, 0, 0, 96, 54);
  const rgba = ctx.getImageData(0, 0, 96, 54).data;
  const y = new Uint8Array(96 * 54);
  let range = 0;
  for (let i = 0; i < rgba.length; i += 4) {
    y[i / 4] = Math.round(.2126 * rgba[i] + .7152 * rgba[i + 1] + .0722 * rgba[i + 2]);
    for (let j = 0; j < 3; j++) range = Math.max(range, Math.abs(rgba[i + j] - rgba[j]));
  }
  let mad;
  if (endpoint > 0) {
    const full = document.createElement("canvas");
    full.width = canvas.width;
    full.height = canvas.height;
    const c = full.getContext("2d");
    c.drawImage(canvas, 0, 0);
    const pixels = c.getImageData(0, 0, full.width, full.height).data;
    if (endpoint === 1) window.firstRGB = pixels;
    else {
      let sum = 0;
      for (let i = 0; i < pixels.length; i++) if (i % 4 !== 3) sum += Math.abs(pixels[i] - window.firstRGB[i]);
      mad = sum / (full.width * full.height * 3);
    }
  }
  return { range, mad, warnings: [...issues], y: btoa(String.fromCharCode(...y)),
    zoom: window.scaleTrack(t), data: encode ? canvas.toDataURL("image/jpeg", .975).split(",")[1] : null };
}
async function sample(evaluate, t, encode, endpoint = 0) {
  const result = await evaluate("capture(" + [t, encode, endpoint].join(",") + ")");
  record(t, result.warnings);
  if (endpoint) {
    if (result.range < 5) errors.push("blank frame at " + t);
    if (endpoint === 2) {
      report.loop = { mad: result.mad };
      if (result.mad > 3) errors.push("loop MAD exceeds 3");
    }
  } else {
    frames.push(Buffer.from(result.y, "base64"));
    if (!(result.zoom > 0) || !Number.isFinite(result.zoom)) throw Error("invalid scaleTrack at " + t);
    scale.push(result.zoom);
  }
  return result.data;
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
  const meta = await evaluate(`Promise.all([document.fonts.ready, window.assetsReady]).then(()=>{
 const canvas=document.querySelector('canvas')
 return {beatPlan:window.beatPlan,artWaiver:window.artWaiver,framing:window.auditFraming(${fps}),width:canvas.width,height:canvas.height,renderer:canvas.dataset.renderer,duration:window.duration,plan:window.exportAudioPlan()}
 })`);
  const { width, height, duration, plan } = meta;
  Object.assign(report, {
    width,
    height,
    duration,
    size: [width, height],
    framing: meta.framing,
    renderer: meta.renderer,
    events: plan.events?.length,
  });
  const sizes = options.ratio
    ? [OilVideo.ratios[options.ratio]]
    : Object.values(OilVideo.ratios);
  if (!sizes.some(([w, h]) => width === w && height === h))
    throw Error("invalid canvas dimensions");
  if (Math.abs(duration * fps - Math.round(duration * fps)) > 1e-7) throw Error("duration not frame aligned");
  if (duration >= 8 && meta.framing < .3) report.warnings.push("zoom >= 1.35 for less than 30%");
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
 const warnings=[...issues]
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
    record(t, warnings);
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
  await evaluate(`window.thumbnail=document.createElement("canvas");thumbnail.width=96;thumbnail.height=54;
    window.capture=${capture.toString()};true`);
  await sample(evaluate, 0, false, options.loop ? 1 : -1);
  await sample(evaluate, duration - 1 / fps, false, options.loop ? 2 : -1);
  if (options.poster != null) {
    const t = Number(options.poster);
    if (!(t >= 0 && t < duration)) throw Error("poster outside duration");
    const [jpg, webp] = await evaluate(`(()=>{
      draw(${t});
      const src=document.querySelector("canvas"), small=document.createElement("canvas");
      small.width=960;small.height=Math.round(960*src.height/src.width);
      const c=small.getContext("2d");c.imageSmoothingQuality="high";c.drawImage(src,0,0,960,small.height);
      return [src.toDataURL("image/jpeg",.92),small.toDataURL("image/webp",.93)].map(s=>s.split(",")[1]);
    })()`);
    report.poster = "poster.jpg";
    await writeFile(join(dirname(out), report.poster), Buffer.from(jpg, "base64"));
    await writeFile(join(dirname(out), "poster-960.webp"), Buffer.from(webp, "base64"));
  }
  if (options.export && !errors.length) await encode(evaluate, plan);
  if (options.sheet && !errors.length)
    for (let i = 0; i < duration * 12; i++) await sample(evaluate, i / 12, false);
  if (frames.length) {
    report.art = audit({ frames, scale, duration, family: "white", beatPlan: meta.beatPlan, artWaiver: meta.artWaiver });
    for (const rule of report.art.fail) errors.push("art." + rule);
    for (const [rule, reason] of Object.entries(report.art.waived)) report.warnings.push("art." + rule + " " + reason);
  }
} catch (e) {
  errors.push(e.message);
} finally {
  server.close();
  server.closeAllConnections();
  if (encoder && encoder.exitCode === null) encoder.kill();
  await browser?.close();
  report.ok = !errors.length && !(options.strict && report.warnings.length);
  await json(sibling("check.json"), report);
  console.log({ grid, ok: report.ok, errors, renderer: report.renderer });
  if (!report.ok) process.exitCode = 1;
}
