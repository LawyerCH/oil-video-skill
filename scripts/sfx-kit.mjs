import { createHash } from "node:crypto";
import { readFileSync, lstatSync, mkdirSync } from "node:fs";
import { resolve, join, sep } from "node:path";
import "../engine/sfx-events.js";
export const { sfx } = globalThis.OilVideo;
export const index = JSON.parse(
  readFileSync(new URL("../assets/sfx-kit/index.lock.json", import.meta.url)),
);
const sr = 48000;
export function objectPath(cache, s, create = false) {
  if (!cache) throw Error("set OIL_VIDEO_SFX_CACHE or --cache");
  if (
    !/^[a-f0-9]{64}$/.test(s.sha256) ||
    ![s.category, s.id].every((x) => /^[a-z0-9-]+$/.test(x)) ||
    s.file !== "sounds/" + s.category + "/" + s.id + ".wav" ||
    !Number.isSafeInteger(s.bytes) ||
    s.bytes < 44 ||
    s.bytes > 4e6
  )
    throw Error("invalid source " + s.id);
  let path = sep,
    dev;
  // macOS exposes /tmp as a system alias. Resolve only that known prefix.
  const base = resolve(cache).replace(
    /^\/tmp(?=\/|$)/,
    process.platform === "darwin" ? "/private/tmp" : "/tmp",
  );
  for (const part of [
    ...base.split(sep).filter(Boolean),
    "objects",
    s.sha256.slice(0, 2),
  ]) {
    path = join(path, part);
    if (create)
      try {
        mkdirSync(path);
      } catch (e) {
        if (e.code !== "EEXIST") throw e;
      }
    const st = lstatSync(path, { throwIfNoEntry: false });
    if (st && (!st.isDirectory() || (dev != null && dev !== st.dev)))
      throw Error("unsafe cache " + path);
    if (st) dev = st.dev;
  }
  const file = join(path, s.sha256 + ".wav"),
    st = lstatSync(file, { throwIfNoEntry: false });
  if (st && !st.isFile()) throw Error("unsafe object " + file);
  return file;
}
export function verifyWav(data, s) {
  if (
    data.length !== s.bytes ||
    createHash("sha256").update(data).digest("hex") !== s.sha256
  )
    throw Error("SHA-256 mismatch " + s.id);
  const str = (i) => data.toString("ascii", i, i + 4),
    u = (i) => data.readUInt32LE(i),
    short = (i) => data.readUInt16LE(i);
  const fail = () => {
    throw Error("invalid RIFF/PCM " + s.id);
  };
  if (str(0) !== "RIFF" || u(4) !== data.length - 8 || str(8) !== "WAVE")
    fail();
  let fmt = false,
    pcm;
  for (let i = 12; i < data.length;) {
    const n = u(i + 4),
      j = i + 8;
    if (j + n > data.length) fail();
    if (str(i) === "fmt ") {
      if (
        fmt ||
        n < 16 ||
        short(j) !== 1 ||
        short(j + 2) !== s.channels ||
        ![1, 2].includes(s.channels) ||
        u(j + 4) !== sr ||
        u(j + 8) !== sr * s.channels * 3 ||
        short(j + 12) !== s.channels * 3 ||
        short(j + 14) !== 24
      )
        fail();
      fmt = true;
    }
    if (str(i) === "data") {
      if (pcm) fail();
      pcm = data.subarray(j, j + n);
    }
    i = j + n + (n % 2);
  }
  const count = pcm?.length / (s.channels * 3);
  if (
    !fmt ||
    !Number.isInteger(count) ||
    Math.abs(count / sr - s.duration) > 0.001
  )
    fail();
  return {
    count,
    channels: s.channels,
    pcm: Float32Array.from(
      { length: count * s.channels },
      (_, i) => pcm.readIntLE(i * 3, 3) / 8388608,
    ),
  };
}
export function loadWav(cache, s) {
  const path = objectPath(cache, s);
  if (!lstatSync(path, { throwIfNoEntry: false }))
    throw Object.assign(
      Error(
        "missing " +
          s.id +
          "; node scripts/sfx-prepare.mjs --pack essentials25 --cache <dir>",
      ),
      { code: "ENOENT" },
    );
  if (lstatSync(path).size !== s.bytes)
    throw Error("SHA-256 size mismatch " + s.id);
  return verifyWav(readFileSync(path), s);
}
const clamp = (x, l = 0, h = 1) => Math.max(l, Math.min(h, x));
const jitter = (str) =>
  createHash("sha256").update(str).digest().readUInt32LE() / 2 ** 32;
export function resolveSfx({
  sfxEvents = [],
  index: catalog = index,
  seed = 0,
  fps = 60,
  frames,
  loop = false,
  cache = process.env.OIL_VIDEO_SFX_CACHE,
}) {
  const samples = Math.round((frames * sr) / fps),
    keys = new Set(),
    events = [],
    missing = new Set(),
    previous = new Map();
  if (!(
    fps > 0 &&
    Number.isSafeInteger(frames) &&
    samples > 0 &&
    Number.isSafeInteger(samples)
  ))
    throw Error("invalid timeline");
  for (const raw of [...sfxEvents].sort(
    (a, b) => (a.at ?? a.atFrame / fps) - (b.at ?? b.atFrame / fps),
  )) {
    const e = sfx(raw.id, raw),
      moment = e.at ?? e.atFrame / fps;
    if (keys.has(e.key)) throw Error("duplicate key " + e.key);
    if (moment < 0 || moment >= frames / fps)
      throw Error("outside timeline " + e.key);
    keys.add(e.key);
    const sample = catalog.sounds.find((s) => s.id === e.id);
    if (!sample && e.source !== "synth") throw Error("unknown sound " + e.id);
    let source = e.source,
      reason = null;
    if (source === "auto" || (source === "kit" && cache)) {
      try {
        if (!cache) throw Object.assign(Error("no cache"), { code: "ENOENT" });
        loadWav(cache, sample);
        source = "kit";
      } catch (err) {
        if (err.code !== "ENOENT") throw err;
        if (source === "kit") missing.add(e.id);
        else {
          source = "synth";
          reason = "cache missing";
        }
      }
    }
    const target = moment * sr;
    if (source === "synth") {
      const fallback =
        typeof e.fallback === "string" ? { kind: e.fallback } : e.fallback;
      events.push({
        ...e,
        source,
        reason,
        moment,
        target,
        synth: { kind: e.id, x: e.x, db: e.gainDb, ...fallback, at: moment },
      });
      continue;
    }
    const {
      sync,
      adapt,
      span_seconds: span,
      fits_seconds: fits,
      sha256,
    } = sample;
    if ((e.meets && e.meets !== sync.meets) || e.sync != null)
      throw Error("sync mismatch " + e.id);
    const [lo, hi] = adapt.rate,
      locked = lo === hi || !!sample.tuning;
    if (locked && ((e.rate != null && e.rate !== 1) || e.cents))
      throw Error("locked rate " + e.id);
    if (
      e.duration &&
      fits &&
      (e.duration < fits[0] - 1 / fps || e.duration > fits[1] + 1 / fps)
    )
      throw Error("duration outside fits " + e.id);
    const hash = seed + "/" + e.key + "/" + e.id,
      prior = previous.get(e.id);
    const repeat =
      prior != null && !locked && !span && !fits && sample.duration < 0.5;
    const sign = prior ? -prior : 1,
      cents = repeat ? sign * (10 + 12 * jitter(hash)) : 0;
    if (e.gainDb > -120) previous.set(e.id, sign);
    const ideal =
      span && e.duration ? span / e.duration : (e.rate ?? 2 ** (cents / 1200));
    const r = clamp(ideal, lo, hi);
    if (
      !Number.isFinite(r) ||
      (ideal !== r &&
        (!span || !e.duration || Math.abs(span / r - e.duration) > 1 / fps))
    )
      throw Error("invalid rate " + e.id);
    const start = moment - sync.at / r;
    events.push({
      ...e,
      source,
      moment,
      target,
      meets: sync.meets,
      sha256,
      start,
      startSample: Math.round(start * sr),
      r,
      cents,
      limited: r !== ideal,
      jitterDb: repeat ? 1.2 * jitter(hash + "/db") - 0.6 : 0,
      parts: sample.parts?.map((v) => ({ ...v, at: start + v.at / r })),
      timing: Object.fromEntries(
        Object.entries(sample.timing).map(([k, t]) => [k, start + t / r]),
      ),
    });
  }
  if (missing.size)
    throw Error(
      "missing kit: " +
        [...missing].join(", ") +
        "; node scripts/sfx-prepare.mjs --pack essentials25 --cache <dir>",
    );
  for (const e of events)
    if (e.layerOf && (!keys.has(e.layerOf) || e.layerOf === e.key))
      throw Error("invalid layer " + e.key);
  return { version: "sfx-v1", samples, fps, frames, loop, seed, events };
}

export function speechEnvelope(pcm) {
  const n = pcm.length / 2,
    out = new Float32Array(n);
  let on = false,
    level = 0;
  for (let i = 0; i < n; i += 240) {
    let energy = 0;
    for (let j = i + 384; j < i + 1344 && j < n; j++)
      energy += pcm[2 * j] ** 2 + pcm[2 * j + 1] ** 2;
    on = energy / 1920 > 10 ** ((on ? -44 : -38) / 10);
    for (let j = i; j < i + 240 && j < n; j++)
      out[j] = level += (+on - level) / (on ? 480 : 6720);
  }
  return out;
}
// Symmetric, zero-phase windowed sinc. Both channels share the fractional phase.
export function interpolate(pcm, channels, pos, r) {
  const base = Math.floor(pos),
    cutoff = 1 / Math.max(1, r);
  let a = 0,
    b = 0,
    w = 0;
  for (let i = base - 15; i <= base + 16; i++) {
    const d = pos - i,
      v = Math.PI * d * cutoff;
    const k =
      (v === 0 ? 1 : Math.sin(v) / v) *
      (0.5 + 0.5 * Math.cos((Math.PI * d) / 16));
    w += k;
    a += k * (pcm[i * channels] ?? 0);
    b += k * (pcm[i * channels + channels - 1] ?? 0);
  }
  return [a / w, b / w];
}
// Symmetric FIR in source time. It changes neither the file nor the sync anchor.
function shape(raw, cutoff) {
  if (!cutoff) return raw.pcm;
  if (!(cutoff > 200 && cutoff <= 20000)) throw Error("invalid lowpass");
  const length = 64,
    w = (2 * Math.PI * cutoff) / sr;
  const filter = Float64Array.from({ length: 2 * length + 1 }, (_, k) => {
    const d = k - length;
    return (
      (d ? Math.sin(w * d) / d : w) *
      (0.5 + 0.5 * Math.cos((Math.PI * d) / length))
    );
  });
  const sum = filter.reduce((a, b) => a + b);
  return raw.pcm.map((_, i) => {
    let v = 0;
    for (let j = -length; j <= length; j++)
      v += filter[j + length] * (raw.pcm[i + j * raw.channels] ?? 0);
    return v / sum;
  });
}
function pan(e, time, stereo, bass) {
  let x = e.x;
  if (e.xTrack?.length) {
    const a = e.xTrack;
    let i = 0;
    while (i + 1 < a.length && a[i + 1][0] <= time) i++;
    const [t, u] = a[i],
      [v, y] = a[i + 1] ?? a[i];
    x = u + (y - u) * clamp((time - t) / (v - t || 1));
  }
  const theta =
    ((bass ? 0.5 : stereo ? clamp(x, 0.22, 0.78) : x) * Math.PI) / 2;
  return [Math.cos(theta), Math.sin(theta)];
}
export function renderSfxPCM(
  locked,
  {
    cache = process.env.OIL_VIDEO_SFX_CACHE,
    voiceEnvelope,
    sampleRate = sr,
    index: catalog = index,
    synth,
    inspect,
  } = {},
) {
  const { samples: n, loop } = locked,
    pcm = new Float32Array(n * 2),
    cues = [],
    synthEvents = [];
  if (sampleRate !== sr || (voiceEnvelope && voiceEnvelope.length !== n))
    throw Error("invalid PCM clock");
  for (const e of locked.events) {
    if (e.source === "synth") {
      synthEvents.push(e.synth);
      cues.push({ ...e, actual: Math.round(e.target) });
      continue;
    }
    const s = catalog.sounds.find((s) => s.id === e.id),
      { r, moment, target } = e;
    if (
      !s ||
      !Number.isFinite(e.start) ||
      !Number.isFinite(target) ||
      Math.abs(target - moment * sr) > 1e-6 ||
      e.sha256 !== s.sha256 ||
      Math.abs(e.start * sr + (s.sync.at * sr) / r - target) > 1 ||
      !(r >= s.adapt.rate[0] && r <= s.adapt.rate[1]) ||
      (s.tuning && r !== 1)
    )
      throw Error("invalid audio lock " + e.key);
    if (!cache)
      throw Error(
        "missing " +
          e.id +
          "; node scripts/sfx-prepare.mjs --pack essentials25 --cache <dir>",
      );
    const raw = loadWav(cache, s),
      stereo = raw.channels === 2,
      bass = /booms|cinematic/.test(s.category);
    const processed = shape(raw, e.lowpass);
    const first = Math.ceil(e.start * sr - 1e-7),
      end = Math.ceil(e.start * sr + raw.count / r - 1e-7);
    const mod = (j) => ((j % n) + n) % n,
      track = new Float32Array(2 * (end - first));
    let attenuation = 0,
      panNow = pan(e, e.start, stereo, bass);
    for (let j = first; j < end; j++) {
      if (!loop && (j < 0 || j >= n)) continue;
      const pos = s.sync.at * sr + (j - target) * r,
        t = j / sr,
        i = mod(j);
      const signal = interpolate(processed, raw.channels, pos, r);
      const smooth = (x) => 0.5 - 0.5 * Math.cos(Math.PI * clamp(x));
      const fade = loop
        ? 1
        : (first < 0 ? smooth(j / Math.max(1, Math.min(960, target))) : 1) *
          (end > n
            ? smooth(
                (n - 1 - j) /
                  Math.max(
                    1,
                    Math.min(s.duration > 1 ? 14400 : 1440, n - target),
                  ),
              )
            : 1);
      const speech =
        (voiceEnvelope?.[i] ?? 0) *
        smooth(1 + (t - e.timing.onset) / 0.01) *
        smooth(1 + (e.timing.body_end - t) / 0.14);
      if (speech > 0.1 && s.avoid_for.some((x) => /speech|voiceover/i.test(x)))
        throw Error("voice masking " + e.id);
      attenuation = Math.min(attenuation, speech * s.under_voiceover_db);
      const gain =
        fade *
        Math.SQRT2 *
        10 ** ((e.gainDb + e.jitterDb + speech * s.under_voiceover_db) / 20);
      const pans = pan(e, t, stereo, bass);
      for (let c = 0; c < 2; c++) {
        panNow[c] += (pans[c] - panNow[c]) / 576;
      }
      const power = Math.hypot(...panNow);
      for (let c = 0; c < 2; c++) {
        track[2 * (j - first) + c] = (signal[c] * gain * panNow[c]) / power;
        pcm[2 * i + c] += track[2 * (j - first) + c];
      }
    }
    cues.push({
      ...e,
      actual: Math.round((e.start + s.sync.at / r) * sr),
      first,
      end,
      trim: loop ? [0, 0] : [Math.max(0, -first), Math.max(0, end - n)],
      wrap: loop && (first < 0 || end > n),
      channels: raw.channels,
      monoCalibrationDb: stereo ? 0 : 3.0103,
      attenuation,
      pan: pan(e, moment, stereo, bass),
      spectrum: inspect?.(track, raw),
    });
  }
  if (synthEvents.length) {
    if (!synth) throw Error("synth callback required");
    const src = synth({ duration: n / sr, events: synthEvents });
    if (src.length !== pcm.length) throw Error("synth length");
    for (let j = 0; j < pcm.length; j++) pcm[j] += src[j];
  }
  return { pcm, cues };
}
