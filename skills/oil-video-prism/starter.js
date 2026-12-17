const { prism, velocityCurve, lerp, clamp } = OilVideo;
const [w, h] = OilVideo.ratios[new URLSearchParams(location.search).get("ratio") || ratio];
const durationSeconds = Math.max(1, Math.ceil(Math.max(...cues.map(c => c.end)) * 60) / 60);
const tl = OilVideo.timeline(durationSeconds, w, h).scene(0, "atelier");
const d = Math.min(w, h), wide = w >= h;

// Authentic Prism warm cream cotton stock + breathing peach-gold & lavender-mist glows
const theme = {
  accent,
  paper: "#f8f3ea",
  card: "#fffdf8",
  warm: "#ebb98e",
  cool: "#b4aedd",
  ink: "#231d2c",
  ...(typeof themeOverrides === "object" ? themeOverrides : {}),
};

const dur = durationSeconds;
const shortFilm = dur <= 1.5;
const cueText = idx => cues[Math.min(idx, cues.length - 1)]?.label ?? "Prism";
const promptLabel = cues.length > 1 ? cueText(1) : cueText(0);
const promptChars = Array.from(promptLabel);

// 8s authentic Prism studio skeleton (scales cleanly for any SRT duration):
// 1. Cream cotton paper + breathing pastel glows + dynamic macro push + frosted spectral prompt typing
// 2. Refractive Cauchy RGB-dispersion `prism.spectral` magical reveal (Before -> After)
// 3. Close-in same-place `compare` split curtain inspection
// 4. Subtle refractive glass prism light sweep + graceful momentum closing (never dead-static)
const tSubmit = dur * 0.28;
const tRevealStart = dur * 0.30;
const tRevealEnd = dur * 0.54;
const tSplitStart = dur * 0.58;
const tSplitMid = dur * 0.69;
const tSplitEnd = dur * 0.79;
const tSweepStart = dur * 0.80;

const cameraKeys = shortFilm
  ? [
      { t: 0, x: 0.50, y: 0.50, zoom: 1.00, rotation: 0 },
      { t: dur, x: 0.50, y: 0.49, zoom: 1.07, rotation: -0.004 },
    ]
  : [
      { t: 0, x: 0.46, y: 0.46, zoom: 1.24, rotation: -0.006 },
      { t: tSubmit * 0.55, x: 0.50, y: 0.49, zoom: 1.00, rotation: 0, through: true },
      { t: tRevealStart, x: 0.50, y: 0.50, zoom: 1.02, rotation: 0.003, through: true },
      { t: tRevealEnd, x: 0.50, y: 0.49, zoom: 1.06, rotation: -0.003, through: true },
      { t: tSplitMid, x: 0.50, y: 0.49, zoom: 1.36, rotation: 0.005, through: true },
      { t: tSweepStart, x: 0.50, y: 0.50, zoom: 0.99, rotation: -0.002, through: true },
      { t: dur, x: 0.50, y: 0.50, zoom: 1.04, rotation: 0 },
    ];

const safeAt = at => Math.min(dur - 0.04, Math.max(0.02, at));
if (shortFilm) {
  tl.beat(0, "breath").beat(safeAt(dur * 0.45), "burst", safeAt(dur * 0.45));
  tl.sound("tone", safeAt(0.04), { freq: 293.66, gain: 0.55 });
  tl.sound("sheen", safeAt(dur * 0.36), { pan: -0.32, endPan: 0.32, gain: 0.72 });
} else {
  tl.beat(0, "breath")
    .beat(safeAt(tRevealStart), "burst", safeAt(tRevealStart))
    .beat(safeAt(tSplitStart), "breath")
    .beat(safeAt(tSweepStart), "hold");
  tl.sound("tone", safeAt(0.04), { freq: 293.66, gain: 0.48 });
  const keyCount = Math.min(9, Math.max(4, promptChars.length));
  const keySpan = Math.max(0.4, tSubmit - 0.38);
  for (let i = 0; i < keyCount; i++) {
    const kt = 0.24 + (i / Math.max(1, keyCount - 1)) * keySpan;
    tl.sound("key", safeAt(kt), { pan: -0.20 + (i / Math.max(1, keyCount - 1)) * 0.40, gain: 0.36 });
  }
  tl.tap("press", "submit", safeAt(tSubmit), { x: 0.74 });
  tl.sound("sheen", safeAt(tRevealStart + 0.08), { pan: -0.38, endPan: 0.38, gain: 0.72 });
  tl.sound("slide", safeAt(tSplitStart), { duration: Math.min(0.75, (tSplitMid - tSplitStart) * 0.9), pan: -0.34, endPan: 0.14 });
  tl.tap("tick", "retract", safeAt(tSplitMid + 0.08));
  tl.sound("glide", safeAt(tSweepStart + 0.06), { gain: 0.52 });
  tl.sound("tone", safeAt(tSweepStart + 0.24), { freq: 440, gain: 0.54 });
}

// High-craft editorial architectural light-study plate (replace with prism.load() photos or real UI slots)
const plateW = 1200, plateH = 760;
const drawEditorialStudy = finished => (ui, r) => {
  const { c, palette } = ui;
  // Base stock
  c.fillStyle = finished ? "#fffdf9" : "#f3efe8";
  c.fillRect(0, 0, r.w, r.h);

  // Architectural gallery composition: warm/cool diffused atmosphere inside the artwork
  if (finished) {
    const sky = c.createLinearGradient(0, 0, r.w, r.h);
    sky.addColorStop(0, "#fff8ef");
    sky.addColorStop(0.52, "#f8e8dc");
    sky.addColorStop(1, "#ebe4f8");
    c.fillStyle = sky;
    c.fillRect(0, 0, r.w, r.h);

    const sun = c.createRadialGradient(r.w * 0.74, r.h * 0.30, 12, r.w * 0.74, r.h * 0.30, r.w * 0.48);
    sun.addColorStop(0, palette.warm + "cc");
    sun.addColorStop(0.55, palette.cool + "48");
    sun.addColorStop(1, palette.cool + "00");
    c.fillStyle = sun;
    c.fillRect(0, 0, r.w, r.h);
  } else {
    // Subtle monochrome drafting grid before spectral reveal
    c.strokeStyle = "rgba(42,36,52,0.08)";
    c.lineWidth = 1.5;
    for (let x = 72; x < r.w; x += 96) {
      c.beginPath(); c.moveTo(x, 48); c.lineTo(x, r.h - 48); c.stroke();
    }
    for (let y = 72; y < r.h; y += 96) {
      c.beginPath(); c.moveTo(48, y); c.lineTo(r.w - 48, y); c.stroke();
    }
  }

  // Editorial header bar
  ui.title(finished ? "Atelier Light" : "Atelier Draft", 68, 126, 76,
    finished ? palette.ink : "#645d6d", { maxWidth: 680 });
  ui.pill(finished ? "EDITION  ·  FINAL" : "RAW  STUDY", finished ? 842 : 914, 68, 28,
    finished ? palette.accent : "#a9a2b0");
  ui.rule(68, 166, r.w - 136, 2);

  // Left editorial column: minimalist architectural arches & light-horizon study
  const archX = 68, archY = 212, archW = 540, archH = 476;
  const cols = [
    finished ? palette.warm : "#dcd7d0",
    finished ? "#f4b9cb" : "#cfcac4",
    finished ? palette.cool : "#c2bdc4",
    finished ? palette.accent : "#aea8b4",
  ];
  cols.forEach((col, i) => {
    const gap = 18;
    const bw = (archW - gap * 3) / 4;
    const bx = archX + i * (bw + gap);
    const bh = archH * (finished ? [0.76, 0.92, 0.84, 1.0][i] : [0.64, 0.72, 0.68, 0.78][i]);
    const by = archY + archH - bh;
    if (finished) {
      const g = c.createLinearGradient(bx, by, bx, archY + archH);
      g.addColorStop(0, col);
      g.addColorStop(1, i === 3 ? "#c7bff7" : "#fff4e6");
      c.fillStyle = g;
    } else {
      c.fillStyle = col;
    }
    c.beginPath();
    c.roundRect(bx, by, bw, bh, finished ? [bw * 0.5, bw * 0.5, 14, 14] : 12);
    c.fill();
  });

  // Right editorial column: large contrast display metric + luminous hairline curve
  const rx = 668, rw = r.w - rx - 68;
  ui.title(finished ? "98.4%" : "62.0%", rx, 318, 118, finished ? palette.ink : "#7a7382", { maxWidth: rw });
  ui.body(finished ? "色彩与光影还原度" : "初始未显影基线", rx, 376, 34,
    finished ? palette.ink + "b8" : "#7e7786", { weight: 500, maxWidth: rw });
  prism.dataCurve(c, { x: rx, y: 426, w: rw, h: 242 },
    finished ? [28, 42, 51, 68, 79, 91, 98] : [28, 34, 38, 45, 51, 56, 62],
    1, {
      theme: palette,
      color: finished ? palette.accent : "#9892a0",
      strokeWidth: finished ? 4.5 : 3,
      fillGlow: finished,
      peakLabel: finished ? "PEAK" : undefined,
    });
};

let paint = null;
window.assetsReady = document.fonts.ready.then(() => {
  const beforeSurf = prism.slotSurface(plateW, plateH, drawEditorialStudy(false), theme);
  const afterSurf = prism.slotSurface(plateW, plateH, drawEditorialStudy(true), theme);
  paint = prism.spectral(beforeSurf, afterSurf, {
    w: plateW, h: plateH, theme, refract: 16, dispersion: 0.044,
  });
});

// Compute responsive gallery plate geometry inside safe margins for both 16:9 and 3:4 / 9:16
const cardW = wide ? Math.min(w * 0.78, d * 1.24) : w * 0.86;
const cardH = Math.min(h * (wide ? 0.64 : 0.44), cardW * (plateH / plateW));
const baseRect = {
  x: (w - cardW) / 2,
  y: (h - cardH) / 2,
  w: cardW,
  h: cardH,
  radius: Math.round(d * 0.022),
};

OilVideo.mount({
  ratio, accent, tl,
  finish: { grain: 0.024, dither: 1, vignette: 0.07, warmth: 0.018 },
  draw(s, t, state, c) {
    const move = (a, b) => velocityCurve((t - a) / Math.max(0.01, b - a));
    const cam = prism.camera(t, cameraKeys, { micro: 0.85 });

    // 1. Cream cotton paper + breathing pastel diffused glows + raking studio light
    prism.studio(c, w, h, theme, { t, fiber: 0.088, beam: 0.14 });
    if (!paint) return;

    const dock = shortFilm
      ? 1 - move(dur * 0.58, dur * 0.92)
      : move(0.08, 0.48) - move(tSubmit + 0.06, tSubmit + 0.54);
    const reveal = shortFilm
      ? move(dur * 0.22, dur * 0.78)
      : move(tRevealStart, tRevealEnd);
    const split = shortFilm
      ? 0
      : 0.56 * (move(tSplitStart, tSplitMid) - move(tSplitMid + 0.08, tSplitEnd));
    const sweepU = shortFilm
      ? move(dur * 0.42, dur * 0.96)
      : move(tSweepStart, dur * 0.96);

    const frame = {
      ...baseRect,
      y: baseRect.y - dock * d * (wide ? 0.068 : 0.055),
    };

    prism.applyCamera(c, w, h, cam, () => {
      s.entity("atelier-plate", "image", frame.x, frame.y, frame.w, frame.h);

      // 2. Physical paper plate with dual-layer directional shadow + refractive spectral reveal & compare
      prism.cardSlot(c, frame, { theme, shadow: d * 0.075 }, (ui, box) => {
        paint(ui.c, box, reveal, split);
        if (split > 0.005) {
          const sx = box.w * split;
          ui.c.save();
          ui.c.fillStyle = "#fffdf8";
          ui.c.shadowColor = "rgba(32,22,44,0.42)";
          ui.c.shadowBlur = 12;
          ui.c.fillRect(sx - 2, 0, 4, box.h);
          ui.c.beginPath();
          ui.c.arc(sx, box.h * 0.5, d * 0.026, 0, Math.PI * 2);
          ui.c.fill();
          ui.c.shadowColor = "transparent";
          ui.c.fillStyle = theme.ink;
          for (const dx of [-5, 2]) ui.c.fillRect(sx + dx, box.h * 0.5 - 9, 3, 18);
          ui.c.restore();
        }
      });

      // Subtle compare labels beneath the plate during same-place curtain inspection
      const compareAlpha = shortFilm ? 0 : move(tSplitStart + 0.12, tSplitStart + 0.34) - move(tSplitEnd - 0.22, tSplitEnd);
      if (compareAlpha > 0.01) {
        c.save();
        c.globalAlpha *= compareAlpha;
        c.font = "500 " + Math.round(d * 0.032) + "px " + (theme.sans || '"PingFang SC", sans-serif');
        c.fillStyle = theme.ink + "cc";
        c.textAlign = "left";
        c.fillText("原稿", frame.x + 6, frame.y + frame.h + d * 0.056);
        c.textAlign = "right";
        c.fillText("显影成品", frame.x + frame.w - 6, frame.y + frame.h + d * 0.056);
        c.restore();
      }

      // 3. Subtle refractive glass prism light sweep across the finished plate on closing
      if (sweepU > 0.01 && sweepU < 0.99) {
        const env = Math.sin(Math.PI * sweepU);
        prism.optic(c, {
          shape: "bar",
          cx: lerp(frame.x + frame.w * 0.14, frame.x + frame.w * 0.88, sweepU),
          cy: frame.y + frame.h * 0.5,
          w: d * 0.15,
          h: frame.h * 1.12,
          angle: lerp(-0.22, -0.14, sweepU),
          refract: 22 * env,
          dispersion: 0.44 * env,
          fresnel: 0.88 * env,
          caustics: 0.68 * env,
        });
      }

      // 4. Frosted spectral prompt bar floating cleanly below the plate during Act 1
      if (dock > 0.01) {
        c.save();
        c.globalAlpha *= dock;
        const pw = Math.min(w * 0.76, d * 0.94);
        const ph = Math.min(d * 0.115, (h - (frame.y + frame.h)) * 0.56);
        const py = Math.min(h - ph - d * 0.04, frame.y + frame.h + d * (0.042 - 0.018 * dock));
        const typeFrac = shortFilm ? 1 : clamp((t - 0.22) / Math.max(0.35, tSubmit - 0.36));
        const press = shortFilm ? 0 : move(tSubmit - 0.12, tSubmit) - move(tSubmit, tSubmit + 0.16);
        prism.prompt(c, {
          x: (w - pw) / 2,
          y: py,
          w: pw,
          h: ph,
          label: promptLabel,
          count: Math.max(1, Math.round(promptChars.length * typeFrac)),
          press,
          accent,
          theme,
        });
        c.restore();
      }

      // 5. Graceful closing editorial tagline beneath the plate (motion-driven, never dead-static)
      const signAlpha = shortFilm ? 0 : move(tSweepStart + 0.18, tSweepStart + 0.65);
      if (signAlpha > 0.01) {
        const closing = cueText(cues.length - 1);
        const chars = Array.from(closing).length;
        const size = Math.min(d * 0.056, (frame.w * 0.78) / Math.max(4, chars * 1.04));
        prism.headline(c, {
          text: closing,
          x: w * 0.5,
          y: Math.min(h - d * 0.05, frame.y + frame.h + d * 0.082),
          size,
          align: "center",
          maxWidth: frame.w * 0.84,
          progress: signAlpha,
          theme,
        });
      }
    });
  },
});
window.assetsReady.then(() => window.draw(0));
