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
    save() {}, restore() {}, fillText() {}, beginPath() {},
    stroke() {}, fill() {}, scale() {}, quadraticCurveTo() {},
  };
  return { ctx, boxes, pixels, paths };
}

test("grapheme prefixes, wrapping, scaled text and transformed I-beam share one edge", () => {
  const tl = M.timeline(4).selectText("q", { start: 1, end: 3, fromLine: 1, toLine: 2 });
  const seen = new Set();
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
    assert.ok(y === 266 || y === 352);
    const rects = boxes.filter((b) => b[3] === 60);
    const box = rects.find((b) => b[1] === y - 30);
    assert.ok(Math.abs(fill - (box?.[2] ?? 0)) < 1e-9);
    assert.ok(rects.every((b) => b[1] === 236 || b[1] === 322));
    if (y === 352) assert.equal(rects[0][2], 84);
    const widths = y === 266 ? [0, 42, 84] : [0, 39, 48, 102, 141].map((x) => x * 120 / 141);
    const index = widths.findIndex((w) => Math.abs(w - fill) < 1e-9);
    assert.ok(index >= 0);
    seen.add(y + "/" + index);
    if (tick === 480) assert.equal(fill, 120);
    if (tick === 0) assert.equal(fill, 0);
  }
  assert.equal(seen.size, 8);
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
    .transition("a", 2, 3, { dx: 600, dy: 0 }).blur(4, 4.5);
  assert.ok(Math.abs(tl.camera(1).x - 800) < 15);
  assert.notEqual(tl.camera(3).y, tl.camera(3.5).y);
  assert.equal(tl.at(2.5).transition("a").u, 0.5);
  assert.equal(tl.slideVelocity(2.5).x, -1125);
  assert.equal(tl.slideVelocity(3).x, 0);
  const order = [];
  const s = M.stage(drawing().ctx);
  for (const t of [1, 2.5, 3])
    s.transition(tl.at(t).transition("a"), () => order.push(0), () => order.push(1));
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

test("drag follows the grip, then springs back independently of later moves", () => {
  const tl = M.timeline(5).drag(1, 2, { x: 15, y: 20 }, { x: 180, y: 120 }, { id: "x" })
    .click(2.1, 20, 30);
  const mid = tl.at(1.6);
  assert.equal(mid.dragOffset("x").x, mid.cursor.x - 15);
  assert.equal(mid.dragOffset("x").y, mid.cursor.y - 20);
  assert.equal(tl.at(2).dragOffset("x").rotation, 0.09);
  assert.ok(tl.at(2.1).dragOffset("x").x > 20);
  assert.ok(Math.abs(tl.at(4).dragOffset("x").x) < 1e-6);
  assert.deepEqual(tl.at(0).dragOffset("x"), { x: 0, y: 0, rotation: 0 });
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
