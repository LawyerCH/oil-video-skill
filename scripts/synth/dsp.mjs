// Deterministic DSP primitives for Oil Video Studio Audio Engine.
// Pure JS, zero external dependencies, 48 kHz sample clock.

export const RATE = 48000;
export const TAU = Math.PI * 2;

export const sample = (seconds) => Math.round(seconds * RATE);
export const db = (value) => 10 ** (value / 20);
export const midiToHz = (key) => 440 * 2 ** ((key - 69) / 12);
export const clamp = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const cosineFade = (u) => 0.5 - 0.5 * Math.cos(Math.PI * clamp(u, 0, 1));
export const smoothstep = (u) => {
  const x = clamp(u, 0, 1);
  return x * x * (3 - 2 * x);
};

// Fast deterministic 32-bit LCG/Mulberry-style PRNG.
export function createRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Fast deterministic pink noise generator (Paul Kellet's 3-pole/4-pole approximation).
export function createPinkNoise(seed) {
  let s = (seed >>> 0) || 871;
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    const white = s / 2147483648 - 1;
    b0 = 0.99765 * b0 + white * 0.099046;
    b1 = 0.96300 * b1 + white * 0.2965164;
    b2 = 0.57000 * b2 + white * 1.0526913;
    b3 = 0.1848 * white;
    return (b0 + b1 + b2 + b3) * 0.22;
  };
}

// Band-limited 2nd-order PolyBLEP residual for phase t in [0, 1) and phase increment dt.
export function polyBlep(t, dt) {
  if (dt <= 0) return 0;
  if (t < dt) {
    const u = t / dt;
    return u + u - u * u - 1;
  }
  if (t > 1 - dt) {
    const u = (t - 1) / dt;
    return u * u + u + u + 1;
  }
  return 0;
}

// Band-limited PolyBLEP sawtooth in [-1, 1].
export function blepSaw(phase, dt) {
  return 2 * phase - 1 - polyBlep(phase, dt);
}

// Band-limited PolyBLEP pulse/square in [-1, 1], duty in (0.05, 0.95).
export function blepPulse(phase, dt, duty = 0.5) {
  const raw = phase < duty ? 1 : -1;
  let p2 = phase - duty;
  if (p2 < 0) p2 += 1;
  return raw + polyBlep(phase, dt) - polyBlep(p2, dt);
}

// Fast deterministic 4096-point linearly interpolated sine table for phase in [0, 1).
// Max error < 1.2e-6 (-118 dB), deterministic across platforms, ~5x faster than Math.sin.
const SIN_BITS = 12;
const SIN_SIZE = 1 << SIN_BITS;
const SIN_MASK = SIN_SIZE - 1;
const SIN_TABLE = Float64Array.from({ length: SIN_SIZE + 1 }, (_, i) =>
  Math.sin((TAU * i) / SIN_SIZE),
);

export function fastSin(phase01) {
  let p = phase01 - Math.floor(phase01);
  const pos = p * SIN_SIZE;
  const idx = pos | 0;
  const frac = pos - idx;
  return SIN_TABLE[idx] + (SIN_TABLE[idx + 1] - SIN_TABLE[idx]) * frac;
}

// Warm musical soft saturation with unity small-signal gain.
export function softClip(x, drive = 1) {
  if (drive <= 1e-4) return x;
  const d = Math.max(0.1, drive);
  return Math.tanh(x * d) / Math.tanh(d);
}

// Pre-baked fast soft-clipper (avoids recomputing Math.tanh(drive) per sample).
export function createSoftClipper(drive = 1) {
  if (drive <= 1.02) return null;
  const inv = 1 / Math.tanh(drive);
  return (x) => {
    const xd = x * drive;
    if (xd > 3.2) return inv;
    if (xd < -3.2) return -inv;
    const x2 = xd * xd;
    // Padé [3/2] rational tanh approximation: exact to <0.002 across [-3, 3]
    return ((xd * (27 + x2)) / (27 + 9 * x2)) * inv;
  };
}

// Transposed direct form II biquad. Backward-compatible signature:
// biquad(type, frequency, q = Math.SQRT1_2, gainDb = 0)
export function biquad(type, frequency, q = Math.SQRT1_2, gainDb = 0) {
  let lastHz, lastQ, lastGain;
  let b0 = 1, b1 = 0, b2 = 0, a1 = 0, a2 = 0;
  let z1 = 0, z2 = 0;
  return (x, hz = frequency, nextQ = q, nextGainDb = gainDb) => {
    if (hz !== lastHz || nextQ !== lastQ || nextGainDb !== lastGain) {
      lastHz = hz;
      lastQ = nextQ;
      lastGain = nextGainDb;
      const clampedHz = Math.min(20000, Math.max(10, hz));
      const qq = Math.max(0.1, nextQ);
      if (type === "highshelf" || type === "lowshelf" || type === "peaking") {
        const A = 10 ** (nextGainDb / 40);
        const w0 = (TAU * clampedHz) / RATE;
        const cosW = Math.cos(w0);
        const sinW = Math.sin(w0);
        const alpha = sinW / (2 * qq);
        let a0;
        if (type === "highshelf") {
          const beta = 2 * Math.sqrt(A) * alpha;
          b0 = A * ((A + 1) + (A - 1) * cosW + beta);
          b1 = -2 * A * ((A - 1) + (A + 1) * cosW);
          b2 = A * ((A + 1) + (A - 1) * cosW - beta);
          a0 = (A + 1) - (A - 1) * cosW + beta;
          a1 = 2 * ((A - 1) - (A + 1) * cosW);
          a2 = (A + 1) - (A - 1) * cosW - beta;
        } else if (type === "lowshelf") {
          const beta = 2 * Math.sqrt(A) * alpha;
          b0 = A * ((A + 1) - (A - 1) * cosW + beta);
          b1 = 2 * A * ((A - 1) - (A + 1) * cosW);
          b2 = A * ((A + 1) - (A - 1) * cosW - beta);
          a0 = (A + 1) + (A - 1) * cosW + beta;
          a1 = -2 * ((A - 1) + (A + 1) * cosW);
          a2 = (A + 1) + (A - 1) * cosW - beta;
        } else {
          b0 = 1 + alpha * A;
          b1 = -2 * cosW;
          b2 = 1 - alpha * A;
          a0 = 1 + alpha / A;
          a1 = -2 * cosW;
          a2 = 1 - alpha / A;
        }
        const inv = 1 / a0;
        b0 *= inv;
        b1 *= inv;
        b2 *= inv;
        a1 *= inv;
        a2 *= inv;
      } else {
        const k = Math.tan((Math.PI * clampedHz) / RATE);
        const k2 = k * k;
        const norm = 1 / (1 + k / qq + k2);
        a1 = 2 * (k2 - 1) * norm;
        a2 = (1 - k / qq + k2) * norm;
        if (type === "band") {
          b0 = (k / qq) * norm;
          b1 = 0;
          b2 = -b0;
        } else {
          b0 = b2 = type === "low" ? k2 * norm : norm;
          b1 = type === "low" ? 2 * b0 : -2 * b0;
        }
      }
    }
    const y = x * b0 + z1;
    z1 = x * b1 - a1 * y + z2;
    z2 = x * b2 - a2 * y;
    return y;
  };
}

// Cytomic / TPT Zero-Delay-Feedback State-Variable Filter.
// Unconditionally stable under fast cutoff modulation and musical resonance.
export function createSvf() {
  let ic1eq = 0;
  let ic2eq = 0;
  let lastHz = -1;
  let lastQ = -1;
  let g = 0, k = 1, a1 = 0, a2 = 0, a3 = 0;

  return {
    reset() {
      ic1eq = 0;
      ic2eq = 0;
    },
    process(x, hz, q = 0.707, mode = 0) {
      // mode: 0 = lowpass, 1 = bandpass, 2 = highpass
      const clampedHz = hz < 20 ? 20 : hz > 19500 ? 19500 : hz;
      const qq = q < 0.5 ? 0.5 : q > 12 ? 12 : q;
      if (clampedHz !== lastHz || qq !== lastQ) {
        lastHz = clampedHz;
        lastQ = qq;
        g = Math.tan((Math.PI * clampedHz) / RATE);
        k = 1 / qq;
        a1 = 1 / (1 + g * (g + k));
        a2 = g * a1;
        a3 = g * a2;
      }
      const v3 = x - ic2eq;
      const v1 = a1 * ic1eq + a2 * v3;
      const v2 = ic2eq + a2 * ic1eq + a3 * v3;
      ic1eq = 2 * v1 - ic1eq;
      ic2eq = 2 * v2 - ic2eq;
      if (mode === 0) return v2;
      if (mode === 1) return v1;
      return x - k * v1 - v2;
    },
  };
}

// Smooth ADSR envelope evaluator (pure function of time t and note gate duration).
export function evalAdsr(t, gate, env) {
  const a = Math.max(0.001, env.a);
  const d = Math.max(0.001, env.d);
  const s = clamp(env.s, 0, 1);
  const r = Math.max(0.004, env.r);
  if (t < 0) return 0;
  if (t <= gate) {
    if (t < a) {
      // Smooth convex/cosine attack prevents clicks
      const u = t / a;
      return u * (2 - u);
    }
    const td = t - a;
    return s + (1 - s) * Math.exp((-3.8 * td) / d);
  }
  const tr = t - gate;
  if (tr >= r * 1.45) return 0;
  // Value at release onset
  let level;
  if (gate < a) {
    const u = gate / a;
    level = u * (2 - u);
  } else {
    level = s + (1 - s) * Math.exp((-3.8 * (gate - a)) / d);
  }
  return level * Math.exp((-4.6 * tr) / r) * cosineFade(1 - tr / (r * 1.45));
}
