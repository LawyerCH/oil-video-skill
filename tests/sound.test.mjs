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
    if (i < 44 + 336 * 4) assert.equal(wav.readInt16LE(i + 2), 0);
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

function samples(type, options = {}) {
  const wav = synth({ duration: 1, events: [{ type, t: 0, ...options }] });
  assert.equal(wav.readUInt16LE(20), 1);
  assert.equal(wav.readUInt32LE(28), 192000);
  assert.equal(wav.readUInt16LE(32), 4);
  assert.equal(wav.readUInt32LE(40), 192000);
  return [0, 1].map((channel) =>
    Float64Array.from({ length: 48000 }, (_, i) =>
      wav.readInt16LE(44 + i * 4 + channel * 2) / 32768),
  );
}
const energy = (x) => x.reduce((sum, v) => sum + v * v, 0);

test("each voice has a clean, bounded transient and settles to silence", () => {
  for (const type of [
    "click", "key", "grab", "release", "tone", "bump",
    "glide", "slide", "sheen", "sheet",
  ]) {
    for (const channel of samples(type)) {
      assert.ok(energy(channel) > 0.01, type);
      assert.ok(channel.every((v) => Number.isFinite(v) && Math.abs(v) < 0.9));
      assert.ok(Math.abs(channel.reduce((s, v) => s + v) / 48000) < 1e-5);
      assert.equal(energy(channel.subarray(40000)), 0);
    }
  }
});

test("tone has a soft attack and modes outside the fundamental", () => {
  const [left, right] = samples("tone", { freq: 500 });
  // Exactly 25 periods, so sin/cos are orthogonal over the measurement.
  const onset = left.slice(0, 2400);
  const projection = (wave) =>
    onset.reduce((s, v, i) => s + v * wave(i * Math.PI / 48), 0);
  const fundamental = 2 * (projection(Math.sin) ** 2 + projection(Math.cos) ** 2)
    / onset.length;
  assert.ok(fundamental / energy(onset) < 0.9);
  assert.ok(energy(onset.slice(0, 48)) < energy(onset.slice(288, 336)) * 0.05);
  assert.notDeepEqual(left, right);
});

test("air voices limit high frequencies and slide follows the pan envelope", () => {
  for (const type of ["glide", "sheet", "sheen", "slide"]) {
    const [x] = samples(type);
    // Second difference weights high frequencies by 16 sin^4(pi f / rate).
    const high = x.slice(2).map((v, i) => v - 2 * x[i + 1] + x[i]);
    assert.ok(energy(high) / energy(x) < 0.025, type);
  }
  const [left, right] = samples("slide", { pan: -1, endPan: 1 });
  const early = (x) => energy(x.slice(0, 6400));
  const late = (x) => energy(x.slice(12800, 19200));
  assert.ok(early(left) > 3 * early(right));
  assert.ok(late(right) > 3 * late(left));
});

test("hard-panned contact crosses over only through quiet early reflections", () => {
  const [left, right] = samples("click", { pan: -1 });
  assert.equal(energy(right.slice(0, 336)), 0);
  assert.ok(energy(right) > 0 && energy(right) < 0.03 * energy(left));
  assert.equal(energy(right.slice(9600)), 0);
});

test("non-finite input and DSP overflow cannot silently become PCM zeros", () => {
  assert.throws(() => samples("tone", { gain: NaN }), /invalid gain/);
  assert.throws(() => samples("tone", { freq: Infinity }), /invalid freq/);
  assert.throws(() => samples("tone", { freq: Number.MAX_VALUE }), /non-finite audio/);
});

test("silence and zero master gain produce exact digital silence", () => {
  const hit = { t: 0, type: "key" };
  for (const plan of [{ events: [] }, { events: [hit], masterGain: 0 }]) {
    const wav = synth({ duration: 0.2, ...plan });
    assert.ok(wav.subarray(44).every((byte) => byte === 0));
  }
});

test("equal-power pan keeps contact energy stable, reflections wrap only in loop mode", () => {
  const power = pan => samples("click", { pan }).reduce((a, x) => a + energy(x), 0);
  const center = power(0);
  for (const pan of [-1, -.5, .5, 1]) assert.ok(Math.abs(power(pan) / center - 1) < .035);
  const [left, right] = samples("bump", { pan: .45 });
  assert.ok(energy(right) > 2 * energy(left));
  const tail = { duration: .4, events: [{ type: "release", t: .39 }] };
  assert.ok(synth(tail).subarray(44, 2044).every(v => v === 0));
  assert.ok(synth({ ...tail, loop: true }).subarray(44, 2044).some(v => v !== 0));
  assert.throws(() => validate({ duration: 1, events: [{ t: 0, type: "slide", panPath: [0, NaN] }] }), /panPath/);
});
