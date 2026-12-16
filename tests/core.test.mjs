import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { launch } from "../scripts/chrome.mjs";
import { loudnessReview } from "../scripts/sfx-audit.mjs";
import "../engine/motion.js";
import "../engine/timeline.js";
import "../engine/camera.js";
import "../engine/stage.js";

test("worldSpace keeps camera, cursor, click, curved drag and selection in one frame", () => {
  const tl = OilVideo.timeline(5), expected = OilVideo.timeline(5);
  const frame = OilVideo.worldSpace({ x: 2000, y: -100 }, tl);
  const anchor = { x: 15, y: 24 };
  const drag = { start: 2, end: 3, anchor };
  frame.focus(0, { x: 100, y: 250 }).focus(.5, { zoom: 1.2 })
    .cursor([{ t: 0, x: 100, y: 250 }, { t: .5, x: 200, y: 300, cx: 120, cy: 245 }])
    .click(1, 210, 295, { bump: false })
    .drag("card", { ...drag, from: { x: 30, y: 240 }, to: { x: 320, y: 470 }, control: { x: 313, y: 248 } });
  expected.focus(0, { x: 2100, y: 150 }).focus(.5, { zoom: 1.2 })
    .cursor([{ t: 0, x: 2100, y: 150 }, { t: .5, x: 2200, y: 200, cx: 2120, cy: 145 }])
    .click(1, 2210, 195, { bump: false })
    .drag("card", { ...drag, from: { x: 2030, y: 140 }, to: { x: 2320, y: 370 }, control: { x: 2313, y: 148 } });
  for (const time of [3, 1.05, 0, 2.4, .22, 2]) {
    assert.deepEqual(tl.camera(time), expected.camera(time));
    assert.deepEqual(tl.at(time), expected.at(time));
    const pose = tl.at(time).drag("card");
    assert.deepEqual(frame.localDrag(pose), { ...pose, x: pose.x - 2000, y: pose.y + 100 });
  }
  assert.deepEqual(tl.exportAudioPlan(), expected.exportAudioPlan());
  const state = tl.selectText("line", { start: 3.5, end: 4 }).at(3.7);
  frame.lock(state.selection("line"), 42, 300);
  assert.deepEqual([state.cursor.x, state.cursor.y], [2042, 200]);
  assert.throws(() => OilVideo.worldSpace({ x: NaN, y: 0 }, tl), RangeError);
});

test("cardSlot paints themed chrome, dots and guides, clips content and restores world translation", async t => {
  const errors = [], browser = await launch(errors);
  t.after(browser.close);
  for (const lib of ["motion", "stage"]) await browser.evaluate(readFileSync("engine/" + lib + ".js", "utf8"));
  const result = await browser.evaluate(`(() => {
    const canvas = Object.assign(document.createElement("canvas"), {width: 800, height: 600});
    const c = canvas.getContext("2d", {willReadFrequently:true}), s = OilVideo.stage(c);
    const rgb = (x,y) => Array.from(c.getImageData(x,y,1,1).data).slice(0,3);
    const frame = OilVideo.worldSpace({x:80,y:20});
    let slot;
    const {rect, ui} = frame.draw(c, () => s.cardSlot(20,30,500,300,
      {dark:true,title:"Input",guide:true,dots:true,key:"card"}, (ui, r) => {
        slot = r;
        ui.box(-500,-500,2000,2000,ui.accent);
        ui.text("Text", r.x+10, r.y+35);
        c.translate(10,15);
      }));
    const white = s.cardSlot(100,400,300,160,{padding:10});
    try { frame.draw(c, () => s.cardSlot(550,0,200,160,{}, () => {throw Error("stop")})) }
    catch (e) { if(e.message !== "stop") throw e }
    return {rect, same:slot===rect, fg:ui.foreground, fill:ui.surface, defaultRect:white.rect,
      light:white.ui.surface, reset:c.getTransform().isIdentity, inside:rgb(400,250),
      outside:rgb(119,220), dot:rgb(122,232), title:rgb(140,93), guide:rgb(100,210),
      accent:ui.accent};
  })()`);
  assert.deepEqual(errors, []);
  assert.deepEqual(result.rect, { x: 52, y: 148, w: 436, h: 150 });
  assert.deepEqual(result.defaultRect, { x: 110, y: 410, w: 280, h: 140 });
  assert.ok(result.same && result.reset);
  assert.equal(result.fg, result.light);
  assert.equal(result.fill, "#15171a");
  assert.deepEqual(result.inside, result.accent.slice(1).match(/../g).map(n => parseInt(n, 16)));
  assert.deepEqual(result.title, result.inside);
  assert.ok(result.outside[2] < 60 && result.dot[2] > result.outside[2]);
  assert.ok(result.guide[2] > 200);
});

function movie(t) {
  const dir = mkdtempSync(join(tmpdir(), "oil-core-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  function run(patch, args, name, report = "check.json", status = 0) {
    writeFileSync(join(dir, "index.html"), `<link rel="icon" href="data:,"><canvas width="1920" height="1080"></canvas><script>
      window.duration=.2
      window.scaleTrack=()=>1
      window.exportAudioPlan=()=>({duration,events:[]})
      const ctx=document.querySelector("canvas").getContext("2d")
      let calls=0
      window.draw=(t,issues)=>{
        ctx.fillStyle="white";ctx.fillRect(0,0,1920,1080)
        ctx.fillStyle="#00C4FF";ctx.fillRect(100+t*10,100,300,300)
        issues?.add("note: draw "+(++calls))
      }
      ${patch}
    </script>`);
    const cmd = ["scripts/render.mjs", dir, ...args, "--out", join(dir, name)];
    if (report !== "check.json") cmd.push("--report", join(dir, report));
    const result = spawnSync(process.execPath, cmd, { encoding: "utf8", timeout: 90000 });
    assert.equal(result.status, status, result.stdout + result.stderr);
    return JSON.parse(readFileSync(join(dir, report)));
  }
  return { dir, run };
}

test("sheetTimes count, fast-sheet draws exactly 16 and custom strip reports coexist", t => {
  const { dir, run } = movie(t);
  const invalid = run("window.sheetTimes=[0,.1]", ["--sheet"], "grid.jpg", "check.json", 1);
  assert.match(invalid.errors.join(), /window.sheetTimes.*got 2.*expected 16/);
  const preview = run(`duration=22;window.auditFraming=window.exportAudioPlan=()=>{throw Error("full audit")}`,
    ["--sheet", "--fast-sheet"], "fast.jpg", "reports/fast.json");
  assert.equal(preview.frames.length, 16);
  assert.equal(preview.notes.length, 16);
  assert.equal(preview.fastSheet, true);
  assert.equal(preview.art, null);
  const full = run("", ["--sheet"], "full.jpg", "reports/full.json");
  assert.equal(full.notes.length, 16 + 2 + 6);
  assert.ok(full.art.motion);
  for (const i of [1, 2])
    run("", ["--strip", "--range", "0..0." + i], i + ".jpg", i + ".json");
  for (const i of [1, 2])
    assert.equal(JSON.parse(readFileSync(join(dir, i + ".json"))).frames.length, i * 6);
  assert.deepEqual(JSON.parse(readFileSync(join(dir, "check.json"))), invalid);
});

test("AAC round trip audits silence, procedural foley and music without sampled cues", t => {
  const { run } = movie(t);
  for (const kind of ["silence", "foley", "music"]) {
    const patch = kind === "silence" ? "" : kind === "foley"
      ? 'duration=.6;exportAudioPlan=()=>({duration,events:[{type:"click",t:.1}]})'
      : 'duration=3;exportAudioPlan=()=>({duration,bgm:"clean-pluck",events:[]})';
    const check = run(patch, ["--export", "--fps", "10"], kind + ".mp4");
    const { sync, encoded } = check.audio;
    assert.equal(check.sfx.count, 0);
    assert.deepEqual([sync.channels, sync.sampleRate, sync.duration, sync.masterDuration],
      [2, 48000, check.duration, check.duration]);
    assert.ok(sync.delay.ok && sync.padding >= 0 && sync.padding < 2048);
    assert.equal(sync.signal.samples, check.duration * 48000);
    assert.ok(Number.isFinite(sync.signal.monoDb) && Number.isFinite(sync.masterSignal.monoDb));
    assert.equal(encoded.normalization_type, check.audio.normalization.mode);
    if (kind === "silence") assert.equal(sync.delay.silent, true);
    else assert.ok(sync.delay.correlation > .6 && sync.signal.monoDb > -100);
    if (kind === "music") assert.equal(encoded.deviationLU, Number((encoded.lufs + 16).toFixed(2)));
    else assert.equal(encoded.deviationLU, undefined);
  }
});

test("loudness notes use encoded LUFS only for sustained music or voice", () => {
  const review = (tracks, lufs, duration = 3, mode = "linear") =>
    loudnessReview({ tracks, normalization: { mode }, encoded: { lufs } }, duration);
  for (const tracks of [{ music: true }, { voice: true }]) {
    for (const value of [-16.5, -15.5]) assert.equal(review(tracks, value).note, undefined);
    assert.match(review(tracks, -16.6).note, /-16 ± 0.5 LUFS/);
    assert.match(review(tracks, -15.4).note, /linear/);
    assert.equal(review(tracks, -22, 2).note, undefined);
    assert.equal(review(tracks, -70, 10, "short-or-silent").note, undefined);
  }
  assert.equal(review({ foley: true }, -24, 20, "linear-peak").note, undefined);
});
