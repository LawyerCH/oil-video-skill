import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { auditContinuity, createPixelAudit } from "../scripts/continuity-audit.mjs";
import { audit } from "../scripts/art.mjs";
import "../engine/motion.js";
import "../engine/continuity.js";
import "../engine/kinetic-type.js";
import "../engine/camera.js";

const fixture = JSON.parse(readFileSync(new URL("./continuity-v2.json", import.meta.url)));
const { fps, frames, k, viewport: [width, height] } = fixture;
const { continuity: C, kineticType, project, pivotPose } = OilVideo;
const run = kineticType.compile({ text: "a", start: 3 / fps, measure: () => 48 });
function scene(speed = 20) {
  const bridges = [{ id: "move", atFrame: k, key: "phone", peakKey: "phone", carry: [{ key: "phone" }] }];
  const trace = Array.from({ length: frames }, (_, n) => {
    const x = 300 + speed * n;
    const corners = [[x - 80, 200], [x + 80, 200], [x + 80, 600], [x - 80, 600]];
    const center = [x, 400];
    const taps = C.shutter({ t: n / fps, fps, frames }).map(tap => ({ ...tap, evaluated: tap.t }));
    return { n, pts: n / fps, bridgeIds: ["move"], camera: [...corners, center], taps, maskStats: [],
      objects: [{ key: "phone", role: "surface", w: 160, h: 400, center, corners, alpha: 1, visible: 1, contentKey: "page" }],
      types: [{ ...run.at(n / fps), caret: true }] };
  });
  const decoded = trace.map(() => ({ M: 0, C: 0, T: 0, delta: 0, chroma: 0 }));
  return { frames, fps, width, height, bridges, trace, decoded };
}

for (const { name, speed } of fixture.positive) test("shared continuity accepts " + name, () => {
  const report = auditContinuity(scene(speed));
  assert.deepEqual(report.events, []);
});

test("declarative worldCut isolates the incoming shutter and preserves snap timing", () => {
  const edit = fixture.edits.worldCut;
  const move = { id: "launch", key: "card", atFrame: k, pre: 0, post: 10, timing: "snap" };
  const plan = C.compile({ fps, frames, bridges: [edit, move] });
  const taps = plan.shutter({ t: k / fps, taps: 5 });
  assert.equal(taps.length, 3);
  assert.ok(taps.every(tap => tap.t >= k / fps && tap.weight === 1 / 3));
  assert.ok(plan.shutter({ t: (k - .1) / fps }).every(tap => tap.t < k / fps));
  const sample = plan.at((k + 2) / fps, { width, height }, (_, t) =>
    ({ x: t <= k / fps ? 0 : 324, y: 0, w: 100, h: 100 }));
  assert.equal(sample.local.launch.phase, OilVideo.ease.snap(.2));
  assert.ok(Math.abs(sample.shared.card.x - 324 * OilVideo.ease.snap(.2)) < 1e-8);
  assert.throws(() => C.compile({ fps, frames, bridges: [{ ...edit, shutterIsolation: false }] }), /invalid cut/);
});

for (const [name, code] of fixture.negative) test(name + " rejects with " + code, () => {
  const sample = scene();
  const { bridges, trace, decoded } = sample;
  const frame = trace[k], o = frame.objects[0];
  const child = { ...o, key: "child", host: "phone" };
  switch (name) {
    case "reverse500":
      for (const f of trace.slice(k)) for (const point of f.camera) point[0] -= 500;
      break;
    case "width150":
      for (const f of trace.slice(k)) {
        const p = f.objects[0];
        p.w *= 1.5;
        for (const corner of p.corners) corner[0] = p.center[0] + (corner[0] - p.center[0]) * 1.5;
      }
      break;
    case "swapY": decoded[k].delta = 42; break;
    case "swapUV": decoded[k].chroma = 50; break;
    case "twoFrames": trace[k + 1].objects[0].visible = 0;
    // fall through
    case "oneFrame": o.visible = 0; break;
    case "orphanSelection": frame.objects.push({ ...child, role: "selection", host: "missing" }); break;
    case "fakeCarry": bridges[0].carry = [{ key: "missing" }]; break;
    case "unregistered": frame.unregistered = ["title"]; break;
    case "wrongPTS": frame.pts += 1 / fps; break;
    case "missingLayer": frame.objects = []; break;
    case "maskTop": frame.maskStats.push({ swap: true, coverage: 1, blocks: [0, 1] }); break;
    case "centerOnly": frame.taps = Array(5).fill(frame.taps[2]); break;
    case "missingCaret": frame.types[0].caret = false; break;
    case "frozenCaret": trace.forEach(f => f.types[0].caretX = 0); break;
    case "batchType": trace[3].types[0].glyphs[0].alpha = 1; break;
    case "contentSwap": o.contentKey = "new"; break;
    case "singleHandle": frame.objects.push({ ...child, role: "handle" }); break;
    case "seekDrift": Object.assign(frame, { seekHash: "a", repeatedHash: "b" }); break;
    case "missingTrace": delete frame.taps; break;
    default: assert.fail(name);
  }
  assert.ok(auditContinuity(sample).fail.includes(code));
});

test("short film cannot waive 15 → 600 even at a declared cut, or pop a phone at F519", () => {
  const samples = scene();
  for (const f of samples.trace.slice(k)) for (const p of f.camera) p[0] += 565;
  const plan = { duration: frames / fps, family: "white", beatPlan: [], scale: [1],
    frames: samples.decoded.map(() => new Uint8Array(5184)), samples,
    camera: { short: width, cuts: [k], steps: samples.trace.map(f => f.n === k ? 585 : 20) },
    peakCuts: [{ frame: k, points: [0, 4, 15, 600, 610].map(x => ({ x, y: 1 })) }],
    artWaiver: { motionDiscontinuity: "declared cut" } };
  assert.ok(audit(plan).fail.includes("motionDiscontinuity"));
  const test = scene(0);
  const long = Array.from({ length: 540 }, (_, n) => {
    const f = structuredClone(test.trace[k]);
    f.n = n;
    f.pts = n / fps;
    for (const tap of f.taps) tap.evaluated = tap.t = f.pts + tap.dt;
    f.types = [];
    if (n >= 519) f.objects.push({ ...f.objects[0], key: "bezel", role: "hardware" });
    return f;
  });
  const report = auditContinuity({ ...test, trace: long, frames: long.length, decoded: long.map(() => test.decoded[0]) });
  assert.deepEqual(report.fail, ["objectPop"]);
  assert.equal(report.events[0].n, 519);
});

test("luma, chroma and a two-frame flash are sampled at the real frame and loop", () => {
  for (const mode of ["luma", "chroma", "flash"]) {
    const scan = createPixelAudit({ width: 240, height: 240, loop: true });
    const sample = scene(0);
    for (let n = 0; n < frames; n++) {
      const x = Buffer.alloc(10800, 128);
      if (n >= k && (mode !== "flash" || n <= k + 1)) {
        if (mode === "chroma") x.fill(205, 3600);
        else x.fill(215, 0, 3600);
      }
      scan.add(x);
    }
    const decoded = scan.finish();
    const report = auditContinuity({ ...sample, decoded, loop: true, width: 240, height: 240 });
    assert.ok(report.events.some(e => e.n === k && e.code === "unbridgedCut"));
    if (mode === "flash") assert.ok(decoded.flashes.some(f => f.hold === 2));
    else assert.ok(report.events.some(e => e.n === 0 && e.code === "unbridgedCut"));
  }
});

test("log zoom and rotation leave the projected pivot on the target line at all subframes", () => {
  const a = { x: 540, y: 889, zoom: 1.026, yaw: -7, pitch: 5, roll: -4 };
  const b = { x: 578, y: 574, zoom: 1.54, yaw: 3, pitch: 3, roll: 1.2 };
  const pivot = { x: 632, y: 249 };
  const screen = pose => project(pivot, pose, width, height);
  for (let i = 0; i <= 180; i++) {
    const u = i / 180, pose = pivotPose(a, b, u, pivot, width, height);
    for (const key of ["x", "y"])
      assert.ok(Math.abs(screen(pose)[key] - OilVideo.lerp(screen(a)[key], screen(b)[key], u)) < 1e-8);
    assert.equal(pose.zoom, OilVideo.lnLerp(a.zoom, b.zoom, u));
  }
});

test("kinetic type keeps grapheme clusters, wrapping, atomic quantities and seek order", () => {
  const measure = s => [...new Intl.Segmenter().segment(s)].length * 36;
  const line = kineticType.compile({ text: "é🧑🏽‍💻，中文！！ABC", measure, layout: { maxWidth: 144 } });
  assert.deepEqual(line.at(2).glyphs.slice(0, 2).map(g => g.ch), ["é", "🧑🏽‍💻"]);
  assert.equal(line.lines.length, 3);
  const first = line.at(.34);
  line.at(3);
  assert.deepEqual(line.at(.34), first);
  const units = kineticType.compile({ groups: ["−12.5", " MB"], atomic: true, measure });
  assert.equal(units.events().length, 2);
  assert.throws(() => kineticType.compile({ text: "too long", end: .1, measure }), /typeBudget/);
});

test("morph and unshared whip stay reversible at fractional taps, including the loop", () => {
  const plan = C.compile({ fps, frames: 180, loop: true, bridges: [
    { id: "card", at: .501, key: "card", pre: 12, post: 12 },
    { id: "wipe", atFrame: 0, direction: [1, -1], pre: 12, post: 12 },
  ] });
  const at = n => plan.at(n / fps, { width, height }, (key, t) => ({
    x: 50 + 10 * t, y: 70, w: t < .5 ? 200 : 800, h: 120, radius: 80,
  }));
  assert.equal(plan.quantized[0].k, 30);
  assert.ok(Math.abs(at(30).shared.card.w - 400) < 1e-8);
  assert.ok(Math.abs(at(30).shared.card.radius - 60) < 1e-8);
  assert.equal(at(-12).mask.wipe.alpha(0, 0), 0);
  assert.equal(at(12).mask.wipe.alpha(width, height), 1);
  assert.equal(at(-.2).mask.wipe.edge, at(179.8).mask.wipe.edge);
  assert.throws(() => plan.at(.5, {}, () => null), /unresolved carry/);
  const frames = [29.8, 30.1, 179.83, 0, .01, 17, 42];
  const summarize = n => JSON.stringify(at(n));
  assert.deepEqual(frames.map(summarize), frames.toReversed().map(summarize).reverse());
});

test("180 degree shutter matches analytic moving point energy, centroid and 33-tap variance", () => {
  const moment = taps => {
    const trail = C.shutter({ t: 1, fps, taps });
    const integral = f => trail.reduce((sum, p) => sum + p.weight * f(p.dt * fps * 40), 0);
    assert.ok(Math.abs(integral(() => 1) - 1) < 1e-8);
    assert.ok(Math.abs(integral(x => x)) < 1e-8);
    return integral(x => x * x);
  };
  assert.ok(Math.abs(moment(33) - 400 / 12) < .04);
  assert.ok(Math.abs(moment(5) / moment(33) - 1) < .05);
  const seam = C.shutter({ t: 0, fps, frames, loop: true });
  assert.ok(seam[0].t > (frames - 1) / fps && seam.at(-1).t > 0);
  const edge = C.shutter({ t: 0, fps, frames });
  assert.equal(edge.length, 3);
  assert.ok(edge.every(p => p.t >= 0 && p.weight === 1 / 3));
});
