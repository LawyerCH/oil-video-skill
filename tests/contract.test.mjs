import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { execFileSync, spawnSync } from "node:child_process";
import { launch } from "../scripts/chrome.mjs";

const read = path => readFileSync(path, "utf8");
const core = "4b3698b584055fda8703270e00bdc460504db010a09cd4471094de47bdca8d29";

test("shared @core bytes", () => {
  const [, code] = read("engine/motion.js").match(/\/\/ @core-begin\n([\s\S]+?)\/\/ @core-end/);
  assert.equal(createHash("sha256").update(code).digest("hex"), core);
});

test("12 unordered flagship seeks reproduce every RGBA byte", async t => {
  const errors = [];
  const browser = await launch(errors);
  t.after(browser.close);
  await browser.evaluate('document.body.innerHTML="<canvas></canvas>"');
  for (const name of ["motion", "timeline", "camera", "cursors", "stage"])
    await browser.evaluate(read("engine/" + name + ".js"));
  await browser.evaluate(read("examples/flagship/film.js"));
  const result = await browser.evaluate(`assetsReady.then(() => {
    const times = [0, 1.12, 2, 2.2, 2.4, 5.38, 6.49, 7.4, 7.6, 7.9, 11.5, 13.9];
    const canvas = document.querySelector("canvas"), dst = document.createElement("canvas");
    dst.width = canvas.width;
    dst.height = canvas.height;
    const ctx = dst.getContext("2d", {willReadFrequently:true});
    function pixels(t) {
      draw(t);
      ctx.drawImage(canvas, 0, 0);
      return ctx.getImageData(0, 0, dst.width, dst.height).data;
    }
    const refs = times.map(pixels);
    for (const i of [6, 3, 10, 0, 9, 4, 2, 8, 1, 11, 7, 5]) {
      const actual = pixels(times[i]);
      for (let j = 0; j < actual.length; j++)
        if (refs[i][j] !== actual[j]) throw Error("RGBA mismatch at " + times[i] + ", byte " + j);
    }
    return [duration, loop, beatPlan.length, scaleTrack(0), auditFraming()];
  })`);
  assert.deepEqual(errors, []);
  assert.deepEqual(result.slice(0, 4), [14, true, 12, 1.12]);
  assert.ok(result[4] >= .3);
});

function project(t) {
  const dir = mkdtempSync(join(tmpdir(), "oil-contract-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  execFileSync(process.execPath, ["scripts/init.mjs", dir]);
  const file = join(dir, "film.js");
  const source = read(file);
  function render(code, args = ["--sheet", "--strict"], fault) {
    writeFileSync(file, code);
    const out = join(dir, args.includes("--sheet") ? "grid.jpg" : "test.mp4");
    const run = spawnSync(process.execPath, ["scripts/render.mjs", dir, ...args, "--out", out],
      { encoding: "utf8", timeout: 120000 });
    const report = JSON.parse(read(join(dir, "check.json")));
    assert.equal(run.status, fault ? 1 : 0, run.stdout + run.stderr + JSON.stringify(report.warnings));
    if (fault) assert.match(report.errors.join(" "), fault);
    return report;
  }
  return { render, source, dir };
}

test("blank, exception, undeclared overflow and equal beats fail, then recover", t => {
  const { render, source } = project(t);
  render(source + '\nwindow.draw = () => { const c = document.querySelector("canvas"); const gl = c.getContext("webgl2"); if (gl) gl.clear(gl.COLOR_BUFFER_BIT); else c.getContext("2d").clearRect(0,0,c.width,c.height) }',
    undefined, /blank frame/);
  render(source + '\nwindow.draw = () => { throw Error("draw fault") }', undefined, /draw fault/);
  render(source.replace("s.text(label, cx", "s.text(label, -80"), undefined, /text out of bounds/);
  render(source + '\nwindow.beatPlan = [0,2,4,6,8].map(t => ({t,kind:"hold"}))',
    undefined, /art.evenPacing/);
  assert.equal(render(source).ok, true);
});

test("canvas posters and non-closing loop", t => {
  const { render, source, dir } = project(t);
  const short = source.replace(/const cues = [\s\S]+?const ratio/,
    'const cues = [{start:0,end:.5,label:"测试"}]\nconst ratio');
  const report = render(short, ["--export", "--poster", "--ratio", "1:1"]);
  assert.deepEqual(report.size, [1080, 1080]);
  for (const [name, size] of [["poster.jpg", 1080], ["poster-960.webp", 960]]) {
    const dimensions = execFileSync("ffprobe", ["-v", "error", "-show_entries", "stream=width,height",
      "-of", "csv=p=0", join(dir, name)], { encoding: "utf8" });
    assert.equal(dimensions.trim(), size + "," + size);
  }
  render(short, ["--sheet", "--loop"], /loop MAD/);
});

test("five beat init passes strict sheet", t => {
  const { render, source } = project(t);
  const report = render(source);
  assert.deepEqual(report.size, [1920, 1080]);
  assert.deepEqual(report.art.beats.map(v => Math.round(v * 10)), [9, 28, 11, 32, 20]);
  assert.deepEqual(report.art.fail, []);
  assert.deepEqual(report.warnings, []);
});
