const duration = Math.max(1, Math.ceil(Math.max(...cues.map(c => c.end)) * 60) / 60);
const colors = [accent, "#457DFF", "#9778FF"];
const baseBg = typeof background === "string" ? background : "#03050A";
const totalFrames = Math.max(60, Math.round(duration * 60));
const cueAt = idx => cues[Math.min(idx, cues.length - 1)]?.label ?? "Aurora";

// 6s 4-shot dark-field optical skeleton (adapts cleanly to any SRT length):
// 1. True-black volumetric beam opening + oversized self-luminous display type
// 2. Macro particle convergence illuminated by causal focal light
// 3. Offset refractive optical glass focus (no list rows, no progress bars)
// 4. Signal stream momentum convergence closing
const split = totalFrames < 90
  ? [totalFrames]
  : [
      Math.round(totalFrames * 0.25),
      Math.round(totalFrames * 0.28),
      Math.round(totalFrames * 0.25),
      totalFrames - Math.round(totalFrames * 0.25) - Math.round(totalFrames * 0.28) - Math.round(totalFrames * 0.25),
    ];

const beats = split.map((frames, idx) => {
  const sec = frames / 60;
  const safeSound = at => Math.max(0.02, Math.min(sec - 0.04, at));
  if (idx === 0) {
    return {
      frames,
      kind: "breath",
      camera: [
        { t: 0, z: -3.2, yaw: -4, pitch: 2 },
        { t: sec, z: -2.85, yaw: 2, pitch: 0 },
      ],
      sounds: [
        [safeSound(0.05), "tone", { freq: 220, gain: 0.62 }],
        ...(sec >= 0.6 ? [[safeSound(sec * 0.55), "sheen", { gain: 0.52 }]] : []),
      ],
      draw(s, t) {
        const u = OilVideo.clamp(t / Math.max(0.25, sec * 0.72));
        const label = cueAt(0);
        const chars = Array.from(label).length;
        // Directional volumetric beam slicing through true black with occluder light gap
        s.volumetricBeam({
          x: s.w * 0.12,
          y: s.h * 0.06,
          angle: 0.68 + 0.06 * Math.sin(t * 0.9),
          spread: 0.30,
          color: colors[0],
          secondary: colors[2],
          strength: 0.72,
          occluders: [{ x: s.w * 0.36, y: s.h * 0.34, w: s.d * 0.14, h: s.d * 0.045 }],
          fogLayers: 3,
        });
        s.luminousText({
          key: "open-word",
          text: label,
          x: s.portrait ? s.w * 0.5 : s.w * 0.11,
          y: s.h * 0.54,
          align: s.portrait ? "center" : "left",
          size: Math.min(s.d * 0.19, (s.w * 0.78) / Math.max(4, chars * 0.92)),
          maxWidth: s.w * 0.80,
          glowColor: colors[0],
          intensity: 0.88,
          progress: u,
        });
      },
    };
  }
  if (idx === 1) {
    return {
      frames,
      join: "dive",
      wash: Math.min(0.24, sec * 0.28),
      kind: "burst",
      accent: true,
      camera: [
        { t: 0, z: -2.35, yaw: 14, pitch: -4, focus: 2.2, aperture: 0.9 },
        { t: sec, z: -1.62, yaw: -6, pitch: 3, focus: 1.65, aperture: 0.55 },
      ],
      sounds: [[safeSound(0.08), "bump", { gain: 0.78 }]],
      draw(s, t) {
        const gather = OilVideo.clamp(t / Math.max(0.2, sec * 0.82));
        const fx = s.w * 0.54, fy = s.h * 0.50;
        s.focalLight({ x: fx, y: fy, color: colors[0], secondary: colors[1], radius: s.d * 0.44, strength: 0.78, beamAngle: 0.45 });
        s.points({
          key: "converge-swarm",
          shape: "converge",
          converge: gather,
          x: fx,
          y: fy,
          radius: s.d * 0.44,
          density: 46,
          bleed: true,
          lightSource: "auto",
          colors,
        });
      },
    };
  }
  if (idx === 2) {
    return {
      frames,
      join: "rack",
      wash: Math.min(0.28, sec * 0.30),
      kind: "breath",
      camera: [
        { t: 0, z: -3.05, yaw: -9, pitch: 2 },
        { t: sec, z: -2.75, yaw: 5, pitch: -1 },
      ],
      sounds: [[safeSound(0.12), "sheen", { gain: 0.65 }]],
      draw(s, t) {
        const settle = OilVideo.ease.snap(t / Math.max(0.3, sec * 0.65));
        const label = cueAt(Math.min(2, cues.length - 1));
        const chars = Array.from(label).length;
        // Beam originates off-left and refracts through the offset optical glass slab
        s.volumetricBeam({
          x: s.w * 0.08,
          y: s.h * 0.82,
          angle: -0.44 + 0.08 * settle,
          spread: 0.32,
          color: colors[0],
          secondary: colors[2],
          strength: 0.68,
          fogLayers: 2,
        });
        s.glassSlot({
          key: "optical-focus",
          layout: s.portrait ? "bleed-right" : "offset-right",
          yaw: -20 + 8 * settle,
          pitch: 3,
          aperture: 0.34 - 0.24 * settle,
          ambient: colors[0],
          palette: typeof slotPalette === "object" ? slotPalette : undefined,
          slot(ui, { w, h }) {
            ui.text(label, {
              x: w * 0.10,
              y: h * 0.46,
              size: Math.min(h * 0.22, (w * 0.78) / Math.max(4, chars * 0.9)),
              weight: 700,
              width: w * 0.80,
            });
            ui.text("OPTICAL FOCUS", {
              x: w * 0.10,
              y: h * 0.74,
              size: Math.min(h * 0.085, w * 0.048),
              color: ui.palette.muted,
              width: w * 0.78,
            });
          },
        });
      },
    };
  }
  return {
    frames,
    join: "wave",
    wash: Math.min(0.24, sec * 0.28),
    kind: "hold",
    camera: [
      { t: 0, z: -2.95, yaw: 6, pitch: -2 },
      { t: sec, z: -2.65, yaw: 0, pitch: 0 },
    ],
    sounds: [[safeSound(0.06), "tone", { freq: 440, gain: 0.66 }]],
    draw(s, t) {
      const u = OilVideo.clamp(t / Math.max(0.2, sec * 0.68));
      const closing = cueAt(cues.length - 1);
      const chars = Array.from(closing).length;
      s.focalLight({
        x: s.w * 0.5,
        y: s.h * 0.48,
        color: colors[0],
        secondary: colors[2],
        radius: s.d * 0.46,
        strength: 0.72 * (0.45 + 0.55 * u),
        beamAngle: -0.35,
      });
      s.points({
        key: "closing-stream",
        shape: "stream",
        strands: 4,
        x: s.w * 0.5,
        y: s.h * 0.70,
        radius: s.d * 0.42,
        density: 32,
        bleed: true,
        lightSource: "auto",
        colors,
      });
      s.luminousText({
        key: "closing-word",
        text: closing,
        x: s.w * 0.5,
        y: s.h * 0.46,
        align: "center",
        size: Math.min(s.d * 0.185, (s.w * 0.76) / Math.max(4, chars * 0.92)),
        maxWidth: s.w * 0.78,
        glowColor: colors[0],
        intensity: 0.92,
        progress: u,
      });
    },
  };
});

OilVideo.mount({
  ...OilVideo.lightSequence(beats),
  ratio,
  manual: true,
  colors,
  background: baseBg,
  aurora: false,
  dust: false,
  bloom: { strength: 0.12, threshold: 0.60 },
  finish: { grain: 0.018, dither: 1, vignette: 0.14 },
  bgm: "aurora-pulse",
});
