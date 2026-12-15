import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { launch } from "../scripts/chrome.mjs";

test("Chrome drags the demo I-beam diagonally top-left to bottom-right aligned with the active selection edge", async (t) => {
  const errors = [];
  const browser = await launch(errors);
  t.after(browser.close);
  await browser.evaluate('document.body.append(document.createElement("canvas")); void 0');
  for (const name of ["motion", "camera", "timeline", "cursors", "stage"])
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
      if (x === 134 && y >= 680) rows.push({ m, x, y });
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
      const { m, x, y } = rows[0];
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
  assert.ok(Math.min(...steps) > 0.5 && Math.max(...steps) < 30);
  for (let i = 1; i < result.length; i++) {
    assert.ok(result[i].lx > result[i - 1].lx, "I-beam must move monotonically right");
    assert.ok(result[i].ly > result[i - 1].ly, "I-beam must move monotonically down");
  }
  assert.equal(Math.round(result.at(-1).ly - result[0].ly), 3 * 86);
  const maxX = Math.max(...result.map((s) => s.xError));
  const maxY = Math.max(...result.map((s) => s.yOffset));
  t.diagnostic(result.length + " Chrome samples, max X error " + maxX + " px, max row Y offset " + maxY + " px");
  assert.ok(maxX < 0.001);
  assert.ok(maxY <= 43 + 0.001);
});

test("Chrome keeps the rotated card under the hand and titles are opt-in", async (t) => {
  const errors = [];
  const browser = await launch(errors);
  t.after(browser.close);
  for (const name of ["motion", "timeline", "stage"])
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
