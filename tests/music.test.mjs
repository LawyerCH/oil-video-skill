import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { synth } from "../scripts/sound.mjs";
import { presets, resolveMusic, compileScore, renderMusic, seam, combine, mixAudio } from "../scripts/music.mjs";

const plan = { duration: 3.17, loop: true, bgm: "clean-pluck", events: [],
  beatPlan: [{ t: 2.4, kind: "hold" }, { t: .45, kind: "burst", accent: .6 }, { t: 0, kind: "breath" }] };
const hash = pcm => createHash("sha256").update(pcm).digest("hex");
function scratch(t) {
  const dir = mkdtempSync(join(tmpdir(), "oil-music-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}
test("music defaults off, four preset clocks, film/CLI precedence and numeric guards", () => {
  assert.equal(resolveMusic(), null);
  assert.equal(resolveMusic(plan, { bgm: "none" }), null);
  assert.deepEqual(
    ["clean-pluck", "editorial-groove", "kinetic-beat", "aurora-pulse"].map(k => presets[k].bpm),
    [114, 116, 120, 96],
  );
  assert.equal(resolveMusic({ ...plan, bpm: 99 }).bpm, 99);
  const config = resolveMusic({ ...plan, bpm: 99 }, { "bgm-gain": "-3", "bgm-bpm": "122" });
  assert.deepEqual([config.bpm, config.gain], [122, -3]);
  for (const [field, val] of [["bpm", 0], ["bpm", Infinity], ["energy", 1.01], ["gain", NaN]])
    assert.throws(() => resolveMusic({ bgm: { preset: plan.bgm, [field]: val } }), new RegExp(field));
  assert.throws(() => resolveMusic({ bgm: "https://example.com/a.wav" }), /local/);
  assert.throws(() => compileScore({ ...plan, duration: -1 }), /duration/);
  assert.throws(() => compileScore({ ...plan, beatPlan: [{ t: 0, end: 2, kind: "hold" },
    { t: 1, kind: "burst" }] }), /overlap/);
  assert.throws(() => compileScore({ ...plan, beatPlan: [{ t: 0, kind: "burst", accent: 4 }] }), /accent/);
});

test("score changes with visual accents, preserves gaps, leaves a quiet hold, and never drifts", () => {
  const score = compileScore(plan);
  const hit = s => s.events.find(e => e.accent && e.track === "kick").sample;
  assert.equal(hit(score), 28800);
  const beats = structuredClone(plan.beatPlan);
  beats[1].accent += .1;
  assert.equal(hit(compileScore({ ...plan, beatPlan: beats })), 33600);
  assert.equal(score.sections[0].start, 0);
  assert.ok(!score.events.some(e => e.track !== "keys" && e.sample >= 2.4 * 48000));
  assert.equal(score.frames, 152160);
  const grid = compileScore({ ...plan, duration: 22, bgm: "kinetic-beat", bpm: 114,
    beatPlan: [{ t: 0, kind: "groove" }] });
  for (const [i, e] of grid.events.filter(e => e.track === "kick").entries())
    assert.equal(e.sample, Math.round(i * 60 * 48000 / 114));
});

test("all scores synthesize exact repeatable stereo periods with continuous edges, also in a fresh process", () => {
  const hashes = new Set();
  for (const bgm of Object.keys(presets)) {
    const score = compileScore({ ...plan, bgm });
    const { pcm, seam: edges } = renderMusic(score);
    const reference = hash(pcm);
    hashes.add(reference);
    assert.equal(reference, hash(renderMusic(score).pcm));
    assert.equal(pcm.length, 2 * score.frames);
    assert.ok(pcm.every(Number.isFinite) && edges.every(e => e.pass));
    const repeated = new Float32Array(pcm.length * 10);
    for (let i = 0; i < 10; i++) repeated.set(pcm, i * pcm.length);
    assert.equal(hash(repeated.subarray(9 * pcm.length)), reference);
  }
  assert.equal(hashes.size, Object.keys(presets).length);
  const child = execFileSync(process.execPath, ["--input-type=module", "-e",
    'import {compileScore,renderMusic} from "./scripts/music.mjs";' +
    'process.stdout.write(Buffer.from(renderMusic(compileScore(' + JSON.stringify(plan) + ')).pcm.buffer))'], { maxBuffer: 2000000 });
  assert.equal(hash(child), hash(renderMusic(compileScore(plan)).pcm));
  const short = renderMusic(compileScore({ ...plan, duration: .05, beatPlan: [] }));
  assert.equal(short.pcm.length, 4800);
  const pcm = renderMusic(compileScore(plan)).pcm;
  pcm[pcm.length - 1] += .5;
  assert.ok(!seam(pcm)[1].pass);
  pcm.fill(0, pcm.length - 960);
  assert.ok(!seam(pcm)[0].pass);
});

test("voice > foley > music with independent duck switches, silent keys are transparent", () => {
  const silent = new Float32Array(48000);
  const track = silent.map(() => .125);
  const base = { foley: silent, voice: silent, music: track, duckMusic: true, duckVoice: true };
  assert.equal(hash(combine(base).pcm), hash(track));
  assert.equal(combine({ ...base, voice: track, music: null }).pcm.at(-1), .125);
  const fully = combine({ ...base, voice: track, foley: track });
  assert.ok(fully.voiceReduction > 5 && fully.effectReduction > 2);
  assert.ok(fully.pcm.at(-1) < combine({ ...base, voice: track, foley: track, duckMusic: false }).pcm.at(-1));
  assert.ok(combine({ ...base, foley: track }).pcm.at(-1) < .25);
});

test("three-track 44.1 kHz mono VO, pad, two-pass loudnorm, exact output frames, corrupt input", t => {
  const dir = scratch(t);
  const audio = join(dir, "vo.wav"), effects = join(dir, "foley.wav"), out = join(dir, "master.wav");
  execFileSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "sine=f=315:d=2:r=44100", audio]);
  const movie = { ...plan, events: [{ type: "grab", t: .6 }], masterGain: .35 };
  writeFileSync(effects, synth(movie));
  const result = mixAudio({ plan: movie, options: { audio, duck: true, loop: true }, effects, out });
  assert.deepEqual(result.tracks, { voice: true, foley: true, music: true });
  assert.ok(result.normalization.second && result.warnings.some(v => v.includes("padded")));
  assert.ok(result.master.truePeak <= -1.5 && Math.abs(result.master.lufs + 16) <= .5);
  const pcm = execFileSync("ffmpeg", ["-v", "error", "-i", out, "-f", "f32le", "-"], { maxBuffer: 2000000 });
  assert.equal(pcm.length, 8 * Math.round(48000 * movie.duration));
  const before = hash(readFileSync(out));
  writeFileSync(audio, "corrupt");
  assert.throws(() => mixAudio({ plan: movie, options: { bgm: audio }, effects, out }), /ffmpeg/);
  assert.equal(hash(readFileSync(out)), before);
});

test("invalid music cannot replace an existing movie even with negative gain", t => {
  const dir = scratch(t), output = join(dir, "final.mp4"), file = join(dir, "broken.wav");
  writeFileSync(file, "broken file");
  writeFileSync(output, "preserve me");
  const child = spawnSync(process.execPath, ["scripts/render.mjs", "examples/showcase-9x16", "--export",
    "--bgm", file, "--bgm-gain", "-3", "--out", output], { encoding: "utf8" });
  assert.equal(child.status, 1);
  assert.match(readFileSync(join(dir, "check.json"), "utf8"), /ffmpeg audio/);
  assert.equal(readFileSync(output, "utf8"), "preserve me");
});

test("CLI renders a real three-track mix and measures AAC after encoding", t => {
  const dir = scratch(t);
  const cue = join(dir, "cue.srt"), voice = join(dir, "voice.wav");
  const project = join(dir, "project"), out = join(dir, "film.mp4");
  const checkPath = join(dir, "check.json");
  writeFileSync(cue, "1\n00:00:00,000 --> 00:00:02,000\n导出\n\n2\n00:00:02,000 --> 00:00:04,000\n验证\n");
  const gen = spawnSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "sine=f=295:d=4:r=44100", voice],
    { encoding: "utf8" });
  assert.equal(gen.status, 0, "ffmpeg sine failed:\n" + gen.stderr);
  const init = spawnSync(process.execPath, ["scripts/init.mjs", project, "--srt", cue],
    { encoding: "utf8" });
  assert.equal(init.status, 0, "init.mjs failed:\n" + init.stdout + init.stderr);
  const render = spawnSync(process.execPath, ["scripts/render.mjs", project, "--export", "--fps", "24",
    "--bgm", "clean-pluck", "--bgm-gain", "-3", "--audio", voice, "--duck", "--out", out],
    { encoding: "utf8" });
  let check = null;
  try { check = JSON.parse(readFileSync(checkPath, "utf8")); } catch {}
  const diag = [
    `status=${render.status} signal=${render.signal ?? "none"}`,
    render.stderr ? `stderr:\n${render.stderr}` : "",
    render.stdout ? `stdout:\n${render.stdout}` : "",
    check?.errors?.length ? `check.errors:\n${check.errors.join("\n")}` : "",
  ].filter(Boolean).join("\n");
  assert.equal(render.status, 0, "render.mjs failed:\n" + diag);
  assert.ok(check, "missing check.json:\n" + diag);
  const { audio, ok } = check;
  assert.ok(ok, "check.ok is false:\n" + diag);
  assert.deepEqual(audio.tracks, { voice: true, music: true, foley: true });
  assert.equal(audio.config.gain, -3);
  assert.equal(audio.frames, 192000);
  assert.ok(audio.normalization.second && audio.encoded.truePeak <= -1.5,
    `truePeak=${audio.encoded.truePeak}`);
  assert.ok(Math.abs(audio.master.lufs + 16) <= .5,
    `master.lufs=${audio.master.lufs}`);
  assert.ok(Math.abs(audio.encoded.lufs + 16) <= .8,
    `encoded.lufs=${audio.encoded.lufs}`);
});

test("clean-pluck bridges breath into the next accent without a silent gap or early attack", () => {
  const score = compileScore({ ...plan, duration: 4, beatPlan: [
    { t: 0, kind: "breath" }, { t: 1.95, kind: "burst", accent: 2.22 },
  ] });
  const tone = score.events.find(e => e.track === "sustain");
  const accent = Math.round(2.22 * 48000);
  assert.ok(tone.sample < 1.95 * 48000 && tone.sample + tone.length > accent);
  assert.ok(!score.events.some(e => e.sample >= 1.95 * 48000 && e.sample < accent));
  const { pcm } = renderMusic(score);
  const tail = pcm.slice(1.95 * 96000, 2.20 * 96000);
  const rms = Math.sqrt(tail.reduce((sum, v) => sum + v * v, 0) / tail.length);
  assert.ok(rms > .001 && rms < .02, String(rms));
});
