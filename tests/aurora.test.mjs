import { test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { launch } from "../scripts/chrome.mjs";
import { aurora } from "../scripts/engines.mjs";
import { readStoryboard } from "../scripts/storyboard.mjs";

const gallery = join(aurora, "examples/optical-gallery");
const read = path => readFileSync(path, "utf8");

test("Aurora watch preview reproduces unordered WebGL2 frames and isolates cuts", async t => {
  const board = readStoryboard(gallery);
  assert.deepEqual(board.warnings, []);
  assert.equal(board.assets.length, 4);
  const server = spawn(process.execPath, ["scripts/serve.mjs", gallery, "--watch"]);
  t.after(async () => {
    if (server.exitCode === null) {
      server.kill();
      await once(server, "exit");
    }
  });
  const [line] = await once(server.stdout, "data", { signal: AbortSignal.timeout(10000) });
  const url = line.toString().trim();
  assert.equal((await fetch(url + "/version")).status, 200);
  assert.equal((await fetch(url + "/aurora/starter.js")).status, 404);
  assert.match(await (await fetch(url + "/")).text(), /潮汐/);
  const errors = [];
  const browser = await launch(errors);
  t.after(browser.close);
  await browser.call("Page.navigate", { url: url + "/stage?render=1" });
  for (let i = 0; i < 100 && !await browser.evaluate("!!window.assetsReady"); i++) await wait(50);
  const data = await browser.evaluate(`assetsReady.then(() => {
    const canvas = document.querySelector("canvas");
    const gl = canvas.getContext("webgl2");
    const frames = [0, 132, 213, 257, 258, 675, 716, 717, 880, 84, 374, 375, 441, 519, 630, 801, 810];
    function pixels(n) {
      draw(n / 60);
      if (frameTrace.taps.some(t => t.world !== frameTrace.world)) throw Error("mixed cut " + n);
      const bytes = new Uint8Array(canvas.width * canvas.height * 4);
      gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
      if (!bytes.some((v, i) => i % 4 !== 3 && v > 40)) throw Error("empty frame " + n);
      return bytes;
    }
    const refs = frames.map(pixels);
    for (const i of [4, 0, 6, 3, 8, 2, 5, 1, 7, 16, 9, 11, 14, 13, 10, 15, 12]) {
      const actual = pixels(frames[i]);
      for (let j = 0; j < actual.length; j++)
        if (actual[j] !== refs[i][j]) throw Error("RGBA mismatch at F" + frames[i] + " byte " + j);
    }
    const plan = exportAudioPlan();
    return [canvas.dataset.renderer, plan.bgm.preset, plan.beatPlan.map(b => Math.round(b.t * 60)),
      plan.beatPlan.filter(b => b.accent != null).length];
  })`);
  assert.deepEqual(errors, []);
  assert.deepEqual(data, ["WebGL2", "aurora-pulse", board.beats.map(b => b.startFrame), 7]);
  const joins = await browser.evaluate(`beats.slice(1).map(b => b.join ?? (b.relay ? "relay" : "wave"))`);
  assert.deepEqual(joins, ["rack", "relay", "dive", "pan", "wave", "slit", "relay", "relay", "relay", "iris"]);
  await assert.rejects(browser.evaluate('OilVideo.lens({getContext:()=>null})'), /WebGL2 unavailable/);
});

function project(t) {
  const temp = mkdtempSync(join(tmpdir(), "oil-aurora-"));
  t.after(() => rmSync(temp, { recursive: true, force: true }));
  const root = join(temp, "film");
  const srt = join(temp, "title.srt");
  writeFileSync(srt, "1\n00:00:00,000 --> 00:00:01,000\n微光\n");
  execFileSync(process.execPath, ["scripts/init.mjs", root, "--style", "aurora", "--srt", srt]);
  return { root, render(...args) {
    const result = spawnSync(process.execPath, ["scripts/render.mjs", root, ...args,
      "--out", join(temp, args.includes("--sheet") ? "grid.jpg" : "final.mp4")], { encoding: "utf8" });
    const check = JSON.parse(read(join(temp, "check.json")));
    assert.equal(result.status, check.ok ? 0 : 1, result.stdout + result.stderr);
    return check;
  } };
}

test("Aurora standalone scaffold exports a pure foley track with linear peak normalization", t => {
  const { root, render } = project(t);
  assert.deepEqual(readStoryboard(root).warnings, []);
  const check = render("--export", "--bgm", "none");
  assert.equal(check.ok, true, check.errors.join("\n"));
  assert.equal(check.renderer, "WebGL2");
  assert.equal(check.audio.normalization.mode, "linear-peak");
  assert.ok(check.audio.encoded.truePeak < -9 && check.audio.encoded.truePeak > -13);
});

test("Aurora sheet reports a broken asset instead of silently rendering an empty plate", t => {
  const { root, render } = project(t);
  writeFileSync(join(root, "film.js"), `OilVideo.mount({
    images: { plate: "assets/missing.png" },
    scenes: [{ duration: 1, draw() {} }]
  });`);
  const check = render("--sheet");
  assert.equal(check.ok, false);
  assert.match(check.errors.join("\n"), /cannot decode image: plate/);
});
