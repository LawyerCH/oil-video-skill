import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { combine } from "../scripts/music.mjs";
import { sfx, synthPCM, synth } from "../scripts/sound.mjs";
import { resolveSfx, renderSfxPCM, verifyWav, objectPath, index, speechEnvelope } from "../scripts/sfx-kit.mjs";
import { spectrum, groupDelay, signalAudit } from "../scripts/sfx-audit.mjs";

const event = (id, key, atFrame, opts) => sfx(id, { key, atFrame, ...opts });
const click = (key, atFrame, opts) => event("click-button-soft", key, atFrame, opts);
const resolve = (sfxEvents, options = {}) => resolveSfx({ frames: 840, seed: 47, sfxEvents, ...options });

test("float synthesis retains legacy PCM16 rounding and contains no keyboard cue by default", () => {
  const plan = { duration: 1, events: [{ type: "grab", t: .15 }, { type: "slide", t: .2, duration: .7 }] };
  const pcm = synthPCM(plan), wav = synth(plan);
  assert.equal(pcm.length, 96000);
  assert.ok(pcm instanceof Float32Array);
  assert.ok(pcm.every((x, i) => Math.abs(Math.round(x * 32767) - wav.readInt16LE(44 + i * 2)) <= 1));
});

test("locked rates, metadata sync, duplicate keys, silent seeds and cache failures", t => {
  const cache = mkdtempSync(join(realpathSync(tmpdir()), "oil-missing-"));
  t.after(() => rmSync(cache, { recursive: true, force: true }));
  assert.throws(() => resolve([click("missing", 1)], { cache }), /missing kit/);
  assert.throws(() => resolve([click("hit", 10), click("hit", 11)]), /duplicate/);
  assert.throws(() => resolve([event("shimmer-short-soft", "saved", 10, { cents: 3 })]), /locked rate/);
  assert.throws(() => resolve([click("bad", 10, { meets: "peak" })]), /sync mismatch/);
  assert.throws(() => verifyWav(Buffer.alloc(44), index.sounds[0]), /SHA-256/);
  const after = click("after", 21), before = click("before", 10);
  assert.deepEqual(resolve([before, after]).events.at(-1),
    resolve([before, click("mute", 15, { gainDb: -120 }), after]).events.at(-1));
  const locked = resolve([event("keyboard-letter-soft", "type", 228),
    event("whoosh-medium-soft", "move", 192),
    event("data-bar-grow", "grow", 270, { duration: 1 / 3 })]);
  assert.deepEqual(locked.events.map(e => e.startSample), [142608, 181968, 199902]);
});

test("synthesized 24-bit impulse checks negative start, looping once and tampered sync", t => {
  const cache = mkdtempSync(join(realpathSync(tmpdir()), "oil-impulse-"));
  t.after(() => rmSync(cache, { recursive: true, force: true }));
  const bytes = Buffer.alloc(44 + 960 * 3);
  bytes.write("RIFF");
  bytes.writeUInt32LE(bytes.length - 8, 4);
  bytes.write("WAVEfmt ", 8);
  bytes.writeUInt32LE(16, 16);
  bytes.writeUInt16LE(1, 20);
  bytes.writeUInt16LE(1, 22);
  bytes.writeUInt32LE(48000, 24);
  bytes.writeUInt32LE(144000, 28);
  bytes.writeUInt16LE(3, 32);
  bytes.writeUInt16LE(24, 34);
  bytes.write("data", 36);
  bytes.writeUInt32LE(2880, 40);
  bytes.writeIntLE(1 << 20, 44 + 3 * 432, 3);
  bytes.writeIntLE(1 << 19, 44 + 3 * 48, 3);
  const sample = { ...index.sounds.find(s => s.id === "click-button-soft"), duration: .02, channels: 1,
    sha256: createHash("sha256").update(bytes).digest("hex"), bytes: bytes.length };
  writeFileSync(objectPath(cache, sample, true), bytes);
  const opts = { cache, index: { sounds: [sample] }, frames: 60 };
  const locked = resolve([click("down", 0)], { ...opts, loop: true });
  const { cues, pcm } = renderSfxPCM(locked, opts);
  assert.equal(cues[0].actual, 0);
  assert.equal(cues[0].startSample, -432);
  assert.ok(Math.abs(pcm[0] - .125) < 1e-6 && Math.abs(pcm.at(-768) - .0625) < 1e-6);
  const trimmed = renderSfxPCM(resolve([click("down", 0)], opts), opts);
  assert.deepEqual(trimmed.cues[0].trim, [432, 0]);
  assert.equal(trimmed.pcm.at(-768), 0);
  locked.events[0].start += .01;
  assert.throws(() => renderSfxPCM(locked, opts), /audio lock/);
});

test("voice envelope touches kit once and combined transients drive music", () => {
  const voice = new Float32Array(96000).fill(.12);
  const kit = new Float32Array(voice.length).fill(.05), foley = new Float32Array(voice.length);
  const speech = speechEnvelope(voice);
  assert.ok(speech[4800] > .99);
  const base = { voice, kit, foley, duckMusic: true };
  const first = combine(base);
  assert.deepEqual(first.pcm, combine({ ...base, duckVoice: true }).pcm);
  assert.ok(first.effectReduction > 0);
  assert.throws(() => combine({ ...base, kit: kit.slice(2) }), /length/);
});

test("1640 Hz ring, 3 kHz sustained tone, silence hole, seam and group delay fail", () => {
  const tone = hz => Float32Array.from({ length: 96000 }, (_, i) => .22 * Math.sin(Math.PI * 2 * hz * (i >> 1) / 48000));
  assert.ok(spectrum(tone(1640)).fail.includes("narrowBand"));
  assert.ok(spectrum(tone(3000)).fail.includes("sustainedTone"));
  const pcm = new Float32Array(96000);
  pcm[0] = .6;
  assert.deepEqual(signalAudit(pcm, { loop: true }).fail, ["audioSeam", "silenceHole"]);
  const src = Float32Array.from({ length: 12000 }, (_, i) => Math.sin(i * i));
  assert.equal(groupDelay(src, src).samples, 0);
  assert.equal(groupDelay(src, src.slice(600)).ok, false);
});
