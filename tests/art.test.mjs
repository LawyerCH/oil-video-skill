import { test } from "node:test";
import assert from "node:assert/strict";
import { audit } from "../scripts/art.mjs";
import "../engine/motion.js";
import "../engine/timeline.js";
import "../engine/stage.js";

test("art returns descriptive metrics without aesthetic-police blocks", () => {
  const still = new Uint8Array(96 * 54).fill(255);
  for (let y = 25; y < 29; y++) still.fill(80, 96 * y + 43, 96 * y + 53);
  const sample = { frames: Array(120).fill(still), scale: Array(120).fill(1), duration: 10,
    family: "white", beatPlan: [0, 2, 4, 6, 8].map(t => ({ t, kind: "hold" })) };
  const result = audit(sample);
  assert.deepEqual(result.fail, []);
  assert.equal(result.beats.length, 5);
  assert.equal(result.scale, 1);
  assert.ok(result.open.coverage > 0);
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

test("art families reject unknown names", () => {
  assert.throws(() => audit({ family: "nope" }), /unknown art family/);
  assert.throws(() => audit({ family: "constructor" }), /unknown art family/);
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
