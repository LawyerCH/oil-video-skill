import { test } from "node:test";
import assert from "node:assert/strict";
import "../engine/motion.js";
import "../skills/oil-video-aurora/engine/choreography.js";

const { lightSequence } = OilVideo;

// Compare geometry as well as colour. A repeated sweep with a different tint
// would otherwise look distinct in a trace.
function sample(scene, t) {
  const log = [];
  const ctx = { globalAlpha: 1 };
  for (const name of ["save", "restore", "translate", "rotate", "beginPath", "arc",
    "stroke", "moveTo", "lineTo", "clip"]) {
    ctx[name] = (...args) => log.push([name, ...args]);
  }
  scene.draw({
    ctx, w: 100, h: 180, d: 100, colors: ["#00AAAA"], log,
    glow(...args) { log.push(["glow", ...args]); },
    layer(options, paint) {
      if (options.alpha === 0) return;
      log.push(["layer", options]);
      paint();
    },
  }, t, t / scene.duration);
  return log;
}

const beat = (id, join, frames = 60) => ({
  frames, join, draw(s, t, u) { s.log.push(["paint", id, t, u]); },
});
const kinds = ["rack", "dive", "pan", "wave", "slit", "iris"];

test("Aurora joins meet at one peak, isolate painters and reproduce fractional seeks", () => {
  const peaks = new Set();
  for (const join of kinds) {
    const { scenes: [a,b] } = lightSequence([beat("old"), beat("new", join)]);
    const peak = sample(a, 1);
    assert.deepEqual(sample(b, 0), peak, join);
    assert.ok(peak.some(([op]) => op === "glow"), join);
    assert.ok(!peak.some(([op]) => op === "paint"), join);
    peaks.add(JSON.stringify(peak));
    const times = [.0017, .318, .159, .2495, .04];
    const trace = dt => [sample(a, 1-dt), sample(b, dt)];
    const refs = times.map(trace);
    for (const i of [3,0,4,1,2]) {
      const pair = trace(times[i]);
      assert.deepEqual(pair, refs[i], join);
      assert.deepEqual(pair.map(log => log.filter(([op]) => op === "paint").map(row => row[1])),
        [["old"], ["new"]], join);
    }
    assert.deepEqual(sample(a, .67), [["paint","old",.67,.67]]);
    assert.deepEqual(sample(b, .33), [["paint","new",.33,.33]]);
  }
  assert.equal(peaks.size, kinds.length);
});

test("short beats keep both joins within half a shot and relay leaves the painter intact", () => {
  const { scenes: [, short, next, end] } = lightSequence([
    beat("first"), beat("short", "pan", 6), beat("next", "slit"), beat("end", "relay"),
  ]);
  assert.deepEqual(sample(short,.05), [["paint","short",.05,.5]]);
  assert.ok(sample(short,.025).some(([op, pose]) => op === "layer" && pose.x > 0));
  assert.ok(sample(short,.075).some(([op, pose]) => op === "layer" && pose.clip));
  assert.deepEqual(sample(next,1), [["paint","next",1,1]]);
  assert.deepEqual(sample(end,0), [["paint","end",0,0]]);
  for (const spec of [{ join: "unknown" }, { join: "constructor" }, { join: "pan", relay: true },
    { light: "lime" }]) {
    assert.throws(() => lightSequence([beat("first"), { ...beat("second"), ...spec }]), /light join/);
  }
});
