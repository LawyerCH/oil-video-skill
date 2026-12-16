import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";

// Run in isolation so Chrome and the other audio suites cannot move the GC baseline.
async function longFilm() {
  const { default: assert } = await import("node:assert/strict");
  const { createHash } = await import("node:crypto");
  const { compileScore, renderMusic } = await import("./scripts/music.mjs");
  const { synthPCM } = await import("./scripts/sound.mjs");
  for (const lib of ["motion", "timeline", "camera", "stage"]) await import("./engine/" + lib + ".js");
  const duration = 300, times = [0, 60, 150, 240, 299.5, 300];
  const shuffled = [300, 60, 299.5, 0, 240, 150];
  const tl = OilVideo.timeline(duration).springCamera();
  for (const t of times) {
    tl.focus(t, { x: 300 + t, y: 500 - t, zoom: 1 + t / 600, roll: t / 100 });
    if (t < duration) tl.click(t, 200 + t, 330);
  }
  function draw(t) {
    const state = tl.at(t), camera = tl.camera(t);
    assert.ok(Object.values(camera).every(Number.isFinite) && camera.zoom > 0);
    const commands = [];
    const ctx = {
      getTransform: () => ({ inverse: () => ({}) }),
      roundRect(...args) { commands.push([...args, this.fillStyle]); },
      beginPath() {}, fill() {}, save() {}, restore() {}, stroke() {}, rect() {}, clip() {},
    };
    OilVideo.stage(ctx).cardSlot(camera.x, camera.y, 600, 200, {}, (ui, r) => {
      ui.box(r.x, r.y, r.w * t / duration, r.h, ui.accent);
    });
    assert.equal(commands.length, 2);
    assert.equal(commands[1][2], 536 * t / duration);
    return { state, camera, commands };
  }
  const expected = new Map(times.map(t => [t, draw(t)]));
  function memory() {
    global.gc();
    global.gc();
    const { heapUsed, arrayBuffers } = process.memoryUsage();
    return { heapUsed, arrayBuffers };
  }
  function render(order) {
    const plan = { ...tl.exportAudioPlan(), bgm: "clean-pluck" };
    const score = compileScore(plan);
    assert.equal(score.frames, duration * 48000);
    function fingerprint(pcm) {
      assert.equal(pcm.length, 2 * score.frames);
      const windows = {};
      for (const t of order) {
        // At the closed timeline endpoint inspect the final complete stereo frame.
        const i = 2 * Math.min(score.frames - 1, Math.round(t * 48000));
        const window = pcm.slice(i, i + 96);
        assert.ok(window.length >= 2 && window.every(Number.isFinite));
        windows[t] = [...window];
      }
      return { windows, digest: createHash("sha256").update(pcm).digest("hex") };
    }
    return [fingerprint(synthPCM(plan)), fingerprint(renderMusic(score).pcm)];
  }
  const before = memory();
  const audio = render(times);
  for (let i = 0; i < 500; i++)
    for (const t of shuffled) assert.deepEqual(draw(t), expected.get(t));
  assert.deepEqual(render(shuffled), audio);
  const after = memory();
  console.log(JSON.stringify({ before, after, hashes: audio.map(item => item.digest) }));
  assert.ok(after.arrayBuffers - before.arrayBuffers < 1024 * 1024, "retained audio buffers");
  assert.ok(after.heapUsed - before.heapUsed < 8 * 1024 * 1024, "unbounded seek history");
}

test("300s timeline, springCamera, stage, score and foley seek deterministically with bounded retention", t => {
  const child = spawnSync(process.execPath, ["--expose-gc", "--input-type=module", "-e",
    `await (${longFilm.toString()})()`], { encoding: "utf8", timeout: 180000 });
  t.diagnostic(child.stdout.trim());
  assert.equal(child.status, 0, child.stderr || child.error?.message);
});
