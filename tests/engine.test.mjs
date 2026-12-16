import { test } from "node:test";
import assert from "node:assert/strict";
import "../engine/motion.js";
import "../engine/timeline.js";
import "../engine/camera.js";
const M = globalThis.OilVideo;
test("bounded easing and interpolation", () => {
  for (const ease of [
    M.bezier(0.25, 0, 0.75, 1),
    M.velocityCurve,
    M.smoothstep,
    M.easeOutExpo,
  ]) {
    assert.equal(ease(0), 0);
    assert.equal(ease(1), 1);
    for (let i = 1; i <= 100; i++)
      assert.ok(ease(i / 100) >= ease((i - 1) / 100));
  }
  assert.equal(M.lerp(10, 20, 0.5), 15);
  assert.equal(M.quadBezier(0, 2, 0, 0.5), 1);
  assert.ok(Math.abs(M.lnLerp(1, 100, 0.5) - 10) < 1e-8);
});
test("follower 240Hz integration, reset and spring limits", () => {
  const f = M.createFollower();
  const first = f.step(1, 0.25);
  f.reset();
  let v;
  for (let i = 0; i < 60; i++) v = f.step(1, 1 / 240);
  assert.equal(first, v);
  assert.ok(Math.abs(f.step(1, 1) - 1) < 0.0001);
  for (const d of [0.7, 1, 1.4])
    assert.ok(Math.abs(M.springStep(4, 10, d) - 1) < 1e-5);
  assert.equal(M.recoil(-0.1), 0);
  assert.ok(M.recoil(0.03) > 0.2);
});
test("camera shutter tracks motion without mutable frame history", () => {
  const tl = M.timeline(3)
    .focus(0, { zoom: 1.1 })
    .focus(1, { zoom: 2, roll: 10 });
  assert.deepEqual(M.shutter(0.2, tl.camera, 60), [0]);
  assert.equal(M.shutter(0.8, tl.camera, 60).length, 5);
  assert.deepEqual(M.shutter(2.8, tl.camera, 60), [0]);
  assert.equal(tl.exportAudioPlan().events.length, 1);
});
test("one click controls cursor, stereo pair, camera and ring on random seeks", () => {
  const tl = M.timeline(3)
    .cursor([{ t: 0, x: 10, y: 20 }])
    .click(1, 210, 190, { pan: -0.7 });
  assert.equal(tl.at(1).cursor.x, 210);
  const state = tl.at(1.07);
  assert.equal(state.rings.length, 1);
  assert.ok(state.cursor.press > 0.5);
  assert.ok(tl.camera(1.04).zoom > 1);
  assert.equal(tl.at(0.5).rings.length, 0);
  assert.deepEqual(tl.at(1.07), state);
  const plan = tl.exportAudioPlan();
  assert.deepEqual(
    plan.events.map((e) => [e.t, e.type, e.pan]),
    [
      [1, "click", -0.7],
      [1, "bump", -0.7],
    ],
  );
  plan.events[0].t = 99;
  assert.equal(tl.exportAudioPlan().events[0].t, 1);
});
test("drag, wash and custom sounds are sorted", () => {
  const tl = M.timeline(6)
    .sound("key", 5)
    .drag("card", { start: 1, end: 2, from: { x: 0, y: 0 }, to: { x: 700, y: 400 }, anchor: { x: 30, y: 40 } })
    .wash(3, 4);
  assert.equal(tl.at(1.5).cursor.hand, true);
  assert.equal(tl.at(2).cursor.hand, false);
  assert.equal(tl.at(3.5).washes[0].u, 0.5);
  assert.deepEqual(
    tl.exportAudioPlan().events.map((e) => e.type),
    ["grab", "slide", "release", "sheen", "key"],
  );
});
test("silent visual events reject bad times, fields and coordinates", () => {
  const tl = M.timeline(1);
  assert.throws(() => tl.focus(1 + Number.EPSILON, { zoom: 1 }), /time out of range/);
  assert.equal(tl.focus(1, { zoom: 1 }), tl);
  assert.deepEqual(tl.exportAudioPlan().events, []);
  assert.throws(() => tl.focus(0, { scale: 2 }), /focus field/);
  assert.throws(() => tl.cursor([{ t: 0, x: 3 }]), /coordinates/);
  assert.throws(() => tl.cursor([{ t: 2, x: 0, y: 0 }]), /time out of range/);
  assert.throws(() => tl.wash(0, 1.1), /time out of range/);
  tl.cursor([{ t: 1, x: 0, y: 0 }]).wash(0, 1);
  assert.equal(tl.at(1).washes[0].u, 1);
});

test("studio tilt enters once, locks level, then reveals the same face", () => {
  for (const sign of [1, -1]) {
    const side = { yaw: sign * 14, pitch: -4, roll: sign * 5 };
    const at = M.studioTilt({ enter: [1, 2], exit: [5, 6], ...side });
    assert.deepEqual(at(7), side);
    assert.deepEqual(at(0), side);
    for (let i = 0; i <= 240; i++) {
      const u = i / 240;
      assert.deepEqual(at(2 + u * 3), { yaw: 0, pitch: 0, roll: 0 });
      for (const k of Object.keys(side)) {
        const amount = t => at(t)[k] / side[k];
        assert.ok(amount(1 + u) >= 0 && amount(1 + u) <= amount(1 + u - 1 / 240));
        assert.ok(amount(5 + u) <= 1 && amount(5 + u) >= amount(5 + u - 1 / 240));
      }
    }
  }
  for (const [enter, exit, yaw] of [[[1, 1], [5, 6], 12], [[1, 3], [2, 4], 12], [[1, 2], [5, 6], NaN]])
    assert.throws(() => M.studioTilt({ enter, exit, yaw }), RangeError);
});

test("studio tilt can enter or leave independently with a bounded timing", () => {
  const level = { yaw: 0, pitch: 0, roll: 0 };
  const side = { yaw: -12, pitch: 3, roll: -4 };
  for (const timing of ["symmetric", "snap", "settle"]) {
    const enter = M.studioTilt({ enter: [1, 2], ...side, timing });
    const exit = M.studioTilt({ exit: [3, 4], ...side, timing });
    assert.deepEqual(enter(0), side);
    assert.deepEqual(enter(8), level);
    assert.deepEqual(exit(0), level);
    assert.deepEqual(exit(8), side);
    for (let i = 1; i <= 60; i++) {
      const t = i / 60;
      assert.ok(enter(1 + t).yaw >= enter(1 + t - 1 / 60).yaw);
      assert.ok(exit(3 + t).yaw <= exit(3 + t - 1 / 60).yaw);
    }
  }
  for (const options of [{}, { enter: [] }, { exit: [2, 2] },
    { enter: [0, 1], timing: "anticipate" }])
    assert.throws(() => M.studioTilt(options), RangeError);
});
