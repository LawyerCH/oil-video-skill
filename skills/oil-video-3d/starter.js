const { rail, mount, phase } = OilVideo.three;
const durationSeconds = Math.ceil(Math.max(...cues.map(c => c.end)) * 60) / 60;
const activeCue = t => Math.max(0, cues.findLastIndex(c => c.start <= t));

// Distribute camera keyframes across the full duration so long films stay kinetic.
function buildRail() {
  if (durationSeconds <= 15 && cues.length <= 5) {
    return rail([
      [0, -46, 15, 5.6, -8],
      [durationSeconds * .26, 0, 0, 5.2],
      [durationSeconds * .76, 0, 0, 4.65],
      [durationSeconds, 24, 11, 5.8, 3],
    ]);
  }
  const steps = Math.max(4, Math.min(24, Math.ceil(durationSeconds / 15)));
  const keys = [[0, -40, 14, 5.6, -6]];
  for (let i = 1; i < steps; i++) {
    const t = durationSeconds * i / steps;
    const sign = i % 2 ? 1 : -1;
    keys.push([t, sign * (14 + (i % 3) * 6), (i % 2 ? 6 : -4), 4.7 + (i % 3) * .35, sign * -2]);
  }
  keys.push([durationSeconds, 22, 10, 5.7, 3]);
  return rail(keys, { continuous: true });
}

// Replace this slot with the product view. All coordinates are texture pixels.
function timeline({ text, rect, palette: p }, w, h, t) {
  const index = activeCue(t);
  const { start, end, label } = cues[index];
  const progress = THREE.MathUtils.clamp((t - start) / Math.max(0.01, end - start), 0, 1);
  rect(0, 0, w, h, p.base);
  rect(80, 76, 28, 28, p.accent, 14);
  text("STUDIO", 134, 92, 40);
  text((index + 1) + "  /  " + cues.length, w - 80, 92, 38,
    { align: "right", family: "monospace", color: p.muted });
  text(label, w / 2, h / 2, 132, { align: "center", maxWidth: w - 160 });
  rect(80, h - 96, w - 160, 18, p.line, 9);
  rect(80, h - 96, (w - 160) * progress, 18, p.accent, 9);
}

mount({
  ratio, accent, duration: durationSeconds, preset: "cobalt-lab",
  ...(typeof palette === "object" ? { palette } : {}),
  track: buildRail(),
  events: cues.map(({ start: t }) => ({ type: "click", t })),
  setup({ canvasScreen, glassCard, aspect }) {
    const width = 2.65 * Math.min(1.7, Math.max(1, aspect));
    const screen = canvasScreen({ width, pxW: 1440, pxH: 720, draw: timeline });
    const back = glassCard({ width: width + .28, height: width / 2 + .28, parent: screen });
    return t => {
      const { start, end } = cues[activeCue(t)];
      const settle = phase(t, start, Math.min(end, start + .42));
      screen.rotation.y = .15 * (1 - settle);
      back.position.z = -.17 - .28 * (1 - settle);
    };
  },
});
