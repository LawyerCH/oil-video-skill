const { prism, velocityCurve, ease, lerp, clamp } = OilVideo;
const [w, h] = OilVideo.ratios[new URLSearchParams(location.search).get("ratio") || ratio];
const durationSeconds = Math.max(1, Math.ceil(Math.max(...cues.map(c => c.end)) * 60) / 60);
const tl = OilVideo.timeline(durationSeconds, w, h).scene(0, "editorial");
const d = Math.min(w, h), wide = w >= h;
const theme = {
  accent,
  paper: "#f6f0e4",
  card: "#fffdf8",
  warm: "#e7b485",
  cool: "#b4afd9",
  ink: "#1e1a24",
  ...(typeof themeOverrides === "object" ? themeOverrides : {}),
};

// 6s 4-shot editorial skeleton (scales proportionally for custom SRT durations):
// 1. Display serif opening on textured cotton stock
// 2. Macro optical prism bar sweeping across high-contrast editorial composition
// 3. Physical paper fold revealing an illuminated hairline curve
// 4. Crystal sphere caustic convergence closing (no prompt box, no table card)
const dur = durationSeconds;
const cut1 = dur * 0.25;
const cut2 = dur * 0.53;
const cut3 = dur * 0.78;
const beatTimes = [0, cut1, cut2, cut3];

const cameraKeys = [
  { t: 0, x: 0.5, y: 0.5, zoom: 1.0, rotation: 0 },
  { t: cut1 * 0.92, x: 0.49, y: 0.49, zoom: 1.08, rotation: -0.005, through: true },
  { t: cut1 + (cut2 - cut1) * 0.12, x: 0.48, y: 0.5, zoom: 1.46, rotation: 0.012 },
  { t: cut2 * 0.96, x: 0.53, y: 0.5, zoom: 1.54, rotation: -0.008 },
  { t: cut2 + (cut3 - cut2) * 0.14, x: 0.5, y: 0.5, zoom: 0.98, rotation: 0 },
  { t: cut3 * 0.95, x: 0.51, y: 0.49, zoom: 1.04, rotation: 0.004, through: true },
  { t: dur, x: 0.5, y: 0.5, zoom: 1.18, rotation: 0 },
];

const safeAt = at => Math.min(dur - 0.04, Math.max(0.02, at));
tl.beat(0).beat(cut1, "burst").beat(cut2, "breath").beat(cut3, "hold");
tl.sound("tone", safeAt(0.04), { freq: 293.66, gain: 0.52 });
if (dur >= 1.5) {
  tl.sound("sheen", safeAt(cut1 + 0.08), { pan: -0.32, endPan: 0.34, gain: 0.68 });
  tl.sound("slide", safeAt(cut2 + 0.04), { duration: Math.min(0.45, (cut3 - cut2) * 0.45), gain: 0.56 });
  tl.sound("tone", safeAt(cut3 + 0.06), { freq: 440, gain: 0.6 });
} else {
  tl.sound("sheen", safeAt(dur * 0.45), { gain: 0.6 });
}

const curveData = [18, 26, 33, 45, 58, 72, 86, 94, 89, 97];
const cueText = idx => cues[Math.min(idx, cues.length - 1)]?.label ?? "Prism";

window.assetsReady = document.fonts.ready;

OilVideo.mount({
  ratio, accent, tl,
  finish: { grain: 0.025, dither: 1, vignette: 0.075 },
  draw(s, t, state, c) {
    const cam = prism.camera(t, cameraKeys, { micro: 0.9 });
    prism.studio(c, w, h, theme, { t, fiber: 0.09, beam: 0.18 });

    const shot = t < cut1 ? 0 : t < cut2 ? 1 : t < cut3 ? 2 : 3;
    const shotStart = beatTimes[shot];
    const shotEnd = shot < 3 ? beatTimes[shot + 1] : dur;
    const localU = clamp((t - shotStart) / Math.max(0.01, shotEnd - shotStart));

    prism.applyCamera(c, w, h, cam, () => {
      if (shot === 0) {
        // Shot 1: Wide cotton paper canvas + oversized editorial serif opening
        const padX = w * 0.10;
        const size = Math.min(d * 0.175, (w * 0.78) / Math.max(4, Array.from(cueText(0)).length * 0.92));
        c.fillStyle = theme.accent;
        c.fillRect(padX, h * 0.34, d * 0.07 * velocityCurve(localU * 1.8), Math.max(3, d * 0.004));
        prism.headline(c, {
          text: cueText(0),
          x: padX,
          y: h * 0.54,
          size,
          maxWidth: w * 0.80,
          progress: velocityCurve(localU * 1.45),
          theme,
        });
        c.fillStyle = theme.ink + "99";
        c.font = '500 ' + Math.round(d * 0.03) + 'px ' + (theme.sans || '"PingFang SC", sans-serif');
        c.fillText("EDITION   /   PAPER & LIGHT", padX, h * 0.65);
      } else if (shot === 1) {
        // Shot 2: Macro optical prism bar sweeping across high-contrast ink & typography
        const sweep = velocityCurve(localU);
        const plateW = w * 0.72, plateH = h * 0.52;
        const px = (w - plateW) / 2, py = (h - plateH) / 2;
        prism.sheet(c, { x: px, y: py, w: plateW, h: plateH, radius: 6 }, { theme, elevation: 1.1 }, (ui, r) => {
          ui.c.fillStyle = theme.ink;
          ui.c.fillRect(0, 0, r.w * 0.44, r.h);
          ui.c.fillStyle = theme.accent;
          ui.c.fillRect(r.w * 0.44, 0, r.w * 0.018, r.h);
          ui.title("OPTIC", r.w * 0.08, r.h * 0.58, Math.min(r.h * 0.34, r.w * 0.14), "#faf5ec");
          ui.title(cueText(1), r.w * 0.52, r.h * 0.56, Math.min(r.h * 0.16, r.w * 0.095), theme.ink, {
            maxWidth: r.w * 0.42,
          });
        });
        // Real refractive prism bar sweeping across the center spread
        prism.optic(c, {
          shape: "bar",
          cx: lerp(w * 0.24, w * 0.78, sweep),
          cy: h * 0.5,
          w: d * 0.22,
          h: d * 0.82,
          angle: lerp(-0.24, -0.14, sweep),
          refract: 30,
          dispersion: 0.48,
          fresnel: 0.92,
          caustics: 0.82,
        });
      } else if (shot === 2) {
        // Shot 3: Physical paper fold unveiling an illuminated hairline data curve
        const unfold = clamp(localU * 1.55);
        const drawCurveU = velocityCurve((localU - 0.18) / 0.72);
        const sheetW = w * 0.76, sheetH = h * (wide ? 0.58 : 0.46);
        const sx = (w - sheetW) / 2, sy = (h - sheetH) / 2;
        prism.fold(c, { x: sx, y: sy, w: sheetW, h: sheetH, radius: 6 }, unfold, {
          axis: "vertical",
          panels: 3,
          theme,
          elevation: 1.25,
          slot(ui, r) {
            ui.title("97.4%", r.w * 0.07, r.h * 0.25, Math.min(r.h * 0.20, r.w * 0.12), theme.ink);
            prism.dataCurve(ui.c, {
              x: r.w * 0.07, y: r.h * 0.36, w: r.w * 0.86, h: r.h * 0.50,
            }, curveData, drawCurveU, {
              theme, color: theme.accent, strokeWidth: Math.max(2.5, d * 0.0036), peakLabel: "PEAK",
            });
          },
        });
      } else {
        // Shot 4: Crystal sphere light-beam convergence closing
        const settle = velocityCurve(localU);
        const closing = cueText(cues.length - 1);
        const size = Math.min(d * 0.17, (w * 0.74) / Math.max(4, Array.from(closing).length * 0.92));
        prism.headline(c, {
          text: closing,
          x: w * 0.5,
          y: h * 0.53,
          size,
          align: "center",
          maxWidth: w * 0.78,
          progress: clamp(0.35 + settle * 0.65),
          theme,
        });
        prism.optic(c, {
          shape: "sphere",
          x: lerp(w * 0.74, w * 0.64, settle),
          y: lerp(h * 0.34, h * 0.46, settle),
          r: d * 0.17,
          refract: 36,
          dispersion: 0.46,
          fresnel: 0.95,
          caustics: 0.85,
        });
      }
    });
  },
});
window.assetsReady.then(() => window.draw(0));
