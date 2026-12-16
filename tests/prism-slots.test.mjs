import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { launch } from "../scripts/chrome.mjs";
import { prism, repo } from "../scripts/engines.mjs";

test("Prism slots, comparison and fan reproduce every RGBA byte across 300 seconds", async t => {
  const errors = [], browser = await launch(errors);
  t.after(browser.close);
  for (const key of ["motion", "timeline", "studio", "stage", "prism"]) {
    await browser.evaluate(readFileSync(join(key === "prism" ? prism : repo, "engine", key + ".js"), "utf8"));
  }
  const result = await browser.evaluate(`(async () => {
    const p = OilVideo.prism;
    const c = new OffscreenCanvas(360, 240).getContext("2d", { willReadFrequently: true });
    const theme = { warm: "#fad9b3", cool: "#abceba", accent: "#326345" };
    const opts = { theme, w: 120, h: 80 };
    let calls = 0;
    const fill = color => (ui, r) => {
      calls++;
      ui.c.fillStyle = color;
      ui.c.fillRect(0, 0, r.w, r.h);
    };
    const red = fill("#ff0000"), blue = fill("#0000ff");
    const reveal = p.spectral(red, blue, opts), compare = p.compare(red, blue, opts);
    const plate = p.slotSurface(120, 80, blue);
    const image = new Image();
    const source = document.createElement("canvas");
    source.width = 120;
    source.height = 80;
    source.getContext("2d").drawImage(plate, 0, 0);
    image.src = source.toDataURL();
    await image.decode();
    const mixed = p.spectral(image, red), mixedCompare = p.compare(red, image);
    const rect = { x: 0, y: 0, w: 120, h: 80 };
    const pixel = x => Array.from(c.getImageData(x, 40, 1, 1).data).join(",");
    const pairs = [];
    for (const [paint, u] of [[reveal, 0], [reveal, 1], [compare, .5], [mixed, 1], [mixedCompare, .5]]) {
      paint(c, rect, u);
      pairs.push([pixel(10), pixel(110)]);
    }
    // A red-to-blue wipe can only gain green from the moving spectral band.
    // Sample a full-resolution plate larger than the 420px colour field.
    const large = p.spectral(red, blue, { w: 1200, h: 800 });
    large(c, rect, .5);
    const green = c.getImageData(0, 0, 120, 80).data;
    const front = [0, 40, 80].map(x => {
      for (let y = 0; y < 80; y++) {
        for (let i = x; i < x + 40; i++)
          if (green[4 * (120 * y + i) + 1] > 64) return true;
      }
      return false;
    });
    const card = (ui, r) => {
      ui.media(plate, { x: 5, y: 5, w: 32, h: 32, radius: 9 });
      ui.title("Q", 44, 29, 20);
      ui.rule(7, 42, 106);
      ui.pill("23", 8, 49, 12);
      ui.body("folio", 55, 65, 12);
    };
    c.reset();
    p.cardSlot(c, { ...rect, x: 20, radius: 28 }, { theme, shadow: 0 }, (ui, r) => {
      ui.c.fillStyle = ui.palette.accent;
      ui.c.fillRect(-100, -100, 500, 500);
    });
    const clip = [pixel(5), pixel(60), c.getImageData(20, 0, 1, 1).data[3]];
    const tl = OilVideo.timeline(300, 360, 240).scene(0, "gallery");
    function pixels(t) {
      c.reset();
      p.studio(c, 360, 240, theme);
      const u = tl.at(t).time / tl.duration;
      reveal(c, rect, u);
      compare(c, { ...rect, x: 120 }, u);
      mixed(c, { ...rect, x: 240 }, u);
      p.cardFan(c, { ...rect, x: 120, y: 108 }, [card, card, card], u,
        { theme, zoom: 1 + .1 * u, focus: [.2, .7] });
      return c.getImageData(0, 0, 360, 240).data;
    }
    const times = [0, 1 / 60, 60, 122.1, 150, 181, 237.2, 299 + 59 / 60, 300];
    const refs = times.map(pixels);
    for (const i of [8, 0, 5, 2, 4, 1, 7, 3, 6]) {
      const frame = pixels(times[i]);
      for (let j = 0; j < frame.length; j++) {
        if (frame[j] !== refs[i][j]) throw Error("RGBA mismatch at " + times[i] + "s byte " + j);
      }
    }
    const changed = (x, y, a, b) => {
      const start = 4 * (360 * y + x);
      return refs[a].slice(start, start + 480).some((v, i) => v !== refs[b][start + i]);
    };
    return { front, calls, clip, pairs, changes: [changed(0, 40, 3, 5), changed(120, 40, 3, 5),
      changed(0, 150, 0, 8), changed(240, 150, 0, 8)] };
  })()`);
  assert.deepEqual(errors, []);
  const red = "255,0,0,255", blue = "0,0,255,255";
  assert.deepEqual(result, {
    front: [true, true, true], calls: 9, clip: ["0,0,0,0", "50,99,69,255", 0],
    pairs: [[red, red], [blue, blue], [red, blue], [red, red], [red, blue]],
    changes: [true, true, true, true],
  });
});
