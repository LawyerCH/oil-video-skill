import { test } from "node:test";
import assert from "node:assert/strict";
import "../engine/motion.js";
import "../engine/sfx-events.js";
import "../engine/timeline.js";
import "../engine/camera.js";
import "../engine/studio.js";
import { stageCuts } from "../scripts/art.mjs";

const { morphRect, stagger, unpack, frontView, bleedRect, expandToBleed, handoff } = OilVideo;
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

test("interaction transients cannot be muffled or buried under the music", () => {
  const tl = OilVideo.timeline(4, 1080, 1920);
  assert.throws(() => tl.cue("click-mouse-medium", "a", 1, { lowpass: 1100 }), /muffled interaction transient/);
  assert.throws(() => tl.cue("keyboard-letter-soft", "b", 1, { gainDb: -23 }), /muffled/);
  assert.throws(() => tl.cue("data-tick", "c", 1, { lowpass: 2400 }), /muffled/);
  // Air and shimmer layers may stay soft.
  tl.cue("whoosh-fast-soft", "d", 1, { lowpass: 2200, gainDb: -20 });
  tl.tap("type", "e", 1.1).tap("press", "f", 1.2, { gainDb: -8 });
  const [, type, press] = tl.sfxEvents;
  assert.equal(type.id, "click-button-soft");
  assert.ok(type.lowpass >= 6500 && press.lowpass >= 6500 && press.gainDb === -8);
  for (const [role, preset] of Object.entries(OilVideo.tapPresets))
    if (OilVideo.crispTransient.test(preset.id))
      assert.ok(preset.lowpass >= 6500 && preset.gainDb >= -12, role);
  assert.throws(() => tl.tap("beep", "g", 1), /unknown tap role/);
});

test("same-stage hard cuts fail unless they are full-bleed match cuts", () => {
  const frame = (key, corners, world = "stage") => ({ world, objects: [{ key, visible: 1, corners }] });
  const full = [[0, 0], [100, 0], [100, 200], [0, 200]];
  const card = [[20, 20], [60, 20], [60, 80], [20, 80]];
  const base = { width: 100, height: 200, loop: false };
  const cut = { id: "cut/x", kind: "cut", atFrame: 1, fromAnchor: "a", toAnchor: "b" };
  // Page vanishes and an unrelated small card appears: a slide-show jump.
  assert.equal(stageCuts({ ...base, bridges: [cut], trace: [frame("a", full), frame("b", card)] }).length, 1);
  // The same full-frame plate continues under a new key: a match cut.
  assert.deepEqual(stageCuts({ ...base, bridges: [cut], trace: [frame("a", full), frame("b", full)] }), []);
  // A declared change of world is a different kind of edit.
  assert.deepEqual(stageCuts({ ...base, bridges: [cut], trace: [frame("a", full), frame("b", card, "next")] }), []);
});
