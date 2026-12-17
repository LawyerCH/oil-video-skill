import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { RATE, blepSaw, blepPulse, biquad } from "../scripts/synth/dsp.mjs";
import { PATCHES, renderVoice } from "../scripts/synth/patches.mjs";
import {
  createFdnReverb,
  createStereoDelay,
  processMasterBus,
  measureLowMonoCorrelation,
} from "../scripts/synth/space.mjs";
import {
  presets,
  compileScore,
  renderMusic,
  combine,
  mixAudio,
  chordAtTime,
} from "../scripts/music.mjs";
import {
  voices,
  synthPCM,
  synthMaster,
  impact,
  snapToChord,
  cameraWhoosh,
} from "../scripts/sound.mjs";
import { spectrum } from "../scripts/sfx-audit.mjs";

const sha = (buf) => createHash("sha256").update(buf).digest("hex");

function rmsRange(pcm, t0, t1) {
  const s0 = Math.max(0, Math.round(t0 * RATE));
  const s1 = Math.min(pcm.length / 2, Math.round(t1 * RATE));
  let sum = 0;
  for (let i = s0; i < s1; i++) {
    const l = pcm[i * 2], r = pcm[i * 2 + 1];
    sum += 0.5 * (l * l + r * r);
  }
  return Math.sqrt(sum / Math.max(1, s1 - s0));
}

function bandEnergy(pcm, type, hz, q = 0.707) {
  const fltL = biquad(type, hz, q);
  const fltR = biquad(type, hz, q);
  let e = 0;
  for (let i = 0; i < pcm.length; i += 2) {
    const l = fltL(pcm[i]);
    const r = fltR(pcm[i + 1]);
    e += 0.5 * (l * l + r * r);
  }
  return e / (pcm.length / 2);
}

test("determinism: identical score & mix inputs produce bit-identical PCM", () => {
  const plan = {
    duration: 8,
    bgm: { preset: "cinematic-reveal", energy: 0.72, seed: 4242 },
    beatPlan: [
      { t: 0, kind: "intro" },
      { t: 2.0, kind: "build" },
      { t: 4.5, kind: "drop", accent: 4.5 },
      { t: 6.5, kind: "outro" },
    ],
    events: [],
  };
  const scoreA = compileScore(plan);
  const scoreB = compileScore(plan);
  const renderA = renderMusic(scoreA);
  const renderB = renderMusic(scoreB);
  assert.equal(sha(renderA.pcm), sha(renderB.pcm));
  assert.deepEqual(renderA.arc, renderB.arc);

  // Determinism across all 4 new emotion-driven presets
  for (const preset of ["confident-minimal", "warm-atelier", "precision-cold", "cinematic-reveal"]) {
    const s = compileScore({ duration: 4, bgm: preset, events: [] });
    assert.equal(sha(renderMusic(s).pcm), sha(renderMusic(s).pcm), preset);
  }
});

test("multi-timbre synth patches produce distinct bounded timbres and every preset orchestrates >=4 patches", () => {
  const melodicPatches = [
    "rhodes",
    "analog-pad",
    "glass-pluck",
    "sub-bass",
    "tight-bass",
    "air-atmosphere",
    "bell-chime",
    "noise-sweep",
  ];
  const hashes = new Set();
  for (const name of melodicPatches) {
    assert.ok(PATCHES[name], `missing patch ${name}`);
    const frames = RATE;
    const dry = new Float32Array(frames * 2);
    const reverb = new Float32Array(frames * 2);
    const delay = new Float32Array(frames * 2);
    const kick = new Float32Array(frames * 2);
    renderVoice(
      { dry, reverb, delay, kick },
      { track: "test", patch: name, sample: 0, pitch: 57, gain: 0.35, length: RATE * 0.6, velocity: 0.85 },
      { frames, loop: false, seed: 871 },
    );
    const peak = dry.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
    assert.ok(Number.isFinite(peak) && peak > 0.005 && peak < 1.5, `${name} peak=${peak}`);
    hashes.add(sha(dry));
  }
  assert.equal(hashes.size, melodicPatches.length);

  // PolyBLEP saw & pulse stay bounded in [-1.05, 1.05]
  for (let i = 0; i < 2000; i++) {
    const p = (i * 0.0137) % 1;
    assert.ok(Math.abs(blepSaw(p, 0.0137)) <= 1.05);
    assert.ok(Math.abs(blepPulse(p, 0.0137, 0.38)) <= 1.05);
  }

  // Every preset uses at least 4 distinct synth patches across an arc
  for (const preset of Object.keys(presets)) {
    const score = compileScore({ duration: 14, bgm: preset, events: [] });
    const usedPatches = new Set(score.events.map((e) => e.patch));
    assert.ok(usedPatches.size >= 4, `${preset} only used ${usedPatches.size} patches: ${[...usedPatches]}`);
  }
});

test("FDN reverb tail length scales with decaySec, BPM stereo delay locks to tempo, and <140Hz stays mono", () => {
  const frames = RATE * 3;
  const runImpulse = (decaySec) => {
    const fdn = createFdnReverb({ preDelayMs: 15, decaySec, dampingHz: 4800, width: 1.1, seed: 99 });
    const out = new Float32Array(frames * 2);
    const tap = new Float64Array(2);
    for (let i = 0; i < frames; i++) {
      const imp = i === 0 ? 1.0 : 0;
      fdn.processSample(imp, imp, tap, 0);
      out[i * 2] = tap[0];
      out[i * 2 + 1] = tap[1];
    }
    return out;
  };

  const shortTail = runImpulse(0.45);
  const longTail = runImpulse(2.4);
  const shortLateRms = rmsRange(shortTail, 0.9, 1.5);
  const longLateRms = rmsRange(longTail, 0.9, 1.5);
  assert.ok(longLateRms > shortLateRms * 5, `expected long FDN tail > 5x short tail (${longLateRms} vs ${shortLateRms})`);
  // Verify stability: tail must decay monotonically toward silence, never blow up
  assert.ok(rmsRange(longTail, 2.2, 2.9) < rmsRange(longTail, 0.1, 0.5));
  assert.ok(longTail.every((v) => Number.isFinite(v) && Math.abs(v) < 2));

  // BPM-synced stereo delay produces echo peaks at exact subdivision offsets
  const bpm = 120; // beat = 0.5s -> L = 0.75 beat = 0.375s (18000 samples), R = 0.5 beat = 0.25s (12000 samples)
  const delay = createStereoDelay({ bpm, subdivisionL: 0.75, subdivisionR: 0.5, feedback: 0.4 });
  const delOut = new Float32Array(RATE * 2);
  const tap = new Float64Array(2);
  for (let i = 0; i < RATE; i++) {
    const imp = i < 16 ? Math.sin((Math.PI * i) / 16) : 0;
    delay.processSample(imp, imp, tap, 0);
    delOut[i * 2] = tap[0];
    delOut[i * 2 + 1] = tap[1];
  }
  const peakAround = (ch, center) => {
    let m = 0;
    for (let i = center - 40; i <= center + 40; i++) m = Math.max(m, Math.abs(delOut[i * 2 + ch]));
    return m;
  };
  assert.ok(peakAround(0, 18000) > 0.2, "left dotted-8th echo missing");
  assert.ok(peakAround(1, 12000) > 0.2, "right 8th echo missing");
  assert.ok(peakAround(0, 6000) < 1e-4, "unexpected early left echo");

  // Master bus forces <140Hz stereo signal to high mono correlation (>0.96)
  const wideLow = new Float32Array(RATE * 2);
  for (let i = 0; i < RATE; i++) {
    const t = i / RATE;
    wideLow[i * 2] = 0.35 * Math.sin(2 * Math.PI * 65 * t) + 0.15 * Math.sin(2 * Math.PI * 1800 * t);
    wideLow[i * 2 + 1] = -0.35 * Math.sin(2 * Math.PI * 65 * t + 0.8) + 0.15 * Math.sin(2 * Math.PI * 2400 * t);
  }
  assert.ok(measureLowMonoCorrelation(wideLow, 140) < 0.2);
  processMasterBus(wideLow, { monoCutoffHz: 140, widthAt: () => 1.35 });
  const corrAfter = measureLowMonoCorrelation(wideLow, 140);
  assert.ok(corrAfter > 0.96, `expected low mono correlation > 0.96, got ${corrAfter}`);
});

test("emotion arc compiler drives real spectral centroid, energy, and stereo width curves (not a flat loop)", () => {
  const plan = {
    duration: 14,
    bgm: { preset: "cinematic-reveal", energy: 0.72, seed: 1024 },
    beatPlan: [
      { t: 0, kind: "intro" },
      { t: 2.4, kind: "build" },
      { t: 6.0, kind: "drop", accent: 6.0 },
      { t: 10.2, kind: "breath" },
      { t: 11.8, kind: "outro" },
    ],
    events: [],
  };
  const score = compileScore(plan);
  const { pcm, arc } = renderMusic(score);

  assert.ok(arc.hasArc, "expected arc.hasArc to be true");
  assert.equal(arc.sections.length, 5);
  assert.ok(arc.centroidRangeHz >= 800, `centroidRangeHz=${arc.centroidRangeHz}`);
  assert.ok(arc.dynamicRangeDb >= 8, `dynamicRangeDb=${arc.dynamicRangeDb}`);
  assert.ok(arc.lowMonoCorrelation >= 0.94, `lowMonoCorrelation=${arc.lowMonoCorrelation}`);

  const byKind = Object.fromEntries(arc.sections.map((s) => [s.kind, s]));
  // Drop must be noticeably louder and brighter than sparse intro
  assert.ok(byKind.drop.rmsDb > byKind.intro.rmsDb + 6,
    `drop (${byKind.drop.rmsDb}) should exceed intro (${byKind.intro.rmsDb}) by >6 dB`);
  assert.ok(byKind.drop.centroidHz > byKind.intro.centroidHz * 2,
    `drop centroid (${byKind.drop.centroidHz}) should exceed 2x intro (${byKind.intro.centroidHz})`);
  // Breath must pull energy back from drop and increase reverb send
  assert.ok(byKind.breath.rmsDb < byKind.drop.rmsDb - 4);
  assert.ok(byKind.breath.reverbSend > byKind.drop.reverbSend);
  // Outro resolves gently with highest reverb tail send
  assert.ok(byKind.outro.rmsDb < byKind.drop.rmsDb - 6);
  assert.ok(byKind.outro.reverbSend >= 0.7);
  // Build should contain a rising noise-sweep transition into drop
  assert.ok(score.events.some((e) => e.patch === "noise-sweep" && e.direction === "up" && e.sample < 6.0 * RATE));

  // Auto-derived arc (no beatPlan) still creates intro -> build -> drop -> breath -> outro
  const autoScore = compileScore({ duration: 14, bgm: "warm-atelier", events: [] });
  const autoRoles = autoScore.sections.map((s) => s.arcRole);
  assert.ok(autoRoles.includes("intro") && autoRoles.includes("build") && autoRoles.includes("drop") && autoRoles.includes("outro"));
  const autoRender = renderMusic(autoScore);
  assert.ok(autoRender.arc.hasArc);

  // Anti-loop check: 16-bar progression is NOT a static 4-bar chord copy
  const longScore = compileScore({ duration: 40, bgm: "confident-minimal", events: [] });
  const first4 = JSON.stringify(longScore.progression.slice(0, 4));
  const second4 = JSON.stringify(longScore.progression.slice(4, 8));
  const third4 = JSON.stringify(longScore.progression.slice(8, 12));
  assert.ok(first4 !== second4 || first4 !== third4, "progression repeated a static 4-bar loop");
});

test("mid-priority multiband ducking carves mids while preserving sub warmth", () => {
  const frames = RATE;
  const music = new Float32Array(frames * 2);
  const voice = new Float32Array(frames * 2);
  const silent = new Float32Array(frames * 2);
  for (let i = 0; i < frames; i++) {
    const t = i / RATE;
    // Equal-amplitude 70 Hz sub + 1200 Hz mid tone in music
    const m = 0.25 * Math.sin(2 * Math.PI * 70 * t) + 0.25 * Math.sin(2 * Math.PI * 1200 * t);
    music[i * 2] = m;
    music[i * 2 + 1] = m;
    // Voice signal active across the clip
    voice[i * 2] = 0.2;
    voice[i * 2 + 1] = 0.2;
  }
  // Subtract voice afterward to inspect how music alone was ducked
  const dryRes = combine({ voice: silent, foley: silent, music, duckVoice: false, duckMusic: false });
  const duckRes = combine({ voice, foley: silent, music, duckVoice: true, duckMusic: true });
  const duckedMusic = new Float32Array(frames * 2);
  for (let i = 0; i < duckedMusic.length; i++) duckedMusic[i] = duckRes.pcm[i] - voice[i];

  const subRatio = bandEnergy(duckedMusic, "low", 120) / bandEnergy(dryRes.pcm, "low", 120);
  const midRatio = bandEnergy(duckedMusic, "band", 1200, 1.0) / bandEnergy(dryRes.pcm, "band", 1200, 1.0);
  assert.ok(midRatio < subRatio * 0.72, `expected mid band ducked deeper than sub (mid=${midRatio}, sub=${subRatio})`);
});

test("heavyweight procedural SFX, semantic impact layering, chord snapping, and cameraWhoosh", () => {
  const heavy = [
    "sub-impact",
    "sub-drop",
    "reverse-swell",
    "shimmer-tail",
    "textured-whoosh",
    "mechanical-lock",
  ];
  for (const type of heavy) {
    assert.ok(Object.hasOwn(voices, type), `missing voice ${type}`);
    const pcm = synthPCM({ duration: 2, events: [{ type, t: 0.05 }] });
    assert.deepEqual(pcm, synthPCM({ duration: 2, events: [{ type, t: 0.05 }] }));
    const peak = pcm.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
    assert.ok(peak > 0.02 && peak <= 0.9, `${type} peak out of range: ${peak}`);
    assert.ok(pcm.every(Number.isFinite));
  }

  // reverse-swell builds energy from early to late
  const rev = synthPCM({ duration: 1.4, events: [{ type: "reverse-swell", t: 0, duration: 1.1 }] });
  assert.ok(rmsRange(rev, 0.7, 1.05) > rmsRange(rev, 0.05, 0.35) * 4);

  // sub-impact has strong low-frequency (<120Hz) weight
  const subImp = synthPCM({ duration: 1.2, events: [{ type: "sub-impact", t: 0 }] });
  assert.ok(bandEnergy(subImp, "low", 120) > bandEnergy(subImp, "high", 2500) * 3);

  // snapToChord locks arbitrary frequencies to active chord pitch classes
  const cMajChord = [36, 52, 55, 60]; // C, E, G
  const snapped = snapToChord(500, cMajChord);
  const snappedPc = ((Math.round(69 + 12 * Math.log2(snapped / 440)) % 12) + 12) % 12;
  assert.ok([0, 4, 7].includes(snappedPc), `unexpected snapped pitch class ${snappedPc}`);

  // Semantic impact() generates multi-layer transient + body + tail events aligned to chord
  const layers = impact(1.0, { weight: 0.9, brightness: 0.7, tail: 0.8, chord: cMajChord });
  assert.equal(layers.length, 3);
  assert.ok(layers.some((e) => e.type === "mechanical-lock"));
  assert.ok(layers.some((e) => e.type === "sub-impact"));
  assert.ok(layers.some((e) => e.type === "shimmer-tail"));
  // Also works directly via type: "impact" inside synthMaster
  const score = compileScore({ duration: 4, bgm: "cinematic-reveal", events: [] });
  const layeredPcm = synthMaster({
    duration: 4,
    score,
    events: [{ type: "impact", t: 1.0, weight: 0.9, brightness: 0.7, tail: 0.7 }],
  }).pcm;
  assert.ok(rmsRange(layeredPcm, 1.0, 2.2) > 0.01);

  // cameraWhoosh generates velocity-driven textured-whoosh events at speed peaks
  const cam = [
    { t: 0.0, speed: 0.0, pan: -0.6 },
    { t: 0.2, speed: 0.1, pan: -0.4 },
    { t: 0.45, speed: 0.95, pan: 0.0 },
    { t: 0.7, speed: 0.2, pan: 0.5 },
    { t: 0.9, speed: 0.0, pan: 0.6 },
  ];
  const whooshes = cameraWhoosh(cam);
  assert.equal(whooshes.length, 1);
  assert.equal(whooshes[0].type, "textured-whoosh");
  assert.ok(Array.isArray(whooshes[0].velocityCurve) && whooshes[0].velocityCurve.length >= 3);
  const whooshPcm = synthPCM({ duration: 1.5, events: whooshes });
  assert.ok(rmsRange(whooshPcm, 0.3, 0.75) > 0.005);
});

test("mixAudio returns audio arc summary for check.json and meets -16 LUFS / <=-1.5 dBTP", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "oil-studio-audio-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const out = join(dir, "studio-mix.wav");
  const plan = {
    duration: 10,
    bgm: { preset: "confident-minimal", energy: 0.68, seed: 777 },
    events: impact(4.5, { weight: 0.85, brightness: 0.6, tail: 0.7 }),
    masterGain: 0.65,
  };
  const { pcm: effects } = synthMaster(plan);
  const res = mixAudio({ plan, effects, out });
  assert.ok(res.arc && res.arc.hasArc);
  assert.ok(res.synthesis.arc && Array.isArray(res.synthesis.arc.centroidCurve));
  assert.ok(res.master.truePeak <= -1.5, `truePeak=${res.master.truePeak}`);
  assert.ok(Math.abs(res.master.lufs + 16) <= 1.2, `lufs=${res.master.lufs}`);
});

test("whitebox-minimal preset is calm, sparse, drum-clutter-free and seamless", () => {
  assert.ok(Object.hasOwn(presets, "whitebox-minimal"), "whitebox-minimal preset must exist");
  const wbScore = compileScore({ duration: 16, bgm: { preset: "whitebox-minimal", energy: 0.28 }, events: [] });
  const pluckScore = compileScore({ duration: 16, bgm: { preset: "clean-pluck", energy: 0.58 }, events: [] });
  assert.equal(wbScore.events.filter((e) => e.track === "snare" || e.track === "hats").length, 0,
    "whitebox-minimal must avoid busy snare/hi-hat chatter");
  assert.ok(wbScore.events.length < pluckScore.events.length * 0.55,
    `whitebox-minimal should be much sparser than clean-pluck (${wbScore.events.length} vs ${pluckScore.events.length})`);
  const wbLoop = compileScore({ duration: 12, loop: true, bgm: { preset: "whitebox-minimal", energy: 0.28 }, events: [] });
  const { pcm, seam } = renderMusic(wbLoop);
  assert.ok(pcm.every(Number.isFinite));
  assert.ok(seam.every((s) => s.pass));
});

test("whitebox-crisp strips soft pads, keeps clean open air, avoids clipping/sustained tones, and differs from whitebox-minimal", (t) => {
  assert.ok(Object.hasOwn(presets, "whitebox-crisp"), "whitebox-crisp preset must exist");
  assert.ok(Object.hasOwn(presets, "whitebox-minimal"), "whitebox-minimal must stay compatible");

  const crispPlan = { duration: 14, bgm: { preset: "whitebox-crisp", energy: 0.28, gain: -13, seed: 871 }, events: [] };
  const minimalPlan = { duration: 14, bgm: { preset: "whitebox-minimal", energy: 0.28, gain: -13, seed: 871 }, events: [] };
  const crispScore = compileScore(crispPlan);
  const minimalScore = compileScore(minimalPlan);

  // Structural contrast: zero pad/air/snare/hats, dry tactile rim + short kick pulses present.
  assert.equal(crispScore.events.filter((e) => e.track === "pad" || e.track === "air").length, 0,
    "whitebox-crisp must not emit sustained pad/air tracks");
  assert.equal(crispScore.events.filter((e) => e.track === "snare" || e.track === "hats").length, 0,
    "whitebox-crisp must avoid snare/hi-hat chatter");
  assert.ok(crispScore.events.some((e) => e.track === "rim"), "whitebox-crisp must include dry woodblock/switch ticks");
  assert.ok(crispScore.events.some((e) => e.track === "kick"), "whitebox-crisp must include clean low point pulses");
  assert.ok(minimalScore.events.some((e) => e.track === "pad"), "whitebox-minimal retains its pad layer for compatibility");

  const { pcm: crispPcm } = renderMusic(crispScore);
  const { pcm: minimalPcm } = renderMusic(minimalScore);
  assert.equal(sha(crispPcm), sha(renderMusic(crispScore).pcm), "whitebox-crisp must be deterministic");
  assert.ok(crispPcm.every(Number.isFinite));

  // No clipping and no sustained pure tone alarm.
  let crispPeak = 0, crispSq = 0, minimalPeak = 0, minimalSq = 0;
  for (let i = 0; i < crispPcm.length; i++) {
    crispPeak = Math.max(crispPeak, Math.abs(crispPcm[i]));
    crispSq += crispPcm[i] * crispPcm[i];
    minimalPeak = Math.max(minimalPeak, Math.abs(minimalPcm[i]));
    minimalSq += minimalPcm[i] * minimalPcm[i];
  }
  const crispRms = Math.sqrt(crispSq / crispPcm.length);
  const minimalRms = Math.sqrt(minimalSq / minimalPcm.length);
  assert.ok(crispPeak > 0.05 && crispPeak < 0.95, `whitebox-crisp raw peak out of range: ${crispPeak}`);

  const crispSpec = spectrum(crispPcm);
  const minimalSpec = spectrum(minimalPcm);
  assert.deepEqual(crispSpec.fail, [], `whitebox-crisp triggered spectrum alarm: ${crispSpec.fail}`);
  assert.ok(crispSpec.longest < 40, `sustained tone streak too long: ${crispSpec.longest}`);

  // Envelope contrast: much higher crest factor & open-air quiet-window ratio than whitebox-minimal.
  const crispCrest = crispPeak / crispRms;
  const minimalCrest = minimalPeak / minimalRms;
  assert.ok(crispCrest > minimalCrest * 1.6,
    `expected whitebox-crisp crest (${crispCrest.toFixed(2)}) > 1.6x whitebox-minimal (${minimalCrest.toFixed(2)})`);

  const quietShare = (pcm, refRms) => {
    const win = Math.round(RATE * 0.05);
    let quiet = 0, total = 0;
    for (let s = 0; s + win <= pcm.length / 2; s += win) {
      let e = 0;
      for (let i = 0; i < win; i++) {
        const l = pcm[(s + i) * 2], r = pcm[(s + i) * 2 + 1];
        e += 0.5 * (l * l + r * r);
      }
      if (Math.sqrt(e / win) < refRms * 0.25) quiet++;
      total++;
    }
    return quiet / Math.max(1, total);
  };
  const crispAir = quietShare(crispPcm, crispRms);
  const minimalAir = quietShare(minimalPcm, minimalRms);
  assert.ok(crispAir > 0.5 && crispAir > minimalAir * 2.5,
    `expected whitebox-crisp air share (${crispAir.toFixed(3)}) >> whitebox-minimal (${minimalAir.toFixed(3)})`);

  // Spectral contrast: crisp high-mid transients exceed warm mellow whitebox-minimal.
  assert.ok(crispSpec.above3k > minimalSpec.above3k * 2,
    `expected whitebox-crisp above3k (${crispSpec.above3k}) > 2x whitebox-minimal (${minimalSpec.above3k})`);

  // Seamless loop + real mixAudio export without clipping.
  const loopRender = renderMusic(compileScore({ ...crispPlan, loop: true, duration: 12 }));
  assert.ok(loopRender.seam.every((s) => s.pass), "whitebox-crisp loop seam must pass");

  const dir = mkdtempSync(join(tmpdir(), "oil-whitebox-crisp-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const out = join(dir, "crisp.wav");
  const planWithClicks = {
    ...crispPlan,
    duration: 8,
    events: [{ type: "click", t: 1.2 }, { type: "key", t: 2.5 }, { type: "bump", t: 4.0 }],
  };
  const { pcm: effects } = synthMaster(planWithClicks);
  const mixed = mixAudio({ plan: planWithClicks, effects, out });
  assert.ok(mixed.master.truePeak <= -1.5, `exported truePeak=${mixed.master.truePeak}`);
  assert.ok(Math.abs(mixed.master.lufs + 16) <= 1.2, `exported lufs=${mixed.master.lufs}`);
});
