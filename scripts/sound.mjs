export { sfx } from "./sfx-kit.mjs";
import { biquad, chordAtTime } from "./music.mjs";
import { RATE, TAU, midiToHz, clamp, cosineFade, softClip, createSvf } from "./synth/dsp.mjs";
import { createFdnReverb } from "./synth/space.mjs";
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const rate = RATE;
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
// Includes 10 legacy UI contact/air voices + 6 heavyweight studio SFX voices.
export const voices = {
  key: [0.082, 1030, 0.19, 0.009],
  click: [0.102, 860, 0.34, 0.011],
  grab: [0.095, 720, 0.22, 0.014],
  release: [0.115, 1120, 0.19, 0.015],
  bump: [0.13, 260, 0.085, 0.022],
  tone: [0.24, 523, 0.115, 0.046],
  sheen: [0.68, 880, 0.09, 0.13],
  glide: [0.33, 380, 0.017],
  sheet: [0.24, 740, 0.023],
  slide: [0.4, 590, 0.018],
  // Heavyweight studio procedural voices
  "sub-impact": [0.95, 46, 0.48, 0.26],
  "sub-drop": [1.25, 40, 0.44, 0.38],
  "reverse-swell": [1.1, 440, 0.26, 0.22],
  "shimmer-tail": [1.6, 880, 0.20, 0.42],
  "textured-whoosh": [0.62, 420, 0.22],
  "mechanical-lock": [0.16, 680, 0.36, 0.022],
};

const SEMANTIC_TYPES = new Set(["impact"]);

// Snap any target frequency (Hz) to the nearest chord pitch class across octaves.
export function snapToChord(freq, chordMidi) {
  if (!Number.isFinite(freq) || freq <= 0 || !Array.isArray(chordMidi) || !chordMidi.length) {
    return freq;
  }
  const targetMidi = 69 + 12 * Math.log2(freq / 440);
  const pitchClasses = [...new Set(chordMidi.map((m) => ((Math.round(m) % 12) + 12) % 12))];
  let bestMidi = Math.round(targetMidi);
  let bestDist = Infinity;
  const baseOct = Math.floor(targetMidi / 12) - 1;
  for (let oct = baseOct; oct <= baseOct + 2; oct++) {
    for (const pc of pitchClasses) {
      const cand = oct * 12 + pc;
      const dist = Math.abs(cand - targetMidi);
      if (dist < bestDist) {
        bestDist = dist;
        bestMidi = cand;
      }
    }
  }
  return midiToHz(clamp(bestMidi, 24, 108));
}

// Semantic layered impact builder: combines transient, weighted sub/body, and luminous tail layers.
export function impact(t, {
  weight = 0.72,
  brightness = 0.55,
  tail = 0.62,
  freq,
  chord,
  pan = 0,
  gain = 1,
  reverbSend,
} = {}) {
  const w = clamp(weight, 0, 1);
  const br = clamp(brightness, 0, 1);
  const tl = clamp(tail, 0, 1);
  const baseFreq = freq ?? (chord?.length ? midiToHz(chord[0]) : 52);
  const highFreq = chord?.length
    ? snapToChord((freq ?? 660) * (0.9 + 0.7 * br), chord)
    : (freq ?? 523.25) * (1 + br);

  const layers = [];
  // 1. Crisp transient layer (precision hardware click or snap)
  layers.push({
    type: w > 0.55 ? "mechanical-lock" : "click",
    t,
    pan,
    freq: clamp(580 + 820 * br, 220, 3200),
    gain: gain * (0.45 + 0.45 * br),
    reverbSend: reverbSend ?? 0.18 * tl,
  });

  // 2. Weighted low-end body / sub layer
  if (w > 0.15) {
    layers.push({
      type: w > 0.78 ? "sub-impact" : "sub-drop",
      t,
      pan: pan * 0.25, // Keep heavy low end tight near center
      freq: clamp(baseFreq < 110 ? baseFreq : 44 + 14 * (1 - w), 32, 95),
      duration: 0.55 + 0.65 * w,
      gain: gain * (0.55 + 0.5 * w),
      reverbSend: reverbSend ?? 0.14 * tl,
    });
  }

  // 3. Harmonic / luminous tail layer
  if (tl > 0.15) {
    layers.push({
      type: "shimmer-tail",
      t: t + 0.008,
      pan,
      freq: clamp(highFreq, 240, 2600),
      duration: 0.75 + 1.15 * tl,
      gain: gain * (0.32 + 0.52 * tl * (0.45 + 0.55 * br)),
      reverbSend: reverbSend ?? 0.42 * tl,
    });
  }
  return layers;
}

// Generate camera-velocity-driven textured-whoosh events from a speed track:
// track entries: { t, speed, pan? } or { t, v, x? } where speed >= 0.
export function cameraWhoosh(track, {
  threshold = 0.35,
  minGap = 0.42,
  gain = 0.85,
  baseFreq = 380,
  maxDuration = 0.9,
} = {}) {
  if (!Array.isArray(track) || track.length < 3) return [];
  const speeds = track.map((pt) => Math.max(0, Number(pt.speed ?? pt.v ?? 0)));
  const maxSpeed = Math.max(1e-6, ...speeds);
  const norm = speeds.map((s) => s / maxSpeed);
  const events = [];
  let lastPeakT = -Infinity;

  let i = 0;
  while (i < track.length) {
    if (norm[i] < threshold) {
      i++;
      continue;
    }
    const startIdx = Math.max(0, i - 1);
    let peakIdx = i;
    while (i < track.length && norm[i] >= threshold * 0.55) {
      if (norm[i] > norm[peakIdx]) peakIdx = i;
      i++;
    }
    const endIdx = Math.min(track.length - 1, i);
    const t0 = track[startIdx].t;
    const t1 = track[endIdx].t;
    const tPeak = track[peakIdx].t;
    const dur = clamp(t1 - t0, 0.18, maxDuration);
    if (tPeak - lastPeakT >= minGap && dur >= 0.18) {
      lastPeakT = tPeak;
      const slice = norm.slice(startIdx, endIdx + 1);
      const velocityCurve = slice.length >= 2 ? slice : [0, norm[peakIdx], 0];
      const pans = track.slice(startIdx, endIdx + 1).map((pt) => {
        if (Number.isFinite(pt.pan)) return clamp(pt.pan, -1, 1);
        if (Number.isFinite(pt.x)) return clamp(pt.x * 2 - 1, -1, 1);
        return 0;
      });
      events.push({
        type: "textured-whoosh",
        t: t0,
        duration: dur,
        freq: clamp(baseFreq * (0.75 + 0.9 * norm[peakIdx]), 180, 1800),
        gain: gain * (0.45 + 0.55 * norm[peakIdx]),
        panPath: pans.length >= 2 ? pans : [0, 0],
        velocityCurve,
        reverbSend: 0.24,
      });
    }
  }
  return events;
}

// Expand semantic events (e.g. type: "impact") and apply chord alignment when score/chord is supplied.
export function expandEvents(events = [], { score = null, duration = Infinity } = {}) {
  const out = [];
  for (const e of events) {
    if (e.type === "impact") {
      const chord = e.chord ?? (score ? chordAtTime(score, e.t) : null);
      const layers = impact(e.t, { ...e, chord });
      for (const layer of layers) {
        if (layer.t < duration) out.push(layer);
      }
      continue;
    }
    if (e.alignChord && (e.chord || score) && Number.isFinite(e.freq)) {
      const chord = e.chord ?? chordAtTime(score, e.t);
      out.push({ ...e, freq: snapToChord(e.freq, chord) });
    } else {
      out.push(e);
    }
  }
  return out;
}

export function validate({ duration, events, bank, masterGain = 1 }) {
  if (!Number.isFinite(masterGain) || masterGain < 0 || masterGain > 1)
    throw Error("invalid masterGain");
  if (!Number.isFinite(duration) || duration <= 0 || !Array.isArray(events))
    throw Error("invalid audio plan");
  const table = bank?.voices ?? voices;
  for (const e of events) {
    if (!Number.isFinite(e.t) || e.t < 0 || e.t >= duration)
      throw Error("audio time out of range: " + e.t);
    if (!Object.hasOwn(table, e.type) && !SEMANTIC_TYPES.has(e.type))
      throw Error("unknown sound: " + e.type);
    for (const k of ["pan", "endPan", "duration", "gain", "freq", "weight", "brightness", "tail", "reverbSend"])
      if (k in e && !Number.isFinite(e[k])) throw Error("invalid " + k);
    if (e.panPath && (!Array.isArray(e.panPath) || e.panPath.length < 2 ||
      !e.panPath.every((v) => Number.isFinite(v) && Math.abs(v) <= 1))) throw Error("invalid panPath");
    if (e.velocityCurve && (!Array.isArray(e.velocityCurve) || e.velocityCurve.length < 2 ||
      !e.velocityCurve.every((v) => Number.isFinite(v) && v >= 0 && v <= 4))) throw Error("invalid velocityCurve");
    if (e.freq > 24000) throw Error("non-finite audio frequency");
    if (e.freq <= 0 || e.duration <= 0 || Math.abs(e.pan) > 1 || Math.abs(e.endPan) > 1)
      throw Error("invalid envelope");
  }
}

function sampleCurve(curve, u) {
  const pos = clamp(u, 0, 1) * (curve.length - 1);
  const idx = Math.min(curve.length - 2, Math.floor(pos));
  return curve[idx] + (curve[idx + 1] - curve[idx]) * (pos - idx);
}

function voice(e, start, n) {
  const [, base, peak, tail] = voices[e.type];
  const seed = start + 871 + e.type.charCodeAt(0) + e.type.length * 31;
  const noise = pink(seed);
  const wave = new Float32Array(n);
  let max = 0;

  // --- 6 Heavyweight Studio Procedural Voices ---
  if (e.type === "sub-impact") {
    const fBase = clamp(e.freq ?? base, 30, 110);
    const snapHp = biquad("high", 1400, 0.72);
    const bodyLp = biquad("low", 2600, 0.707);
    const rumbleBp = biquad("band", 160, 1.1);
    let phase = 0;
    for (let i = 0; i < n; i++) {
      const t = i / rate;
      const instHz = fBase + 115 * Math.exp(-t / 0.026);
      phase += instHz / rate;
      const sub = (Math.sin(TAU * phase) + 0.18 * Math.sin(2 * TAU * phase) * decay(t, 0.09)) * decay(t, tail);
      const crack = (snapHp(noise()) * 0.9 + Math.sin(TAU * 920 * t) * 0.45) * decay(t, 0.006);
      const chest = rumbleBp(noise()) * decay(t, 0.11) * 0.75;
      const raw = softClip(bodyLp(sub * 1.15 + chest) + crack * 0.82, 1.65);
      const y = raw * cosineFade(t / 0.0015) * cosineFade((n - 1 - i) / 720);
      wave[i] = y;
      if (Math.abs(y) > max) max = Math.abs(y);
    }
    return { wave, trim: peak / Math.max(1e-6, max) };
  }

  if (e.type === "sub-drop") {
    const fEnd = clamp(e.freq ?? base, 28, 85);
    const fStart = Math.min(180, fEnd * 2.85);
    const lp = biquad("low", 360, 0.75);
    const hp = biquad("high", 26, 0.707);
    let phase = 0;
    for (let i = 0; i < n; i++) {
      const t = i / rate, u = i / n;
      const instHz = fEnd + (fStart - fEnd) * Math.exp(-u * 3.8);
      phase += instHz / rate;
      const tone = Math.sin(TAU * phase) + 0.14 * Math.sin(2 * TAU * phase) * (1 - 0.5 * u);
      const air = lp(noise()) * 0.18 * decay(t, 0.18);
      const y = hp(softClip(tone + air, 1.55)) * decay(t, tail * 1.35) *
        cosineFade(t / 0.004) * cosineFade((n - 1 - i) / 960);
      wave[i] = y;
      if (Math.abs(y) > max) max = Math.abs(y);
    }
    return { wave, trim: peak / Math.max(1e-6, max) };
  }

  if (e.type === "reverse-swell") {
    const f0 = clamp(e.freq ?? base, 140, 2200);
    const svf = createSvf();
    const hp = biquad("high", 150, 0.707);
    let p1 = 0, p2 = 0.23, p3 = 0.61;
    const dt1 = f0 / rate, dt2 = (f0 * 1.4983) / rate, dt3 = (f0 * 2.003) / rate;
    for (let i = 0; i < n; i++) {
      const u = i / n;
      const rise = u * u * u;
      const cut = 260 * 24 ** (u * u);
      const q = 0.85 + 1.35 * u;
      const nSig = svf.process(hp(noise()), cut, q, 0);
      const harm = (Math.sin(TAU * p1 + 0.65 * u * Math.sin(TAU * p2)) +
        0.42 * Math.sin(TAU * p2) + 0.28 * Math.sin(TAU * p3)) * 0.22;
      p1 = (p1 + dt1) % 1;
      p2 = (p2 + dt2) % 1;
      p3 = (p3 + dt3) % 1;
      const env = rise * cosineFade(u / 0.06) * cosineFade((1 - u) / 0.025);
      const y = softClip((nSig * 0.95 + harm * (0.28 + 0.75 * u)) * env, 1.2);
      wave[i] = y;
      if (Math.abs(y) > max) max = Math.abs(y);
    }
    return { wave, trim: peak / Math.max(1e-6, max) };
  }

  if (e.type === "shimmer-tail") {
    const f0 = clamp(e.freq ?? base, 200, 3600);
    const ratios = [1, 1.4983, 2.002, 2.2449, 2.9966]; // root, 5th, octave, 9th, 12th
    const ph = new Float64Array(ratios.length);
    const dts = ratios.map((r) => (f0 * r) / rate);
    const hp = biquad("high", 280, 0.707);
    const airBp = biquad("band", clamp(f0 * 2.8, 1200, 7500), 1.3);
    for (let i = 0; i < n; i++) {
      const t = i / rate;
      let bells = 0;
      const mod = Math.exp(-t / 0.16);
      for (let k = 0; k < ratios.length; k++) {
        ph[k] += dts[k];
        if (ph[k] >= 1) ph[k] -= 1;
        const w = k === 0 ? 0.45 : k === 1 ? 0.30 : k === 2 ? 0.26 : 0.16;
        bells += w * Math.sin(TAU * ph[k] + (k < 2 ? 0.7 * mod * Math.sin(TAU * ph[2]) : 0)) *
          Math.exp(-t / (tail * (1.2 - k * 0.14)));
      }
      const sparkle = airBp(noise()) * 0.22 * Math.exp(-t / (tail * 0.85));
      const y = hp(bells + sparkle) * cosineFade(t / 0.018) * cosineFade((n - 1 - i) / 1200);
      wave[i] = y;
      if (Math.abs(y) > max) max = Math.abs(y);
    }
    return { wave, trim: peak / Math.max(1e-6, max) };
  }

  if (e.type === "textured-whoosh") {
    const f0 = clamp(e.freq ?? base, 140, 2600);
    const curve = e.velocityCurve ?? null;
    const svfLow = createSvf();
    const svfMid = createSvf();
    const svfAir = createSvf();
    const clean = biquad("high", 75, 0.707);
    for (let i = 0; i < n; i++) {
      const u = i / n;
      const v = curve ? sampleCurve(curve, u) : Math.sin(Math.PI * u);
      const env = curve ? clamp(v, 0, 1.5) * cosineFade(u / 0.04) * cosineFade((1 - u) / 0.06) : arch(u);
      const x = noise();
      const gust = svfLow.process(x, clamp(120 + f0 * (0.45 + 0.85 * v), 90, 1200), 1.15, 1);
      const cloth = svfMid.process(x, clamp(f0 * (1.4 + 2.1 * v), 350, 5200), 0.95, 1);
      const whistle = svfAir.process(x, clamp(f0 * (3.2 + 3.4 * v), 1400, 9600), 1.8, 1);
      const y = clean(softClip((gust * 0.72 + cloth * 0.85 + whistle * 0.28) * env, 1.25));
      wave[i] = y;
      if (Math.abs(y) > max) max = Math.abs(y);
    }
    return { wave, trim: peak / Math.max(1e-6, max) };
  }

  if (e.type === "mechanical-lock") {
    const f0 = clamp(e.freq ?? base, 260, 2800);
    const bp1 = biquad("band", clamp(f0 * 3.8, 1400, 6800), 1.4);
    const bp2 = biquad("band", clamp(f0 * 1.4, 420, 2600), 2.2);
    const clean = biquad("high", 95, 0.707);
    const detentAt = 0.024;
    const settleAt = 0.052;
    for (let i = 0; i < n; i++) {
      const t = i / rate;
      const nSig = noise();
      // Stage 1 (0ms): crisp micro-latch tick
      const s1 = (bp1(nSig) * 1.3 + Math.sin(TAU * f0 * 2.1 * t) * 0.45) * decay(t, 0.0045) * cosineFade(t / 0.0005);
      // Stage 2 (24ms): weighted machined detent thud + damped metallic spring
      let s2 = 0;
      if (t >= detentAt) {
        const dt = t - detentAt;
        const p = TAU * f0 * 0.78 * dt;
        const metal = Math.sin(p + 1.35 * decay(dt, 0.008) * Math.sin(2.72 * p)) * decay(dt, tail);
        const thud = Math.sin(TAU * (150 + 90 * decay(dt, 0.009)) * dt) * decay(dt, 0.018);
        const snap = bp2(nSig) * decay(dt, 0.005);
        s2 = (metal * 0.72 + thud * 0.85 + snap * 1.1) * cosineFade(dt / 0.0007);
      }
      // Stage 3 (52ms): tiny settling micro-rebound
      let s3 = 0;
      if (t >= settleAt) {
        const dt = t - settleAt;
        s3 = bp1(nSig) * 0.34 * decay(dt, 0.0038) * cosineFade(dt / 0.0006);
      }
      const y = clean(softClip(s1 * 0.72 + s2 * 1.05 + s3, 1.35)) * cosineFade((n - 1 - i) / 360);
      wave[i] = y;
      if (Math.abs(y) > max) max = Math.abs(y);
    }
    return { wave, trim: peak / Math.max(1e-6, max) };
  }

  // --- 10 Legacy UI Contact & Air Voices (exact original DSP preserved) ---
  const note = e.type === "tone" || e.type === "sheen";
  const f = Math.min(10000, e.freq ?? base) * (note ? 1 : 1 + 0.07 * Math.sin(seed));
  const air = biquad("band", f, 0.78);
  const snap = biquad("band", 4850, 0.65);
  const low = biquad("low", 8400);
  const clean = biquad("high", 110);
  const rebound = e.type === "click" ? 0.046 : e.type === "key" ? 0.032 : 0;
  for (let i = 0; i < n; i++) {
    const t = i / rate, u = i / n;
    let signal;
    if (note) {
      const phase = 2 * Math.PI * f * t;
      signal = (Math.sin(phase) + 0.16 * Math.sin(2 * phase) * decay(t, 0.08)) *
        decay(t, tail) * arch(0.5 * Math.min(1, t / 0.004));
    } else if (!tail) {
      signal = clean(air(noise(), f * (0.8 + 0.52 * u))) * arch(u);
    } else {
      const up = rebound && t >= rebound;
      const age = up ? t - rebound : t;
      const pitch = up ? f * 1.38 : f;
      const impactSig = low(snap(noise()));
      const core = Math.sin(2 * Math.PI * pitch * age) * decay(age, tail);
      signal = clean((up ? 0.65 : 1) * Math.min(1, age / 0.0008) *
        (core + (e.type === "bump" ? 0.8 : 5) * impactSig * decay(age, 0.005)));
    }
    const y = signal * arch(0.5 * Math.min(1, (n - i - 1) / 360));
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
    trims[b] = peak === 0 ? 1 : Math.min(1, 0.86 / peak, 0.085 / rms);
  }
  if (blocks === 1) {
    const gain = masterGain * trims[0];
    for (let i = 0; i < mix.length; i++) mix[i] *= gain;
    return { trim: trims[0], windowTrims: trims };
  }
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
        const u = 0.5 - 0.5 * Math.cos((Math.PI * f) / rampIn);
        local = prev + (curr - prev) * u;
      } else if (rampOut && f >= len - rampOut) {
        const u = 0.5 - 0.5 * Math.cos((Math.PI * (len - 1 - f)) / rampOut);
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
  const expanded = expandEvents(plan.events, { score: plan.score ?? null, duration: plan.duration });

  const hasSpaceSend = !!plan.space || expanded.some((e) => (e.reverbSend ?? 0) > 0);
  const revSendBus = hasSpaceSend ? new Float32Array(frames * 2) : null;
  const defaultSend = plan.space?.send ?? 0;

  for (const e of expanded) {
    const start = Math.round(e.t * rate);
    const n = Math.round((e.duration ?? bank.voices[e.type][0]) * rate);
    const { wave, trim } = bank.voice(e, start, n);
    const pan = e.pan ?? 0, path = e.panPath ?? [pan, e.endPan ?? pan];
    const send = clamp(e.reverbSend ?? defaultSend, 0, 1.2);
    for (let i = 0; i < n && (plan.loop || i + start < frames); i++) {
      const u = (i / n) * (path.length - 1), k = Math.floor(u);
      const position = path[k] + (path[k + 1] - path[k]) * (u - k);
      const angle = ((1 + position) * Math.PI) / 4;
      const level = (e.gain ?? 1) * trim * wave[i];
      const l = level * Math.cos(angle);
      const r = level * Math.sin(angle);
      const j = ((i + start) % frames) * 2;
      mix[j] += l;
      mix[j + 1] += r;
      if (revSendBus && send > 0) {
        revSendBus[j] += l * send;
        revSendBus[j + 1] += r * send;
      }
    }
  }

  // Optional FDN space fusion when plan.space or event.reverbSend is explicitly enabled.
  if (revSendBus) {
    const fdn = createFdnReverb({
      preDelayMs: plan.space?.preDelayMs ?? 18,
      decaySec: plan.space?.decaySec ?? 1.45,
      dampingHz: plan.space?.dampingHz ?? 4600,
      width: plan.space?.width ?? 1.05,
      seed: plan.space?.seed ?? 871,
    });
    const tap = new Float64Array(2);
    const preRoll = plan.loop ? Math.min(frames, Math.round(rate * 1.5)) : 0;
    for (let i = -preRoll; i < frames; i++) {
      const fi = plan.loop ? ((i % frames) + frames) % frames : i;
      const j = fi * 2;
      fdn.processSample(revSendBus[j], revSendBus[j + 1], tap, 0);
      if (i >= 0) {
        mix[j] += tap[0];
        mix[j + 1] += tap[1];
      }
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
    wav.writeInt16LE(Math.round(clamp(v, -1, 1) * 32767), 44 + i * 2),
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
        events: Object.keys(voices).map((type, i) => ({ type, t: i * 0.24 })),
      };
  writeFileSync(process.argv[3] || "mix.wav", synth(plan));
}
