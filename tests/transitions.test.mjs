import { test } from "node:test";
import assert from "node:assert/strict";
import "../engine/motion.js";
import "../engine/continuity.js";
import "../engine/sfx-events.js";
import "../engine/timeline.js";
import "../engine/camera.js";
import "../engine/studio.js";
import "../engine/stage.js";

const { morphRect, slotRelay, stagger, unpack, frontView, bleedRect, expandToBleed, handoff } = OilVideo;
const near = (a, b, e = 1e-9) => Math.abs(a - b) <= e;

test("morphRect and unpack keep each shared element on one continuous path", () => {
  const a = { x: 0, y: 0, w: 100, h: 50, radius: 4 }, b = { x: 100, y: 200, w: 20, h: 80, rotation: .3 };
  assert.deepEqual(morphRect(a, b, 0), { ...a, rotation: 0 });
  assert.deepEqual(morphRect(a, b, 1), { ...b, radius: 0 });
  assert.equal(morphRect(a, b, .5).x, 50);
  assert.throws(() => morphRect(a, { x: 0, y: 0, w: 0, h: 1 }, .5), /invalid stage rect/);
  // Staggered items start in order and all land by u = 1, without a jump.
  assert.deepEqual([0, 1, 2].map(i => stagger(0, i, 3)), [0, 0, 0]);
  assert.deepEqual([0, 1, 2].map(i => stagger(1, i, 3)), [1, 1, 1]);
  assert.ok(stagger(.3, 0, 3) > stagger(.3, 2, 3));
  const rects = unpack([a, a], [b, b], .999);
  assert.equal(rects.length, 2);
  for (let u = 0; u < 1; u += .01) {
    const [p, q] = [unpack([a], [b], u)[0], unpack([a], [b], u + .01)[0]];
    assert.ok(Math.hypot(q.x - p.x, q.y - p.y) < 4);
  }
  assert.throws(() => unpack([a], [b, b], .5), /matching/);
});

test("expandToBleed grows a slot to cover the view and reverses exactly", () => {
  const view = frontView({ x: 540, y: 960, zoom: 1.62 }, 1080, 1920);
  assert.ok(near(view.w, 1080 / 1.62) && near(view.x + view.w / 2, 540));
  const slot = { x: 440, y: 950, w: 200, h: 410 };
  const end = bleedRect(slot, view);
  assert.ok(end.w >= view.w - 1e-9 && end.h >= view.h - 1e-9);
  assert.ok(near(end.x + end.w / 2, 540) && near(end.y + end.h / 2, 960));
  const start = expandToBleed(slot, view, 0), full = expandToBleed(slot, view, 1);
  assert.equal(start.scale, 1);
  assert.deepEqual(start.point({ x: 10, y: 20 }), { x: 10, y: 20 });
  const corner = full.point(slot);
  assert.ok(near(corner.x, end.x, 1e-6) && near(corner.y, end.y, 1e-6));
  assert.ok(near(full.scale, end.scale));
  // Log-interpolated scale: equal steps of u give equal zoom ratios.
  const s = [0, .25, .5, .75].map(u => expandToBleed(slot, view, u).scale);
  assert.ok(near(s[1] / s[0], s[3] / s[2], 1e-9));
  const h = handoff(.25, 800);
  assert.deepEqual(h, { progress: .25, out: { y: -200 }, in: { y: 600 } });
});

test("tap presets provide crisp defaults without hard-blocking custom overrides", () => {
  const tl = OilVideo.timeline(4, 1080, 1920);
  // Authors remain free to layer soft or dark cues when intended.
  tl.cue("click-mouse-medium", "a", 1, { lowpass: 1100 });
  tl.cue("whoosh-fast-soft", "d", 1, { lowpass: 2200, gainDb: -20 });
  tl.tap("type", "e", 1.1).tap("press", "f", 1.2, { gainDb: -8 });
  const [, , type, press] = tl.sfxEvents;
  assert.equal(type.id, "click-button-soft");
  assert.ok(type.lowpass >= 6500 && press.lowpass >= 6500 && press.gainDb === -8);
  for (const [role, preset] of Object.entries(OilVideo.tapPresets))
    if (OilVideo.crispTransient.test(preset.id))
      assert.ok(preset.lowpass >= 6500 && preset.gainDb >= -12, role);
  assert.throws(() => tl.tap("beep", "g", 1), /unknown tap role/);
});

test("slotRelay and s.relay: named-slot pure f(t) cross-shot relay, log scaling, boundaries & transit safety", () => {
  assert.equal(OilVideo.slotRelay, OilVideo.continuity.slotRelay);
  const slots = {
    card: { x: 200, y: 300, w: 400, h: 200, r: 24, rotation: Math.PI * 0.9, alpha: 0.8 },
    hero: { cx: 960, cy: 540, w: 1600, h: 800, radius: 12, rotation: -Math.PI * 0.9, alpha: 1 },
    pill: { center: [1400, 260], w: 120, h: 40, r: 20 },
  };
  const opts = { start: 1.0, duration: 0.8, ease: "smooth" };

  // Endpoints lock exactly to from/to slots and active is false outside (start, start+duration).
  const before = slotRelay(slots, "card", "hero", 0.5, opts);
  const atStart = slotRelay(slots, "card", "hero", 1.0, opts);
  const mid = slotRelay(slots, "card", "hero", 1.4, opts);
  const atEnd = slotRelay(slots, "card", "hero", 1.8, opts);
  const after = slotRelay(slots, "card", "hero", 2.5, opts);

  assert.equal(before.x, 200);
  assert.equal(before.y, 300);
  assert.equal(before.w, 400);
  assert.equal(before.h, 200);
  assert.equal(before.r, 24);
  assert.equal(before.radius, 24);
  assert.equal(before.scale, 1);
  assert.equal(before.active, false);
  assert.deepEqual(before.center, [400, 400]);

  assert.equal(atStart.progress, 0);
  assert.equal(atStart.active, false);

  assert.equal(atEnd.x, 160);
  assert.equal(atEnd.y, 140);
  assert.equal(atEnd.w, 1600);
  assert.equal(atEnd.h, 800);
  assert.equal(atEnd.r, 12);
  assert.equal(atEnd.scaleX, 4);
  assert.equal(atEnd.scaleY, 4);
  assert.equal(atEnd.scale, 4);
  assert.equal(atEnd.active, false);
  assert.equal(after.w, 1600);

  // Midpoint: log-scale geometric mean (sqrt(400*1600)=800), linear center midpoint, shortest-arc rotation.
  assert.equal(mid.active, true);
  assert.ok(near(mid.progress, 0.5, 1e-9));
  assert.ok(near(mid.w, 800, 1e-6));
  assert.ok(near(mid.h, 400, 1e-6));
  assert.ok(near(mid.cx, 680, 1e-6));
  assert.ok(near(mid.cy, 470, 1e-6));
  assert.ok(near(mid.r, 18, 1e-6));
  assert.ok(near(mid.alpha, 0.9, 1e-6));
  // Shortest arc from +0.9pi to -0.9pi passes through +pi (not 0).
  assert.ok(near(mid.rotation, Math.PI, 1e-6), `expected shortest-arc PI, got ${mid.rotation}`);

  // Linear scaleMode uses arithmetic midpoint (1000) instead of geometric mean (800).
  const midLinear = slotRelay(slots, "card", "hero", 1.4, { ...opts, scaleMode: "linear" });
  assert.ok(near(midLinear.w, 1000, 1e-6));

  // Pure f(t) determinism across unordered probes + Map slot table support + arc lift.
  const probes = [1.8, 1.15, 1.65, 1.4, 1.0, 1.4];
  const results = probes.map(t => slotRelay(slots, "card", "hero", t, opts));
  assert.deepEqual(
    { ...results[3], apply: null },
    { ...results[5], apply: null },
    "slotRelay must be byte-identical across unordered seeks",
  );
  const slotMap = new Map(Object.entries(slots));
  const arcPose = slotRelay(slotMap, "card", "pill", 1.4, { ...opts, arc: 80 });
  const flatPose = slotRelay(slotMap, "card", "pill", 1.4, opts);
  assert.ok(near(arcPose.cy, flatPose.cy - 80, 1e-6), "arc lifts center at midpoint");

  // apply(ctx) maps `from` top-left corner to `to` top-left corner at progress=1.
  const calls = [];
  const fakeCtx = {
    translate: (x, y) => calls.push(["t", x, y]),
    rotate: (a) => calls.push(["r", a]),
    scale: (sx, sy) => calls.push(["s", sx, sy]),
  };
  atEnd.apply(fakeCtx);
  assert.deepEqual(calls[0], ["t", 960, 540]);
  assert.deepEqual(calls[2], ["s", 4, 4]);
  assert.deepEqual(calls[3], ["t", -400, -400]);

  // s.relay() on stage wraps paint in transitLayer (zero bounds warnings) and registers hero entity.
  const warnings = [];
  const recorded = [];
  const trace = { objects: [], record: (key, role, x, y, w, h) => recorded.push({ key, role, x, y, w, h }) };
  const stageCtx = {
    globalAlpha: 1,
    save() {}, restore() {}, translate() {}, rotate() {}, scale() {},
    beginPath() {}, roundRect() {}, fill() {}, stroke() {},
    measureText: () => ({ width: 80 }), fillText() {},
    getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0, inverse: () => ({ multiply: m => m }) }),
  };
  const s = OilVideo.stage(stageCtx, "#00C4FF", { width: 1920, height: 1080, warn: m => warnings.push(m) }, 1920, 1080, [], trace);
  const offEdgeSlots = {
    a: { x: -120, y: 100, w: 300, h: 200, r: 16 },
    b: { x: 1700, y: 100, w: 300, h: 200, r: 16 },
  };
  let paintedPose = null;
  s.relay(offEdgeSlots, "a", "b", 1.4, { start: 1.0, duration: 0.8, hero: true, key: "hero/card" }, (ui, pose) => {
    paintedPose = pose;
    ui.box(pose.x, pose.y, pose.w, pose.h, "#00C4FF", pose.r);
  });
  assert.ok(paintedPose && paintedPose.active === true);
  assert.deepEqual(warnings, [], `s.relay paint must stay warning-free during transit, got: ${warnings}`);
  assert.ok(recorded.some(r => r.key === "hero/card" && r.role === "hero"));

  // Boundary & fault-injection guards.
  assert.throws(() => slotRelay(slots, "missing", "hero", 1.2), RangeError);
  assert.throws(() => slotRelay(slots, "card", "missing", 1.2), RangeError);
  assert.throws(() => slotRelay({ bad: { x: 0, y: 0, w: 0, h: 100 } }, "bad", "bad", 0), RangeError);
  assert.throws(() => slotRelay(slots, "card", "hero", 1.2, { duration: 0 }), RangeError);
  assert.throws(() => slotRelay(slots, "card", "hero", NaN), RangeError);
  assert.throws(() => slotRelay(slots, "card", "hero", 1.2, { ease: "nonexistent" }), RangeError);
  assert.throws(() => slotRelay(slots, "card", "hero", 1.2, { scaleMode: "cubic" }), RangeError);
});
