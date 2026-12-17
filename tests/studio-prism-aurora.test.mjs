import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { setTimeout as wait } from "node:timers/promises";
import { launch } from "../scripts/chrome.mjs";
import { aurora, prism, repo, shared, optics } from "../scripts/engines.mjs";

function scratch(t, prefix = "oil-studio-pa-") {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test("Prism optics refract behind-glass pixels with RGB chromatic dispersion, caustics, and procedural paper grain", async t => {
  const errors = [], browser = await launch(errors);
  t.after(browser.close);
  for (const key of ["motion", "timeline", "studio", "stage", "prism"]) {
    await browser.evaluate(readFileSync(join(key === "prism" ? prism : repo, "engine", key + ".js"), "utf8"));
  }
  const res = await browser.evaluate(`(() => {
    const p = OilVideo.prism;
    const W = 480, H = 320;
    const c = new OffscreenCanvas(W, H).getContext("2d", { willReadFrequently: true });

    // 1. Procedural paper grain vs flat paperTexture: false
    p.studio(c, W, H, { paper: "#f6f0e4", glows: [] }, { paperTexture: false, beam: 0 });
    const flatPx = c.getImageData(80, 80, 120, 120).data;
    p.studio(c, W, H, { paper: "#f6f0e4", glows: [] }, { fiber: 0.11, beam: 0, t: 1.5 });
    const grainPx = c.getImageData(80, 80, 120, 120).data;
    const localDiff = (data) => {
      let sum = 0, n = 0;
      for (let y = 1; y < 119; y++) {
        for (let x = 1; x < 119; x++) {
          const i = (y * 120 + x) * 4;
          const j = (y * 120 + x - 1) * 4;
          sum += Math.abs(data[i] - data[j]) + Math.abs(data[i + 1] - data[j + 1]);
          n++;
        }
      }
      return sum / n;
    };
    const flatVar = localDiff(flatPx);
    const grainVar = localDiff(grainPx);

    // 2. Neutral black-and-white vertical edge behind prism.optic("bar") must split R and B channels
    const paintNeutralEdge = () => {
      c.reset();
      c.fillStyle = "#f4f4f4";
      c.fillRect(0, 0, W, H);
      c.fillStyle = "#111111";
      c.fillRect(W * 0.48, 0, W * 0.14, H);
    };
    paintNeutralEdge();
    const before = c.getImageData(0, 0, W, H).data;
    p.optic(c, {
      shape: "bar", cx: W * 0.50, cy: H * 0.50, w: 110, h: 240,
      angle: 0, refract: 28, dispersion: 0, fresnel: 0.85, caustics: 0,
    });
    const afterNoDisp = c.getImageData(0, 0, W, H).data;
    paintNeutralEdge();
    p.optic(c, {
      shape: "bar", cx: W * 0.50, cy: H * 0.50, w: 110, h: 240,
      angle: 0, refract: 28, dispersion: 0.52, fresnel: 0.85, caustics: 0.85,
    });
    const afterBar = c.getImageData(0, 0, W, H).data;

    let maxChromaSplit = 0, maxNoDispSplit = 0, refractedDiffs = 0, causticDiffs = 0;
    for (let y = 70; y < 250; y++) {
      // Strictly interior of the glass bar (away from rim stroke)
      for (let x = 196; x < 284; x++) {
        const i = (y * W + x) * 4;
        const rb = Math.abs(afterBar[i] - afterBar[i + 2]);
        const rb0 = Math.abs(afterNoDisp[i] - afterNoDisp[i + 2]);
        if (rb > maxChromaSplit) maxChromaSplit = rb;
        if (rb0 > maxNoDispSplit) maxNoDispSplit = rb0;
        if (Math.abs(afterBar[i] - before[i]) > 20) refractedDiffs++;
      }
      // Caustics cast outside the right side of the glass bar (light from upper-left -> cast lower-right)
      for (let x = 302; x < 360; x++) {
        const i = (y * W + x) * 4;
        if (Math.abs(afterBar[i] - before[i]) + Math.abs(afterBar[i + 2] - before[i + 2]) > 6) {
          causticDiffs++;
        }
      }
    }

    // 3. Test lens & sphere shapes and verify zero errors + refraction shift
    paintNeutralEdge();
    p.optic(c, { shape: "lens", cx: W * 0.50, cy: H * 0.50, w: 120, h: 200, refract: 26, dispersion: 0.44 });
    const afterLens = c.getImageData(180, 60, 120, 200).data;
    let lensChroma = 0;
    for (let i = 0; i < afterLens.length; i += 4) {
      lensChroma = Math.max(lensChroma, Math.abs(afterLens[i] - afterLens[i + 2]));
    }

    paintNeutralEdge();
    p.optic(c, { shape: "sphere", x: W * 0.50, y: H * 0.50, r: 82, refract: 34, dispersion: 0.48 });
    const afterSphere = c.getImageData(160, 80, 160, 160).data;
    let sphereChroma = 0;
    for (let i = 0; i < afterSphere.length; i += 4) {
      sphereChroma = Math.max(sphereChroma, Math.abs(afterSphere[i] - afterSphere[i + 2]));
    }

    return { flatVar, grainVar, maxChromaSplit, maxNoDispSplit, refractedDiffs, causticDiffs, lensChroma, sphereChroma };
  })()`);
  assert.deepEqual(errors, []);
  assert.ok(res.grainVar > res.flatVar + 1.2, `expected procedural paper grain variance > flat (${res.grainVar} vs ${res.flatVar})`);
  assert.ok(res.maxChromaSplit > res.maxNoDispSplit + 40,
    `expected interior RGB chromatic dispersion split (${res.maxChromaSplit}) > zero-dispersion baseline + 40 (${res.maxNoDispSplit})`);
  assert.ok(res.refractedDiffs > 1500, `expected refracted pixel area > 1500, got ${res.refractedDiffs}`);
  assert.ok(res.causticDiffs > 120, `expected caustics cast outside glass silhouette > 120px, got ${res.causticDiffs}`);
  assert.ok(res.lensChroma >= 22, `expected lens chromatic dispersion >= 22, got ${res.lensChroma}`);
  assert.ok(res.sphereChroma >= 24, `expected sphere chromatic dispersion >= 24, got ${res.sphereChroma}`);
});

test("Prism camera micro-motion, through velocity, paper physics, finish toggle, and 300s determinism", async t => {
  const dir = scratch(t, "oil-prism-finish-");
  const init = spawnSync(process.execPath, ["scripts/init.mjs", dir, "--style", "prism"], { encoding: "utf8" });
  assert.equal(init.status, 0, init.stderr);
  // Write a 300s test film exercising camera, studio, optic, fold, pageTurn, cropReveal, dataCurve, finish
  writeFileSync(join(dir, "film.js"), `
    const { prism, clamp, velocityCurve } = OilVideo;
    const [w, h] = [480, 270];
    const tl = OilVideo.timeline(300, w, h).scene(0, "studio");
    const keys = [
      { t: 0, x: 0.5, y: 0.5, zoom: 1.0, rotation: 0 },
      { t: 150, x: 0.46, y: 0.5, zoom: 1.35, rotation: 0.02, through: true },
      { t: 300, x: 0.54, y: 0.5, zoom: 1.05, rotation: -0.01 },
    ];
    const stopKeys = keys.map(k => ({ ...k, through: false }));
    window.cameraAudit = {
      holdMicroDelta: Math.abs(
        prism.camera(1.0, [{ t: 0, zoom: 1 }, { t: 4, zoom: 1 }]).zoom -
        prism.camera(1.9, [{ t: 0, zoom: 1 }, { t: 4, zoom: 1 }]).zoom
      ),
      throughVel: Math.abs(
        prism.camera(150.2, keys, { micro: 0 }).x - prism.camera(149.8, keys, { micro: 0 }).x
      ),
      stopVel: Math.abs(
        prism.camera(150.2, stopKeys, { micro: 0 }).x - prism.camera(149.8, stopKeys, { micro: 0 }).x
      ),
    };
    const vals = [12, 24, 38, 52, 74, 88, 95];
    OilVideo.mount({
      tl, ratio: "16:9",
      finish: { grain: 0.04, dither: 1, vignette: 0.09 },
      draw(s, t, state, c) {
        const u = clamp(t / 300);
        const cam = prism.camera(t, keys, { micro: 0.8 });
        prism.studio(c, w, h, { accent: "#c2591a" }, { t, fiber: 0.09, beam: 0.16 });
        prism.applyCamera(c, w, h, cam, () => {
          prism.fold(c, { x: 40, y: 36, w: 180, h: 196, radius: 4 }, 0.35 + 0.65 * u, {
            panels: 2,
            slot(ui, r) {
              prism.dataCurve(ui.c, { x: 16, y: 30, w: r.w - 32, h: r.h - 60 }, vals, 0.25 + 0.75 * u, {
                color: "#c2591a", strokeWidth: 2,
              });
            },
          });
          prism.pageTurn(c, { x: 250, y: 36, w: 190, h: 196, radius: 4 }, u, {
            from(ui, r) { ui.title("A", 30, 120, 90); },
            to(ui, r) { ui.title("B", 30, 120, 90, "#c2591a"); },
          });
          prism.optic(c, {
            shape: "bar", cx: 120 + 240 * u, cy: 135, w: 68, h: 210, angle: -0.18,
            refract: 20, dispersion: 0.45, caustics: 0.7,
          });
        });
      },
    });
  `);

  const errors = [], browser = await launch(errors);
  t.after(browser.close);
  const baseUrl = new URL("file://" + join(dir, "index.html")).href;

  // Render with finish ON and check 300s unordered byte-exact determinism
  await browser.call("Page.navigate", { url: baseUrl + "?render=1" });
  for (let i = 0; i < 100 && !await browser.evaluate("!!window.assetsReady"); i++) await wait(40);
  const onRes = await browser.evaluate(`assetsReady.then(() => {
    const canvas = document.querySelector("canvas");
    const ctx = new OffscreenCanvas(canvas.width, canvas.height).getContext("2d", { willReadFrequently: true });
    function pixels(t) {
      draw(t);
      ctx.drawImage(canvas, 0, 0);
      return ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    }
    const times = [0, 1 / 60, 42.5, 149.5, 150, 218.25, 299 + 59 / 60, 300];
    const refs = times.map(pixels);
    for (const i of [7, 0, 4, 2, 6, 1, 5, 3]) {
      const got = pixels(times[i]);
      for (let j = 0; j < got.length; j++) {
        if (got[j] !== refs[i][j]) throw Error("Prism 300s RGBA mismatch at " + times[i] + "s byte " + j);
      }
    }
    // Sample frame 150s for finish-on vs finish-off comparison
    return {
      finish: window.prismFinish,
      cameraAudit: window.cameraAudit,
      sample: Array.from(refs[4].slice(0, 4000)),
    };
  })`);

  // Render with ?finish=off
  await browser.call("Page.navigate", { url: baseUrl + "?render=1&finish=off" });
  for (let i = 0; i < 100 && !await browser.evaluate("!!window.assetsReady"); i++) await wait(40);
  const offRes = await browser.evaluate(`assetsReady.then(() => {
    const canvas = document.querySelector("canvas");
    const ctx = new OffscreenCanvas(canvas.width, canvas.height).getContext("2d", { willReadFrequently: true });
    draw(150);
    ctx.drawImage(canvas, 0, 0);
    return {
      finish: window.prismFinish,
      sample: Array.from(ctx.getImageData(0, 0, canvas.width, canvas.height).data.slice(0, 4000)),
    };
  })`);

  assert.deepEqual(errors, []);
  assert.equal(onRes.finish.enabled, true);
  assert.equal(offRes.finish.enabled, false);
  assert.ok(onRes.cameraAudit.holdMicroDelta > 0.002, `expected continuous camera micro-motion during hold, got ${onRes.cameraAudit.holdMicroDelta}`);
  assert.ok(onRes.cameraAudit.throughVel > onRes.cameraAudit.stopVel * 3,
    `expected through keyframe velocity (${onRes.cameraAudit.throughVel}) >> stop (${onRes.cameraAudit.stopVel})`);
  const finishPixelDiff = onRes.sample.some((v, i) => v !== offRes.sample[i]);
  assert.equal(finishPixelDiff, true, "expected ?finish=off to produce measurably different pixels from finish-on");
});

test("Aurora volumetric beam, occluder light gaps, true black ratio, bokeh rack, finish toggle, and 300s determinism", async t => {
  const dir = scratch(t, "oil-aurora-studio-");
  const init = spawnSync(process.execPath, ["scripts/init.mjs", dir, "--style", "aurora"], { encoding: "utf8" });
  assert.equal(init.status, 0, init.stderr);
  writeFileSync(join(dir, "film.js"), `
    const colors = ["#50E9D7", "#457DFF", "#9778FF"];
    window.occluderEnabled = true;
    window.refractStrength = 0.72;
    const beats = [
      {
        frames: 295 * 60,
        camera: [{ t: 0, z: -3.1, yaw: -4 }, { t: 295, z: -2.8, yaw: 4 }],
        draw(s, t) {
          const occ = window.occluderEnabled
            ? [{ x: s.w * 0.44, y: s.h * 0.44, w: s.d * 0.22, h: s.d * 0.22 }]
            : [];
          s.volumetricBeam({
            x: s.w * 0.14, y: s.h * 0.16, angle: 0.62, spread: 0.34,
            color: colors[0], secondary: colors[2], strength: 0.76,
            occluders: occ, fogLayers: 2,
          });
          s.luminousText({
            key: "hero", text: "DARK FIELD", x: s.w * 0.12, y: s.h * 0.74,
            align: "left", size: s.d * 0.16, glowColor: colors[0], intensity: 0.85,
          });
        },
      },
      {
        frames: 2 * 60,
        join: "rack",
        wash: 0.36,
        camera: [{ t: 0, z: -2.6, yaw: 10 }, { t: 2, z: -1.9, yaw: -6 }],
        draw(s, t) {
          s.focalLight({ x: s.w * 0.52, y: s.h * 0.50, color: colors[0], radius: s.d * 0.40, strength: 0.75 });
          s.points({
            key: "swarm", shape: "converge", converge: OilVideo.clamp(t / 1.6),
            x: s.w * 0.52, y: s.h * 0.50, radius: s.d * 0.38, density: 28,
            bleed: true, lightSource: "auto", colors,
          });
        },
      },
      {
        frames: 3 * 60,
        join: "wave",
        wash: 0.28,
        draw(s, t) {
          s.volumetricBeam({
            x: s.w * 0.12, y: s.h * 0.72, angle: -0.35, spread: 0.34,
            color: colors[0], secondary: colors[1], strength: 0.75, fogLayers: 2,
          });
          s.glassSlot({
            key: "offset-glass",
            layout: "offset-right",
            refract: window.refractStrength,
            ambient: colors[0],
            slot(ui, r) {
              ui.text("0.4 ms", { x: r.w * 0.12, y: r.h * 0.50, size: r.h * 0.26, weight: 700 });
            },
          });
          s.points({
            key: "stream", shape: "stream", strands: 4,
            x: s.w * 0.32, y: s.h * 0.74, radius: s.d * 0.30, density: 20,
            bleed: true, lightSource: "auto", colors,
          });
        },
      },
    ];
    OilVideo.ratios.test300 = [480, 270];
    OilVideo.mount({
      ...OilVideo.lightSequence(beats),
      ratio: "test300",
      manual: true,
      colors,
      background: "#03050A",
      aurora: false,
      dust: false,
      bloom: { strength: 0.12, threshold: 0.58 },
      finish: { grain: 0.024, dither: 1.0, vignette: 0.16 },
    });
  `);

  const errors = [], browser = await launch(errors);
  t.after(browser.close);
  const baseUrl = new URL("file://" + join(dir, "index.html")).href;

  await browser.call("Page.navigate", { url: baseUrl + "?render=1" });
  for (let i = 0; i < 100 && !await browser.evaluate("!!window.assetsReady"); i++) await wait(40);
  const onRes = await browser.evaluate(`assetsReady.then(() => {
    const canvas = document.querySelector("canvas");
    const gl = canvas.getContext("webgl2");
    const W = canvas.width, H = canvas.height;
    function pixels(t) {
      draw(t);
      const b = new Uint8Array(W * H * 4);
      gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, b);
      return b;
    }

    // 1. 300s shuffled byte-exact WebGL2 reproduction (including rack bokeh peak at 295.0s)
    const times = [0, 1 / 60, 120.5, 294.82, 295.0, 295.22, 296.1, 298.5, 300 - 1 / 60];
    const refs = times.map(pixels);
    for (const i of [8, 4, 0, 6, 2, 7, 3, 5, 1]) {
      const actual = pixels(times[i]);
      for (let j = 0; j < actual.length; j++) {
        if (actual[j] !== refs[i][j]) throw Error("Aurora 300s RGBA mismatch at " + times[i] + "s byte " + j);
      }
    }

    // 2. Verify >= 60% true black negative space on Shot 1 (t=120.5s)
    const shot1 = refs[2];
    let darkCount = 0;
    for (let i = 0; i < shot1.length; i += 4) {
      const luma = 0.2126 * shot1[i] + 0.7152 * shot1[i + 1] + 0.0722 * shot1[i + 2];
      if (luma < 26) darkCount++;
    }
    const darkRatio = darkCount / (W * H);

    // 3. Verify foreground occluder actually darkens the shadow lane behind it
    const meanInShadow = (buf) => {
      let sum = 0, n = 0;
      // Downstream of occluder (x=0.62..0.76, y=0.60..0.76 in canvas 2D -> flipped Y in WebGL)
      for (let cy = Math.floor(H * 0.60); cy < Math.floor(H * 0.76); cy++) {
        const gy = H - 1 - cy;
        for (let cx = Math.floor(W * 0.62); cx < Math.floor(W * 0.76); cx++) {
          const i = (gy * W + cx) * 4;
          sum += buf[i] + buf[i + 1] + buf[i + 2];
          n++;
        }
      }
      return sum / (n * 3);
    };
    window.occluderEnabled = true;
    const withOcc = meanInShadow(pixels(10));
    window.occluderEnabled = false;
    const withoutOcc = meanInShadow(pixels(10));
    window.occluderEnabled = true;

    // 4. Verify optical glass background refraction changes rendered glass pixels
    window.refractStrength = 0.75;
    const glassRefract = pixels(298.5);
    window.refractStrength = 0;
    const glassFlat = pixels(298.5);
    window.refractStrength = 0.75;
    let refractDiffCount = 0;
    for (let i = 0; i < glassRefract.length; i += 4) {
      if (Math.abs(glassRefract[i] - glassFlat[i]) + Math.abs(glassRefract[i + 1] - glassFlat[i + 1]) > 8) {
        refractDiffCount++;
      }
    }

    return {
      finish: window.auroraFinish,
      darkRatio,
      withOcc,
      withoutOcc,
      refractDiffCount,
      sample: Array.from(refs[2].slice(0, 6000)),
    };
  })`);

  // Verify ?finish=off disables WebGL2 grain/dither/vignette cleanly
  await browser.call("Page.navigate", { url: baseUrl + "?render=1&finish=off" });
  for (let i = 0; i < 100 && !await browser.evaluate("!!window.assetsReady"); i++) await wait(40);
  const offRes = await browser.evaluate(`assetsReady.then(() => {
    const canvas = document.querySelector("canvas");
    const gl = canvas.getContext("webgl2");
    draw(120.5);
    const b = new Uint8Array(canvas.width * canvas.height * 4);
    gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, b);
    return {
      finish: window.auroraFinish,
      sample: Array.from(b.slice(0, 6000)),
    };
  })`);

  assert.deepEqual(errors, []);
  assert.equal(onRes.finish.enabled, true);
  assert.equal(offRes.finish.enabled, false);
  assert.ok(onRes.darkRatio >= 0.60, `expected >= 60% deep true black negative space, got ${(onRes.darkRatio * 100).toFixed(1)}%`);
  assert.ok(onRes.withoutOcc > onRes.withOcc + 4,
    `expected volumetric occluder to cast darker shadow lane (with=${onRes.withOcc.toFixed(2)}, without=${onRes.withoutOcc.toFixed(2)})`);
  assert.ok(onRes.refractDiffCount > 500, `expected optical glass background refraction to alter >500 pixels, got ${onRes.refractDiffCount}`);
  assert.ok(onRes.sample.some((v, i) => v !== offRes.sample[i]),
    "expected ?finish=off to disable WebGL2 finish pass and differ from finish-on");
});

test("Prism and Aurora SKILL.md and starter.js enforce Fable 5 studio craft and ban template boilerplate", () => {
  const prismSkill = readFileSync(join(prism, "SKILL.md"), "utf8");
  const auroraSkill = readFileSync(join(aurora, "SKILL.md"), "utf8");
  const prismStarter = readFileSync(join(prism, "starter.js"), "utf8");
  const auroraStarter = readFileSync(join(aurora, "starter.js"), "utf8");

  // Prism SKILL.md requirements
  assert.match(prismSkill, /纸、玻璃、棱镜色散、编辑设计/);
  assert.match(prismSkill, /没有高质量图像素材|不要选 Prism/);
  assert.match(prismSkill, /6 个导演问题/);
  assert.match(prismSkill, /禁用清单/);
  assert.match(prismSkill, /陌生题材演练/);
  assert.match(prismSkill, /prism\.optic/);
  assert.doesNotMatch(prismSkill, /\|\s*题材\s*\|\s*保持对齐的对象\s*\|/);

  // Aurora SKILL.md requirements
  assert.match(auroraSkill, /大面积真黑、一处光/);
  assert.match(auroraSkill, /60%/);
  assert.match(auroraSkill, /6 个导演问题/);
  assert.match(auroraSkill, /禁用清单/);
  assert.match(auroraSkill, /陌生题材演练/);
  assert.match(auroraSkill, /volumetricBeam/);
  assert.match(auroraSkill, /luminousText/);
  assert.doesNotMatch(auroraSkill, /旗舰用法/);

  // Starters must NOT contain prompt input boxes or backend list rows
  assert.doesNotMatch(prismStarter, /prism\.prompt\s*\(/);
  assert.doesNotMatch(prismStarter, /cardSlot\s*\(/);
  assert.match(prismStarter, /prism\.optic\s*\(/);
  assert.match(prismStarter, /prism\.fold\s*\(/);
  assert.doesNotMatch(auroraStarter, /ui\.input\s*\(/);
  assert.doesNotMatch(auroraStarter, /ui\.row\s*\(/);
  assert.match(auroraStarter, /volumetricBeam\s*\(/);
  assert.match(auroraStarter, /luminousText\s*\(/);
});
