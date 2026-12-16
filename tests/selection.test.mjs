import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { launch } from "../scripts/chrome.mjs";

test("Chrome drags the demo I-beam row by row aligned with the active selection edge", async (t) => {
  const errors = [];
  const browser = await launch(errors);
  t.after(browser.close);
  await browser.evaluate('document.body.append(document.createElement("canvas")); void 0');
  for (const name of ["motion", "continuity", "kinetic-type", "sfx-events", "trace", "studio", "camera", "timeline", "cursors", "stage"])
    await browser.evaluate(await readFile("engine/" + name + ".js", "utf8"));
  await browser.evaluate(await readFile("examples/demo-cyan/film.js", "utf8"));
  // Observe the actual drawing calls on the shared plate, before projection and encoding.
  const result = await browser.evaluate(`(() => {
    const proto = CanvasRenderingContext2D.prototype;
    let stem, rows, highlights;
    function observe(name, callback) {
      const original = proto[name];
      proto[name] = function(...args) {
        callback(this.getTransform(), ...args);
        return original.apply(this, args);
      };
    }
    observe("roundRect", (m, x, y, w, h) => {
      if (h === 60) highlights.push({ x, y, w, m, right: m.transformPoint({ x: x + w, y: y + 30 }) });
    });
    observe("fillText", (m, str, x, y) => {
      if (x === 134 && y === 680) rows.push({ m, x, y });
    });
    observe("moveTo", (m, x, y) => {
      if (x === 0 && y === -26) stem = m.transformPoint({ x: 0, y: 0 });
    });
    const samples = [];
    for (let i = Math.round(select * 60); i <= Math.round(selected * 60); i++) {
      stem = null;
      rows = [];
      highlights = [];
      draw(i / 60);
      // Match the stem and highlight from the final shutter tap.
      const { m, x, y } = rows.at(-1);
      const inv = m.inverse();
      const localStem = inv.transformPoint(stem);
      const lastH = highlights.at(-1);
      const edgeX = lastH ? lastH.x + lastH.w : x;
      const edgeY = lastH ? lastH.y + 30 : y;
      samples.push({
        x: stem.x,
        y: stem.y,
        lx: localStem.x,
        ly: localStem.y,
        xError: Math.abs(edgeX - localStem.x),
        yOffset: Math.abs(edgeY - localStem.y),
      });
    }
    return samples;
  })()`);
  assert.deepEqual(errors, []);
  const steps = result.slice(1).map(({ x, y }, i) => Math.hypot(x - result[i].x, y - result[i].y));
  t.diagnostic("60 fps step range " + Math.min(...steps) + " to " + Math.max(...steps));
  let wraps = 0;
  for (let i = 1; i < result.length; i++) {
    const dy = result[i].ly - result[i - 1].ly;
    if (Math.abs(dy) < .001) {
      assert.ok(result[i].lx > result[i - 1].lx);
      assert.ok(steps[i - 1] > .5 && steps[i - 1] < 30);
    } else {
      wraps++;
      assert.ok(Math.abs(dy - 86) < .001);
      assert.ok(result[i].lx >= 134 && result[i].lx < 164);
    }
  }
  assert.equal(wraps, 3);
  assert.equal(Math.round(result.at(-1).ly - result[0].ly), 3 * 86);
  const maxX = Math.max(...result.map((s) => s.xError));
  const maxY = Math.max(...result.map((s) => s.yOffset));
  t.diagnostic(result.length + " Chrome samples, max X error " + maxX + " px, max row Y offset " + maxY + " px");
  assert.ok(maxX < 0.001);
  assert.ok(maxY < 0.001);
});

test("Chrome keeps the rotated card under the hand and titles are opt-in", async (t) => {
  const errors = [];
  const browser = await launch(errors);
  t.after(browser.close);
  for (const name of ["motion", "continuity", "kinetic-type", "sfx-events", "trace", "studio", "timeline", "stage"])
    await browser.evaluate(await readFile("engine/" + name + ".js", "utf8"));
  const result = await browser.evaluate(`(() => {
    const ctx = document.createElement("canvas").getContext("2d");
    const s = OilVideo.stage(ctx);
    const words = [];
    ctx.fillText = (str) => words.push(str);
    s.promptCard(0, 0, 900, ["正文"]);
    s.promptCard(0, 0, 900, ["正文"], { title: "摘录" });
    const anchor = { x: 105, y: 72 };
    const tl = OilVideo.timeline(4).drag("a", {
      start: 1, end: 2, anchor, from: { x: 0, y: 0 }, to: { x: 570, y: 900 },
    });
    let max = 0;
    for (let frame = 60; frame <= 120; frame++) {
      const state = tl.at(frame / 60);
      s.draggable(state.drag("a"), () => {
        const grip = ctx.getTransform().transformPoint(anchor);
        max = Math.max(max, Math.hypot(grip.x - state.cursor.x, grip.y - state.cursor.y));
      });
    }
    return { max, words, warnings: tl.audit() };
  })()`);
  assert.deepEqual(errors, []);
  assert.deepEqual(result.warnings, []);
  assert.deepEqual(result.words, ["复制", "正文", "摘录", "复制", "正文"]);
  t.diagnostic("maximum grip error " + result.max + " px");
  assert.ok(result.max < 0.001);
});

test("Chrome zooms the vector plate once, preserving hit tests, grip and design bounds", async (t) => {
  const errors = [];
  const browser = await launch(errors);
  t.after(browser.close);
  for (const name of ["motion", "continuity", "kinetic-type", "sfx-events", "trace", "studio", "timeline", "camera", "stage", "cursors"])
    await browser.evaluate(await readFile("engine/" + name + ".js", "utf8"));
  const samples = await browser.evaluate(`[true, false].map(flat => {
    const canvas = document.createElement("canvas");
    canvas.width = 640;
    canvas.height = 480;
    const render = OilVideo.camera(canvas, 640, 480, flat);
    const timeline = OilVideo.timeline(3, 640, 480)
      .focus(0, { x: 200, y: 180, zoom: 2 })
      .click(0.5, 200, 180)
      .drag("card", { start: 1, end: 2, from: { x: 5, y: 20 },
        to: { x: 410, y: 230 }, anchor: { x: 42, y: 20 } });
    timeline.drift = 0;
    const warnings = [], scales = [], results = { warnings, scales };
    render(0.6, timeline, (ctx, time, state) => {
      const base = ctx.getTransform();
      const s = OilVideo.stage(ctx, undefined, {
        width: 640, height: 480, warn: m => warnings.push(m)
      }, 640, 480, state.rings);
      results.zoom = base.a;
      results.expected = timeline.camera(time).zoom;
      ctx.save();
      ctx.translate(200, 180);
      ctx.rotate(0.65);
      const rect = ctx.roundRect;
      ctx.roundRect = function(...args) {
        const m = this.getTransform();
        scales.push(Math.hypot(m.a, m.b) / base.a);
        return rect.apply(this, args);
      };
      s.button(-80, -30, 160, 60, "A");
      s.button(-80, 40, 160, 60, "B");
      ctx.roundRect = rect;
      ctx.restore();
      s.box(500, 300, 100, 100, "black");
      s.box(630, 200, 20, 20, "black");
      s.text("long compressed", 250, 240, 42, "black", "left", 32);
    });
    render(1.5, timeline, (ctx, time, state) => {
      const base = ctx.getTransform();
      const drag = state.drag("card");
      const target = base.transformPoint(state.cursor);
      OilVideo.stage(ctx).draggable(drag, () => {
        const m = ctx.getTransform(), grip = m.transformPoint(drag.anchor);
        results.error = Math.hypot(grip.x - target.x, grip.y - target.y);
        results.lift = Math.hypot(m.a, m.b) / base.a;
      });
      ctx.fillStyle = "black";
      ctx.fillRect(180, 160, 40, 40);
    });
    const read = document.createElement("canvas");
    read.width = 640;
    read.height = 480;
    const ctx = read.getContext("2d");
    ctx.drawImage(canvas, 0, 0);
    results.span = [275, 285, 355, 365].map(x => ctx.getImageData(x, 240, 1, 1).data[0]);
    ctx.rotate = angle => { results.angle = angle; };
    OilVideo.drawCursor(ctx, { x: 0, y: 0, vy: 100000 });
    return results;
  })`);
  assert.deepEqual(errors, []);
  for (const r of samples) {
    assert.ok(Math.abs(r.zoom - r.expected) < 0.001);
    assert.deepEqual(r.span.slice(1, 3), [0, 0]);
    assert.ok([r.span[0], r.span[3]].every(value => value >= 252));
    assert.ok(Math.abs(r.scales[0] - 0.94) < 0.001);
    assert.ok(Math.abs(r.scales[1] - 1) < 0.001);
    assert.ok(r.error < 0.001 && Math.abs(r.lift - 1.03) < 0.001);
    assert.deepEqual(r.warnings, ["out of bounds: box 630,200", "compressed text: long compressed"]);
    assert.ok(r.angle < -0.35 && r.angle > -0.39);
  }
});
