import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
const rate = 48000;
// length, resonator frequency, amplitude, noise fraction, pitch drop
const voices = {
  key: [0.085, 850, 0.32, 0.42, 310],
  click: [0.064, 1510, 0.43, 0.47, 920],
  bump: [0.19, 73, 0.48, 0.04, 95],
  tone: [0.65, 740, 0.22, 0, 0],
  grab: [0.15, 350, 0.4, 0.31, 450],
  release: [0.12, 700, 0.32, 0.51, 310],
  glide: [0.42, 112, 0.18, 0.72, 180],
  sheet: [0.32, 290, 0.28, 0.92, 220],
  sheen: [0.68, 680, 0.19, 0.53, 920],
  slide: [0.4, 105, 0.18, 0.84, 120],
};
export function validate({ duration, events, masterGain = 1 }) {
  if (!Number.isFinite(masterGain) || masterGain < 0 || masterGain > 1)
    throw Error("invalid masterGain");
  if (!Number.isFinite(duration) || duration <= 0 || !Array.isArray(events))
    throw Error("invalid audio plan");
  for (const e of events) {
    if (!Number.isFinite(e.t) || e.t < 0 || e.t >= duration)
      throw Error("audio time out of range: " + e.t);
    if (!Object.hasOwn(voices, e.type)) throw Error("unknown sound: " + e.type);
    for (const k of ["pan", "endPan", "duration", "gain", "freq"])
      if (k in e && !Number.isFinite(e[k])) throw Error("invalid " + k);
    if (e.duration <= 0 || Math.abs(e.pan) > 1 || Math.abs(e.endPan) > 1)
      throw Error("invalid envelope");
  }
}
export function synth(plan) {
  validate(plan);
  const frames = Math.round(plan.duration * rate),
    mix = new Float32Array(frames * 2);
  let seed = 751;
  for (const e of plan.events) {
    const [len, f, amp, noise, drop] = voices[e.type],
      n = (e.duration ?? len) * rate,
      start = Math.round(e.t * rate);
    const air = ["glide", "slide", "sheet", "sheen"].includes(e.type);
    let phase = 0,
      low = 0,
      slow = 0;
    for (let i = 0; i < n && i + start < frames; i++) {
      const u = i / n,
        pan = e.pan ?? 0,
        angle = ((1 + pan + ((e.endPan ?? pan) - pan) * u) * Math.PI) / 4;
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      low += (seed / 2147483648 - 1 - low) * (air ? 0.12 : 0.66);
      slow += (low - slow) * 0.025;
      phase +=
        (2 * Math.PI * ((e.freq ?? f) + drop * (air ? u : Math.exp(-7 * u)))) /
        rate;
      const env = air
        ? Math.sin(Math.PI * u) ** 2
        : Math.min(1, i / 23) * Math.exp(-6 * u);
      const sample =
        (e.gain ?? 1) *
        amp *
        env *
        ((1 - noise) * (Math.sin(phase) + 0.21 * Math.sin(phase * 2.016)) +
          noise * (low - slow) * 2);
      mix[(i + start) * 2] += sample * Math.cos(angle);
      mix[(i + start) * 2 + 1] += sample * Math.sin(angle);
    }
  }
  let peak = 0,
    sum = 0;
  for (const v of mix) {
    peak = Math.max(peak, Math.abs(v));
    sum += v * v;
  }
  const gain = (plan.masterGain ?? 1) * Math.min(
    0.89 / Math.max(peak, 1e-8),
    0.085 / Math.max(Math.sqrt(sum / mix.length), 1e-8),
  );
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
    wav.writeInt16LE(Math.round(v * gain * 32767), 44 + i * 2),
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
