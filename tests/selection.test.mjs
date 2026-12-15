import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { launch } from "../scripts/chrome.mjs";

test("Chrome draws the demo I-beam at every measured selection edge", async (t) => {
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
      if (h === 60) highlights.set(y + h / 2, x + w);
    });
    observe("fillText", (m, str, x, y) => {
      if (x === 134 && y >= 680) rows.push({ m, x, y });
    });
    observe("moveTo", (m, x, y) => {
      if (x === 0 && y === -26) stem = m.transformPoint({ x: 0, y: 0 });
    });
    const samples = [];
    const times = Array.from({ length: 65 }, (_, i) => (879 + i) / 60);
    times.push(selected, select);
    for (const time of times) {
      stem = null;
      rows = [];
      highlights = new Map();
      draw(time);
      const line = rows.findIndex(({ m, y }) =>
        Math.abs(m.transformPoint({ y }).y - stem.y) < 0.5);
      const { m, x, y } = rows[line];
      const edge = m.transformPoint({ x: highlights.get(y) ?? x, y });
      samples.push({ line, error: Math.hypot(edge.x - stem.x, edge.y - stem.y) });
    }
    return samples;
  })()`);
  assert.deepEqual(errors, []);
  assert.deepEqual([...new Set(result.map((s) => s.line))], [0, 1, 2, 3]);
  const max = Math.max(...result.map((s) => s.error));
  t.diagnostic(result.length + " Chrome samples, maximum plate error " + max + " px");
  assert.ok(max < 0.5);
});
