import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readStoryboard } from "../scripts/storyboard.mjs";

test("Chrome master frames match local seeks, strips and aligned comparison", t => {
  const dir = mkdtempSync(join(tmpdir(), "oil-range-"));
  t.after(() => rmSync(dir, { recursive:true, force:true }));
  const project = join(dir, "project"), srt = join(dir, "cues.srt");
  writeFileSync(srt, "1\n00:00:00,000 --> 00:00:00,200\n录制\n");
  execFileSync(process.execPath, ["scripts/init.mjs", project, "--srt", srt]);
  assert.equal(readStoryboard(project).beats[0].title, "录制");
  writeFileSync(join(project, "storyboard.md"), "### 01 | 0.05–0.15s | 录制\nA09");
  function run(out, ...args) {
    const result = spawnSync(process.execPath, ["scripts/render.mjs", project, ...args, "--out", join(dir, out)], { encoding:"utf8" });
    assert.equal(result.status, 0, result.stdout + result.stderr);
    return JSON.parse(readFileSync(join(dir, /\.(jpg|mp4)$/.test(out) ? "" : out, "check.json")));
  }
  const full = run("full", "--sample-fps", "60");
  assert.equal(full.frames.length, 12);
  const film = join(project, "film.js");
  // Fail if the fast path invokes even one unrequested draw or a full-film audit.
  const original = readFileSync(film, "utf8");
  writeFileSync(film, original + `
    const originalDraw = window.draw;
    window.draw = t => {
      if (![3, 5, 7].includes(Math.round(t * 60))) throw Error("outside range");
      return originalDraw(t);
    };
    window.auditFraming = () => { throw Error("unexpected audit") };
  `);
  const local = run("local", "--range", "0.05..0.15", "--sample-fps", "30");
  writeFileSync(film, original);
  assert.deepEqual(local.frames.map(f => f.frame), [3, 5, 7]);
  assert.equal(local.fps, 60);
  for (const { frame } of local.frames) {
    const file = "frame-00000" + frame + ".png";
    const rgba = folder => execFileSync("ffmpeg", ["-v", "error", "-i", join(dir, folder, file),
      "-f", "rawvideo", "-pix_fmt", "rgba", "-"], { maxBuffer: 12 << 20 });
    assert.ok(rgba("local").equals(rgba("full")), "RGBA mismatch at " + frame);
  }
  const strip = run("strip.jpg", "--beat", "01", "--handles", "0.02", "--sample-fps", "15", "--strip");
  assert.deepEqual(strip.frames.map(f => f.frame), [2, 6]);
  t.diagnostic("beat 01 strip " + strip.seconds.toFixed(3) + "s");
  const probe = name => JSON.parse(execFileSync("ffprobe", ["-v", "error", "-show_streams", "-of", "json", join(dir, name)])).streams[0];
  assert.equal(probe("strip.jpg").width, 768);
  for (const [name, args, length] of [
    ["beat.mp4", ["--beat", "01", "--slow", "4"], .4],
    ["range.mp4", ["--range", "0..0.2", "--sample-fps", "15", "--slow", "2.5"], .5],
  ]) {
    const slow = run(name, ...args, "--export");
    const streams = JSON.parse(execFileSync("ffprobe", ["-v", "error", "-show_streams", "-of", "json", join(dir, name)])).streams;
    assert.equal(streams.length, 1);
    assert.equal(streams[0].r_frame_rate, "30/1");
    assert.equal(streams[0].codec_name, "h264");
    assert.ok(Math.abs(+streams[0].duration - length) <= 1 / 30);
    assert.equal(slow.outputFrames, +streams[0].nb_frames);
    assert.ok(slow.frames.every(({ frame, t }) => frame / 60 === t));
  }
  for (const value of ["0", "-1", "NaN", "Infinity"]) {
    const bad = spawnSync(process.execPath, ["scripts/render.mjs", project, "--beat", "01",
      "--slow=" + value, "--export", "--out", join(dir, "invalid.mp4")]);
    assert.equal(bad.status, 1);
    assert.match(bad.stderr.toString(), /--slow/);
  }
  const ref = join(dir, "ref.mp4");
  execFileSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "testsrc2=size=320x180:rate=30", "-t", "0.5", ref]);
  run("comparison", "--range", "0..0.2", "--compare", ref, "--ref-range", "0.1..0.45", "--sample-fps", "15");
  assert.equal(probe("comparison/strip.jpg").height, 462);
  const video = probe("comparison/sbs.mp4");
  assert.deepEqual([video.width, video.height, video.nb_frames], [3840, 1080, "3"]);
});
