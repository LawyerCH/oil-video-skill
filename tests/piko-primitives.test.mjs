import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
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

test("style 'piko' is a canonical alias compatible with 'cyan' and 'whitebox'", t => {
  assert.equal(O.normalizeStyle("piko"), "cyan");
  assert.equal(O.normalizeStyle("whitebox"), "cyan");
  assert.equal(O.normalizeStyle("cyan"), "cyan");
  assert.equal(O.normalizeStyle("aurora"), "aurora");

  const cyanCfg = O.finish.normalize(undefined, "cyan");
  const pikoCfg = O.finish.normalize(undefined, "piko");
  const wbCfg = O.finish.normalize(undefined, "whitebox");
  for (const key of ["enabled", "grain", "halation", "halationThreshold", "vignette", "aberration", "dither", "look"]) {
    assert.deepEqual(pikoCfg[key], cyanCfg[key], `piko finish.${key} should match cyan`);
    assert.deepEqual(wbCfg[key], cyanCfg[key], `whitebox finish.${key} should match cyan`);
  }
  assert.deepEqual(O.finish.normalize({ look: "piko" }).look, cyanCfg.look);
  assert.deepEqual(O.finish.normalize({ look: "whitebox" }).look, cyanCfg.look);
  assert.throws(() => O.finish.normalize({ look: "unknown-look" }), RangeError);

  const dir = mkdtempSync(join(tmpdir(), "oil-piko-init-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const style of ["piko", "cyan", "whitebox"]) {
    const out = join(dir, style);
    const run = spawnSync(process.execPath, ["scripts/init.mjs", out, "--style", style], { encoding: "utf8" });
    assert.equal(run.status, 0, `${style} init failed: ${run.stderr}`);
  }
});

test("isOfflineRender detects export flag and query parameters cleanly", () => {
  assert.equal(O.isOfflineRender(""), false);
  assert.equal(O.isOfflineRender("?ratio=16:9"), false);
  assert.equal(O.isOfflineRender("?render=1&fps=60"), true);
  assert.equal(O.isOfflineRender("?export=1"), true);
  assert.equal(O.isOfflineRender("?render=0"), false);
  assert.equal(O.isOfflineRender("?render=false"), false);

  const prev = globalThis.__OIL_VIDEO_EXPORT__;
  try {
    globalThis.__OIL_VIDEO_EXPORT__ = true;
    assert.equal(O.isOfflineRender(""), true);
    globalThis.__OIL_VIDEO_EXPORT__ = false;
    assert.equal(O.isOfflineRender("?render=1"), false);
  } finally {
    if (prev === undefined) delete globalThis.__OIL_VIDEO_EXPORT__;
    else globalThis.__OIL_VIDEO_EXPORT__ = prev;
  }
});

test("duotone caches offscreen plates, maps ink + accent, preserves alpha, and supports invert/crop", async t => {
  const errors = [];
  const browser = await launch(errors);
  t.after(browser.close);
  for (const name of ["motion", "continuity", "kinetic-type", "sfx-events", "trace", "studio", "finish", "timeline", "camera", "cursors", "stage"]) {
    await browser.evaluate(read("engine/" + name + ".js"));
  }
  const res = await browser.evaluate(`(() => {
    // Source 16x8 image: left half black, right half white, bottom-right transparent
    const src = Object.assign(document.createElement("canvas"), { width: 16, height: 8 });
    const sctx = src.getContext("2d");
    sctx.fillStyle = "#000000";
    sctx.fillRect(0, 0, 8, 8);
    sctx.fillStyle = "#ffffff";
    sctx.fillRect(8, 0, 8, 4);
    sctx.clearRect(8, 4, 8, 4);

    // Null / empty source returns null safely
    const nullOut = OilVideo.duotone(null);
    const emptyCanvas = Object.assign(document.createElement("canvas"), { width: 0, height: 0 });
    const emptyOut = OilVideo.duotone(emptyCanvas);

    // Cache hit & miss verification
    const p1 = OilVideo.duotone(src, { ink: "#070809", accent: "#00C4FF" });
    const p2 = OilVideo.duotone(src, { ink: "#070809", accent: "#00C4FF" });
    const pInv = OilVideo.duotone(src, { ink: "#070809", accent: "#00C4FF", invert: true });
    const pAlt = OilVideo.duotone(src, { ink: "#101216", accent: "#FF4488" });
    const pCrop = OilVideo.duotone(src, { ink: "#070809", accent: "#00C4FF", crop: [0, 0, 8, 4] });

    const px = (canvas, x, y) => [...canvas.getContext("2d").getImageData(x, y, 1, 1).data];

    // Stage convenience s.duotone inherits stage ink + accent and draws directly
    const dst = Object.assign(document.createElement("canvas"), { width: 64, height: 32 });
    const dctx = dst.getContext("2d", { willReadFrequently: true });
    const s = OilVideo.stage(dctx, "#00C4FF", null, 64, 32, [], null, undefined, { ink: "#070809" });
    const stagePlate = s.duotone(src);
    const drawnPlate = s.duotone(src, 0, 0, 64, 32);

    return {
      nullOut,
      emptyOut,
      sameRef: p1 === p2,
      sameStageRef: stagePlate === p1 && drawnPlate === p1,
      diffInvertRef: pInv !== p1,
      diffAltRef: pAlt !== p1,
      cropDims: [pCrop.width, pCrop.height],
      darkPixel: px(p1, 2, 2),
      lightPixel: px(p1, 12, 2),
      alphaPixel: px(p1, 12, 6),
      invDarkPixel: px(pInv, 2, 2),
      invLightPixel: px(pInv, 12, 2),
      altLightPixel: px(pAlt, 12, 2),
      drawnLeft: px(dst, 8, 8),
      drawnRight: px(dst, 48, 8),
    };
  })()`);

  assert.deepEqual(errors, []);
  assert.equal(res.nullOut, null);
  assert.equal(res.emptyOut, null);
  assert.equal(res.sameRef, true, "duotone must reuse cached offscreen canvas");
  assert.equal(res.sameStageRef, true, "s.duotone must share cache with OilVideo.duotone for matching theme");
  assert.equal(res.diffInvertRef, true);
  assert.equal(res.diffAltRef, true);
  assert.deepEqual(res.cropDims, [8, 4]);
  assert.deepEqual(res.darkPixel, [7, 8, 9, 255]);
  assert.deepEqual(res.lightPixel, [0, 196, 255, 255]);
  assert.equal(res.alphaPixel[3], 0, "duotone must preserve alpha transparency");
  assert.deepEqual(res.invDarkPixel, [0, 196, 255, 255]);
  assert.deepEqual(res.invLightPixel, [7, 8, 9, 255]);
  assert.deepEqual(res.altLightPixel, [255, 68, 136, 255]);
  assert.deepEqual(res.drawnLeft, [7, 8, 9, 255]);
  assert.deepEqual(res.drawnRight, [0, 196, 255, 255]);
});

test("s.untangle transitions 0 -> 1 from crossed wires + center X to parallel lit capsules + pulse", async t => {
  const errors = [];
  const browser = await launch(errors);
  t.after(browser.close);
  for (const name of ["motion", "continuity", "kinetic-type", "sfx-events", "trace", "studio", "finish", "timeline", "camera", "cursors", "stage"]) {
    await browser.evaluate(read("engine/" + name + ".js"));
  }
  const res = await browser.evaluate(`(() => {
    const W = 960, H = 540;
    const renderAt = (u, extra = {}) => {
      const c = Object.assign(document.createElement("canvas"), { width: W, height: H });
      const ctx = c.getContext("2d", { willReadFrequently: true });
      ctx.fillStyle = "#15171a";
      ctx.fillRect(0, 0, W, H);
      const s = OilVideo.stage(ctx, "#00C4FF", null, W, H);
      const state = s.untangle(["滑动", "轻点"], ["切票", "翻面"], u, { dark: true, ...extra });
      const px = (x, y) => [...ctx.getImageData(Math.round(x), Math.round(y), 1, 1).data];
      return {
        state,
        centerPx: px(state.center.x, state.center.y),
        // Sample inside top-right capsule body (away from text center)
        rightPillPx: px(state.rightPoints[0].x + 14, state.leftPoints[0].y - 16),
        // Sample midpoint along top horizontal wire when untangled
        midWirePx: px((state.leftPoints[0].x + state.rightPoints[0].x) / 2, state.leftPoints[0].y),
      };
    };

    const s0 = renderAt(0);
    const sMid = renderAt(0.5);
    const s1 = renderAt(1);
    const sPulse = renderAt(1, { pulse: 0.5 });

    // 3-item untangle and validation guard
    const c3 = Object.assign(document.createElement("canvas"), { width: W, height: H });
    const s3 = OilVideo.stage(c3.getContext("2d"), "#00C4FF", null, W, H);
    const tri0 = s3.untangle(["A", "B", "C"], ["1", "2", "3"], 0);
    const tri1 = s3.untangle(["A", "B", "C"], ["1", "2", "3"], 1);
    let threw = false;
    try { s3.untangle(["only-one"], ["x"], 0); } catch (e) { threw = e instanceof RangeError; }

    return { s0, sMid, s1, sPulse, tri0, tri1, threw };
  })()`);

  assert.deepEqual(errors, []);
  // At u = 0: crossed (row 0 connects to row 1), center X badge active, right capsule not lit
  assert.equal(res.s0.state.crossed, true);
  assert.equal(res.s0.state.lit, false);
  assert.equal(res.s0.state.rightPoints[0].y, res.s0.state.leftPoints[1].y);
  assert.equal(res.s0.state.rightPoints[1].y, res.s0.state.leftPoints[0].y);
  // Center badge has cyan/ink pixels, not dark background (#15171a)
  assert.notDeepEqual(res.s0.centerPx.slice(0, 3), [21, 23, 26]);
  // Right capsule is pale milk (#f5f7f9) at u=0
  assert.ok(res.s0.rightPillPx[0] > 220 && res.s0.rightPillPx[1] > 220);

  // At u = 0.5: midpoint between rows, cross badge gone, not lit yet
  assert.equal(res.sMid.state.crossed, false);
  assert.equal(res.sMid.state.lit, false);
  assert.equal(res.sMid.state.rightPoints[0].y, res.sMid.state.center.y);

  // At u = 1: parallel horizontal wires, center X gone, right capsule lit in theme accent
  assert.equal(res.s1.state.crossed, false);
  assert.equal(res.s1.state.lit, true);
  assert.equal(res.s1.state.rightPoints[0].y, res.s1.state.leftPoints[0].y);
  assert.equal(res.s1.state.rightPoints[1].y, res.s1.state.leftPoints[1].y);
  // Right capsule switched from pale grey (R > 220) to accent cyan (B > 220, R < 100)
  assert.ok(res.s1.rightPillPx[2] > 220 && res.s1.rightPillPx[0] < 100,
    `expected lit cyan right pill, got ${JSON.stringify(res.s1.rightPillPx)}`);
  // Center is clean dark background again (no X badge)
  assert.deepEqual(res.s1.centerPx.slice(0, 3), [21, 23, 26]);

  // Pulse at 0.5 draws bright white light dot on midpoint of top horizontal wire
  assert.ok(res.sPulse.midWirePx[0] > 235 && res.sPulse.midWirePx[1] > 235 && res.sPulse.midWirePx[2] > 235,
    `expected white pulse dot at wire midpoint, got ${JSON.stringify(res.sPulse.midWirePx)}`);

  // 3-item check and RangeError guard
  assert.notEqual(res.tri0.rightPoints[0].y, res.tri0.leftPoints[0].y);
  assert.equal(res.tri1.rightPoints[0].y, res.tri1.leftPoints[0].y);
  assert.equal(res.threw, true);
});

test("camera & mount auto-select 1-tap preview + cached tl.plan vs 5-tap offline export with maxTaps override", async t => {
  const errors = [];
  const browser = await launch(errors);
  t.after(browser.close);
  const libs = ["motion", "continuity", "kinetic-type", "sfx-events", "trace", "studio",
    "finish", "light", "type", "form", "timeline", "camera", "cursors", "stage"];
  for (const name of libs) await browser.evaluate(read("engine/" + name + ".js"));

  const res = await browser.evaluate(`(() => {
    const makeTl = () => OilVideo.timeline(2, 640, 360)
      .focus(0, { x: 120, y: 180, zoom: 1 })
      .focus(1, { x: 520, y: 180, zoom: 1.6 })
      .blur(0.2, 0.8);

    // 1. Live browser preview (no ?render=1, no __OIL_VIDEO_EXPORT__)
    const cPrev = Object.assign(document.createElement("canvas"), { width: 640, height: 360 });
    const tlPrev = makeTl();
    const renderPrev = OilVideo.camera(cPrev, 640, 360, true);
    const tapsPrev1 = renderPrev(0.5, tlPrev, () => {}, 60);
    const planAfterFirst = tlPrev.plan;
    const tapsPrev2 = renderPrev(0.6, tlPrev, () => {}, 60);
    const planReused = tlPrev.plan === planAfterFirst;
    // Explicit per-call maxTaps override works in preview mode
    const tapsPrevOverride = renderPrev(0.5, tlPrev, () => {}, 60, { maxTaps: 5 });

    // 2. Offline export via query param (?render=1)
    const cExp = Object.assign(document.createElement("canvas"), { width: 640, height: 360 });
    const tlExp = makeTl();
    const renderExp = OilVideo.camera(cExp, 640, 360, true, undefined, null, { search: "?render=1&fps=60" });
    const tapsExp = renderExp(0.5, tlExp, () => {}, 60);
    // Explicit constructor maxTaps: 1 overrides offline export
    const renderExpForced1 = OilVideo.camera(cExp, 640, 360, true, undefined, null, { search: "?render=1", maxTaps: 1 });
    const tapsExpForced1 = renderExpForced1(0.5, tlExp, () => {}, 60);

    // 3. Offline export via global flag (__OIL_VIDEO_EXPORT__) + mount() with style:"piko"
    document.body.innerHTML = "<canvas></canvas>";
    const tlMountPrev = makeTl();
    OilVideo.mount({ tl: tlMountPrev, style: "piko", draw() {} });
    window.draw(0.5);
    const mountPrevMode = window.renderMode;
    const mountPrevTaps = window.frameTrace.taps.length;
    const mountFinishEnabled = window.finishConfig.enabled;
    const mountFinishLook = window.finishConfig.look;

    window.__OIL_VIDEO_EXPORT__ = true;
    const tlMountExp = makeTl();
    OilVideo.mount({ tl: tlMountExp, style: "piko", draw() {} });
    window.draw(0.5);
    const mountExpMode = window.renderMode;
    const mountExpTaps = window.frameTrace.taps.length;
    delete window.__OIL_VIDEO_EXPORT__;

    return {
      prevMode: renderPrev.mode,
      prevMaxTaps: renderPrev.maxTaps,
      tapsPrev1: tapsPrev1.length,
      tapsPrev2: tapsPrev2.length,
      planReused,
      tapsPrevOverride: tapsPrevOverride.length,
      expMode: renderExp.mode,
      expMaxTaps: renderExp.maxTaps,
      tapsExp: tapsExp.length,
      tapsExpForced1: tapsExpForced1.length,
      mountPrevMode,
      mountPrevTaps,
      mountFinishEnabled,
      mountFinishLook,
      mountExpMode,
      mountExpTaps,
    };
  })()`);

  assert.deepEqual(errors, []);
  assert.equal(res.prevMode, "preview");
  assert.equal(res.prevMaxTaps, 1);
  assert.equal(res.tapsPrev1, 1);
  assert.equal(res.tapsPrev2, 1);
  assert.equal(res.planReused, true, "tl.plan must be cached across frames");
  assert.equal(res.tapsPrevOverride, 5, "explicit maxTaps must override preview 1-tap default");

  assert.equal(res.expMode, "export");
  assert.equal(res.expMaxTaps, 5);
  assert.equal(res.tapsExp, 5, "offline export must default to 5-tap shutter");
  assert.equal(res.tapsExpForced1, 1, "explicit maxTaps:1 must override offline export 5-tap default");

  assert.equal(res.mountPrevMode, "preview");
  assert.equal(res.mountPrevTaps, 1);
  assert.equal(res.mountFinishEnabled, true);
  assert.equal(res.mountFinishLook, "cyan");
  assert.equal(res.mountExpMode, "export");
  assert.equal(res.mountExpTaps, 5);
});
