const { prism, velocityCurve } = OilVideo;
const [w, h] = OilVideo.ratios[new URLSearchParams(location.search).get("ratio") || ratio];
const durationSeconds = Math.ceil(Math.max(...cues.map(c => c.end)) * 60) / 60;
const tl = OilVideo.timeline(durationSeconds, w, h).scene(0, "studio");
const unit = Math.min(w, h);
const theme = { accent, warm: "#f6b68f", cool: "#bdb4ed" };
const width = Math.min(w * .86, unit * 1.05);
const frame = { x: (w - width) / 2, y: h / 2 - width * .3 - unit * .1, w: width, h: width * .6 };

// Replace these two slots with your own layouts or decoded images.
const study = finished => (ui, r) => {
  const { c, palette } = ui;
  ui.title("Prism", 60, 111, 85);
  ui.pill("STUDY    01", 900, 52, 32);
  ui.rule(60, 163, r.w - 120, 2);
  const swatches = [palette.warm, "#f9cad4", palette.cool, palette.accent];
  swatches.forEach((color, i) => {
    c.fillStyle = finished ? color : ["#efebe6", "#ddd8d6", "#c6bfc6", "#a99da9"][i];
    c.beginPath();
    c.roundRect(60 + i * 275, 218, 255, 435, finished ? [128, 128, 16, 16] : 16);
    c.fill();
  });
};
const paint = prism.spectral(study(false), study(true), { w: 1200, h: 720, theme });
const change = cues[Math.min(1, cues.length - 1)];
const compare = cues.length > 2 ? cues[2] : null;
for (const cue of cues) {
  tl.beat(cue.start);
  tl.sound("key", cue.start, { gain: .65 });
}
OilVideo.mount({
  ratio, accent, tl,
  draw(s, t, state, c) {
    prism.studio(c, w, h, theme);
    const cue = cues.findLast(item => item.start <= t) ?? cues[0];
    const progress = item => (t - item.start) / (item.end - item.start);
    const u = velocityCurve((t - cue.start) / Math.min(.38, (cue.end - cue.start) * .45));
    const reveal = velocityCurve((progress(change) - .32) / .54);
    const split = compare ? .5 * (velocityCurve(progress(compare) * 3)
      - velocityCurve(progress(compare) * 3 - 2)) : 0;
    prism.cardSlot(c, frame, { theme }, (ui, rect) => paint(ui.c, rect, reveal, split));
    prism.prompt(c, {
      x: frame.x, y: frame.y + frame.h + unit * .05,
      w: width, h: unit * .14, label: cue.label, accent,
      count: Math.max(1, Math.ceil(Array.from(cue.label).length * u)),
    });
  },
});
