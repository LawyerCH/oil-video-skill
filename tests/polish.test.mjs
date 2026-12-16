import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { validate } from "../scripts/sound.mjs";
import { launch } from "../scripts/chrome.mjs";
import { aurora } from "../scripts/engines.mjs";
import "../engine/motion.js";
import "../engine/trace.js";
import "../engine/studio.js";
import "../engine/timeline.js";
import "../engine/stage.js";
import "../skills/oil-video-aurora/engine/choreography.js";

const O = OilVideo;
function context(scale = 1) {
  const matrix = { a: scale, b: 0, c: 0, d: scale, e: 0, f: 0,
    inverse() { return this; }, multiply(m) { return m; } };
  const lines = [], fills = [], labels = [], clips = [];
  return {
    globalAlpha: 1, lines, fills, labels, clips, getTransform: () => matrix,
    setLineDash(dash) { this.dash = dash; },
    moveTo(x, y) { this.from = [x, y]; },
    lineTo(x, y) { lines.push([...this.from, x, y, this.lineWidth, this.strokeStyle]); },
    fillText() { labels.push(this.fillStyle); },
    fill() { fills.push(this.fillStyle); },
    rect(...args) { clips.push(args); },
    measureText: () => ({ width: 30 }),
    save() {}, restore() {}, setTransform() {}, beginPath() {}, stroke() {},
    roundRect() {}, fillRect() {}, clip() {}, translate() {},
  };
}

test("draft spans the plate at the physical dash pitch under zoom", () => {
  const c = context(2);
  O.stage(c).guide(50, 40, 150, 100, { style: "draft" });
  assert.deepEqual(c.dash, [1.3, 2.7]);
  assert.equal(c.lines.length, 4);
  assert.ok(c.lines.every(([, , , , width, color]) => width === .75 && color === "#b8c0c6"));
  assert.ok(c.lines[0][1] < 0 && c.lines[0][3] > 1080);
});

test("world accepts neighbouring containers, checks outer edges and clips slides to the world", () => {
  const c = context(), warnings = [];
  const world = { x: -100, y: -100, w: 3500, h: 1800 };
  const s = O.stage(c, undefined, { width: 1152, height: 1536, warn: m => warnings.push(m) },
    1152, 1536, [], null, undefined, { world });
  s.box(1800, 100, 900, 600, s.ink);
  assert.deepEqual(warnings, []);
  s.box(3390, 100, 30, 30, s.ink);
  assert.match(warnings[0], /out of bounds/);
  s.scenes({ scene: () => ({ name: "b", previous: "a", slide: { dx: 1, dy: 0, u: .5 } }) },
    { a() {}, b() {} });
  assert.deepEqual(c.clips, Array(2).fill([-100, -100, 3500, 1800]));
  const tl = O.timeline(2,1152,1536).drag("next", { start: .25, end: 1, anchor: {x:0,y:0},
    from: {x:1500,y:600}, to: {x:2000,y:600} });
  assert.equal(tl.audit().length, 2);
  assert.deepEqual(tl.audit(60, p => ({ ...p, x: p.x - 1152 })), []);
  const path = u => O.moveContainer(c, { x: 0, y: 0 }, { x: 200, y: 60 }, u, (x, y) => [x, y], 20);
  assert.deepEqual([1,.5,0,.5].map(path), [[200,60],[100,10],[0,0],[100,10]]);
});

test("wash uses 24 binary columns and independent stable scatter on exit", () => {
  const tl = O.timeline(2).scene(0, "a").scene(.5, "b", { wash: true, duration: 1 });
  const sample = t => {
    const wash = tl.at(t).washes[0];
    return O.washGrid(wash.u, 1152, 1536, "#00c4ff", wash);
  };
  const a = sample(.75), b = sample(1.25);
  assert.deepEqual([a.cols, a.rows, a.d], [24,32,48]);
  assert.ok(a.blocks.filter((v,i) => v === b.blocks[i]).length > 100);
  assert.ok(a.blocks.some((v,i) => v && i % 24 >= 21 && i > 24 * 15));
  assert.deepEqual(sample(.75), a);
  assert.equal(sample(1).coverage, 1);
});

test("theme controls light and dark surfaces and all accent foregrounds", () => {
  assert.equal(O.contrastInk("#00C4FF"), "#070809");
  assert.equal(O.contrastInk("#5431BA"), "#ffffff");
  const c = context(), theme = { ink: "#100020", onAccent: "#FFFCEF",
    background: "#FFEEDD", darkSurface: "#200011" };
  const s = O.stage(c, "#5431BA", null, 1152, 1536, [], null, undefined, theme);
  s.panel(0,0,600,200);
  s.panel(0,0,600,200,true);
  s.button(20,30,300,80,"test");
  s.cyanTag("[active]inactive", 100,100);
  s.badge("a", 60,50);
  assert.deepEqual(c.fills.slice(0,2), [theme.background, theme.darkSurface]);
  assert.deepEqual(c.labels, [theme.onAccent, theme.onAccent, theme.ink, theme.onAccent]);
});

test("fractional focus endpoint is legal while audio remains half open", () => {
  const tl = O.timeline(1.004).focus(1.004, { zoom: 2 });
  assert.equal(tl.exportAudioPlan().events.length, 0);
  assert.throws(() => tl.focus(1.005, { zoom: 2 }), RangeError);
  assert.throws(() => validate(tl.sound("click", 1.004).exportAudioPlan()), /audio time out of range/);
  assert.equal(tl.exportAudioPlan().mixedGain, .85);
  tl.masterGain = .3;
  assert.equal(tl.exportAudioPlan().mixedGain, .3);
  assert.equal(O.ease.crisp(.4), O.bezier(.17,.86,.16,1)(.4));
});

test("light wave meets at a shared peak and relay keeps a single painter", () => {
  const log = [];
  const s = { colors: ["#00FFDD"], d: 100, w: 100, h: 180,
    ctx: { save() {}, restore() {}, translate() {}, rotate() {} },
    layer({ alpha }) { log.push(alpha); }, glow(...args) { log.push(args); } };
  const shot = { frames: 60, draw: () => log.push("scene") };
  assert.throws(() => O.lightSequence([shot, { ...shot, wash: -1 }]), RangeError);
  const { scenes } = O.lightSequence([shot,shot,{ ...shot, relay: true }]);
  assert.ok(scenes.every(b => b.transition === "continuous" && b.world === "aurora"));
  scenes[0].draw(s,1,1);
  const peak = log.splice(0);
  scenes[1].draw(s,0,0);
  assert.deepEqual(log.splice(0), peak);
  assert.equal(peak[0], 0);
  assert.ok(peak[1].at(-1) > .6);
  scenes[2].draw(s,0,0);
  assert.deepEqual(log, ["scene"]);
});

test("glass edges catch ambient light on a white unfeathered product shot", async t => {
  const errors = [], browser = await launch(errors);
  t.after(browser.close);
  for (const path of ["engine/motion.js", aurora+"/engine/space.js", aurora+"/engine/stage.js"])
    await browser.evaluate(readFileSync(path, "utf8") + "\ntrue");
  const values = await browser.evaluate(`(() => {
    const c = new OffscreenCanvas(500,500).getContext("2d");
    const plate = new OffscreenCanvas(300,200), p = plate.getContext("2d");
    p.fillStyle="white"; p.fillRect(0,0,300,200);
    const s = OilVideo.stage(c, {images:{page:{width:300,height:200,naturalWidth:300,
      levels:[plate,plate,plate], average:"#ffffff"}}});
    s.frame({src:"page",w:300,h:200,glass:1,ambient:"#00FFFF",edgeLight:1,
      yaw:0,pitch:0,roll:0,focus:.5,exposure:.8,spill:0});
    const rgb = x => [...c.getImageData(x,250,1,1).data];
    return [rgb(250),rgb(115),rgb(99),rgb(94)];
  })()`);
  const [center, side, rim, border] = values;
  assert.ok(center[1] > 150 && center[1] < 240 && side[1] < center[1]);
  assert.ok(rim[1] > rim[0]+50 && border[3] > 0);
  assert.deepEqual(errors, []);
});

test("fractional export pads audio to the next frame and carries the scaffold palette", async t => {
  const { mkdtempSync, readFileSync, writeFileSync, rmSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { execFileSync } = await import("node:child_process");
  const dir = mkdtempSync(tmpdir() + "/oil-palette-");
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const root = dir + "/film";
  execFileSync(process.execPath, ["scripts/init.mjs", root, "--ratio", "3:4", "--accent", "#5431BA",
    "--background", "#FFF6E9", "--darkSurface", "#27163A", "--ink", "#1B1430"]);
  const film = root + "/film.js";
  const source = readFileSync(film, "utf8");
  assert.match(source, /#27163A/);
  const mount = source.slice(source.indexOf("OilVideo.mount({"), source.indexOf("  draw(s, t, state, ctx"));
  writeFileSync(film, `
    const ratio = "3:4", tl = OilVideo.timeline(.204,1152,1536);
    tl.focus(.204, { zoom: 1.2 }).sound("key",.12);
    ${mount}
      draw(s) {
        if (s.white !== "#FFF6E9" || s.ink !== "#1B1430" || s.onAccent !== "#ffffff" ||
            s.darkSurface !== "#27163A") throw Error("theme lost");
        s.button(300,600,540,135,"Studio");
      }
    });`);
  const movie = dir + "/short.mp4";
  execFileSync(process.execPath, ["scripts/render.mjs", root, "--export", "--out", movie]);
  const streams = JSON.parse(readFileSync(dir + "/probe.json")).streams;
  assert.equal(streams[0].nb_frames, "13");
  assert.ok(Math.abs(+streams[1].duration - 13/60) < .001);
  for (const spot of ["50:50", "1000:1400"]) {
    const rgb = execFileSync("ffmpeg", ["-v","error","-i",movie,"-frames:v","1","-vf","crop=32:32:"+spot+",scale=1:1",
      "-pix_fmt","rgb24","-f","rawvideo","pipe:1"]);
    assert.ok([255,246,233].every((v,i) => Math.abs(v-rgb[i]) < 5), rgb.toString("hex"));
  }
});
