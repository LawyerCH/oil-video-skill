import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { launch } from "../scripts/chrome.mjs";
import "../engine/motion.js";
import "../engine/continuity.js";
import "../engine/kinetic-type.js";
import "../engine/trace.js";
import "../engine/light.js";
import "../engine/type.js";
import "../engine/form.js";
import "../engine/atoms.js";
import "../engine/stage.js";

const O = globalThis.OilVideo;
const read = p => readFileSync(p, "utf8");

test("atoms.js registry cleanly separates universal optical atoms from optional product atoms", () => {
  assert.ok(O.atoms, "OilVideo.atoms must be registered");
  assert.deepEqual(O.atoms.universal, [
    "portalZoom",
    "dotMatrixField",
    "layeredParallax",
    "rippleMask",
    "lenticularCard",
  ]);
  assert.deepEqual(O.atoms.product, [
    "promptBar",
    "dampedDrag",
  ]);
  for (const name of [...O.atoms.universal, ...O.atoms.product]) {
    assert.equal(typeof O.atoms[name], "function", `OilVideo.atoms.${name} must be a function`);
  }
});

test("portalZoom: exponential scale, straight-ray anchor convergence, and velocity-peak blur separation", () => {
  const anchor = { x: 1420, y: 310 };
  const viewport = { x: 0, y: 0, w: 1920, h: 1080 };
  const opts = { start: 1.0, duration: 0.8, fromZoom: 1, toZoom: 16, viewport, maxBlur: 1, roll: 4 };

  const p0 = O.atoms.portalZoom(1.0, anchor, opts);
  const pMid = O.atoms.portalZoom(1.4, anchor, opts);
  const p1 = O.atoms.portalZoom(1.8, anchor, opts);
  const pMidAgain = O.atoms.portalZoom(1.4, anchor, opts);

  // Pure-function determinism
  assert.equal(pMid.zoom, pMidAgain.zoom);
  assert.equal(pMid.blur, pMidAgain.blur);
  assert.equal(pMid.focusX, pMidAgain.focusX);

  // Exponential scale boundaries & midpoint monotonicity
  assert.ok(Math.abs(p0.zoom - 1) < 1e-6);
  assert.ok(pMid.zoom > 1.5 && pMid.zoom < 16);
  assert.ok(Math.abs(p1.zoom - 16) < 1e-6);

  // Anchor projects from original position at u=0 directly to viewport center at u=1
  const proj0 = p0.project(anchor);
  const proj1 = p1.project(anchor);
  assert.ok(Math.hypot(proj0.x - anchor.x, proj0.y - anchor.y) < 1e-4);
  assert.ok(Math.hypot(proj1.x - 960, proj1.y - 540) < 1e-4);

  // Velocity-peak motion-separated blur: zero at rest, bgBlur >> fgBlur at peak
  assert.equal(p0.blur, 0);
  assert.equal(p1.blur, 0);
  assert.ok(pMid.blur > 0.3, `expected mid-sweep blur > 0.3, got ${pMid.blur}`);
  assert.ok(pMid.bgBlur > pMid.fgBlur * 3, "motion-separated blur must keep foreground crisp vs background");

  // Reverse direction ("out") pulls back from toZoom to fromZoom
  const out0 = O.atoms.portalZoom(1.0, anchor, { ...opts, direction: "out" });
  const out1 = O.atoms.portalZoom(1.8, anchor, { ...opts, direction: "out" });
  assert.ok(Math.abs(out0.zoom - 16) < 1e-6);
  assert.ok(Math.abs(out1.zoom - 1) < 1e-6);

  // Validation
  assert.throws(() => O.atoms.portalZoom(0, null), RangeError);
  assert.throws(() => O.atoms.portalZoom(0, anchor, { fromZoom: 0 }), RangeError);
  assert.throws(() => O.atoms.portalZoom(0, anchor, { direction: "sideways" }), RangeError);
});

test("dampedDrag: physics damping, magnetic detent snapping, and multi-type interpolation", () => {
  const from = { x: 200, y: 120, w: 1280, h: 720 };
  const to = { x: 750, y: 120, w: 420, h: 760 };
  const detents = [0, 0.5, 1];
  const opts = { start: 0.5, duration: 1.0, detents, snapRadius: 0.12, snapStrength: 0.72 };

  const startState = O.atoms.dampedDrag(0.5, from, to, opts);
  const endState = O.atoms.dampedDrag(1.5, from, to, opts);
  assert.deepEqual(startState.value, from);
  assert.deepEqual(endState.value, to);
  assert.equal(endState.snapped, true);

  // Compare a sample near the 0.5 detent with and without magnetic detents
  const probeT = 0.86;
  const withDetent = O.atoms.dampedDrag(probeT, from, to, opts);
  const noDetent = O.atoms.dampedDrag(probeT, from, to, { ...opts, detents: null });
  const distWith = Math.abs(withDetent.progress - 0.5);
  const distWithout = Math.abs(noDetent.progress - 0.5);
  assert.ok(distWith <= distWithout, `detent pull should move closer to 0.5 (${distWith} vs ${distWithout})`);

  // Pure function determinism across unordered probes
  assert.deepEqual(O.atoms.dampedDrag(probeT, from, to, opts), withDetent);

  // Scalar drag
  const scalar = O.atoms.dampedDrag(0.9, 10, 110, { start: 0.4, duration: 1.0 });
  assert.ok(scalar.value > 10 && scalar.value < 115);
  assert.throws(() => O.atoms.dampedDrag(0, 10, { x: 1 }), RangeError);
});

test("dotMatrixField, layeredParallax, rippleMask, lenticularCard & promptBar pixel craft + fault injection in Chrome", async t => {
  const errors = [];
  const browser = await launch(errors);
  t.after(browser.close);

  const libs = [
    "motion", "continuity", "kinetic-type", "sfx-events", "trace", "studio",
    "finish", "light", "type", "form", "atoms", "timeline", "camera", "cursors", "stage",
  ];
  for (const name of libs) {
    await browser.evaluate(read("engine/" + name + ".js"));
  }

  const res = await browser.evaluate(`(() => {
    const W = 640, H = 360;
    function makeCanvas() {
      const c = Object.assign(document.createElement("canvas"), { width: W, height: H });
      return { canvas: c, ctx: c.getContext("2d", { willReadFrequently: true }) };
    }
    function px(ctx, x, y) {
      return Array.from(ctx.getImageData(Math.round(x), Math.round(y), 1, 1).data);
    }
    function bytesEqual(a, b) {
      if (a.length !== b.length) return false;
      for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
      return true;
    }

    // 1. dotMatrixField: expand(0) === collapse(1) byte-exact loop closure + Fault Injection #1 (1 -> 0)
    const dmA = makeCanvas(), dmB = makeCanvas(), dmFault = makeCanvas(), dmDark = makeCanvas();
    for (const d of [dmA, dmB, dmFault]) {
      d.ctx.fillStyle = "#FFFFFF";
      d.ctx.fillRect(0, 0, W, H);
    }
    dmDark.ctx.fillStyle = "#0F1218";
    dmDark.ctx.fillRect(0, 0, W, H);

    const fExpand0 = OilVideo.atoms.dotMatrixField(dmA.ctx, W, H, 0, {
      cols: 8, rows: 5, mode: "expand", progress: 0, focusIndex: [4, 2], seed: 19,
    });
    const fCollapse1 = OilVideo.atoms.dotMatrixField(dmB.ctx, W, H, 0, {
      cols: 8, rows: 5, mode: "collapse", progress: 1, focusIndex: [4, 2], seed: 19,
    });
    // Fault injection: progress=0.62 breaks exact loop closure
    OilVideo.atoms.dotMatrixField(dmFault.ctx, W, H, 0, {
      cols: 8, rows: 5, mode: "collapse", progress: 0.62, focusIndex: [4, 2], seed: 19,
    });
    const fDarkSea = OilVideo.atoms.dotMatrixField(dmDark.ctx, W, H, 1.2, {
      cols: 6, rows: 4, mode: "sea", dark: true, focusIndex: [3, 2], seed: 19,
      items: [(ctx, r) => { ctx.fillStyle = "#00C4FF"; ctx.fillRect(r.x, r.y, r.w, r.h); }],
    });

    const dataExpand0 = dmA.ctx.getImageData(0, 0, W, H).data;
    const dataCollapse1 = dmB.ctx.getImageData(0, 0, W, H).data;
    const dataFault = dmFault.ctx.getImageData(0, 0, W, H).data;
    const loopClosureExact = bytesEqual(dataExpand0, dataCollapse1);
    const loopFaultBreaks = !bytesEqual(dataExpand0, dataFault);
    const darkFocusPx = px(dmDark.ctx, fDarkSea.focusRect.cx, fDarkSea.focusRect.cy);

    // 2. layeredParallax: bg (blue) -> mid giant text/bar (red) -> fg matted cutout (green)
    const lp = makeCanvas();
    const lpOut = OilVideo.atoms.layeredParallax(lp.ctx, {
      bg: { depth: 0.2, draw: ctx => { ctx.fillStyle = "#1040B0"; ctx.fillRect(0, 0, W, H); } },
      mid: { depth: 0.6, draw: ctx => { ctx.fillStyle = "#E02020"; ctx.fillRect(140, 120, 360, 120); } },
      fg: { depth: 1.0, draw: ctx => { ctx.fillStyle = "#18B040"; ctx.fillRect(260, 80, 120, 200); } },
    }, 0.8, { w: W, h: H, pan: { x: 40, y: 0 }, drift: 0 });
    const lpBgPx = px(lp.ctx, 30, 30);
    const lpMidPx = px(lp.ctx, 180, 180);
    const lpFgPx = px(lp.ctx, 320, 180);

    // 3. rippleMask: radial flip + Fault Injection #2 (1 -> 0)
    const rm = makeCanvas(), rmFault = makeCanvas();
    const beforeDraw = ctx => { ctx.fillStyle = "#FFFFFF"; ctx.fillRect(0, 0, W, H); };
    const afterDraw = ctx => { ctx.fillStyle = "#141820"; ctx.fillRect(0, 0, W, H); };
    const rmInfo = OilVideo.atoms.rippleMask(rm.ctx, { x: 160, y: 180 }, 0.35, beforeDraw, afterDraw, {
      bounds: { x: 0, y: 0, w: W, h: H }, maxRadius: 240, ringColor: "#00C4FF",
    });
    // Fault injection: shift origin to far right so sample at (160,180) is outside ripple
    OilVideo.atoms.rippleMask(rmFault.ctx, { x: 560, y: 180 }, 0.35, beforeDraw, afterDraw, {
      bounds: { x: 0, y: 0, w: W, h: H }, maxRadius: 240, ringColor: "#00C4FF",
    });
    const rmInside = px(rm.ctx, 160, 180);
    const rmOutside = px(rm.ctx, 560, 180);
    const rmFaultAt160 = px(rmFault.ctx, 160, 180);

    // 4. lenticularCard: 3 faces, zero tearing at resting stops, mixed optical flutes mid-tilt
    const lcRest0 = makeCanvas(), lcRest1 = makeCanvas(), lcMid = makeCanvas();
    const cardRect = { x: 120, y: 50, w: 400, h: 260, r: 18 };
    const faces = [
      (ctx, r) => { ctx.fillStyle = "#E63946"; ctx.fillRect(r.x, r.y, r.w, r.h); },
      (ctx, r) => { ctx.fillStyle = "#00C4FF"; ctx.fillRect(r.x, r.y, r.w, r.h); },
      (ctx, r) => { ctx.fillStyle = "#1D3557"; ctx.fillRect(r.x, r.y, r.w, r.h); },
    ];
    const r0 = OilVideo.atoms.lenticularCard(lcRest0.ctx, cardRect, 0, faces, { strips: 24, shadow: false, borderColor: null });
    const r1 = OilVideo.atoms.lenticularCard(lcRest1.ctx, cardRect, 0.5, faces, { strips: 24, shadow: false, borderColor: null });
    const rMid = OilVideo.atoms.lenticularCard(lcMid.ctx, cardRect, 0.25, faces, { strips: 24, shadow: false, borderColor: null, sheen: 0 });

    function sampleFaceMix(ctx) {
      let red = 0, cyan = 0;
      for (let x = 150; x < 490; x += 2) {
        const [r, g, b] = px(ctx, x, 180);
        if (r > 200 && b < 100) red++;
        if (b > 200 && r < 40) cyan++;
      }
      return { red, cyan };
    }
    const rest0Mix = sampleFaceMix(lcRest0.ctx);
    const rest1Mix = sampleFaceMix(lcRest1.ctx);
    const midMix = sampleFaceMix(lcMid.ctx);

    // 5. promptBar: natural typing rhythm, attachment pop, dual beams, send->stop morph, light/dark
    const pbLight = makeCanvas(), pbDark = makeCanvas();
    const sLight = OilVideo.stage(pbLight.ctx, "#00C4FF", null, W, H);
    const sDark = OilVideo.stage(pbDark.ctx, "#00C4FF", null, W, H);
    const barRect = { x: 60, y: 120, w: 520, h: 96, r: 28 };
    const pb1 = sLight.atoms.promptBar(barRect, {
      text: "Hello, world! 精确成型", t: 0.45, typeStart: 0, typeEnd: 1.0,
      attachment: { color: "#00C4FF", pop: 0.9 }, beam: 0.55, ripple: 0.3, sending: 0, hero: true,
    }, { dark: false });
    const pb2 = sDark.atoms.promptBar(barRect, {
      text: "Hello, world! 精确成型", t: 1.0, typeStart: 0, typeEnd: 1.0,
      attachment: { color: "#00C4FF", pop: 1.0 }, beam: 0, ripple: 0.5, sending: 1,
    }, { dark: true });
    const lightBgPx = px(pbLight.ctx, 300, 134);
    const darkBgPx = px(pbDark.ctx, 300, 134);
    const sendBtnPx = px(pbLight.ctx, pb1.buttonCenter.x, pb1.buttonCenter.y);
    const stopBtnPx = px(pbDark.ctx, pb2.buttonCenter.x, pb2.buttonCenter.y);

    // Verify natural typing cadence is deterministic and strictly monotonic
    const counts = [0, 0.2, 0.4, 0.6, 0.8, 1.0].map(u => {
      const tmp = makeCanvas();
      return OilVideo.atoms.promptBar(tmp.ctx, barRect, { text: "A, B, C, D, E", typeProgress: u }).typedCount;
    });

    return {
      loopClosureExact,
      loopFaultBreaks,
      hasFocusRect: !!(fExpand0.focusRect && fCollapse1.focusRect),
      darkFocusPx,
      lpOrder: lpOut.order,
      lpTransforms: lpOut.transforms.map(tr => ({ role: tr.role, dx: tr.dx })),
      lpBgPx, lpMidPx, lpFgPx,
      rmRadius: rmInfo.radius,
      rmInside, rmOutside, rmFaultAt160,
      r0, r1, rMid,
      rest0Mix, rest1Mix, midMix,
      pb1, pb2, lightBgPx, darkBgPx, sendBtnPx, stopBtnPx, counts,
    };
  })()`);

  assert.deepEqual(errors, []);

  // 1. dotMatrixField assertions + Fault Injection #1 (1 -> 0)
  assert.equal(res.hasFocusRect, true);
  assert.equal(res.loopClosureExact, true, "expand(0) must be byte-exact identical to collapse(1)");
  assert.equal(res.loopFaultBreaks, true, "fault injection: non-1 collapse progress must break exact loop closure");
  assert.deepEqual(res.darkFocusPx.slice(0, 3), [0, 196, 255], "custom item must render inside dark-mode focus frame");

  // 2. layeredParallax text-sandwich order & occlusion
  assert.deepEqual(res.lpOrder, ["bg", "mid", "fg"]);
  assert.ok(res.lpTransforms[0].dx < res.lpTransforms[1].dx && res.lpTransforms[1].dx < res.lpTransforms[2].dx,
    "parallax horizontal shift must increase monotonically with layer depth");
  assert.ok(res.lpBgPx[2] > 150 && res.lpBgPx[0] < 40, "bg layer visible outside mid/fg");
  assert.ok(res.lpMidPx[0] > 190 && res.lpMidPx[1] < 60, "mid layer visible over bg");
  assert.ok(res.lpFgPx[1] > 150 && res.lpFgPx[0] < 60, "fg cutout must occlude mid layer");

  // 3. rippleMask radial switch + Fault Injection #2 (1 -> 0)
  assert.ok(res.rmRadius > 60);
  assert.ok(res.rmInside[0] < 40, "inside ripple must reveal dark drawAfter");
  assert.ok(res.rmOutside[0] > 235, "outside ripple must preserve white drawBefore");
  assert.ok(res.rmFaultAt160[0] > 235, "fault injection: shifting origin away must leave sample in drawBefore");

  // 4. lenticularCard zero-tearing at resting stops vs alternating flutes mid-tilt
  assert.equal(res.r0.resting, true);
  assert.equal(res.r1.resting, true);
  assert.equal(res.rMid.resting, false);
  assert.ok(res.rest0Mix.red > 150 && res.rest0Mix.cyan === 0, "resting stop 0 must show 100% pure face 0 with zero tearing");
  assert.ok(res.rest1Mix.cyan > 150 && res.rest1Mix.red === 0, "resting stop 1 must show 100% pure face 1 with zero tearing");
  assert.ok(res.midMix.red > 25 && res.midMix.cyan > 25, "mid-tilt must blend alternating optical flutes from both faces");

  // 5. promptBar light/dark theming, typing cadence, attachment & send->stop morph
  assert.ok(res.pb1.typedCount > 0 && res.pb1.typedCount < res.pb1.totalChars);
  assert.equal(res.pb2.typedCount, res.pb2.totalChars);
  assert.ok(res.pb1.attachmentRect && res.pb1.attachmentRect.w > 20);
  assert.ok(res.lightBgPx[0] > 230 && res.darkBgPx[0] < 50, "promptBar must adapt surface to light/dark theme");
  assert.notDeepEqual(res.sendBtnPx.slice(0, 3), res.stopBtnPx.slice(0, 3), "send->stop morph must visibly flip button");
  for (let i = 1; i < res.counts.length; i++) {
    assert.ok(res.counts[i] >= res.counts[i - 1], "natural typing count must be monotonic");
  }
  assert.equal(res.counts[0], 0);
  assert.equal(res.counts.at(-1), 13);
});

test("s.atoms unordered frame seeks via OilVideo.mount reproduce every RGBA byte", async t => {
  const errors = [];
  const browser = await launch(errors);
  t.after(browser.close);

  await browser.evaluate('document.body.innerHTML="<canvas></canvas>"');
  const libs = [
    "motion", "continuity", "kinetic-type", "sfx-events", "trace", "studio",
    "finish", "light", "type", "form", "atoms", "timeline", "camera", "cursors", "stage",
  ];
  for (const name of libs) {
    await browser.evaluate(read("engine/" + name + ".js"));
  }

  const res = await browser.evaluate(`(() => {
    const tl = OilVideo.timeline(3, 640, 360).springCamera({ drift: 0.45 });
    tl.focus(0, { x: 320, y: 180, zoom: 1 }).focus(3, { x: 320, y: 180, zoom: 1.08 });
    OilVideo.mount({
      tl, ratio: "16:9", finish: { grain: 0.015, look: "cyan" },
      draw(s, t, state, ctx, w, h) {
        s.backdrop({ base: s.white });
        const field = s.atoms.dotMatrixField(t, {
          cols: 8, rows: 5, mode: t < 1.5 ? "expand" : "collapse",
          progress: t < 1.5 ? t / 1.5 : (t - 1.5) / 1.5, focusIndex: [4, 2],
        });
        const drag = s.atoms.dampedDrag(t, 0, 1, { start: 0.4, duration: 1.8, detents: [0, 0.5, 1] });
        s.atoms.lenticularCard({ x: 60, y: 50, w: 180, h: 120, r: 12 }, drag.progress, [
          (c, r) => { c.fillStyle = s.ink; c.fillRect(r.x, r.y, r.w, r.h); },
          (c, r) => { c.fillStyle = s.accent; c.fillRect(r.x, r.y, r.w, r.h); },
        ]);
        s.atoms.promptBar({ x: 80, y: 220, w: 480, h: 80, r: 22 }, {
          text: "水湖蓝工作室", t, typeStart: 0.2, typeEnd: 1.8,
          beam: OilVideo.clamp((t - 1.5) / 0.8), sending: t > 2.2 ? 1 : 0, hero: true,
        });
      },
    });
    const canvas = document.querySelector("canvas");
    const dst = Object.assign(document.createElement("canvas"), { width: 320, height: 180 });
    const ctx = dst.getContext("2d", { willReadFrequently: true });
    function grab(t) {
      draw(t);
      ctx.drawImage(canvas, 0, 0, 320, 180);
      return ctx.getImageData(0, 0, 320, 180).data;
    }
    const times = [0, 0.45, 1.1, 1.75, 2.4, 2.9];
    const refs = times.map(grab);
    let mismatches = 0;
    for (const idx of [4, 1, 5, 0, 3, 2]) {
      const cur = grab(times[idx]);
      for (let j = 0; j < cur.length; j++) if (cur[j] !== refs[idx][j]) mismatches++;
    }
    return { mismatches, hasHero: !!window.frameStudio?.hero };
  })()`);

  assert.deepEqual(errors, []);
  assert.equal(res.mismatches, 0, "all s.atoms primitives must be byte-exact across unordered seeks");
  assert.equal(res.hasHero, true);
});

test("portalZoom incomingScale avoids small-text warnings, rippleMask defaults to smooth, promptBar supports custom attachment.draw", () => {
  // 1. portalZoom incomingScale stays >= 0.72 across entire transition & derives moderate zoom for window rects
  const winAnchor = { x: 420, y: 240, w: 640, h: 480 };
  const pzAuto = O.atoms.portalZoom(0.5, winAnchor, { start: 0, duration: 1, viewport: { x: 0, y: 0, w: 1920, h: 1080 } });
  assert.ok(pzAuto.incomingScale >= 0.72, `incomingScale=${pzAuto.incomingScale}`);
  const pzEnd = O.atoms.portalZoom(1.0, winAnchor, { start: 0, duration: 1, viewport: { x: 0, y: 0, w: 1920, h: 1080 } });
  assert.ok(pzEnd.zoom >= 2 && pzEnd.zoom <= 8, `window rect toZoom should be moderate, got ${pzEnd.zoom}`);

  // 2. rippleMask defaults to micro-friendly smooth curve (not abrupt snap)
  const stub = {
    canvas: { width: 1920, height: 1080 },
    save() {}, restore() {}, beginPath() {}, arc() {}, clip() {}, stroke() {},
  };
  const rm = O.atoms.rippleMask(stub, { x: 500, y: 500 }, 0.2, null, null, { maxRadius: 400 });
  assert.ok(rm.shaped < 0.15, `expected smooth ripple curve at u=0.2 (<0.15), got ${rm.shaped}`);

  // 3. promptBar invokes custom attachment.draw callback when provided
  let drewRect = null;
  const pStub = {
    save() {}, restore() {}, beginPath() {}, roundRect() {}, rect() {}, clip() {},
    fill() {}, stroke() {}, fillRect() {}, strokeRect() {}, fillText() {}, arc() {},
    moveTo() {}, lineTo() {}, translate() {}, scale() {},
    measureText: () => ({ width: 80 }),
    createLinearGradient: () => ({ addColorStop() {} }),
  };
  O.atoms.promptBar(pStub, { x: 100, y: 100, w: 600, h: 100, r: 24 }, {
    text: "测试", t: 0.5, attachment: { pop: 1, draw: (_ctx, r) => { drewRect = r; } },
  });
  assert.ok(drewRect && drewRect.w > 20 && drewRect.h > 20, "attachment.draw must receive chip rect");
});
