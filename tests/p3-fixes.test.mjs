import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { launch } from "../scripts/chrome.mjs";
import { synthMaster } from "../scripts/sound.mjs";
import { aurora, prism, repo, shared, optics, three } from "../scripts/engines.mjs";
import "../engine/motion.js";
import "../engine/kinetic-type.js";
import "../engine/stage.js";

function scratch(t, prefix = "oil-p3-") {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test("P1-6: segmented 10s RMS keeps early foley peak invariant when dense events are added at 250s", () => {
  const early = [{ type: "click", t: 10.0, gain: 1 }];
  const denseTail = Array.from({ length: 40 }, (_, i) => ({
    type: i % 2 ? "click" : "key",
    t: 250 + i * 0.08,
    gain: 4,
  }));
  const a = synthMaster({ duration: 300, events: early, masterGain: 1 });
  const b = synthMaster({ duration: 300, events: [...early, ...denseTail], masterGain: 1 });
  const start = 9 * 48000 * 2, end = 12 * 48000 * 2;
  let peakA = 0, peakB = 0, maxDiff = 0;
  for (let i = start; i < end; i++) {
    peakA = Math.max(peakA, Math.abs(a.pcm[i]));
    peakB = Math.max(peakB, Math.abs(b.pcm[i]));
    maxDiff = Math.max(maxDiff, Math.abs(a.pcm[i] - b.pcm[i]));
  }
  assert.ok(peakA > 0.1, `expected audible click at 10s, got ${peakA}`);
  assert.equal(maxDiff, 0, `tail events perturbed 10s audio by ${maxDiff}`);
  assert.equal(peakA, peakB);
  assert.ok(b.trim < 1, `expected local tail trim < 1, got ${b.trim}`);
  assert.equal(b.windowTrims[1], 1);
  assert.ok(b.windowTrims[25] < 1);
  let tailPeak = 0;
  for (let i = 250 * 48000 * 2; i < 256 * 48000 * 2; i++)
    tailPeak = Math.max(tailPeak, Math.abs(b.pcm[i]));
  assert.ok(tailPeak <= 0.861, `tail peak exceeded limiter: ${tailPeak}`);
});

test("P2-5: dark cardSlot ui.button defaults to accentOnDark with accessible text contrast", () => {
  const fills = [], labels = [];
  const matrix = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0, inverse() { return this; }, multiply() { return this; } };
  const ctx = {
    globalAlpha: 1, getTransform: () => matrix,
    measureText: str => ({ width: str.length * 16 }),
    fillText(str) { labels.push({ str, color: this.fillStyle }); },
    fill() { fills.push(this.fillStyle); },
    rect() {}, save() {}, restore() {}, translate() {}, scale() {}, clip() {},
    beginPath() {}, roundRect() {}, stroke() {}, moveTo() {}, lineTo() {},
  };
  const darkBrand = "#435a47";
  const s = OilVideo.stage(ctx, darkBrand, null, 1920, 1080, [], null, undefined, {
    ink: "#1c2420", background: "#faf8f1", darkSurface: "#17201a",
  });
  assert.notEqual(s.accentOnDark, darkBrand);
  s.cardSlot(40, 40, 600, 320, { dark: true }, (ui, r) => {
    ui.button(r.x, r.y, 240, 76, "部署");
  });
  assert.ok(fills.includes(s.accentOnDark), "button should use accentOnDark on dark cardSlot");
  assert.ok(!fills.includes(darkBrand), "button should not use unboosted dark accent on dark cardSlot");
  const btnLabel = labels.find(l => l.str === "部署");
  assert.equal(btnLabel.color, OilVideo.contrastInk(s.accentOnDark, "#1c2420"));
});

test("P0-1, P1-2, P1-7, P2-1, P2-2, P2-3: 3D visibility skip, preset palettes, continuous rail, masterGain & ratio guard", async t => {
  const dir = scratch(t, "oil-3d-p3-");
  const init = spawnSync(process.execPath, ["scripts/init.mjs", dir, "--style", "3d"], { encoding: "utf8" });
  assert.equal(init.status, 0, init.stderr);
  writeFileSync(join(dir, "film.js"), `
    const { mount, rail } = OilVideo.three;
    const preset = new URLSearchParams(location.search).get("preset") || "cobalt-lab";
    const accent = new URLSearchParams(location.search).get("accent") || undefined;
    window.testResults = { callsA: 0, callsB: 0, callsHud: 0 };
    // Verify invalid ratio guard
    let badRatioErr = "";
    try { mount({ ratio: "4:3", duration: 1, track: rail([[0,0,0,5]]), setup: () => () => {} }); }
    catch (e) { badRatioErr = e.message; }
    window.testResults.badRatioErr = badRatioErr;
    // Verify continuous rail vs stop rail velocity at midpoint t=1
    const keys = [[0, -30, 0, 5], [1, 0, 0, 5], [2, 30, 0, 5]];
    const stopRail = rail(keys);
    const contRail = rail(keys, { continuous: true });
    const catmullRail = rail(keys, { smooth: "catmull" });
    window.testResults.stopDelta = Math.abs(stopRail(1.01).yaw - stopRail(0.99).yaw);
    window.testResults.contDelta = Math.abs(contRail(1.01).yaw - contRail(0.99).yaw);
    window.testResults.catmullMatches = Math.abs(catmullRail(0.5).yaw - contRail(0.5).yaw) < 1e-9;

    mount({
      duration: 4, preset, accent,
      track: contRail,
      setup({ T, scene, canvasScreen, hud, palette }) {
        window.testResults.palette = palette;
        const screenA = canvasScreen({
          width: 2, pxW: 256, pxH: 128,
          draw(ui) {
            window.testResults.callsA++;
            window.testResults.willReadA = ui.ctx.getContextAttributes().willReadFrequently;
            ui.text("Hi", 10, 40, 24);
            window.testResults.defaultFont = ui.ctx.font;
          },
        });
        const groupB = new T.Group();
        scene.add(groupB);
        const screenB = canvasScreen({
          width: 2, pxW: 256, pxH: 128, parent: groupB,
          draw() { window.testResults.callsB++; },
        });
        const hudMesh = hud((ui) => {
          window.testResults.callsHud++;
          window.testResults.willReadHud = ui.ctx.getContextAttributes().willReadFrequently;
        });
        window.controls = { screenA, groupB, screenB, hudMesh };
        return t => {
          screenA.visible = t < 1 || t >= 3;
          groupB.visible = t < 2;
          hudMesh.visible = t < 1;
        };
      },
    });
  `);
  const errors = [];
  const browser = await launch(errors);
  t.after(browser.close);
  const palettes = new Map();
  for (const preset of ["obsidian-studio", "gallery-light", "cobalt-lab", "warm-atelier"]) {
    await browser.call("Page.navigate", { url: new URL("file://" + join(dir, "index.html") + "?render=1&preset=" + preset).href });
    for (let i = 0; i < 120 && !await browser.evaluate("!!window.assetsReady"); i++) await wait(50);
    const res = await browser.evaluate(`assetsReady.then(() => {
      // Frame 0 already drew once in assetsReady
      const after0 = { ...testResults };
      draw(1.5); // screenA hidden, groupB visible, hud hidden
      const after15 = { ...testResults };
      draw(2.5); // screenA hidden, groupB hidden (ancestor), hud hidden
      const after25 = { ...testResults };
      draw(3.5); // screenA visible again, groupB hidden, hud hidden
      const after35 = { ...testResults };
      return { after0, after15, after25, after35, audio: exportAudioPlan() };
    })`);
    assert.match(res.after0.badRatioErr, /invalid ratio/);
    assert.ok(res.after0.stopDelta < 1e-4, "stop rail should decelerate at keyframe");
    assert.ok(res.after0.contDelta > 0.005, "continuous rail should keep moving through keyframe");
    assert.equal(res.after0.catmullMatches, true);
    assert.equal(res.after0.willReadA, false);
    assert.equal(res.after0.willReadHud, false);
    assert.equal(res.after0.callsA, 1);
    assert.equal(res.after0.callsB, 1);
    assert.equal(res.after0.callsHud, 1);
    // At t=1.5: only B is visible
    assert.equal(res.after15.callsA, 1);
    assert.equal(res.after15.callsB, 2);
    assert.equal(res.after15.callsHud, 1);
    // At t=2.5: all hidden (B via parent group)
    assert.equal(res.after25.callsA, 1);
    assert.equal(res.after25.callsB, 2);
    assert.equal(res.after25.callsHud, 1);
    // At t=3.5: A visible again
    assert.equal(res.after35.callsA, 2);
    assert.equal(res.after35.callsB, 2);
    assert.equal(res.after35.callsHud, 1);
    assert.equal(res.audio.masterGain, 0.3);
    assert.equal(res.audio.mixedGain, 0.85);
    palettes.set(preset, res.after0.palette);
  }
  assert.equal(new Set([...palettes.values()].map(p => p.base)).size, 4, "each preset has a distinct base");
  assert.equal(new Set([...palettes.values()].map(p => p.accent)).size, 4, "each preset has a distinct accent");
  // Verify accent override
  await browser.call("Page.navigate", { url: new URL("file://" + join(dir, "index.html") + "?render=1&preset=warm-atelier&accent=%2312ab34").href });
  for (let i = 0; i < 120 && !await browser.evaluate("!!window.assetsReady"); i++) await wait(50);
  const override = await browser.evaluate("assetsReady.then(() => testResults.palette)");
  assert.equal(override.accent, "#12ab34");
  assert.equal(override.base, palettes.get("warm-atelier").base);
  assert.deepEqual(errors, []);
});

test("P0-1, P1-10, P2-4: Aurora slotTexture reuses canvas by key+size, supports palette override and adaptive width", async t => {
  const errors = [], browser = await launch(errors);
  t.after(browser.close);
  for (const [root, keys] of [[repo, shared], [aurora, optics]])
    for (const key of keys)
      await browser.evaluate(readFileSync(join(root, "engine", key + ".js"), "utf8") + "\ntrue");
  const res = await browser.evaluate(`(() => {
    const canvas = Object.assign(document.createElement("canvas"), { width: 1920, height: 1080 });
    const ctx = canvas.getContext("2d");
    const s = OilVideo.stage(ctx);
    const seen = [];
    let defaultW = 0, gotPalette = null;
    for (let i = 0; i < 4; i++) {
      s.glassSlot({
        key: "reused-card",
        palette: { surface: "#241812ee", white: "#fff6ea", accent: "#ff8833" },
        slot(ui, r) {
          seen.push(ui.ctx.canvas);
          defaultW = r.w;
          gotPalette = ui.palette;
          ui.text("Frame " + i, { x: 40, y: 60 });
        },
      });
    }
    return {
      sameCanvas: seen.every(c => c === seen[0]),
      willRead: seen[0].getContext("2d").getContextAttributes().willReadFrequently,
      defaultW,
      palette: gotPalette,
    };
  })()`);
  assert.deepEqual(errors, []);
  assert.equal(res.sameCanvas, true, "slotTexture must reuse the same offscreen canvas");
  assert.equal(res.willRead, false, "non-readback context should not force willReadFrequently");
  assert.equal(res.defaultW, Math.min(0.84 * 1920, 1.35 * 1080));
  assert.equal(res.palette.accent, "#ff8833");
  assert.equal(res.palette.white, "#fff6ea");
});

test("P1-1, P1-3, P1-5, P2-6: Prism text opts, themed studio/prompt, long prompt floor, and hex guard", async t => {
  const errors = [], browser = await launch(errors);
  t.after(browser.close);
  for (const key of ["motion", "timeline", "studio", "stage", "prism"])
    await browser.evaluate(readFileSync(join(key === "prism" ? prism : repo, "engine", key + ".js"), "utf8"));
  const res = await browser.evaluate(`(() => {
    const p = OilVideo.prism;
    const c = new OffscreenCanvas(600, 300).getContext("2d", { willReadFrequently: true });
    let badWarmErr = "", badAccentErr = "";
    try { p.studio(c, 600, 300, { warm: "#abc" }); } catch (e) { badWarmErr = e.message; }
    try { p.prompt(c, { x: 20, y: 20, w: 400, h: 60, label: "hi", count: 2, accent: "rgb(1,2,3)" }); }
    catch (e) { badAccentErr = e.message; }
    const customTheme = {
      paper: "#12131a",
      glows: [[.2, .2, "#ff6622"]],
      rim: ["#ff6622", "#33aaff"],
      promptBg: "#181a24",
      promptText: "#f5f7ff",
      accent: "#ff6622",
      serif: 'Georgia, serif',
      sans: '"PingFang SC", sans-serif',
    };
    p.studio(c, 600, 300, customTheme);
    p.prompt(c, {
      x: 20, y: 180, w: 560, h: 72,
      label: "这是一段非常非常长的测试字幕，用来验证提示框在超过三十个字时不会把字缩成蚂蚁并能自动折行显示完整语义",
      count: 42, theme: customTheme,
    });
    const promptCenter = [...c.getImageData(300, 216, 1, 1).data];
    p.cardSlot(c, { x: 20, y: 20, w: 560, h: 140 }, { theme: customTheme, shadow: 0 }, (ui, r) => {
      ui.title("标题居中", r.w / 2, 56, 36, { weight: 700, align: "center", maxWidth: 260 });
      ui.body("右侧说明文本超出时限制宽度", r.w - 24, 108, 22, "#334455", { align: "right", maxWidth: 220 });
    });
    return { badWarmErr, badAccentErr, promptCenter };
  })()`);
  assert.deepEqual(errors, []);
  assert.match(res.badWarmErr, /6-digit #RRGGBB hex/);
  assert.match(res.badAccentErr, /6-digit #RRGGBB hex/);
  // Verify dark promptBg (#181a24) took effect instead of hardcoded white
  assert.ok(res.promptCenter[0] < 80 && res.promptCenter[1] < 80, `expected dark promptBg, got ${res.promptCenter}`);
});

test("P1-8: render.mjs --sheet --range a..b generates a 16-tile segmented contact sheet", t => {
  const dir = scratch(t, "oil-sheet-range-");
  writeFileSync(join(dir, "index.html"), `<link rel="icon" href="data:,"><canvas width="1920" height="1080"></canvas><script>
    window.duration = 12;
    window.scaleTrack = () => 1;
    window.exportAudioPlan = () => ({ duration: 12, events: [] });
    const ctx = document.querySelector("canvas").getContext("2d");
    window.draw = t => {
      ctx.fillStyle = "#101420"; ctx.fillRect(0, 0, 1920, 1080);
      ctx.fillStyle = "#00C4FF"; ctx.fillRect(100 + t * 80, 200, 300, 300);
    };
  </script>`);
  const out = join(dir, "seg.jpg"), rep = join(dir, "seg.json");
  const okRun = spawnSync(process.execPath, [
    "scripts/render.mjs", dir, "--sheet", "--range", "4..10", "--out", out, "--report", rep,
  ], { encoding: "utf8" });
  assert.equal(okRun.status, 0, okRun.stdout + okRun.stderr);
  const check = JSON.parse(readFileSync(rep, "utf8"));
  assert.equal(check.ok, true);
  assert.deepEqual(check.range, [4, 10]);
  assert.equal(check.frames.length, 16);
  assert.ok(check.frames.every(f => f.t > 4 && f.t < 10));
  assert.ok(Math.abs(check.frames[0].t - (4 + 6 / 32)) < 1e-6);
  assert.ok(Math.abs(check.frames[15].t - (10 - 6 / 32)) < 1e-6);
  // Out-of-bounds range must fail clearly
  const badRun = spawnSync(process.execPath, [
    "scripts/render.mjs", dir, "--sheet", "--range", "14..20", "--out", join(dir, "bad.jpg"), "--report", join(dir, "bad.json"),
  ], { encoding: "utf8" });
  assert.equal(badRun.status, 1);
  assert.match(readFileSync(join(dir, "bad.json"), "utf8"), /exceeds duration/);
});

test("P1-9 & P1-5: init.mjs maps supported brand colors, rejects unsupported ones, and handles long SRT across styles", t => {
  const dir = scratch(t, "oil-init-p3-");
  const srt = join(dir, "long.srt");
  const longText = "这是一段超过十二个字的完整字幕测试文本";
  writeFileSync(srt, Array.from({ length: 6 }, (_, i) =>
    `${i + 1}\n00:00:0${i},000 --> 00:00:0${i + 1},000\n${i === 0 ? longText : "镜头说明" + (i + 1)}\n`
  ).join("\n"));

  // Reject unsupported flags instead of silently dropping
  for (const [style, flag] of [["aurora", "--darkSurface"], ["prism", "--darkSurface"], ["prism", "--onAccent"], ["3d", "--onAccent"]]) {
    const bad = spawnSync(process.execPath, [
      "scripts/init.mjs", join(dir, "bad-" + style + flag), "--style", style, flag, "#112233",
    ], { encoding: "utf8" });
    assert.equal(bad.status, 1, `expected ${style} ${flag} to fail`);
    assert.match(bad.stderr, /does not support/);
  }

  // Supported mappings + long SRT fast-sheet render across aurora, prism, 3d
  for (const [style, extra, expectedPattern] of [
    ["aurora", ["--background", "#080912", "--ink", "#101420"], /background = "#080912"[\s\S]*slotPalette = \{"ink":"#101420"\}/],
    ["prism", ["--background", "#f4efe6", "--ink", "#221c2c"], /themeOverrides = \{"paper":"#f4efe6","ink":"#221c2c"\}/],
    ["3d", ["--background", "#101420", "--darkSurface", "#1b2234", "--ink", "#eef4ff"], /palette = \{"base":"#101420","panel":"#1b2234","ink":"#eef4ff"\}/],
  ]) {
    const proj = join(dir, "proj-" + style);
    const init = spawnSync(process.execPath, [
      "scripts/init.mjs", proj, "--style", style, "--srt", srt, "--accent", "#E06D3B", ...extra,
    ], { encoding: "utf8" });
    assert.equal(init.status, 0, `${style} init failed: ${init.stderr}`);
    const film = readFileSync(join(proj, "film.js"), "utf8");
    assert.match(film, expectedPattern);
    const render = spawnSync(process.execPath, [
      "scripts/render.mjs", proj, "--sheet", "--fast-sheet",
      "--out", join(dir, style + ".jpg"), "--report", join(dir, style + ".json"),
    ], { encoding: "utf8" });
    assert.equal(render.status, 0, `${style} render failed: ${render.stdout + render.stderr}`);
    const check = JSON.parse(readFileSync(join(dir, style + ".json"), "utf8"));
    assert.equal(check.ok, true);
    assert.equal(check.frames.length, 16);
  }
});

test("P2-7: chrome.mjs validates OIL_VIDEO_CDP_TIMEOUT_MS", async () => {
  const prev = process.env.OIL_VIDEO_CDP_TIMEOUT_MS;
  process.env.OIL_VIDEO_CDP_TIMEOUT_MS = "not-a-number";
  try {
    await assert.rejects(() => launch([]), /invalid OIL_VIDEO_CDP_TIMEOUT_MS/);
  } finally {
    if (prev == null) delete process.env.OIL_VIDEO_CDP_TIMEOUT_MS;
    else process.env.OIL_VIDEO_CDP_TIMEOUT_MS = prev;
  }
});
