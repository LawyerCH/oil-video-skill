import { test } from "node:test";
import assert from "node:assert/strict";
import "../engine/motion.js";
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

test("diagonal selection moves monotonically top-left to bottom-right and tracks active row edge", () => {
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
    assert.ok(fill <= prevX + 1e-9 && y <= prevY + 1e-9);
    prevX = fill;
    prevY = y;
    const rects = boxes.filter((b) => b[3] === 60);
    const activeY = y < 309 ? 266 : 352;
    const activeBox = rects.find((b) => Math.abs(b[1] - (activeY - 30)) < 1e-9);
    assert.ok(Math.abs(fill - (activeBox ? activeBox[0] + activeBox[2] - 42 : 0)) < 1e-9);
    if (activeY === 352) assert.equal(rects[0][2], 84);
    assert.ok(Math.abs(y - activeY) <= 43 + 1e-9);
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
  const tl = M.timeline(5).focus(1, { x: 800 })
    .scene(0, "a").scene(2, "b", { duration: 1 }).blur(4, 4.5);
  assert.ok(Math.abs(tl.camera(1).x - 800) < 15);
  assert.notEqual(tl.camera(3).y, tl.camera(3.5).y);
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
    assert.deepEqual(taps, [-0.004, -0.002, 0, 0.002, 0.004]);
  }
  assert.ok(M.shutter(3, tl.camera, 60, true, 100)[4] < 0.004);
});

test("reverse wash complements forward cells and has closed endpoints", () => {
  const tl = M.timeline(2).wash(1, 2, { reverse: true });
  assert.equal(tl.at(1.5).washes[0].reverse, true);
  function cells(u, reverse) {
    const { ctx, pixels } = drawing();
    M.stage(ctx).pixelWash(u, 1200, 1200, undefined, { reverse });
    return new Set(pixels.map(String));
  }
  const full = cells(1, false);
  assert.equal(cells(0, false).size, 0);
  assert.deepEqual(cells(0, true), full);
  assert.equal(cells(1, true).size, 0);
  const a = cells(0.5, true), b = cells(0.5, false);
  assert.equal(a.size + b.size, full.size);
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
  assert.ok(alpha > 0 && alpha < 1 && y > 768 && scale < 1);
  assert.deepEqual(frame(5), [1, 768, 1]);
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
