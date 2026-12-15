import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const rate = 48000;
const tau = Math.PI * 2;
const decay = (t, seconds) => Math.exp(-t / seconds);
const arch = (u) => Math.sin(Math.PI * u) ** 2;

// Transposed direct form II. Recompute only when the centre frequency moves.
// The high shelf uses a fixed -4 dB asymptote and a maximally flat slope.
function biquad(type, frequency, q = Math.SQRT1_2) {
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
      } else if (type === "shelf") {
        const g = 10 ** (-4 / 20);
        const slope = Math.sqrt(2 * g) * k;
        b0 = (g + slope + k2) * norm;
        b1 = 2 * (k2 - g) * norm;
        b2 = (g - slope + k2) * norm;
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

// Analytic phase of an exponentially settling pitch, in seconds.
function strike(t, from, to, settle) {
  return Math.sin(tau * (to * t + (from - to) * settle * -Math.expm1(-t / settle)));
}

// Each factory owns its filter history. t is elapsed time, u is event progress.
const voices = {
  key: [0.085, 850, (f) => {
    const cap = biquad("band", 2350, 1.8);
    const hollow = biquad("band", f * 0.66, 5);
    const rim = biquad("band", f * 1.42, 6);
    return (t, u, x) => {
      const force = x * decay(t, 0.009);
      return 1.1 * cap(x) * decay(t, 0.0025)
        + 2.9 * hollow(force) + 1.9 * rim(force)
        + 0.19 * strike(t, f * 0.84, f * 0.61, 0.003) * decay(t, 0.012);
    };
  }],
  click: [0.064, 105, (f) => {
    const contact = biquad("band", 3450, 3.2);
    return (t, u, x) => 3.4 * contact(x) * decay(t, 0.0016)
      + 0.32 * strike(t, 2 * f, f, 0.006) * decay(t, 0.022);
  }],
  bump: [0.19, 56, (f) => (t) =>
    (1 - decay(t, 0.0018)) * decay(t, 0.036)
    * (0.41 * strike(t, 2.14 * f, f, 0.013) + 0.05 * Math.sin(tau * 42 * t))],
  tone: [0.65, 740, (f) => {
    const warm = biquad("low", 3400);
    const width = biquad("low", 3400);
    return (t, u, x, stereo) => {
      const p = tau * f * t;
      const attack = arch(0.5 * Math.min(1, t / 0.006));
      const body = 0.225 * attack * decay(t, 0.12);
      const upper = 0.6 * Math.sin(2.006 * p) + 0.33 * Math.sin(3.91 * p)
        + 0.16 * Math.sin(5.18 * p);
      stereo.side = width(body * 0.11 * (Math.sin(1.003 * p) - Math.sin(0.997 * p)));
      return warm(body * (0.68 * Math.sin(p) + 0.52 * Math.sin(0.5 * p))
        + attack * 0.225 * upper * decay(t, 0.035));
    };
  }],
  grab: [0.15, 230, (f) => {
    const felt = biquad("band", 720, 1.1);
    return (t, u, x) => (1 - decay(t, 0.003)) * decay(t, 0.024)
      * (0.29 * strike(t, f * 0.72, f, 0.019) + 0.42 * felt(x));
  }],
  release: [0.12, 185, (f) => {
    const face = biquad("band", 960, 2.3);
    const desk = biquad("band", 460, 2.7);
    return (t, u, x) => {
      const s = Math.max(0, t - 0.016);
      return (1.55 * face(x) + 0.17 * strike(t, 2 * f, f, 0.005)) * decay(t, 0.008)
        + (0.98 * desk(x) + 0.16 * strike(s, f, 0.7 * f, 0.01))
          * (1 - decay(s, 0.001)) * decay(s, 0.018);
    };
  }],
  glide: [0.42, 140, (f) => {
    const wind = biquad("band", f, 1.25);
    const soft = biquad("low", 750);
    return (t, u, x) => arch(u) * (0.39 * soft(wind(x, f + 200 * arch(u) + 40 * u))
      + 0.014 * Math.sin(tau * f * 0.56 * t));
  }],
  sheet: [0.32, 220, (f) => {
    const page = biquad("band", f, 1.05);
    const edge = biquad("band", 1200, 2);
    const soft = biquad("low", 2450);
    return (t, u, x) => {
      const sweep = arch(u ** 1.35);
      const flick = Math.exp(-(((u - 0.64) / 0.105) ** 2));
      return soft(0.61 * sweep * page(x, f + 420 * sweep)
        + 0.26 * flick * edge(x, 2100 - 1300 * u));
    };
  }],
  sheen: [0.68, 460, (f) => {
    const silk = biquad("band", 900, 1.5);
    const soft = biquad("low", 2900);
    return (t, u, x) => {
      const p = tau * f * t;
      const shimmer = Math.sin(p) + 0.52 * Math.sin(1.502 * p) + 0.26 * Math.sin(2.01 * p);
      return arch(u) * soft(0.29 * silk(x, 900 + 1350 * u) + 0.022 * arch(u) * shimmer);
    };
  }],
  slide: [0.4, 480, (f) => {
    const touch = biquad("band", f, 3);
    const soft = biquad("low", 1100);
    return (t, u, x) => 0.32 * arch(u) * soft(touch(x, f + 210 * arch(u)));
  }],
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

// Staggered prime delays (7–28 ms). Feed a little of the opposite return
// back through the damped taps. No long diffuse reverb tail.
function room() {
  const taps = [347, 503, 727, 1013, 1361].map((length, i) => ({
    line: new Float64Array(length),
    index: 0,
    damp: biquad("low", 4100 - 450 * i),
    weight: [0.64, 0.53, -0.4, 0.31, -0.23][i],
  }));
  let left = 0, right = 0;
  return (mix, i) => {
    const l = mix[i] + right * 0.09;
    const r = mix[i + 1] + left * 0.09;
    left = right = 0;
    for (let j = 0; j < taps.length; j++) {
      const tap = taps[j];
      const reflected = tap.damp(tap.line[tap.index]) * tap.weight;
      if (j % 2) left += reflected;
      else right += reflected;
      tap.line[tap.index] = j % 2 ? r : l;
      tap.index = (tap.index + 1) % tap.line.length;
    }
    mix[i] += left * 0.11;
    mix[i + 1] += right * 0.11;
  };
}

function master(mix, masterGain) {
  const reflect = room();
  const clean = [0, 1].map(() => {
    const high = biquad("high", 35);
    const shelf = biquad("shelf", 9000);
    return (x) => shelf(high(x));
  });
  let peak = 0, sum = 0;
  for (let i = 0; i < mix.length; i++) {
    if (i % 2 === 0) reflect(mix, i);
    const v = clean[i % 2](mix[i]);
    if (!Number.isFinite(v)) throw Error("non-finite audio sample");
    mix[i] = v;
    peak = Math.max(peak, Math.abs(v));
    sum += v * v;
  }
  const trim = Math.min(1.08, 1.4 / peak, 0.085 / Math.sqrt(sum / mix.length));
  for (let i = 0; i < mix.length; i++)
    mix[i] = masterGain * 0.89 * Math.tanh(mix[i] * trim / 0.89);
}

export function synth(plan) {
  validate(plan);
  const frames = Math.round(plan.duration * rate);
  const mix = new Float64Array(frames * 2);
  for (const [index, e] of plan.events.entries()) {
    const [length, frequency, create] = voices[e.type];
    const voice = create(e.freq ?? frequency);
    const noise = pink(Math.imul(index + 1, 2654435761));
    const stereo = { side: 0 };
    const n = (e.duration ?? length) * rate;
    const start = Math.round(e.t * rate);
    const pan = e.pan ?? 0;
    for (let i = 0; i < n && i + start < frames; i++) {
      const u = i / n;
      const angle = (1 + pan + ((e.endPan ?? pan) - pan) * u) * Math.PI / 4;
      const mid = voice(i / rate, u, noise(), stereo);
      const level = (e.gain ?? 1) * Math.min(1, i / 12, (n - i) / 240);
      mix[(i + start) * 2] += level * (mid + stereo.side) * Math.cos(angle);
      mix[(i + start) * 2 + 1] += level * (mid - stereo.side) * Math.sin(angle);
    }
  }
  master(mix, plan.masterGain ?? 1);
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
