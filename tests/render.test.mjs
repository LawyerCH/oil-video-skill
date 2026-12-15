import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
test("real Chrome sheet, fault injection, restoration and streaming export", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "oil-render-test-"));
  t.after(() => rmSync(dir, { force: true, recursive: true }));
  const project = join(dir, "movie"),
    file = join(project, "film.js"),
    srt = join(dir, "test.srt");
  writeFileSync(srt, "1\n00:00:00,000 --> 00:00:00,200\n生成波形\n");
  const run = (...args) =>
    spawnSync(process.execPath, args, { encoding: "utf8", timeout: 45000 });
  const init = run("scripts/init.mjs", project, "--srt", srt);
  assert.equal(init.status, 0, init.stderr);
  const source = readFileSync(file, "utf8");
  assert.match(source, /生成波形/);
  for (const [name, patch, reason, ratio] of [
    ["baseline", "", null, "3:4"],
    ["primitives", `
      const canvas = document.createElement("canvas")
      const c = canvas.getContext("2d")
      const s = OilVideo.stage(c)
      const alpha = (x, y) => c.getImageData(x, y, 1, 1).data[3]
      s.reveal(10, 10, 100, 40, OilVideo.ease.smooth(.5), () => s.box(0, 0, 200, 80, s.ink))
      s.region(100, 80, 120, 80, .5)
      s.link(10, 80, 90, 120, .5)
      if (!alpha(59, 20) || alpha(60, 20) || !alpha(160, 120) ||
          !alpha(50, 100) || alpha(90, 120)) throw Error("primitive pixels")
      const dragged = OilVideo.timeline(2).drag("p", {
        start: .5, end: 1, from: {x:20,y:10}, to: {x:100,y:100}, anchor: {x:30,y:40}
      }).at(.5).drag("p")
      s.draggable(dragged, () => {
        const m = c.getTransform(), p = m.transformPoint({x:30,y:40})
        if (Math.hypot(p.x-50,p.y-50) > .001 || m.d >= 1) throw Error("grip")
      })
      s.enter(.05, 0, () => { throw Error("early layer") }, {layer:1})
    `, null, "1:1"],
    ["grip", 'tl.drag("card",{start:.02,end:.1,from:{x:0,y:0},to:{x:20,y:80},anchor:{x:0,y:0}})', null, "3:4"],
    ["apex", 'tl.wash(0,1).wash(1,2,{reverse:true});window.sheetTimes=Array(16).fill(1)', null, "3:4"],
    ["cut", 'tl.scene(.08,"shot0",{duration:.01})', null, "3:4"],
    ["overlap", 'tl.scene(.01,"next",{duration:.1}).scene(.08,"bad",{duration:.05})', /overlap/, "3:4"],
    ["layout", "", null, "1:1"],
    ["wash", "tl.wash(0, .3)", /timeline time out of range/, "3:4"],
    [
      "blank",
      'window.draw=()=>{const c=document.querySelector("canvas");const gl=c.getContext("webgl2");if(gl){gl.clearColor(1,1,1,1);gl.clear(gl.COLOR_BUFFER_BIT)}else{const ctx=c.getContext("2d");ctx.fillStyle="white";ctx.fillRect(0,0,c.width,c.height)}}',
      /blank frame/,
      "9:16",
    ],
    ["time", 'tl.sound("tone",.2)', /audio time out of range/, "1:1"],
    ["console", 'console.error("broken page")', /broken page/, "16:9"],
    ["exception", 'throw Error("script crashed")', /script crashed/, "3:4"],
    [
      "dimensions",
      'document.querySelector("canvas").width=42',
      /invalid canvas dimensions/,
      "3:4",
    ],
    ["fallback", "", null, "9:16"],
    ["square", "", null, "1:1"],
    ["restored", "", null, "16:9"],
  ]) {
    await t.test(name, () => {
      const flat =
        'HTMLCanvasElement.prototype.getContext=new Proxy(HTMLCanvasElement.prototype.getContext,{apply:(fn,obj,args)=>args[0]==="webgl2"?null:Reflect.apply(fn,obj,args)})';
      const scene = name === "apex" ? source.replace('"end": 0.2', '"end": 2') :
        name === "layout" ? source.replace("const size = layout(index).size", `
        ctx.save()
        ctx.translate(w, h)
        s.box(0, 0, 100, 100, s.ink)
        ctx.restore()
        s.text("long label", w/2, h/2, 60, s.ink, "center", 40)
        const size = layout(index).size`) : source;
      writeFileSync(
        file,
        (name === "fallback" ? flat + ";" : "") + scene + "\n" + patch,
      );
      const child = run(
        "scripts/render.mjs",
        project,
        "--ratio",
        ratio,
        "--sheet",
        "--out",
        join(dir, "grid.jpg"),
      );
      const check = JSON.parse(readFileSync(join(dir, "check.json")));
      t.diagnostic(
        name +
          " exit=" +
          child.status +
          " " +
          (check.errors[0] || "ok").split("\n")[0],
      );
      assert.equal(child.status, reason ? 1 : 0, child.stdout + child.stderr);
      assert.equal(check.ok, !reason);
      if (name === "layout") {
        assert.match(JSON.stringify(check.warnings), /out of bounds/);
        assert.match(JSON.stringify(check.warnings), /compressed text/);
      }
      if (name === "cut") assert.match(JSON.stringify(check.warnings), /one frame/);
      if (name === "grip") assert.match(JSON.stringify(check.warnings), /grip on or outside/);
      if (name === "apex") assert.ok(check.frames[0].range < 5);
      if (name === "baseline") assert.deepEqual(check.warnings, []);
      if (name === "fallback") assert.equal(check.renderer, "2d");
      if (reason) assert.match(check.errors.join(" "), reason);
      else assert.equal(check.frames.length, 16);
    });
  }
  const result = run(
    "scripts/render.mjs",
    project,
    "--export",
    "--out",
    join(dir, "final.mp4"),
  );
  assert.equal(result.status, 0, result.stdout + result.stderr);
  const { streams } = JSON.parse(readFileSync(join(dir, "probe.json")));
  assert.equal(streams[0].nb_frames, "12");
  assert.equal(streams[0].color_space, "bt709");
  assert.equal(streams[0].color_transfer, "bt709");
  assert.equal(streams[0].color_primaries, "bt709");
  assert.equal(streams[1].codec_name, "aac");
});
