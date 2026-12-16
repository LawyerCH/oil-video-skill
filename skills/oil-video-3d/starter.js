const { rail, mount, phase } = OilVideo.three;
const durationSeconds = Math.ceil(Math.max(...cues.map(c => c.end)) * 60) / 60;
mount({
  ratio, duration: durationSeconds,
  track: rail([[0, -32, 17, 6, -8], [durationSeconds, 12, -6, 5]]),
  events: cues.map(({ start: t }) => ({ type: "click", t })),
  setup({ screen, paint }) {
    const panels = cues.map(({ label }) => screen(paint(1536, 768, c => {
      c.fillStyle = "#050911";
      c.fillRect(0, 0, 1536, 768);
      c.font = "bold 180px sans-serif";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillStyle = accent;
      c.fillText(label, 768, 384, 1380);
    }), 2.7));
    return t => {
      const active = Math.max(0, cues.findLastIndex(c => c.start <= t));
      panels.forEach((panel, i) => {
        panel.visible = active === i;
        const { start, end } = cues[i];
        panel.rotation.y = (i % 2 ? -.45 : .45) * (1 - phase(t, start, Math.min(end, start + .45)));
      });
    };
  },
});
