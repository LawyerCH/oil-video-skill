import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { launch } from "../scripts/chrome.mjs";
import { mixAudio, measureAudio } from "../scripts/music.mjs";
import { synthMaster } from "../scripts/sound.mjs";
import { aurora, prism, repo, shared, optics } from "../scripts/engines.mjs";

function scratch(t, prefix = "oil-p5-") {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test("P1-1: Aurora ui.text derives default width by align and emits compressed text warnings", async t => {
  const errors = [], browser = await launch(errors);
  t.after(browser.close);
  for (const [root, keys] of [[repo, shared], [aurora, optics]]) {
    for (const key of keys) {
      await browser.evaluate(readFileSync(join(root, "engine", key + ".js"), "utf8") + "\ntrue");
    }
  }
  const res = await browser.evaluate(`(() => {
    const canvas = Object.assign(document.createElement("canvas"), { width: 1080, height: 1920 });
    const ctx = canvas.getContext("2d");
    const cleanIssues = new Set();
    const sClean = OilVideo.stage(ctx, { issues: cleanIssues });
    let rightMeasured = 0, centerMeasured = 0, leftMeasured = 0;
    sClean.glassSlot({
      key: "p1-1-clean", w: 720, h: 420,
      slot(ui, r) {
        rightMeasured = ui.text("SCA 91.5 · 科契尔", { x: r.w - 32, y: 80, align: "right" });
        centerMeasured = ui.text("五节点闭环自治研发工作流总览", { x: r.w / 2, y: 180, align: "center" });
        leftMeasured = ui.text("状态正常", { x: 32, y: 280, align: "left" });
      },
    });

    const squeezedIssues = new Set();
    const sSqueezed = OilVideo.stage(ctx, { issues: squeezedIssues });
    sSqueezed.glassSlot({
      key: "p1-1-squeezed", w: 720, h: 420,
      slot(ui, r) {
        ui.text("这是一段故意非常长用来触发压缩文字告警的测试标签内容", {
          x: 32, y: 120, width: 120, align: "left",
        });
      },
    });

    return {
      rightMeasured,
      centerMeasured,
      leftMeasured,
      cleanWarnings: [...cleanIssues],
      squeezedWarnings: [...sSqueezed ? squeezedIssues : []],
    };
  })()`);
  assert.deepEqual(errors, []);
  // Right-aligned text at x = w - 32 must NOT be squished to 32px
  assert.ok(res.rightMeasured > 120, `expected unclipped right text width > 120, got ${res.rightMeasured}`);
  // Centered text must NOT be clipped to half the card
  assert.ok(res.centerMeasured > 300, `expected unclipped center text width > 300, got ${res.centerMeasured}`);
  assert.ok(res.leftMeasured > 60);
  assert.deepEqual(res.cleanWarnings, []);
  assert.ok(
    res.squeezedWarnings.some(w => w.startsWith("compressed text:")),
    `expected compressed text warning, got ${JSON.stringify(res.squeezedWarnings)}`,
  );
  // Must NOT have "note: " prefix so --strict treats it as a real warning
  assert.ok(res.squeezedWarnings.every(w => !w.startsWith("note: ")));
});

test("P1-2: scripts/music.mjs uses -nostdin, timeout guard, and temp-file pure normalization to -11 dBTP", t => {
  const src = readFileSync("scripts/music.mjs", "utf8");
  assert.match(src, /"-nostdin"/);
  assert.match(src, /timeout:\s*120_000/);
  assert.match(src, /killSignal:\s*"SIGKILL"/);
  assert.match(src, /mkdtempSync/);
  assert.match(src, /input\.f32/);

  const dir = scratch(t, "oil-p5-music-");
  const out = join(dir, "pure.wav");
  const plan = {
    duration: 4,
    events: [
      { type: "click", t: 0.4, gain: 0.9 },
      { type: "tone", t: 1.1, freq: 523.25, gain: 0.8 },
      { type: "bump", t: 2.2, gain: 0.85 },
      { type: "sheen", t: 3.0, gain: 0.7 },
    ],
  };
  const { pcm } = synthMaster({ ...plan, masterGain: 0.3 });
  const beforeTmp = new Set(readdirSync(tmpdir()).filter(n => n.startsWith("oil-audio-pure-")));
  const mixed = mixAudio({ plan, effects: pcm, out });
  const afterTmp = new Set(readdirSync(tmpdir()).filter(n => n.startsWith("oil-audio-pure-")));

  assert.equal(mixed.normalization.mode, "linear-peak");
  assert.ok(Number.isFinite(mixed.normalization.truePeak));
  assert.ok(Math.abs(mixed.master.truePeak - (-11)) < 0.2,
    `expected pure foley truePeak near -11 dBTP, got ${mixed.master.truePeak}`);
  const measured = measureAudio(out);
  assert.ok(Math.abs(measured.truePeak - mixed.master.truePeak) < 0.05);
  // Verify temporary oil-audio-pure-* directory was cleaned up
  for (const name of afterTmp) {
    assert.ok(beforeTmp.has(name), `leaked temp dir: ${name}`);
  }
});

test("P1-3: Prism cardFan clamps side cards inside 9:16 frame and reports bounds to stage checker", async t => {
  const errors = [], browser = await launch(errors);
  t.after(browser.close);
  for (const key of ["motion", "timeline", "studio", "stage", "prism"]) {
    await browser.evaluate(readFileSync(join(key === "prism" ? prism : repo, "engine", key + ".js"), "utf8"));
  }
  const res = await browser.evaluate(`(() => {
    const p = OilVideo.prism;
    const W = 1080, H = 1920;
    const c = new OffscreenCanvas(W, H).getContext("2d", { willReadFrequently: true });
    const bg = "#faf6ee";
    const fillCard = color => (ui, r) => {
      ui.c.fillStyle = color;
      ui.c.fillRect(0, 0, r.w, r.h);
    };
    const warningsClamped = new Set();
    const sClamped = OilVideo.stage(c, "#c2591a", {
      width: W, height: H, warn: m => warningsClamped.add(m),
    }, W, H);
    c.fillStyle = bg;
    c.fillRect(0, 0, W, H);
    const fanRect = { x: (W - 580) / 2, y: 420, w: 580, h: 760, radius: 30 };
    p.cardFan(c, fanRect, [fillCard("#cc2222"), fillCard("#22aa44"), fillCard("#2244cc")], 1, {
      shadow: 0, spread: 0.42, angle: 0.082, lag: 0.22,
    });
    const img = c.getImageData(0, 0, W, H).data;
    // Scan left 30px and right 30px margins (3% of 1080 is 32.4px) across card height
    let leftIntrusion = false, rightIntrusion = false, leftVisible = false, rightVisible = false;
    for (let y = 380; y < 1300; y += 2) {
      for (let x = 0; x < 30; x++) {
        const i = (y * W + x) * 4;
        if (img[i] !== 250 || img[i + 1] !== 246 || img[i + 2] !== 238) leftIntrusion = true;
      }
      for (let x = W - 30; x < W; x++) {
        const i = (y * W + x) * 4;
        if (img[i] !== 250 || img[i + 1] !== 246 || img[i + 2] !== 238) rightIntrusion = true;
      }
      // Side cards should still visibly protrude inside [36..240] and [840..1044]
      const li = (y * W + 120) * 4;
      if (img[li] > 180 && img[li + 1] < 80) leftVisible = true;
      const ri = (y * W + (W - 120)) * 4;
      if (img[ri + 2] > 180 && img[ri] < 80) rightVisible = true;
    }

    // Disabling clampMargin must trigger out-of-bounds warning from stage bounds checker
    const warningsUnclamped = new Set();
    OilVideo.stage(c, "#c2591a", {
      width: W, height: H, warn: m => warningsUnclamped.add(m),
    }, W, H);
    p.cardFan(c, fanRect, [fillCard("#cc2222"), fillCard("#22aa44"), fillCard("#2244cc")], 1, {
      shadow: 0, spread: 0.42, angle: 0.082, lag: 0.22, clampMargin: false,
    });

    // 16:9 folio geometry stays spacious and zero-warning
    const cWide = new OffscreenCanvas(1920, 1080).getContext("2d", { willReadFrequently: true });
    const warningsWide = new Set();
    OilVideo.stage(cWide, "#6253ab", {
      width: 1920, height: 1080, warn: m => warningsWide.add(m),
    }, 1920, 1080);
    const wideRect = { x: (1920 - 993.6) / 2, y: 540 - 993.6 * 7 / 24, w: 993.6, h: 993.6 * 7 / 12, radius: 40 };
    p.cardFan(cWide, wideRect, [fillCard("#cc2222"), fillCard("#22aa44"), fillCard("#2244cc")], 1, {
      shadow: 0, spread: 0.39, angle: 0.08,
    });

    return {
      leftIntrusion, rightIntrusion, leftVisible, rightVisible,
      warningsClamped: [...warningsClamped],
      warningsUnclamped: [...warningsUnclamped],
      warningsWide: [...warningsWide],
    };
  })()`);
  assert.deepEqual(errors, []);
  assert.equal(res.leftIntrusion, false, "left side card intruded into 3% safe margin");
  assert.equal(res.rightIntrusion, false, "right side card intruded into 3% safe margin");
  assert.equal(res.leftVisible, true, "left side card should remain clearly visible");
  assert.equal(res.rightVisible, true, "right side card should remain clearly visible");
  assert.deepEqual(res.warningsClamped, []);
  assert.ok(
    res.warningsUnclamped.some(w => w.includes("out of bounds") && w.includes("cardFan")),
    `expected cardFan out-of-bounds warning when unclamped, got ${JSON.stringify(res.warningsUnclamped)}`,
  );
  assert.deepEqual(res.warningsWide, []);
});

test("P1-7: 3D canvasScreen renders an anodized industrial backplate following studio palette", async t => {
  const dir = scratch(t, "oil-p5-3d-");
  const init = spawnSync(process.execPath, ["scripts/init.mjs", dir, "--style", "3d"], { encoding: "utf8" });
  assert.equal(init.status, 0, init.stderr);
  writeFileSync(join(dir, "film.js"), `
    const preset = new URLSearchParams(location.search).get("preset") || "cobalt-lab";
    OilVideo.three.mount({
      duration: 1, preset,
      // Camera positioned behind the screen (yaw = 180 deg) looking straight at the backplate
      track: OilVideo.three.rail([[0, 180, 0, 4.2]]),
      setup({ canvasScreen, palette }) {
        const scr = canvasScreen({
          width: 3, pxW: 600, pxH: 360,
          draw({ rect }, w, h) { rect(0, 0, w, h, "#ffffff"); },
        });
        const back = scr.children.find(ch => ch.name === "canvasScreenBackplate");
        window.backInfo = {
          firstChildHasMap: !!scr.children[0]?.material?.map,
          hasBackplate: !!back,
          backBase: back?.userData?.base,
          backAccent: back?.userData?.accent,
          emissiveHex: back ? "#" + back.material.emissive.getHexString() : null,
          paletteBase: palette.base,
          paletteAccent: palette.accent,
        };
        return () => {};
      },
    });
  `);
  const errors = [], browser = await launch(errors);
  t.after(browser.close);
  const reads = {};
  for (const preset of ["cobalt-lab", "warm-atelier"]) {
    const url = new URL("file://" + join(dir, "index.html") + "?render=1&ratio=1:1&preset=" + preset).href;
    await browser.call("Page.navigate", { url });
    for (let i = 0; i < 120 && !await browser.evaluate("window.backInfo?.paletteAccent"); i++) await wait(50);
    reads[preset] = await browser.evaluate(`assetsReady.then(() => {
      draw(0);
      const canvas = document.querySelector("canvas"), gl = canvas.getContext("webgl2");
      const { width, height } = canvas;
      const px = new Uint8Array(width * height * 4);
      gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, px);
      // Sample backplate interior: dark shell + bright accent bar / emblem ring
      let maxChroma = 0, sumR = 0, sumG = 0, sumB = 0, n = 0;
      let peakAccent = [0, 0, 0];
      for (let y = Math.floor(height * 0.3); y < Math.floor(height * 0.7); y += 2) {
        for (let x = Math.floor(width * 0.25); x < Math.floor(width * 0.75); x += 2) {
          const i = (y * width + x) * 4;
          const r = px[i], g = px[i + 1], b = px[i + 2];
          sumR += r; sumG += g; sumB += b; n++;
          const chroma = Math.max(r, g, b) - Math.min(r, g, b);
          if (chroma > maxChroma) { maxChroma = chroma; peakAccent = [r, g, b]; }
        }
      }
      return {
        info: backInfo,
        avg: [sumR / n, sumG / n, sumB / n],
        maxChroma,
        peakAccent,
      };
    })`);
  }
  assert.deepEqual(errors, []);
  for (const preset of ["cobalt-lab", "warm-atelier"]) {
    const { info, avg, maxChroma } = reads[preset];
    assert.equal(info.firstChildHasMap, true, "frame.children[0] must remain front face");
    assert.equal(info.hasBackplate, true, "canvasScreenBackplate mesh missing");
    assert.equal(info.backBase, info.paletteBase);
    assert.equal(info.backAccent, info.paletteAccent);
    assert.equal(info.emissiveHex.toLowerCase(), info.paletteAccent.toLowerCase());
    // Must not be plain flat bright gray (0xadb7c9 ~ rgb 173,183,201)
    assert.ok((avg[0] + avg[1] + avg[2]) / 3 < 115, `${preset} backplate average too bright/gray: ${avg}`);
    assert.ok(maxChroma > 30, `${preset} backplate should show studio accent light/mark, maxChroma=${maxChroma}`);
  }
  // Verify accent hue follows studio preset: warm-atelier is warm (R > B), cobalt-lab is cool cyan (G,B > R)
  assert.ok(reads["warm-atelier"].peakAccent[0] > reads["warm-atelier"].peakAccent[2],
    `warm-atelier accent peak should have R > B, got ${reads["warm-atelier"].peakAccent}`);
  assert.ok(reads["cobalt-lab"].peakAccent[1] > reads["cobalt-lab"].peakAccent[0],
    `cobalt-lab accent peak should have G > R, got ${reads["cobalt-lab"].peakAccent}`);
});
