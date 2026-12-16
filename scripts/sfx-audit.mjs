import { writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
const db = (x) => 10 * Math.log10(Math.max(1e-16, x));
const hann = Float64Array.from(
  { length: 960 },
  (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / 959),
);
// Mixed-radix real-signal DFT, 1920 = 15 * 128. Interleave fifteen radix-2
// subtransforms then recombine only the positive frequencies (25 Hz / bin).
const cos = Float64Array.from({ length: 1920 }, (_, i) =>
  Math.cos((i * Math.PI) / 960),
);
const sin = Float64Array.from(
  { length: 1920 },
  (_, i) => -Math.sin((i * Math.PI) / 960),
);
const reversed = Uint8Array.from({ length: 128 }, (_, i) =>
  parseInt(i.toString(2).padStart(7, "0").split("").reverse().join(""), 2),
);
function analyze() {
  const real = new Float64Array(1920),
    imag = new Float64Array(1920);
  return (pcm, start, c, channels, power) => {
    imag.fill(0);
    for (let r = 0; r < 15; r++) {
      const offset = r * 128;
      for (let j = 0; j < 128; j++) {
        const k = reversed[j] * 15 + r;
        real[offset + j] =
          k < 960 ? (pcm[(start + k) * channels + c] ?? 0) * hann[k] : 0;
      }
      for (let half = 1; half < 128; half *= 2) {
        for (let i = offset; i < offset + 128; i += half * 2)
          for (let j = 0; j < half; j++) {
            const a = i + j,
              b = a + half,
              q = (960 * j) / half;
            const x = cos[q] * real[b] - sin[q] * imag[b],
              y = sin[q] * real[b] + cos[q] * imag[b];
            real[b] = real[a] - x;
            imag[b] = imag[a] - y;
            real[a] += x;
            imag[a] += y;
          }
      }
    }
    for (let i = 0; i <= 960; i++) {
      let x = 0,
        y = 0;
      for (let r = 0, j = i % 128; r < 15; r++, j += 128) {
        const q = (i * r) % 1920;
        x += real[j] * cos[q] - imag[j] * sin[q];
        y += real[j] * sin[q] + imag[j] * cos[q];
      }
      power[i] += (x * x + y * y) / (channels * 480 ** 2);
    }
  };
}
export function spectrum(
  pcm,
  { channels = 2, material = false, strictWindows = false } = {},
) {
  const bins = new Float64Array(961),
    fft = analyze();
  let windows = 0,
    maximum = -160,
    peak = 0,
    hz = 0,
    worst3 = 0,
    worst6 = 0,
    streak = 0,
    longest = 0,
    ringHz = 0;
  const power = new Float64Array(961);
  for (let start = 0; start + 240 <= pcm.length / channels; start += 240) {
    bins.fill(0);
    for (let c = 0; c < channels; c++) fft(pcm, start, c, channels, bins);
    windows++;
    let total = 0,
      hi3 = 0,
      hi6 = 0,
      ring = false;
    for (let i = 0; i <= 960; i++) {
      const x = bins[i];
      power[i] += x;
      total += x;
      if (i > 120) hi3 += x;
      if (i > 240) hi6 += x;
      if (i < 56 || i > 200) continue;
      const level = db(bins[i]),
        contrast =
          level -
          db((bins[i - 6] + bins[i + 6] + bins[i - 8] + bins[i + 8]) / 4);
      if (level > -50 && i >= 58 && i <= 73 && contrast > peak) {
        peak = contrast;
        hz = i * 25;
        maximum = level;
      }
      if (level > -42 && contrast >= 18) {
        ring = true;
        ringHz = i * 25;
      }
    }
    if (total > 1e-5) {
      worst3 = Math.max(worst3, hi3 / total);
      worst6 = Math.max(worst6, hi6 / total);
    }
    streak = ring ? streak + 1 : 0;
    longest = Math.max(longest, streak);
  }
  const ratio = (i) =>
    power.slice(i + 1).reduce((a, b) => a + b, 0) /
    (power.reduce((a, b) => a + b, 0) || 1);
  const above3k = ratio(120),
    above6k = ratio(240),
    fail = [];
  if (longest >= 40) fail.push("sustainedTone");
  return {
    windows,
    hz,
    peak,
    level: maximum,
    ringHz,
    longest,
    above3k,
    above6k,
    worst3,
    worst6,
    fail,
  };
}
export function inspectCue(pcm, raw) {
  return {
    source: spectrum(raw.pcm, { channels: raw.channels }),
    processed: spectrum(pcm),
  };
}
export function signalAudit(pcm, { loop = false, maxSilence = 0.5 } = {}) {
  if (!pcm.length || pcm.length % 2 || !pcm.every(Number.isFinite))
    throw Error("invalid audio");
  let l = 0,
    r = 0,
    m = 0,
    peak = 0,
    hole = 0,
    maxHole = 0;
  for (let i = 0; i < pcm.length; i += 2) {
    const a = pcm[i],
      b = pcm[i + 1];
    l += a * a;
    r += b * b;
    m += (a + b) ** 2 / 4;
    const p = Math.max(Math.abs(a), Math.abs(b));
    peak = Math.max(p, peak);
    hole = p < 1e-5 ? hole + 1 : 0;
    maxHole = Math.max(maxHole, hole);
  }
  const seam = Math.max(
    Math.abs(pcm[0] - pcm.at(-2)),
    Math.abs(pcm[1] - pcm.at(-1)),
  );
  const fail = [];
  if (loop && seam > 0.05) fail.push("audioSeam");
  if (m < (l + r) * 0.025) fail.push("phase");
  return {
    samples: pcm.length / 2,
    peak,
    seam,
    leftDb: db((2 * l) / pcm.length),
    rightDb: db((2 * r) / pcm.length),
    monoDb: db((2 * m) / pcm.length),
    maxSilence: maxHole / 48000,
    fail,
  };
}
export function groupDelay(reference, decoded, maxLag = 480) {
  let best = -1,
    lag = 0;
  // Use an odd stride to sample both channels across the full duration.
  for (let d = -maxLag; d <= maxLag; d++) {
    let ab = 0,
      aa = 0,
      bb = 0;
    const stride = Math.floor(reference.length / 24000) | 1;
    for (
      let j = Math.max(0, -2 * d);
      j < Math.min(reference.length, decoded.length - 2 * d);
      j += stride
    ) {
      const a = reference[j],
        b = decoded[j + 2 * d];
      ab += a * b;
      aa += a * a;
      bb += b * b;
    }
    const score = ab / Math.sqrt(aa * bb || 1);
    if (score > best) {
      lag = d;
      best = score;
    }
  }
  return {
    samples: lag,
    correlation: best,
    ms: lag / 48,
    ok: Math.abs(lag) <= 240 && best > 0.6,
  };
}
export function auditAudio({ reference, encoded, stream, loop = false }) {
  stream ??= JSON.parse(execFileSync("ffprobe", ["-v", "error", "-select_streams", "a:0",
    "-show_entries", "stream=channels,sample_rate,duration", "-of", "json", encoded])).streams[0];
  if (!stream) throw Error("missing encoded audio stream");
  const decode = (file) => {
    const buf = execFileSync(
      "ffmpeg",
      [
        "-v",
        "error",
        "-i",
        file,
        "-vn",
        "-ar",
        "48000",
        "-ac",
        "2",
        "-f",
        "f32le",
        "-",
      ],
      { maxBuffer: 256 * 1024 * 1024 },
    );
    return new Float32Array(buf.buffer, buf.byteOffset, buf.length / 4);
  };
  const master = decode(reference),
    aac = decode(encoded),
    trim = aac.subarray(0, master.length);
  const masterSignal = signalAudit(master);
  const signal = signalAudit(trim, { loop });
  // Silence has no correlation peak. Still check the container clock and padding.
  const silent = !masterSignal.peak && !signal.peak;
  const delay = silent ? { samples: null, ms: null, correlation: null, silent, ok: true }
    : groupDelay(master, trim);
  const padding = (aac.length - master.length) / 2;
  const channels = stream.channels, sampleRate = Number(stream.sample_rate);
  const duration = Number(stream.duration), masterDuration = masterSignal.samples / 48000;
  const fail = new Set(signal.fail);
  if (channels !== 2 || sampleRate !== 48000) fail.add("format");
  if (!Number.isFinite(duration) || Math.abs(duration - masterDuration) > .001) fail.add("duration");
  if (padding < 0 || padding >= 2048 || !delay.ok) fail.add("sync");
  const sync = { channels, sampleRate, duration, masterDuration, masterSignal, signal, padding, delay };
  return { sync, fail: [...fail], master, trim };
}

export function auditSfx({ cues = [], path, audit, ...options }) {
  const { sync, fail: common, master, trim } = audit ?? auditAudio(options);
  const fail = new Set(common);
  const result = { version: "sfx-v1", cues, ...sync };
  if (cues.length) {
    result.master = spectrum(master);
    result.aac = spectrum(trim);
    for (const scan of [result.master, result.aac, ...cues.map(c => c.spectrum?.processed)])
      for (const code of scan?.fail ?? []) fail.add(code);
    if (cues.some(c => Math.abs(c.actual - c.target) > 1)) fail.add("sync");
  }
  result.fail = [...fail];
  if (path) writeFileSync(path, JSON.stringify(result, null, 2) + "\n");
  return result;
}

export function loudnessReview({ normalization, tracks, encoded }, duration) {
  const normalization_type = normalization.second?.normalization_type ?? normalization.mode;
  const result = { normalization_type };
  if (duration >= 3 && (tracks.music || tracks.voice) && normalization_type !== "short-or-silent") {
    result.deviationLU = Number((encoded.lufs + 16).toFixed(2));
    if (Math.abs(result.deviationLU) > .5)
      result.note = `AAC ${encoded.lufs} LUFS outside -16 ± 0.5 LUFS (${normalization_type})`;
  }
  return result;
}
