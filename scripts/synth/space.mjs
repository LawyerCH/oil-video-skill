// Algorithmic acoustic space, stereo delay, M/S stereo width + <140 Hz monoizer,
// master glue bus, and spectral/energy arc analyzer.
// 100% deterministic, zero external dependencies, 48 kHz stereo PCM.

import { RATE, TAU, db, clamp, createSoftClipper, biquad } from "./dsp.mjs";

// Mutually prime base delay lengths in samples (~29ms to ~69ms at 48 kHz)
// for maximally dense, flutter-free 8-line Hadamard FDN diffusion.
const BASE_PRIMES = [1409, 1627, 1879, 2143, 2417, 2707, 2999, 3307];
const PRIME_OFFSETS = [-12, -6, 0, 6, 12, 18, -18, 24];
const INV_SQRT8 = 1 / Math.sqrt(8);

// 8-line Hadamard Feedback Delay Network (FDN) algorithmic reverb.
// Energy-preserving orthogonal Walsh-Hadamard mixing with per-line HF damping,
// analytical RT60 feedback scaling, input pre-delay, HPF, and stereo width.
export function createFdnReverb({
  preDelayMs = 18,
  decaySec = 1.65,
  dampingHz = 4800,
  width = 1.0,
  seed = 871,
  sampleRate = RATE,
} = {}) {
  const safeDecay = clamp(decaySec, 0.15, 8.0);
  const preSamples = Math.max(1, Math.round((clamp(preDelayMs, 0, 120) * sampleRate) / 1000));
  const preL = new Float32Array(preSamples);
  const preR = new Float32Array(preSamples);
  let preIdx = 0;

  // Deterministic seed-derived micro-variation of delay lengths (keeps lines coprime)
  const lengths = new Int32Array(8);
  const lines = new Array(8);
  const idx = new Int32Array(8);
  const gains = new Float64Array(8);
  const dampState = new Float64Array(8);

  const scale = sampleRate / 48000;
  for (let k = 0; k < 8; k++) {
    const jitter = PRIME_OFFSETS[((seed >>> (k * 3)) + k) & 7];
    const len = Math.max(128, Math.round((BASE_PRIMES[k] + jitter) * scale) | 1);
    lengths[k] = len;
    lines[k] = new Float32Array(len);
    gains[k] = 10 ** ((-3 * (len / sampleRate)) / safeDecay);
  }

  // 1-pole lowpass damping coefficient inside each feedback line
  const dampAlpha = 1 - Math.exp((-TAU * clamp(dampingHz, 500, 18000)) / sampleRate);
  const inHpL = biquad("high", 135, 0.707);
  const inHpR = biquad("high", 135, 0.707);
  const wScale = clamp(width, 0, 1.8);

  // Reusable scratch buffer for Hadamard butterfly (zero GC pressure)
  const tap = new Float64Array(8);
  const mix = new Float64Array(8);

  return {
    decaySec: safeDecay,
    lengths,
    processSample(inL, inR, out, outOffset) {
      // Pre-delay + input HPF (keeps mud/sub out of the reverb tank)
      const pdL = preL[preIdx];
      const pdR = preR[preIdx];
      preL[preIdx] = inHpL(inL);
      preR[preIdx] = inHpR(inR);
      preIdx++;
      if (preIdx >= preSamples) preIdx = 0;

      // Read all 8 delay lines + apply per-line HF damping
      for (let k = 0; k < 8; k++) {
        const raw = lines[k][idx[k]];
        const damped = dampState[k] + dampAlpha * (raw - dampState[k]);
        dampState[k] = damped;
        tap[k] = damped * gains[k];
      }

      // Fast 8-point orthonormal Walsh-Hadamard butterfly
      const a0 = tap[0] + tap[1], a1 = tap[0] - tap[1];
      const a2 = tap[2] + tap[3], a3 = tap[2] - tap[3];
      const a4 = tap[4] + tap[5], a5 = tap[4] - tap[5];
      const a6 = tap[6] + tap[7], a7 = tap[6] - tap[7];

      const b0 = a0 + a2, b1 = a1 + a3, b2 = a0 - a2, b3 = a1 - a3;
      const b4 = a4 + a6, b5 = a5 + a7, b6 = a4 - a6, b7 = a5 - a7;

      mix[0] = (b0 + b4) * INV_SQRT8;
      mix[1] = (b1 + b5) * INV_SQRT8;
      mix[2] = (b2 + b6) * INV_SQRT8;
      mix[3] = (b3 + b7) * INV_SQRT8;
      mix[4] = (b0 - b4) * INV_SQRT8;
      mix[5] = (b1 - b5) * INV_SQRT8;
      mix[6] = (b2 - b6) * INV_SQRT8;
      mix[7] = (b3 - b7) * INV_SQRT8;

      // Inject stereo input evenly with complementary signs into the 8 lines
      const injL = pdL * 0.35355;
      const injR = pdR * 0.35355;
      lines[0][idx[0]] = mix[0] + injL;
      lines[1][idx[1]] = mix[1] + injR;
      lines[2][idx[2]] = mix[2] - injL;
      lines[3][idx[3]] = mix[3] - injR;
      lines[4][idx[4]] = mix[4] + injL;
      lines[5][idx[5]] = mix[5] - injR;
      lines[6][idx[6]] = mix[6] - injL;
      lines[7][idx[7]] = mix[7] + injR;

      for (let k = 0; k < 8; k++) {
        let next = idx[k] + 1;
        if (next >= lengths[k]) next = 0;
        idx[k] = next;
      }

      // Decorrelated stereo tap matrix with M/S width control
      const rawL = (tap[0] - tap[2] + tap[4] - tap[6] + 0.32 * (tap[1] - tap[5])) * 0.42;
      const rawR = (tap[1] - tap[3] + tap[5] - tap[7] + 0.32 * (tap[2] - tap[6])) * 0.42;
      const mid = 0.5 * (rawL + rawR);
      const side = 0.5 * (rawL - rawR) * wScale;
      out[outOffset] = mid + side;
      out[outOffset + 1] = mid - side;
    },
  };
}

// BPM-synced stereo filtered feedback delay (subtle ping-pong crossfeed).
export function createStereoDelay({
  bpm = 114,
  subdivisionL = 0.75, // dotted 8th
  subdivisionR = 0.5,  // 8th
  feedback = 0.36,
  lowpassHz = 2900,
  highpassHz = 240,
  crossfeed = 0.45,
  sampleRate = RATE,
} = {}) {
  const beatSec = 60 / clamp(bpm, 40, 240);
  const lenL = Math.max(64, Math.round(beatSec * subdivisionL * sampleRate));
  const lenR = Math.max(64, Math.round(beatSec * subdivisionR * sampleRate));
  const bufL = new Float32Array(lenL);
  const bufR = new Float32Array(lenR);
  let iL = 0, iR = 0;
  const fb = clamp(feedback, 0, 0.82);
  const cf = clamp(crossfeed, 0, 1);
  const lpL = biquad("low", lowpassHz, 0.707);
  const lpR = biquad("low", lowpassHz, 0.707);
  const hpL = biquad("high", highpassHz, 0.707);
  const hpR = biquad("high", highpassHz, 0.707);

  return {
    lenL,
    lenR,
    processSample(inL, inR, out, outOffset) {
      const dL = bufL[iL];
      const dR = bufR[iR];
      const filtL = hpL(lpL(dL));
      const filtR = hpR(lpR(dR));
      const fbL = filtL * (1 - cf) + filtR * cf;
      const fbR = filtR * (1 - cf) + filtL * cf;
      bufL[iL] = inL + fbL * fb;
      bufR[iR] = inR + fbR * fb;
      iL++;
      if (iL >= lenL) iL = 0;
      iR++;
      if (iR >= lenR) iR = 0;
      out[outOffset] = filtL;
      out[outOffset + 1] = filtR;
    },
  };
}

// Render stereo send buses through FDN reverb and synced stereo delay,
// supporting optional seamless loop pre-roll.
export function renderSpaceReturns({
  reverbSend,
  delaySend,
  frames,
  loop = false,
  reverbConfig = {},
  delayConfig = {},
}) {
  const fdn = createFdnReverb(reverbConfig);
  const delay = createStereoDelay(delayConfig);
  const out = new Float32Array(frames * 2);
  const revTap = new Float64Array(2);
  const delTap = new Float64Array(2);

  // Pre-roll in loop mode so reverb & delay states at frame 0 match frame N seamlessly.
  const preRoll = loop ? Math.min(Math.max(frames, Math.round(RATE * 2.4)), Math.round(RATE * 4.0)) : 0;

  for (let i = -preRoll; i < frames; i++) {
    const frameIdx = loop ? ((i % frames) + frames) % frames : i;
    const j = frameIdx * 2;
    const rL = reverbSend ? reverbSend[j] : 0;
    const rR = reverbSend ? reverbSend[j + 1] : 0;
    const dL = delaySend ? delaySend[j] : 0;
    const dR = delaySend ? delaySend[j + 1] : 0;

    fdn.processSample(rL, rR, revTap, 0);
    delay.processSample(dL, dR, delTap, 0);

    if (i >= 0) {
      out[j] = revTap[0] + delTap[0];
      out[j + 1] = revTap[1] + delTap[1];
    }
  }
  return out;
}

// Master bus: <140 Hz monoizer, dynamic M/S stereo width, light musical glue
// compression, gentle high-shelf air lift, and soft saturation/limiting.
export function processMasterBus(pcm, {
  loop = false,
  widthAt = null,
  monoCutoffHz = 140,
  highShelfDb = 1.2,
  highShelfHz = 7600,
  glueThresholdDb = -14,
  glueRatio = 2.4,
  drive = 1.15,
} = {}) {
  const frames = pcm.length / 2;
  // Elliptical M/S bass monoizer: 4th-order HPF (24 dB/oct) on Side channel only.
  // Keeps Mid completely phase-pure while strictly monoizing <140 Hz stereo energy.
  const sideHp1 = biquad("high", monoCutoffHz, 0.707);
  const sideHp2 = biquad("high", monoCutoffHz, 0.707);
  const shelfL = biquad("highshelf", highShelfHz, 0.707, highShelfDb);
  const shelfR = biquad("highshelf", highShelfHz, 0.707, highShelfDb);

  const atk = Math.exp(-1 / (RATE * 0.015));
  const rel = Math.exp(-1 / (RATE * 0.13));
  const threshLin = db(glueThresholdDb);
  const slope = 1 - 1 / glueRatio;
  const clipper = createSoftClipper(drive);
  let env = 0;
  let widthCur = 1.0;

  // Pre-roll filter & compressor state for seamless looping
  const preRoll = loop ? Math.min(frames, Math.round(RATE * 1.0)) : 0;

  for (let i = -preRoll; i < frames; i++) {
    const fi = loop ? ((i % frames) + frames) % frames : i;
    const j = fi * 2;
    let l = pcm[j];
    let r = pcm[j + 1];

    // 1. Elliptical M/S monoizer (<140 Hz) + dynamic M/S stereo width (>=140 Hz)
    if (widthAt && (i & 31) === 0) widthCur = widthAt(fi / RATE);
    const mid = 0.5 * (l + r);
    const side = sideHp2(sideHp1(0.5 * (l - r))) * widthCur;
    l = mid + side;
    r = mid - side;

    // 2. Gentle high-shelf air polish
    l = shelfL(l);
    r = shelfR(r);

    // 3. Light musical glue bus compressor
    const det = Math.max(Math.abs(l), Math.abs(r));
    env = det + (env - det) * (det > env ? atk : rel);
    if (env > threshLin) {
      const compGain = (threshLin / env) ** slope;
      l *= compGain;
      r *= compGain;
    }

    // 4. Warm soft saturation + ceiling guard
    if (clipper) {
      l = clipper(l);
      r = clipper(r);
    }
    if (Math.abs(l) > 0.94) l = Math.sign(l) * (0.94 + 0.05 * Math.tanh((Math.abs(l) - 0.94) * 12));
    if (Math.abs(r) > 0.94) r = Math.sign(r) * (0.94 + 0.05 * Math.tanh((Math.abs(r) - 0.94) * 12));

    if (i >= 0) {
      pcm[j] = l;
      pcm[j + 1] = r;
    }
  }
  return pcm;
}

// Fast radix-2 real FFT (size 1024) for spectral centroid telemetry.
const FFT_N = 1024;
const FFT_HANN = Float64Array.from({ length: FFT_N }, (_, i) => 0.5 - 0.5 * Math.cos((TAU * i) / (FFT_N - 1)));
const FFT_REV = Uint16Array.from({ length: FFT_N }, (_, i) => {
  let x = i, r = 0;
  for (let b = 0; b < 10; b++) {
    r = (r << 1) | (x & 1);
    x >>= 1;
  }
  return r;
});
const FFT_COS = Float64Array.from({ length: FFT_N / 2 }, (_, i) => Math.cos((TAU * i) / FFT_N));
const FFT_SIN = Float64Array.from({ length: FFT_N / 2 }, (_, i) => -Math.sin((TAU * i) / FFT_N));

function spectralCentroidWindow(pcm, startFrame, totalFrames) {
  const re = new Float64Array(FFT_N);
  const im = new Float64Array(FFT_N);
  for (let i = 0; i < FFT_N; i++) {
    const f = startFrame + i;
    const mono = f < totalFrames ? 0.5 * (pcm[f * 2] + pcm[f * 2 + 1]) : 0;
    re[FFT_REV[i]] = mono * FFT_HANN[i];
  }
  for (let size = 2; size <= FFT_N; size <<= 1) {
    const half = size >> 1;
    const step = FFT_N / size;
    for (let i = 0; i < FFT_N; i += size) {
      for (let j = 0; j < half; j++) {
        const k = j * step;
        const wr = FFT_COS[k], wi = FFT_SIN[k];
        const a = i + j, b = a + half;
        const tr = wr * re[b] - wi * im[b];
        const ti = wr * im[b] + wi * re[b];
        re[b] = re[a] - tr;
        im[b] = im[a] - ti;
        re[a] += tr;
        im[a] += ti;
      }
    }
  }
  let weighted = 0, total = 0;
  const binHz = RATE / FFT_N;
  for (let i = 1; i < FFT_N / 2; i++) {
    const mag = Math.hypot(re[i], im[i]);
    weighted += mag * (i * binHz);
    total += mag;
  }
  return total > 1e-7 ? weighted / total : 0;
}

// Measure low-frequency (<140 Hz) stereo L/R correlation.
export function measureLowMonoCorrelation(pcm, cutoffHz = 140) {
  const frames = pcm.length / 2;
  const lpL = biquad("low", cutoffHz, 0.707);
  const lpR = biquad("low", cutoffHz, 0.707);
  let ll = 0, rr = 0, lr = 0;
  for (let i = 0; i < frames; i++) {
    const a = lpL(pcm[i * 2]);
    const b = lpR(pcm[i * 2 + 1]);
    ll += a * a;
    rr += b * b;
    lr += a * b;
  }
  const denom = Math.sqrt(ll * rr);
  return denom > 1e-12 ? lr / denom : 1;
}

// Compute compact audio arc summary for check.json (section table, track peaks,
// reverb send curve, spectral centroid over time, energy curve, low-end mono correlation).
export function analyzeAudioArc(pcm, sections = [], trackPeaks = {}, reverbCurve = []) {
  const frames = pcm.length / 2;
  const duration = frames / RATE;
  const stepSec = duration <= 4 ? 0.25 : duration <= 20 ? 0.5 : Math.max(1.0, duration / 24);
  const stepFrames = Math.max(FFT_N, Math.round(stepSec * RATE));

  const centroidCurve = [];
  const energyCurve = [];
  let minCentroid = Infinity, maxCentroid = 0;
  let minRmsDb = Infinity, maxRmsDb = -120;

  for (let pos = 0; pos < frames; pos += stepFrames) {
    const end = Math.min(frames, pos + stepFrames);
    let sumSq = 0;
    for (let f = pos; f < end; f++) {
      const l = pcm[f * 2], r = pcm[f * 2 + 1];
      sumSq += 0.5 * (l * l + r * r);
    }
    const rms = Math.sqrt(sumSq / Math.max(1, end - pos));
    const rmsDb = Number((20 * Math.log10(Math.max(1e-6, rms))).toFixed(2));
    const midFrame = Math.min(Math.max(0, frames - FFT_N), Math.floor((pos + end) / 2 - FFT_N / 2));
    const centroidHz = Math.round(spectralCentroidWindow(pcm, midFrame, frames));
    const t = Number((pos / RATE).toFixed(2));

    energyCurve.push({ t, rmsDb });
    centroidCurve.push({ t, centroidHz });
    if (rms > 1e-4) {
      if (centroidHz < minCentroid) minCentroid = centroidHz;
      if (centroidHz > maxCentroid) maxCentroid = centroidHz;
      if (rmsDb < minRmsDb) minRmsDb = rmsDb;
      if (rmsDb > maxRmsDb) maxRmsDb = rmsDb;
    }
  }

  const sectionSummary = sections.map((s) => {
    const s0 = Math.max(0, Math.round(s.start * RATE));
    const s1 = Math.min(frames, Math.round(s.end * RATE));
    let sumSq = 0, peak = 0;
    for (let f = s0; f < s1; f++) {
      const l = pcm[f * 2], r = pcm[f * 2 + 1];
      sumSq += 0.5 * (l * l + r * r);
      const a = Math.max(Math.abs(l), Math.abs(r));
      if (a > peak) peak = a;
    }
    const rms = Math.sqrt(sumSq / Math.max(1, s1 - s0));
    const mid = Math.min(Math.max(0, frames - FFT_N), Math.floor((s0 + s1) / 2 - FFT_N / 2));
    return {
      start: Number(s.start.toFixed(3)),
      end: Number(s.end.toFixed(3)),
      kind: s.kind,
      arcRole: s.arcRole ?? s.kind,
      rmsDb: Number((20 * Math.log10(Math.max(1e-6, rms))).toFixed(2)),
      peakDb: Number((20 * Math.log10(Math.max(1e-6, peak))).toFixed(2)),
      centroidHz: Math.round(spectralCentroidWindow(pcm, mid, frames)),
      reverbSend: Number((s.reverbSend ?? 0).toFixed(2)),
      width: Number((s.width ?? 1).toFixed(2)),
    };
  });

  const roundedTrackPeaks = {};
  for (const [k, v] of Object.entries(trackPeaks)) {
    roundedTrackPeaks[k] = Number((20 * Math.log10(Math.max(1e-6, v))).toFixed(2));
  }

  const centroidRangeHz = Number.isFinite(minCentroid) ? Math.max(0, maxCentroid - minCentroid) : 0;
  const dynamicRangeDb = Number.isFinite(minRmsDb) ? Number(Math.max(0, maxRmsDb - minRmsDb).toFixed(2)) : 0;
  const lowMonoCorrelation = Number(measureLowMonoCorrelation(pcm, 140).toFixed(4));

  return {
    sections: sectionSummary,
    trackPeaksDb: roundedTrackPeaks,
    reverbSendCurve: reverbCurve,
    centroidCurve,
    energyCurve,
    centroidRangeHz,
    dynamicRangeDb,
    lowMonoCorrelation,
    hasArc: sectionSummary.length >= 2 && (centroidRangeHz >= 180 || dynamicRangeDb >= 3.0),
  };
}
