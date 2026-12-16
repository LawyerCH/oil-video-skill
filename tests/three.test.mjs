import { test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { launch } from "../scripts/chrome.mjs";
import { readStoryboard } from "../scripts/storyboard.mjs";
import { three } from "../scripts/engines.mjs";

const iris = join(three, "examples/iris");
async function serve(t, dir) {
  const server = spawn(process.execPath, ["scripts/serve.mjs", dir, "--watch"]);
  t.after(async () => {
    if (server.exitCode === null) {
      server.kill();
      await once(server, "exit");
    }
  });
  const [line] = await once(server.stdout, "data", { signal: AbortSignal.timeout(10000) });
  return line.toString().trim();
}

function scaffold(t) {
  const dir = mkdtempSync(join(tmpdir(), "oil-three-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  execFileSync(process.execPath, ["scripts/init.mjs", dir, "--style", "3d", "--ratio", "3:4"]);
  return dir;
}

test("3d init copies a complete local Three distribution and renders decoded sRGB plates", async t => {
  const dir = scaffold(t);
  assert.deepEqual(readStoryboard(dir).warnings, []);
  for (const name of ["three.min.js", "THREE-LICENSE.txt", "studio3d.js"])
    assert.deepEqual(readFileSync(join(dir, "engine", name)), readFileSync(join(three, "engine", name)));
  const errors = [];
  const browser = await launch(errors);
  t.after(browser.close);
  const open = async url => {
    await browser.call("Page.navigate", { url });
    for (let i = 0; i < 120 && !await browser.evaluate("!!window.assetsReady"); i++) await wait(50);
    return browser.evaluate("assetsReady.then(() => [THREE.REVISION, ...['width','height'].map(k => document.querySelector('canvas')[k])])");
  };
  assert.deepEqual(await open(new URL("file://" + join(dir, "index.html") + "?render=1").href), ["160", 1152, 1536]);
  copyFileSync("examples/oil-ui-cyan/assets/A02.png", join(dir, "assets/ui.png"));
  writeFileSync(join(dir, "film.js"), `OilVideo.three.mount({
    duration: 1, images: { ui: "assets/ui.png" }, track: OilVideo.three.rail([[0, 0, 0, 5]]),
    setup({ maps, screen }) {
      const panel = screen(maps.ui, 3);
      const { width, height } = panel.children[0].geometry.parameters;
      window.plate = [maps.ui.colorSpace, width, height, maps.ui.image.height / maps.ui.image.width];
      return () => {};
    }
  });`);
  assert.deepEqual(await open(await serve(t, dir) + "/stage?render=1"), ["160", 1920, 1080]);
  const [color, w, h, aspect] = await browser.evaluate("plate");
  assert.equal(color, "srgb");
  assert.equal(w, 3);
  assert.equal(h / w, aspect);
  assert.deepEqual(errors, []);
});

test("3d iris reproduces every WebGL2 byte on backwards and subframe seeks across ratios", async t => {
  assert.deepEqual(readStoryboard(iris).warnings, []);
  const base = await serve(t, iris);
  const errors = [];
  const browser = await launch(errors);
  t.after(browser.close);
  for (const [ratio, w, h] of [["16:9", 1920, 1080], ["9:16", 1080, 1920], ["1:1", 1080, 1080]]) {
    const url = base + "/stage?render=1&ratio=" + ratio;
    await browser.call("Page.navigate", { url });
    for (let i = 0; i < 120 && !await browser.evaluate("!!window.assetsReady"); i++) await wait(50);
    const result = await browser.evaluate(`assetsReady.then(() => {
      const canvas = document.querySelector("canvas"), gl = canvas.getContext("webgl2");
      const times = [0, 1.517, 3.654, 5.99, 6, 7.5, 10.7];
      function frame(t) {
        draw(t);
        const data = new Uint8Array(canvas.width * canvas.height * 4);
        gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, data);
        if (!data.some((v, i) => i % 4 !== 3 && v > 135)) throw Error("empty at " + t);
        return data;
      }
      const refs = times.map(frame);
      for (const i of [5, 3, 0, 6, 2, 4, 1]) {
        const bytes = frame(times[i]);
        for (let j = 0; j < bytes.length; j++)
          if (bytes[j] !== refs[i][j]) throw Error("RGBA mismatch at " + times[i] + " byte " + j);
      }
      return [canvas.width, canvas.height, gl.getError(), refs[0].some((v, i) => v !== refs[1][i])];
    })`);
    assert.deepEqual(result, [w, h, 0, true]);
  }
  assert.deepEqual(errors, []);
});

test("3d render fails loudly when a local texture is corrupt", t => {
  const dir = scaffold(t);
  writeFileSync(join(dir, "assets/ui.png"), "corrupt");
  writeFileSync(join(dir, "film.js"), `OilVideo.three.mount({
    duration: 1, images: { ui: "assets/ui.png" }, track: OilVideo.three.rail([[0, 0, 0, 4]]),
    setup: () => () => {}
  });`);
  const run = spawnSync(process.execPath, ["scripts/render.mjs", dir, "--sheet", "--out", join(dir, "grid.jpg")]);
  const result = JSON.parse(readFileSync(join(dir, "check.json")));
  assert.equal(run.status, 1);
  assert.equal(result.ok, false);
  assert.match(result.errors.join("\n"), /cannot decode local texture: ui/);
});
