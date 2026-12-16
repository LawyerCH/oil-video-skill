import { spawn, execFileSync } from "node:child_process";
import { once } from "node:events";
import { writeFileSync } from "node:fs";

const median = (a) => {
  a = [...a].sort((x, y) => x - y);
  return (a[a.length >> 1] + a[(a.length - 1) >> 1]) / 2 || 0;
};
const len = (v) => Math.hypot(...v);
const sub = (a, b) => a.map((x, i) => x - b[i]);
const finite = (x) =>
  typeof x === "number"
    ? Number.isFinite(x)
    : !x || typeof x !== "object" || Object.values(x).every(finite);
const blocks = (w, h) => Math.ceil(w / 30) * Math.ceil(h / 30);

// Luma and chroma planes have identical 1/4-resolution geometry in this adapter.
function delta(a, b, w, h, full = true) {
  const cols = Math.ceil(w / 30),
    size = blocks(w, h);
  const tile = new Float64Array(size),
    chroma = new Float64Array(size),
    count = new Uint16Array(size);
  let sum = 0,
    changed = 0,
    mean = 0,
    uv = 0;
  for (let j = 0, i = 0; j < h; j++) {
    const row = Math.floor(j / 30) * cols;
    for (let x = 0; x < w; x++, i++) {
      const k = row + Math.floor(x / 30),
        d = b[i] - a[i],
        abs = Math.abs(d);
      sum += abs;
      tile[k] += abs;
      count[k]++;
      if (!full) continue;
      mean += d;
      if (abs > 24) changed++;
      if (b.length > w * h) {
        const c =
          Math.abs(a[i + w * h] - b[i + w * h]) +
          Math.abs(a[i + 2 * w * h] - b[i + 2 * w * h]);
        chroma[k] += c;
        uv += c;
      }
    }
  }
  const colorTiles = [];
  let high = 0,
    colorTile = 0;
  for (let k = 0; k < size; k++) {
    tile[k] /= count[k];
    chroma[k] /= count[k];
    if (tile[k] > tile[high]) high = k;
    if (tile[k] < 5 && chroma[k] > 30) {
      const x = (k % cols) * 120,
        y = Math.floor(k / cols) * 120;
      // A swept edge can cover only one corner of a tile. Locate the changed
      // pixels themselves instead of treating its geometric centre as evidence.
      let mass = 0,
        mx = 0,
        my = 0;
      for (let j = y / 4; j < Math.min(h, y / 4 + 30); j++)
        for (let i = x / 4; i < Math.min(w, x / 4 + 30); i++) {
          const index = j * w + i + w * h;
          const weight = Math.max(
            0,
            Math.abs(a[index] - b[index]) +
              Math.abs(a[index + w * h] - b[index + w * h]) -
              10,
          );
          mass += weight;
          mx += (4 * i + 2) * weight;
          my += (4 * j + 2) * weight;
        }
      colorTiles.push({
        x,
        y,
        centroid: [mx / mass, my / mass],
        w: Math.min(120, w * 4 - x),
        h: Math.min(120, h * 4 - y),
        uv: chroma[k],
        Y: tile[k],
      });
    }
    if (tile[k] < 5 && chroma[k] > colorTile) colorTile = chroma[k];
  }
  return {
    M: sum / (w * h),
    C: (100 * changed) / (w * h),
    delta: mean / (w * h),
    T: tile[high],
    tileX: (high % cols) * 120,
    tileY: Math.floor(high / cols) * 120,
    chroma: uv / (w * h),
    colorTile,
    ...(colorTiles.length ? { colorTiles } : {}),
    tile,
  };
}
// Bidirectional coarse-to-fine translational block matcher. Inconsistent blocks retain
// their uncompensated residual. Never infer visibility from a low spatial variance.
function compensate(a, b, w, h) {
  const cols = Math.ceil(w / 30),
    sums = new Float64Array(blocks(w, h)),
    counts = new Uint32Array(sums.length);
  function match(src, dst, x, y, bw, bh) {
    const error = (dx, dy, step) => {
      let e = 0,
        n = 0;
      for (let j = 0; j < bh; j += step)
        for (let i = 0; i < bw; i += step) {
          const k = (y + j) * w + x + i;
          e += Math.abs(src[k] - dst[k + dy * w + dx]);
          n++;
        }
      return e / n;
    };
    let dx = 0,
      dy = 0;
    for (const step of [8, 4, 2, 1]) {
      const l = dx,
        t = dy,
        skip = step >= 4 ? 3 : 2;
      let best = error(l, t, skip);
      if (!best && !dx && !dy) break;
      for (let j = t - 2 * step; j <= t + 2 * step; j += step)
        for (let i = l - 2 * step; i <= l + 2 * step; i += step) {
          if (x + i < 0 || x + i + bw > w || y + j < 0 || y + j + bh > h)
            continue;
          const e = error(i, j, skip);
          if (e < best) {
            best = e;
            dx = i;
            dy = j;
          }
        }
    }
    return [dx, dy];
  }
  let total = 0,
    good = 0,
    n = 0;
  for (let y = 0; y < h; y += 12)
    for (let x = 0; x < w; x += 12) {
      const bw = Math.min(12, w - x),
        bh = Math.min(12, h - y);
      const [dx, dy] = match(b, a, x, y, bw, bh),
        [rx, ry] = match(a, b, x + dx, y + dy, bw, bh);
      const consistent = Math.hypot(rx + dx, ry + dy) <= 2;
      n++;
      if (consistent) good++;
      const offset = consistent ? dy * w + dx : 0;
      for (let j = y; j < y + bh; j++)
        for (let i = x; i < x + bw; i++) {
          const k = j * w + i,
            idx = Math.floor(j / 30) * cols + Math.floor(i / 30);
          const e = Math.abs(b[k] - a[k + offset]);
          total += e;
          sums[idx] += e;
          counts[idx]++;
        }
    }
  return {
    residual: total / (w * h),
    local: Math.max(...sums.map((s, i) => s / counts[i])),
    matches: good / n,
  };
}

// Scan the native 4:2:0 chroma grid (also callable on Canvas RGBA and the
// area proxy). Long coloured runs alone are insufficient: require four thin
// connected edges and a low-variance, unpainted interior.
export function emptyOutlines(data, width, height, format = "yuv420p") {
  const rgba = format === "rgba",
    proxy = format === "proxy",
    stride = proxy ? 4 : 2;
  const w = width / stride,
    h = height / stride,
    area = width * height;
  const hits = [];
  if (proxy && data.length !== w * h * 3) return hits;
  const mark = (x, y) => {
    if (rgba) {
      const i = 8 * (y * width + x);
      return (
        data[i + 2] - data[i + 1] > 87 &&
        data[i + 2] - data[i] > 48 &&
        data[i + 1] < 159
      );
    }
    const i = y * w + x,
      base = proxy ? w * h : area;
    return (
      data[base + i] > (proxy ? 153 : 167) && data[base + w * h + i] >= 101
    );
  };
  const luma = (x, y) => {
    if (proxy) return data[y * w + x];
    const i = 2 * (y * width + x);
    return rgba ? data[i * 4 + 1] : data[i];
  };
  const min = Math.ceil(36 / stride),
    pad = Math.ceil(10 / stride);
  for (let y = 0; y < h - min; y++) {
    for (let x = 0; x < w; ) {
      if (!mark(x, y)) {
        x++;
        continue;
      }
      const l = x;
      while (x < w && mark(x, y)) x++;
      const r = x - 1,
        mid = (l + r) >> 1;
      if (r - l < min || (y && mark(mid, y - 1)) || mark(mid, y + pad))
        continue;
      let b = y + 1;
      while (b < h && mark(l, b) && mark(r, b)) b++;
      b--;
      if (b - y < min || !mark(mid, b) || mark(mid, b - pad)) continue;
      let filled = 0;
      for (let i = l; i <= r; i++) filled += Number(mark(i, b));
      if (filled < 0.92 * (r - l + 1)) continue;
      let lo = 255,
        hi = 0,
        empty = true;
      for (let j = y + pad; j <= b - pad && empty; j += 2)
        for (let i = l + pad; i <= r - pad; i += 2) {
          const Y = luma(i, j);
          lo = Math.min(Y, lo);
          hi = Math.max(Y, hi);
          if (mark(i, j) || hi - lo > 25) {
            empty = false;
            break;
          }
        }
      if (empty)
        hits.push({
          x: l * stride,
          y: y * stride,
          w: (r - l + 1) * stride,
          h: (b - y + 1) * stride,
          format,
        });
    }
  }
  return hits;
}

export function createPixelAudit({ width, height, loop = false }) {
  const w = width / 4,
    h = height / 4;
  if (!Number.isInteger(w) || !Number.isInteger(h))
    throw Error("timelineInvalid: use dimensions divisible by four");
  const start = [],
    recent = [],
    metrics = [],
    flashes = [];
  // A split screen can alternate light and dark halves with zero mean ΔY.
  // Compare signed changes at the same locations. Retain only the first and
  // most recent large transition so the loop seam costs constant memory.
  let firstChange, lastChange;
  function compareArea(a, b) {
    let reversed = 0;
    for (let i = 0; i < w * h; i++) if (a.signs[i] * b.signs[i] < 0) reversed++;
    b.metric.reversalArea = reversed / (w * h);
  }
  function recordChange(a, b, metric) {
    if (metric.C < 25) return;
    const signs = new Int8Array(w * h);
    for (let i = 0; i < signs.length; i++) {
      const y = b[i] - a[i];
      if (Math.abs(y) > 24) signs[i] = Math.sign(y);
    }
    const change = { signs, metric };
    if (lastChange) compareArea(lastChange, change);
    firstChange ??= change;
    lastChange = change;
  }
  function flash(prior, last, index, entry, exit, hold) {
    if (
      Math.min(entry.chroma, exit.chroma) >= 12 &&
      prior.length === w * h * 3
    ) {
      let directUV = 0;
      for (let i = w * h; i < prior.length; i++)
        directUV += Math.abs(prior[i] - last[i]);
      if (directUV / (w * h) <= 0.25 * Math.min(entry.chroma, exit.chroma))
        flashes.push({ n: index, tile: -1, hold, chroma: true });
    }
    if (Math.min(entry.T, exit.T) < 8) return;
    const direct = delta(prior, last, w, h, false);
    const check = (a, b, d, threshold, tile) => {
      const I = (a + b - d) / 2;
      if (I > threshold && d <= 0.25 * Math.min(a, b))
        flashes.push({ n: index, I, tile, hold });
    };
    check(entry.M, exit.M, direct.M, 8, -1);
    for (let i = 0; i < direct.tile.length; i++)
      check(entry.tile[i], exit.tile[i], direct.tile[i], 25, i);
  }
  // Compare the same tile across three frames. A one-frame chroma pulse
  // reverses even when luma and the rest of the moving mask stay unchanged.
  function pulse(prev, cur, next, entry, exit) {
    if (!entry.colorTiles && !exit.colorTiles) return;
    for (const diff of [entry, exit]) {
      for (const tile of diff.colorTiles ?? []) {
        let left = 0,
          right = 0,
          direct = 0;
        for (let y = tile.y / 4; y < (tile.y + tile.h) / 4; y++)
          for (let x = tile.x / 4; x < (tile.x + tile.w) / 4; x++)
            for (let i = w * h + y * w + x; i < 3 * w * h; i += w * h) {
              left += Math.abs(cur[i] - prev[i]);
              right += Math.abs(next[i] - cur[i]);
              direct += Math.abs(prev[i] - next[i]);
            }
        const factor = 16 / (tile.w * tile.h);
        tile.support = Math.max(
          tile.support ?? 0,
          (diff === entry ? right : left) * factor,
        );
        if (
          Math.min(left, right) * factor > 20 &&
          direct < 0.35 * Math.min(left, right)
        )
          tile.reversal = true;
      }
    }
  }
  function add(buf) {
    if (buf.length !== w * h * 3 && buf.length !== w * h)
      throw Error("timelineInvalid: plane length");
    const n = metrics.length;
    if (n < 6) start.push(buf);
    const diff = delta(recent.at(-1) ?? buf, buf, w, h);
    if (n) recordChange(recent.at(-1), buf, diff);
    const outlines = emptyOutlines(buf, width, height, "proxy");
    if (outlines.length) diff.outlines = outlines;
    metrics.push(diff);
    if (n >= 2) {
      const d = metrics[n - 1];
      pulse(recent.at(-2), recent.at(-1), buf, d, metrics[n]);
      if (
        d.M >= 24 ||
        (d.M >= 8 && d.M >= Math.max(metrics[n - 2].M, metrics[n].M)) ||
        (d.T >= 25 && d.T > 2.5 * Math.max(metrics[n - 2].T, metrics[n].T)) ||
        d.chroma >= 12 ||
        d.colorTile > 30
      )
        Object.assign(d, compensate(recent.at(-2), recent.at(-1), w, h));
    }
    for (const k of [1, 2])
      if (n > k)
        flash(recent.at(-1 - k), buf, n - k, metrics[n - k], metrics[n], k);
    recent.push(buf);
    if (recent.length > 7) recent.shift();
  }
  function finish() {
    const N = metrics.length;
    if (loop && N >= 2) {
      Object.assign(metrics[0], delta(recent.at(-1), start[0], w, h));
      recordChange(recent.at(-1), start[0], metrics[0]);
      if (firstChange && firstChange !== lastChange)
        compareArea(lastChange, firstChange);
      const frame = (i) => (i < 0 ? recent.at(i) : start[i]);
      if (N >= 3) {
        pulse(frame(-2), frame(-1), frame(0), metrics.at(-1), metrics[0]);
        pulse(frame(-1), frame(0), frame(1), metrics[0], metrics[1]);
      }
      for (const i of [-1, 0])
        if (metrics.at(i).T >= 25 || metrics.at(i).M >= 8)
          Object.assign(
            metrics.at(i),
            compensate(frame(i - 1), frame(i), w, h),
          );
      for (const k of [1, 2])
        for (let i = 0; i <= k && N > k; i++)
          flash(
            frame(i - k - 1),
            frame(i),
            (i - k + N) % N,
            metrics.at(i - k),
            metrics[i],
            k,
          );
    }
    for (const d of metrics) delete d.tile;
    return { metrics, flashes };
  }
  return { add, finish };
}

export function glyphInk(trace, read, width, height) {
  for (const type of trace.types ?? []) {
    if (!Number.isFinite(type.x) || !Number.isFinite(type.y)) continue;
    for (const g of type.glyphs) {
      let ink = 0;
      const x = type.x + g.x,
        y = type.y + g.y;
      for (
        let j = Math.max(0, Math.round(y - type.em * 0.51));
        j < Math.min(height, Math.round(y + type.em * 0.51));
        j++
      )
        for (
          let i = Math.max(0, Math.round(x));
          i < Math.min(width, Math.round(x + g.advance));
          i++
        )
          ink += Math.max(0, Math.min(1, (225 - read(j * width + i)) / 185));
      g.ink = ink;
    }
  }
}
// Optional colour-specific insertion point measurement. Only inspect the
// declared ink band, on native-resolution pixels before proxy decimation.
function locateCaret(frame, type, width, height) {
  if (!type.caretRGB || type.caretAlpha < 0.9) return;
  const x = type.x + type.caretX,
    y = type.y + type.caretY,
    area = width * height;
  const [r, g, b] = type.caretRGB,
    blue = b - g,
    red = r - g;
  let l = width,
    h = -1;
  for (
    let i = Math.max(0, Math.floor(x - type.em));
    i < Math.min(width, x + type.em);
    i++
  ) {
    let columns = 0;
    for (
      let j = Math.max(0, Math.floor(y - type.em * 0.58));
      j < Math.min(height, y + type.em * 0.58);
      j++
    ) {
      const k = (j >> 1) * (width >> 1) + (i >> 1);
      const u = frame[area + k] - 128,
        v = frame[area * 1.25 + k] - 128;
      const dg = -0.213 * u - 0.533 * v;
      const db = 2.112 * u - dg,
        dr = 1.793 * v - dg;
      if (Math.hypot(db - blue, dr - red) < 78) columns++;
    }
    if (columns >= 0.66 * type.em) {
      l = Math.min(l, i);
      h = Math.max(h, i);
    }
  }
  type.inkCaret = h < l ? null : (l + h + 1) / 2;
}
export async function decodeMovie(path, { width, height, trace, loop }) {
  const probe = JSON.parse(
    execFileSync(
      "ffprobe",
      [
        "-v",
        "error",
        "-select_streams",
        "v:0",
        "-show_entries",
        "frame=best_effort_timestamp_time:stream=width,height,pix_fmt,color_space,color_range,r_frame_rate,color_transfer,color_primaries",
        "-of",
        "json",
        path,
      ],
      { maxBuffer: 64 * 1024 * 1024 },
    ),
  );
  const stream = probe.streams[0];
  if (
    stream.width !== width ||
    stream.height !== height ||
    stream.pix_fmt !== "yuv420p" ||
    stream.color_space !== "bt709" ||
    stream.color_primaries !== "bt709" ||
    stream.color_transfer !== "bt709" ||
    stream.color_range === "pc"
  )
    throw Error("timelineInvalid: expected limited BT.709 yuv420p");
  const pixels = createPixelAudit({ width, height, loop }),
    area = width * height;
  const p = spawn(
    "ffmpeg",
    [
      "-v",
      "error",
      "-i",
      path,
      "-map",
      "0:v:0",
      "-fps_mode",
      "passthrough",
      "-pix_fmt",
      "yuv420p",
      "-f",
      "rawvideo",
      "pipe:1",
    ],
    { stdio: ["ignore", "pipe", "inherit"] },
  );
  const done = once(p, "close"),
    frame = Buffer.alloc(area * 1.5);
  let pos = 0,
    n = 0;
  try {
    for await (const part of p.stdout) {
      let i = 0;
      while (i < part.length) {
        const size = Math.min(part.length - i, frame.length - pos);
        part.copy(frame, pos, i, i + size);
        i += size;
        pos += size;
        if (pos !== frame.length) continue;
        const small = Buffer.alloc((area * 3) / 16);
        let k = 0;
        for (const [start, step] of [
          [0, 4],
          [area, 2],
          [area * 1.25, 2],
        ]) {
          const stride = (width * step) / 4;
          for (let y = 0; y < height / 4; y++)
            for (let x = 0; x < width / 4; x++) {
              const base = start + step * (y * stride + x);
              let sum = 0;
              for (let j = 0; j < step; j++)
                for (let l = 0; l < step; l++)
                  sum += frame[base + j * stride + l];
              small[k++] = Math.round(sum / (step * step));
            }
        }
        if (trace[n]) {
          trace[n].outlines = emptyOutlines(frame, width, height);
          glyphInk(trace[n], (i) => frame[i], width, height);
          for (const type of trace[n].types)
            locateCaret(frame, type, width, height);
        }
        pixels.add(small);
        pos = 0;
        n++;
      }
    }
    if ((await done)[0] || pos || n !== probe.frames.length)
      throw Error("timelineInvalid: decoder EOF");
    return {
      ...pixels.finish(),
      stream,
      pts: probe.frames.map((f) => +f.best_effort_timestamp_time),
    };
  } finally {
    if (p.exitCode === null) p.kill();
  }
}
const pointList = (o) => [o.center, ...(o.corners ?? []), o.focus ?? o.center];
const speed = (a, b) => sub(b.center, a.center);
const hard = (b) => b.kind === "cut" || b.kind === "worldCut";
const named = (v) => typeof v === "string" && v.trim().length > 0;
const poseFields = ["x", "y", "zoom", "yaw", "pitch", "roll"];
const isPose = (p) =>
  p?.zoom > 0 && poseFields.every((k) => Number.isFinite(p[k]));
// Legacy adapters provide only projected corners. Mark the planar estimate
// explicitly so consumers never mistake it for measured 3-D camera angles.
function planarPose(camera, width) {
  const [x, y] = camera[4],
    axis = sub(camera[1], camera[0]);
  return {
    x,
    y,
    zoom: len(axis) / width,
    yaw: 0,
    pitch: 0,
    roll: (Math.atan2(axis[1], axis[0]) * 180) / Math.PI,
  };
}

function verifyEdits({ bridges, trace, metrics, loop, N, at, fail }) {
  const edits = new Map();
  const seen = new Set();
  const visible = (f, key) =>
    f?.objects?.find?.((o) => o?.key === key && o.visible > 0.05);
  // A jump cut may retain the same object key and content. In that case
  // require a framing step distinguishable from ordinary tracking.
  function reframed(a, z, n) {
    const distance = (p, q) => {
      if (!Array.isArray(p?.center) || !Array.isArray(q?.center)) return 0;
      return Math.max(
        len(speed(p, q)),
        Math.abs(p.w - q.w),
        Math.abs(p.h - q.h),
      );
    };
    const before = visible(trace[at(n - 2)], a.key);
    const after = visible(trace[at(n + 1)], z.key);
    return (
      distance(a, z) >
      Math.max(
        0.1 * Math.min(a.w, z.w),
        3 * distance(before, a),
        3 * distance(z, after),
      )
    );
  }
  for (const b of bridges.filter(hard)) {
    const n = b.atFrame,
      world = b.kind === "worldCut";
    const [from, to] = world
      ? [b.fromWorld, b.toWorld]
      : [b.fromAnchor, b.toAnchor];
    if (
      !Number.isInteger(n) ||
      n < (loop ? 0 : 1) ||
      n >= N ||
      b.at != null ||
      ![b.id, b.intent, from, to].every(named) ||
      b.shutterIsolation !== true ||
      (world && from === to) ||
      seen.has(n) ||
      bridges.filter((v) => v.id === b.id).length !== 1 ||
      b.key ||
      b.carry?.length ||
      b.peakKey ||
      b.fullCover
    ) {
      fail(0, "timelineInvalid", "invalid cut declaration", b.id);
      continue;
    }
    seen.add(n);
    const left = trace[at(n - 1)],
      right = trace[n],
      pixel = metrics[n];
    const a = visible(left, from),
      z = visible(right, to);
    const change = world
      ? left?.world === from && right?.world === to
      : a &&
        z &&
        (from !== to
          ? !visible(left, to) && !visible(right, from)
          : a.contentKey !== z.contentKey || reframed(a, z, n));
    // A marker or a changed string alone is not a cut. Independently require
    // decoded evidence at the *same* adjacent-frame pair.
    if (
      !change ||
      !right?.bridgeIds?.includes?.(b.id) ||
      !(pixel?.M > 0 || pixel?.T > 0 || pixel?.chroma > 0)
    ) {
      fail(n, "cutMismatch", "missing edit or wrong sides", b.id, { from, to });
      continue;
    }
    edits.set(n, b);
    for (const [frame, other, expected, excluded] of [
      [left, right, from, to],
      [right, left, to, from],
    ]) {
      function wrongSide(t) {
        if (
          !Array.isArray(t?.visibleKeys) ||
          new Set(t.visibleKeys).size !== t.visibleKeys.length ||
          (world && t.world !== expected)
        )
          return true;
        if (
          t.dt === 0 &&
          frame.objects?.some?.(
            (o) => o?.visible > 0.05 && !t.visibleKeys.includes(o.key),
          )
        )
          return true;
        if (
          !world &&
          (!t.visibleKeys.includes(expected) ||
            (expected !== excluded && t.visibleKeys.includes(excluded)))
        )
          return true;
        // Mixed draws can have a correct time and world label but also show
        // the outgoing object. Match content too for a reused anchor key.
        for (const o of Array.isArray(other?.objects) ? other.objects : []) {
          if (!(o?.visible > 0.05)) continue;
          const own = visible(frame, o.key);
          if (!own && t.visibleKeys.includes(o.key)) return true;
          if (
            own &&
            own.contentKey !== o.contentKey &&
            t.visibleContent?.[o.key] !== own.contentKey
          )
            return true;
        }
        return false;
      }
      if (
        !Array.isArray(frame?.taps) ||
        !frame.taps.length ||
        !frame.taps.some((t) => t?.dt === 0) ||
        frame.taps.some(wrongSide)
      )
        fail(frame?.n ?? n, "maskLeak", "cut exposure identity", b.id);
    }
    // A return to the outgoing world/anchor after a one- or two-frame
    // insert is still a flash, even when the return was declared too.
    for (const hold of [1, 2]) {
      if (hold >= N - 1) continue;
      const f = trace[at(n + hold)];
      const reverted = world
        ? f?.world === from
        : from !== to
          ? visible(f, from) && !visible(f, to)
          : a.contentKey !== z.contentKey &&
            visible(f, from)?.contentKey === a.contentKey;
      if (reverted)
        fail(n, "flashFrame", "short edit reversal", b.id, { hold });
    }
  }
  return edits;
}

// A large impulse is not itself a burst. Require a rested or cut boundary,
// followed by four coherent, decaying steps with no cliff or sawtooth.
// Test both time directions. Only the stencil touching the launch benefits.
function smoothBurst(point, n, d) {
  for (const sign of [1, -1]) {
    for (const offset of [-2, -1, 0, 1]) {
      const origin = n + offset;
      const start = point(origin),
        before = point(origin - sign);
      if (!start || (before && len(sub(start, before)) > 0.05)) continue;
      let prior = start,
        axis,
        previous,
        ratio,
        peak = 0,
        count = 0;
      for (let i = 1; i <= 12; i++) {
        const p = point(origin + i * sign);
        if (!p) break;
        const step = sub(p, prior),
          magnitude = len(step);
        if (magnitude < Math.max(0.1, peak * 0.01)) break;
        if (!axis) {
          if (magnitude > 0.23 * d) break;
          peak = magnitude;
          axis = step.map((v) => v / magnitude);
        } else {
          const decay = magnitude / previous;
          if (
            decay >= 1 ||
            decay < 0.32 ||
            (ratio && Math.abs(decay - ratio) > 0.22) ||
            step[0] * axis[0] + step[1] * axis[1] < 0.99 * magnitude
          ) {
            count = 0;
            break;
          }
          ratio = decay;
        }
        previous = magnitude;
        prior = p;
        count++;
      }
      if (count >= 4 && previous < 0.9 * peak) return true;
    }
  }
  return false;
}

function diagnose({ trace, map, poses, metrics, edits, fps, d, bridges }) {
  const pingPong = [],
    tracks = new Map();
  const motionSegments = { interior: 0, cutIn: 0, cutOut: 0, both: 0 };
  const cuts = [...edits.keys()].sort((a, b) => a - b);
  const near = Math.round(0.12 * fps);
  const scales = new Map();
  // Different shots may deliberately replace the hero's objectKey. Also
  // compare the dominant visible hero in each frame across these edits.
  const framing = { low: Infinity, high: 0 };
  function finish(track) {
    const { key, samples } = track;
    if (samples.length < 2) return;
    const camera = key === "@camera";

    for (const axis of camera ? poseFields : ["x", "y", "scale"]) {
      const log = axis === "zoom" || axis === "scale";
      const minimum = log
        ? 0.04
        : axis === "x" || axis === "y"
          ? 0.015 * d
          : 0.75;
      const diff = (a, b) =>
        log ? Math.log(b[axis] / a[axis]) : b[axis] - a[axis];
      let start = samples[0],
        peak = start,
        last,
        direction = 0;
      function leg() {
        const delta = diff(start, peak);
        if (Math.abs(delta) < minimum) return;
        // Trim flat holds before classifying proximity to an edit.
        let first = start.n,
          end = peak.n;
        const sample = (n) => samples[n - samples[0].n];
        while (
          first < end &&
          Math.abs(diff(start, sample(first + 1))) < minimum * 1e-6
        )
          first++;
        while (
          end > first &&
          Math.abs(diff(peak, sample(end - 1))) < minimum * 1e-6
        )
          end--;
        const cutIn = cuts.some((k) => first >= k && first - k <= near);
        const cutOut = cuts.some((k) => end < k && k - end <= near);
        motionSegments[
          cutIn ? (cutOut ? "both" : "cutIn") : cutOut ? "cutOut" : "interior"
        ]++;
        if (
          last &&
          last.delta * delta < 0 &&
          !samples
            .slice(last.first - samples[0].n, end - samples[0].n + 1)
            .some((s) => s.gesture)
        ) {
          const ratio = Math.abs(delta / last.delta);
          if (ratio >= 0.2)
            pingPong.push({
              layer: camera ? "cameraPose" : "object",
              objectKey: key,
              axis,
              startFrame: last.first,
              turnFrame: last.end,
              endFrame: end,
              extrema: [last.start[axis], start[axis], peak[axis]],
              ratio,
            });
        }
        last = { start, delta, first, end };
      }
      for (const s of samples.slice(1)) {
        const move = diff(peak, s);
        if (!direction || move * direction >= 0) {
          if (!direction && Math.abs(diff(start, s)) >= minimum)
            direction = Math.sign(diff(start, s));
          if (
            direction ||
            Math.abs(diff(start, s)) >= Math.abs(diff(start, peak))
          )
            peak = s;
        } else if (Math.abs(move) >= minimum) {
          leg();
          start = peak;
          peak = s;
          direction = Math.sign(move);
        }
      }
      leg();
    }
  }
  function append(key, sample) {
    const range = scales.get(key) ?? { low: Infinity, high: 0 };
    range.low = Math.min(range.low, sample.scale);
    range.high = Math.max(range.high, sample.scale);
    scales.set(key, range);
    const old = tracks.get(key);
    if (!old || old.samples.at(-1).n !== sample.n - 1 || edits.has(sample.n)) {
      if (old) finish(old);
      tracks.set(key, { key, samples: [] });
    }
    tracks.get(key).samples.push(sample);
  }
  for (const [n, objects] of map.entries()) {
    const pose = poses[n];
    if (isPose(pose))
      append("@camera", {
        ...pose,
        n,
        scale: pose.zoom,
        gesture: trace[n]?.cameraGesture,
      });
    let hero = 0;
    for (const [key, o] of objects) {
      if (
        key === "@camera" ||
        o.visible <= 0.05 ||
        !o.center ||
        !(o.w > 0 && o.h > 0)
      )
        continue;
      const scale = Math.sqrt(o.w * o.h);
      if (o.role === "hero") hero = Math.max(hero, scale);
      append(key, {
        n,
        gesture: o.gesture,
        x: o.center[0],
        y: o.center[1],
        scale,
      });
    }
    if (hero) {
      framing.low = Math.min(framing.low, hero);
      framing.high = Math.max(framing.high, hero);
    }
  }
  for (const track of tracks.values()) finish(track);
  const span = (r) => (r ? r.high / r.low : 1);
  const heroScaleSpan = framing.high ? span(framing) : null;
  const maxScaleSpan = [...scales.values()].reduce(
    (a, r) => Math.max(a, span(r)),
    heroScaleSpan ?? 1,
  );
  const cameraZoomSpan = span(scales.get("@camera"));
  const nearStill = metrics.filter(
    (m, n) => m?.M < 1 && m.chroma < 1 && !edits.has(n),
  ).length;
  return {
    pingPong,
    rhythmSummary: {
      nearStillFraction: nearStill / (metrics.length || 1),
      declaredCuts: bridges.filter(hard).length,
      motionSegments,
      maxScaleSpan,
      heroScaleSpan,
      cameraZoomSpan,
    },
  };
}

export function auditContinuity({
  fps = 60,
  frames,
  loop = false,
  width = 1080,
  height = 1920,
  decoded,
  trace = [],
  bridges = [],
  source = "canvas",
  output,
}) {
  const d = Math.min(width, height),
    events = [],
    counts = {},
    peaks = [],
    worstByRole = {},
    failed = new Set(),
    histogram = {};
  const metrics = decoded?.metrics ?? decoded ?? [],
    pts = decoded?.pts ?? trace.map((f) => f?.pts);
  const report = {
    version: "continuity-v2",
    source,
    counts,
    peaks,
    events,
    failedFrames: [],
    worstByRole,
    stripPaths: [],
    histogram,
    fail: [],
    candidates: [],
  };
  const seen = new Set();
  function fail(n, code, reason, key, detail) {
    const id = [n, code, reason, key].join("/");
    if (seen.has(id)) return;
    seen.add(id);
    failed.add(n);
    counts[code] = (counts[code] ?? 0) + 1;
    events.push({ n, code, reason, key, detail });
  }
  const N = frames,
    at = (i) => (loop ? ((i % N) + N) % N : i);
  if (
    !Number.isInteger(N) ||
    N <= 0 ||
    !Number.isFinite(fps) ||
    fps <= 0 ||
    trace.length !== N ||
    metrics.length !== N ||
    pts.length !== N
  )
    fail(0, "timelineInvalid", "incomplete clock", null, {
      frames,
      trace: trace.length,
      metrics: metrics.length,
      pts: pts.length,
    });
  const edits = verifyEdits({ bridges, trace, metrics, loop, N, at, fail });
  // n indexes the edge from n-1 to n. Never cross an edit in either
  // direction, including at the seam of a looping film.
  const connected = (a, b) => {
    for (let i = Math.min(a, b) + 1; i <= Math.max(a, b); i++)
      if (edits.has(at(i))) return false;
    return true;
  };
  const map = [],
    poses = [],
    runs = new Map();
  let shot = 0;
  const realPoint = (p) =>
    Array.isArray(p) && p.length === 2 && p.every(Number.isFinite);
  for (const [n, f] of trace.entries()) {
    if (edits.has(n)) shot++;
    const m = metrics[n];
    if (
      !f ||
      f.n !== n ||
      !Number.isFinite(f.pts) ||
      Math.abs(f.pts - n / fps) > 1e-5 ||
      !(Math.abs(pts[n] - n / fps) <= 1e-5) ||
      !finite(f) ||
      !m ||
      !finite(m) ||
      !["M", "C", "T", "delta", "chroma"].every((key) =>
        Number.isFinite(m[key]),
      ) ||
      !Array.isArray(f.objects) ||
      !f.objects.length ||
      f.objects.some((o) => !o || typeof o !== "object") ||
      !Array.isArray(f.camera) ||
      f.camera?.length !== 5 ||
      !f.camera.every(realPoint) ||
      (f.cameraPose !== undefined && !isPose(f.cameraPose)) ||
      !Array.isArray(f.types) ||
      !Array.isArray(f.maskStats) ||
      !Array.isArray(f.bridgeIds) ||
      (f.taps != null && (!Array.isArray(f.taps) || f.taps.some((t) => !t)))
    ) {
      fail(n, "timelineInvalid", "missing frame or projection");
      map.push(new Map());
      continue;
    }
    poses[n] = f.cameraPose ?? planarPose(f.camera, width);
    if (trace[at(n - 1)] && trace[at(n - 1)].world !== f.world && !edits.has(n))
      fail(n, "unbridgedCut", "undeclared world change");
    const objects = new Map(f.objects.map((o) => [o.key, o]));
    map.push(objects);
    if (f.seekHash && f.seekHash !== f.repeatedHash)
      fail(n, "motionDiscontinuity", "seek divergence");
    const outlines = [...(f.outlines ?? []), ...(m.outlines ?? [])];
    if (outlines.length)
      fail(n, "orphanVisual", "empty outline", null, outlines);
    if (f.paints) {
      const targets = f.objects.filter((o) =>
        ["selection", "handle", "pointer"].includes(o.role),
      );
      const matches = (p, o) =>
        p.key === o.key &&
        p.host === o.host &&
        p.role === o.role &&
        p.operations > 0 &&
        Math.abs(p.pts - f.pts) < 1e-7 &&
        objects.has(p.host);
      for (const p of f.paints)
        if (targets.filter((o) => matches(p, o)).length !== 1)
          fail(n, "orphanVisual", "unregistered paint", p.key);
      for (const o of targets)
        if (f.paints.filter((p) => matches(p, o)).length !== 1)
          fail(n, "orphanVisual", "missing paint", o.key);
    }
    if (objects.size !== f.objects.length || f.unregistered?.length)
      fail(n, "orphanVisual", "duplicate or unregistered visual");
    for (const o of f.objects) {
      if (
        !o.key ||
        !o.role ||
        !realPoint(o.center) ||
        !Array.isArray(o.corners) ||
        o.corners.length !== 4 ||
        !o.corners.every(realPoint) ||
        !Number.isFinite(o.visible) ||
        o.visible < 0 ||
        o.visible > 1 + 1e-7 ||
        !Number.isFinite(o.alpha) ||
        o.alpha < 0 ||
        o.alpha > 1 ||
        !(o.w > 0 && o.h > 0)
      )
        fail(n, "timelineInvalid", "incomplete projection", o.key);
      const parent = objects.get(o.host);
      if (o.role === "line" && o.visible > 0.05) {
        const b = o.binding ?? {};
        const validPort = (key, point) => {
          const port = f.ports?.[key];
          if (
            !realPoint(point) ||
            !realPoint(port?.point) ||
            !(Math.abs(port.pts - f.pts) < 1e-7) ||
            len(sub(point, port.point)) > 1e-4
          )
            return false;
          const owner = objects.get(key);
          if (!owner) return true; // Resolved off-stage port behind the mask.
          const anchor =
            port.anchor === "center"
              ? owner.center
              : port.anchor === "corner"
                ? owner.corners?.[port.index]
                : null;
          return realPoint(anchor) && len(sub(anchor, point)) < 1e-4;
        };
        if (
          !validPort(b.from, b.fromAnchor) ||
          !validPort(b.to, b.toAnchor) ||
          !(Math.abs(b.pts - f.pts) < 1e-7) ||
          !(len(sub(b.toAnchor, b.fromAnchor)) > 1e-6) ||
          !(b.progress >= 0 && b.progress <= 1) ||
          !realPoint(o.center) ||
          len(
            sub(
              o.center,
              b.fromAnchor.map((v, i) => v + (b.toAnchor[i] - v) * b.progress),
            ),
          ) > 1e-4
        )
          fail(n, "orphanVisual", "invalid projected binding", o.key, b);
      }
      if (
        o.visible > 0.05 &&
        ((o.host && !parent) ||
          (["selection", "pointer", "handle"].includes(o.role) &&
            (!parent?.contentKey || parent.visible <= 0.05)) ||
          (o.role === "selection" && (o.empty || parent.empty)) ||
          (o.role === "line" &&
            (!o.binding?.from ||
              !o.binding?.to ||
              o.binding.from === o.binding.to)) ||
          (o.role === "decoration" && (!o.purpose || !o.host || !o.life)) ||
          (o.empty && o.role !== "mask"))
      )
        fail(n, "orphanVisual", "no visible target", o.key);
    }
    if (Array.isArray(f.camera) && f.camera.length === 5)
      objects.set("@camera", {
        center: f.camera[4],
        corners: f.camera.slice(0, 4),
        visible: 1,
        role: "camera",
      });
    const taps = f.taps ?? [],
      sum = taps.reduce((a, b) => a + b.weight, 0),
      center = taps.reduce((a, b) => a + b.dt * fps * b.weight, 0);
    histogram[taps.length] = (histogram[taps.length] ?? 0) + 1;
    const cut = edits.has(n);
    const moving =
      !cut && bridges.some((b) => b.atFrame === n && b.kind !== "identity");
    if (
      !taps.length ||
      (moving && taps.length < 5) ||
      new Set(taps.map((t) => t.t)).size !== taps.length ||
      !(Math.abs(sum - 1) <= 1e-6) ||
      (!cut && (loop || (n > 0 && n < N - 1)) && !(Math.abs(center) <= 0.02)) ||
      taps.some(
        (t) =>
          !Number.isFinite(t.t) ||
          !Number.isFinite(t.dt) ||
          Math.abs(t.dt * fps) > 0.5 ||
          (cut && (t.dt < 0 || t.t < n / fps || t.evaluated < n / fps)) ||
          (edits.has(at(n + 1)) &&
            (t.t * fps >= n + 1 || t.evaluated * fps >= n + 1)) ||
          !(t.weight > 0) ||
          !Number.isFinite(t.evaluated) ||
          Math.abs(t.t - t.evaluated) > 1e-7 ||
          Math.abs(
            (loop ? (((n + t.dt * fps) % N) + N) % N : n + t.dt * fps) -
              t.t * fps,
          ) > 1e-6,
      ) ||
      (moving && (!taps.some((t) => t.dt < 0) || !taps.some((t) => t.dt > 0)))
    )
      fail(n, "maskLeak", "shutterGap");
    const swaps = f.maskStats.filter((m) => m.swap === true);
    for (const bridge of bridges)
      if (
        bridge.fullCover &&
        bridge.atFrame === n &&
        swaps.filter((m) => m.key === bridge.id).length !== 1
      )
        fail(n, "maskLeak", "missing full-cover swap", bridge.id);
    for (const m of swaps) {
      const blocks = m.blocks;
      const minimumOk = (x) => Number.isFinite(x) && x >= 0.98 && x <= 1;
      const covered = (x) =>
        Number.isFinite(x?.coverage) && x.coverage >= 0.995 && x.coverage <= 1;
      if (
        !m.key ||
        !covered(m) ||
        !Array.isArray(blocks) ||
        !blocks.length ||
        (m.grid && blocks.length !== m.grid[0] * m.grid[1]) ||
        !blocks.every(minimumOk) ||
        (m.minimum != null && !minimumOk(m.minimum)) ||
        taps.some(
          (t) =>
            t.mask?.key !== m.key ||
            !covered(t.mask) ||
            !(
              minimumOk(t.mask.minimum) ||
              (t.mask.minimum == null &&
                Array.isArray(t.mask.blocks) &&
                t.mask.blocks.length === blocks.length &&
                t.mask.blocks.every(minimumOk))
            ),
        )
      )
        fail(n, "maskLeak", "exposed swap", m.key);
    }
    for (const type of f.types) {
      if (
        !Array.isArray(type.glyphs) ||
        !type.id ||
        !Number.isFinite(type.em) ||
        type.em <= 0
      ) {
        fail(n, "timelineInvalid", "incomplete typography");
        continue;
      }
      const key = JSON.stringify([shot, type.id]);
      if (!runs.has(key)) runs.set(key, []);
      runs.get(key).push([n, type]);
    }
  }
  function maskCovers(mask, x, y, margin = 0) {
    if (!Number.isFinite(mask.front)) return false;
    if (realPoint(mask.origin))
      return (
        Math.hypot(x - mask.origin[0], y - mask.origin[1]) <=
        mask.front + margin
      );
    if (["x", "y"].includes(mask.axis) && Math.abs(mask.side) === 1)
      return ((mask.axis === "x" ? x : y) - mask.front) * mask.side >= -margin;
    return false;
  }
  for (const run of runs.values()) {
    const id = run[0][1].id;
    const boundaries = [...edits.keys()].sort((a, b) => a - b);
    const lo = boundaries.findLast((n) => n <= run[0][0]) ?? 0;
    const end = boundaries.find((n) => n > run[0][0]) ?? N;
    const glyphs = run[0][1].glyphs ?? [],
      starts = glyphs.map((g) => g.startFrame);
    const intervals = starts.slice(1).map((f, i) => f - starts[i]),
      avg = intervals.reduce((a, b) => a + b, 0) / intervals.length;
    const cv = avg
      ? Math.sqrt(
          intervals.reduce((a, b) => a + (b - avg) ** 2, 0) / intervals.length,
        ) / avg
      : 0;
    if (
      !starts.length ||
      starts.some((t) => !Number.isInteger(t)) ||
      intervals.some((v) => v <= 0) ||
      (intervals.length >= 6 && cv < 0.08)
    )
      fail(run[0][0], "glyphPop", "typeCadence", id);
    let stepMax = 0,
      inkMax = 0,
      alphaMax = 0,
      measuredStep = 0,
      measuredFrames = 0;
    for (const [i, g] of glyphs.entries()) {
      // A cut can reveal already-settled text, or interrupt a typing run.
      // Measure the visible part only, including any subsequent loss of ink.
      const inherited = g.startFrame < lo && edits.has(lo);
      const interrupted =
        end < N && g.startFrame + Math.ceil(0.14 * fps) >= end;
      const samples = run
        .map(([n, t]) => [n, t.glyphs[i]])
        .filter(
          ([n]) =>
            n >= g.startFrame - 1 &&
            n <= Math.max(lo, g.startFrame) + 0.2 * fps,
        );
      const stable = median(
          samples
            .filter(([, v]) => v?.alpha >= 0.999 && Number.isFinite(v.ink))
            .map(([, v]) => v.ink),
        ),
        mid = samples.filter(([, v]) => v?.alpha > 0 && v.alpha < 1).length;
      const settled = samples.find(([, v]) => v?.alpha >= 1 - 1e-7)?.[0];
      if (
        (settled == null && !interrupted) ||
        (settled != null && !inherited && mid < 4) ||
        (settled - g.startFrame) / fps < 0.09 - 1e-7 ||
        (settled !== lo && (settled - 1 - g.startFrame) / fps > 0.14)
      )
        fail(g.startFrame, "glyphPop", "settle", id, { i, mid, settled });
      // Re-check every settled grapheme, including after the caret moved on.
      // Only a projected cover over this glyph or a real host exit ends the hold.
      const measured =
        source === "decoded" ||
        run.some(([, t]) => Number.isFinite(t.glyphs[i]?.ink));
      if (measured && settled != null && !/^\s+$/u.test(g.ch ?? "")) {
        let prior = stable;
        for (const [n, t] of run) {
          if (n < settled) continue;
          const v = t.glyphs[i],
            owner = map[n].get(t.host);
          const covered = trace[n].maskStats.some((m) =>
            maskCovers(m, t.x + g.x + g.advance / 2, t.y + g.y, 0.5 * t.em),
          );
          if (covered || owner?.alpha <= 0.05) continue;
          if (
            !Number.isFinite(v?.ink) ||
            v.alpha < 0.95 ||
            stable < 1 ||
            v.ink < stable * 0.35 ||
            prior - v.ink > stable * 0.65
          )
            fail(n, "glyphPop", "settled ink lost", id, {
              i,
              stable,
              ink: v?.ink,
              prior,
            });
          prior = v?.ink;
        }
      }
      for (const [j, [n, v]] of samples.entries()) {
        if (!v || !Number.isFinite(v.alpha) || !Number.isFinite(v.advance)) {
          fail(n, "glyphPop", "missing glyph", id);
          continue;
        }
        if (inherited && n === lo) continue;
        const last = samples[j - 1]?.[1],
          alpha = v.alpha - (last?.alpha ?? 0),
          ink = stable > 5 ? (v.ink - (last?.ink ?? 0)) / stable : 0;
        alphaMax = Math.max(alphaMax, alpha);
        inkMax = Math.max(inkMax, ink);
        if (alpha > 0.36 || ink > 0.65)
          fail(n, "glyphPop", "ink step", id, { i, alpha, ink });
      }
    }
    const activeThrough = starts.at(-1) + Math.ceil(0.13 * fps);
    const recorded = new Set(run.map(([n]) => n));
    if (Number.isInteger(starts[0]) && Number.isInteger(activeThrough))
      for (
        let n = Math.max(lo, starts[0]);
        n <= Math.min(end - 1, Math.max(run.at(-1)[0], activeThrough));
        n++
      )
        if (!recorded.has(n)) fail(n, "glyphPop", "missing input frame", id);
    for (const [i, [n, t]] of run.entries()) {
      const p = run[i - 1]?.[1],
        em = t.em;
      if (
        !t.caret ||
        !Number.isFinite(t.caretX) ||
        t.caretAlpha == null ||
        (n >= starts[0] &&
          n <= starts.at(-1) &&
          !t.wrap &&
          n - starts.filter((x) => x <= n).at(-1) < 0.35 * fps &&
          t.caretAlpha < 0.9)
      )
        fail(n, "glyphPop", "missing caret", id);
      if (
        source === "decoded" &&
        n >= starts[0] &&
        n <= activeThrough &&
        !(
          t.wrap &&
          glyphs.some(
            (g, i) =>
              i &&
              g.row !== glyphs[i - 1].row &&
              Math.abs(n - g.startFrame) < 4,
          )
        )
      ) {
        if (
          !Number.isFinite(t.x) ||
          !Number.isFinite(t.inkCaret) ||
          Math.abs(t.inkCaret - t.x - t.caretX) > 0.08 * em
        )
          fail(n, "glyphPop", "missing native caret", id);
        else measuredFrames++;
        if (p?.inkCaret != null && t.inkCaret != null) {
          const step = Math.abs(t.inkCaret - p.inkCaret);
          measuredStep = Math.max(measuredStep, step);
          if (step > 0.35 * em)
            fail(n, "glyphPop", "decoded caretJump", id, step);
        }
      }
      if (!p) continue;
      if (t.row === p.row && t.caretAlpha > 0.05 && p.caretAlpha > 0.05) {
        const step = Math.abs(t.caretX - p.caretX) / em;
        stepMax = Math.max(stepMax, step);
        if (step > 0.35) fail(n, "glyphPop", "caretJump", id, step);
      } else if (
        t.row !== p.row &&
        (!t.wrap || Math.min(t.caretAlpha, p.caretAlpha) > 0.01)
      )
        fail(n, "glyphPop", "wrap", id);
      const since = n - starts.filter((x) => x <= n).at(-1);
      if (
        (!t.wrap && !p.wrap && Math.abs(t.caretAlpha - p.caretAlpha) > 0.4) ||
        Math.abs(t.caretX - t.target) > (since >= 0.2 * fps ? 0.05 : 1.35) * em
      )
        fail(n, "glyphPop", "caret lag", id);
      if (
        t.glyphs.some(
          (v, j) =>
            !glyphs[j] ||
            Math.hypot(v.x - glyphs[j].x, v.y - glyphs[j].y) > 0.02 * em,
        )
      )
        fail(n, "glyphPop", "baseline drift", id);
    }
    (report.types ??= []).push({
      id,
      starts,
      cv,
      stepMax,
      alphaMax,
      inkMax,
      measuredStep,
      measuredFrames,
    });
  }
  for (let n = 0; n < map.length; n++) {
    const now = map[n],
      prev = map[at(n - 1)],
      next = !edits.has(at(n + 1)) && map[at(n + 1)];
    if (!prev || edits.has(n)) continue;
    const prior = !edits.has(at(n - 1)) && map[at(n - 2)];
    for (const key of new Set([...now.keys(), ...prev.keys()])) {
      const a = prev.get(key),
        b = now.get(key),
        o = b ?? a;
      if (!o) continue;
      const old = prior && prior.get(key),
        z = next && next.get(key);
      const pop = (v) => v?.visible ?? 0;
      if (
        o.role !== "camera" &&
        (o.role !== "decoration" || o.area >= width * height * 0.0015)
      ) {
        if (
          Math.abs(pop(a) - pop(b)) >= 0.85 ||
          (prior && Math.abs(pop(old) - pop(b)) >= 0.85)
        )
          fail(n, "objectPop", "one or two frame visibility change", key, [
            pop(old),
            pop(a),
            pop(b),
          ]);
        if (
          a &&
          b &&
          a.visible > 0.15 &&
          b.visible > 0.15 &&
          a.contentKey !== b.contentKey
        )
          fail(n, "orphanVisual", "contentSwap", key);
      }
      const observable = (o) =>
        o?.visible > 0.05 && o.center && o.corners?.length === 4;
      if (!observable(a) || !observable(b)) continue;
      // At an edit use one-sided evidence, never borrow the other shot's
      // position, and never drop the first or last in-shot step.
      if ((prior && !observable(old)) || (next && !observable(z))) {
        const from = pointList(a);
        if (
          pointList(b).some(
            (p, i) =>
              realPoint(p) &&
              realPoint(from[i]) &&
              len(sub(p, from[i])) >= 0.4 * d,
          )
        )
          fail(n, "motionDiscontinuity", "isolated projection jump", key);
        continue;
      }
      const points = [old || a, a, b, z || b].map(pointList);
      if (points.flat().some((v) => !realPoint(v))) continue;
      for (let i = 0; i < points[0].length; i++) {
        const v = sub(points[2][i], points[1][i]);
        const l = old
          ? sub(points[1][i], points[0][i])
          : z
            ? sub(points[3][i], points[2][i])
            : [0, 0];
        const r = z ? sub(points[3][i], points[2][i]) : l;
        const burst = () =>
          smoothBurst(
            (j) => {
              if (!connected(n, j)) return;
              const row = map[at(j)]?.get(key);
              if (!observable(row)) return;
              const p = pointList(row)[i];
              return realPoint(p) ? p : undefined;
            },
            n,
            d,
          );
        const error = len(
            sub(
              v,
              l.map((x, k) => (x + r[k]) / 2),
            ),
          ),
          limit = Math.max(0.006 * d, 0.45 * Math.max(len(l), len(r)));
        // Two identical bad steps can share a smaller central second difference.
        const future = connected(n, n + 2) && map[at(n + 2)]?.get(key);
        if (
          old &&
          future?.visible > 0.05 &&
          future.corners &&
          realPoint(pointList(future)[i])
        ) {
          const right = sub(pointList(future)[i], points[3][i]);
          const error2 = len(
            sub(
              sub(points[3][i], points[1][i]),
              l.map((x, k) => x + right[k]),
            ),
          );
          const limit2 = Math.max(
            0.012 * d,
            0.9 * Math.max(len(l), len(right)),
          );
          if (error2 > limit2 && error > limit * 0.5 && !burst())
            fail(n, "motionDiscontinuity", "two-step projection", key, {
              error2,
              limit2,
              i,
            });
        }
        if (error > (worstByRole[o.role]?.error ?? -1))
          worstByRole[o.role] = { n, key, error, limit, i };
        if (
          len(v) >= 0.4 * d ||
          (error > limit && !burst()) ||
          (len(v) > 0.01 * d &&
            len(l) > 0.01 * d &&
            len(r) > 0.01 * d &&
            l.every((x, k) => x * v[k] <= 0 && r[k] * v[k] <= 0))
        )
          fail(n, "motionDiscontinuity", "projected step", key, {
            error,
            limit,
            i,
          });
      }
      for (const k of ["w", "h"]) {
        const step = Math.abs(Math.log(b[k] / a[k]));
        if (
          step > 0.1 &&
          step >
            2 *
              Math.max(
                old ? Math.abs(Math.log(a[k] / old[k])) : 0,
                z ? Math.abs(Math.log(z[k] / b[k])) : 0,
              )
        )
          fail(n, "motionDiscontinuity", "log size", key, step);
      }
    }
  }
  for (const b of bridges) {
    const n = b.atFrame,
      lo = Math.ceil(b.lo ?? n - (b.pre ?? 8)),
      hi = Math.floor(b.hi ?? n + (b.post ?? 10));
    if (
      !Number.isInteger(n) ||
      n < 0 ||
      n >= N ||
      !Number.isFinite(lo + hi) ||
      lo > n ||
      hi < n
    ) {
      fail(0, "timelineInvalid", "invalid bridge window", b.id);
      continue;
    }
    if (!trace[n]?.bridgeIds?.includes(b.id))
      fail(n, "timelineInvalid", "unobserved bridge", b.id);
    for (const m of b.carry ?? []) {
      let count = 0;
      for (
        let j = Math.max(loop ? n - N : 0, lo);
        j <= Math.min(loop ? n + N : N - 1, hi);
        j++
      )
        if (map[at(j)]?.get(m.key)?.visible > 0.05) count++;
      if (count < (b.kind === "identity" ? 1 : 3))
        fail(n, "orphanVisual", "unobserved carry", m.key);
    }
    if (!b.peakKey) continue;
    if (!connected(n - 2, n + 2)) {
      fail(n, "timelineInvalid", "peak crosses cut", b.peakKey);
      continue;
    }
    const p = [-2, -1, 0, 1, 2].map((i) => map[at(n + i)]?.get(b.peakKey));
    if (p.some((v) => !v?.center)) {
      fail(n, "timelineInvalid", "missing peak", b.peakKey);
      continue;
    }
    const v = p.slice(1).map((o, i) => speed(p[i], o));
    const lengths = v.map(len);
    peaks.push({ n, key: b.peakKey, lengths });
    if (
      Math.max(...lengths) > 1 &&
      v.some(
        (x, i) =>
          i &&
          (lengths[i] / lengths[i - 1] < 0.8 ||
            lengths[i] / lengths[i - 1] > 1.25 ||
            x.reduce((sum, a, j) => sum + a * v[i - 1][j], 0) <=
              Math.cos(Math.PI / 6) * lengths[i] * lengths[i - 1]),
      )
    )
      fail(n, "motionDiscontinuity", "peak mismatch", b.peakKey);
  }
  for (const [n, m] of metrics.entries()) {
    if (!m) {
      fail(n, "timelineInvalid", "missing pixels");
      continue;
    }
    if (edits.has(n)) {
      if (m.colorTiles?.some((t) => t.reversal))
        fail(n, "flashFrame", "chroma reversal at cut");
      continue;
    }
    const neighbor = (i) =>
      connected(n, n + i) && !edits.has(at(n + i)) ? metrics[at(n + i)] : null;
    const p = neighbor(-1) ?? {},
      z = neighbor(1) ?? {};
    const window = [-6, -5, -4, -3, -2, 2, 3, 4, 5, 6]
      .map(neighbor)
      .filter(Boolean);
    const B = median(window.map((v) => v.M));
    const flags = [
      m.M >= 24 && m.C >= 25 ? "G" : "",
      m.M >= 8 &&
      m.M >= 3 * Math.max(1, B) &&
      m.M >= Math.max(p.M ?? 0, z.M ?? 0)
        ? "J"
        : "",
      m.T >= 25 && m.T > 2.5 * Math.max(p.T ?? 0, z.T ?? 0) ? "L" : "",
      Math.abs(m.delta) >= 18 ? "Y" : "",
      (m.chroma >= 12 && m.chroma >= 3 * median(window.map((v) => v.chroma))) ||
      m.colorTile > 30
        ? "UV"
        : "",
    ].filter(Boolean);
    if (!flags.length) continue;
    const tracked = [...(map[n]?.values() ?? [])].some((o) => {
      const prev = map[at(n - 1)]?.get(o.key);
      return (
        o.visible > 0.1 &&
        prev?.visible > 0.1 &&
        o.role !== "camera" &&
        o.center &&
        prev.center &&
        (len(speed(prev, o)) > 0.5 ||
          Math.abs(o.w - prev.w) > 0.5 ||
          Math.abs(o.alpha - prev.alpha) > 0.015)
      );
    });
    const front = trace[n]?.maskStats?.some((mask) => {
      if (!connected(n - 1, n + 1)) return false;
      const [before, after] = [-1, 1].map((i) =>
        trace[at(n + i)]?.maskStats?.find((q) => q.key === mask.key),
      );
      if (!before || !after) return false;
      const l = before.front,
        r = after.front;
      if (
        !(
          (mask.front - l) * (r - mask.front) > 0 &&
          Math.max(Math.abs(mask.front - l), Math.abs(r - mask.front)) < 0.2 * d
        )
      )
        return false;
      if (flags.includes("UV")) {
        // Check every anomalous tile, not just the strongest one. Motion inside
        // a textured field is supported by neighbouring chroma samples.
        return (
          !!m.colorTiles?.length &&
          m.colorTiles.every((tile) => {
            if (!realPoint(tile.centroid)) return false;
            const [x, y] = tile.centroid;
            if (tile.reversal || !(tile.uv > 30)) return false;
            const inside = maskCovers(mask, x, y),
              wasInside = maskCovers(before, x, y);
            return (
              (inside || wasInside) &&
              (inside !== wasInside || tile.support >= 0.4 * tile.uv)
            );
          })
        );
      }
      // Other local impulses must lie on the actual swept boundary.
      const x = m.tileX + 60,
        y = m.tileY + 60;
      return maskCovers(mask, x, y) !== maskCovers(before, x, y);
    });
    const high =
      m.residual > Math.max(5, 0.55 * m.M) ||
      m.local > Math.max(16, 0.55 * m.T);
    const valid = tracked && m.matches >= 0.5 && !high;
    report.candidates.push({ n, flags, tracked, front, valid, ...m });
    if (
      flags.includes("Y") ||
      flags.includes("G") ||
      (!valid && !front) ||
      (flags.includes("UV") && !front)
    )
      fail(n, "unbridgedCut", flags.join("/"), null, m);
  }
  for (const v of decoded?.flashes ?? []) {
    const { n, tile } = v;
    const x = (tile % Math.ceil(width / 120)) * 120,
      y = Math.floor(tile / Math.ceil(width / 120)) * 120;
    const acrossCut = !connected(n - 1, n + (v.hold ?? 1));
    const passage =
      !acrossCut &&
      tile >= 0 &&
      [...(map[n]?.values() ?? [])].some((o) => {
        const p = map[at(n - 1)]?.get(o.key);
        return (
          p?.center &&
          o.clip &&
          o.clip[0] < x + 120 &&
          o.clip[2] > x &&
          o.clip[1] < y + 120 &&
          o.clip[3] > y &&
          len(speed(p, o)) > 0.01 * d
        );
      });
    if (!passage)
      fail(n, acrossCut ? "flashFrame" : "objectPop", "flashFrame", tile, v);
  }
  // Independent of edit validity and motion. Count opposing large-area
  // brightness transitions over rolling seconds, including loop wrap.
  let sign = 0;
  const reversals = [];
  if (Number.isFinite(fps) && fps > 0 && metrics.length) {
    const span = loop ? Math.ceil(fps) : 0;
    for (let i = -span; i < metrics.length; i++) {
      const m = metrics[at(i)];
      if (!m) continue;
      const current = Math.abs(m.delta) >= 18 ? Math.sign(m.delta) : 0;
      const reversed =
        m.reversalArea >= 0.25 || (sign && current && sign !== current);
      if (current) sign = current;
      if (!reversed) continue;
      reversals.push(i);
      while (reversals[0] <= i - fps) reversals.shift();
      if (i >= 0 && reversals.length > 3)
        fail(
          i,
          "flickerRisk",
          "more than three large luma reversals in one second",
          null,
          [...reversals],
        );
    }
  }
  report.diagnostics = diagnose({
    trace,
    map,
    poses,
    metrics,
    edits,
    fps,
    d,
    bridges,
  });
  report.failedFrames = [...failed].sort((a, b) => a - b);
  report.fail = Object.keys(counts);
  report.frames = trace.length;
  report.windows = [];
  for (const e of [...events].sort((a, b) => a.n - b.n)) {
    const group = report.windows.at(-1);
    if (group && e.n <= group.end + 1) group.end = Math.max(group.end, e.n);
    else report.windows.push({ start: e.n, end: e.n });
  }
  if (output)
    writeFileSync(
      output,
      trace
        .map((f, n) =>
          JSON.stringify({
            ...f,
            cameraPose: poses[n],
            cameraPoseSource: f?.cameraPose ? "engine" : "planarEstimate",
            pixels: metrics[n],
            encodedPTS: decoded?.pts?.[n],
          }),
        )
        .join("\n") + "\n",
    );
  return report;
}
