// Oil Video Studio Score Engine v2.
// Multi-timbre offline deterministic synthesizer, 8-line Hadamard FDN space,
// dramatic emotion arc compiler, anti-loop harmony/motif composer, and mastering bus.
// All positions are absolute stereo sample frames at 48 kHz.

import { renderSfxPCM, speechEnvelope } from "./sfx-kit.mjs";
import { inspectCue, spectrum } from "./sfx-audit.mjs";
import { RATE, sample, db, clamp, lerp, cosineFade, createRng, biquad } from "./synth/dsp.mjs";
import { renderVoice } from "./synth/patches.mjs";
import {
  renderSpaceReturns,
  processMasterBus,
  analyzeAudioArc,
  createFdnReverb,
} from "./synth/space.mjs";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

export { biquad };

const rate = RATE;
const fade = cosineFade;

// Preset library: 4 legacy presets (exact original BPMs preserved) + 4 emotion-driven studio presets.
// Each preset orchestrates 4-6 distinct synth patches, a scale, a functional chord pool for
// 8-16 bar anti-loop progressions, swing/humanization, drum style, and acoustic space profile.
export const presets = {
  "clean-pluck": {
    bpm: 114,
    mood: "crisp-modern",
    scale: [60, 62, 64, 67, 69, 71, 72, 74, 76, 79], // C major / pentatonic color
    chords: [
      [36, 52, 59, 62], [33, 55, 60, 64], [41, 57, 60, 64], [31, 53, 59, 62],
    ],
    chordPool: {
      tonic: [[36, 52, 59, 62], [36, 55, 59, 64], [40, 55, 59, 62]],
      subdominant: [[41, 57, 60, 64], [38, 53, 57, 60], [41, 53, 60, 64]],
      mediant: [[33, 55, 60, 64], [40, 52, 59, 62], [33, 52, 57, 64]],
      dominant: [[31, 53, 59, 62], [31, 55, 57, 62], [38, 53, 60, 64]],
    },
    notes: [64, 67, 62, 60, 64, 69, 67, 62],
    patches: {
      keys: "rhodes",
      pad: "analog-pad",
      lead: "glass-pluck",
      bass: "tight-bass",
      sub: "sub-bass",
      air: "air-atmosphere",
      accent: "bell-chime",
    },
    swing: 0.05,
    drumStyle: "clean",
    space: { preDelayMs: 16, decaySec: 1.55, dampingHz: 5200, width: 1.05, delaySubL: 0.75, delaySubR: 0.5, delayFb: 0.34 },
  },

  "editorial-groove": {
    bpm: 116,
    mood: "warm-editorial",
    scale: [62, 64, 65, 67, 69, 72, 74, 76, 77, 81], // D Dorian / F major
    chords: [
      [38, 53, 60, 64], [34, 53, 57, 62], [36, 52, 55, 62], [33, 55, 61, 64],
    ],
    chordPool: {
      tonic: [[38, 53, 60, 64], [38, 57, 60, 64], [41, 57, 60, 64]],
      subdominant: [[34, 53, 57, 62], [43, 55, 58, 62], [34, 50, 57, 60]],
      mediant: [[41, 53, 60, 64], [33, 52, 55, 60], [38, 53, 57, 64]],
      dominant: [[36, 52, 55, 62], [33, 55, 61, 64], [36, 55, 58, 62]],
    },
    notes: [62, 65, 60, 57, 60, 64, 65, 64],
    patches: {
      keys: "rhodes",
      pad: "analog-pad",
      lead: "glass-pluck",
      bass: "tight-bass",
      sub: "sub-bass",
      air: "air-atmosphere",
      accent: "rhodes",
    },
    swing: 0.11,
    drumStyle: "groove",
    space: { preDelayMs: 20, decaySec: 1.75, dampingHz: 4200, width: 1.1, delaySubL: 0.75, delaySubR: 0.5, delayFb: 0.32 },
  },

  "kinetic-beat": {
    bpm: 120,
    mood: "kinetic-drive",
    scale: [60, 62, 63, 65, 67, 70, 72, 74, 75, 79], // C natural minor
    chords: [
      [36, 51, 55, 62], [32, 51, 55, 60], [39, 55, 58, 63], [34, 53, 60, 62],
    ],
    chordPool: {
      tonic: [[36, 51, 55, 62], [36, 55, 58, 62], [39, 55, 58, 63]],
      subdominant: [[32, 51, 55, 60], [41, 53, 56, 63], [32, 51, 56, 60]],
      mediant: [[39, 55, 58, 63], [36, 51, 58, 62], [43, 55, 58, 62]],
      dominant: [[34, 53, 60, 62], [31, 53, 55, 62], [34, 53, 58, 62]],
    },
    notes: [60, 63, 67, 60, 63, 58, 62, 65],
    patches: {
      keys: "rhodes",
      pad: "analog-pad",
      lead: "glass-pluck",
      bass: "tight-bass",
      sub: "sub-bass",
      air: "air-atmosphere",
      accent: "bell-chime",
    },
    swing: 0.03,
    drumStyle: "kinetic",
    space: { preDelayMs: 14, decaySec: 1.45, dampingHz: 5600, width: 1.12, delaySubL: 0.75, delaySubR: 0.5, delayFb: 0.38 },
  },

  "aurora-pulse": {
    bpm: 96,
    mood: "ethereal-dark",
    scale: [61, 64, 66, 68, 69, 71, 73, 76, 78, 80], // F# minor / A major
    chords: [
      [30, 52, 57, 61], [38, 54, 57, 61], [33, 52, 59, 61], [40, 56, 59, 62],
    ],
    chordPool: {
      tonic: [[30, 52, 57, 61], [30, 54, 57, 64], [33, 52, 59, 61]],
      subdominant: [[38, 54, 57, 61], [35, 54, 57, 62], [38, 52, 57, 64]],
      mediant: [[33, 52, 59, 61], [33, 56, 59, 64], [37, 52, 56, 61]],
      dominant: [[40, 56, 59, 62], [37, 56, 59, 64], [40, 54, 59, 64]],
    },
    notes: [61, 57, 64, 66, 64, 59, 57, 56],
    patches: {
      keys: "analog-pad",
      pad: "analog-pad",
      lead: "bell-chime",
      bass: "sub-bass",
      sub: "sub-bass",
      air: "air-atmosphere",
      accent: "bell-chime",
    },
    swing: 0.04,
    drumStyle: "pulse",
    space: { preDelayMs: 26, decaySec: 2.55, dampingHz: 4600, width: 1.25, delaySubL: 0.75, delaySubR: 1.0, delayFb: 0.44 },
  },

  // --- New Emotion-Driven Studio Presets ---
  "confident-minimal": {
    bpm: 108,
    mood: "confident-minimal",
    scale: [64, 66, 67, 69, 71, 74, 76, 78, 79, 83], // E minor architectural
    chords: [
      [40, 55, 59, 66], [36, 55, 59, 64], [33, 55, 60, 64], [35, 54, 59, 64],
    ],
    chordPool: {
      tonic: [[40, 55, 59, 66], [40, 52, 59, 64], [43, 55, 59, 66]],
      subdominant: [[36, 55, 59, 64], [33, 55, 60, 64], [36, 52, 59, 62]],
      mediant: [[43, 54, 59, 66], [36, 55, 62, 64], [40, 55, 62, 66]],
      dominant: [[35, 54, 59, 64], [38, 54, 57, 64], [35, 57, 59, 66]],
    },
    notes: [64, 67, 71, 66, 64, 74, 71, 67],
    patches: {
      keys: "rhodes",
      pad: "analog-pad",
      lead: "glass-pluck",
      bass: "sub-bass",
      sub: "sub-bass",
      air: "air-atmosphere",
      accent: "bell-chime",
    },
    swing: 0.06,
    drumStyle: "minimal",
    space: { preDelayMs: 20, decaySec: 1.85, dampingHz: 4400, width: 1.08, delaySubL: 0.75, delaySubR: 0.5, delayFb: 0.34 },
  },

  "warm-atelier": {
    bpm: 102,
    mood: "warm-atelier",
    scale: [63, 65, 67, 70, 72, 74, 75, 77, 79, 82], // Eb major warm craft
    chords: [
      [39, 55, 58, 62], [36, 55, 58, 63], [32, 55, 58, 60], [34, 53, 58, 60],
    ],
    chordPool: {
      tonic: [[39, 55, 58, 62], [39, 53, 58, 63], [43, 55, 58, 62]],
      subdominant: [[32, 55, 58, 60], [41, 53, 56, 60], [32, 51, 56, 62]],
      mediant: [[36, 55, 58, 63], [43, 53, 58, 62], [36, 51, 58, 62]],
      dominant: [[34, 53, 58, 60], [34, 53, 56, 60], [41, 53, 58, 63]],
    },
    notes: [67, 70, 65, 63, 67, 72, 70, 65],
    patches: {
      keys: "rhodes",
      pad: "analog-pad",
      lead: "glass-pluck",
      bass: "tight-bass",
      sub: "sub-bass",
      air: "air-atmosphere",
      accent: "bell-chime",
    },
    swing: 0.12,
    drumStyle: "atelier",
    space: { preDelayMs: 22, decaySec: 2.1, dampingHz: 3700, width: 1.15, delaySubL: 0.75, delaySubR: 0.5, delayFb: 0.3 },
  },

  "precision-cold": {
    bpm: 124,
    mood: "precision-cold",
    scale: [66, 68, 69, 71, 73, 76, 78, 80, 81, 85], // F# Dorian precision
    chords: [
      [30, 54, 57, 61], [37, 56, 59, 64], [38, 54, 57, 64], [35, 54, 57, 61],
    ],
    chordPool: {
      tonic: [[30, 54, 57, 61], [30, 52, 57, 64], [33, 56, 59, 61]],
      subdominant: [[38, 54, 57, 64], [35, 54, 57, 61], [38, 56, 61, 64]],
      mediant: [[33, 52, 57, 61], [37, 52, 56, 61], [30, 54, 61, 64]],
      dominant: [[37, 56, 59, 64], [40, 56, 59, 66], [37, 54, 59, 64]],
    },
    notes: [66, 69, 73, 71, 66, 76, 73, 69],
    patches: {
      keys: "glass-pluck",
      pad: "air-atmosphere",
      lead: "bell-chime",
      bass: "tight-bass",
      sub: "sub-bass",
      air: "air-atmosphere",
      accent: "bell-chime",
    },
    swing: 0.02,
    drumStyle: "precision",
    space: { preDelayMs: 14, decaySec: 1.65, dampingHz: 6600, width: 1.18, delaySubL: 0.5, delaySubR: 0.75, delayFb: 0.42 },
  },

  "cinematic-reveal": {
    bpm: 100,
    mood: "cinematic-reveal",
    scale: [62, 64, 65, 69, 70, 72, 74, 76, 77, 81], // D minor epic
    chords: [
      [38, 53, 57, 64], [34, 53, 57, 62], [41, 57, 60, 64], [36, 55, 60, 62],
    ],
    chordPool: {
      tonic: [[38, 53, 57, 64], [38, 57, 62, 64], [41, 57, 60, 64]],
      subdominant: [[34, 53, 57, 62], [43, 55, 58, 62], [34, 50, 57, 62]],
      mediant: [[41, 57, 60, 64], [41, 53, 60, 67], [38, 53, 60, 64]],
      dominant: [[36, 55, 60, 62], [33, 52, 57, 62], [36, 55, 57, 62]],
    },
    notes: [62, 69, 65, 64, 62, 72, 69, 65],
    patches: {
      keys: "rhodes",
      pad: "analog-pad",
      lead: "glass-pluck",
      bass: "tight-bass",
      sub: "sub-bass",
      air: "air-atmosphere",
      accent: "bell-chime",
    },
    swing: 0.04,
    drumStyle: "cinematic",
    space: { preDelayMs: 28, decaySec: 2.75, dampingHz: 4500, width: 1.32, delaySubL: 0.75, delaySubR: 1.0, delayFb: 0.44 },
  },

  "whitebox-minimal": {
    bpm: 98,
    mood: "whitebox-minimal",
    scale: [60, 62, 64, 67, 69, 72, 74, 76, 79, 81], // Open C major pentatonic
    chords: [
      [36, 55, 60, 64], [33, 52, 57, 64], [41, 57, 60, 64], [38, 53, 57, 62],
    ],
    chordPool: {
      tonic: [[36, 55, 60, 64], [36, 52, 60, 67], [40, 55, 60, 64]],
      subdominant: [[41, 57, 60, 64], [38, 53, 57, 62], [41, 55, 60, 64]],
      mediant: [[33, 52, 57, 64], [40, 52, 59, 64], [33, 55, 60, 64]],
      dominant: [[31, 55, 59, 62], [38, 55, 59, 62], [31, 53, 57, 62]],
    },
    notes: [64, 67, 72, 69, 67, 64, 62, 60],
    patches: {
      keys: "rhodes",
      pad: "analog-pad",
      lead: "bell-chime",
      bass: "sub-bass",
      sub: "sub-bass",
      air: "air-atmosphere",
      accent: "bell-chime",
    },
    swing: 0.02,
    drumStyle: "whitebox",
    space: { preDelayMs: 24, decaySec: 1.9, dampingHz: 3600, width: 1.06, delaySubL: 0.75, delaySubR: 0.5, delayFb: 0.24 },
  },

  "whitebox-crisp": {
    bpm: 108,
    mood: "whitebox-crisp",
    scale: [62, 64, 67, 69, 71, 74, 76, 79, 81, 83], // Open D pentatonic, dry crisp voice-leading
    chords: [
      [38, 57, 62, 69], [33, 55, 62, 64], [35, 57, 62, 66], [31, 55, 62, 67],
    ],
    chordPool: {
      tonic: [[38, 57, 62, 69], [38, 55, 62, 67], [42, 57, 62, 69]],
      subdominant: [[31, 55, 62, 67], [33, 57, 62, 64], [31, 57, 62, 69]],
      mediant: [[35, 57, 62, 66], [42, 57, 64, 69], [35, 55, 62, 67]],
      dominant: [[33, 55, 62, 64], [33, 57, 64, 69], [40, 57, 62, 67]],
    },
    notes: [69, 74, 71, 67, 69, 76, 74, 71],
    patches: {
      keys: "glass-pluck",
      pad: "glass-pluck",
      lead: "glass-pluck",
      bass: "sub-bass",
      sub: "sub-bass",
      air: "glass-pluck",
      accent: "bell-chime",
    },
    swing: 0.01,
    drumStyle: "whitebox-crisp",
    space: { preDelayMs: 10, decaySec: 0.55, dampingHz: 5600, width: 0.96, delaySubL: 0.5, delaySubR: 0.75, delayFb: 0.12 },
  },
};

const VALID_KINDS = new Set(["burst", "breath", "hold", "groove", "intro", "build", "drop", "outro"]);

// Map legacy & new section kinds to canonical dramatic arc roles and automation targets.
const SECTION_PROFILES = {
  intro: {
    arcRole: "intro",
    cutoffStart: 0.50, cutoffEnd: 0.66,
    reverbSend: 0.40, delaySend: 0.15,
    width: 0.68,
    layers: { kick: false, snare: false, hats: false, bass: false, sub: false, pad: true, keys: true, lead: false, air: false },
    gainMult: 0.80,
  },
  build: {
    arcRole: "build",
    cutoffStart: 0.55, cutoffEnd: 1.32,
    reverbSend: 0.42, delaySend: 0.28,
    width: 0.96,
    layers: { kick: false, snare: true, hats: true, bass: true, sub: false, pad: true, keys: true, lead: true, air: true },
    gainMult: 0.92,
  },
  drop: {
    arcRole: "drop",
    cutoffStart: 1.48, cutoffEnd: 1.62,
    reverbSend: 0.46, delaySend: 0.34,
    width: 1.34,
    layers: { kick: true, snare: true, hats: true, bass: true, sub: true, pad: true, keys: true, lead: true, air: true },
    gainMult: 1.12,
  },
  burst: {
    arcRole: "drop",
    cutoffStart: 1.42, cutoffEnd: 1.56,
    reverbSend: 0.42, delaySend: 0.32,
    width: 1.28,
    layers: { kick: true, snare: true, hats: true, bass: true, sub: true, pad: true, keys: true, lead: true, air: true },
    gainMult: 1.08,
  },
  groove: {
    arcRole: "groove",
    cutoffStart: 1.05, cutoffEnd: 1.18,
    reverbSend: 0.34, delaySend: 0.24,
    width: 1.08,
    layers: { kick: true, snare: true, hats: true, bass: true, sub: true, pad: true, keys: true, lead: true, air: false },
    gainMult: 0.98,
  },
  breath: {
    arcRole: "breath",
    cutoffStart: 0.54, cutoffEnd: 0.62,
    reverbSend: 0.58, delaySend: 0.26,
    width: 1.16,
    layers: { kick: false, snare: false, hats: false, bass: false, sub: false, pad: true, keys: true, lead: true, air: true },
    gainMult: 0.78,
  },
  hold: {
    arcRole: "hold",
    cutoffStart: 0.65, cutoffEnd: 0.55,
    reverbSend: 0.52, delaySend: 0.12,
    width: 1.06,
    layers: { kick: false, snare: false, hats: false, bass: false, sub: false, pad: false, keys: true, lead: false, air: false },
    gainMult: 0.82,
  },
  outro: {
    arcRole: "outro",
    cutoffStart: 0.82, cutoffEnd: 0.44,
    reverbSend: 0.72, delaySend: 0.22,
    width: 1.14,
    layers: { kick: false, snare: false, hats: false, bass: false, sub: false, pad: true, keys: true, lead: true, air: true },
    gainMult: 0.76,
  },
};

function bounded(name, value, lo, hi) {
  if (!Number.isFinite(value) || value < lo || value > hi) throw RangeError("invalid " + name);
  return value;
}

function localFile(path) {
  if (typeof path !== "string" || !path || /^\w+:/.test(path) ||
    !statSync(resolve(path), { throwIfNoEntry: false })?.isFile())
    throw Error("expected a local audio file or known bgm preset: " + path);
  return resolve(path);
}

export function resolveMusic(plan = {}, cli = {}) {
  const film = typeof plan.bgm === "string" ? { preset: plan.bgm } : plan.bgm ?? {};
  const source = cli.bgm ?? film.preset ?? film.file;
  if (source == null || source === "none") return null;
  const preset = Object.hasOwn(presets, source) ? source : null;
  const file = preset ? null : localFile(source);
  const codedTempo = source === film.preset ? film.bpm : undefined;
  const bpm = bounded("bpm", cli["bgm-bpm"] != null ? Number(cli["bgm-bpm"]) :
    plan.bpm ?? codedTempo ?? presets[preset]?.bpm ?? 120, 40, 240);
  const gain = bounded("gain", cli["bgm-gain"] != null ? Number(cli["bgm-gain"]) : film.gain ?? 0, -60, 12);
  const energy = bounded("energy", film.energy ?? 0.55, 0, 1);
  if (film.seed != null && !Number.isSafeInteger(film.seed)) throw Error("invalid seed");
  if (film.duck != null && typeof film.duck !== "boolean") throw Error("invalid duck");
  return { preset, file, bpm, gain, energy, duck: film.duck ?? true, seed: film.seed ?? 871 };
}

// Auto-derive a dramatic emotion arc (intro -> build -> drop -> [breath] -> outro)
// when no explicit beatPlan is supplied, respecting optional hero/cut timestamps.
function autoArcBeats(duration, unit, plan = {}) {
  if (duration < 2.2) {
    return [{ t: 0, kind: "groove" }];
  }
  // Pick a hero/drop timestamp from plan.heroAt, plan.cuts, or golden proportion (~48%).
  const snap = (t) => Math.round(t / unit) * unit;
  let dropT = null;
  if (Number.isFinite(plan.heroAt) && plan.heroAt > duration * 0.28 && plan.heroAt < duration * 0.78) {
    dropT = snap(plan.heroAt);
  } else if (Array.isArray(plan.cuts) && plan.cuts.length) {
    const mid = plan.cuts.find((c) => c >= duration * 0.36 && c <= duration * 0.65);
    if (Number.isFinite(mid)) dropT = snap(mid);
  }
  if (dropT == null) dropT = snap(duration * 0.46);
  const buildT = snap(Math.max(unit, Math.min(dropT - unit * 2, duration * 0.18)));
  const raw = duration >= 10
    ? [
        { t: 0, kind: "intro" },
        { t: buildT, kind: "build" },
        { t: dropT, kind: "drop", accent: dropT },
        { t: snap(duration * 0.74), kind: "breath" },
        { t: snap(duration * 0.86), kind: "outro" },
      ]
    : duration >= 4.5
      ? [
          { t: 0, kind: "intro" },
          { t: buildT, kind: "build" },
          { t: dropT, kind: "drop", accent: dropT },
          { t: snap(duration * 0.82), kind: "outro" },
        ]
      : [
          { t: 0, kind: "intro" },
          { t: snap(duration * 0.35), kind: "drop", accent: snap(duration * 0.35) },
          { t: snap(duration * 0.80), kind: "outro" },
        ];

  return raw
    .map((b) => ({ ...b, t: Math.max(0, Math.min(duration - 0.01, b.t)) }))
    .filter((b, i, list) => b.t < duration && (!i || b.t > list[i - 1].t + 0.05));
}

function sections(duration, beats, unit, plan = {}) {
  const source = beats.length ? beats : autoArcBeats(duration, unit, plan);
  const sorted = source.map((b) => ({ ...b, start: b.start ?? b.t })).sort((a, b) => a.start - b.start);
  return sorted.map((beat, i) => {
    const { start, end = sorted[i + 1]?.start ?? duration, kind, accent } = beat;
    if (!Number.isFinite(start) || !Number.isFinite(end) || !(start >= 0 && start < end && end <= duration)
      || end > (sorted[i + 1]?.start ?? duration)) throw Error("invalid or overlapping beatPlan interval");
    if (!VALID_KINDS.has(kind)) throw Error("invalid beatPlan kind");
    const at = accent ?? (kind === "burst" || kind === "drop" ? start : null);
    if (at != null && (!Number.isFinite(at) || at < start || at >= end)) throw Error("invalid accent");
    const prof = SECTION_PROFILES[kind];
    return {
      start,
      end,
      kind,
      arcRole: prof.arcRole,
      accent: at,
      cutoffStart: beat.cutoffStart ?? prof.cutoffStart,
      cutoffEnd: beat.cutoffEnd ?? prof.cutoffEnd,
      reverbSend: beat.reverbSend ?? prof.reverbSend,
      delaySend: beat.delaySend ?? prof.delaySend,
      width: beat.width ?? prof.width,
      layers: prof.layers,
      gainMult: prof.gainMult,
    };
  });
}

// Anti-loop 8-16 bar harmonic progression generator with functional cadences.
// Never repeats a 4-chord box: builds 4 contrasting phrases (A, A', B, Cadence).
function generateProgression(presetDef, totalBars, seed) {
  const rng = createRng(seed ^ 0x243f6a88);
  const pool = presetDef.chordPool;
  const pick = (arr) => arr[Math.floor(rng() * arr.length)];
  const phraseLen = totalBars >= 12 ? 16 : 8;
  const pattern = phraseLen === 16
    ? [
        // Phrase A: establish home & forward motion
        "tonic", "mediant", "subdominant", "dominant",
        // Phrase A': deceptive turn & deeper color
        "tonic", "subdominant", "mediant", "dominant",
        // Phrase B: harmonic lift / contrast
        "subdominant", "dominant", "mediant", "subdominant",
        // Phrase C: cadence build & resolution
        "mediant", "subdominant", "dominant", "tonic",
      ]
    : [
        "tonic", "mediant", "subdominant", "dominant",
        "subdominant", "mediant", "dominant", "tonic",
      ];

  const progression = [];
  for (let bar = 0; bar < Math.max(phraseLen, totalBars + 2); bar++) {
    const role = pattern[bar % pattern.length];
    const choices = pool[role];
    // Deterministic variation on subsequent cycles so long tracks stay alive
    const cycle = Math.floor(bar / pattern.length);
    const baseChord = choices[(Math.floor(rng() * choices.length) + cycle) % choices.length];
    // Subtle upper-voice inversion shift on odd phrases for voice-leading freshness
    if (cycle > 0 && bar % 4 === 2) {
      const [b, v1, v2, v3] = baseChord;
      progression.push([b, v2, v3, v1 + 12]);
    } else {
      progression.push(baseChord);
    }
  }
  return progression;
}

// Deterministic motif generator with melodic variation (inversion, shift, octave lift).
function generateMotif(presetDef, seed) {
  const rng = createRng(seed ^ 0x85ebca6b);
  const scale = presetDef.scale;
  const motifLen = 6;
  const motif = [];
  let idx = Math.floor(rng() * 4) + 1;
  for (let i = 0; i < motifLen; i++) {
    motif.push(idx);
    const step = rng() < 0.25 ? 0 : rng() < 0.65 ? (rng() < 0.5 ? 1 : -1) : (rng() < 0.5 ? 2 : -2);
    idx = clamp(idx + step, 0, scale.length - 1);
  }
  return motif;
}

function varyMotifPitch(motif, scale, barIndex, stepIndex, chord, role) {
  const phrase = Math.floor(barIndex / 4);
  const pos = (stepIndex + (phrase % 2)) % motif.length;
  let deg = motif[pos];
  // Apply melodic transformations across phrases so repetitions evolve
  if (phrase % 4 === 1) {
    // Rhythmic / neighbor variation
    deg = clamp(deg + (stepIndex % 2 === 0 ? 1 : -1), 0, scale.length - 1);
  } else if (phrase % 4 === 2) {
    // Melodic inversion around motif pivot
    deg = clamp(2 * motif[0] - deg, 0, scale.length - 1);
  } else if (phrase % 4 === 3) {
    // Cadential lift / resolution
    deg = stepIndex === 0 ? 0 : clamp(deg + 1, 0, scale.length - 1);
  }
  let pitch = scale[deg];
  // Octave lift during drop climax for unmistakable brightness & emotional peak
  if (role === "drop" && (barIndex % 2 === 1 || stepIndex % 3 === 0) && pitch <= 72) {
    pitch += 12;
  }
  // On outro, settle warmly onto chord tones near tonic register
  if (role === "outro") {
    pitch = chord[1 + (stepIndex % (chord.length - 1))] + 12;
  }
  return clamp(pitch, 48, 84);
}

// Helper for external/sound.mjs callers to query the active chord MIDI array at time t.
export function chordAtTime(score, t) {
  if (!score?.progression?.length) return [36, 52, 59, 62];
  const unit = 60 / score.bpm;
  const bar = Math.max(0, Math.floor(t / (unit * 4)));
  return score.progression[bar % score.progression.length];
}

export function compileScore(plan, config = resolveMusic(plan)) {
  const { duration, beatPlan = [], events: foley = [], loop = false } = plan;
  if (!Number.isFinite(duration) || sample(duration) < 1) throw Error("invalid duration");
  if (!config?.preset || !Object.hasOwn(presets, config.preset)) throw Error("missing score preset");
  const { preset, bpm, energy, seed } = config;
  const unit = 60 / bpm;
  const presetDef = presets[preset];
  const { patches, scale, swing, drumStyle, space } = presetDef;

  const bars = sections(duration, beatPlan, unit, plan);
  const totalBars = Math.max(4, Math.ceil(duration / (unit * 4)));
  const progression = generateProgression(presetDef, totalBars, seed);
  const motif = generateMotif(presetDef, seed);
  const rng = createRng(seed ^ 0x9e3779b9);

  const pulses = bars.flatMap((b) => (b.accent == null ? [] : [b.accent]));
  const kinetic = preset === "kinetic-beat";
  const padPreset = preset === "aurora-pulse";
  const groovePreset = preset === "editorial-groove";
  const whiteboxPreset = preset === "whitebox-minimal";
  const whiteboxCrisp = preset === "whitebox-crisp";
  const whiteboxFamily = whiteboxPreset || whiteboxCrisp;
  const events = [];

  const chordAt = (t, isOutro = false) => {
    if (isOutro) return presetDef.chordPool.tonic[0];
    return progression[Math.max(0, Math.floor(t / unit / 4)) % progression.length];
  };

  function sectionAt(t) {
    return bars.find((b) => b.start <= t && t < b.end) ?? bars[bars.length - 1];
  }

  function sectionProgress(b, t) {
    return clamp((t - b.start) / Math.max(1e-6, b.end - b.start), 0, 1);
  }

  function note(track, patch, t, pitch, gain, length, {
    pan = 0,
    accent = false,
    velocity = 0.78,
    cutoffMult = 1,
    reverbSend = undefined,
    delaySend = undefined,
    widthMult = 1,
    direction = "up",
  } = {}) {
    if (t < 0 || sample(t) >= sample(duration)) return;
    const touch = foley.some((e) => Math.abs(e.t - t) < 0.04);
    if ((track === "hats" || track === "sand") && touch) return;
    if (!accent && pulses.some((a) => Math.abs(a - t) < 0.04) && track === "kick") return;
    if (track === "kick" && foley.some((e) => ["bump", "release", "sub-impact"].includes(e.type) && Math.abs(e.t - t) < 0.1)) {
      gain *= 0.48;
    }
    events.push({
      track,
      patch,
      sample: sample(t),
      pitch,
      gain: gain * (touch ? 0.85 : 1),
      length: Math.max(120, sample(length)),
      pan,
      accent,
      velocity,
      cutoffMult,
      reverbSend,
      delaySend,
      widthMult,
      direction,
    });
  }

  // Track which section accents should carve out a pre-drop vacuum silence window.
  const dropWindows = [];
  for (let i = 0; i < bars.length; i++) {
    const b = bars[i];
    const prev = i > 0 ? bars[i - 1] : null;
    if (b.accent != null) {
      const isTrueDrop = b.kind === "drop" || b.kind === "burst";
      // Vacuum cut before a dramatic drop: half to full beat before accent.
      if (isTrueDrop && prev && (prev.kind === "build" || b.accent > b.start)) {
        const vacStart = b.accent > b.start ? b.start : Math.max(prev.start, b.accent - unit * 0.65);
        dropWindows.push({ start: vacStart, accent: b.accent });
      }

      // Transition riser leading into drop (placed during preceding build, ending cleanly at vacuum start!)
      if (!whiteboxFamily && prev && prev.kind === "build" && isTrueDrop && b.accent - prev.start >= unit * 1.5) {
        const riserEnd = Math.max(prev.start + unit * 0.5, b.accent - unit * 0.55);
        const riserLen = Math.min(unit * 4.5, riserEnd - prev.start);
        const riserStart = riserEnd - riserLen;
        if (riserLen >= unit * 0.75) {
          const ch = chordAt(b.accent);
          note("fx", "noise-sweep", riserStart, ch[2], 0.16 + 0.05 * energy, riserLen, {
            pan: 0, velocity: 0.92, reverbSend: 0.65, delaySend: 0.25, direction: "up",
          });
        }
      }

      // Accented hero hit on drop/burst downbeat
      if (whiteboxCrisp) {
        const ch = chordAt(b.accent);
        note("kick", "kick", b.accent, 36, 0.17, 0.13, { pan: 0, accent: true, velocity: 0.76, reverbSend: 0.01, delaySend: 0 });
        note("rim", "rim", b.accent, ch[2] + 12, 0.095, 0.055, { pan: 0.08, accent: true, velocity: 0.82, reverbSend: 0.05, delaySend: 0.06 });
        note("keys", patches.accent, b.accent, ch[3] + 12, 0.048, unit * 0.42, {
          pan: -0.14, accent: true, velocity: 0.68, cutoffMult: 1.05, reverbSend: 0.14, delaySend: 0.1,
        });
      } else if (whiteboxPreset) {
        const ch = chordAt(b.accent);
        note("kick", "kick", b.accent, 36, 0.16, 0.28, { pan: 0, accent: true, velocity: 0.74, reverbSend: 0.04 });
        if (b.kind === "drop") {
          note("sub", "sub-impact", b.accent, ch[0], 0.12, 0.65, { pan: 0, accent: true, velocity: 0.72, reverbSend: 0.25 });
        }
        note("keys", patches.accent, b.accent, ch[3], 0.068, unit * 2.0, {
          pan: 0.12, accent: true, velocity: 0.74, cutoffMult: 0.92, reverbSend: 0.52, delaySend: 0.22,
        });
      } else {
        note("kick", "kick", b.accent, 36, 0.34, 0.30, { pan: 0, accent: true, velocity: 1.0 });
        if (b.kind === "drop") {
          // Weighted sub-impact & air downlifter on dramatic drop!
          const ch = chordAt(b.accent);
          note("sub", "sub-impact", b.accent, ch[0], 0.24, 0.72, { pan: 0, accent: true, velocity: 1.0, reverbSend: 0.35 });
          note("fx", "noise-sweep", b.accent, ch[3], 0.11 + 0.04 * energy, Math.min(unit * 2.5, b.end - b.accent), {
            pan: 0, accent: true, velocity: 0.85, reverbSend: 0.58, direction: "down",
          });
          note("keys", patches.accent, b.accent, ch[3] + 12, 0.11, unit * 2.2, {
            pan: 0.18, accent: true, velocity: 0.95, cutoffMult: 1.65, reverbSend: 0.62, delaySend: 0.42,
          });
        } else {
          note("keys", patches.keys, b.accent, chordAt(b.start)[3], 0.10, unit * 1.4, {
            pan: 0.14, accent: true, velocity: 0.92, cutoffMult: 1.4, reverbSend: b.reverbSend,
          });
        }
      }
    }

    // Backward-compatible clean-pluck breath-to-burst bridge tone (preserves gap without silence).
    if (preset === "clean-pluck" && b.kind === "breath" && b.end - b.start >= unit) {
      const start = b.end - unit;
      note("sustain", "sustain", start, chordAt(start)[1], 0.014, unit + 0.38, {
        pan: 0, velocity: 0.65, cutoffMult: 0.72, reverbSend: 0.12, delaySend: 0,
      });
    }

    // Hold section: ONLY keys track events (preserves music.test.mjs invariant).
    if (b.kind === "hold") {
      if (whiteboxCrisp) {
        const ch = chordAt(b.start);
        note("keys", patches.keys, b.start, ch[2], 0.055, Math.min(unit * 0.32, b.end - b.start), {
          pan: 0, velocity: 0.68, cutoffMult: 0.92, reverbSend: 0.1, delaySend: 0.06,
        });
      } else {
        chordAt(b.start).slice(1).forEach((key, idx) => {
          note("keys", patches.keys, b.start, key, 0.072, b.end - b.start + 0.22, {
            pan: (idx - 1) * 0.28, velocity: 0.72, cutoffMult: 0.78, reverbSend: b.reverbSend, delaySend: 0.1,
          });
        });
      }
    }

    // Outro resolution: resolve gracefully to tonic chord with blooming air & natural reverb tail.
    if (b.kind === "outro") {
      const ch = chordAt(b.start, true);
      const len = Math.max(unit * 1.5, b.end - b.start - 0.15);
      if (whiteboxCrisp) {
        // Crisp dry outro: single tight low point + tactile woodblock tick + short clear bell dot, zero soft pad tail.
        note("kick", "kick", b.start, 36, 0.12, 0.12, { pan: 0, velocity: 0.68, reverbSend: 0.01, delaySend: 0 });
        note("rim", "rim", b.start + unit * 0.5, ch[2] + 12, 0.068, 0.05, { pan: 0.18, velocity: 0.72, reverbSend: 0.06, delaySend: 0.06 });
        note("keys", patches.accent, b.start, ch[3], 0.048, Math.min(unit * 0.48, len), {
          pan: -0.12, velocity: 0.66, cutoffMult: 0.96, reverbSend: 0.16, delaySend: 0.08,
        });
      } else {
        ch.slice(1).forEach((key, idx) => {
          note("pad", patches.pad, b.start, key, 0.068, len * 0.85, {
            pan: (idx - 1) * 0.36, velocity: 0.66, cutoffMult: 0.75, reverbSend: 0.78, delaySend: 0.18,
          });
        });
        note("air", patches.air, b.start, ch[2] + 12, 0.052, len * 0.9, {
          pan: 0, velocity: 0.6, cutoffMult: 0.9, reverbSend: 0.85,
        });
        note("keys", patches.accent, b.start + unit * 0.5, ch[3] + 12, 0.065, Math.min(unit * 2.5, len), {
          pan: 0.22, velocity: 0.68, cutoffMult: 0.95, reverbSend: 0.76, delaySend: 0.38,
        });
      }
    }
  }

  // Step grid sequencer (16th-note resolution with swing, humanization & arc automation)
  const remainder = duration - Math.floor(duration / unit + 1e-9) * unit;
  const stepDur = unit / 4;

  for (let k = 0; k * stepDur < duration; k++) {
    const tGrid = k * stepDur;
    const step = k % 16;
    const barIdx = Math.floor(k / 16);
    const b = sectionAt(tGrid);
    if (!b || b.kind === "hold" || b.kind === "outro") continue;
    if (b.kind === "burst" && b.end - b.start < unit) continue;

    // Respect pre-accent / pre-drop silence vacuum!
    if (b.accent != null && tGrid >= b.start && tGrid < b.accent) continue;
    if (dropWindows.some((w) => tGrid >= w.start && tGrid < w.accent)) continue;

    const u = sectionProgress(b, tGrid);
    const role = b.arcRole;
    const cutoffMult = lerp(b.cutoffStart, b.cutoffEnd, u) * (0.78 + 0.44 * energy);
    const revSend = b.reverbSend;
    const delSend = b.delaySend;
    const gMult = b.gainMult;
    const layers = b.layers;
    const [bassPitch, ...chordUpper] = chordAt(tGrid);

    const spaceBeforePulse = pulses.some((a) => a > tGrid && a - tGrid <= unit * 0.5);
    const tailLoop = loop && tGrid >= duration - Math.max(0, remainder);
    const reserved = preset === "clean-pluck" && b.kind === "burst" && spaceBeforePulse;

    // Deterministic swing + micro-humanization (kick stays strictly on-grid!)
    const swingOffset = (step % 2 === 1 ? swing * stepDur : 0);
    const micro = (rng() - 0.5) * 0.007;
    const tHuman = Math.max(0, tGrid + swingOffset + micro);
    const velHuman = 0.86 + rng() * 0.22;

    // 1. Harmonic Pads & Keys (whitebox-crisp strips soft sustained pads & air completely for clean open air)
    if (!reserved && step === 0 && !whiteboxCrisp) {
      // Sustained analog pad on bar downbeat (wide, warm foundation, smooth overlap into next section)
      if (layers.pad && !(preset === "clean-pluck" && b.kind === "breath")) {
        const padLen = Math.min(unit * 4.1, b.end - tGrid + (role === "breath" ? 0.45 : 0.12));
        if (padLen > 0.15) {
          const padGain = (whiteboxPreset ? 0.044 : 0.056) * gMult;
          const padCut = cutoffMult * (whiteboxPreset ? 0.72 : role === "intro" ? 0.75 : 1.0);
          chordUpper.forEach((key, idx) => {
            note("pad", patches.pad, tGrid + idx * 0.008, key, padGain, padLen, {
              pan: (idx - 1) * (whiteboxPreset ? 0.32 : 0.42),
              velocity: (whiteboxPreset ? 0.66 : role === "drop" ? 0.88 : role === "intro" ? 0.58 : 0.72) * velHuman,
              cutoffMult: padCut,
              reverbSend: clamp(revSend + 0.14, 0, 1),
              delaySend: delSend * (whiteboxPreset ? 0.2 : 0.4),
              widthMult: b.width,
            });
          });
        }
      }
      // Air atmosphere layer enters in build (second half), drop, breath
      if (layers.air && (role === "drop" || role === "breath" || (role === "build" && u > 0.45)) && !(preset === "clean-pluck" && b.kind === "breath")) {
        const airLen = Math.min(unit * 3.9, b.end - tGrid);
        if (airLen > 0.25) {
          note("air", patches.air, tGrid, chordUpper[2] + (whiteboxPreset ? 0 : 12),
            (whiteboxPreset ? 0.032 : role === "drop" ? 0.068 : 0.048) * gMult, airLen, {
              pan: 0,
              velocity: whiteboxPreset ? 0.58 : role === "drop" ? 0.88 : 0.65,
              cutoffMult: whiteboxPreset ? cutoffMult * 0.76 : cutoffMult,
              reverbSend: clamp(revSend + 0.22, 0, 1),
              widthMult: b.width,
            });
        }
      }
    }

    // Electric piano / keys chord comping
    if (whiteboxCrisp) {
      if (!reserved && layers.keys && step === 0 && (role === "drop" || barIdx % 2 === 0)) {
        const keyPitch = chordUpper[barIdx % chordUpper.length];
        note("keys", patches.keys, tGrid, keyPitch, 0.052 * gMult, unit * 0.22, {
          pan: barIdx % 2 === 0 ? -0.14 : 0.14,
          velocity: 0.72 * velHuman,
          cutoffMult: cutoffMult * 0.95,
          reverbSend: 0.08,
          delaySend: 0.08,
          widthMult: b.width,
        });
      }
    } else {
      const keysTrigger = whiteboxPreset
        ? step === 0
        : step === 0 || (groovePreset && step === 10) || (role === "drop" && step === 10 && !padPreset);
      if (!reserved && layers.keys && keysTrigger) {
        const chordLen = (padPreset ? 3.8 : whiteboxPreset ? 3.4 : groovePreset ? 1.55 : role === "intro" ? 3.2 : 2.5) * unit;
        const keyGain = (whiteboxPreset ? 0.052 : preset === "clean-pluck" && b.kind === "breath" ? 0.052 : 0.078) * gMult;
        chordUpper.forEach((key, idx) => {
          note("keys", patches.keys, tGrid + 0.009 * idx, key, keyGain, chordLen, {
            pan: (idx - 1) * (whiteboxPreset ? 0.24 : 0.31),
            velocity: (step === 0 ? (whiteboxPreset ? 0.68 : 0.84) : 0.64) * velHuman * (role === "intro" ? 0.72 : 1.0),
            cutoffMult: whiteboxPreset ? cutoffMult * 0.74 : cutoffMult,
            reverbSend: preset === "clean-pluck" && b.kind === "breath" ? 0.18 : revSend,
            delaySend: delSend * (whiteboxPreset ? 0.32 : 0.6),
            widthMult: b.width,
          });
        });
      }
    }

    if (tailLoop || spaceBeforePulse) continue;

    // 2. Kick Drum (strictly on grid for zero drift!)
    const allowKick = layers.kick || (kinetic && b.kind === "breath");
    if (whiteboxCrisp) {
      // Ultra-short, clean low-frequency point pulse with generous open air between beats.
      const crispKick = role === "intro"
        ? step === 0 && barIdx % 2 === 0
        : role === "build" || role === "groove"
          ? step === 0
          : role === "drop"
            ? step === 0 || (energy > 0.32 && step === 10)
            : false;
      if (crispKick) {
        note("kick", "kick", tGrid, 36, (0.13 + 0.04 * energy) * gMult, 0.12, {
          pan: 0,
          velocity: step === 0 ? 0.74 : 0.62,
          reverbSend: 0.01,
          delaySend: 0,
        });
      }
    } else if (whiteboxPreset) {
      // Sparse, understated warm pulse on bar downbeats during active beats only.
      if (allowKick && step === 0) {
        note("kick", "kick", tGrid, 36, (0.12 + 0.04 * energy) * gMult, 0.26, {
          pan: 0,
          velocity: 0.72,
          reverbSend: 0.04,
        });
      }
    } else if (allowKick && !padPreset) {
      const kickStep = kinetic
        ? step % 4 === 0
        : drumStyle === "cinematic"
          ? step === 0 || step === 10 || (role === "drop" && step === 6)
          : drumStyle === "minimal"
            ? step === 0 || step === 10
            : step % 8 === 0 || (role === "drop" && step === 10);
      if (kickStep) {
        note("kick", "kick", tGrid, 36, (0.24 + 0.08 * energy) * gMult, 0.26, {
          pan: 0,
          velocity: step === 0 ? 1.0 : 0.86,
          reverbSend: 0.02,
        });
      }
    } else if (padPreset && role === "drop" && step === 0) {
      // Deep gentle pulse kick on bar downbeats during aurora-pulse drop
      note("kick", "kick", tGrid, 36, 0.19 * gMult, 0.30, { pan: 0, velocity: 0.82, reverbSend: 0.06 });
    }

    // 3. Snare / Clap / Build Roll (or dry tactile micro-woodblock/switch clicks for whitebox-crisp)
    if (whiteboxCrisp) {
      const tickHit = role === "intro"
        ? step === 8
        : role === "breath"
          ? step === 8 && barIdx % 2 === 0
          : role === "drop"
            ? step === 4 || step === 12 || (energy > 0.35 && step === 14)
            : step === 4 || step === 12;
      if (tickHit) {
        const tickGain = (role === "intro" ? 0.055 : role === "breath" ? 0.045 : role === "drop" ? 0.08 : 0.07) * gMult;
        const tickPitch = step === 12 ? chordUpper[2] + 12 : chordUpper[1] + 12;
        note("rim", "rim", tGrid, tickPitch, tickGain, 0.055, {
          pan: step === 4 ? -0.22 : step === 12 ? 0.22 : 0.08,
          velocity: (step === 12 ? 0.82 : 0.72) * velHuman,
          reverbSend: 0.05,
          delaySend: 0.07,
        });
      }
    } else if (layers.snare && !padPreset && !whiteboxFamily) {
      const isBuild = role === "build";
      if (isBuild) {
        // Accelerating snare/rim tension roll across build
        const rollMask = u > 0.72 ? step % 2 === 0 : u > 0.38 ? step % 4 === 0 : step % 8 === 4;
        if (rollMask) {
          const buildVel = lerp(0.35, 0.96, u);
          note("snare", drumStyle === "precision" ? "rim" : "snare", tGrid + swingOffset * 0.5, 62,
            0.095 * buildVel * gMult, 0.14, {
              pan: (step % 4 === 0 ? -0.1 : 0.1),
              velocity: buildVel,
              cutoffMult: lerp(0.6, 1.5, u),
              reverbSend: revSend * 0.8,
            });
        }
      } else if (step === 4 || step === 12) {
        const useClap = drumStyle === "kinetic" || (role === "drop" && barIdx % 2 === 1);
        note("snare", useClap ? "clap" : "snare", tGrid, 60, (0.145 + 0.04 * energy) * gMult, 0.18, {
          pan: step === 4 ? -0.06 : 0.06,
          velocity: (step === 12 ? 0.94 : 0.82) * velHuman,
          cutoffMult,
          reverbSend: revSend * 0.85,
          delaySend: useClap ? delSend * 0.45 : 0.08,
        });
      }
    }

    // 4. Hi-hats & Percussion (velocity-humanized with open/closed contrast)
    if (layers.hats && !padPreset && !whiteboxFamily && energy > 0.25) {
      const isBuild = role === "build";
      const dense = role === "drop" || (isBuild && u > 0.55) || drumStyle === "precision";
      const hitHat = dense ? step % 2 === 0 || (step === 15 && rng() < 0.55) : step % 4 === 2;
      if (hitHat) {
        const openHat = (role === "drop" && step === 14) || (kinetic && step === 10);
        const accentStep = step % 4 === 2;
        const hatVel = (accentStep ? 0.88 : 0.48) * velHuman * (isBuild ? lerp(0.55, 1.0, u) : 1);
        note("hats", openHat ? "hat-open" : "hat-closed", tHuman, 0,
          (openHat ? 0.075 : 0.058) * (0.65 + 0.55 * energy) * gMult,
          openHat ? 0.24 : 0.07, {
            pan: step % 4 === 2 ? 0.24 : -0.22,
            velocity: hatVel,
            cutoffMult,
            reverbSend: revSend * 0.4,
            delaySend: accentStep ? delSend * 0.25 : 0,
          });
      }
      // Subtle rim / wood perc accent
      if ((groovePreset || drumStyle === "atelier" || drumStyle === "minimal") && (step === 6 || step === 14)) {
        note("rim", "rim", tHuman, chordUpper[1], 0.068 * gMult, 0.10, {
          pan: step === 6 ? -0.34 : 0.34,
          velocity: 0.72 * velHuman,
          reverbSend: revSend * 0.65,
          delaySend: delSend * 0.75,
        });
      }
    }

    // 5. Bass & Sub-Bass (layered sub foundation + sculpted synth bass)
    if (layers.bass) {
      const bassHit = whiteboxFamily
        ? step === 0
        : kinetic
          ? step % 4 === 2
          : groovePreset || drumStyle === "atelier"
            ? [0, 6, 10, 15].includes(step)
            : role === "build"
              ? step % 4 === 0
              : [0, 8].includes(step) || (role === "drop" && step === 13);
      if (bassHit) {
        const bassLen = unit * (whiteboxCrisp ? 0.26 : whiteboxPreset ? 3.2 : kinetic ? 0.52 : role === "build" ? 0.45 : 1.15);
        note("bass", patches.bass, tGrid + (whiteboxCrisp ? 0 : 0.008), bassPitch,
          (whiteboxCrisp ? 0.115 : whiteboxPreset ? 0.11 : 0.165) * gMult, bassLen, {
            pan: 0,
            velocity: (step === 0 ? (whiteboxFamily ? 0.76 : 0.95) : 0.78) * velHuman,
            cutoffMult: whiteboxCrisp ? 0.92 : whiteboxPreset ? 0.85 : role === "build" ? lerp(0.55, 1.35, u) : cutoffMult,
            reverbSend: whiteboxCrisp ? 0 : 0.03,
            delaySend: 0,
          });
      }
    }
    if (layers.sub && step === 0 && !whiteboxFamily) {
      // Deep clean mono sub root sustaining under drop / groove
      note("sub", patches.sub, tGrid, bassPitch, 0.185 * gMult, Math.min(unit * 3.6, b.end - tGrid), {
        pan: 0,
        velocity: role === "drop" ? 0.96 : 0.78,
        cutoffMult: 1.0,
        reverbSend: 0,
        delaySend: 0,
      });
    }

    // 6. Melodic Motif & Variation Lead / Pluck
    if (layers.lead) {
      const pattern = whiteboxCrisp
        ? (role === "drop" && energy > 0.35 ? [6, 14] : [6])
        : whiteboxPreset
          ? (role === "drop" && energy > 0.35 ? [0, 10] : [0])
          : padPreset
            ? [2, 12]
            : groovePreset
              ? [2, 7, 11]
              : kinetic
                ? [1, 6, 11, 14]
                : role === "build"
                  ? [0, 4, 8, 12, 14]
                  : [0, 3, 6, 10, 14];
      const patIdx = pattern.indexOf(step);
      const allowStep = patIdx >= 0
        && (whiteboxCrisp
          ? b.kind !== "breath"
          : whiteboxPreset
            ? b.kind !== "breath" || barIdx % 2 === 0
            : (energy > 0.55 || step !== 14) && !(b.kind === "breath" && (step === 3 || step === 11)));
      if (allowStep) {
        const pitch = varyMotifPitch(motif, scale, barIdx, patIdx, [bassPitch, ...chordUpper], whiteboxFamily ? "breath" : role);
        const leadLen = (whiteboxCrisp ? 0.18 : whiteboxPreset ? 2.2 : padPreset ? 2.4 : kinetic ? 0.42 : role === "drop" ? 1.05 : 0.88) * unit;
        const leadGain = whiteboxCrisp
          ? (0.052 + 0.02 * energy) * gMult
          : whiteboxPreset
            ? (0.048 + 0.02 * energy) * (b.kind === "breath" ? 0.7 : 1.0) * gMult
            : (0.115 + 0.045 * energy) * (b.kind === "breath" ? 0.72 : 1.0) * gMult;
        note("pluck", patches.lead, whiteboxCrisp ? tGrid : tHuman, pitch, leadGain, leadLen, {
          pan: patIdx % 2 === 0 ? -0.22 : 0.24,
          velocity: (whiteboxCrisp ? 0.74 : whiteboxPreset ? 0.66 : patIdx === 0 ? 0.94 : 0.72) * velHuman * (role === "drop" ? 1.04 : 0.9),
          cutoffMult: whiteboxCrisp ? cutoffMult * 1.02 : whiteboxPreset ? cutoffMult * 0.78 : cutoffMult,
          reverbSend: whiteboxCrisp ? 0.1 : preset === "clean-pluck" && b.kind === "breath" ? 0.16 : clamp(revSend + 0.05, 0, 1),
          delaySend: whiteboxCrisp ? 0.1 : whiteboxPreset ? delSend * 0.55 : delSend,
          widthMult: b.width,
        });
      }
    }
  }

  // Carry a common tone over a partial final beat in loop mode.
  if (loop && duration > unit) {
    note("keys", patches.keys, duration - 0.54 * unit, progression[0][1],
      whiteboxCrisp ? 0.048 : 0.088, (whiteboxCrisp ? 0.35 : 1.32) * unit, {
        pan: -0.12, velocity: 0.72, cutoffMult: 0.9, reverbSend: whiteboxCrisp ? 0.12 : 0.35,
      });
  }

  events.sort((a, b) => a.sample - b.sample);
  return {
    version: 2,
    ...config,
    frames: sample(duration),
    loop,
    remainder,
    sections: bars,
    progression,
    space,
    events,
  };
}

export function renderMusic(score) {
  const { frames, loop, sections: bars = [], space = {}, bpm, seed } = score;
  const stereo = () => new Float32Array(frames * 2);

  // Separate buses for clean kick-to-bass/body sidechain & spatial send routing
  const kick = stereo();
  const bass = stereo();
  const body = stereo();
  const reverbSend = stereo();
  const delaySend = stereo();

  const ctx = { frames, loop, seed: seed ?? 871 };
  const trackPeaks = {};

  for (const e of score.events) {
    const dryTarget = e.track === "kick" ? kick : (e.track === "bass" || e.track === "sub") ? bass : body;
    renderVoice({ dry: dryTarget, reverb: reverbSend, delay: delaySend, kick }, e, ctx);
    // Approximate per-track peak tracking by event gain * velocity (refined below by actual bus peaks)
    trackPeaks[e.track] = Math.max(trackPeaks[e.track] ?? 0, e.gain * (e.velocity ?? 0.8));
  }

  // Render algorithmic 8-line Hadamard FDN reverb + BPM-synced stereo delay returns
  const spaceWet = renderSpaceReturns({
    reverbSend,
    delaySend,
    frames,
    loop,
    reverbConfig: {
      preDelayMs: space.preDelayMs ?? 18,
      decaySec: space.decaySec ?? 1.7,
      dampingHz: space.dampingHz ?? 4800,
      width: space.width ?? 1.1,
      seed: seed ?? 871,
    },
    delayConfig: {
      bpm: bpm ?? 114,
      subdivisionL: space.delaySubL ?? 0.75,
      subdivisionR: space.delaySubR ?? 0.5,
      feedback: space.delayFb ?? 0.35,
      lowpassHz: 3000,
      highpassHz: 240,
    },
  });

  // Sidechain bass & body cleanly against kick, sum into final pcm (reusing `body` in place)
  const pcm = body;
  const up = Math.exp(-1 / (rate * 0.002));
  const down = Math.exp(-1 / (rate * 0.115));
  let env = 0;
  let peak = 0;
  let maxReduction = 0;
  let kickPeak = 0, bassPeak = 0, bodyPeak = 0, wetPeak = 0;

  const preRoll = loop ? Math.min(frames, rate * 2) : 0;
  for (let i = -preRoll; i < frames; i++) {
    const fi = loop ? ((i % frames) + frames) % frames : i;
    const j = fi * 2;
    const key = Math.max(Math.abs(kick[j]), Math.abs(kick[j + 1]));
    env = key + (env - key) * (key > env ? up : down);
    if (i < 0) continue;

    const reduction = Math.min(5.5, Math.max(0, 0.78 * (20 * Math.log10(env + 1e-8) + 20)));
    if (reduction > maxReduction) maxReduction = reduction;
    const bassDuck = db(-reduction);
    const bodyDuck = db(-reduction * 0.42);

    for (let ch = 0; ch < 2; ch++) {
      const k = j + ch;
      const kv = kick[k];
      const bv = bass[k];
      const mv = body[k];
      const wv = spaceWet[k];
      if (Math.abs(kv) > kickPeak) kickPeak = Math.abs(kv);
      if (Math.abs(bv) > bassPeak) bassPeak = Math.abs(bv);
      if (Math.abs(mv) > bodyPeak) bodyPeak = Math.abs(mv);
      if (Math.abs(wv) > wetPeak) wetPeak = Math.abs(wv);
      const sum = kv + bv * bassDuck + mv * bodyDuck + wv;
      pcm[k] = sum;
      if (Math.abs(sum) > peak) peak = Math.abs(sum);
    }
  }
  if (!Number.isFinite(peak)) throw Error("non-finite score");

  // Smooth section-based stereo width curve for M/S master bus
  const widthAt = bars.length
    ? (t) => {
        for (let i = 0; i < bars.length; i++) {
          const b = bars[i];
          if (t >= b.start && t < b.end) {
            const next = bars[i + 1];
            const rem = b.end - t;
            if (next && rem < 0.35) {
              return lerp(b.width, next.width, cosineFade(1 - rem / 0.35));
            }
            return b.width;
          }
        }
        return bars[bars.length - 1].width;
      }
    : null;

  // Master glue bus: <140 Hz monoizer, dynamic M/S width, glue compression, air shelf, soft clip
  processMasterBus(pcm, {
    loop,
    widthAt,
    monoCutoffHz: 140,
    highShelfDb: 1.15,
    highShelfHz: 7600,
    glueThresholdDb: -13.5,
    glueRatio: 2.3,
    drive: 1.12,
  });

  const busPeaks = {
    kick: kickPeak,
    bass: bassPeak,
    harmonics: bodyPeak,
    space: wetPeak,
    ...trackPeaks,
  };
  const reverbCurve = bars.map((b) => ({
    t: Number(b.start.toFixed(3)),
    kind: b.kind,
    reverbSend: Number((b.reverbSend ?? 0).toFixed(2)),
    delaySend: Number((b.delaySend ?? 0).toFixed(2)),
    width: Number((b.width ?? 1).toFixed(2)),
  }));
  const arc = analyzeAudioArc(pcm, bars, busPeaks, reverbCurve);

  return { pcm, maxReduction, seam: seam(pcm), arc };
}

export function seam(pcm) {
  const n = pcm.length / 2;
  return [0, 1].map((channel) => {
    const x = (i) => pcm[2 * i + channel];
    const diffs = [];
    for (let i = 1; i < Math.min(2400, n); i++)
      diffs.push(Math.abs(x(i) - x(i - 1)), Math.abs(x(n - i) - x(n - i - 1)));
    const p99 = diffs.sort((a, b) => a - b)[Math.floor(0.99 * diffs.length)] ?? 0;
    const jump = Math.abs(x(0) - x(n - 1));
    const gap = n > 960 && pcm.subarray(-480).every((v) => !v) && pcm.subarray(-1920, -480).some((v) => v);
    return { jump, p99, gap, pass: !gap && jump <= Math.max(0.005, 1.5 * p99) };
  });
}

const raw = ["-f", "f32le", "-ar", "48000", "-ac", "2"];
function ffmpeg(args, pcm) {
  const cmdArgs = ["-nostdin", "-hide_banner", "-nostats", ...args];
  const result = spawnSync("ffmpeg", cmdArgs, {
    input: pcm && Buffer.from(pcm.buffer, pcm.byteOffset, pcm.byteLength),
    maxBuffer: 512 * 1024 * 1024,
    timeout: 120_000,
    killSignal: "SIGKILL",
  });
  const stderrTail = result.stderr ? result.stderr.toString().slice(-900) : "";
  if (result.error?.code === "ETIMEDOUT" || result.signal) {
    throw Error(
      `ffmpeg audio timed out (${result.error?.code ?? result.signal}): ffmpeg ${cmdArgs.join(" ")}\n${stderrTail}`,
    );
  }
  if (result.error) throw result.error;
  if (result.status) throw Error("ffmpeg audio: " + stderrTail);
  return { log: result.stderr.toString(), bytes: result.stdout };
}

export function measureAudio(file) {
  return measure(["-i", file]);
}

function measure(input, pcm) {
  const { log } = ffmpeg([...input, "-map", "0:a:0", "-af",
    "ebur128=peak=true:framelog=verbose", "-f", "null", "-"], pcm);
  const lufs = Number(log.match(/I:\s+([-\d.]+) LUFS/)?.[1]);
  const truePeak = Number(log.match(/Peak:\s+([-\d.]+) dBFS/)?.[1]);
  if (!Number.isFinite(lufs)) throw Error("unreadable loudness report");
  return { lufs, truePeak: Number.isFinite(truePeak) ? truePeak : null };
}

function decode(file, frames, repeat, warnings) {
  const { bytes } = ffmpeg(["-v", "error", "-i", localFile(file), "-map", "0:a:0",
    "-t", String(frames / rate), ...raw, "pipe:1"]);
  if (!bytes.length) throw Error("no audio in " + file);
  const input = new Float32Array(bytes.buffer, bytes.byteOffset, bytes.length / 4);
  const pcm = new Float32Array(frames * 2);
  pcm.set(input.subarray(0, pcm.length));
  if (input.length < pcm.length) {
    if (repeat) {
      for (let i = input.length; i < pcm.length; i++) pcm[i] = pcm[i - input.length];
      warnings.push("Short music repeated with 10 ms edge fades");
    } else warnings.push("Short audio padded with silence: " + file);
  }
  if (repeat) {
    for (let i = 0; i < frames; i++) {
      const local = i % (input.length / 2);
      const k = fade(Math.min(local, input.length / 2 - local - 1, frames - i - 1) / 480);
      pcm[i * 2] *= k;
      pcm[i * 2 + 1] *= k;
    }
  }
  return pcm;
}

function normalize(pcm, frames, out, pure) {
  if (pure) {
    const dir = mkdtempSync(join(tmpdir(), "oil-audio-pure-"));
    const tmpFile = join(dir, "input.f32");
    try {
      writeFileSync(tmpFile, Buffer.from(pcm.buffer, pcm.byteOffset, pcm.byteLength));
      const input = [...raw, "-i", tmpFile];
      const { truePeak } = measure(input);
      const gainDb = truePeak == null ? 0 : -11 - truePeak;
      ffmpeg(["-y", ...input, "-af", "volume=" + gainDb + "dB", "-c:a", "pcm_f32le", out]);
      return { mode: truePeak == null || frames < 0.4 * rate ? "short-or-silent" : "linear-peak",
        truePeak, gainDb };
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
  const fixed = "loudnorm=I=-16:TP=-2.0:LRA=11:print_format=json";
  const run = (filter, sink) => {
    const { log } = ffmpeg(["-y", ...raw, "-i", "pipe:0", "-af",
      filter + ",aresample=48000,apad,atrim=end_sample=" + frames, ...sink], pcm);
    const stats = log.match(/\{\s*"input_i"[^}]*\}/)?.[0];
    if (!stats) throw Error("missing loudnorm report");
    return JSON.parse(stats);
  };
  const first = run(fixed, ["-f", "null", "-"]);
  const keys = ["input_i", "input_tp", "input_lra", "input_thresh", "target_offset"];
  if (!keys.every((k) => Number.isFinite(Number(first[k])))) {
    const g = Math.min(0, -2 - Number(first.input_tp));
    ffmpeg(["-y", ...raw, "-i", "pipe:0", "-af", "volume=" + (Number.isFinite(g) ? g : 0) + "dB",
      "-c:a", "pcm_f32le", out], pcm);
    return { first, mode: "short-or-silent" };
  }
  const filter = fixed + ":linear=true:measured_I=" + first.input_i + ":measured_TP=" + first.input_tp
    + ":measured_LRA=" + first.input_lra + ":measured_thresh=" + first.input_thresh + ":offset=" + first.target_offset;
  const second = run(filter, ["-c:a", "pcm_f32le", out]);
  return { first, second, mode: second.normalization_type };
}

// Mid-priority multiband ducking + RMS key follower.
// Preserves low-end warmth & high air while carving mid presence (200 Hz - 4.5 kHz)
// for voice and SFX, avoiding pumping. Transparent bit-exact bypass when keys are silent.
export function combine({ voice, foley, kit, music, duckVoice, duckMusic, loop }) {
  const frames = foley.length / 2;
  for (const bus of [voice, kit, music])
    if (bus && bus.length !== foley.length) throw Error("PCM length mismatch");
  let v = 0, f = 0, voiceReduction = 0, effectReduction = 0;
  const pcm = new Float32Array(foley.length);
  const envelope = (a, b, attack, release) => b + (a - b) * Math.exp(-1 / (rate * (b > a ? attack : release)));
  const power = (bus, j) => (bus ? (bus[j] ** 2 + bus[j + 1] ** 2) * 0.5 : 0);

  // Complementary mid-band extractors (low < 190 Hz, high > 4.5 kHz, mid = x - low - high)
  const lowL = biquad("low", 190, 0.707);
  const lowR = biquad("low", 190, 0.707);
  const hiL = biquad("high", 4500, 0.707);
  const hiR = biquad("high", 4500, 0.707);

  for (let i = loop ? -rate * 2 : 0; i < frames; i++) {
    const j = ((i % frames + frames) % frames) * 2;
    v = envelope(v, power(voice, j), 0.008, 0.26);
    const speech = Math.min(6, Math.sqrt(v) * 75);
    const fx = duckVoice ? db(-speech) : 1;
    // Kit cues have already been ducked against their own onset and body.
    const left = foley[j] * fx + (kit?.[j] ?? 0);
    const right = foley[j + 1] * fx + (kit?.[j + 1] ?? 0);
    f = envelope(f, (left * left + right * right) / 2, 0.004, 0.12);

    const mL = music ? music[j] : 0;
    const mR = music ? music[j + 1] : 0;
    const mLowL = music ? lowL(mL) : 0;
    const mLowR = music ? lowR(mR) : 0;
    const mHiL = music ? hiL(mL) : 0;
    const mHiR = music ? hiR(mR) : 0;

    if (i < 0) continue;

    const impact = Math.min(2.5, Math.sqrt(f) * 36);
    voiceReduction = Math.max(voiceReduction, speech);
    effectReduction = Math.max(effectReduction, impact);

    let outML = mL;
    let outMR = mR;
    if (music && duckMusic && (speech > 0 || impact > 0)) {
      const duckDb = speech + impact;
      const midGain = db(-duckDb);
      // Gentle outer-band attenuation preserves bass warmth and top air without pumping
      const outerGain = db(-duckDb * 0.35);
      const mMidL = mL - mLowL - mHiL;
      const mMidR = mR - mLowR - mHiR;
      outML = (mLowL + mHiL) * outerGain + mMidL * midGain;
      outMR = (mLowR + mHiR) * outerGain + mMidR * midGain;
    }

    pcm[j] = (voice?.[j] ?? 0) + left + outML;
    pcm[j + 1] = (voice?.[j + 1] ?? 0) + right + outMR;
    if (!Number.isFinite(pcm[j]) || !Number.isFinite(pcm[j + 1])) throw Error("non-finite mix");
  }
  return { pcm, voiceReduction, effectReduction };
}

// Optional shared-room FDN fusion so SFX/foley sit in the same acoustic space as the score.
function fuseFoleySpace(foley, spaceConfig, sendLevel, loop) {
  if (!foley || !(sendLevel > 0)) return foley;
  const frames = foley.length / 2;
  const fdn = createFdnReverb({
    preDelayMs: spaceConfig?.preDelayMs ?? 18,
    decaySec: Math.min(1.6, (spaceConfig?.decaySec ?? 1.5) * 0.78),
    dampingHz: spaceConfig?.dampingHz ?? 4600,
    width: spaceConfig?.width ?? 1.05,
    seed: (spaceConfig?.seed ?? 871) ^ 0x5f3759df,
  });
  const out = new Float32Array(foley.length);
  const tap = new Float64Array(2);
  const preRoll = loop ? Math.min(frames, Math.round(rate * 1.5)) : 0;
  for (let i = -preRoll; i < frames; i++) {
    const fi = loop ? ((i % frames) + frames) % frames : i;
    const j = fi * 2;
    fdn.processSample(foley[j] * sendLevel, foley[j + 1] * sendLevel, tap, 0);
    if (i >= 0) {
      out[j] = foley[j] + tap[0];
      out[j + 1] = foley[j + 1] + tap[1];
    }
  }
  return out;
}

export function mixAudio({ plan, options = {}, effects, locked, synth, out }) {
  const frames = sample(plan.duration);
  const config = resolveMusic(plan, options), loop = !!options.loop;
  const warnings = [];
  let foley = effects instanceof Float32Array ? effects : decode(effects, frames, false, warnings);
  const voice = options.audio ? decode(options.audio, frames, false, warnings) : null;
  let music, score, synthesis;
  if (config?.preset) {
    score = compileScore({ ...plan, loop }, config);
    const { pcm, ...info } = renderMusic(score);
    music = pcm;
    synthesis = info;
    if (loop && info.seam.some((ch) => !ch.pass)) throw Error("music PCM seam");
  } else if (config) {
    music = decode(config.file, frames, loop, warnings);
    if (options["bgm-bpm"]) warnings.push("File tempo unchanged");
  }
  if (voice) {
    const { lufs } = measureAudio(localFile(options.audio));
    const gain = db(Math.min(18, -15 - lufs));
    for (let i = 0; i < voice.length; i++) voice[i] *= gain;
  }
  const kit = locked?.events.length ? renderSfxPCM(locked, {
    voiceEnvelope: voice && speechEnvelope(voice), inspect: inspectCue, synth,
  }) : null;

  // Fuse foley into the score's shared FDN acoustic space when music or plan.space is active.
  // Dry UI-only mixes (!voice && !music && !plan.space) stay untouched and linear.
  const spaceSend = plan.sfxReverbSend ?? (music && plan.events?.length && !plan.dryFoley ? 0.16 : 0);
  if (spaceSend > 0 && (score?.space || plan.space)) {
    foley = fuseFoleySpace(foley, { ...(score?.space ?? {}), ...(plan.space ?? {}), seed: config?.seed ?? 871 }, spaceSend, loop);
  }

  if (music) {
    const gain = db(config.gain + (voice ? -8 : plan.events.length || kit ? -4 : 0));
    for (let i = 0; i < frames; i++) {
      const v = loop ? gain : gain * fade(i / Math.min(frames / 3, 960)) *
        fade((frames - 1 - i) / Math.min(frames / 3, 12000));
      music[i * 2] *= v;
      music[i * 2 + 1] *= v;
    }
  }
  const { pcm, ...ducking } = combine({ voice, foley, kit: kit?.pcm, music, duckVoice: !!options.duck,
    duckMusic: !!config?.duck, loop });
  const normalization = normalize(pcm, frames, out, !voice && !music);
  return {
    frames,
    tracks: { voice: !!voice, foley: !!plan.events.length, music: !!music },
    cues: kit?.cues,
    material: kit && { foley: spectrum(foley, { material: true }),
      kit: spectrum(kit.pcm, { material: true }) },
    config,
    score,
    synthesis,
    arc: synthesis?.arc ?? null,
    ducking,
    normalization,
    warnings,
    seam: seam(pcm),
    master: measureAudio(out),
  };
}
