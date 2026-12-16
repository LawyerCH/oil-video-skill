import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { readStoryboard } from "./storyboard.mjs";

function interval(value) {
  const [start, end, ...rest] = value.split("..");
  if (rest.length || !start || !end || !(+start >= 0 && +end > +start && Number.isFinite(+end)))
    throw Error("expected start..end in seconds");
  return [+start, +end];
}

function schedule(root, options, duration, fps) {
  let start = 0, end = duration;
  if (options.range) [start, end] = interval(options.range);
  if (options.beat) {
    if (options.range) throw Error("choose --beat or --range");
    const board = readStoryboard(root);
    for (const { line, message } of board.warnings) console.warn(line, message);
    const beat = board.beats.find(b => +b.id === +options.beat);
    if (!beat) throw Error("unknown beat " + options.beat);
    start = beat.start;
    end = beat.end;
  }
  const handles = Number(options.handles ?? 0);
  const rate = Number(options["sample-fps"] ?? fps);
  if (!Number.isFinite(handles) || handles < 0 || !(rate > 0 && rate <= fps))
    throw Error("invalid handles or sample-fps");
  const first = Math.max(0, Math.round((start - handles) * fps));
  const last = Math.ceil(duration * fps - 1e-7);
  const stop = end + handles >= duration ? last : Math.round((end + handles) * fps);
  if (!(first < stop)) throw Error("empty frame interval");
  const frames = [];
  for (let i = 0; ; i++) {
    const frame = first + Math.round(i * fps / rate);
    if (frame >= stop) break;
    frames.push({ frame, t: frame / fps });
  }
  return { first, stop, rate, frames };
}

// Runs in Chrome. Draw the original master frame once, then copy it into the strip.
async function captureFrame(t, tile, label, reference, save) {
  const canvas = document.querySelector("canvas");
  if (tile) {
    const { x, y, width, height, cols, rows } = tile;
    const sheet = window.quickSheet ??= Object.assign(document.createElement("canvas"), {
      width: width * cols, height: rows * tile.cell
    });
    const ctx = sheet.getContext("2d");
    ctx.imageSmoothingQuality = "high";
    let offset = y;
    if (reference) {
      const image = new Image();
      image.src = reference;
      await image.decode();
      ctx.drawImage(image, x, y, width, height);
      offset += height;
    }
    window.draw(t);
    ctx.drawImage(canvas, x, offset, width, height);
    ctx.fillStyle = "#14161b";
    ctx.fillRect(x, offset + height, width, 30);
    ctx.font = "14px Menlo, monospace";
    ctx.fillStyle = "#f6f5f1";
    ctx.fillText(label, x + 10, offset + height + 20, width - 20);
  } else window.draw(t);
  return save ? canvas.toDataURL("image/png").split(",")[1] : null;
}

function ffmpeg(...args) {
  execFileSync("ffmpeg", ["-v", "error", "-y", ...args]);
}

export async function renderRange({ evaluate, options, root, out, report }) {
  const { fps } = report;
  const meta = await evaluate(`Promise.all([document.fonts.ready, window.assetsReady]).then(() => {
    const canvas = document.querySelector("canvas");
    return { width:canvas.width, height:canvas.height, duration:window.duration, renderer:canvas.dataset.renderer };
  })`);
  const { width, height, duration } = meta;
  const { first, stop, rate, frames } = schedule(root, options, duration, fps);
  Object.assign(report, meta, { startFrame:first, endFrame:stop, sampleFps:rate, frames });
  const compare = options.compare;
  const strip = compare || options.strip || options.sheet;
  const movie = compare || /\.mp4$/i.test(out);
  if (compare || (!strip && !movie)) await mkdir(out, { recursive:true });
  const temp = await mkdtemp(join(tmpdir(), "oil-quick-"));
  try {
    const count = frames.length;
    // Grow the grid before shrinking tiles. Each sample gets its own timecode.
    const layers = compare ? 2 : 1;
    const aspect = height / width;
    const cols = Math.min(count, Math.max(5, Math.ceil(Math.sqrt(count * aspect * layers))));
    const rows = Math.ceil(count / cols);
    const w = Math.min(384, Math.floor(340 / aspect) + 2, Math.floor(10000 / cols),
      Math.floor((10000 / rows - 30) / (aspect * layers)));
    if (strip && w < 80) throw Error("strip too large, reduce --sample-fps or shorten --range");
    const h = Math.round(w * aspect);
    const cell = h * layers + 30;
    const refPattern = join(temp, "ref%d.jpg");
    if (compare) {
      const [a, b] = options["ref-range"] ? interval(options["ref-range"]) : [first / fps, stop / fps];
      const speed = (stop - first) / fps / (b - a);
      ffmpeg("-ss", String(a), "-t", String(b - a), "-i", resolve(compare),
        "-vf", `settb=AVTB,setpts=(PTS-STARTPTS)*${speed},fps=${rate}:round=up,tpad=stop_mode=clone:stop_duration=1,scale=${width}:${height}:force_original_aspect_ratio=decrease,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2,setsar=1`,
        "-frames:v", String(count), "-q:v", "2", refPattern);
    }
    await evaluate("window.quickCapture=" + captureFrame.toString() + ";true");
    for (const [i, { frame, t }] of frames.entries()) {
      const tile = strip ? { width:w, height:h, cols, rows, cell,
        x:i % cols * w, y:Math.floor(i / cols) * cell } : null;
      const ref = compare ? "data:image/jpeg;base64," + await readFile(join(temp, "ref" + (i + 1) + ".jpg"), "base64") : "";
      const label = t.toFixed(3) + "s  F" + frame;
      const args = [t, tile, label, ref, !!movie || !strip].map(value => JSON.stringify(value));
      const png = await evaluate("quickCapture(" + args.join(",") + ")");
      if (png) {
        const file = movie ? join(temp, "frame" + (i + 1) + ".png") : join(out, "frame-" + String(frame).padStart(6, "0") + ".png");
        await writeFile(file, Buffer.from(png, "base64"));
      }
    }
    if (strip) {
      const jpg = await evaluate('quickSheet.toDataURL("image/jpeg",.95).split(",")[1]');
      await writeFile(compare ? join(out, "strip.jpg") : out, Buffer.from(jpg, "base64"));
    }
    if (movie) {
      // Retain the source frame clock. Duplicate only at encode time, even for
      // fractional playback factors and intervals ending between two samples.
      const slow = Number(options.slow ?? 1);
      const outputFrames = Math.max(1, Math.round((stop - first) * slow * 30 / fps));
      const sequence = path => ["-framerate", String(rate / slow), "-i", path];
      if (options.slow != null) Object.assign(report, { slow, outputFps: 30, outputFrames });
      ffmpeg(...sequence(join(temp, "frame%d.png")),
        ...(compare ? [...sequence(refPattern), "-filter_complex", "[1:v][0:v]hstack=shortest=1"] : []),
        ...(options.slow != null ? ["-vf", "tpad=stop_mode=clone:stop=-1,fps=30:round=up",
          "-frames:v", String(outputFrames), "-an", "-movflags", "+faststart"] : []),
        "-c:v", "libx264", "-preset", "veryfast", "-pix_fmt", "yuv420p", "-crf", "18",
        compare ? join(out, "sbs.mp4") : out);
    }
  } finally {
    await rm(temp, { recursive:true, force:true });
  }
}
