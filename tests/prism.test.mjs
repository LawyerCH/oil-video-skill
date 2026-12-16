import { test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { launch } from "../scripts/chrome.mjs";
import { prism } from "../scripts/engines.mjs";
import { readStoryboard } from "../scripts/storyboard.mjs";

const dusk = join(prism, "examples/dusk");
const read = path => readFileSync(path, "utf8");

function project(t) {
  const temp = mkdtempSync(join(tmpdir(), "oil-prism-"));
  t.after(() => rmSync(temp, { recursive: true, force: true }));
  const root = join(temp, "film"), srt = join(temp, "line.srt");
  writeFileSync(srt, "1\n00:00:00,000 --> 00:00:01,000\n晚霞\n");
  execFileSync(process.execPath, ["scripts/init.mjs", root, "--style", "prism", "--ratio", "3:4",
    "--accent", "#6834AB", "--srt", srt]);
  return { root, render(mode, output, status) {
    const out = join(temp, output);
    const run = spawnSync(process.execPath, ["scripts/render.mjs", root, mode, "--strict", "--out", out],
      { encoding: "utf8" });
    assert.equal(run.status, status, run.stdout + run.stderr);
    return { out, check: JSON.parse(read(join(temp, "check.json"))) };
  } };
}

test("Prism init exports a standalone 60 fps SRT film with linear peak foley", t => {
  const { root, render } = project(t);
  assert.deepEqual(readStoryboard(root).warnings, []);
  assert.match(read(join(root, "storyboard.md")), /晚霞/);
  assert.match(read(join(root, "film.js")), /#6834AB/);
  assert.equal(read(join(root, "engine/prism.js")), read(join(prism, "engine/prism.js")));
  const { check, out } = render("--export", "film.mp4", 0);
  assert.deepEqual(check.warnings, []);
  assert.equal(check.ok, true);
  assert.deepEqual(check.size, [1152, 1536]);
  assert.equal(check.audio.normalization.mode, "linear-peak");
  assert.ok(Math.abs(check.audio.encoded.truePeak + 11) < 2);
  const { streams } = JSON.parse(execFileSync("ffprobe", ["-v", "error", "-show_streams", "-of", "json", out]));
  assert.equal(streams.find(s => s.codec_type === "video").nb_frames, "60");
  assert.equal(streams.find(s => s.codec_type === "audio").codec_name, "aac");
});

test("Prism reports the undecodable plate by asset id and path", t => {
  const { root, render } = project(t);
  writeFileSync(join(root, "assets/bad.webp"), "broken");
  writeFileSync(join(root, "film.js"), `
    window.assetsReady = OilVideo.prism.load({ sunset: "assets/bad.webp" });
    OilVideo.mount({ tl: OilVideo.timeline(1).scene(0, "sunset"), draw() {} });
  `);
  const { check } = render("--sheet", "grid.jpg", 1);
  assert.equal(check.ok, false);
  assert.match(check.errors.join("\n"), /cannot decode image: sunset .*assets\/bad.webp/);
});

test("Prism preview reproduces every RGBA byte after unordered spectral and slider seeks", async t => {
  const board = readStoryboard(dusk);
  assert.deepEqual(board.warnings, []);
  assert.equal(board.assets.length, 2);
  const server = spawn(process.execPath, ["scripts/serve.mjs", dusk, "--watch"]);
  t.after(async () => {
    if (server.exitCode === null) {
      server.kill();
      await once(server, "exit");
    }
  });
  const [line] = await once(server.stdout, "data", { signal: AbortSignal.timeout(10000) });
  const url = line.toString().trim();
  assert.equal((await fetch(url + "/prism/starter.js")).status, 404);
  const errors = [], browser = await launch(errors);
  t.after(browser.close);
  await browser.call("Page.navigate", { url: url + "/stage?render=1" });
  for (let i = 0; i < 100 && !await browser.evaluate("!!window.assetsReady"); i++) await wait(50);
  const result = await browser.evaluate(`assetsReady.then(() => {
    const canvas = document.querySelector("canvas");
    const ctx = new OffscreenCanvas(canvas.width, canvas.height).getContext("2d", { willReadFrequently: true });
    function pixels(frame) {
      draw(frame / 60);
      ctx.drawImage(canvas, 0, 0);
      return ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    }
    const frames = [0, 80, 141, 204, 234, 249, 258, 284, 320, 351, 410, 452, 530];
    const refs = frames.map(pixels);
    for (const i of [6, 12, 0, 4, 11, 3, 1, 5, 7, 9, 2, 10, 8]) {
      const actual = pixels(frames[i]);
      for (let j = 0; j < actual.length; j++)
        if (actual[j] !== refs[i][j]) throw Error("RGBA mismatch at F" + frames[i] + " byte " + j);
    }
    const plan = exportAudioPlan();
    return [beatPlan.map(b => Math.round(b.t * 60)), plan.sfxEvents.map(e => e.at), plan.bgm,
      refs[5].some((v, i) => v !== refs[6][i]), refs[9].some((v, i) => v !== refs[10][i])];
  })`);
  assert.deepEqual(errors, []);
  assert.deepEqual(result, [board.beats.map(b => b.startFrame), [3.4, 6.2], "clean-pluck", true, true]);
});
