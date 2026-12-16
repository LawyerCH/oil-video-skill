export { sfx } from "./sfx-kit.mjs";
import { biquad } from "./music.mjs";
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const rate = 48000;
const decay = (t, seconds) => Math.exp(-t / seconds);
const arch = (u) => Math.sin(Math.PI * u) ** 2;

// Four overlapping noise bands, with more gain at the slower poles.
function pink(seed) {
  let a = 0, b = 0, c = 0, d = 0;
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const x = seed / 2147483648 - 1;
    a += 0.64 * (x - a);
    b += 0.14 * (x - b);
    c += 0.029 * (x - c);
    d += 0.005 * (x - d);
    return 0.4 * a + 0.85 * b + 1.9 * c + 4.6 * d;
  };
}

// Duration, pitch, pre-pan peak and decay. Air uses the full gesture envelope.
const voices = {
  key: [.082, 1030, .19, .009],
  click: [.102, 860, .34, .011],
  grab: [.095, 720, .22, .014],
  release: [.115, 1120, .19, .015],
  bump: [.13, 260, .085, .022],
  tone: [.24, 523, .115, .046],
  sheen: [.68, 880, .09, .13],
  glide: [.33, 380, .017],
  sheet: [.24, 740, .023],
  slide: [.4, 590, .018],
};
export function validate({ duration, events, bank, masterGain = 1 }) {
  if (!Number.isFinite(masterGain) || masterGain < 0 || masterGain > 1)
    throw Error("invalid masterGain");
  if (!Number.isFinite(duration) || duration <= 0 || !Array.isArray(events))
    throw Error("invalid audio plan");
  for (const e of events) {
    if (!Number.isFinite(e.t) || e.t < 0 || e.t >= duration)
      throw Error("audio time out of range: " + e.t);
    if (!Object.hasOwn(bank?.voices ?? voices, e.type)) throw Error("unknown sound: " + e.type);
    for (const k of ["pan", "endPan", "duration", "gain", "freq"])
      if (k in e && !Number.isFinite(e[k])) throw Error("invalid " + k);
    if (e.panPath && (!Array.isArray(e.panPath) || e.panPath.length < 2 ||
      !e.panPath.every(v => Number.isFinite(v) && Math.abs(v) <= 1))) throw Error("invalid panPath");
    if (e.freq > 24000) throw Error("non-finite audio frequency");
    if (e.freq <= 0 || e.duration <= 0 || Math.abs(e.pan) > 1 || Math.abs(e.endPan) > 1)
      throw Error("invalid envelope");
  }
}

function voice(e, start, n) {
  const [, base, peak, tail] = voices[e.type];
  const seed = start + 871 + e.type.charCodeAt(0);
  const noise = pink(seed);
  const note = e.type === "tone" || e.type === "sheen";
  const f = Math.min(10000, e.freq ?? base) * (note ? 1 : 1 + .07 * Math.sin(seed));
  const air = biquad("band", f, .78);
  const snap = biquad("band", 4850, .65);
  const low = biquad("low", 8400);
  const clean = biquad("high", 110);
  const wave = new Float32Array(n);
  const rebound = e.type === "click" ? .046 : e.type === "key" ? .032 : 0;
  let max = 0;
  for (let i = 0; i < n; i++) {
    const t = i / rate, u = i / n;
    let signal;
    if (note) {
      const phase = 2 * Math.PI * f * t;
      signal = (Math.sin(phase) + .16 * Math.sin(2 * phase) * decay(t, .08)) *
        decay(t, tail) * arch(.5 * Math.min(1, t / .004));
    } else if (!tail) {
      signal = clean(air(noise(), f * (.8 + .52 * u))) * arch(u);
    } else {
      const up = rebound && t >= rebound;
      const age = up ? t - rebound : t;
      const pitch = up ? f * 1.38 : f;
      const impact = low(snap(noise()));
      const core = Math.sin(2 * Math.PI * pitch * age) * decay(age, tail);
      signal = clean((up ? .65 : 1) * Math.min(1, age / .0008) *
        (core + (e.type === "bump" ? .8 : 5) * impact * decay(age, .005)));
    }
    const y = signal * arch(.5 * Math.min(1, (n - i - 1) / 360));
    wave[i] = y;
    max = Math.max(max, Math.abs(y));
  }
  return { wave, trim: peak / Math.max(1e-6, max) };
}

const WINDOW_SECONDS = 10;
const RAMP_FRAMES = 2400; // 50 ms cosine ramp at 48 kHz

function master(mix, masterGain) {
  const frames = mix.length / 2;
  const blockFrames = WINDOW_SECONDS * rate;
  const blocks = Math.max(1, Math.ceil(frames / blockFrames));
  const trims = new Array(blocks);
  for (let b = 0; b < blocks; b++) {
    const startSample = b * blockFrames * 2;
    const endSample = Math.min(mix.length, (b + 1) * blockFrames * 2);
    let peak = 0, sum = 0;
    for (let i = startSample; i < endSample; i++) {
      if (!Number.isFinite(mix[i])) throw Error("non-finite audio sample");
      const a = Math.abs(mix[i]);
      if (a > peak) peak = a;
      sum += mix[i] * mix[i];
    }
    const count = endSample - startSample;
    const rms = count > 0 ? Math.sqrt(sum / count) : 0;
    trims[b] = peak === 0 ? 1 : Math.min(1, .86 / peak, .085 / rms);
  }
  if (blocks === 1) {
    const gain = masterGain * trims[0];
    for (let i = 0; i < mix.length; i++) mix[i] *= gain;
    return { trim: trims[0], windowTrims: trims };
  }
  // Apply each window's local trim, ramping smoothly only into/out of a lower
  // neighbor so peak never exceeds 0.86 and distant events never shift gain.
  for (let b = 0; b < blocks; b++) {
    const startFrame = b * blockFrames;
    const endFrame = Math.min(frames, (b + 1) * blockFrames);
    const len = endFrame - startFrame;
    const prev = b > 0 ? trims[b - 1] : trims[b];
    const curr = trims[b];
    const next = b + 1 < blocks ? trims[b + 1] : trims[b];
    const rampIn = prev < curr ? Math.min(RAMP_FRAMES, Math.floor(len / 2)) : 0;
    const rampOut = next < curr ? Math.min(RAMP_FRAMES, Math.floor(len / 2)) : 0;
    for (let f = 0; f < len; f++) {
      let local = curr;
      if (rampIn && f < rampIn) {
        const u = .5 - .5 * Math.cos(Math.PI * f / rampIn);
        local = prev + (curr - prev) * u;
      } else if (rampOut && f >= len - rampOut) {
        const u = .5 - .5 * Math.cos(Math.PI * (len - 1 - f) / rampOut);
        local = next + (curr - next) * u;
      }
      const g = masterGain * local;
      const idx = (startFrame + f) * 2;
      mix[idx] *= g;
      mix[idx + 1] *= g;
    }
  }
  return { trim: Math.min(...trims), windowTrims: trims };
}

function mixPCM(plan) {
  validate(plan);
  const frames = Math.round(plan.duration * rate);
  if (frames < 1) throw Error("invalid sample count");
  const mix = new Float64Array(frames * 2);
  const bank = plan.bank ?? { voices, voice };
  for (const e of plan.events) {
    const start = Math.round(e.t * rate);
    const n = Math.round((e.duration ?? bank.voices[e.type][0]) * rate);
    const { wave, trim } = bank.voice(e, start, n);
    const pan = e.pan ?? 0, path = e.panPath ?? [pan, e.endPan ?? pan];
    for (let i = 0; i < n && (plan.loop || i + start < frames); i++) {
      const u = i / n * (path.length - 1), k = Math.floor(u);
      const position = path[k] + (path[k + 1] - path[k]) * (u - k);
      const angle = (1 + position) * Math.PI / 4;
      const level = (e.gain ?? 1) * trim * wave[i];
      const j = ((i + start) % frames) * 2;
      mix[j] += level * Math.cos(angle);
      mix[j + 1] += level * Math.sin(angle);
    }
  }
  const info = master(mix, plan.masterGain ?? 1);
  return { mix, ...info };
}

export function synthMaster(plan) {
  const { mix, trim, windowTrims } = mixPCM(plan);
  return { pcm: Float32Array.from(mix), trim, windowTrims };
}

export function synthPCM(plan) {
  return Float32Array.from(mixPCM(plan).mix);
}

export function synth(plan) {
  const { mix } = mixPCM(plan), frames = mix.length / 2;
  const wav = Buffer.alloc(44 + frames * 4);
  wav.write("RIFF");
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(2, 22);
  wav.writeUInt32LE(rate, 24);
  wav.writeUInt32LE(rate * 4, 28);
  wav.writeUInt16LE(4, 32);
  wav.writeUInt16LE(16, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(frames * 4, 40);
  mix.forEach((v, i) =>
    wav.writeInt16LE(Math.round(v * 32767), 44 + i * 2),
  );
  return wav;
}
if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url
) {
  const plan = process.argv[2]
    ? JSON.parse(readFileSync(process.argv[2]))
    : {
        duration: 4,
        events: Object.keys(voices).map((type, i) => ({ type, t: i * 0.34 })),
      };
  writeFileSync(process.argv[3] || "mix.wav", synth(plan));
}
