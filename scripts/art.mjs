// Descriptive art/motion statistics only. No aesthetic-police blocking gates.
const q = (a, p) => [...a].sort((x, y) => x - y)[Math.floor(p * (a.length - 1))] ?? 0;
const spread = (a) => Math.max(...a) / Math.min(...a);
function mask(frame, bg) {
  let left = 96, right = -1, top = 54, bottom = -1, sx = 0, sy = 0, n = 0;
  for (let i = 0; i < frame.length; i++) {
    if (Math.abs(frame[i] - bg) <= 24) continue;
    const x = i % 96, y = Math.floor(i / 96);
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
    sx += x + .5;
    sy += y + .5;
    n++;
  }
  const x = sx / n / 96, y = sy / n / 54;
  return {
    coverage: n / frame.length,
    center: x >= .45 && x <= .55 && left >= 14 && right <= 81 && top >= 8 && bottom <= 45,
    cell: n ? Math.floor(x * 3) + Math.floor(y * 3) * 3 : null,
    bleed: [left === 0, right === 95, top === 0, bottom === 53].filter(Boolean).length >= 2,
  };
}

const NEED = { white: 1.5, desk: 1.5, aurora: 2.2, swiss: 8, editorial: 1.5, prism: 1.5 };

export function audit({ frames, beatPlan = [], scale = [1], duration, family }) {
  if (!Object.hasOwn(NEED, family)) throw new Error("unknown art family: " + family);
  const starts = beatPlan.map(b => b.t);
  const beats = starts.map((t, i) => (starts[i + 1] ?? duration) - t);
  const energy = frames.slice(1).map((f, i) =>
    f.reduce((s, v, j) => s + Math.abs(v - frames[i][j]), 0) / f.length);
  const p95 = q(energy, .95), median = Math.max(q(energy, .5), .001);
  const hold = energy.filter(e => e < .15 * p95).length / Math.max(1, energy.length);
  const first = frames[0];
  const corners = [first[0], first[95], first.at(-96), first.at(-1)];
  const count = v => corners.filter(x => x === v).length;
  const bg = corners.reduce((best, value) => count(value) > count(best) ? value : best);
  const masks = frames.map(f => mask(f, bg));
  const mean = first.reduce((s, v) => s + v, 0) / first.length;
  const sigma = Math.sqrt(first.reduce((s, v) => s + (v - mean) ** 2, 0) / first.length);
  const cells = new Set(masks.map(m => m.cell).filter(c => c != null)).size;
  const centered = starts.filter((t, i) => masks[Math.min(frames.length - 1,
    Math.round((t + beats[i] / 2) * frames.length / duration))]?.center).length / Math.max(1, beats.length);
  const bleed = masks.filter(m => m.bleed).length / frames.length;
  return {
    beats,
    motion: { ratio: p95 / median, hold, median, p95 },
    scale: spread(scale),
    centered,
    cells,
    bleed,
    open: { coverage: masks[0].coverage, sigma, bg },
    fail: [],
    waived: {},
  };
}

// Kept outside report.warnings so --strict never promotes viewing notes to errors.
export function reviewNotes(framing, audio) {
  const notes = [`zoom ≥ 1.35 × ${(framing * 100).toFixed(1)}% · 水湖蓝微距参考 20–35%`];
  if (audio && !audio.tracks.voice && !audio.tracks.music && audio.normalization.mode === "dynamic")
    notes.push("警告：纯拟音触发 dynamic loudnorm，请检查底噪和归一化链路");
  return notes;
}
