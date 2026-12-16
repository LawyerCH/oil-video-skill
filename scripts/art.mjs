import { auditContinuity } from "./continuity-audit.mjs";

// The 96 × 54 plane is retained for the original style metrics only.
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

// Include the crossing itself, even when declared as a cut.
function measureCut({ at, frame, points }, fps) {
  if (!Array.isArray(points) || points.length < 4 ||
    !points.every(p => Number.isFinite(p?.x) && Number.isFinite(p?.y)))
    throw Error("invalid peakCut points");
  const steps = points.slice(1).map(({ x, y }, i) => {
    const dx = x - points[i].x, dy = y - points[i].y;
    return { dx, dy, speed: Math.hypot(dx, dy) * fps };
  });
  const a = steps.at(-3), crossing = steps.at(-2), b = steps.at(-1);
  const peak = Math.max(...steps.slice(0, -2).map(s => s.speed));
  const ratio = b.speed / a.speed;
  const angle = Math.acos(Math.min(1, Math.max(-1,
    (a.dx * b.dx + a.dy * b.dy) * fps ** 2 / (a.speed * b.speed)))) * 180 / Math.PI;
  const matched = [a, b].every(v => {
    const r = crossing.speed / v.speed;
    return r >= .8 && r <= 1.25 && (crossing.dx * v.dx + crossing.dy * v.dy) * fps ** 2 >
      .8660254 * crossing.speed * v.speed;
  });
  return { at, frame, out: a.speed, crossing: crossing.speed, in: b.speed, peak, ratio, angle,
    pass: matched && a.speed >= 270 && a.speed >= .9 * peak && ratio >= .8 && ratio <= 1.25 && angle < 30 };
}

// Camera displacement in screen pixels at every output frame.
// Ignore sub-pixel settling and sustained acceleration, including a genuine whip.
export function cameraJumps({ short, steps }, edits = new Set()) {
  if (!(short > 0) || !steps.every(d => Number.isFinite(d) && d >= 0))
    throw Error("invalid camera track");
  const jumps = [];
  for (let i = 1; i < steps.length; i++) {
    if (edits.has(i) || steps[i] < .01 * short) continue;
    const neighbor = j => edits.has(j) ? 0 : steps[j] ?? 0;
    const before = neighbor(i - 1), after = neighbor(i + 1);
    if (steps[i] > 2.5 * Math.max(before, after))
      jumps.push({ frame: i, before, displacement: steps[i], after });
  }
  return jumps;
}

export function audit({ frames, beatPlan, scale, duration, family, camera, artWaiver = {}, peakCuts = [], fps = 60, samples, encoded }) {
  if (!Object.hasOwn(NEED, family)) throw new Error("unknown art family: " + family);
  const fail = [], waived = {};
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
  const need = NEED[family];
  const burst = beatPlan.flatMap(({ t, kind }, i) => {
    if (kind !== "burst") return [];
    const start = Math.max(0, Math.ceil(t * frames.length / duration) - 1);
    const end = Math.ceil((t + beats[i]) * frames.length / duration) - 1;
    const peak = Math.max(0, ...energy.slice(start, end));
    return [{ t, peak, ratio: peak / median }];
  });
  const peakCut = peakCuts.map(c => measureCut(c, fps));
  function check(rule, bad) {
    if (!bad || duration < 8) return;
    if (typeof artWaiver[rule] === "string" && artWaiver[rule].trim()) waived[rule] = artWaiver[rule];
    else fail.push(rule);
  }
  check("evenPacing", !beats.length || spread(beats) < 2.5 || Math.min(...beats) > 1.2 ||
    Math.max(...beats) < 2 || beats.some((_, i) => i >= 2 && spread(beats.slice(i - 2, i + 1)) < 1.2));
  check("flatMotion", p95 / median < 5 || hold < .2 || hold > .65);
  check("flatScale", spread(scale) < need);
  check("deadCenter", centered > .5 || cells < 3);
  check("noBleed", bleed < .08);
  // A high-contrast logotype on white can carry a sparse opening (promo-v2).
  const minimum = family === "white" && sigma >= 24 ? .017 : .12;
  check("weakOpen", masks[0].coverage < minimum || sigma < 18);
  check("burst", burst.some(b => b.ratio < 5));
  check("peakCut", peakCut.some(c => !c.pass));
  // Continuity applies to short films, and cannot be waived by a style exception.
  const canvas = samples && auditContinuity(samples);
  const continuity = encoded ? auditContinuity({ ...samples, ...encoded }) : canvas;
  // Only verified edits may break a camera trajectory. Scene markers alone never do.
  const edits = new Set();
  for (const b of samples?.bridges ?? []) {
    if (b.kind !== "cut" && b.kind !== "worldCut") continue;
    if ([canvas, continuity].every(r => !r.events.some(e => e.key === b.id)))
      edits.add(b.atFrame);
  }
  const jumps = camera ? cameraJumps(camera, edits) : [];
  if (jumps.length) fail.push("cameraJump");
  for (const code of new Set([...(canvas?.fail ?? []), ...(continuity?.fail ?? [])])) fail.push(code);
  return { continuity, canvas: encoded ? canvas : undefined, beats, burst, peakCut, cameraJumps: jumps, cameraSteps: camera?.steps, motion: { ratio: p95 / median, hold, median, p95 }, scale: spread(scale), centered, cells, bleed,
    open: { coverage: masks[0].coverage, sigma, bg }, fail, waived };
}
