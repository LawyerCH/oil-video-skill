import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { launch } from "../scripts/chrome.mjs";
import "../engine/motion.js";
import "../engine/continuity.js";
import "../engine/trace.js";
import "../engine/studio.js";
import "../engine/finish.js";
import "../engine/light.js";
import "../engine/type.js";
import "../engine/form.js";
import "../engine/timeline.js";
import "../engine/camera.js";
import "../engine/cursors.js";
import "../engine/stage.js";

const O = globalThis.OilVideo;
const read = p => readFileSync(p, "utf8");

test("finish.js: midtone-weighted grain, TPDF dither, normalize and deterministic CPU parity", () => {
  const cfg = O.finish.normalize({ grain: 0.04, vignette: 0.05, look: "cyan" }, "cyan");
  assert.equal(cfg.enabled, true);
  assert.equal(cfg.look.name, "cyan");
  const off = O.finish.normalize(cfg, "cyan", true);
  assert.equal(off.enabled, false);
  assert.equal(off.grain, 0);
  assert.throws(() => O.finish.normalize({ look: "nonexistent" }), RangeError);

  // Verify luminance-dependent grain: strong in midtones (128), converges to 0 on pure black (0) & white (255).
  const makeSolid = val => {
    const data = new Uint8ClampedArray(64 * 64 * 4);
    for (let i = 0; i < data.length; i += 4) {
      data[i] = val;
      data[i + 1] = val;
      data[i + 2] = val;
      data[i + 3] = 255;
    }
    return { width: 64, height: 64, data };
  };
  const grainOnly = O.finish.normalize({
    grain: 0.06, halation: 0, vignette: 0, aberration: 0, dither: 0, look: "neutral",
  });
  const stdDev = img => {
    let sum = 0;
    const n = img.width * img.height;
    for (let i = 0; i < img.data.length; i += 4) sum += img.data[i];
    const mean = sum / n;
    let v = 0;
    for (let i = 0; i < img.data.length; i += 4) v += (img.data[i] - mean) ** 2;
    return Math.sqrt(v / n);
  };
  const black = O.finish.apply2D(makeSolid(0), grainOnly, { frameIndex: 7 });
  const mid = O.finish.apply2D(makeSolid(128), grainOnly, { frameIndex: 7 });
  const white = O.finish.apply2D(makeSolid(255), grainOnly, { frameIndex: 7 });
  assert.equal(stdDev(black), 0);
  assert.equal(stdDev(white), 0);
  assert.ok(stdDev(mid) > 1.5, "midtone grain should be clearly active");

  // Deterministic across repeated calls for same frameIndex; differs for another frameIndex.
  const midAgain = O.finish.apply2D(makeSolid(128), grainOnly, { frameIndex: 7 });
  const midNext = O.finish.apply2D(makeSolid(128), grainOnly, { frameIndex: 8 });
  assert.deepEqual(mid.data, midAgain.data);
  assert.notDeepEqual(mid.data, midNext.data);

  // Fault injection 1 (1 -> 0): passing mismatched frameIndex breaks byte equality; matching restores.
  assert.throws(() => assert.deepEqual(mid.data, midNext.data));
  assert.doesNotThrow(() => assert.deepEqual(mid.data, midAgain.data));
});

test("finish.js: real Chrome WebGL2 unordered seeks reproduce every RGBA byte and ?finish=off toggles", async t => {
  const errors = [];
  const browser = await launch(errors);
  t.after(browser.close);
  const libs = ["motion", "continuity", "kinetic-type", "sfx-events", "trace", "studio",
    "finish", "light", "type", "form", "timeline", "camera", "cursors", "stage"];

  async function runPage(finishOpt) {
    await browser.evaluate('document.body.innerHTML="<canvas></canvas>"');
    for (const name of libs) await browser.evaluate(read("engine/" + name + ".js"));
    return browser.evaluate(`(() => {
      const tl = OilVideo.timeline(2, 640, 360).springCamera({ drift: .5 });
      tl.focus(0, { x: 320, y: 180, zoom: 1 }).focus(2, { x: 340, y: 190, zoom: 1.15 });
      OilVideo.mount({
        tl, ratio: "16:9", finish: ${JSON.stringify(finishOpt)},
        draw(s, t) {
          s.backdrop({ base: "#FFFFFF" });
          s.surface({ x: 140, y: 70, w: 360, h: 220, r: 18 }, { elevation: 1.5, material: "paper", hero: true });
          s.box(200, 130, 240, 100, "#7A8490", 12);
        },
      });
      const canvas = document.querySelector("canvas");
      const dst = Object.assign(document.createElement("canvas"), { width: 320, height: 180 });
      const ctx = dst.getContext("2d", { willReadFrequently: true });
      function grab(t) {
        draw(t);
        ctx.drawImage(canvas, 0, 0, 320, 180);
        return Array.from(ctx.getImageData(0, 0, 320, 180).data);
      }
      const times = [0, 0.35, 0.8, 1.25, 1.7];
      const refs = times.map(grab);
      let mismatches = 0;
      for (const i of [3, 0, 4, 1, 2]) {
        const cur = grab(times[i]);
        for (let j = 0; j < cur.length; j++) if (cur[j] !== refs[i][j]) mismatches++;
      }
      return {
        renderer: canvas.dataset.renderer,
        finishConfig: window.finishConfig,
        mismatches,
        sample: refs[2].slice(0, 4096),
      };
    })()`);
  }

  const onRes = await runPage({ grain: 0.03, halation: 0.12, vignette: 0.1, aberration: 0.8, look: "cyan" });
  const offRes = await runPage(false);
  assert.deepEqual(errors, []);
  assert.equal(onRes.mismatches, 0, "WebGL2 finish pass must be byte-exact across unordered seeks");
  assert.equal(offRes.mismatches, 0);
  assert.equal(onRes.finishConfig.enabled, true);
  assert.equal(offRes.finishConfig.enabled, false);
  const diffCount = onRes.sample.reduce((n, v, i) => n + (v !== offRes.sample[i] ? 1 : 0), 0);
  assert.ok(diffCount > 50, "finish=on must measurably differ from finish=off");
});

test("light.js: directional shadows respond to light vector, elevation and camera pose, and paint 4 materials", async t => {
  const leftLight = O.light.create({ dir: [-0.6, -0.6, 0.8] });
  const rightLight = O.light.create({ dir: [0.6, -0.6, 0.8] });
  const sLeft = O.light.computeShadow(leftLight, 1.5);
  const sRight = O.light.computeShadow(rightLight, 1.5);
  assert.ok(sLeft.cast.dx > 0 && sRight.cast.dx < 0, "shadow casts opposite light direction");
  const sLow = O.light.computeShadow(leftLight, 0.4);
  const sHigh = O.light.computeShadow(leftLight, 2.5);
  assert.ok(sHigh.cast.blur > sLow.cast.blur && Math.abs(sHigh.cast.dx) > Math.abs(sLow.cast.dx));
  const sTilt = O.light.computeShadow(leftLight, 1.5, { yaw: 14, pitch: -6 });
  assert.notEqual(sTilt.cast.dx, sLeft.cast.dx);

  const errors = [];
  const browser = await launch(errors);
  t.after(browser.close);
  for (const name of ["motion", "light"]) await browser.evaluate(read("engine/" + name + ".js"));
  const res = await browser.evaluate(`(() => {
    const c = Object.assign(document.createElement("canvas"), { width: 800, height: 480 });
    const ctx = c.getContext("2d", { willReadFrequently: true });
    const rig = OilVideo.light.create({ dir: [-0.65, -0.65, 0.75], softness: 0.4 });
    OilVideo.light.backdrop(ctx, 800, 480, rig, { base: "#FFFFFF" });
    const topLeftBg = ctx.getImageData(20, 20, 1, 1).data[0];
    const botRightBg = ctx.getImageData(780, 460, 1, 1).data[0];
    const results = {};
    const mats = ["paper", "frostedGlass", "brushedMetal", "ink"];
    mats.forEach((mat, i) => {
      const rx = 40 + i * 185, ry = 120, rw = 150, rh = 200;
      OilVideo.light.surface(ctx, { x: rx, y: ry, w: rw, h: rh, r: 16 }, { elevation: 1.8, material: mat, backdrop: c }, rig);
      const shadowSide = ctx.getImageData(rx + rw + 8, ry + rh + 8, 1, 1).data[0];
      const litSide = ctx.getImageData(rx - 8, ry - 8, 1, 1).data[0];
      results[mat] = { litSide, shadowSide };
    });
    return { topLeftBg, botRightBg, results };
  })()`);
  assert.deepEqual(errors, []);
  assert.ok(res.topLeftBg >= res.botRightBg, "studio backdrop should grade gently from lit corner to shaded corner");
  for (const mat of ["paper", "frostedGlass", "brushedMetal", "ink"]) {
    assert.ok(res.results[mat].shadowSide < res.results[mat].litSide, `${mat} cast shadow must darken opposite light`);
  }
});

test("camera & timeline: continuous drift, through velocity continuity, focal separation, tl.shot and tl.cut", () => {
  // 1. Continuous pure-function drift keeps static shot alive and loop-safe.
  const tlDrift = O.timeline(4, 1920, 1080).springCamera({ drift: 1 });
  tlDrift.focus(0, { x: 960, y: 540, zoom: 1 });
  const a = tlDrift.camera(0.7), b = tlDrift.camera(1.6), aAgain = tlDrift.camera(0.7);
  assert.deepEqual(a, aAgain, "drift must be pure function of t");
  assert.ok(Math.hypot(b.x - a.x, b.y - a.y) > 0.5, "drift must keep static shot alive");
  tlDrift.loop = true;
  assert.deepEqual(tlDrift.camera(0), tlDrift.camera(4));

  // 2. Through keyframe preserves non-zero velocity through midpoint (Fault injection #2: 1 -> 0).
  const measureMidSpeed = through => {
    const tl = O.timeline(4, 1920, 1080).springCamera({ freq: 6, damping: 1, lookahead: 0 });
    tl.focus(0, { x: 400 }).focus(2, { x: 1000 }, { through }).focus(4, { x: 1600 });
    return (tl.camera(2.04).x - tl.camera(1.96).x) / 0.08;
  };
  const vThrough = measureMidSpeed(true);
  const vStop = measureMidSpeed(false);
  assert.ok(vThrough > 220, `through velocity should stay high through keyframe, got ${vThrough}`);
  assert.ok(vStop < 80, `fault-injected non-through keyframe must stall near zero, got ${vStop}`);
  assert.ok(vThrough > vStop * 3);

  // 3. Focal length separates perspective compression from zoom while 50mm matches legacy.
  const pt = { x: 1400, y: 540 };
  const p50 = O.project(pt, { x: 960, y: 540, zoom: 1, yaw: 20, pitch: 0, roll: 0, focal: 50 }, 1920, 1080);
  const pDef = O.project(pt, { x: 960, y: 540, zoom: 1, yaw: 20, pitch: 0, roll: 0 }, 1920, 1080);
  const p24 = O.project(pt, { x: 960, y: 540, zoom: 1, yaw: 20, pitch: 0, roll: 0, focal: 24 }, 1920, 1080);
  const p100 = O.project(pt, { x: 960, y: 540, zoom: 1, yaw: 20, pitch: 0, roll: 0, focal: 100 }, 1920, 1080);
  assert.deepEqual(p50, pDef);
  assert.ok(p24.x > p50.x && p50.x > p100.x, "wide 24mm must exaggerate foreshortening vs telephoto 100mm");

  // 4. Director grammar tl.shot + tl.cut.
  const tlDir = O.timeline(6, 1920, 1080);
  tlDir.subject("stage", { x: 300, y: 200, w: 1320, h: 680 });
  tlDir.subject("detail", { x: 820, y: 420, w: 280, h: 240 });
  tlDir.shot(0, { end: 2, size: "establishing", subject: "stage", angle: "level", move: "push", focal: 35 });
  tlDir.cut(2, { match: "scale", from: "stage", to: "detail" });
  tlDir.shot(2, { end: 4, size: "macro", subject: "detail", angle: "left", move: "arc", focal: 85 });
  assert.equal(tlDir.shots.length, 2);
  assert.equal(tlDir.cuts.length, 1);
  assert.ok(tlDir.shots[1].zoom > tlDir.shots[0].zoom * 2.5, "macro shot zoom must jump dramatically over establishing");
  assert.ok(tlDir.bridges.some(br => br.kind === "cut" && br.shutterIsolation === true));
  assert.throws(() => tlDir.shot(0, { size: "invalid" }), RangeError);
  assert.throws(() => tlDir.cut(1, { match: "dissolve" }), RangeError);
});

test("type.js, form.js and cyan drafting primitives (blueprint, pixel wash family, detail)", async t => {
  // Reject body-copy tier in type.js
  assert.throws(() => O.type.resolveSize("body", 1080), RangeError);
  assert.ok(O.type.resolveSize("display", 1080) >= 1080 * 0.18);
  assert.ok(O.type.resolveSize("display", 1080) <= 1080 * 0.45);
  // Resample path exact point count
  const poly = O.form.shapePoints("hexagon", { x: 0, y: 0, w: 200, h: 200 }, 24);
  assert.equal(O.form.resamplePath(poly, 40).length, 40);

  const errors = [];
  const browser = await launch(errors);
  t.after(browser.close);
  for (const name of ["motion", "trace", "light", "type", "form", "stage"]) {
    await browser.evaluate(read("engine/" + name + ".js"));
  }
  const out = await browser.evaluate(`(() => {
    const c = Object.assign(document.createElement("canvas"), { width: 1200, height: 800 });
    const ctx = c.getContext("2d", { willReadFrequently: true });
    const s = OilVideo.stage(ctx, "#00C4FF", null, 1200, 800);

    // Optical CJK/Latin layout check
    const laid = OilVideo.type.layoutLine(ctx, "「AI引擎」", { size: 72 });
    const hasCjkShift = laid.glyphs.some(g => g.opticalDy < 0);

    // Showcase type + odometer
    const tMetrics = s.type({ text: "精密[成型]", tier: "display", x: 600, y: 200, u: 0.75, align: "center", mode: "rise", hero: true });
    const oMetrics = s.odometer({ from: 10, to: 98.4, decimals: 1, suffix: "%", x: 600, y: 420, u: 0.85, tier: "headline" });

    // Odometer resting integer ending in 9 must not pre-roll tens digit
    const oCanvas = Object.assign(document.createElement("canvas"), { width: 320, height: 140 });
    const oCtx = oCanvas.getContext("2d");
    const drawnDigits = [];
    const origFillText = oCtx.fillText.bind(oCtx);
    oCtx.fillText = (str, x, y, ...rest) => {
      drawnDigits.push({ str, y });
      return origFillText(str, x, y, ...rest);
    };
    OilVideo.type.odometer(oCtx, { from: 0, to: 19, u: 1, x: 160, y: 70, size: 72 });
    const oRestCentered = drawnDigits.length === 2 && drawnDigits[0].str === "1" && drawnDigits[1].str === "9" && drawnDigits[0].y === 70 && drawnDigits[1].y === 70;

    // Blueprint phase progression
    const bpEarly = s.blueprint({ x: 80, y: 500, w: 300, h: 200 }, 0.25, { grid: true });
    const bpFull = s.blueprint({ x: 80, y: 500, w: 300, h: 200 }, 1.0, { material: "paper", elevation: 1.2, hero: true });

    // Generative form primitives determinism
    const f1 = s.form.dotField({ x: 420, y: 500, w: 300, h: 200 }, 1.2, { seed: 7 });
    const f2 = s.form.flowLines({ x: 420, y: 500, w: 300, h: 200 }, 1.2, { seed: 7 });
    const f3 = s.form.morphGrid({ x: 420, y: 500, w: 300, h: 200 }, 1.2, { seed: 7 });
    const f4 = s.form.swarm({ x: 420, y: 500, w: 300, h: 200 }, 1.2, { seed: 7, formation: "converge" });

    // Pixel wash family + macro detail
    const pm = s.pixelMorph("60", { x: 760, y: 500, w: 180, h: 180 }, 0.85, { cols: 24 });
    const pd = s.pixelDissolve({ x: 760, y: 500, w: 180, h: 180 }, 0.45, (ui, r) => ui.box(r.x, r.y, r.w, r.h, ui.ink));
    const ps = s.pixelScan({ x: 960, y: 500, w: 180, h: 180 }, 0.6, (ui, r) => ui.box(r.x, r.y, r.w, r.h, ui.accent));
    const scanRect = { x: 700, y: 520, w: 240, h: 240 };
    const paintRed = () => { ctx.fillStyle = "#ff0000"; ctx.fillRect(scanRect.x, scanRect.y, scanRect.w, scanRect.h); };
    const psDiag = s.pixelScan(scanRect, 0.42, paintRed);
    const diagTL = Array.from(ctx.getImageData(703, 523, 1, 1).data);
    const diagBR = Array.from(ctx.getImageData(936, 756, 1, 1).data);
    const psLegacy = s.pixelScan({ x: 950, y: 520, w: 240, h: 240 }, 0.42, () => {
      ctx.fillStyle = "#ff0000"; ctx.fillRect(950, 520, 240, 240);
    }, { direction: "vertical" });
    const legacyTop = Array.from(ctx.getImageData(1186, 523, 1, 1).data);
    s.detail((dc, rw, rh) => {
      dc.fillStyle = "#00C4FF";
      dc.fillRect(0, 0, rw, rh);
    }, { x: 0, y: 0, w: 100, h: 100 }, { x: 960, y: 120, w: 180, h: 180 }, { draft: true });
    const detailPx = Array.from(ctx.getImageData(1050, 210, 1, 1).data);

    return { hasCjkShift, tMetrics, oMetrics, oRestCentered, bpEarly, bpFull, f1, f2, f3, f4, pm, pd, ps, detailPx,
      psDiag, diagTL, diagBR, psLegacy, legacyTop };
  })()`);
  assert.deepEqual(errors, []);
  assert.equal(out.hasCjkShift, true);
  assert.equal(out.oRestCentered, true);
  assert.ok(out.tMetrics.w > 100 && out.oMetrics.value > 70);
  assert.ok(out.bpEarly.lineU > 0.3 && out.bpEarly.bodyU === 0);
  assert.ok(out.bpFull.bodyU > 0.99);
  assert.ok(out.f1.count > 0 && out.f2.count > 0 && out.f3.cols > 0 && out.f4.count > 0);
  assert.ok(out.pm.cells > 10 && out.pd.remaining > 0 && out.ps.progress === 0.6);
  // pixelScan defaults to the diagonal wavefront: top-left revealed, bottom-right untouched.
  assert.equal(out.ps.direction, "diagonal");
  assert.equal(out.psDiag.direction, "diagonal");
  assert.ok(out.psDiag.revealed > 0 && out.psDiag.frontier > 0 && out.psDiag.coverage < 1);
  assert.deepEqual(out.diagTL.slice(0, 3), [255, 0, 0], "top-left cell must be revealed first");
  assert.notDeepEqual(out.diagBR.slice(0, 3), [255, 0, 0], "bottom-right cell must not be revealed yet");
  // Legacy vertical scanline still reveals the full top strip at once.
  assert.equal(out.psLegacy.direction, "vertical");
  assert.deepEqual(out.legacyTop.slice(0, 3), [255, 0, 0]);
  assert.deepEqual(out.detailPx.slice(0, 3), [0, 196, 255]);
});

test("init.mjs 6s 4-shot no-widget scaffold and check.json studio guard metrics", t => {
  const dir = mkdtempSync(join(tmpdir(), "oil-studio-guard-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const proj = join(dir, "scaffold");
  execFileSync(process.execPath, ["scripts/init.mjs", proj, "--ratio", "16:9"]);
  const sb = read(join(proj, "storyboard.md"));
  assert.match(sb, /导演六问/);
  const film = read(join(proj, "film.js"));
  assert.ok(!film.includes("cardSlot") && !film.includes("s.button"), "default scaffold must be widget-free");

  const run = spawnSync(process.execPath, [
    "scripts/render.mjs", proj, "--sheet", "--out", join(dir, "grid.jpg"),
  ], { encoding: "utf8", timeout: 120000 });
  assert.equal(run.status, 0, run.stdout + run.stderr);
  const check = JSON.parse(read(join(dir, "check.json")));
  assert.equal(check.ok, true);
  assert.equal(check.duration, 6);
  assert.equal(check.finish?.enabled, true);
  assert.equal(check.finish?.look, "cyan");
  assert.ok(check.studio, "check.json must contain studio metrics");
  assert.equal(check.studio.focus.heroFrameRatio, 1);
  assert.equal(check.studio.density.maxSmallChars, 0);
  assert.ok(check.studio.scaleRange.ratio >= 4, `expected scaleRange >= 4, got ${check.studio.scaleRange.ratio}`);
  assert.deepEqual(check.studio.stillness.intervals, []);

  // Also verify non-blocking warnings trigger on a crowded, static, hero-less test film without failing check.ok.
  const bad = join(dir, "bad-studio");
  execFileSync(process.execPath, ["scripts/init.mjs", bad, "--ratio", "16:9"]);
  writeFileSync(join(bad, "film.js"), `
    const tl = OilVideo.timeline(2, 1920, 1080);
    OilVideo.mount({
      tl, ratio: "16:9", finish: false,
      draw(s) {
        s.panel(400, 200, 1120, 680);
        for (let r = 0; r < 6; r++) s.text("density-line-item-0123456789", 460, 280 + r * 40, 16);
      },
    });
  `);
  const runBad = spawnSync(process.execPath, [
    "scripts/render.mjs", bad, "--sheet", "--out", join(dir, "bad.jpg"), "--report", join(dir, "bad.json"),
  ], { encoding: "utf8", timeout: 120000 });
  assert.equal(runBad.status, 0, runBad.stdout + runBad.stderr);
  const badCheck = JSON.parse(read(join(dir, "bad.json")));
  assert.equal(badCheck.ok, true, "studio guard warnings must be non-blocking");
  assert.equal(badCheck.finish.enabled, false);
  assert.ok(badCheck.studio.density.maxSmallChars > 60);
  assert.ok(badCheck.studio.stillness.intervals.length > 0);
  assert.ok(badCheck.studio.focus.unregisteredContainerFrames > 0);
  assert.ok(badCheck.studio.warnings.length >= 3);
});

test("whitebox defaults: crisp light shadows, bright backdrop, zero-warning s.scenes depth/slide transit", () => {
  // Lightened cyan finish & material shadow bounds
  assert.ok(O.finish.STYLE_DEFAULTS.cyan.vignette <= 0.008);
  assert.ok(O.finish.STYLE_DEFAULTS.cyan.grain <= 0.01);
  assert.ok(O.light.MATERIALS.paper.castAlpha <= 0.06);
  assert.ok(O.light.MATERIALS.ink.castAlpha <= 0.1);
  assert.ok(O.light.MATERIALS.ink.contactAlpha <= 0.12);

  // s.scenes() depth & slide wrap in s.transit() so edge/scale transitions don't emit false warnings
  const warnings = [];
  let curScale = 1;
  const makeCtx = () => {
    const stack = [1];
    return {
      globalAlpha: 1,
      save() { stack.push(curScale); },
      restore() { curScale = stack.pop() ?? 1; },
      translate() {},
      scale(x) { curScale *= x; },
      beginPath() {},
      rect() {},
      clip() {},
      measureText: () => ({ width: 120 }),
      fillText() {},
      getTransform() {
        const sc = curScale;
        return { a: sc, b: 0, c: 0, d: sc, e: 0, f: 0, inverse() { return { multiply: m => m }; } };
      },
    };
  };
  const s = O.stage(makeCtx(), "#00C4FF", { width: 1920, height: 1080, warn: m => warnings.push(m) }, 1920, 1080);
  const views = {
    a: (st) => st.text("EdgeTitle", 10, 10, 48),
    b: (st) => st.text("Incoming", 10, 10, 48),
  };
  s.scenes({ time: 1.1, scene: () => ({ name: "b", previous: "a", depth: 0.25 }) }, views);
  s.scenes({ time: 2.1, scene: () => ({ name: "b", previous: "a", slide: { dx: 1920, dy: 0, u: 0.5 } }) }, views);
  assert.deepEqual(warnings, [], `expected zero transition warnings, got: ${warnings}`);
});

test("scanGrid diagonal 1-bit wavefront: top-left before centre before bottom-right, exact 0/1 closure", () => {
  const rect = { x: 100, y: 60, w: 480, h: 320 };
  const cellAt = (grid, px, py) => grid.cells.find(c => px >= c.x && px < c.x + c.w && py >= c.y && py < c.y + c.h);
  const revealU = (px, py) => {
    // First sampled u at which the cell containing (px, py) is revealed.
    for (let k = 0; k <= 1000; k++) if (cellAt(O.scanGrid(rect, k / 1000), px, py).state === 2) return k / 1000;
    return Infinity;
  };
  const tl = revealU(rect.x + 2, rect.y + 2);
  const mid = revealU(rect.x + rect.w / 2, rect.y + rect.h / 2);
  const br = revealU(rect.x + rect.w - 2, rect.y + rect.h - 2);
  assert.ok(tl < mid && mid < br, `expected tl < mid < br, got ${tl} ${mid} ${br}`);
  assert.ok(br <= 1);

  const g0 = O.scanGrid(rect, 0), g1 = O.scanGrid(rect, 1);
  assert.equal(g0.revealed, 0);
  assert.equal(g0.frontier, 0);
  assert.equal(g1.revealed, g1.cells.length);
  assert.equal(g1.frontier, 0);
  assert.equal(g1.coverage, 1);
  // Cells tile the container exactly (no gaps, no overhang).
  const area = g1.cells.reduce((sum, c) => sum + c.w * c.h, 0);
  assert.equal(area, rect.w * rect.h);

  // Mid-sweep: a crisp frontier band exists between revealed and untouched cells.
  const gm = O.scanGrid(rect, 0.5);
  assert.ok(gm.revealed > 0 && gm.frontier > 0 && gm.revealed + gm.frontier < gm.cells.length);
  // Pure f(u): unordered sampling is byte-identical, and coverage never decreases.
  assert.deepEqual(O.scanGrid(rect, 0.37), O.scanGrid(rect, 0.37));
  let prev = -1;
  for (let k = 0; k <= 200; k++) {
    const cov = O.scanGrid(rect, k / 200).coverage;
    assert.ok(cov >= prev);
    prev = cov;
  }
  // Every revealed cell at u=0.3 sits on an earlier diagonal than every untouched cell
  // (up to the bounded deterministic jitter), i.e. no stray late-diagonal pops.
  const g3 = O.scanGrid(rect, 0.3);
  const maxRevealed = Math.max(...g3.cells.filter(c => c.state === 2).map(c => c.i + c.j));
  const minUntouched = Math.min(...g3.cells.filter(c => c.state === 0).map(c => c.i + c.j));
  const jitterCells = 0.08 * (g3.cols + g3.rows - 2);
  assert.ok(maxRevealed - minUntouched <= jitterCells, `${maxRevealed} vs ${minUntouched}`);
  // Fault injection: an unbounded jitter breaks the diagonal ordering guarantee.
  const noisy = O.scanGrid(rect, 0.3, { jitter: 1.5 });
  const noisyMax = Math.max(...noisy.cells.filter(c => c.state === 2).map(c => c.i + c.j));
  const noisyMin = Math.min(...noisy.cells.filter(c => c.state === 0).map(c => c.i + c.j));
  assert.ok(noisyMax - noisyMin > jitterCells, "fault injection: large jitter must be detectable");
});
