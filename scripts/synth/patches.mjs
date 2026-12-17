// Data-driven multi-timbre synthesizer patch library & voice renderer.
// Supports PolyBLEP saw/pulse, 3-7 voice detuned unison, 2-op FM,
// TPT resonant filter with envelope & key-tracking, velocity-to-brightness,
// tanh saturation, and studio drum synthesis.

import {
  RATE,
  TAU,
  midiToHz,
  clamp,
  cosineFade,
  createPinkNoise,
  blepSaw,
  blepPulse,
  softClip,
  createSoftClipper,
  fastSin,
  createSvf,
  evalAdsr,
  biquad,
} from "./dsp.mjs";

// Data-driven instrument patches. Each music preset combines 3-5 distinct patches.
export const PATCHES = {
  // 柔和电钢 (Soft Rhodes / Electric Piano): warm 2-op FM tine + woody body + subtle stereo chorus
  rhodes: {
    engine: "fm",
    unison: 2,
    detuneCents: 4.5,
    fmRatio: 1.0,
    fmIndex: 1.45,
    fmDecay: 0.22,
    tineRatio: 7.0,
    tineIndex: 0.28,
    tineDecay: 0.045,
    ampEnv: { a: 0.011, d: 0.72, s: 0.34, r: 0.38 },
    filterEnv: { baseHz: 950, envHz: 2600, keyTrack: 0.45, q: 0.85, a: 0.008, d: 0.36, s: 0.22, r: 0.28 },
    drive: 1.35,
    stereoSpread: 0.32,
    velToBrightness: 0.75,
    hpHz: 115,
    reverbSend: 0.34,
    delaySend: 0.16,
    gainScale: 0.92,
  },

  // 温暖模拟垫 (Warm Analog Pad): 5-voice detuned PolyBLEP saw + sub triangle unison
  "analog-pad": {
    engine: "unison-saw",
    unison: 5,
    detuneCents: 13.5,
    subMix: 0.28,
    ampEnv: { a: 0.22, d: 0.85, s: 0.78, r: 0.75 },
    filterEnv: { baseHz: 520, envHz: 1750, keyTrack: 0.4, q: 1.15, a: 0.32, d: 1.1, s: 0.45, r: 0.6 },
    drive: 1.45,
    stereoSpread: 0.82,
    velToBrightness: 0.55,
    hpHz: 145,
    reverbSend: 0.56,
    delaySend: 0.14,
    gainScale: 0.56,
  },

  // 质感拨弦 (Textured Glass/Wood Pluck): 2-op FM attack + 3-voice detuned PolyBLEP pulse/saw
  "glass-pluck": {
    engine: "hybrid-pluck",
    unison: 3,
    detuneCents: 6.5,
    duty: 0.38,
    fmRatio: 2.0,
    fmIndex: 2.1,
    fmDecay: 0.068,
    ampEnv: { a: 0.004, d: 0.26, s: 0.06, r: 0.22 },
    filterEnv: { baseHz: 680, envHz: 4600, keyTrack: 0.65, q: 1.45, a: 0.003, d: 0.14, s: 0.08, r: 0.18 },
    drive: 1.25,
    stereoSpread: 0.44,
    velToBrightness: 0.88,
    hpHz: 190,
    reverbSend: 0.32,
    delaySend: 0.34,
    gainScale: 0.85,
  },

  // 次低频 (Sub Bass): phase-pure sine + soft 2nd-harmonic warmth + subtle weight attack
  "sub-bass": {
    engine: "sub",
    unison: 1,
    detuneCents: 0,
    pitchDropHz: 16,
    pitchDropSec: 0.018,
    ampEnv: { a: 0.012, d: 0.38, s: 0.78, r: 0.14 },
    filterEnv: { baseHz: 155, envHz: 110, keyTrack: 0.2, q: 0.75, a: 0.005, d: 0.14, s: 0.3, r: 0.1 },
    drive: 1.55,
    stereoSpread: 0.0,
    velToBrightness: 0.35,
    hpHz: 28,
    reverbSend: 0.0,
    delaySend: 0.0,
    gainScale: 1.05,
  },

  // 紧致合成贝斯 (Tight Synth Bass): 3-voice PolyBLEP saw + sub-octave square through snappy resonant LP
  "tight-bass": {
    engine: "unison-bass",
    unison: 3,
    detuneCents: 7.0,
    subSquareMix: 0.45,
    ampEnv: { a: 0.005, d: 0.24, s: 0.46, r: 0.11 },
    filterEnv: { baseHz: 240, envHz: 1650, keyTrack: 0.35, q: 1.75, a: 0.004, d: 0.13, s: 0.16, r: 0.09 },
    drive: 1.85,
    stereoSpread: 0.0,
    velToBrightness: 0.82,
    hpHz: 34,
    reverbSend: 0.04,
    delaySend: 0.0,
    gainScale: 0.92,
  },

  // 空气感氛围层 (Airy Atmosphere): 7-voice wide shimmer unison + velvety pink breath
  "air-atmosphere": {
    engine: "air-pad",
    unison: 7,
    detuneCents: 18.0,
    breathMix: 0.075,
    fifthMix: 0.24,
    ampEnv: { a: 0.42, d: 1.0, s: 0.72, r: 1.1 },
    filterEnv: { baseHz: 1450, envHz: 2800, keyTrack: 0.5, q: 0.78, a: 0.48, d: 1.4, s: 0.55, r: 0.9 },
    drive: 1.1,
    stereoSpread: 0.95,
    velToBrightness: 0.5,
    hpHz: 320,
    reverbSend: 0.72,
    delaySend: 0.22,
    gainScale: 0.44,
  },

  // 钟声 (FM Bell / Chime): silky modern crystalline bell for accents & reveals
  "bell-chime": {
    engine: "fm",
    unison: 2,
    detuneCents: 4.5,
    fmRatio: 2.0,
    fmIndex: 1.05,
    fmDecay: 0.24,
    tineRatio: 3.0,
    tineIndex: 0.22,
    tineDecay: 0.11,
    ampEnv: { a: 0.008, d: 0.92, s: 0.14, r: 0.82 },
    filterEnv: { baseHz: 1850, envHz: 3200, keyTrack: 0.55, q: 0.78, a: 0.006, d: 0.42, s: 0.22, r: 0.55 },
    drive: 1.08,
    stereoSpread: 0.54,
    velToBrightness: 0.72,
    hpHz: 240,
    reverbSend: 0.60,
    delaySend: 0.38,
    gainScale: 0.70,
  },

  // 持续过渡共鸣音 (Soft bridge sustain tone)
  sustain: {
    engine: "fm",
    unison: 2,
    detuneCents: 3.5,
    fmRatio: 1.0,
    fmIndex: 0.22,
    fmDecay: 0.5,
    tineRatio: 2.0,
    tineIndex: 0.05,
    tineDecay: 0.2,
    ampEnv: { a: 0.22, d: 0.6, s: 0.82, r: 0.22 },
    filterEnv: { baseHz: 1100, envHz: 450, keyTrack: 0.3, q: 0.72, a: 0.2, d: 0.5, s: 0.6, r: 0.2 },
    drive: 1.1,
    stereoSpread: 0.28,
    velToBrightness: 0.3,
    hpHz: 120,
    reverbSend: 0.18,
    delaySend: 0.0,
    gainScale: 0.9,
  },

  // 噪声扫频 / 反向镲 (Noise Sweep / Riser / Downlifter)
  "noise-sweep": {
    engine: "noise-sweep",
    unison: 1,
    detuneCents: 0,
    ampEnv: { a: 0.02, d: 0.2, s: 0.9, r: 0.12 },
    filterEnv: { baseHz: 280, envHz: 6800, keyTrack: 0, q: 2.6, a: 0.01, d: 0.2, s: 0.5, r: 0.1 },
    drive: 1.35,
    stereoSpread: 0.72,
    velToBrightness: 0.7,
    hpHz: 180,
    reverbSend: 0.62,
    delaySend: 0.25,
    gainScale: 0.72,
  },

  // --- Studio Drum Kit Patches ---
  kick: {
    engine: "drum-kick",
    reverbSend: 0.02,
    delaySend: 0.0,
    gainScale: 1.0,
  },
  snare: {
    engine: "drum-snare",
    reverbSend: 0.26,
    delaySend: 0.06,
    gainScale: 0.92,
  },
  clap: {
    engine: "drum-clap",
    reverbSend: 0.34,
    delaySend: 0.14,
    gainScale: 0.88,
  },
  "hat-closed": {
    engine: "drum-hat",
    open: false,
    reverbSend: 0.12,
    delaySend: 0.08,
    gainScale: 0.78,
  },
  "hat-open": {
    engine: "drum-hat",
    open: true,
    reverbSend: 0.24,
    delaySend: 0.12,
    gainScale: 0.74,
  },
  rim: {
    engine: "drum-rim",
    reverbSend: 0.22,
    delaySend: 0.24,
    gainScale: 0.84,
  },
  "sub-impact": {
    engine: "drum-sub-impact",
    reverbSend: 0.36,
    delaySend: 0.0,
    gainScale: 1.0,
  },
};

function panGains(pan) {
  const angle = ((1 + clamp(pan, -1, 1)) * Math.PI) / 4;
  return [Math.cos(angle), Math.sin(angle)];
}

// Render one note/hit event into target stereo dry, reverb-send, and delay-send buses.
// Supports arbitrary sample offsets and optional seamless loop wrapping.
export function renderVoice(buses, event, ctx) {
  const patchName = event.patch || event.track;
  const patch = PATCHES[patchName] ?? PATCHES["glass-pluck"];
  const frames = ctx.frames;
  const loop = !!ctx.loop;
  const start = event.sample;
  const vel = clamp(event.velocity ?? 0.8, 0.08, 1.25);
  const gain = (event.gain ?? 0.2) * (patch.gainScale ?? 1) * (0.35 + 0.65 * vel);
  const pan = clamp(event.pan ?? 0, -1, 1);
  const [panL, panR] = panGains(pan);

  const revSend = clamp(event.reverbSend ?? patch.reverbSend ?? 0, 0, 1.2);
  const delSend = clamp(event.delaySend ?? patch.delaySend ?? 0, 0, 1.2);
  const cutoffMult = clamp(event.cutoffMult ?? 1, 0.15, 4.5);

  const dryBus = buses.dry;
  const revBus = buses.reverb;
  const delBus = buses.delay;
  const kickBus = event.track === "kick" ? buses.kick : null;

  const seed = (ctx.seed ^ (start * 2654435761) ^ ((event.pitch ?? 60) * 19349663) ^ patchName.charCodeAt(0)) >>> 0;

  // Dispatch specialized drum/sweep engines first for maximum speed and clarity.
  if (patch.engine.startsWith("drum-")) {
    renderDrum(dryBus, revBus, delBus, kickBus, patch, event, {
      frames, loop, start, gain, vel, panL, panR, revSend, delSend, cutoffMult, seed,
    });
    return;
  }
  if (patch.engine === "noise-sweep") {
    renderNoiseSweep(dryBus, revBus, delBus, patch, event, {
      frames, loop, start, gain, vel, panL, panR, revSend, delSend, cutoffMult, seed,
    });
    return;
  }

  // Melodic / harmonic synth voice
  const freq = midiToHz(event.pitch ?? 60);
  const gateSec = Math.max(0.025, event.length / RATE);
  const ampEnv = patch.ampEnv;
  const fltEnv = patch.filterEnv;
  const totalSec = gateSec + ampEnv.r * 1.45;
  const totalSamples = Math.min(
    loop ? Math.max(frames, Math.ceil(totalSec * RATE)) : Math.ceil(totalSec * RATE),
    Math.ceil(totalSec * RATE),
  );
  if (totalSamples <= 0) return;

  const unison = patch.unison ?? 1;
  const detuneCents = patch.detuneCents ?? 0;
  const spread = (patch.stereoSpread ?? 0) * clamp(event.widthMult ?? 1, 0.3, 1.5);

  // Precompute unison voice arrays (no per-sample allocations!)
  const phases = new Float64Array(unison);
  const dts = new Float64Array(unison);
  const modPhases = new Float64Array(unison);
  const modDts = new Float64Array(unison);
  const tinePhases = new Float64Array(unison);
  const tineDts = new Float64Array(unison);
  const vL = new Float32Array(unison);
  const vR = new Float32Array(unison);

  const fmRatio = patch.fmRatio ?? 1;
  const tineRatio = patch.tineRatio ?? 7;
  const normUnison = 1 / Math.sqrt(unison);
  let pr = seed || 1337;
  const nextRand = () => {
    pr = (Math.imul(pr, 1664525) + 1013904223) >>> 0;
    return pr / 4294967296;
  };

  for (let u = 0; u < unison; u++) {
    const frac = unison === 1 ? 0 : (u / (unison - 1)) * 2 - 1; // [-1, 1]
    const cents = frac * detuneCents;
    const f = freq * 2 ** (cents / 1200);
    dts[u] = f / RATE;
    modDts[u] = (f * fmRatio) / RATE;
    tineDts[u] = (f * tineRatio) / RATE;
    // Deterministic phase spread avoids comb-filter attack spikes on multi-voice pads
    phases[u] = unison === 1 ? 0 : (nextRand() * 0.85 + u * 0.381966) % 1;
    modPhases[u] = phases[u];
    tinePhases[u] = phases[u];
    const vPan = clamp(pan + frac * spread, -1, 1);
    const [gL, gR] = panGains(vPan);
    vL[u] = gL * normUnison * gain;
    vR[u] = gR * normUnison * gain;
  }

  // Key tracking scales cutoff smoothly relative to middle C (261.63 Hz)
  const keyTrackMult = (freq / 261.63) ** (fltEnv.keyTrack ?? 0.4);
  const velBright = 1 + (patch.velToBrightness ?? 0.5) * (vel - 0.65);
  const baseCutoff = fltEnv.baseHz * keyTrackMult * cutoffMult * clamp(velBright, 0.45, 2.2);
  const envCutoff = fltEnv.envHz * keyTrackMult * cutoffMult * clamp(velBright, 0.35, 2.4);
  const filterQ = fltEnv.q ?? 0.85;
  const drive = patch.drive ?? 1;

  // Inlined stereo TPT SVF state (updated at 32-sample control rate for zero call overhead)
  let ic1L = 0, ic2L = 0, ic1R = 0, ic2R = 0;
  let svfA1 = 0, svfA2 = 0, svfA3 = 0;
  const svfK = 1 / clamp(filterQ, 0.5, 12);
  const hpAlpha = patch.hpHz > 20 ? 1 - Math.exp((-TAU * patch.hpHz) / RATE) : 0;
  let hpStateL = 0, hpStateR = 0;
  const clipper = createSoftClipper(drive);
  const pink = patch.engine === "air-pad" ? createPinkNoise(seed ^ 0x9e3779b9) : null;

  const engine = patch.engine;
  const subMix = patch.subMix ?? 0;
  const subSqMix = patch.subSquareMix ?? 0;
  const fifthMix = patch.fifthMix ?? 0;
  const breathMix = patch.breathMix ?? 0;
  const duty = patch.duty ?? 0.5;
  const fmIndexBase = (patch.fmIndex ?? 0) * clamp(velBright, 0.4, 2.0) / TAU;
  const fmDecayMul = Math.exp(-1 / (RATE * Math.max(0.005, patch.fmDecay ?? 0.15)));
  const tineIndexBase = (patch.tineIndex ?? 0) * clamp(velBright, 0.4, 2.2) / TAU;
  const tineDecayMul = Math.exp(-1 / (RATE * Math.max(0.004, patch.tineDecay ?? 0.05)));
  const pitchDropHz = patch.pitchDropHz ?? 0;
  const pitchDropMul = Math.exp(-1 / (RATE * (patch.pitchDropSec ?? 0.018)));

  let fmIdxCur = fmIndexBase;
  let tineIdxCur = tineIndexBase;
  let pitchDropCur = pitchDropHz;
  let subPhase = 0;
  let fifthPhase = 0.25;
  const subDt = (freq * 0.5) / RATE;
  const fifthDt = (freq * 1.4983) / RATE; // equal-tempered 5th
  const isMono = spread === 0;
  const monoRatio = panR / (panL || 1);

  // Control-rate (32-sample = 0.67ms) linear interpolation for amp envelope and filter cutoff
  const CTRL = 32;
  let ampCur = evalAdsr(0, gateSec, ampEnv);
  let ampStep = 0;
  const gateSamples = gateSec * RATE;
  const fadeTailStart = totalSamples - 128;

  for (let i = 0; i < totalSamples; i++) {
    const absPos = start + i;
    if (!loop && absPos >= frames) break;

    if ((i & (CTRL - 1)) === 0) {
      const t = i / RATE;
      const tNext = (i + CTRL) / RATE;
      const a0 = evalAdsr(t, gateSec, ampEnv);
      const a1 = evalAdsr(tNext, gateSec, ampEnv);
      if (a0 <= 1e-6 && a1 <= 1e-6 && i > gateSamples) break;
      ampCur = a0;
      ampStep = (a1 - a0) / CTRL;
      const fEnv = evalAdsr(t, gateSec, fltEnv);
      const hz = clamp(baseCutoff + envCutoff * fEnv, 45, 18500);
      const g = Math.tan((Math.PI * hz) / RATE);
      svfA1 = 1 / (1 + g * (g + svfK));
      svfA2 = g * svfA1;
      svfA3 = g * svfA2;
    }

    const amp = ampCur;
    ampCur += ampStep;

    let sigL = 0;
    let sigR = 0;

    if (engine === "fm") {
      for (let u = 0; u < unison; u++) {
        const p = phases[u];
        const mp = modPhases[u];
        const tp = tinePhases[u];
        const y = fastSin(p + fmIdxCur * fastSin(mp) + tineIdxCur * fastSin(tp));
        sigL += y * vL[u];
        sigR += y * vR[u];
        let np = p + dts[u];
        if (np >= 1) np -= 1;
        phases[u] = np;
        let nmp = mp + modDts[u];
        if (nmp >= 1) nmp -= 1;
        modPhases[u] = nmp;
        let ntp = tp + tineDts[u];
        if (ntp >= 1) ntp -= 1;
        tinePhases[u] = ntp;
      }
      fmIdxCur *= fmDecayMul;
      tineIdxCur *= tineDecayMul;
    } else if (engine === "unison-saw") {
      const subTri = 1 - 4 * Math.abs(subPhase - 0.5);
      subPhase += subDt;
      if (subPhase >= 1) subPhase -= 1;
      for (let u = 0; u < unison; u++) {
        const p = phases[u];
        const dt = dts[u];
        const y = blepSaw(p, dt) + subMix * subTri;
        sigL += y * vL[u];
        sigR += y * vR[u];
        let np = p + dt;
        if (np >= 1) np -= 1;
        phases[u] = np;
      }
    } else if (engine === "hybrid-pluck") {
      for (let u = 0; u < unison; u++) {
        const p = phases[u];
        const dt = dts[u];
        const mp = modPhases[u];
        const fmPart = fastSin(p + fmIdxCur * fastSin(mp));
        const sawPart = 0.55 * blepPulse(p, dt, duty) + 0.45 * blepSaw(p, dt);
        const y = 0.62 * fmPart + 0.38 * sawPart;
        sigL += y * vL[u];
        sigR += y * vR[u];
        let np = p + dt;
        if (np >= 1) np -= 1;
        phases[u] = np;
        let nmp = mp + modDts[u];
        if (nmp >= 1) nmp -= 1;
        modPhases[u] = nmp;
      }
      fmIdxCur *= fmDecayMul;
    } else if (engine === "sub") {
      const instFreq = freq + pitchDropCur;
      pitchDropCur *= pitchDropMul;
      const p0 = phases[0];
      const y = fastSin(p0) + 0.09 * fastSin(p0 * 2);
      let np = p0 + instFreq / RATE;
      if (np >= 1) np -= 1;
      phases[0] = np;
      sigL = y * vL[0];
      sigR = y * vR[0];
    } else if (engine === "unison-bass") {
      const subSq = blepPulse(subPhase, subDt, 0.5);
      subPhase += subDt;
      if (subPhase >= 1) subPhase -= 1;
      for (let u = 0; u < unison; u++) {
        const p = phases[u];
        const dt = dts[u];
        const y = 0.65 * blepSaw(p, dt) + subSqMix * subSq;
        sigL += y * vL[u];
        sigR += y * vR[u];
        let np = p + dt;
        if (np >= 1) np -= 1;
        phases[u] = np;
      }
    } else if (engine === "air-pad") {
      const fifth = fastSin(fifthPhase);
      fifthPhase += fifthDt;
      if (fifthPhase >= 1) fifthPhase -= 1;
      const airNoise = pink ? pink() * breathMix : 0;
      for (let u = 0; u < unison; u++) {
        const p = phases[u];
        const tri = 1 - 4 * Math.abs(p - 0.5);
        const y = 0.6 * fastSin(p) + 0.28 * tri + fifthMix * fifth + (u & 1 ? airNoise : -airNoise);
        sigL += y * vL[u];
        sigR += y * vR[u];
        let np = p + dts[u];
        if (np >= 1) np -= 1;
        phases[u] = np;
      }
    }

    // Inlined TPT SVF lowpass + saturation + 1-pole HPF + amp envelope
    const v3L = sigL - ic2L;
    const v1L = svfA1 * ic1L + svfA2 * v3L;
    let outL = ic2L + svfA2 * ic1L + svfA3 * v3L;
    ic1L = 2 * v1L - ic1L;
    ic2L = 2 * outL - ic2L;

    let outR;
    if (isMono) {
      outR = outL * monoRatio;
    } else {
      const v3R = sigR - ic2R;
      const v1R = svfA1 * ic1R + svfA2 * v3R;
      outR = ic2R + svfA2 * ic1R + svfA3 * v3R;
      ic1R = 2 * v1R - ic1R;
      ic2R = 2 * outR - ic2R;
    }

    if (clipper) {
      outL = clipper(outL);
      outR = isMono ? outL * monoRatio : clipper(outR);
    }
    if (hpAlpha > 0) {
      hpStateL += hpAlpha * (outL - hpStateL);
      outL -= hpStateL;
      if (isMono) {
        outR = outL * monoRatio;
      } else {
        hpStateR += hpAlpha * (outR - hpStateR);
        outR -= hpStateR;
      }
    }
    outL *= amp;
    outR *= amp;

    // Gentle end-of-note anti-click window on very last 128 samples
    if (i > fadeTailStart) {
      const w = cosineFade((totalSamples - 1 - i) / 128);
      outL *= w;
      outR *= w;
    }

    const idx = (loop ? ((absPos % frames) + frames) % frames : absPos) * 2;
    dryBus[idx] += outL;
    dryBus[idx + 1] += outR;
    if (revSend > 0) {
      revBus[idx] += outL * revSend;
      revBus[idx + 1] += outR * revSend;
    }
    if (delSend > 0) {
      delBus[idx] += outL * delSend;
      delBus[idx + 1] += outR * delSend;
    }
  }
}

function renderNoiseSweep(dryBus, revBus, delBus, patch, event, p) {
  const { frames, loop, start, gain, panL, panR, revSend, delSend, seed } = p;
  const totalSamples = Math.max(240, event.length);
  const reverse = event.direction !== "down";
  const pink = createPinkNoise(seed ^ 0x517cc1b7);
  const svfL = createSvf();
  const svfR = createSvf();
  const hp = biquad("high", 170, 0.707);

  // Optional harmonic shimmer overtone for reverse-cymbal / melodic riser polish
  const baseHz = midiToHz(event.pitch ?? 60) * 2;
  let ph1 = 0, ph2 = 0.37, ph3 = 0.71;
  const dt1 = baseHz / RATE;
  const dt2 = (baseHz * 1.4983) / RATE;
  const dt3 = (baseHz * 2.004) / RATE;

  for (let i = 0; i < totalSamples; i++) {
    const absPos = start + i;
    if (!loop && absPos >= frames) break;
    const u = i / totalSamples;
    const env = reverse
      ? u * u * u * cosineFade((1 - u) / 0.03)
      : Math.exp(-u * 4.2) * cosineFade(u / 0.025) * cosineFade((1 - u) / 0.08);
    const sweep = reverse ? 320 * 22 ** (u * u) : 6400 * 0.05 ** u;
    const q = reverse ? 0.85 + 1.15 * u : 0.95;

    const n1 = hp(pink());
    const n2 = pink();
    const shimmer = 0.09 * (Math.sin(TAU * ph1) + 0.5 * Math.sin(TAU * ph2) + 0.3 * Math.sin(TAU * ph3));
    ph1 = (ph1 + dt1) % 1;
    ph2 = (ph2 + dt2) % 1;
    ph3 = (ph3 + dt3) % 1;

    const l = svfL.process(n1 + shimmer * u, sweep, q, 0) * env * gain * panL;
    const r = svfR.process(n2 * 0.75 + n1 * 0.25 - shimmer * u * 0.6, sweep * 1.03, q, 0) * env * gain * panR;

    const idx = (loop ? ((absPos % frames) + frames) % frames : absPos) * 2;
    dryBus[idx] += l;
    dryBus[idx + 1] += r;
    if (revSend > 0) {
      revBus[idx] += l * revSend;
      revBus[idx + 1] += r * revSend;
    }
    if (delSend > 0) {
      delBus[idx] += l * delSend;
      delBus[idx + 1] += r * delSend;
    }
  }
}

function renderDrum(dryBus, revBus, delBus, kickBus, patch, event, p) {
  const { frames, loop, start, gain, vel, panL, panR, revSend, delSend, cutoffMult, seed } = p;
  const totalSamples = Math.max(120, event.length);
  const engine = patch.engine;
  let pr = seed || 4242;
  const white = () => {
    pr = (Math.imul(pr, 1664525) + 1013904223) >>> 0;
    return pr / 2147483648 - 1;
  };

  if (engine === "drum-kick" || engine === "drum-sub-impact") {
    const isImpact = engine === "drum-sub-impact";
    const fBase = isImpact ? 42 : 47;
    const fDrop = isImpact ? 130 : 118;
    const fTau = isImpact ? 0.032 : 0.021;
    const bodyTau = isImpact ? 0.34 : 0.085;
    const clickHp = biquad("high", 1800, 0.75);
    const lp = biquad("low", isImpact ? 4200 : 3200, 0.707);
    let phase = 0;

    for (let i = 0; i < totalSamples; i++) {
      const absPos = start + i;
      if (!loop && absPos >= frames) break;
      const t = i / RATE;
      const instHz = fBase + fDrop * Math.exp(-t / fTau);
      phase += instHz / RATE;
      const sub = Math.sin(TAU * phase) + 0.14 * Math.sin(2 * TAU * phase) * Math.exp(-t / 0.045);
      const click = (Math.sin(TAU * 1450 * t) * 0.4 + clickHp(white()) * 0.6) * Math.exp(-t / 0.0028) * (0.35 + 0.35 * vel);
      const env = Math.exp(-t / bodyTau) * cosineFade(t / 0.0014) * cosineFade((totalSamples - 1 - i) / 240);
      const raw = softClip(lp(sub * env + click * (isImpact ? 0.95 : 0.55)), isImpact ? 1.75 : 1.45);
      const l = raw * gain * panL;
      const r = raw * gain * panR;
      const idx = (loop ? ((absPos % frames) + frames) % frames : absPos) * 2;
      dryBus[idx] += l;
      dryBus[idx + 1] += r;
      if (kickBus) {
        kickBus[idx] += l;
        kickBus[idx + 1] += r;
      }
      if (revSend > 0) {
        revBus[idx] += l * revSend;
        revBus[idx + 1] += r * revSend;
      }
    }
    return;
  }

  if (engine === "drum-snare" || engine === "drum-clap") {
    const isClap = engine === "drum-clap";
    const snapBp = biquad("band", (isClap ? 1550 : 2400) * clamp(cutoffMult, 0.5, 1.8), isClap ? 1.15 : 0.75);
    const airHp = biquad("high", 1100, 0.707);
    const lp = biquad("low", 9800 * clamp(cutoffMult, 0.45, 1.5), 0.707);
    let bodyPhase = 0;

    for (let i = 0; i < totalSamples; i++) {
      const absPos = start + i;
      if (!loop && absPos >= frames) break;
      const t = i / RATE;
      const w = white();
      let y;
      if (isClap) {
        // Multi-burst acoustic handclap timing: 0ms, 11ms, 22ms, 33ms + diffuse tail
        let burst = 0;
        if (t < 0.010) burst = Math.exp(-t / 0.004);
        else if (t < 0.021) burst = 0.85 * Math.exp(-(t - 0.010) / 0.0045);
        else if (t < 0.032) burst = 0.95 * Math.exp(-(t - 0.021) / 0.005);
        const tail = Math.exp(-Math.max(0, t - 0.028) / 0.072) * (t >= 0.028 ? 1 : 0.25);
        y = lp(snapBp(w) * (burst * 0.9 + tail * 0.72));
      } else {
        // Snare: pitched shell body (215 -> 152 Hz) + snappy wire noise
        const hz = 152 + 65 * Math.exp(-t / 0.016);
        bodyPhase += hz / RATE;
        const body = Math.sin(TAU * bodyPhase) * Math.exp(-t / 0.052) * 0.58;
        const wires = lp(snapBp(w) * 0.8 + airHp(w) * 0.35) * Math.exp(-t / 0.074);
        y = softClip(body + wires * (0.75 + 0.35 * vel), 1.35);
      }
      const env = cosineFade(t / 0.0012) * cosineFade((totalSamples - 1 - i) / 200);
      const l = y * env * gain * panL;
      const r = y * env * gain * panR;
      const idx = (loop ? ((absPos % frames) + frames) % frames : absPos) * 2;
      dryBus[idx] += l;
      dryBus[idx + 1] += r;
      if (revSend > 0) {
        revBus[idx] += l * revSend;
        revBus[idx + 1] += r * revSend;
      }
      if (delSend > 0) {
        delBus[idx] += l * delSend;
        delBus[idx + 1] += r * delSend;
      }
    }
    return;
  }

  if (engine === "drum-hat") {
    const isOpen = !!patch.open;
    const decaySec = isOpen ? 0.19 : 0.028;
    const hp = biquad("high", 6200 * clamp(cutoffMult, 0.55, 1.4), 0.78);
    const bp = biquad("band", 9200 * clamp(cutoffMult, 0.55, 1.3), 1.1);
    // 6-oscillator classic metallic inharmonic ratio cluster
    const freqs = [205.3, 304.4, 369.6, 522.7, 540.0, 800.0].map((f) => f * 9.5);
    const ph = new Float64Array(6);
    const dts = freqs.map((f) => f / RATE);

    for (let i = 0; i < totalSamples; i++) {
      const absPos = start + i;
      if (!loop && absPos >= frames) break;
      const t = i / RATE;
      let metal = 0;
      for (let m = 0; m < 6; m++) {
        ph[m] += dts[m];
        if (ph[m] >= 1) ph[m] -= 1;
        metal += ph[m] < 0.5 ? 1 : -1;
      }
      const src = metal * 0.08 + white() * 0.55;
      const y = (hp(src) * 0.68 + bp(src) * 0.52) * Math.exp(-t / decaySec);
      const env = cosineFade(t / 0.001) * cosineFade((totalSamples - 1 - i) / 140);
      const l = y * env * gain * panL;
      const r = y * env * gain * panR;
      const idx = (loop ? ((absPos % frames) + frames) % frames : absPos) * 2;
      dryBus[idx] += l;
      dryBus[idx + 1] += r;
      if (revSend > 0) {
        revBus[idx] += l * revSend;
        revBus[idx + 1] += r * revSend;
      }
      if (delSend > 0) {
        delBus[idx] += l * delSend;
        delBus[idx + 1] += r * delSend;
      }
    }
    return;
  }

  if (engine === "drum-rim") {
    const f0 = midiToHz(event.pitch || 68) * 1.45;
    const bp = biquad("band", clamp(f0 * 2.1, 900, 4800), 1.6);
    for (let i = 0; i < totalSamples; i++) {
      const absPos = start + i;
      if (!loop && absPos >= frames) break;
      const t = i / RATE;
      const p1 = TAU * f0 * t;
      const wood = Math.sin(p1 + 0.9 * Math.exp(-t / 0.008) * Math.sin(2.41 * p1)) * Math.exp(-t / 0.019);
      const snap = bp(white()) * Math.exp(-t / 0.006) * 0.55;
      const y = (wood * 0.8 + snap) * cosineFade(t / 0.0008) * cosineFade((totalSamples - 1 - i) / 120);
      const l = y * gain * panL;
      const r = y * gain * panR;
      const idx = (loop ? ((absPos % frames) + frames) % frames : absPos) * 2;
      dryBus[idx] += l;
      dryBus[idx + 1] += r;
      if (revSend > 0) {
        revBus[idx] += l * revSend;
        revBus[idx + 1] += r * revSend;
      }
      if (delSend > 0) {
        delBus[idx] += l * delSend;
        delBus[idx + 1] += r * delSend;
      }
    }
  }
}
