import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";
import { spawn } from "node:child_process";
import { launch } from "../scripts/chrome.mjs";
import { mixAudio } from "../scripts/music.mjs";

for (const name of ["motion", "sfx-events", "timeline", "fit", "orbit", "device", "deck", "stepped", "ornaments"])
  await import("../engine/" + name + ".js");

const O = OilVideo;
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-6, actual + " != " + expected);
const inside = (a, b) => a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.h <= b.y + b.h;
const overlaps = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

test("frame fractions precede safe clamp and wrapping preserves words and graphemes", () => {
  close(O.fitRect(1920, 1080, { hFrac: .75 }).h, 810);
  close(O.fitRect(1080, 1920, { wFrac: .84 }).w, 907.2);
  close(O.fitRect(1000, 1000, { hFrac: 1, margin: .1, cx: 1 }).x, 100);
  assert.throws(() => O.safeRect(10, 10, { margin: .5 }));
  const ctx = { save() {}, restore() {}, measureText: text => ({ width: Array.from(text).length }) };
  assert.deepEqual(O.measureWrap(ctx, "Hello world\n水边陶碗", 5), ["Hello", "world", "水边陶碗"]);
  assert.deepEqual(O.measureWrap(ctx, "abcdefgh", 4), ["abcd", "efgh"]);
  close(O.typeScale(1080).lead, 59.4);
});

test("orbit stops exactly and analytic velocity agrees with a central difference", () => {
  close(O.orbitAngle(0, { turns: 1.5 }), -3 * Math.PI);
  close(O.orbitAngle(1), 0);
  const pose = u => O.orbitPoses(11, u)[3];
  close(pose(1).arc, 0);
  assert.ok(pose(0).arc > pose(.2).arc);
  const dt = 1e-6;
  close((pose(.3 + dt).x - pose(.3 - dt).x) / (2 * dt * .4), pose(.3).vx);
  assert.ok(O.orbitPoses(12, .9, { exit: true })[0].arc > 0);
});

test("both phone sizes keep the attachment inside through insertion and expansion", () => {
  for (const [w, h] of [[1920, 1080], [1080, 1920]]) {
    const phone = O.deviceFrame(w, h);
    for (let i = 0; i <= 100; i++) {
      const a = O.composerLayout(phone, { attachU: i / 100 });
      const b = O.composerLayout(phone, { expandU: i / 100 });
      assert.ok(inside(a.thumb, a.box) && inside(b.thumb, b.box) && a.thumb.x > a.plus.x);
      assert.ok(!inside({ ...a.thumb, y: a.box.y - 1 }, a.box));
    }
  }
  close(O.composerLayout(O.deviceFrame(1920, 1080)).box.w, .51 * 1920);
  const pill = O.promptPill(1920, 1080);
  close(pill.w, 691.2);
  close(pill.dot.d, 75.6);
  close(pill.fontSize, 37.8);
});

test("perspective card foreshortens on its far edge and the next face takes center", () => {
  const hero = O.heroFrame(1920, 1080);
  assert.ok(hero.corners.every(p => p.x < hero.x || p.x > hero.x + hero.w));
  close(hero.w, 810);
  const front = O.cardDeck(3, 1, { flipU: .5 }).at(-1);
  assert.ok(O.deckEdge(front, 0).h > O.deckEdge(front, 1).h);
  close(O.cardDeck(3, 1, { flipU: 1 }).find(p => p.i === 1).x, 960);
  const [left, right, center] = O.darkStageEnter(3, 2);
  close(center.h, .76 * 1080);
  close(right.x - left.x + left.w, .72 * 1920);
  assert.ok(O.darkStageEnter(3, .3)[0].blur < O.darkStageEnter(3, .3)[1].blur);
});

test("hard steps floor around the origin, including negative offsets", () => {
  assert.equal(O.onN(9, 10, 3), 7);
  assert.throws(() => O.onN(9.5, 10, 3));
  assert.throws(() => O.onN(1, 1, 0));
  for (let i = 970; i < 999; i++)
    assert.equal(O.stepScale(O.onN(i, 970, 10), .568, [[980, .482], [990, .386]]),
      i < 980 ? .568 : i < 990 ? .482 : .386);
});

test("glyph bands exclude multiple subjects, reject impossible fits and seek without drift", () => {
  const area = { x: 0, y: 0, w: 1920, h: 1080 };
  const avoid = [O.heroFrame(1920, 1080), { x: 50, y: 0, w: 500, h: 130 }];
  const marks = O.microGlyphs(area, avoid);
  assert.equal(marks.length, 12);
  marks.forEach((g, i) => assert.ok(inside(g, area) && ![...avoid, ...marks.slice(0, i)].some(r => overlaps(g, r))));
  assert.deepEqual(O.microGlyphs(area, area), []);
  const before = O.ambientDust(100, 100, 5);
  O.ambientDust(100, 100, 0);
  assert.deepEqual(before, O.ambientDust(100, 100, 5));
});

test("audio permits soft timbres, rejects invalid cutoff and limits short PCM with headroom", t => {
  const tl = O.timeline(1);
  tl.tap("type", "soft", .4, { lowpass: 900, gainDb: -26 });
  assert.equal(tl.exportAudioPlan().sfxEvents[0].lowpass, 900);
  assert.throws(() => tl.tap("type", "bad", .3, { lowpass: Infinity }), /lowpass/);
  const root = mkdtempSync(join(tmpdir(), "relay-level-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const amplitude of [0, 1.2]) {
    const effects = new Float32Array(9600);
    effects[202] = amplitude;
    const mix = mixAudio({ plan: { duration: .1, events: [] }, effects, out: join(root, "short.wav") });
    assert.equal(mix.normalization.mode, "short-or-silent");
    if (amplitude) assert.ok(mix.master.truePeak != null && mix.master.truePeak <= -2);
    else assert.equal(mix.master.truePeak, null);
  }
});

test("Relay RGBA is identical across shuffled seeks, both aspects and replacement media", async t => {
  const errors = [], browser = await launch(errors);
  t.after(browser.close);
  const project = "examples/relay-white/";
  const server = spawn(process.execPath, ["scripts/serve.mjs", project]);
  t.after(async () => {
    const closed = once(server, "close");
    server.kill();
    await closed;
  });
  const [address] = await once(server.stdout, "data");
  const url = address.toString().trim() + "/stage";
  for (const ratio of ["16:9", "9:16"]) {
    await browser.call("Page.navigate", { url: url + "?render=1&ratio=" + ratio });
    for (let i = 0; i < 120; i++) {
      if (await browser.evaluate('document.readyState === "complete" && typeof window.draw === "function" && location.search.includes("' + ratio + '")')) break;
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    for (const swap of [false, true]) {
      if (swap) {
        await browser.evaluate(`(() => {
          const original = OilVideo.mount;
          OilVideo.mount = options => {
            options.tl.blur(16, 16.65);
            original(options);
          };
          const scale = OilVideo.stepScale;
          window.steps = [];
          OilVideo.stepScale = (...args) => {
            const value = scale(...args);
            steps.push(value);
            return value;
          };
        })()`);
        await browser.evaluate(readFileSync(project + "swap.js", "utf8"));
        await browser.evaluate(readFileSync(project + "film.js", "utf8"));
      }
      const result = await browser.evaluate(`assetsReady.then(() => {
        const canvas = document.querySelector("canvas");
        const { width, height } = canvas;
        const ctx = new OffscreenCanvas(width, height).getContext("2d", { willReadFrequently: true });
        function pixels(frame) {
          draw(frame / 60);
          ctx.drawImage(canvas, 0, 0);
          return ctx.getImageData(0, 0, width, height).data;
        }
        const indices = [32, 92, 146, 242, 300, 410, 450, 593, 644, 699, 820, 979, 980, 990, 1000];
        const refs = indices.map(pixels);
        let seed = 824;
        const order = indices.map((_, i) => i);
        while (order.length) {
          seed = seed * 16807 % 2147483647;
          const [i] = order.splice(seed % order.length, 1);
          const data = pixels(indices[i]);
          for (let j = 0; j < data.length; j++)
            if (data[j] !== refs[i][j]) throw Error("different pixel byte " + j + " frame " + indices[i]);
        }
        if (window.steps) {
          for (const [frame, target] of [[979, .568], [980, .482], [990, .386]]) {
            steps.length = 0;
            draw(frame / 60);
            if (steps.length !== 5 || steps.some(value => value !== target)) throw Error("ghost step");
          }
        }
        return [width, height, relayTheme.brand, exportAudioPlan().sfxEvents.length];
      })`);
      assert.deepEqual(result, [...frameSize(ratio), swap ? "Plein" : "Relay", swap ? 85 : 71]);
    }
  }
  assert.deepEqual(errors, []);
});

function frameSize(ratio) {
  return ratio === "16:9" ? [1920, 1080] : [1080, 1920];
}
