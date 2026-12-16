import test from "node:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { mixAudio } from "../scripts/music.mjs";
import { reviewNotes } from "../scripts/art.mjs";
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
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
      const frames = [12, 105, 217, 269, 395, 449, 570, 653, 794, 927, 989, 1045, 1121, 611, 713, 720, 727, 922, 923, 1056, 1169];
      const refs = frames.map(pixels);
      for (const i of [20, 11, 5, 1, 6, 18, 10, 2, 15, 8, 3, 9, 17, 0, 12, 4, 19, 7, 13, 16, 14]) {
        const sample = pixels(frames[i]);
        for (let j = 0; j < sample.length; j++)
          if (sample[j] !== refs[i][j]) throw Error("RGBA mismatch at frame " + frames[i] + " byte " + j);
      }
      return [width, height, duration];
    })`);
    await browser.evaluate(`(() => {
      const proto = CanvasRenderingContext2D.prototype;
      const fillText = proto.fillText, fill = proto.fill;
      const words = new Map();
      let surface;
      proto.fill = function(...args) {
        surface = this.fillStyle;
        return fill.apply(this, args);
      };
      proto.fillText = function(str, ...args) {
        words.set(str, surface);
        return fillText.call(this, str, ...args);
      };
      try {
        for (const [t, before, after] of [[3.53, "生成对比", "✓ 已生成"], [10.83, "选定方向", "✓ 已选定"],
          [16.4, "验收通过", "✓ 已通过"], [18.6, "开始使用  →", "打开中…"]]) {
          words.clear();
          draw(t - .05);
          const color = words.get(before);
          words.clear();
          draw(t + .08);
          if (!color || !words.has(after) || words.get(after) === color) throw Error("no state flip at " + t);
        }
        draw(1169 / 60);
        if (frameTrace.objects.some(o => o.key === "cursor" && o.visible > .01)) throw Error("cursor linger");
        draw(5.24);
        if (frameTrace.taps.some(t => Math.abs(t.dt) > .002)) throw Error("excess slide exposure");
      } finally {
        proto.fill = fill;
        proto.fillText = fillText;
      }
      return true;
    })()`);
    assert.deepEqual(result, ratio === "3:4" ? [1152, 1536, 19.5] : [1920, 1080, 19.5]);
  }
  assert.deepEqual(errors, []);
});

test("long camera moves keep travelling, and return damping acts only on the way back", () => {
  const path = zetaBack => OilVideo.timeline(5).springCamera({ zetaBack })
    .focus(0, { x: 960 }).focus(2, { x: 1260 }).focus(4, { x: 960 });
  const soft = path(.62), firm = path(1.2);
  for (const t of [.4, .8, 1.2, 1.6]) {
    assert.ok(soft.camera(t).x - soft.camera(t - .1).x > 8);
    assert.equal(soft.camera(t).x, firm.camera(t).x);
  }
  assert.ok(soft.camera(3).x < firm.camera(3).x - 5);
  for (const z of [0, -1, NaN, Infinity]) assert.throws(() => path(z), /spring camera/);
});

test("automatic air is optional and never stacks within a quarter second", () => {
  const tl = OilVideo.timeline(5).scene(0, "a").scene(1, "b", { duration: .5 })
    .focus(1.11, { zoom: 1.8 }).focus(2, { zoom: 1 }, { sound: false })
    .scene(2.5, "c", { sound: false }).scene(3.4, "d", { wash: true, sound: false });
  assert.deepEqual(tl.exportAudioPlan().events.map(e => e.type), ["sheet"]);
  const reverse = OilVideo.timeline(3).focus(1.1, { zoom: 1.5 }).scene(0, "a").scene(1, "b");
  assert.deepEqual(reverse.exportAudioPlan().events.map(e => e.type), ["glide"]);
});

test("tone sequences follow supplied voicings and octaves, rejecting corrupt scores", () => {
  const notes = opts => OilVideo.timeline(3).sound("tone", 0, opts).exportAudioPlan().events.map(e => e.freq);
  const freqs = [440, 554, 659];
  assert.deepEqual(notes({ freqs }), freqs);
  for (const [scale, steps] of [["major", [0, 2, 4, 5, 7, 9, 11, 12]], ["pentatonic", [0, 2, 4, 7, 9, 12]]]) {
    const hz = notes({ count: steps.length, scale });
    assert.deepEqual(hz.map(f => Math.round(12 * Math.log2(f / 440))), steps);
  }
  for (const opts of [{ freqs: [] }, { freqs: [NaN] }, { freqs: [0] }, { freqs, count: 2 },
    { freqs, scale: "major" }, { freqs, rise: 2 }, { scale: "x" }])
    assert.throws(() => notes(opts), RangeError);
});

test("contact double strike and HF survive, with quiet air and dry notes", () => {
  const voice = type => synthPCM({ duration: 1, events: [{ type, t: 0 }] });
  const peak = (pcm, start = 0, end = 1000) =>
    pcm.subarray(start * 96, end * 96).reduce((max, x) => Math.max(max, Math.abs(x)), 0);
  for (const type of ["click", "key"]) {
    const pcm = voice(type);
    assert.ok(spectrum(pcm).above6k > .01);
    assert.ok(Math.min(peak(pcm, 0, 12), peak(pcm, 32, 60)) > 4 * peak(pcm, 25, 31));
  }
  for (const type of ["glide", "sheet", "slide"])
    assert.ok(20 * Math.log10(peak(voice(type)) / peak(voice("click"))) < -15);
  for (const type of ["tone", "sheen"]) assert.ok(spectrum(voice(type)).above6k < 1e-8);
});

test("dry UI mix uses a constant gain and flags injected dynamic mode outside strict warnings", t => {
  const dir = mkdtempSync(join(tmpdir(), "cyan-level-")), out = join(dir, "dry.wav");
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const plan = { duration: 2, events: [{ type: "click", t: .2 }, { type: "glide", t: 1 }] };
  const effects = synthPCM(plan);
  const mix = mixAudio({ plan, effects, out });
  assert.equal(mix.normalization.mode, "linear-peak");
  assert.ok(Math.abs(mix.master.truePeak + 11) <= .1);
  const bytes = execFileSync("ffmpeg", ["-v", "error", "-i", out, "-f", "f32le", "pipe:1"]);
  assert.equal(bytes.length, effects.byteLength);
  const k = 10 ** (mix.normalization.gainDb / 20);
  for (const [i, sample] of effects.entries())
    assert.ok(Math.abs(bytes.readFloatLE(i * 4) - sample * k) < 1e-6);
  assert.match(reviewNotes(.24, mix)[0], /24.0%/);
  mix.normalization.mode = "dynamic";
  assert.match(reviewNotes(.24, mix)[1], /dynamic/);
  mix.tracks.music = true;
  assert.equal(reviewNotes(.24, mix).length, 1);
});
