import { test } from "node:test";
import assert from "node:assert/strict";
import { audit } from "../scripts/art.mjs";
import "../engine/motion.js";
import "../engine/timeline.js";
import "../engine/stage.js";

test("static centered type fails all six rules, only reasoned waivers survive", () => {
  const still = new Uint8Array(96 * 54).fill(255);
  for (let y = 25; y < 29; y++) still.fill(80, 96 * y + 43, 96 * y + 53);
  const sample = { frames: Array(120).fill(still), scale: Array(120).fill(1), duration: 10,
    family: "white", beatPlan: [0, 2, 4, 6, 8].map(t => ({ t, kind: "hold" })) };
  const expected = ["evenPacing", "flatMotion", "flatScale", "deadCenter", "noBleed", "weakOpen"];
  assert.deepEqual(audit(sample).fail, expected);
  const waived = audit({ ...sample, artWaiver: { evenPacing: "跟随字幕", weakOpen: "  " } });
  assert.deepEqual(waived.waived, { evenPacing: "跟随字幕" });
  assert.deepEqual(waived.fail, expected.slice(1));
});

test("intentional bleed exempts the edge only", () => {
  const warnings = [];
  const matrix = { inverse() { return this; }, multiply() { return this; }, a: .6, b: 0, c: 0, d: 1, e: 0, f: 0 };
  const ctx = { getTransform: () => matrix, measureText: () => ({ width: 200 }), fillText() {} };
  const stage = OilVideo.stage(ctx, undefined, { width: 1920, height: 1080, warn: m => warnings.push(m) });
  stage.text("Glyph", -85, 30, 180, "#fff", "left", 200, 800, { bleed: true });
  assert.deepEqual(warnings, ["compressed text: Glyph", "small text: Glyph"]);
});

test("loop restores an unrelated starting pose and beats sort by start", () => {
  const tl = OilVideo.timeline(10).scene(0, "a").beat(4, "hold").beat(0, "burst").beat(2, "breath")
    .focus(0, { x: 700, pitch: 12, yaw: -8 }).focus(4, { x: 1220, zoom: 1.6, yaw: 9 });
  tl.loop = true;
  assert.deepEqual(tl.camera(10), tl.camera(0));
  assert.ok(tl.auditFraming() > .4);
  assert.deepEqual(tl.beatPlan.map(b => b.kind), ["burst", "breath", "hold"]);
});

test("art families fail closed and require 1.50 scale for editorial and prism", () => {
  assert.throws(() => audit({ family: "nope" }), /unknown art family/);
  assert.throws(() => audit({ family: "constructor" }), /unknown art family/);
  const frames = Array.from({ length: 120 }, () => new Uint8Array(5184));
  for (const family of ["editorial", "prism"]) {
    const check = n => audit({ frames, scale: [1, n], duration: 10, family, beatPlan: [] });
    assert.ok(check(1.49).fail.includes("flatScale"));
    assert.ok(!check(1.50).fail.includes("flatScale"));
  }
});

test("burst uses rendered differences, peakCut includes the crossing and rejects a stall or reversal", () => {
  const frames = Array.from({ length: 120 }, (_, i) => new Uint8Array(5184).fill(i));
  const plan = { frames, duration: 10, family: "white", scale: [1, 2], beatPlan: [{ t: 0, kind: "burst" }] };
  assert.ok(audit(plan).fail.includes("burst"));
  frames[7].fill(92);
  assert.ok(!audit(plan).fail.includes("burst"));
  const check = x => audit({ ...plan, peakCuts: [{ at: .5, frame: 30,
    points: x.map(v => ({ x: v, y: 0 })) }] }).fail.includes("peakCut");
  assert.equal(check([0, 4, 15, 600, 610]), true);
  assert.equal(check([0, 4, 15, 26, 36]), false);
  assert.equal(check([0, 4, 15, 600, 590]), true);
  assert.equal(check([0, 4, 15, 600, 615]), true);
  assert.equal(check([0, 20, 25, 600, 605]), true);
  assert.equal(check([0, 0, 0, 600, 600]), true);
});

test("camera audit catches the isolated 4.70 s jump even in a burst, including a declared cut", () => {
  const frames = Array.from({ length: 120 }, () => new Uint8Array(5184));
  const steps = Array(600).fill(0);
  steps.fill(4, 283);
  steps[282] = 24;
  const sample = { frames, duration: 10, family: "white", scale: [1, 2],
    camera: { short: 1080, steps }, beatPlan: [{ t: 4, kind: "burst" }] };
  const broken = audit(sample);
  assert.ok(broken.fail.includes("cameraJump"));
  assert.equal(broken.cameraJumps[0].frame, 282);
  sample.camera.cuts = [282];
  assert.equal(audit(sample).cameraJumps[0].frame, 282);
  sample.camera.cuts = [];
  steps[281] = 2;
  steps[282] = 3;
  assert.deepEqual(audit(sample).cameraJumps, []);
});

test("guide requires a registered host and full bleed requires all four corners", () => {
  const warnings = [];
  const matrix = {
    inverse() { return this; }, multiply() { return this; },
    transformPoint({ x, y }) { return { x, y }; },
    a: 1, b: 0, c: 0, d: 1, e: 0, f: 0,
  };
  const ctx = { getTransform: () => matrix, save() {}, restore() {}, beginPath() {}, roundRect() {}, clip() {}, drawImage() {} };
  const stage = OilVideo.stage(ctx, undefined, { width: 1080, height: 1920, warn: m => warnings.push(m) });
  assert.throws(() => stage.guide("missing"), /unknown guide host/);
  const image = { complete: true, naturalWidth: 1080, naturalHeight: 1920 };
  stage.image(image, -20, 0, 1120, 1920, { key: "painting", fullBleed: true });
  assert.deepEqual(warnings, []);
  stage.image(image, 10, 0, 1120, 1920, { key: "short", fullBleed: true });
  assert.deepEqual(warnings, Array(2).fill("incomplete full-bleed image: short"));
  stage.image(image, -20, 0, 1120, 1920, { key: "ordinary" });
  assert.equal(warnings.at(-1), "out of bounds: image");
  const wide = OilVideo.stage(ctx, undefined, { width: 1080, height: 1920, warn: m => warnings.push(m) },
    1080, 1920, [], undefined, { x: -420, y: 0, w: 1920, h: 1920 });
  wide.image(image, 0, 0, 1080, 1920, { key: "pillarbox", fullBleed: true });
  assert.deepEqual(warnings.slice(3), Array(4).fill("incomplete full-bleed image: pillarbox"));
  wide.image(image, -420, 0, 1920, 1920, { key: "wide", fullBleed: true });
  assert.equal(warnings.length, 7);
});

test("cover crop preserves the destination aspect and supports off-centre anchors", async () => {
  await import("../engine/studio.js");
  const image = { naturalWidth: 1200, naturalHeight: 900 };
  assert.deepEqual(OilVideo.coverCrop(image, 600, 600), [150, 0, 900, 900]);
  assert.deepEqual(OilVideo.coverCrop(image, 600, 600, 1), [300, 0, 900, 900]);
  assert.deepEqual(OilVideo.coverCrop(image, 600, 300, .5, 0), [0, 0, 1200, 600]);
  assert.throws(() => OilVideo.coverCrop(image, 0, 600), RangeError);
  assert.throws(() => OilVideo.coverCrop(image, 2, 3, 2), RangeError);
  assert.equal(OilVideo.studio, undefined);
});
