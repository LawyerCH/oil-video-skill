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

// Defaults are seconds, Hz, target peak before panning, attack and decay in seconds.
// The first three modes share one noise excitation. No periodic click or bell layer.
const voices = {
  key:     [.092, 290, .17, .004, .018, 2200],
  click:   [.094, 325, .33, .004, .017, 2300],
  grab:    [.142, 265, .28, .006, .027, 2100],
  release: [.154, 196, .35, .006, .032, 1720],
  bump:    [.182, 125, .31, .007, .043, 1250],
  tone:    [.240, 335, .20, .010, .059, 1900],
  glide:   [.330, 310, .042, .060, 0, 2250],
  sheet:   [.240, 515, .063, .060, 0, 2650],
  sheen:   [.680, 470, .15, .060, 0, 2300],
  slide:   [.400, 405, .075, .012, 0, 1980],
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
    if (e.panPath && (!Array.isArray(e.panPath) || e.panPath.length < 2 ||
      !e.panPath.every(v => Number.isFinite(v) && Math.abs(v) <= 1))) throw Error("invalid panPath");
    if (e.freq > 24000) throw Error("non-finite audio frequency");
    if (e.freq <= 0 || e.duration <= 0 || Math.abs(e.pan) > 1 || Math.abs(e.endPan) > 1)
      throw Error("invalid envelope");
  }
}

function voice(e, start, n) {
  const [, base, peak, attack, tail, cutoff] = voices[e.type];
  const seed = start + 871 + e.type.charCodeAt(0);
  const noise = pink(seed);
  // Historical key sequences use a nominal 960 Hz. Preserve their pitch contour.
  const pitch = e.type === "key" && e.freq ? e.freq * 290 / 960 : e.freq ?? base;
  const f = Math.max(80, Math.min(640, pitch * (1 + .034 * Math.sin(seed))));
  const body = biquad("band", f, 1.2);
  const rim = biquad("band", f * 1.53, 1.15);
  const face = biquad("band", f * 2.34, 1.05);
  const clean = biquad("high", e.type === "bump" ? 48 : 85);
  const lp1 = biquad("low", cutoff, .5412), lp2 = biquad("low", cutoff, 1.3066);
  const wave = new Float32Array(n);
  const contact = e.type === "key" || e.type === "click";
  const snap = biquad("band", e.type === "key" ? 3780 : 2950, .85);
  const note = Math.min(5000, e.freq ?? (e.type === "sheen" ? 880 : 523));
  let max = 0;
  for (let i = 0; i < n; i++) {
    const t = i / rate, u = i / n;
    const force = noise();
    const envelope = tail ? decay(t, tail) : arch(u);
    const bodyHz = tail ? f : f * (.73 + .56 * envelope);
    const v = body(force, bodyHz) * (tail ? 1 : .65) + .29 * rim(force)
      + (tail ? .20 : .49) * face(force);
    const attackRamp = arch(.5 * Math.min(1, t / attack, (n - i - 1) / 480));
    let signal = lp2(lp1(clean(v))) * envelope;
    if (contact) {
      const rebound = t - (e.type === "key" ? .031 : .048);
      const echo = rebound < 0 ? 0 : (e.type === "key" ? .38 : .72) *
        (1 - decay(rebound, .0007)) * decay(rebound, .009);
      signal += .84 * snap(force) * (decay(t, .008) - echo);
    } else if (e.type === "tone" || e.type === "sheen") {
      // A short ascending bend and a faster-decaying, inharmonic upper partial.
      const phase = 2 * Math.PI * note * (t - .0016 * (1 - decay(t, .026)));
      const bell = Math.sin(phase) + .29 * Math.sin(2.013 * phase) * decay(t, .07);
      signal = e.type === "tone" ? .35 * signal + .56 * bell * envelope :
        .13 * signal + .52 * bell * arch(u) * decay(t, .42);
    } else if (e.type === "glide" || e.type === "sheet") {
      signal += .18 * snap(force, 1450 + 2200 * u) * envelope;
    }
    const y = signal * attackRamp;
    wave[i] = y;
    max = Math.max(max, Math.abs(y));
  }
  const trim = peak * (1 + .055 * Math.sin(seed * 13)) / Math.max(1e-6, max);
  return { wave, trim };
}

// Feed-forward cross-channel reflections. Pre-roll filters from the previous cycle.
function master(mix, masterGain, loop) {
  const frames = mix.length / 2;
  const wet = new Float32Array(mix.length);
  for (let ch = 0; ch < 2; ch++) {
    const hp = biquad("high", 220), lp = biquad("low", 3400);
    const high = biquad("high", 35), low = biquad("low", 7000);
    for (let j = loop ? -9600 : 0; j < frames; j++) {
      const i = ((j % frames + frames) % frames) * 2 + ch;
      const x = low(high(mix[i])), reflection = lp(hp(x));
      if (j < 0) continue;
      mix[i] = x;
      wet[i] = reflection;
    }
  }
  let peak = 0, sum = 0;
  for (let i = 0; i < mix.length; i++) {
    for (const [delay, gain] of [[13, .097], [23, .064], [37, .039]]) {
      const j = (i ^ 1) - delay * 96 - (i % 2) * 34;
      if (j >= 0 || loop) mix[i] += gain * wet[(j % mix.length + mix.length) % mix.length];
    }
    if (!Number.isFinite(mix[i])) throw Error("non-finite audio sample");
    peak = Math.max(peak, Math.abs(mix[i]));
    sum += mix[i] ** 2;
  }
  const trim = Math.min(1, .86 / peak, .085 / Math.sqrt(sum / mix.length));
  for (let i = 0; i < mix.length; i++) mix[i] *= masterGain * trim;
}

function mixPCM(plan) {
  validate(plan);
  const frames = Math.round(plan.duration * rate);
  if (frames < 1) throw Error("invalid sample count");
  const mix = new Float64Array(frames * 2);
  for (const e of plan.events) {
    const start = Math.round(e.t * rate);
    const n = Math.round((e.duration ?? voices[e.type][0]) * rate);
    const { wave, trim } = voice(e, start, n);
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
  master(mix, plan.masterGain ?? 1, plan.loop);
  return mix;
}

export function synthPCM(plan) {
  return Float32Array.from(mixPCM(plan));
}

export function synth(plan) {
  const mix = mixPCM(plan), frames = mix.length / 2;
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
