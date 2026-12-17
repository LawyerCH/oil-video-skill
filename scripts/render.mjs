import { engineSource, repo } from "./engines.mjs";
import { renderRange } from "./range.mjs";
import { resolveMusic, mixAudio, measureAudio } from "./music.mjs";
import { audit, reviewNotes } from "./art.mjs";
import { launch } from "./chrome.mjs";
import { resolveSfx } from "./sfx-kit.mjs";
import { auditAudio, auditSfx, loudnessReview } from "./sfx-audit.mjs";
import { validate, synthPCM, synthMaster } from "./sound.mjs";
import { createServer } from "node:http";
import { readFile, writeFile, mkdir, realpath, stat, rename, rm, mkdtemp } from "node:fs/promises";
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
  args: process.argv.slice(2).flatMap((arg, i, args) => {
    if (arg === "--poster" && !Number.isFinite(Number(args[i + 1]))) return ["--poster=0"];
    if (arg === "--bgm-gain" && Number(args[i + 1]) < 0) return [arg + "=" + args[i + 1]];
    if (args[i - 1] === "--bgm-gain" && Number(arg) < 0) return [];
    return [arg];
  }),
  allowPositionals: true,
  options: {
    range: { type: "string" },
    slow: { type: "string" },
    beat: { type: "string" },
    handles: { type: "string" },
    "sample-fps": { type: "string" },
    strip: { type: "boolean" },
    compare: { type: "string" },
    "ref-range": { type: "string" },
    poster: { type: "string" },
    loop: { type: "boolean" },
    strict: { type: "boolean" },
    audio: { type: "string" },
    bgm: { type: "string" },
    "bgm-bpm": { type: "string" },
    "bgm-gain": { type: "string" },
    duck: { type: "boolean" },
    sheet: { type: "boolean" },
    "fast-sheet": { type: "boolean" },
    report: { type: "string" },
    export: { type: "boolean" },
    out: { type: "string" },
    theme: { type: "string" },
    ratio: { type: "string" },
    finish: { type: "string" },
    fps: { type: "string", default: "60" },
  },
});
const fastSheet = options["fast-sheet"];
if (fastSheet) options.sheet = true;
const rangeSheet = !!(options.sheet && options.range && !options.strip && !options.compare &&
  options.slow == null && !options.beat && !options["sample-fps"] && !options.export);
const quick = !rangeSheet && (options.slow != null || !!(options.range || options.beat || options.strip || options.compare || options["sample-fps"]));
const quickStrip = quick && (options.strip || options.sheet);
const fps = Number(options.fps);
function parseSheetRange(value) {
  const [start, end, ...rest] = value.split("..");
  if (rest.length || !start || !end || !(+start >= 0 && +end > +start && Number.isFinite(+end)))
    throw Error("expected start..end in seconds");
  return [+start, +end];
}
const sheetRange = rangeSheet ? parseSheetRange(options.range) : null;
if (
  (options.slow != null && (!options.export || quickStrip || fps !== 60 ||
    !Number.isFinite(+options.slow) || +options.slow <= 0)) ||
  (fastSheet && (quick || options.loop || options.strict)) ||
  !dir || (options.duck && !options.audio) || (options.poster != null && !options.export) ||
  (quick ? (options.sheet && options.export) || options.poster != null : !!options.sheet === !!options.export) ||
  (options["ref-range"] && !options.compare) || (options.handles && !quick) ||
  !Number.isInteger(fps) ||
  fps <= 0 ||
  (options.ratio && !Object.hasOwn(OilVideo.ratios, options.ratio))
)
  throw Error(
    "render.mjs project --sheet [--range a..b] [--fast-sheet] | --export | --range a..b | --beat id [--slow factor --export] [--handles sec] [--sample-fps n] [--strip | --compare ref.mp4 [--ref-range a..b]] [--audio file [--duck]] [--bgm preset|file|none] [--bgm-bpm n] [--bgm-gain dB] [--poster [seconds]] [--strict] [--loop] [--ratio 16:9] [--theme name] [--fps 60] [--out path] [--report path.json]",
  );
const quickDefault = options.compare ? "comparison" : quickStrip ? "strip.jpg" : options.export ? "clip.mp4" : "frames";
const out = resolve(options.out || (quick ? quickDefault : options.sheet ? "grid.jpg" : "final.mp4"));
const directory = quick && (!!options.compare || !(quickStrip || options.export || /\.mp4$/i.test(out)));
const prefix = directory ? "" :
  basename(out).match(/^(.*-)(?:video|grid|final)\.[^.]+$/)?.[1] ?? "";
const sibling = (name) => join(directory ? out : dirname(out), prefix + name);
const grid = options.compare ? sibling("strip.jpg") : quick || options.sheet ? out : sibling("grid.jpg");
if (!directory && !out.toLowerCase().endsWith(options.sheet || options.strip ? ".jpg" : ".mp4"))
  throw Error("use .jpg or .mp4");
const reportPath = options.report == null ? sibling("check.json") : resolve(options.report);
if (!reportPath.toLowerCase().endsWith(".json")) throw Error("--report requires a .json path");
await mkdir(dirname(reportPath), { recursive: true });
const root = await realpath(dir),
  localEngine = await stat(join(root, "engine")).then(
    () => true,
    () => false,
  );
await mkdir(directory ? out : dirname(out), { recursive: true });
const studioEngineFiles = new Set([
  "engine/finish.js",
  "engine/light.js",
  "engine/type.js",
  "engine/form.js",
]);
const server = createServer(async (req, res) => {
  try {
    const name = decodeURIComponent(
      new URL(req.url, "http://localhost").pathname,
    );
    if (req.method !== "GET") throw Error();
    const rel = name.slice(1);
    const source = !localEngine && (engineSource(rel) || (studioEngineFiles.has(rel) ? { root: repo, path: rel } : null));
    const base = source?.root ?? root;
    const p = await realpath(join(base, source?.path ?? (name === "/" ? "index.html" : name)));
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
  report = { errors, warnings: [], fps, frames: [], loop: null, poster: null, art: null, finish: null, studio: null };
let browser, encoder, staging, candidate;
const trace = [];
const studioFrames = [];
const started = performance.now();
const json = (file, obj) =>
  writeFile(file, JSON.stringify(obj, null, 2) + "\n");
async function encode(evalJS, plan, locked) {
  // A failed mix, encoder or strict audit must leave any previous movie intact.
  staging = await mkdtemp(join(dirname(out), ".oil-render-"));
  candidate = join(staging, "candidate.mp4");
  const audio = join(staging, "mix.wav");
  const masterGain = (options.audio || report.bgm) ? plan.mixedGain ?? plan.masterGain : plan.masterGain;
  report.foleyGain = masterGain;
  const { pcm: effects, trim: foleyTrim, windowTrims } = synthMaster({ ...plan, masterGain, loop: !!options.loop });
  const synth = ({ duration, events }) => synthPCM({ duration, bank: plan.bank, loop: !!options.loop,
    events: events.map(({ kind, at, x, db }) => ({ type: kind, t: at, pan: 2 * x - 1, gain: 10 ** (db / 20) })) });
  report.audio = mixAudio({ plan, options, effects, locked, synth, out: audio });
  report.audio.trim = foleyTrim;
  if (windowTrims.length > 1) report.audio.windowTrims = windowTrims;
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
    "-c:a",
    ...codec,
    "-b:a",
    "160k",
    "-movflags",
    "+faststart",
    candidate,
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
      candidate,
    ]),
  );
  const level = report.audio.encoded = measureAudio(candidate);
  if (level.truePeak != null && level.truePeak > -1.5) errors.push("AAC true peak exceeds -1.5 dBTP");
  const path = sibling("sfx-cues.json");
  const { cues = [] } = report.audio;
  const stream = probe.streams.find(s => s.sample_rate);
  const audit = auditAudio({ reference: audio, encoded: candidate, stream, loop: !!options.loop });
  report.audio.sync = audit.sync;
  const { fail } = auditSfx({ cues, path, audit });
  for (const code of fail) errors.push((cues.length ? "sfx." : "audio.") + code);
  const review = loudnessReview(report.audio, plan.duration);
  Object.assign(report.audio.encoded, review);
  if (review.note) (report.notes ??= []).push({ message: review.note });
  console.log(probe, level);
  await json(sibling("probe.json"), probe);
}
const frames = [], scale = [], seen = new Set();
function record(t, warnings) {
  for (const message of warnings) {
    if (seen.has(message)) continue;
    seen.add(message);
    if (message.startsWith("note: ")) (report.notes ??= []).push({ t, message: message.slice(6) });
    else if (message.startsWith("text out of bounds")) errors.push(message + " at " + t);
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
  return { trace: window.collectTrace && !endpoint ? window.frameTrace : null, studio: !endpoint ? (window.frameStudio ?? null) : null, range, mad, warnings: [...issues], y: btoa(String.fromCharCode(...y)),
    zoom: window.scaleTrack(t), data: encode ? canvas.toDataURL("image/jpeg", .975).split(",")[1] : null };
}
function computeStudioGuard({ frames, scale, studioFrames, beatPlan = [], duration }) {
  const n = frames.length;
  const dt = n > 0 ? duration / n : 1 / 30;
  const warnings = [];

  // 1. Focus (hero registration ratio & screen proportion)
  const heroSamples = studioFrames.filter(f => f?.hero);
  const heroFrameRatio = studioFrames.length ? heroSamples.length / studioFrames.length : 0;
  const heroAreas = heroSamples.map(f => f.hero.areaRatio).filter(v => Number.isFinite(v) && v > 0);
  const peakAreaRatio = heroAreas.length ? Math.max(...heroAreas) : 0;
  const minAreaRatio = heroAreas.length ? Math.min(...heroAreas) : 0;
  const lowFocusFrames = heroAreas.filter(v => v < 0.06).length;
  const unregisteredContainerFrames = studioFrames.filter(f => f?.unregisteredContainer).length;
  if (studioFrames.length > 0 && heroFrameRatio < 0.5) {
    warnings.push(`focus: hero registered on only ${(heroFrameRatio * 100).toFixed(1)}% of sampled frames`);
  }
  if (unregisteredContainerFrames > 0) {
    warnings.push(`focus: container primitive drawn without registered hero on ${unregisteredContainerFrames} frames`);
  }

  // 2. Density (characters smaller than 2% of short side)
  let maxSmallChars = 0, peakAt = 0, overLimitFrames = 0;
  for (const f of studioFrames) {
    if (!f) continue;
    const count = f.smallChars ?? 0;
    if (count > maxSmallChars) {
      maxSmallChars = count;
      peakAt = f.t ?? 0;
    }
    if (count > 60) overLimitFrames++;
  }
  if (maxSmallChars > 60) {
    warnings.push(`density: ${maxSmallChars} small-text chars (<2% short side) at t=${peakAt.toFixed(2)}s exceeds 60`);
  }

  // 3. Scale range (max / min subject screen proportion across film)
  let scaleRangeRatio = 1, maxShare = 0, minShare = 0, scaleSource = "foreground";
  if (heroAreas.length >= 2) {
    maxShare = peakAreaRatio;
    minShare = Math.max(0.004, minAreaRatio);
    scaleRangeRatio = maxShare / minShare;
    scaleSource = "hero";
  } else if (n >= 2) {
    const first = frames[0];
    const corners = [first[0], first[95], first.at(-96), first.at(-1)];
    const bg = corners.sort((a, b) => corners.filter(x => x === b).length - corners.filter(x => x === a).length)[0];
    const covs = frames.map(buf => {
      let fg = 0;
      for (let i = 0; i < buf.length; i++) if (Math.abs(buf[i] - bg) > 20) fg++;
      return fg / buf.length;
    }).filter(c => c > 0.005);
    if (covs.length >= 2) {
      maxShare = Math.max(...covs);
      minShare = Math.min(...covs);
      const zoomSpread = scale.length ? Math.max(...scale) / Math.max(0.01, Math.min(...scale)) : 1;
      scaleRangeRatio = Math.max(maxShare / Math.max(0.005, minShare), zoomSpread * zoomSpread);
    }
  }
  if (scaleRangeRatio < 4) {
    warnings.push(`scaleRange: subject proportion spread ${scaleRangeRatio.toFixed(2)}x is below 4x`);
  }

  // 4. Stillness (contiguous near-identical frames > 0.8s)
  const intervals = [];
  let runStart = null, maxStill = 0;
  for (let i = 1; i < n; i++) {
    let diff = 0;
    const prev = frames[i - 1], curr = frames[i];
    for (let j = 0; j < curr.length; j++) diff += Math.abs(curr[j] - prev[j]);
    const mad = diff / curr.length;
    if (mad < 0.35) {
      if (runStart == null) runStart = (i - 1) * dt;
    } else if (runStart != null) {
      const end = i * dt, dur = end - runStart;
      maxStill = Math.max(maxStill, dur);
      if (dur > 0.8) intervals.push({ start: +runStart.toFixed(3), end: +end.toFixed(3), duration: +dur.toFixed(3) });
      runStart = null;
    }
  }
  if (runStart != null) {
    const end = n * dt, dur = end - runStart;
    maxStill = Math.max(maxStill, dur);
    if (dur > 0.8) intervals.push({ start: +runStart.toFixed(3), end: +end.toFixed(3), duration: +dur.toFixed(3) });
  }
  if (intervals.length > 0) {
    warnings.push(`stillness: ${intervals.length} interval(s) exceed 0.8s (max ${maxStill.toFixed(2)}s)`);
  }

  // 5. Repeat (consecutive identical composition fingerprints across beats/shots)
  const bp = Array.isArray(beatPlan) ? beatPlan : [];
  const segCount = Math.min(4, Math.max(1, Math.round(duration / 1.5)));
  const starts = bp.length >= 2
    ? bp.map(b => b.t)
    : Array.from({ length: segCount }, (_, i) => (i * duration) / segCount);
  const fingerprints = starts.map((s, idx) => {
    const mid = (s + (starts[idx + 1] ?? duration)) * 0.5;
    const fi = Math.min(n - 1, Math.max(0, Math.round((mid / Math.max(0.001, duration)) * (n - 1))));
    const sf = studioFrames[fi];
    if (sf?.hero) {
      const h = sf.hero;
      return `${Math.round(h.cx * 2)}:${Math.round(h.cy * 2)}:${Math.round(Math.log2(Math.max(0.015, h.areaRatio) * 32))}`;
    }
    const buf = frames[fi];
    if (!buf) return "empty";
    const bg = buf[0];
    let sx = 0, sy = 0, cnt = 0;
    for (let i = 0; i < buf.length; i++) {
      if (Math.abs(buf[i] - bg) <= 20) continue;
      sx += i % 96;
      sy += Math.floor(i / 96);
      cnt++;
    }
    if (!cnt) return "empty";
    const cx = sx / cnt / 96, cy = sy / cnt / 54, cov = cnt / buf.length;
    return `${Math.round(cx * 2)}:${Math.round(cy * 2)}:${Math.round(Math.log2(Math.max(0.015, cov) * 32))}`;
  });
  let streak = 1, maxConsecutive = 1;
  const repeatedBeats = [];
  for (let i = 1; i < fingerprints.length; i++) {
    if (fingerprints[i] === fingerprints[i - 1] && fingerprints[i] !== "empty") {
      streak++;
      if (streak >= 2) repeatedBeats.push(i);
      maxConsecutive = Math.max(maxConsecutive, streak);
    } else {
      streak = 1;
    }
  }
  if (maxConsecutive >= 3 || repeatedBeats.length >= 2) {
    warnings.push(`repeat: composition fingerprint repeated across consecutive beats (${fingerprints.join(" -> ")})`);
  }

  return {
    focus: {
      heroFrames: heroSamples.length,
      totalFrames: studioFrames.length,
      heroFrameRatio: +heroFrameRatio.toFixed(4),
      peakAreaRatio: +peakAreaRatio.toFixed(4),
      minAreaRatio: +minAreaRatio.toFixed(4),
      lowFocusFrames,
      unregisteredContainerFrames,
    },
    density: {
      maxSmallChars,
      peakAt: +peakAt.toFixed(3),
      overLimitFrames,
      limit: 60,
    },
    scaleRange: {
      ratio: +scaleRangeRatio.toFixed(3),
      maxShare: +maxShare.toFixed(4),
      minShare: +minShare.toFixed(4),
      source: scaleSource,
    },
    stillness: {
      maxDuration: +maxStill.toFixed(3),
      threshold: 0.8,
      intervals,
    },
    repeat: {
      fingerprints,
      maxConsecutive,
      repeatedBeats,
    },
    warnings,
  };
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
    if (options.strict && result.trace) trace.push(result.trace);
    studioFrames.push(result.studio ?? null);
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
  if (options.theme) params.set("theme", options.theme);
  if (options.ratio) params.set("ratio", options.ratio);
  if (options.finish) params.set("finish", options.finish);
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
  if (quick) await renderRange({ evaluate, options, root, out, report });
  else await renderFull(evaluate);
} catch (e) {
  errors.push(e.message);
} finally {
  await finish();
}

async function renderFull(evaluate) {
  const meta = await evaluate(`Promise.all([document.fonts.ready, window.assetsReady]).then(()=>{
 const canvas=document.querySelector('canvas')
 if (${!!fastSheet}) return {width:canvas.width,height:canvas.height,renderer:canvas.dataset.renderer,duration:window.duration,finish:window.finishConfig??null}
 return {bridgePlan:window.bridgePlan,camera:window.cameraTrack?.(${fps}),peakCuts:window.trackPeakCuts?.(${fps}),beatPlan:window.beatPlan,artWaiver:window.artWaiver,framing:window.auditFraming?.(${fps}),finish:window.finishConfig??null,width:canvas.width,height:canvas.height,renderer:canvas.dataset.renderer,duration:window.duration,plan:window.exportAudioPlan()}
 })`);
  const { width, height, duration: sourceDuration, plan } = meta;
  if (!fastSheet && sourceDuration !== plan.duration) errors.push("duration mismatch");
  const duration = Math.ceil(sourceDuration * fps - 1e-7) / fps;
  Object.assign(report, {
    width,
    height,
    duration,
    size: [width, height],
    framing: meta.framing,
    renderer: meta.renderer,
    finish: meta.finish ?? null,
    events: plan?.events?.length,
  });
  const sizes = options.ratio
    ? [OilVideo.ratios[options.ratio]]
    : Object.values(OilVideo.ratios);
  if (!sizes.some(([w, h]) => width === w && height === h))
    throw Error("invalid canvas dimensions");
  const times = rangeSheet ? null : await evaluate("window.sheetTimes??null");
  if (sheetRange) {
    const [a, b] = sheetRange;
    if (a >= duration || b > duration + 1e-6)
      throw Error(`--range ${options.range} exceeds duration ${duration}`);
    report.range = [a, Math.min(b, duration)];
  }
  if (times !== null) {
    if (!Array.isArray(times)) throw Error("window.sheetTimes must be an array of 16 times");
    if (times.length !== 16) throw Error(`window.sheetTimes: got ${times.length}, expected 16`);
    if (times.some(t => !Number.isFinite(t) || t < 0 || t >= duration))
      throw Error(`window.sheetTimes must contain finite seconds in [0, ${duration})`);
  }
  if (fastSheet) report.fastSheet = true;
  else {
    try {
      if (plan.timbre === "aurora") plan.bank = await import("../skills/oil-video-aurora/timbre.mjs");
      validate(plan);
      plan.duration = duration;
      plan.beatPlan ??= meta.beatPlan;
      report.bgm = resolveMusic(plan, options);
      report.foley = plan.events;
    } catch (e) {
      errors.push(e.message);
    }
    const issues = await evaluate("window.auditTimeline?.(" + fps + ") ?? []");
    if (issues.length) report.warnings.push({ warnings: issues });
  }
  await evaluate(
    `window.contact=document.createElement('canvas');contact.width=1440;contact.height=4*Math.round(360*${height / width});true`,
  );
  const [rangeStart, rangeEnd] = report.range ?? [0, duration];
  for (let i = 0; i < 16; i++) {
    const t = times?.[i] ?? (rangeStart + ((i + 0.5) * (rangeEnd - rangeStart)) / 16);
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
  if (fastSheet || rangeSheet) return;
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
      const k=960/Math.max(src.width,src.height);small.width=Math.round(src.width*k);small.height=Math.round(src.height*k);
      const c=small.getContext("2d");c.imageSmoothingQuality="high";c.drawImage(src,0,0,small.width,small.height);
      return [src.toDataURL("image/jpeg",.92),small.toDataURL("image/webp",.93)].map(s=>s.split(",")[1]);
    })()`);
    report.poster = "poster.jpg";
    await writeFile(join(dirname(out), report.poster), Buffer.from(jpg, "base64"));
    await writeFile(join(dirname(out), "poster-960.webp"), Buffer.from(webp, "base64"));
  }
  const clock = { width, height, fps, loop: !!options.loop, frames: Math.round(duration * fps) };
  if (options.strict) await evaluate("window.collectTrace=true");
  report.quantized = meta.bridgePlan?.quantized;
  const locked = resolveSfx({ ...clock, sfxEvents: plan.sfxEvents, seed: plan.seed ?? 47 });
  report.sfx = { count: locked.events.length, seed: locked.seed };
  if (options.export && !errors.length) await encode(evaluate, plan, locked);
  if (options.sheet && !errors.length) {
    const rate = options.strict ? fps : Math.min(30, fps);
    for (let i = 0; i < duration * rate; i++) await sample(evaluate, i / rate, false);
  }
  if (trace.length) {
    const lines = trace.map((row, n) => JSON.stringify({ n, cameraPoseSource: "engine", ...row }));
    await writeFile(sibling("continuity.ndjson"), lines.join("\n") + "\n");
  }
  if (frames.length) {
    report.art = audit({ frames, scale, duration, family: plan.timbre === "aurora" ? "aurora" : "white", beatPlan: meta.beatPlan });
    for (const rule of report.art.fail) errors.push("art." + rule);
    report.studio = computeStudioGuard({ frames, scale, studioFrames, beatPlan: meta.beatPlan, duration });
  }
}

async function finish() {
  server.close();
  server.closeAllConnections();
  if (encoder && encoder.exitCode === null) encoder.kill();
  await browser?.close();
  if (Number.isFinite(report.framing)) report.diagnostics = reviewNotes(report.framing, report.audio);
  report.ok = !errors.length && !(options.strict && report.warnings.length);
  if (staging) {
    try {
      if (report.ok) await rename(candidate, out);
    } finally {
      await rm(staging, { recursive: true, force: true });
    }
  }
  report.seconds = (performance.now() - started) / 1000;
  report.nodePeakRSSKiB = process.resourceUsage().maxRSS;
  await json(reportPath, report);
  console.log({ grid, ok: report.ok, errors, renderer: report.renderer });
  if (!report.ok) process.exitCode = 1;
}
