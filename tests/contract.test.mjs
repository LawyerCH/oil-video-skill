import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { execFileSync, spawnSync } from "node:child_process";
import { launch } from "../scripts/chrome.mjs";

const read = path => readFileSync(path, "utf8");
const digest = file => createHash("sha256").update(readFileSync(file)).digest("hex");
for (const [lock, expected] of Object.entries({
  "continuity-v2": "7f00033dbfdf0a65cf760463048afb937d15e4efe40977123859d314cf6df1ac",
  "sfx-v1": "f167878b2858e2f4e6846913ea4469f78ab8fae47f6d1ace00274004c28bd88d",
})) test(lock + " frozen bytes", () => {
  const file = lock + ".lock.json";
  assert.equal(digest(file), expected);
  for (const [path, hash] of Object.entries(JSON.parse(read(file)).files)) assert.equal(digest(path), hash, path);
});

const core = "4b3698b584055fda8703270e00bdc460504db010a09cd4471094de47bdca8d29";

test("shared @core bytes", () => {
  const [, code] = read("engine/motion.js").match(/\/\/ @core-begin\n([\s\S]+?)\/\/ @core-end/);
  assert.equal(createHash("sha256").update(code).digest("hex"), core);
});

test("12 unordered flagship seeks reproduce every RGBA byte", async t => {
  const errors = [];
  const browser = await launch(errors);
  t.after(browser.close);
  await browser.evaluate('document.body.innerHTML="<canvas></canvas>"');
  for (const name of ["motion", "continuity", "kinetic-type", "sfx-events", "trace", "studio", "timeline", "camera", "cursors", "stage"])
    await browser.evaluate(read("engine/" + name + ".js"));
  await browser.evaluate(read("examples/flagship/film.js"));
  const result = await browser.evaluate(`assetsReady.then(() => {
    const times = [0, 1.12, 2, 2.2, 2.4, 5.38, 6.49, 7.4, 7.6, 7.9, 11.5, 13.9];
    const canvas = document.querySelector("canvas"), dst = document.createElement("canvas");
    dst.width = canvas.width;
    dst.height = canvas.height;
    const ctx = dst.getContext("2d", {willReadFrequently:true});
    function pixels(t) {
      draw(t);
      ctx.drawImage(canvas, 0, 0);
      return ctx.getImageData(0, 0, dst.width, dst.height).data;
    }
    const refs = times.map(pixels);
    for (const i of [6, 3, 10, 0, 9, 4, 2, 8, 1, 11, 7, 5]) {
      const actual = pixels(times[i]);
      for (let j = 0; j < actual.length; j++)
        if (refs[i][j] !== actual[j]) throw Error("RGBA mismatch at " + times[i] + ", byte " + j);
    }
    return [duration, loop, beatPlan.length, scaleTrack(0), auditFraming()];
  })`);
  assert.deepEqual(errors, []);
  assert.deepEqual(result.slice(0, 4), [14, true, 12, 1.12]);
  assert.ok(result[4] >= .3);
});

function project(t) {
  const dir = mkdtempSync(join(tmpdir(), "oil-contract-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  execFileSync(process.execPath, ["scripts/init.mjs", dir]);
  const file = join(dir, "film.js");
  const source = read(file);
  function render(code, args = ["--sheet", "--strict"], fault) {
    writeFileSync(file, code);
    const out = join(dir, args.includes("--sheet") ? "grid.jpg" : "test.mp4");
    const run = spawnSync(process.execPath, ["scripts/render.mjs", dir, ...args, "--out", out],
      { encoding: "utf8", timeout: 360000 });
    const report = JSON.parse(read(join(dir, "check.json")));
    assert.equal(run.status, fault ? 1 : 0, run.stdout + run.stderr + JSON.stringify(report.warnings));
    if (fault) assert.match(report.errors.join(" "), fault);
    return report;
  }
  return { render, source, dir };
}

test("init preserves frozen v2 files and traces the painted world on both sides of a cut", t => {
  const { render, dir } = project(t);
  const lock = "continuity-v2.lock.json";
  for (const file of [lock, ...Object.keys(JSON.parse(read(lock)).files)])
    assert.equal(digest(join(dir, file)), digest(file), file);
  const { frames, fps, k, edits } = JSON.parse(read("tests/continuity-v2.json"));
  const report = render(`
    const tl = OilVideo.timeline(${frames / fps})
      .scene(0, "paper").scene(${k / fps}, "studio", { cut: true })
      .bridge(${JSON.stringify(edits.worldCut)})
    tl.worldAt = (time, state) => state.scene().name
    tl.camera = time => ({ x: time < ${k / fps} ? 960 : 1090, y: 540, zoom: 1, yaw: -4, pitch: 2, roll: 1 })
    OilVideo.mount({ tl, draw(s, time, state) {
      s.box(540, 270, 840, 540, state.world === "paper" ? s.ink : s.accent, 0,
        { key: "card", contentKey: state.world })
    } })
  `);
  assert.equal(report.diagnostics.rhythmSummary.declaredCuts, 1);
  assert.ok(Array.isArray(report.diagnostics.pingPong));
  const trace = read(join(dir, "continuity.ndjson")).trim().split("\n").map(JSON.parse);
  assert.equal(trace[k].taps.length, 3);
  for (const frame of [trace[k - 1], trace[k]]) {
    const incoming = frame.n === k;
    assert.equal(frame.world, incoming ? "studio" : "paper");
    assert.equal(frame.cameraPoseSource, "engine");
    assert.deepEqual(frame.cameraPose, { x: incoming ? 1090 : 960, y: 540, zoom: 1, yaw: -4, pitch: 2, roll: 1 });
    for (const tap of frame.taps) {
      assert.equal(tap.t, tap.evaluated);
      assert.equal(tap.evaluated >= k / fps, incoming);
      assert.equal(tap.world, frame.world);
      assert.ok(tap.visibleKeys.includes("card"));
      assert.equal(tap.visibleContent.card, frame.world);
    }
  }
});

test("blank, exception, undeclared overflow and equal beats fail, then recover", t => {
  const { render, source } = project(t);
  render(source + '\nwindow.draw = () => { const c = document.querySelector("canvas"); const gl = c.getContext("webgl2"); if (gl) gl.clear(gl.COLOR_BUFFER_BIT); else c.getContext("2d").clearRect(0,0,c.width,c.height) }',
    undefined, /blank frame/);
  render(source + '\nwindow.draw = () => { throw Error("draw fault") }', undefined, /draw fault/);
  render(source.replace("s.text(label, cx", "s.text(label, -80"), undefined, /text out of bounds/);
  render(source + '\nwindow.beatPlan = [0,2,4,6,8].map(t => ({t,kind:"hold"}))',
    undefined, /art.evenPacing/);
  assert.equal(render(source).ok, true);
});

test("canvas posters and non-closing loop", t => {
  const { render, source, dir } = project(t);
  const short = source.replace(/const cues = [\s\S]+?const ratio/,
    'const cues = [{start:0,end:.5,label:"测试"}]\nconst ratio');
  const report = render(short, ["--export", "--poster", "--ratio", "1:1"]);
  assert.deepEqual(report.size, [1080, 1080]);
  for (const [name, size] of [["poster.jpg", 1080], ["poster-960.webp", 960]]) {
    const dimensions = execFileSync("ffprobe", ["-v", "error", "-show_entries", "stream=width,height",
      "-of", "csv=p=0", join(dir, name)], { encoding: "utf8" });
    assert.equal(dimensions.trim(), size + "," + size);
  }
  render(short, ["--sheet", "--loop"], /loop MAD/);
});

test("five beat init passes strict sheet", t => {
  const { render, source } = project(t);
  const report = render(source);
  assert.deepEqual(report.size, [1920, 1080]);
  assert.deepEqual(report.art.beats.map(v => Math.round(v * 10)), [9, 28, 11, 32, 20]);
  assert.deepEqual(report.art.fail, []);
  assert.deepEqual(report.warnings, []);
  const portrait = render(source, ["--sheet", "--strict", "--ratio", "9:16"]);
  assert.deepEqual(portrait.art.fail, []);
  assert.ok(portrait.art.motion.ratio >= 5);
});

for (const [name, ratio, size] of [
  ["showcase-9x16", "9:16", [1080, 1920]],
  ["flagship", "16:9", [1920, 1080]],
]) {
  test(name + " passes strict " + ratio + " loop sheet", t => {
    const dir = mkdtempSync(join(tmpdir(), "oil-contract-"));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const child = spawnSync(process.execPath, ["scripts/render.mjs", "examples/" + name, "--sheet",
      "--ratio", ratio, "--strict", "--loop", "--out", join(dir, "grid.jpg")], { encoding: "utf8" });
    const report = JSON.parse(read(join(dir, "check.json")));
    assert.equal(child.status, 0, child.stdout + child.stderr + JSON.stringify(report.warnings));
    assert.deepEqual(report.size, size);
    assert.ok(report.loop.mad <= 3);
    assert.deepEqual(report.art.fail, []);
    assert.deepEqual(report.art.waived, {});
    assert.equal(report.art.continuity.version, "continuity-v2");
    assert.deepEqual(report.diagnostics, report.art.continuity.diagnostics);
    assert.ok(report.diagnostics.rhythmSummary.cameraZoomSpan > 1);
    if (name === "showcase-9x16") {
      assert.equal(report.bgm.preset, "clean-pluck");
      assert.equal(report.art.peakCut.length, 3);
      assert.deepEqual(report.art.cameraJumps, []);
    }
  });
}

async function portrait(t) {
  const errors = [];
  const browser = await launch(errors);
  t.after(browser.close);
  await browser.evaluate('document.body.innerHTML="<canvas></canvas>"');
  for (const name of ["motion", "continuity", "kinetic-type", "sfx-events", "trace", "studio", "timeline", "camera", "cursors", "stage"])
    await browser.evaluate(read("engine/" + name + ".js"));
  const dir = "examples/showcase-9x16/";
  let source = read(dir + "film.js");
  for (const name of ["oil-logo.png", "vessel-dusk-oil.webp", "pond-sunlight-r2.webp", "oil-aerial.webp"]) {
    const path = "assets/" + name;
    source = source.replace(path, "data:image/" + name.split(".").at(-1) + ";base64," +
      readFileSync(dir + path).toString("base64"));
  }
  await browser.evaluate(source.replace("  mount({", "  window.rig = tl; mount({"));
  await browser.evaluate("assetsReady.then(() => true)");
  return { browser, errors };
}

test("portrait contact, drops, cuts, selection and wash reproduce on reverse seeks", async t => {
  const { browser, errors } = await portrait(t);
  const deltas = await browser.evaluate(`[54/60, 252/60, 477/60, 2.9, 4.55, 4.7, 7.5, 10.35, 10.6, 12.5, 13.08].map(t => {
    function geometry(time) {
      const pose = rig.camera(time);
      const layout = rig.pageLayout(time);
      const points = [rig.targets.pivot, rig.targets.publish, { x: layout.inset, y: 598 },
        { x: layout.header, y: 383 }, { x: layout.menuRight, y: 506 },
        ...[[.18,.18],[.82,.18],[.82,.82],[.18,.82],[.5,.5]].map(([x,y]) => ({ x:x*1080, y:y*1920 }))];
      return [...Object.values(pose), ...Object.values(layout),
        ...points.flatMap(p => [p.x, p.y, ...Object.values(OilVideo.project(p, pose, 1080, 1920))])];
    }
    // Extrapolate each side to the cut to distinguish a jump from finite camera velocity.
    const limit = dt => {
      const near = geometry(t + dt), far = geometry(t + 2 * dt);
      return near.map((v, i) => 2 * v - far[i]);
    };
    const a = limit(-1e-7), b = limit(1e-7), exact = geometry(t);
    const errors = a.map((v, i) => Math.max(Math.abs(v - b[i]), Math.abs(v - exact[i]), Math.abs(b[i] - exact[i])));
    return [Math.max(...errors.slice(0, 6)), Math.max(...errors)];
  })`);
  assert.ok(deltas.every(([pose, projected]) => pose < .0001 && projected < .001), JSON.stringify(deltas));
  const ok = await browser.evaluate(`assetsReady.then(() => {
    const canvas = document.querySelector('canvas'), dst = document.createElement('canvas');
    dst.width = canvas.width;
    dst.height = canvas.height;
    const c = dst.getContext('2d', {willReadFrequently: true});
    function sample(t) {
      draw(t);
      c.drawImage(canvas, 0, 0);
      return c.getImageData(0, 0, dst.width, dst.height).data;
    }
    const times = [0, .34, .9, 4.2, 5.21, 6.3, 7.95, 8.15, 10.95, 13.43,
      ...[54.2, 251.8, 273, 477.1, 519, 644, 750, 771, 821.9, 839.85].map(f => f / 60)];
    const frames = times.map(sample);
    return times.reverse().every(t => {
      const a = sample(t), b = frames.pop();
      for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
      return true;
    });
  })`);
  assert.deepEqual(errors, []);
  assert.equal(ok, true);
});

test("portrait keeps coral exposed, export legible and the close-up inside the safe area", async t => {
  const { browser, errors } = await portrait(t);
  const metrics = await browser.evaluate(`(() => {
    const src = document.querySelector("canvas"), dst = document.createElement("canvas");
    dst.width = src.width;
    dst.height = src.height;
    const c = dst.getContext("2d", { willReadFrequently: true });
    function pixels(t, x = 0, y = 0, w = dst.width, h = dst.height) {
      draw(t);
      c.drawImage(src, 0, 0);
      return c.getImageData(x, y, w, h).data;
    }
    function coral(t) {
      const a = pixels(t);
      let count = 0;
      for (let i = 0; i < a.length; i += 4)
        if (a[i] >= 250 && Math.abs(a[i + 1] - 90) <= 5 && Math.abs(a[i + 2] - 54) <= 5) count++;
      return count;
    }
    const cursor = OilVideo.drawCursor;
    const exposure = [4.4, 5.11, 5.89].map(t => {
      const actual = coral(t);
      OilVideo.drawCursor = () => {};
      try { return actual / coral(t); } finally { OilVideo.drawCursor = cursor; }
    });
    // Scan the dark ink on the two sides of the expected gutter.
    const gaps = [477, 492].map(frame => {
      const ink = pixels(frame / 60, 500, 320, 400, 210);
      let left = -1, right = 400;
      for (let i = 0; i < ink.length; i += 4) {
        if (Math.max(ink[i], ink[i + 1], ink[i + 2]) >= 145) continue;
        const x = (i / 4) % 400;
        if (x < 180) left = Math.max(left, x);
        else right = Math.min(right, x);
      }
      return left < 0 || right === 400 ? 0 : right - left - 1;
    });
    const area = pixels(393 / 60, 72, 180, 864, 1340);
    let blank = 0;
    for (let i = 0; i < area.length; i += 4)
      if (Math.min(area[i], area[i + 1], area[i + 2]) >= 200) blank++;
    return { exposure, gaps, white: blank / (area.length / 4) };
  })()`);
  assert.deepEqual(errors, []);
  assert.ok(metrics.exposure.every(v => v >= .6 && v < 1), JSON.stringify(metrics));
  assert.ok(metrics.gaps.every(v => v >= 40), JSON.stringify(metrics));
  assert.ok(metrics.white <= .25, JSON.stringify(metrics));
});

test("White is one take: zoom only pushes in, and the single edit is a full-bleed match cut", async t => {
  const { browser, errors } = await portrait(t);
  const { frames, cuts, seam } = await browser.evaluate(`(() => {
    const grab = n => {
      draw(n / 60);
      const src = document.querySelector("canvas"), dst = document.createElement("canvas");
      dst.width = 270; dst.height = 480;
      const c = dst.getContext("2d", { willReadFrequently: true });
      c.drawImage(src, 0, 0, 270, 480);
      return c.getImageData(0, 0, 270, 480).data;
    };
    const diff = (a, b) => { let d = 0; for (let i = 0; i < a.length; i++) d += Math.abs(a[i] - b[i]); return d / a.length; };
    const cuts = bridgePlan.bridges.filter(b => b.kind === "cut").map(b => b.atFrame);
    const [before, at, after] = [cuts[0] - 2, cuts[0] - 1, cuts[0]].map(grab);
    return { frames: Array.from({length: 840}, (_, i) => rig.camera(i / 60)), cuts,
      seam: { across: diff(at, after), inside: diff(before, at) } };
  })()`);
  assert.deepEqual(cuts, [540]);
  // The re-based camera is invisible: the step across the cut is no larger than the step before it.
  assert.ok(seam.across <= 1.5 * seam.inside + 1, JSON.stringify(seam));
  assert.ok(Math.abs(frames[0].yaw) >= 10 && Math.abs(frames[0].roll) >= 3);
  assert.deepEqual(frames.at(-1), frames[0]);
  for (const [i, p] of frames.entries()) {
    assert.equal(p.y, 960);
    assert.equal(p.x, 540);
    if (i >= 228 && i < 540) assert.deepEqual(p, frames[228]);
    if (i >= 63 && i < 800) assert.ok(p.yaw === 0 && p.roll === 0 && p.pitch === 0);
  }
  assert.ok(frames[228].zoom >= 1.6 && frames[600].zoom === 1);
  for (const key of ["yaw", "roll", "pitch", "zoom", "x", "y"]) {
    for (const [j, start] of [0, ...cuts].entries()) {
      const part = frames.slice(start, cuts[j]);
      const travel = part.slice(1).reduce((sum, p, i) => sum + Math.abs(p[key] - part[i][key]), 0);
      assert.ok(Math.abs(travel - Math.abs(part.at(-1)[key] - part[0][key])) < 1e-7, key + " at " + start);
    }
  }
  assert.deepEqual(errors, []);
});

test("guide stays on the transformed component and disappears on delivery", async t => {
  const { browser, errors } = await portrait(t);
  const shots = await browser.evaluate(`[.44, .83, 5.34, 9.95, 13.85].map(t => {
    draw(t);
    return frameTrace.objects.filter(o => o.role === "guide").map(o => {
      const target = frameTrace.objects.find(v => v.key === o.host);
      return [o.host, o.corners, target.corners, o.alpha];
    });
  })`);
  assert.deepEqual(shots.map(s => s.map(g => g[0])), [["cover"], ["cover"], ["cta"], [], ["cover"]]);
  for (const [, actual, expected, alpha] of shots.flat()) {
    assert.deepEqual(actual, expected);
    assert.ok(alpha > .8);
  }
  assert.deepEqual(errors, []);
});

test("typography beat is one crisp, resting mark surrounded by clean stage paper", async t => {
  const { browser, errors } = await portrait(t);
  const shots = await browser.evaluate(`[2.95, 3.2, 3.3, 3.4].map(t => {
    draw(t);
    const visible = frameTrace.objects.filter(o => o.key !== "plate" && o.visible > .05);
    const src = document.querySelector("canvas"), dst = document.createElement("canvas");
    dst.width = src.width; dst.height = src.height;
    const c = dst.getContext("2d");
    c.drawImage(src, 0, 0);
    const a = c.getImageData(0, 0, dst.width, dst.height).data;
    let black = 0, outside = 0;
    for (let i = 0; i < a.length; i += 4) {
      const x = (i / 4) % dst.width, y = Math.floor(i / 4 / dst.width);
      if (Math.max(a[i], a[i + 1], a[i + 2]) < 24) black++;
      // Outside the mark, only the untouched stage paper of the corner pixel remains.
      if ((x < 100 || x > 980 || y < 740 || y > 1240) && [0, 1, 2].some(k => Math.abs(a[i + k] - a[k]) > 2)) outside++;
    }
    return { black, outside, keys: visible.map(o => o.key), y: visible[0].center[1] };
  })`);
  for (const shot of shots.slice(1)) {
    assert.deepEqual(shot.keys, ["wordmark"]);
    assert.ok(shot.black > 30000);
    assert.equal(shot.outside, 0);
  }
  // The mark opens out of the send button below centre, then rests.
  assert.ok(Math.abs(shots[0].y - shots[1].y) > 20);
  assert.deepEqual(shots[1], shots[3]);
  assert.deepEqual(errors, []);
});

test("the receipt stays in the toolbar and both paintings hold for over 1.2 seconds", async t => {
  const { browser, errors } = await portrait(t);
  const result = await browser.evaluate(`(() => {
    const canvas = document.querySelector("canvas");
    const grab = n => {
      draw(n / 60);
      return frameTrace.objects.filter(o => o.visible > .05);
    };
    const has = (objects, key) => objects.some(o => o.key === key && o.alpha === 1);
    const still = (first, last, key, label) => {
      if (last - first + 1 < 72) return false;
      const marks = [first, first + 18, first + 37, last - 18, last].map(n => {
        const objects = grab(n);
        return { artwork: has(objects, key), caption: has(objects, label),
          phone: has(objects, "phone"), image: canvas.toDataURL() };
      });
      return marks.every(m => m.artwork && m.caption && !m.phone && m.image === marks[0].image);
    };
    const site = (n, image) => {
      const objects = grab(n);
      const box = k => objects.find(o => o.key === k);
      const picture = box(image);
      return ["title", "subtitle", "cta", "cta/label"].flatMap(key => {
        const o = box(key);
        return [(o.center[0] - picture.center[0]) / picture.w,
          (o.center[1] - picture.center[1]) / picture.h, o.w / picture.w, o.h / picture.h];
      });
    };
    const expected = site(80, "painting");
    const actual = site(409, "canvas");
    const receipt = Array.from({ length: 18 }, (_, i) => i + 498).every(n => {
      const visible = grab(n);
      return ["saved", "toolbar", "export"].every(k => has(visible, k)) &&
        !has(visible, "export/label") && !has(visible, "cursor");
    });
    return { receipt, edit: has(grab(321), "canvas"),
      sameLayout: actual.every((v, i) => Math.abs(v - expected[i]) < 1e-6),
      // Exclude the shutter straddling each end of the dissolve at 650 and 690.
      first: still(576, 649, "exhibition", "work/0"),
      second: still(691, 764, "next", "work/1"),
      cuts: bridgePlan.bridges.filter(b => b.kind === "cut").map(b => b.atFrame) };
  })()`);
  assert.deepEqual(result, { receipt: true, edit: true, sameLayout: true, first: true, second: true,
    cuts: [540] });
  assert.deepEqual(errors, []);
});

test("dark plates can set wordmark paper, guide lines and handle fills independently", async t => {
  const { browser, errors } = await portrait(t);
  const colors = await browser.evaluate(`(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 500;
    canvas.height = 300;
    const c = canvas.getContext("2d");
    const s = OilVideo.stage(c, "#ffffff", null, 500, 300);
    s.typographyBeat("A", 1, { background: "#101112", color: "#ffffff", size: 80 });
    s.guide("inactive", { opacity: 0 });
    s.box(40, 40, 60, 50, "#888888", 0, { key: "frame" });
    s.guide("frame", { lineColor: "#00ff00", handleFill: "#ff0000" });
    const rgb = (x, y) => [...c.getImageData(x, y, 1, 1).data].slice(0, 3);
    return [rgb(5, 5), rgb(40, 40), rgb(40, 20)];
  })()`);
  assert.deepEqual(colors[0], [16, 17, 18]);
  assert.deepEqual(colors[1], [255, 0, 0]);
  assert.ok(colors[2][1] > 200 && colors[2][0] < 10);
  assert.deepEqual(errors, []);
});
