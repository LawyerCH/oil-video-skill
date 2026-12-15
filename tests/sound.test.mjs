import { test } from "node:test";
import assert from "node:assert/strict";
import { synth, validate } from "../scripts/sound.mjs";
test("48 kHz stereo PCM16, peak limit and seeded synthesis", () => {
  const plan = {
    duration: 1,
    events: [
      "click",
      "key",
      "bump",
      "tone",
      "sheet",
      "sheen",
      "glide",
      "grab",
      "slide",
      "release",
    ].map((type) => ({ type, t: 0, pan: -1, gain: 50 })),
  };
  const wav = synth(plan);
  assert.deepEqual(wav, synth(plan));
  assert.equal(wav.length, 192044);
  assert.equal(wav.toString("ascii", 0, 4), "RIFF");
  assert.equal(wav.readUInt32LE(24), 48000);
  assert.equal(wav.readUInt16LE(22), 2);
  assert.equal(wav.readUInt16LE(34), 16);
  let peak = 0;
  for (let i = 44; i < wav.length; i += 4) {
    peak = Math.max(peak, Math.abs(wav.readInt16LE(i)));
    assert.equal(wav.readInt16LE(i + 2), 0);
  }
  assert.ok(peak > 1000 && peak < 30000);
});
test("invalid times and envelopes fail before allocating PCM", () => {
  for (const e of [
    { t: 1 },
    { t: -1 },
    { pan: 2 },
    { duration: -0.1 },
    { type: "other" },
  ])
    assert.throws(() =>
      validate({ duration: 1, events: [{ type: "tone", t: 0, ...e }] }),
    );
});
test("master gain reduces normalized audio for narration", () => {
  const plan = { duration: 1, events: [{ t: 0, type: "click" }] };
  const full = synth(plan);
  const quiet = synth({ ...plan, masterGain: 0.25 });
  for (let i = 44; i < full.length; i += 2)
    assert.ok(Math.abs(quiet.readInt16LE(i) - full.readInt16LE(i) / 4) <= 1);
  assert.throws(() => synth({ ...plan, masterGain: 2 }), /masterGain/);
});
