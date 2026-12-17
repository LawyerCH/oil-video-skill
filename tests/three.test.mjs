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

test("3d canvasScreen redraws WebGL2 bytes on arbitrary seeks to 300s under every preset", async t => {
  const dir = scaffold(t);
  writeFileSync(join(dir, "film.js"), `
    const preset = new URLSearchParams(location.search).get("preset");
    OilVideo.three.mount({
      duration: 300, preset, track: OilVideo.three.rail([[0, 0, 0, 6]]),
      setup({ canvasScreen, glassCard, pedestal, pillarGroup, ringLayout, hud, lights, scene }) {
        const panel = canvasScreen({
          width: 3, pxW: 600, pxH: 300,
          draw({ ctx, text, rect, palette }, w, h, t) {
            window.sampled = t;
            rect(0, 0, w, h, t === 300 ? "#ee3322" : palette.base);
            text(t.toFixed(4), 22, 90, 58);
            rect(20, 230, 550 * t / 300, 30, palette.accent, 5);
            // Deliberately leak transform, clip and alpha to challenge the next draw.
            ctx.translate(100, 100);
            ctx.globalAlpha = .1;
            ctx.clip();
          },
        });
        const cards = [glassCard({ width: .25 }), glassCard({ width: .25 })];
        ringLayout(cards, 1.75, Math.PI / 2);
        pedestal({ radius: 1.5 }).position.y = -1.45;
        const bars = pillarGroup({ heights: [.2, .3, .4, .23], columns: 2 });
        bars.position.y = -1.36;
        hud(({ rect }) => rect(0, 0, 40, 40, "#ff00ff"));
        window.studioInfo = [preset, lights.key.color.getHex(), lights.rim.color.getHex(),
          scene.environment.mapping === THREE.CubeUVReflectionMapping ? scene.userData.studioEnv.signature : "not-pmrem",
          panel.children[0].material.map.colorSpace];
        return () => {};
      },
    });`);
  const errors = [];
  const browser = await launch(errors);
  t.after(browser.close);
  const samples = [];
  for (const preset of ["obsidian-studio", "gallery-light", "cobalt-lab", "warm-atelier"]) {
    const url = new URL("file://" + join(dir, "index.html") + "?render=1&ratio=1:1&preset=" + preset);
    await browser.call("Page.navigate", { url: url.href });
    for (let i = 0; i < 120 && !await browser.evaluate(
      "window.studioInfo?.[0] === " + JSON.stringify(preset)); i++) await wait(50);
    const result = await browser.evaluate(`assetsReady.then(() => {
      const canvas = document.querySelector("canvas"), gl = canvas.getContext("webgl2");
      const { width, height } = canvas;
      function frame(t) {
        draw(t);
        if (sampled !== t) throw Error("wrong slot time " + sampled);
        const data = new Uint8Array(width * height * 4);
        gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, data);
        return data;
      }
      const times = [0, .013, 146.75, 300 - 1/60, 300];
      const refs = times.map(frame);
      for (const i of [4, 2, 1, 0, 3, 2, 4]) {
        const data = frame(times[i]);
        const mismatch = data.findIndex((v, j) => v !== refs[i][j]);
        if (mismatch !== -1) throw Error("RGBA mismatch at " + times[i] + " byte " + mismatch);
      }
      const center = (height / 2 * width + width / 2) * 4;
      if (refs[4][center] - refs[0][center] < 130) throw Error("stale screen texture");
      if (!refs[1].some((v, j) => v !== refs[0][j])) throw Error("missing subframe change");
      const top = ((height - 10) * width + 10) * 4;
      return [studioInfo, gl.getError(), [...refs[4].slice(top, top + 3)], refs[0].slice(0, 3).join(",")];
    })`);
    const [[name, key, rim, wall, encoding], error, hudPixel, background] = result;
    assert.deepEqual([name, encoding, error, hudPixel], [preset, "srgb", 0, [255, 0, 255]]);
    samples.push([key, rim, wall, background]);
  }
  for (const i of [0, 1, 2, 3]) assert.equal(new Set(samples.map(row => row[i])).size, 4);
  assert.deepEqual(errors, []);
});
