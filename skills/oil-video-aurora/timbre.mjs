import { biquad } from "../../scripts/music.mjs";

const rate = 48000, tau = Math.PI * 2;
const decay = (t, seconds) => Math.exp(-t / seconds);
const arch = u => Math.sin(Math.PI * u) ** 2;

// seconds, body Hz, attack ms, decay ms, low-pass Hz, event peak dBFS.
export const voices = {
  key:     [.092, 280, 4, 18, 2300, -17],
  click:   [.096, 320, 4, 20, 2200, -15],
  grab:    [.136, 245, 6, 30, 1900, -18],
  release: [.122, 335, 7, 34, 2000, -21],
  bump:    [.205, 125, 7, 43, 1250, -11],
  sheet:   [.32, 640, 12, 50, 3400, -20],
  slide:   [.4, 540, 15, 62, 2800, -21],
  air:     [2, 400, 90, 80, 2650, -21],
  glide:   [.42, 290, 65, 60, 2450, -18],
  sheen:   [.68, 460, 75, 70, 2500, -21],
  tone:    [.65, 330, 18, 145, 2100, -21],
  pad:     [4, 110, 110, 700, 1900, -24],
};

const ramp = u => arch(.5 * Math.min(1, Math.max(0, u)));
export function voice(e, start, n) {
  const [, hz, attack, decayMs, cutoff, db] = voices[e.type];
  const hit = e.type === "bump", paper = ["sheet","slide"].includes(e.type);
  const swell = ["air","glide","sheen","pad"].includes(e.type);
  const pitched = ["tone","pad"].includes(e.type);
  const sustain = e.type === "tone";
  const f = Math.min(e.freq ?? hz, pitched ? 660 : hit ? 180 : 700);
  // Damp narrow modes above the body, especially on high transpositions.
  const modes = [1, 1.53, 2.34].map((ratio, i) =>
    biquad("band", f * ratio, f * ratio > 1200 || swell ? 1.1 : [2.8, 4.2, 1.1][i]));
  const high = biquad("high", hit ? 48 : 85);
  const a = biquad("low", cutoff, .5412), b = biquad("low", cutoff, 1.3066);
  const samples = new Float32Array(n);
  let seed = start + 871, peak = 0;
  for (let i = 0; i < n; i++) {
    const t = i / rate, u = i / n;
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const x = seed / 2147483648 - 1;
    const body = (paper ? .65 : 1) * modes[0](x) + .29 * modes[1](x)
      + (paper ? .55 : .20) * modes[2](x);
    const env = ramp(i / (48 * attack)) * ramp((n - 1 - i) / 480)
      * (swell ? arch(u) : decay(t, decayMs / 1000));
    const p = tau * t * f;
    const harmonic = Math.sin(p) + .16 * Math.sin(2.003 * p) * decay(t, sustain ? .145 : .028)
      + .05 * Math.sin(3.01 * p) * decay(t, sustain ? .100 : .012);
    const v = pitched ? .24 * harmonic + .11 * body : hit ? body + .045 * harmonic : body;
    samples[i] = env * b(a(high(v)));
    peak = Math.max(peak, Math.abs(samples[i]));
  }
  const gain = 10 ** (db / 20) / Math.max(peak, 1e-8);
  return { wave: samples, trim: gain };
}
