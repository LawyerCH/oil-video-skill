const duration = Math.max(1, Math.ceil(Math.max(...cues.map(c => c.end)) * 60) / 60);
const colors = [accent, "#457DFF", "#9778FF"];
const coral = "#FF6E40";
const baseBg = typeof background === "string" ? background : "#02050C";
const totalFrames = Math.max(60, Math.round(duration * 60));
const cueAt = idx => cues[Math.min(idx, cues.length - 1)]?.label ?? "Aurora";

// Fit display text cleanly inside maxWidth without triggering compressed-text warnings
const fitSize = (text, maxEm, maxW) => {
  const chars = Array.from(String(text || "")).length;
  return Math.max(18, Math.min(maxEm, (maxW * 0.90) / Math.max(3, chars * 1.04)));
};

// 8s authentic Aurora studio skeleton (scales proportionally for any SRT duration):
// 1. Flowing edge aurora + breathing 3D dot-matrix orb + soft aurora veil opening
// 2. Optical `dive` through the orb into convergent particle stream
// 3. 24-tap aperture bokeh `rack` into asymmetric refractive dark-glass focal viewport (with warm coral edge spill)
// 4. Silky `iris` transition into flowing signal ribbons + momentum-driven luminous closing
const split = totalFrames < 90
  ? [totalFrames]
  : [
      Math.round(totalFrames * 0.25),
      Math.round(totalFrames * 0.27),
      Math.round(totalFrames * 0.27),
      totalFrames - Math.round(totalFrames * 0.25) - Math.round(totalFrames * 0.27) - Math.round(totalFrames * 0.27),
    ];

const beats = split.map((frames, idx) => {
  const sec = frames / 60;
  const safeSound = at => Math.max(0.02, Math.min(sec - 0.04, at));

  if (idx === 0) {
    return {
      frames,
      kind: "breath",
      camera: [
        { t: 0, z: -3.18, yaw: -5, pitch: 2 },
        { t: sec, z: -2.76, yaw: 3, pitch: -1 },
      ],
      sounds: [
        [safeSound(0.02), "pad", { duration: Math.min(1.85, Math.max(0.45, sec * 0.85)), freq: 164.81, gain: 0.56 }],
        [safeSound(0.05), "tone", { freq: 220, gain: 0.54 }],
        ...(sec >= 0.8 ? [[safeSound(sec * 0.62), "sheen", { gain: 0.44 }]] : []),
      ],
      draw(s, t) {
        const rise = OilVideo.ease.snap(t / Math.max(0.28, sec * 0.42));
        const divePrep = OilVideo.ease.smooth((t - sec * 0.68) / Math.max(0.18, sec * 0.32));
        const label = cueAt(0);
        const wide = !s.portrait;
        // Soft wide off-frame aurora light curtain (never a sharp laser triangle)
        s.volumetricBeam({
          x: -s.w * 0.04,
          y: s.h * 0.14,
          angle: 0.36 + 0.05 * Math.sin(s.at * 0.6),
          spread: 0.36,
          color: colors[0],
          secondary: colors[2],
          strength: 0.32,
          fogLayers: 2,
        });
        const orbX = wide ? s.w * 0.66 : s.w * 0.50;
        const orbY = (wide ? s.h * 0.54 : s.h * 0.60) + s.d * 0.06 * (1 - rise);
        s.focalLight({
          x: orbX,
          y: orbY,
          color: colors[1],
          secondary: colors[0],
          radius: s.d * (0.36 + 0.05 * rise),
          strength: 0.42,
        });
        // Signature refA breathing 3D dot-matrix orb
        s.points({
          key: "breath-orb",
          x: orbX,
          y: orbY,
          radius: s.d * (0.20 + 0.055 * rise + 0.10 * divePrep),
          count: 3456,
          bleed: true,
          colors: [colors[0], "#41BFFF", colors[2]],
          intensity: 1.04,
          shape(i) {
            const lat = (Math.floor(i / 72) - 23.5) * Math.PI / 50;
            const az = 2 * Math.PI * (i % 72) / 72 + s.at * 0.68 + 0.64 * lat;
            const r = Math.cos(lat);
            const depth = r * Math.sin(az);
            const wave = Math.max(0, Math.cos(az * 2 - lat * 3 - s.at * 2.8));
            return [r * Math.cos(az), Math.sin(lat), depth, (0.38 + 0.86 * wave) * (0.68 - 0.48 * depth), 0.24];
          },
        });
        const textMaxW = wide ? s.w * 0.38 : s.w * 0.80;
        s.luminousText({
          key: "open-word",
          text: label,
          x: wide ? s.w * 0.11 : s.w * 0.50,
          y: wide ? s.h * 0.48 : s.h * 0.22,
          align: wide ? "left" : "center",
          size: fitSize(label, wide ? s.d * 0.132 : s.d * 0.115, textMaxW),
          maxWidth: textMaxW,
          glowColor: colors[0],
          intensity: 0.80,
          progress: rise,
        });
      },
    };
  }

  if (idx === 1) {
    return {
      frames,
      join: "dive",
      wash: Math.min(0.26, sec * 0.26),
      kind: "breath",
      camera: [
        { t: 0, z: -2.42, yaw: 12, pitch: -4, focus: 2.2, aperture: 0.82 },
        { t: sec, z: -1.68, yaw: -5, pitch: 2, focus: 1.72, aperture: 0.46 },
      ],
      sounds: [
        [safeSound(0.06), "sheen", { duration: 0.65, gain: 0.54 }],
        [safeSound(sec * 0.55), "bump", { gain: 0.66 }],
      ],
      draw(s, t) {
        const gather = OilVideo.clamp(t / Math.max(0.25, sec * 0.82));
        const label = cueAt(1);
        const wide = !s.portrait;
        const fx = s.w * 0.50, fy = wide ? s.h * 0.60 : s.h * 0.58;
        s.focalLight({
          x: fx,
          y: fy,
          color: colors[0],
          secondary: colors[1],
          radius: s.d * 0.36,
          strength: 0.52,
        });
        // Cap converge at 0.82 so particles stay ethereal and luminous without colliding with the headline
        s.points({
          key: "converge-field",
          shape: "converge",
          converge: gather * 0.82,
          x: fx,
          y: fy,
          radius: s.d * 0.30,
          density: 40,
          bleed: true,
          lightSource: "auto",
          colors,
        });
        const maxW = s.w * 0.76;
        s.luminousText({
          key: "build-word",
          text: label,
          x: s.w * 0.50,
          y: wide ? s.h * 0.16 : s.h * 0.19,
          align: "center",
          size: fitSize(label, s.d * 0.094, maxW),
          maxWidth: maxW,
          glowColor: colors[1],
          intensity: 0.74,
          progress: OilVideo.ease.snap(t / Math.max(0.25, sec * 0.42)),
        });
      },
    };
  }

  if (idx === 2) {
    return {
      frames,
      join: "rack",
      wash: Math.min(0.28, sec * 0.28),
      kind: "burst",
      accent: true,
      light: coral,
      camera: [
        { t: 0, z: -3.05, yaw: -8, pitch: 2 },
        { t: sec, z: -2.72, yaw: 4, pitch: -1 },
      ],
      sounds: [
        [safeSound(0.05), "bump", { gain: 0.74 }],
        [safeSound(0.18), "sheen", { duration: 0.72, gain: 0.56 }],
        ...(sec >= 1.0 ? [[safeSound(sec * 0.58), "click", { gain: 0.62 }]] : []),
      ],
      draw(s, t) {
        const settle = OilVideo.ease.snap(t / Math.max(0.32, sec * 0.58));
        const pulse = OilVideo.ease.smooth((t - sec * 0.35) / Math.max(0.25, sec * 0.42));
        const label = cueAt(Math.min(2, cues.length - 1));
        const wide = !s.portrait;
        // Soft off-frame aurora curtain + warm coral edge spill refracted by the optical glass slab
        s.volumetricBeam({
          x: s.w * 1.04,
          y: s.h * 0.64,
          angle: Math.PI - 0.32 + 0.06 * settle,
          spread: 0.38,
          color: coral,
          secondary: colors[2],
          strength: 0.46,
          fogLayers: 2,
        });
        const textMaxW = wide ? s.w * 0.32 : s.w * 0.80;
        s.luminousText({
          key: "focus-title",
          text: label,
          x: wide ? s.w * 0.11 : s.w * 0.50,
          y: wide ? s.h * 0.48 : s.h * 0.20,
          align: wide ? "left" : "center",
          size: fitSize(label, wide ? s.d * 0.112 : s.d * 0.098, textMaxW),
          maxWidth: textMaxW,
          glowColor: colors[0],
          intensity: 0.76,
          progress: settle,
        });
        const glassOpts = wide
          ? { layout: "offset-right", yaw: -20 + 10 * settle, pitch: 3 }
          : { x: s.w * 0.52, y: s.h * 0.58, w: s.d * 0.84, h: s.d * 0.54, yaw: -16 + 10 * settle, pitch: 2 };
        s.glassSlot({
          key: "optical-viewport",
          ...glassOpts,
          aperture: 0.36 - 0.28 * settle,
          refract: 0.78,
          dispersion: 0.9,
          thickness: 1.2,
          ambient: coral,
          scan: { at: 0.18, duration: 1.0, gain: 0.09 },
          palette: typeof slotPalette === "object" ? slotPalette : undefined,
          slot(ui, { w, h }) {
            const metric = (0.4 + 0.8 * (1 - pulse)).toFixed(1) + " ms";
            ui.text(metric, {
              x: w * 0.09,
              y: h * 0.34,
              size: Math.min(h * 0.27, w * 0.19),
              weight: 700,
              width: w * 0.82,
            });
            ui.pill({
              x: w * 0.64,
              y: h * 0.14,
              w: w * 0.27,
              h: h * 0.15,
              label: pulse > 0.55 ? "LIVE" : "SYNC",
              active: pulse > 0.55,
            });
            ui.sparkline({
              x: w * 0.09,
              y: h * 0.54,
              w: w * 0.82,
              h: h * 0.34,
              values: [0.76, 0.68, 0.72, 0.48, 0.52, 0.34, 0.26, 0.18 + 0.16 * (1 - pulse)],
              color: colors[0],
            });
          },
        });
      },
    };
  }

  return {
    frames,
    join: "iris",
    wash: Math.min(0.26, sec * 0.26),
    kind: "hold",
    camera: [
      { t: 0, z: -2.96, yaw: 5, pitch: -2 },
      { t: sec, z: -2.62, yaw: 0, pitch: 0 },
    ],
    sounds: [220, 330, 440].map((freq, i) => [
      safeSound(0.08 + i * 0.05),
      "tone",
      { freq, duration: Math.min(1.2, sec * 0.75), gain: 0.44 - i * 0.06 },
    ]),
    draw(s, t) {
      const u = OilVideo.clamp(t / Math.max(0.22, sec * 0.56));
      const closing = cueAt(cues.length - 1);
      s.focalLight({
        x: s.w * 0.50,
        y: s.h * 0.40,
        color: colors[0],
        secondary: colors[2],
        radius: s.d * 0.44,
        strength: 0.52 * (0.42 + 0.58 * u),
      });
      s.points({
        key: "closing-stream",
        shape: "stream",
        strands: 5,
        x: s.w * 0.50,
        y: s.h * 0.76,
        radius: s.d * 0.34,
        density: 34,
        bleed: true,
        lightSource: "auto",
        colors,
      });
      const maxW = s.w * 0.78;
      s.luminousText({
        key: "closing-word",
        text: closing,
        x: s.w * 0.50,
        y: s.h * 0.39,
        align: "center",
        size: fitSize(closing, s.d * 0.165, maxW),
        maxWidth: maxW,
        glowColor: colors[0],
        intensity: 0.88,
        progress: u,
      });
    },
  };
});

// Flowing edge aurora travel across every scene so the deep dark center stays rich
// while cyan / blue / violet / coral edges breathe continuously through edits.
const sequence = OilVideo.lightSequence(beats);
for (const scene of sequence.scenes) {
  const paint = scene.draw;
  scene.draw = (s, t, u) => {
    const phase = s.at * 0.88;
    const warmWindow = duration >= 3
      ? OilVideo.ease.smooth((s.at - duration * 0.48) / 0.55)
        * (1 - OilVideo.ease.smooth((s.at - duration * 0.80) / 0.55))
      : 0;
    s.glow(s.w * (0.52 + 0.40 * Math.cos(phase)), 0, s.w * 0.72, s.d * 0.48, colors[1], 0.34);
    s.glow(s.w * (0.48 - 0.42 * Math.cos(phase)), s.h, s.w * 0.78, s.d * 0.54, colors[0], 0.34 * (1 - 0.55 * warmWindow));
    if (warmWindow > 0.01) {
      s.glow(s.w * 0.98, s.h * 0.58, s.w * 0.50, s.h * 0.74, coral, 0.48 * warmWindow);
    }
    paint(s, t, u);
  };
}

OilVideo.mount({
  ...sequence,
  ratio,
  manual: true,
  colors,
  background: baseBg,
  aurora: { strength: 0.64, speed: 0.72 },
  dust: false,
  bloom: { strength: 0.115, threshold: 0.62 },
  finish: { grain: 0.018, dither: 1, vignette: 0.14 },
  bgm: { preset: "aurora-pulse", bpm: 96, energy: 0.50, duck: true },
});
