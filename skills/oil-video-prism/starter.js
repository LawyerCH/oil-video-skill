const { prism, velocityCurve } = OilVideo;
const [w, h] = OilVideo.ratios[new URLSearchParams(location.search).get("ratio") || ratio];
const durationSeconds = Math.ceil(Math.max(...cues.map(c => c.end)) * 60) / 60;
const tl = OilVideo.timeline(durationSeconds, w, h).scene(0, "studio");
const unit = Math.min(w, h);
for (const cue of cues) {
  tl.beat(cue.start);
  tl.sound("key", cue.start, { gain: .65 });
}
OilVideo.mount({
  ratio, accent, tl,
  draw(s, t, state, c) {
    prism.studio(c, w, h);
    const cue = cues.findLast(item => item.start <= t) ?? cues[0];
    const u = velocityCurve((t - cue.start) / Math.min(.38, (cue.end - cue.start) * .45));
    const width = Math.min(w * .86, unit * 1.12);
    prism.prompt(c, {
      x: (w - width) / 2, y: h / 2 - unit * (.04 + .03 * u),
      w: width, h: unit * .14, label: cue.label, accent,
      count: Math.max(1, Math.ceil(Array.from(cue.label).length * u)),
    });
  },
});
