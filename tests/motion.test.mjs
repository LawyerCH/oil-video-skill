import { test } from "node:test";
import assert from "node:assert/strict";
import "../engine/motion.js";
import "../engine/trace.js";
import "../engine/continuity.js";
import "../engine/timeline.js";
import "../engine/camera.js";
import "../engine/cursors.js";
import "../engine/stage.js";

const M = globalThis.OilVideo;
const identity = {
  a: 1, b: 0, c: 0, d: 1, e: 0, f: 0,
  inverse() { return this; },
  multiply(m) { return m; },
};
function drawing() {
  const boxes = [], pixels = [], paths = [];
  const ctx = {
    globalAlpha: 1,
    matrix: identity,
    getTransform() { return this.matrix; },
    measureText(str) {
      const widths = { W: 39, i: 9, "把": 42, "一": 42, "👍": 42, "🏽": 12 };
      return { width: [...str].reduce((n, c) => n + (widths[c] ?? 20), 0) };
    },
    fillRect(...args) { pixels.push(args); },
    roundRect(...args) { boxes.push(args); },
    moveTo(...args) { paths.push(args); },
    lineTo(...args) { paths.push(args); },
    translate(...args) { paths.push(args); },
    rect() {}, clip() {}, save() {}, restore() {}, fillText() {}, beginPath() {},
    stroke() {}, fill() {}, scale() {}, quadraticCurveTo() {},
  };
  return { ctx, boxes, pixels, paths };
}

test("selection advances monotonically in reading order and tracks active row edge", () => {
  const tl = M.timeline(4).selectText("q", { start: 1, end: 3, fromLine: 1, toLine: 2 });
  const seen = new Set();
  let prevX = Infinity, prevY = Infinity;
  for (let tick = 480; tick >= 0; tick--) {
    const state = tl.at(1 + tick / 240);
    const { ctx, boxes } = drawing();
    const stage = M.stage(ctx);
    // Local (x, y) -> (8 - 2y, 10 + 2x).
    ctx.matrix = { a: 0, b: 2, c: -2, d: 0, e: 8, f: 10 };
    stage.promptCard(0, 0, 204, ["skip", "把一", "Wi👍🏽W", "skip"], {
      selection: state.selection("q"),
    });
    const { cursor } = state;
    assert.equal(cursor.type, "ibeam");
    const y = (8 - cursor.x) / 2;
    const fill = (cursor.y - 10) / 2 - 42;
    assert.ok(y >= 266 && y <= 352);
    const total = fill + (y === 352 ? 84 : 0);
    assert.ok(Math.abs(total - 204 * state.selection("q").progress) < 1e-9);
    assert.ok(total <= prevX + 1e-9 && y <= prevY + 1e-9);
    prevX = total;
    prevY = y;
    const rects = boxes.filter((b) => b[3] === 60);
    const activeY = y < 309 ? 266 : 352;
    const activeBox = rects.find((b) => Math.abs(b[1] - (activeY - 30)) < 1e-9);
    assert.ok(Math.abs(fill - (activeBox ? activeBox[0] + activeBox[2] - 42 : 0)) < 1e-9);
    if (activeY === 352) assert.equal(rects[0][2], 84);
    assert.ok(Math.abs(y - activeY) < 1e-9);
    seen.add(y + "/" + fill);
    if (tick === 480) assert.equal(fill, 120);
    if (tick === 0) assert.equal(fill, 0);
  }
  assert.equal(seen.size, 481);
  assert.throws(() => tl.selectText("bad", { start: 1, end: 2, fromLine: -1 }));
});

test("I-beam stem straddles hotspot without rotation or press displacement", () => {
  const { ctx, paths } = drawing();
  M.drawCursor(ctx, { type: "ibeam", x: 12, y: 38, vx: 400, press: 1 });
  assert.deepEqual(paths.slice(0, 3), [[12, 38], [0, -26], [0, 26]]);
  assert.equal(ctx.strokeStyle, "#070809");
});

test("lookahead, drift, explicit shutter and overlap are deterministic", () => {
  const tl = M.timeline(5, 1152, 1536).focus(1, { x: 800 })
    .scene(0, "a").scene(2, "b", { duration: 1 }).blur(4, 4.5);
  assert.ok(Math.abs(tl.camera(1).x - 800) < 15);
  assert.ok(tl.camera(3).x < tl.camera(3.5).x);
  const { dx, dy, u } = tl.at(2.5).scene().slide;
  assert.equal(dx, 1152);
  assert.equal(dy, 0);
  assert.ok(u > 0.5 && u < 1);
  assert.ok(tl.slideVelocity(2.5).x < -1000);
  assert.throws(() => tl.scene(2.9, "c"), /overlap/);
  assert.equal(tl.slideVelocity(3).x, 0);
  const order = [];
  const s = M.stage(drawing().ctx);
  for (const t of [1, 2.5, 3])
    s.scenes(tl.at(t), { a: () => order.push(0), b: () => order.push(1) });
  assert.deepEqual(order, [0, 0, 1, 1]);
  for (const t of [2.5, 4.25]) {
    const taps = M.shutter(t, tl.camera, 60, tl.blurring(t));
    assert.deepEqual(taps, [-2, -1, 0, 1, 2].map(k => k / 600));
  }
  assert.ok(M.shutter(3, tl.camera, 60, true, 100)[4] < 0.004);
});

test("reverse wash complements forward cells and has closed endpoints", () => {
  const tl = M.timeline(2).wash(1, 2, { reverse: true });
  assert.equal(tl.at(1.5).washes[0].reverse, true);
  function cells(u, reverse) {
    const { ctx, pixels } = drawing();
    M.stage(ctx).pixelWash(u, 1200, 1200, undefined, { reverse, alpha: true });
    return new Set(pixels.map(String));
  }
  const full = cells(1, false);
  assert.equal(cells(0, false).size, 0);
  assert.deepEqual(cells(0, true), full);
  assert.equal(cells(1, true).size, 0);
  const a = cells(0.5, true), b = cells(0.5, false);
  assert.ok(a.size + b.size > full.size);
  const mask = reverse => M.washGrid(.5, 1200, 1200, "#2447FF", { reverse }).blocks;
  const bg = mask(false), fg = mask(true);
  assert.ok(bg.every((v, i) => Math.abs(1 - v - fg[i]) < 1e-7));
  assert.deepEqual(new Set([...a, ...b]), full);
});

test("drag keeps a common grip and lands independently of subsequent cursor motion", () => {
  const tl = M.timeline(5).drag("x", {
    start: 1, end: 2, from: { x: 15, y: 20 }, to: { x: 180, y: 120 },
    anchor: { x: 26, y: 31 },
  }).click(2.1, 20, 30);
  assert.equal(tl.at(0).drag("x").x, 15);
  for (let i = 60; i < 120; i++) {
    const state = tl.at(i / 60), d = state.drag("x");
    assert.ok(d.active && !d.landed);
    assert.equal(d.x + d.anchor.x, state.cursor.x);
    assert.equal(d.y + d.anchor.y, state.cursor.y);
  }
  for (const time of [4, 2, 2.1]) {
    const d = tl.at(time).drag("x");
    assert.ok(!d.active && d.landed);
    assert.deepEqual([d.x, d.y, d.dx, d.dy], [180, 120, 165, 100]);
  }
  assert.throws(() => tl.click(1.5, 0, 0), /conflicting/);
  assert.throws(() => tl.drag(1, 2), /absolute/);
});

test("entry fades, rises and scales before settling", () => {
  const frame = (t) => {
    const { ctx, paths } = drawing();
    ctx.scale = (x) => paths.push(x);
    let alpha = 0;
    M.stage(ctx).enter(t, 1, () => { alpha = ctx.globalAlpha; });
    return [alpha, paths[0]?.[1], paths[1]];
  };
  assert.equal(frame(1)[0], 0);
  const [alpha, y, scale] = frame(1.08);
  assert.ok(alpha > 0 && alpha < 1 && y > 540 && scale < 1);
  assert.deepEqual(frame(5), [1, 540, 1]);
});

test("idle cursor fades and wakes for a button with a clear lower-right hit point", () => {
  const p = M.stage(drawing().ctx).button(0, 0, 300, 100, "运行");
  assert.deepEqual(p, M.buttonPoint(0, 0, 300, 100));
  assert.ok(p.x > 200 && p.y > 66 && p.x < 300 && p.y < 100);
  const tl = M.timeline(4).click(0, 0, 0).click(3, p.x, p.y).hideCursor(1, 2);
  assert.equal(tl.exportAudioPlan().masterGain, 0.3);
  assert.ok(tl.at(0.7).cursor.opacity > 0 && tl.at(0.7).cursor.opacity < 1);
  assert.equal(tl.at(1.5).hideCursor, true);
  assert.equal(tl.at(2.2).cursor.opacity, 0);
  assert.equal(tl.at(3).cursor.opacity, 1);
});

test("follow-through is bounded, directional and continuous at handoff", () => {
  const tl = M.timeline(12, 1152, 1536).focus(1, { x: 820, y: 600, zoom: 1.4, yaw: 12 }).focus(6, { x: 460 });
  const a = tl.camera(1.6), b = tl.camera(4);
  assert.ok(a.x > 820 && b.x > a.x && b.x < 850);
  assert.ok(b.y < a.y && b.zoom > a.zoom);
  assert.ok(b.yaw > 12 && b.yaw < 12.4);
  assert.ok(tl.camera(9).x < 460);
  const t = 6 - tl.lookahead, h = 1e-6;
  const v = (s) => (tl.camera(s + h).x - tl.camera(s).x) / h;
  assert.ok(Math.abs(v(t) - v(t - h)) < 0.1);
  tl.drift = 0;
  assert.equal(tl.camera(5).x, 820);
});

test("click approach peaks at impact and returns to the authored camera", () => {
  const tl = M.timeline(3, 800, 600).click(1, 700, 100);
  assert.deepEqual(tl.camera(0.7), tl.camera(1.5));
  assert.equal(tl.camera(1).x, 412);
  assert.equal(tl.camera(1).y, 292);
  assert.equal(tl.camera(1).zoom, 1.025);
  assert.ok(tl.camera(0.85).zoom > 1 && tl.camera(1.25).zoom < 1.025);
});

test("slide accelerates into a whip, then depth fades in place with one sound each", () => {
  const tl = M.timeline(6).scene(0, "a").scene(1, "b", { duration: 1 })
    .scene(3, "c", { direction: "in", duration: 1 }).scene(4, "d", { wash: true });
  const u = (v) => tl.at(1 + v).scene().slide.u;
  assert.ok(u(0.2) < 0.06 && u(0.5) - u(0.35) > 0.4 && u(0.8) > 0.95);
  assert.ok(Math.abs(tl.slideVelocity(1.44).x) > 3000);
  assert.deepEqual(tl.slideVelocity(3.2), { x: 0, y: 0 });
  assert.deepEqual(tl.exportAudioPlan().events.map(e => e.type), ["sheet", "sheet", "sheen", "sheen"]);
  const { ctx } = drawing();
  const scales = [];
  ctx.scale = x => scales.push(x);
  M.stage(ctx).scenes(tl.at(3.1), { b() {}, c() {} });
  assert.ok(scales[0] > 1 && scales[1] < 1);
  assert.ok(tl.at(3.2).hideCursor);
});

test("vertical cursor has early travel and a decaying bounded tilt", () => {
  const tl = M.timeline(2).cursor([{ t: 0, x: 10, y: 0 }, { t: 1, x: 10, y: 1000, cy: 500 }]);
  assert.ok(tl.at(0.5).cursor.y > 640);
  const c = tl.at(0.25).cursor;
  assert.equal(c.vx, 0);
  assert.ok(c.vy > 0 && tl.at(1.02).cursor.vy !== 0);
  assert.equal(tl.at(1.1).cursor.vy, 0);
});

test("wash advances diagonally without distant outliers and no 97-row repeat", () => {
  const { ctx, pixels } = drawing();
  M.stage(ctx).pixelWash(0.5, 200, 4000, undefined, { alpha: true });
  const set = new Set(pixels.map(([x, y]) => x + "," + y));
  const filled = (i, j) => Number(set.has(i * 10 + "," + j * 10));
  let horizontal = 0, vertical = 0, changed = 0, outliers = 0;
  for (let i = 0; i < 20; i++) {
    for (let j = 0; j < 400; j++) {
      horizontal += filled(i, j) * (i < 10 ? 1 : -1);
      vertical += filled(i, j) * (j < 200 ? 1 : -1);
      if (j < 303) changed += Math.abs(filled(i, j) - filled(i, j + 97));
      if (i > 16 && j > 320) outliers += filled(i, j);
    }
  }
  assert.ok(horizontal > vertical && vertical > 500 && changed > 500 && outliers === 0);
  const run = Array.from({ length: 37 }, (_, i) => M.washGrid(i / 36, 1080, 1920, "#2447FF", { alpha: true }).blocks);
  for (let k = 0; k < run[0].length; k++) {
    const samples = run.map(v => v[k]);
    const mid = samples.filter(a => a > 0 && a < 1).length;
    assert.ok(mid >= 5 && mid <= 8);
    assert.ok(samples.every((a, i) => !i || a >= samples[i - 1]));
    if (k % 20) assert.ok(run.every(v => v[k - 1] >= v[k]));
  }
});

test("key variations are repeatable and explicit pitches rise in semitones", () => {
  const tl = M.timeline(4).sound("key", 0, { count: 3 })
    .sound("key", 1, { freq: 440, count: 3, interval: 0.25, rise: 12 });
  const { events } = tl.exportAudioPlan();
  assert.deepEqual(tl.exportAudioPlan().events, events);
  assert.notEqual(events[0].freq, events[1].freq);
  assert.notEqual(events[0].gain, events[1].gain);
  assert.deepEqual(events.slice(3).map(e => [e.t, e.freq]), [[1, 440], [1.25, 880], [1.5, 1760]]);
  const keys = M.timeline(3).sound("key", 0, { count: 12, rise: 1 }).exportAudioPlan().events;
  assert.ok(keys.slice(1).every((e, i) => e.freq > keys[i].freq));
  assert.throws(() => tl.sound("key", 1, { count: Infinity }));
  assert.throws(() => tl.sound("key", 3.9, { count: 3 }));
});

test("ease presets stop at endpoints, with restrained anticipation and overshoot", () => {
  for (const name of ["smooth", "whip", "settle", "anticipate", "pop"]) {
    const f = M.ease[name];
    assert.deepEqual([-1, 0, 1, 2].map(f), [0, 0, 1, 1]);
    const samples = Array.from({ length: 101 }, (_, i) => f(i / 100));
    assert.ok(Math.abs(samples[1]) < 0.002 && Math.abs(1 - samples[99]) < 0.002);
    if (name === "anticipate") assert.ok(Math.abs(Math.min(...samples) + 0.016) < 0.002);
    else if (name === "pop") assert.ok(Math.abs(Math.max(...samples) - 1.016) < 0.002);
    else assert.deepEqual(samples, [...samples].sort((a, b) => a - b));
    assert.deepEqual([0.8, 0.2, 0.5].map(f), [samples[80], samples[20], samples[50]]);
  }
  assert.ok(M.ease.settle(0.5) > 0.75);
  assert.ok(M.ease.whip(0.2) < M.ease.smooth(0.2));
});

test("pickup compresses around local grip and recovers before full lift", () => {
  const tl = M.timeline(3).drag("p", {
    start: 1, end: 2, from: { x: 20, y: 30 }, to: { x: 60, y: 50 },
    anchor: { x: 12, y: 16 },
  });
  const { ctx, paths } = drawing();
  ctx.rotate = () => {};
  ctx.scale = (...args) => paths.push(args);
  const sample = (t) => tl.at(t).drag("p");
  M.stage(ctx).draggable(sample(1), () => {});
  assert.deepEqual(paths, [[32, 46], [1.006, 0.986], [-12, -16]]);
  assert.equal(sample(1.1).press, 0);
  assert.equal(sample(0.94).press, 0);
  assert.ok(Math.abs(sample(0.975).press - 0.5) < 1e-10);
});

test("entry layers delay the whole envelope by 65 ms each", () => {
  function alpha(t, layer) {
    const { ctx } = drawing();
    let value = 0;
    M.stage(ctx).enter(t, 0, () => { value = ctx.globalAlpha; }, { layer });
    return value;
  }
  assert.equal(alpha(0.12, 2), 0);
  assert.ok(alpha(0.12, 1) > 0);
  assert.equal(alpha(0.26, 2), alpha(0.13, 0));
});

test("reveal clamps the clip and restores even on drawing errors", () => {
  const { ctx, paths } = drawing();
  ctx.rect = (...args) => paths.push(args);
  ctx.restore = () => paths.push("restore");
  const s = M.stage(ctx);
  assert.equal(s.reveal(5, 7, 100, 80, -1, assert.fail), 5);
  assert.equal(s.reveal(5, 7, 100, 80, 0.4, () => {}), 45);
  assert.throws(() => s.reveal(5, 7, 100, 80, 2, () => { throw Error("probe"); }), /probe/);
  assert.deepEqual(paths, [[5, 7, 40, 80], "restore", [5, 7, 100, 80], "restore"]);
});

test("region grows from fixed origin with four handles", () => {
  const { ctx, boxes, paths } = drawing();
  ctx.strokeRect = (...args) => paths.push(args);
  const s = M.stage(ctx);
  for (const p of [0, 1.5, 0.5]) s.region(12, 20, 80, 40, p);
  assert.deepEqual(paths, [[12, 20, 80, 40], [12, 20, 40, 20]]);
  assert.equal(boxes.length, 8);
  assert.deepEqual(boxes.at(-1).slice(0, 2), [46, 34]);
});

test("partial link follows the same cubic in either seek direction", () => {
  const { ctx, paths } = drawing();
  ctx.bezierCurveTo = (...args) => paths.push(args);
  const s = M.stage(ctx);
  for (const p of [0.5, 0, 1, 0.5]) s.link(120, 10, 0, 90, p);
  assert.deepEqual(paths[1], [100, 10, 80, 30, 60, 50]);
  assert.deepEqual(paths[3], [80, 10, 40, 90, 0, 90]);
  assert.deepEqual(paths[1], paths[5]);
});

test("peakCut quantizes the cut, preps backwards and carries velocity into the next exposure", () => {
  const out = { dur: 16 / 60, dist: 180, dir: [0, 1] };
  const config = { at: 1, out, in: { dur: .4, dist: 242 }, prep: .03 };
  const cut = M.peakCut(config);
  assert.equal(cut.cutFrame, 60);
  assert.ok(cut.outU(.72) < 0);
  assert.ok(Math.abs(cut.outU(59 / 60) - 1) < 1e-6);
  assert.equal(cut.inU(1), 0);
  assert.ok(cut.inU(1.4) > .99999);
  const rate = i => cut.offset((i + 1) / 60).y - cut.offset(i / 60).y;
  assert.ok(rate(58) > rate(57) && rate(60) > rate(61));
  assert.ok(rate(60) / rate(58) > .8 && rate(60) / rate(58) < 1.25);
  assert.throws(() => M.peakCut({ ...config, in: { dur: 1, dist: 20 } }), /speed/);
  assert.throws(() => M.peakCut({ ...config, out: { ...out, dir: [0, 0] } }), /direction/);
});

test("240 Hz drag reverses under load, retains its hotspot and projects the stereo track", () => {
  const tl = M.timeline(3, 1080, 1920).focus(0, { x: 350, y: 1060, zoom: 1.62, yaw: -12, pitch: 6 });
  tl.drag("swatch", { start: .3, end: 1.8, from: { x: 262, y: 464 }, to: { x: 262, y: 1000 },
    anchor: { x: 20, y: 32 }, inertia: true, control: { x: 810, y: 576 }, curve: M.smoothstep, rotation: 0 });
  const grab = t => tl.at(t).drag("swatch");
  const angles = Array.from({ length: 90 }, (_, i) => grab(.3 + i / 60).rotation);
  assert.ok(Math.max(...angles) > .01 && Math.min(...angles) < -.01);
  for (const i of [80, 7, 89, 20, 0, 36]) {
    const t = .3 + i / 60, d = grab(t), c = tl.at(t).cursor;
    assert.equal(d.rotation, angles[i]);
    assert.ok(Math.hypot(d.x + d.anchor.x - c.x, d.y + d.anchor.y - c.y) < 1e-7);
  }
  const { panPath } = tl.exportAudioPlan().events.find(e => e.type === "slide");
  assert.ok(panPath[0] < 0 && panPath[30] > 0 && panPath.at(-1) < 0);
  const fixed = M.pendulum(() => ({ x: 0, y: 0 }), 1);
  assert.equal(fixed(.85), 0);
});

test("pain bubbles are seeded and the heavier bubble drops first", () => {
  const motion = M.bubbles({ items: [{ weight: .8 }, { weight: 1.1 }], pop: 0, hold: .35 });
  const ref = motion(.78);
  assert.ok(ref[0].fall > ref[1].fall);
  for (let f = 0; f < 60; f++) {
    const [bottom, top] = motion(f / 60);
    assert.ok(bottom.y * 145 + bottom.fall - top.y * 145 - top.fall > 125);
  }
  motion(1.4);
  assert.deepEqual(motion(.78), ref);
});

test("default wash is binary, scattered, reversible and stable across seeks", () => {
  const grid = (p, reverse = false) => M.washGrid(p, 1152, 1536, "#00c4ff", { reverse });
  const mid = grid(.5);
  const later = grid(.55);
  assert.ok(mid.blocks.every((a, i) => [0, 1].includes(a) && a <= later.blocks[i]));
  assert.ok(mid.blocks.some((a, i) => i % mid.cols && a > mid.blocks[i - 1]));
  assert.deepEqual(mid.blocks, grid(.5, true).blocks.map(v => 1 - v));
  assert.deepEqual(grid(.5), mid);
  assert.equal(grid(0).coverage, 0);
  assert.equal(grid(1).coverage, 1);
});

test("click ring expires after 300 ms and the grip remains independently seekable", () => {
  const tl = M.timeline(2).click(.5, 105, 79);
  assert.equal(tl.at(.801).rings.length, 0);
  assert.equal(tl.at(.799).rings.length, 1);
  assert.equal(tl.at(.5).rings[0].age, 0);
});
