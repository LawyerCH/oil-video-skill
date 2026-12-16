import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { launch } from "../scripts/chrome.mjs";
import { synthPCM } from "../scripts/sound.mjs";
import { signalAudit, spectrum } from "../scripts/sfx-audit.mjs";
import "../engine/motion.js";
import "../engine/timeline.js";

test("six-axis spring rebuilds on edit and recoil is a local zoom multiplier", () => {
  const tl = OilVideo.timeline(3).springCamera();
  assert.equal(tl.camera(2).zoom, 1);
  const goal = { x: 600, y: 700, pitch: 9, yaw: -12, roll: 4, zoom: 1.5 };
  tl.focus(1, goal);
  const times = [0, .87, .9812, 1, 1.08, 1.2, 2];
  const poses = times.map(tl.camera);
  for (const key of Object.keys(goal)) {
    assert.notEqual(poses[0][key], poses[3][key]);
    assert.ok(Math.abs(poses.at(-1)[key] - goal[key]) < .001);
  }
  for (const i of [2, 6, 0, 4, 1, 5, 3]) assert.deepEqual(tl.camera(times[i]), poses[i]);
  tl.click(1, 600, 700);
  const zoom = poses[4].zoom * (1 - .028 * Math.sin(27 * .08) * Math.exp(-.8));
  assert.deepEqual(tl.camera(1.08), { ...poses[4], zoom });
  assert.deepEqual(tl.camera(2), poses.at(-1));
  tl.loop = true;
  assert.deepEqual(tl.camera(3), tl.camera(0));
  for (const opts of [{ freq: 0 }, { damping: NaN }, { response: Infinity }, { recoil: 1 }, { depthBlur: -1 }])
    assert.throws(() => tl.springCamera(opts), RangeError);
});

test("cyan transient, pitch staircase and sheen have no clipped or sustained tones", () => {
  const tl = OilVideo.timeline(3).sound("key", 0, { count: 6, interval: .06 })
    .click(.5, 850, 450).sound("tone", .8, { freq: 480, rise: 2, count: 8, interval: .11 })
    .sound("sheen", 2, { pan: -.3, endPan: .3 });
  const plan = tl.exportAudioPlan();
  const pcm = synthPCM(plan);
  assert.deepEqual(spectrum(pcm).fail, []);
  assert.ok(signalAudit(pcm).peak < 1);
  assert.deepEqual(pcm, synthPCM(plan));
  const sine = Float32Array.from({ length: 48000 }, (_, i) => .5 * Math.sin(Math.floor(i / 2) * Math.PI / 15));
  assert.ok(spectrum(sine).fail.includes("sustainedTone"));
});

test("Oil UI follows transformed guides and reproduces shuffled RGBA at both delivery sizes", async t => {
  const errors = [], browser = await launch(errors);
  t.after(browser.close);
  const server = spawn(process.execPath, ["scripts/serve.mjs", "examples/oil-ui-cyan"]);
  t.after(async () => {
    const closed = once(server, "close");
    server.kill();
    await closed;
  });
  const [data] = await once(server.stdout, "data");
  for (const ratio of ["3:4", "16:9"]) {
    const url = data.toString().trim() + "/stage?render=1&ratio=" + ratio;
    await browser.call("Page.navigate", { url });
    for (let n = 0; n < 120; n++) {
      if (await browser.evaluate('location.href === "' + url + '" && typeof draw === "function"')) break;
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    const result = await browser.evaluate(`assetsReady.then(() => {
      const canvas = document.querySelector("canvas");
      const { width, height } = canvas;
      const ctx = new OffscreenCanvas(width, height).getContext("2d", { willReadFrequently: true });
      const s = OilVideo.stage(ctx);
      ctx.save();
      ctx.translate(100, 120);
      ctx.scale(2, 2);
      s.entity("host", "surface", 0, 0, 100, 100);
      ctx.restore();
      s.guide("host", { style: "draft" });
      const pixel = (x, y) => [...ctx.getImageData(x, y, 1, 1).data];
      for (const x of [100, 300]) for (const y of [120, 320])
        if (pixel(x, y).join() !== "0,196,255,255") throw Error("misplaced handle");
      if (pixel(200, 120)[3] || pixel(200, 220)[3]) throw Error("guide crossed content");
      function pixels(frame) {
        draw(frame / 60);
        ctx.drawImage(canvas, 0, 0);
        return ctx.getImageData(0, 0, width, height).data;
      }
      const frames = [12, 105, 217, 269, 395, 449, 570, 653, 794, 927, 989, 1045, 1121];
      const refs = frames.map(pixels);
      for (const i of [11, 5, 1, 6, 10, 2, 8, 3, 9, 0, 12, 4, 7]) {
        const sample = pixels(frames[i]);
        for (let j = 0; j < sample.length; j++)
          if (sample[j] !== refs[i][j]) throw Error("RGBA mismatch at frame " + frames[i] + " byte " + j);
      }
      return [width, height, duration];
    })`);
    assert.deepEqual(result, ratio === "3:4" ? [1152, 1536, 19.5] : [1920, 1080, 19.5]);
  }
  assert.deepEqual(errors, []);
});
