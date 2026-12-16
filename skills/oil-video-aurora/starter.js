const duration = Math.ceil(Math.max(...cues.map(c => c.end)) * 60) / 60;
const colors = [accent, "#457DFF", "#9778FF"];
const joins = ["pan", "dive", "rack", "slit", "wave"];
const totalFrames = Math.max(1, Math.round(duration * 60));
const groupSize = cues.length <= 6 ? 1 : Math.ceil(cues.length / 8);
const groups = [];
for (let i = 0; i < cues.length; i += groupSize) groups.push(cues.slice(i, i + groupSize));

let cursor = 0;
const beats = groups.map((group, gi) => {
  const startFrame = cursor;
  const endFrame = gi === groups.length - 1
    ? totalFrames
    : Math.max(startFrame + 12, Math.min(totalFrames - (groups.length - 1 - gi) * 12,
        Math.round(groups[gi + 1][0].start * 60)));
  cursor = endFrame;
  const startSec = startFrame / 60;
  const frames = endFrame - startFrame;
  const sceneDur = frames / 60;
  const sounds = group.map((c, idx) => {
    const rel = Math.max(0, Math.min(sceneDur - 0.05, c.start - startSec));
    return [rel, "tone", { freq: [220, 330, 440][(gi * groupSize + idx) % 3] }];
  });
  return {
    frames,
    join: gi ? joins[(gi - 1) % joins.length] : undefined,
    wash: gi ? Math.min(0.18, sceneDur * 0.25) : undefined,
    kind: gi === groups.length - 1 && groups.length > 1 ? "hold" : "breath",
    camera: [
      { t: 0, z: -3.15 + (gi % 2 ? 0.1 : -0.1), yaw: (gi % 2 ? -5 : 5) },
      { t: sceneDur, z: -2.85, yaw: 0 },
    ],
    sounds,
    draw(s, t) {
      const at = startSec + t;
      const index = Math.max(0, cues.findLastIndex(c => c.start <= at));
      const cue = cues[index];
      const chars = Array.from(cue?.label ?? "");
      const span = Math.max(0.18, Math.min(0.65, (cue.end - cue.start) * 0.6));
      const progress = OilVideo.ease.snap((at - cue.start) / span);
      const wide = !s.portrait;
      if (cue) s.kineticText({
        key: "caption-" + gi, text: cue.label, y: s.h * (wide ? .20 : .27),
        size: Math.min(s.d * .095, s.w * .78 / Math.max(4, chars.length * 0.85)),
        w: .84 * s.w, progress, zoom: 1.12,
      });
      const cardW = Math.min(0.84 * s.w, 1.24 * s.d);
      const cardH = Math.min(0.46 * s.h, cardW * 0.44);
      const tilt = (gi % 2 ? 1 : -1) * (16 - 14 * OilVideo.ease.snap(t / .7));
      s.glassSlot({
        key: "preview", w: cardW, h: cardH, y: s.h * (wide ? .60 : .59),
        yaw: tilt, focus: .5, aperture: .12,
        ambient: colors[gi % colors.length],
        palette: typeof slotPalette === "object" ? slotPalette : undefined,
        slot(ui, { w, h }) {
          const x = .07 * w;
          ui.text("Aurora", { x, y: h * .24, size: ui.type.title });
          ui.pill({
            x: .69 * w, y: h * .14, w: .24 * w, h: h * .20,
            label: String(index + 1) + " / " + cues.length, active: true,
          });
          ui.input({
            x, y: h * .50, w: w * .86, h: h * .34,
            value: chars.slice(0, Math.max(1, Math.ceil(progress * chars.length))).join(""),
          });
        },
      });
    },
  };
});

OilVideo.mount({
  ...OilVideo.lightSequence(beats),
  ratio, manual: true, colors,
  ...(typeof background === "string" ? { background } : {}),
  aurora: { strength: .62, speed: .71 }, dust: false,
  bgm: "aurora-pulse", bloom: { strength: .11, threshold: .64 },
});
