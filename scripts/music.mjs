// Oil Video score v1. All positions are absolute stereo sample frames at 48 kHz.
import { renderSfxPCM, speechEnvelope } from "./sfx-kit.mjs";
import { inspectCue, spectrum } from "./sfx-audit.mjs";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const rate = 48000, tau = Math.PI * 2;
const sample = seconds => Math.round(seconds * rate);
const db = value => 10 ** (value / 20);
const midi = key => 440 * 2 ** ((key - 69) / 12);
const fade = u => .5 - .5 * Math.cos(Math.PI * Math.max(0, Math.min(1, u)));
// Transposed direct form II. Recompute only when the centre frequency moves.
export function biquad(type, frequency, q = Math.SQRT1_2) {
  let last, b0, b1, b2, a1, a2;
  let z1 = 0, z2 = 0;
  return (x, hz = frequency) => {
    if (hz !== last) {
      last = hz;
      const k = Math.tan(Math.PI * Math.min(20000, Math.max(10, hz)) / rate);
      const k2 = k * k;
      const norm = 1 / (1 + k / q + k2);
      a1 = 2 * (k2 - 1) * norm;
      a2 = (1 - k / q + k2) * norm;
      if (type === "band") {
        b0 = k / q * norm;
        b1 = 0;
        b2 = -b0;
      } else {
        b0 = b2 = type === "low" ? k2 * norm : norm;
        b1 = type === "low" ? 2 * b0 : -2 * b0;
      }
    }
    const y = x * b0 + z1;
    z1 = x * b1 - a1 * y + z2;
    z2 = x * b2 - a2 * y;
    return y;
  };
}

export const presets = {
  // Chord rows hold bass and upper voices. Melodic pitches are MIDI numbers.
  "clean-pluck": { bpm: 114, chords: [[36, 52, 59, 62], [33, 55, 60, 64],
    [41, 57, 60, 64], [31, 53, 59, 62]], notes: [64, 67, 62, 60, 64, 69, 67, 62] },
  "editorial-groove": { bpm: 116, chords: [[38, 53, 60, 64], [34, 53, 57, 62],
    [36, 52, 55, 62], [33, 55, 61, 64]], notes: [62, 65, 60, 57, 60, 64, 65, 64] },
  "kinetic-beat": { bpm: 120, chords: [[36, 51, 55, 62], [32, 51, 55, 60],
    [39, 55, 58, 63], [34, 53, 60, 62]], notes: [60, 63, 67, 60, 63, 58, 62, 65] },
  "aurora-pulse": { bpm: 96, chords: [[30, 52, 57, 61], [38, 54, 57, 61],
    [33, 52, 59, 61], [40, 56, 59, 62]], notes: [61, 57, 64, 66, 64, 59, 57, 56] },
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
  const energy = bounded("energy", film.energy ?? .55, 0, 1);
  if (film.seed != null && !Number.isSafeInteger(film.seed)) throw Error("invalid seed");
  if (film.duck != null && typeof film.duck !== "boolean") throw Error("invalid duck");
  return { preset, file, bpm, gain, energy, duck: film.duck ?? true, seed: film.seed ?? 871 };
}

function sections(duration, beats, unit) {
  if (!beats.length) beats = [
    { t: 0, kind: "breath" }, { t: .25 * duration, kind: "burst" },
    { t: .65 * duration, kind: "breath" }, { t: .86 * duration, kind: "hold" },
  ].map(b => ({ ...b, t: Math.round(b.t / unit) * unit }))
    .filter((b, i, list) => b.t < duration && (!i || b.t > list[i - 1].t));
  const sorted = beats.map(b => ({ ...b, start: b.start ?? b.t })).sort((a, b) => a.start - b.start);
  return sorted.map((beat, i) => {
    const { start, end = sorted[i + 1]?.start ?? duration, kind, accent } = beat;
    if (!Number.isFinite(start) || !Number.isFinite(end) || !(start >= 0 && start < end && end <= duration)
      || end > (sorted[i + 1]?.start ?? duration)) throw Error("invalid or overlapping beatPlan interval");
    if (!["burst", "breath", "hold", "groove"].includes(kind)) throw Error("invalid beatPlan kind");
    const at = accent ?? (kind === "burst" ? start : null);
    if (at != null && (!Number.isFinite(at) || at < start || at >= end)) throw Error("invalid accent");
    return { start, end, kind, accent: at };
  });
}

export function compileScore(plan, config = resolveMusic(plan)) {
  const { duration, beatPlan = [], events: foley = [], loop = false } = plan;
  if (!Number.isFinite(duration) || sample(duration) < 1) throw Error("invalid duration");
  if (!config?.preset || !Object.hasOwn(presets, config.preset)) throw Error("missing score preset");
  const { preset, bpm, energy } = config, unit = 60 / bpm;
  const { chords, notes } = presets[preset];
  const bars = sections(duration, beatPlan, unit);
  const pulses = bars.flatMap(b => b.accent == null ? [] : [b.accent]);
  const kinetic = preset === "kinetic-beat", pad = preset === "aurora-pulse";
  const groove = preset === "editorial-groove";
  const events = [];
  const chordAt = t => chords[Math.floor(t / unit / 4) % chords.length];
  function note(track, t, pitch, gain, length, pan = 0, accent = false) {
    if (sample(t) >= sample(duration)) return;
    const touch = foley.some(e => Math.abs(e.t - t) < .04);
    if (track === "sand" && touch) return;
    if (!accent && pulses.some(a => Math.abs(a - t) < .04) && track === "kick") return;
    if (track === "kick" && foley.some(e => ["bump", "release"].includes(e.type) && Math.abs(e.t - t) < .1))
      gain *= .48;
    events.push({ track, sample: sample(t), pitch, gain: gain * (touch ? .83 : 1),
      length: sample(length), pan, accent });
  }
  for (const b of bars) {
    if (b.accent != null) {
      note("kick", b.accent, 36, .31, .26, 0, true);
      note("keys", b.accent, chordAt(b.start)[3], .092, unit * 1.4, .14, true);
    }
    // Bridge the quiet tail of a breath through the next accent with a soft common tone.
    if (preset === "clean-pluck" && b.kind === "breath" && b.end - b.start >= unit) {
      const start = b.end - unit;
      note("sustain", start, chordAt(start)[1], .0125, unit + .38);
    }
    if (b.kind === "hold") {
      chordAt(b.start).slice(1).forEach((key, i) => note("keys", b.start, key, .063, b.end - b.start + .2, (i - 1) * .24));
    }
  }
  const remainder = duration - Math.floor(duration / unit + 1e-9) * unit;
  for (let k = 0; k * unit / 4 < duration; k++) {
    const t = k * unit / 4, step = k % 16;
    const b = bars.find(b => b.start <= t && t < b.end);
    if (b?.kind === "hold" || (b?.kind === "burst" && b.end - b.start < unit)) continue;
    const burst = b?.kind === "burst", quiet = b?.kind === "breath";
    const [bass, ...keys] = chordAt(t);
    const space = pulses.some(a => a > t && a - t <= unit * .5);
    const tail = loop && t >= duration - Math.max(0, remainder);
    const reserved = preset === "clean-pluck" && burst && space;
    if (!reserved && (step === 0 || (groove && step === 10))) {
      keys.forEach((key, i) => note("keys", t + .009 * i, key, .087,
        (pad ? 4.1 : groove ? 1.42 : 2.9) * unit, (i - 1) * .31));
    }
    if (tail || space) continue;
    if ((!quiet || kinetic) && step % (kinetic ? 4 : 8) === 0 && !pad)
      note("kick", t, 36, .21 + .07 * energy, .24);
    if ((kinetic ? step % 4 === 2 : groove ? [0, 6, 10, 15].includes(step) :
      [0, 8].includes(step) || (burst && step === 13)) && !quiet)
      note("bass", t + .014, bass, .165, unit * (kinetic ? .5 : 1.16));
    if (step % 4 === 2 && !quiet && !pad && energy > .34)
      note("sand", t + .005, 0, .009 * energy, .059, step < 8 ? -.21 : .21);
    if (groove && step % 8 === 4 && !quiet) note("rim", t, 0, .06, .09);
    const pattern = pad ? [2, 12] : groove ? [2, 7, 11] : kinetic ? [1, 6, 11, 14] : [0, 3, 6, 10, 14];
    if (pattern.includes(step) && (energy > .6 || step !== 14) && !(quiet && (step === 3 || step === 11))) {
      const pitch = notes[(Math.floor(k / 16) * 3 + pattern.indexOf(step)) % notes.length];
      note("pluck", t + (step % 4 ? .007 : 0), pitch, (.12 + .048 * energy) * (quiet ? .81 : 1),
        (pad ? 2.5 : kinetic ? .39 : .94) * unit, step % 3 === 0 ? -.21 : .19);
    }
  }
  // Carry a common tone over a partial final beat. No implicit tempo change.
  if (loop && duration > unit) note("keys", duration - .54 * unit, chords[0][1], .09, 1.32 * unit, -.12);
  events.sort((a, b) => a.sample - b.sample);
  return { version: 1, ...config, frames: sample(duration), loop, remainder, sections: bars, events };
}

function play(bus, e, score) {
  const { track, sample: start, length, pan, gain } = e;
  const left = Math.cos((1 + pan) * Math.PI / 4) * gain;
  const right = Math.sin((1 + pan) * Math.PI / 4) * gain;
  const freq = midi(e.pitch), pad = score.preset === "aurora-pulse";
  const keys = track === "keys", bass = track === "bass", sand = track === "sand";
  const sustain = track === "sustain";
  const attack = sustain ? .20 : keys ? (pad ? .055 : .033) : track === "pluck" ? .012 : .005;
  const lp = biquad("low", sand ? 7200 : bass ? 670 : 2380 + 620 * score.energy);
  const bp = biquad("band", sand ? 4500 : 550, .8);
  let seed = score.seed ^ start ^ (e.pitch << 14) ^ track.charCodeAt(0);
  const release = Math.min(.13, length / rate * .36);
  for (let i = 0; i < length; i++) {
    if (!score.loop && start + i >= score.frames) break;
    const j = 2 * ((start + i) % score.frames), t = i / rate;
    const p = tau * freq * t;
    let y;
    if (track === "kick") {
      const thump = tau * (53 * t + 1.67 * (1 - Math.exp(-t / .021)));
      y = (Math.sin(thump) + .17 * Math.sin(2 * thump) + .065 * Math.sin(3 * thump)) * Math.exp(-t / .063);
    } else if (sand || track === "rim") {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      y = bp(seed / 2147483648 - 1) * Math.exp(-t / .024);
    } else {
      const bell = Math.exp(-t / (keys ? .18 : .072));
      const body = Math.sin(p + (bass ? 0 : .052 * bell * Math.sin(2 * p)));
      const overtones = .16 * Math.sin(2 * p) + .05 * Math.sin(3 * p);
      y = (body + (bass ? 1.9 : bell) * overtones) *
        Math.exp(-t / (sustain ? 5 : keys ? (pad ? 1.55 : .76) : bass ? .42 : pad ? .45 : .166));
    }
    const wave = lp(y) * fade(t / attack) * fade((length - i - 1) / rate / release);
    bus[j] += left * wave;
    bus[j + 1] += right * wave;
  }
}

export function renderMusic(score) {
  const { frames, loop } = score;
  const bus = () => new Float32Array(frames * 2);
  const kick = bus(), bass = bus(), keys = bus(), top = bus(), pcm = bus();
  for (const e of score.events) play(({ kick, bass, keys })[e.track] ?? top, e, score);
  const up = Math.exp(-1 / (rate * .002)), down = Math.exp(-1 / (rate * .11));
  let env = 0, peak = 0, maxReduction = 0;
  for (let i = loop ? -rate * 2 : 0; i < frames; i++) {
    const j = ((i % frames + frames) % frames) * 2;
    const key = Math.abs(kick[j]);
    env = key + (env - key) * (key > env ? up : down);
    if (i < 0) continue;
    const reduction = Math.min(5, Math.max(0, .75 * (20 * Math.log10(env + 1e-8) + 20)));
    maxReduction = Math.max(maxReduction, reduction);
    for (let ch = 0; ch < 2; ch++) {
      const k = j + ch;
      const echo = k - (ch ? 5664 : 4128);
      const reverb = echo >= 0 ? keys[echo ^ 1] : loop ? keys[((echo % keys.length + keys.length) % keys.length) ^ 1] : 0;
      pcm[k] = kick[k] + bass[k] * db(-reduction) + keys[k] * db(-reduction / 2) + top[k] + .11 * reverb;
      peak = Math.max(peak, Math.abs(pcm[k]));
    }
  }
  if (!Number.isFinite(peak)) throw Error("non-finite score");
  return { pcm, maxReduction, seam: seam(pcm) };
}

export function seam(pcm) {
  const n = pcm.length / 2;
  return [0, 1].map(channel => {
    const x = i => pcm[2 * i + channel];
    const diffs = [];
    for (let i = 1; i < Math.min(2400, n); i++)
      diffs.push(Math.abs(x(i) - x(i - 1)), Math.abs(x(n - i) - x(n - i - 1)));
    const p99 = diffs.sort((a, b) => a - b)[Math.floor(.99 * diffs.length)] ?? 0;
    const jump = Math.abs(x(0) - x(n - 1));
    const gap = n > 960 && pcm.subarray(-480).every(v => !v) && pcm.subarray(-1920, -480).some(v => v);
    return { jump, p99, gap, pass: !gap && jump <= Math.max(.005, 1.5 * p99) };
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
      return { mode: truePeak == null || frames < .4 * rate ? "short-or-silent" : "linear-peak",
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
  if (!keys.every(k => Number.isFinite(Number(first[k])))) {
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

// RMS-like key follower. A full-scale key never attenuates the higher priority bus.
export function combine({ voice, foley, kit, music, duckVoice, duckMusic, loop }) {
  const frames = foley.length / 2;
  for (const bus of [voice, kit, music])
    if (bus && bus.length !== foley.length) throw Error("PCM length mismatch");
  let v = 0, f = 0, voiceReduction = 0, effectReduction = 0;
  const pcm = new Float32Array(foley.length);
  const envelope = (a, b, attack, release) => b + (a - b) * Math.exp(-1 / (rate * (b > a ? attack : release)));
  const power = (bus, j) => bus ? (bus[j] ** 2 + bus[j + 1] ** 2) * .5 : 0;
  for (let i = loop ? -rate * 2 : 0; i < frames; i++) {
    const j = ((i % frames + frames) % frames) * 2;
    v = envelope(v, power(voice, j), .008, .26);
    const speech = Math.min(6, Math.sqrt(v) * 75);
    const fx = duckVoice ? db(-speech) : 1;
    // Kit cues have already been ducked against their own onset and body.
    const left = foley[j] * fx + (kit?.[j] ?? 0);
    const right = foley[j + 1] * fx + (kit?.[j + 1] ?? 0);
    f = envelope(f, (left * left + right * right) / 2, .004, .12);
    if (i < 0) continue;
    const impact = Math.min(2.5, Math.sqrt(f) * 36);
    voiceReduction = Math.max(voiceReduction, speech);
    effectReduction = Math.max(effectReduction, impact);
    const bed = duckMusic ? db(-speech - impact) : 1;
    for (const k of [j, j + 1]) {
      pcm[k] = (voice?.[k] ?? 0) + (k === j ? left : right) + (music?.[k] ?? 0) * bed;
      if (!Number.isFinite(pcm[k])) throw Error("non-finite mix");
    }
  }
  return { pcm, voiceReduction, effectReduction };
}

export function mixAudio({ plan, options = {}, effects, locked, synth, out }) {
  const frames = sample(plan.duration);
  const config = resolveMusic(plan, options), loop = !!options.loop;
  const warnings = [];
  const foley = effects instanceof Float32Array ? effects : decode(effects, frames, false, warnings);
  const voice = options.audio ? decode(options.audio, frames, false, warnings) : null;
  let music, score, synthesis;
  if (config?.preset) {
    score = compileScore({ ...plan, loop }, config);
    const { pcm, ...info } = renderMusic(score);
    music = pcm;
    synthesis = info;
    if (loop && info.seam.some(ch => !ch.pass)) throw Error("music PCM seam");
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
  return { frames, tracks: { voice: !!voice, foley: !!plan.events.length, music: !!music },
    cues: kit?.cues, material: kit && { foley: spectrum(foley, { material: true }),
      kit: spectrum(kit.pcm, { material: true }) },
    config, score, synthesis, ducking, normalization, warnings, seam: seam(pcm), master: measureAudio(out) };
}
