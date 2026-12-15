// Glyph · 字体试排台
const { timeline, mount, ease, springStep, lerp, clamp } = OilVideo;
const blue = "#2447FF", ink = "#0A0C10", hair = "#E8EAED";
const tl = timeline(14, 1920, 1080);
tl.loop = true;
tl.masterGain = .3;
tl.scene(0, "specimen", { kind: "hold" })
  .scene(11.2, "lockup", { cut: true, kind: "hold" });
for (const t of [.6, 2.6, 5.9, 8.3, 12]) tl.beat(t, "breath");
for (const t of [1.9, 5.2, 7.5, 10.4]) tl.beat(t, "burst");
tl.beat(13, "hold");
tl.bridge("select", .7, { key: "line" })
  .bridge("weight", 2.2, { key: "bold" })
  .bridge("grab", 6.2, { key: "chip" })
  .bridge("tint", 7.4, { key: "line" })
  .bridge("wash", 10.82, { kind: "whip", pre: 20, post: 20 })
  .bridge("restore", 12.5, { kind: "whip", pre: 28, post: 28 });

const opening = { x: 880, y: 520, zoom: 1.12, pitch: 6, yaw: -10, roll: 1.5 };
tl.focus(0, opening)
  .focus(.88, { x: 648, y: 445, zoom: 1.5, pitch: 8, yaw: -14, roll: -2 })
  .focus(2.05, { x: 946, y: 554, zoom: 1.62, pitch: 10, yaw: -6 })
  .focus(2.84, { x: 650, y: 420, roll: 0 })
  .focus(5.52, { x: 1380, y: 520, zoom: 1.18, pitch: 5, yaw: 9, roll: 2 })
  .focus(6.08, { x: 1480, y: 425, zoom: 1.28, pitch: 6 })
  .focus(7.4, { zoom: 1.56, pitch: 9, yaw: -12, roll: -1 })
  .focus(8.63, { x: 880, y: 520, zoom: 1, pitch: 4, yaw: -6, roll: 0 })
  .focus(10.6, { x: 960, y: 540, pitch: 0, yaw: 0 })
  .focus(12.3, opening);

// Extend the spring rig with continuous tracking during the three long strokes.
const rig = tl.camera;
const progress = (t, a, b) => ease.smooth((t - a) / (b - a));
tl.camera = (t) => {
  const p = rig(t);
  const selection = ease.settle((t - .96) / .66) * (1 - OilVideo.velocityCurve((t - 1.8) / .5));
  const scan = ease.snap((t - 2.91) / 1.75) * (1 - progress(t, 5.25, 5.6));
  p.x += 258 * selection + 240 * scan;
  p.y += 72 * selection;
  p.yaw += 10 * scan;
  if (t >= 6.05 && t < 8.95) {
    const chip = tl.at(t).drag("chip");
    const u = progress(t, 6.05, 6.24) * (1 - OilVideo.velocityCurve((t - 8.25) / .7));
    const x = t < 7.4 ? lerp(1480, 575, (1612 - chip.x) / 1220)
      : 575 + 306 * ease.snap(clamp((t - 7.4) / .5) ** 2.5);
    p.x = lerp(p.x, x, u);
    p.y = lerp(p.y, 425 + 55 * progress(t, 6.2, 7.45), u);
  }
  return p;
};

tl.cursor([{ t: .48, x: 378, y: 381 }]).hideCursor(0, .48)
  .selectText("line", { start: .7, end: 1.7, ease: .86 })
  .sound("slide", .7, { duration: 1, pan: -.45, endPan: .32 })
  .click(2.2, 1372, 740)
  .cursor([{ t: 2.7, x: 1372, y: 740 }, { t: 5.42, x: 1350, y: 650 }])
  .hideCursor(2.94, 5.34)
  .blur(5.2, 5.75)
  .drag("chip", { start: 6.2, end: 7.4, from: { x: 1612, y: 292 },
    to: { x: 392, y: 330 }, anchor: { x: 48, y: 48 }, rotation: -.07 })
  .cursor([{ t: 8.45, x: 1130, y: 635 }, { t: 9.32, x: 1220, y: 656 }])
  .hideCursor(10, 14)
  .sound("sheen", 7.4, { duration: .5, pan: -.6, endPan: .6 })
  .wash(10.48, 11.2, { color: blue, sound: "sheet", swap: true })
  .wash(12, 13, { color: blue, reverse: true, sound: "sheet", swap: true });

window.sheetTimes = [0, 1.16, 2, 2.2, 2.4, 3.65, 5.8, 6.55, 7.4, 7.6, 7.9, 9.4, 10.81, 11.5, 12.56, 13.9];

function specimen(s, t, state, c) {
  const reset = t >= 12;
  const age = reset ? -1 : t - 2.2;
  const bold = age >= .32 ? 1 : springStep(age, 16, .62);
  const stretch = 1 + .03 * bold;
  const swipe = reset ? 0 : ease.snap(clamp((t - 7.4) / .5) ** 2.5);
  const selection = state.selection("line");
  const u = selection.progress;
  const left = 378;
  s.panel(290, 240, 1180, 560);
  s.line(343, 658, 1417, 658, hair, 1);
  s.entity("line", "text", left, 304, 792 * stretch, 316, { contentKey: "specimen" });
  if (t >= .48 && t < 3.4) {
    c.save();
    c.globalAlpha = .13 * (1 - progress(t, 3.07, 3.4));
    const width = u * 792 * stretch;
    const wrap = progress(u, .43, .57);
    s.box(left, 304, lerp(width, 660 * stretch, wrap), 154, blue, 3);
    s.box(left, 466, wrap * width, 154, blue, 3);
    s.entity("selection", "selection", left, 304, 792 * stretch, 316, { host: "line", fraction: u });
    c.restore();
    selection.lock(left + width, 381 + 162 * u);
  }
  function lettering(color) {
    c.save();
    c.translate(left, 0);
    c.scale(stretch, 1);
    // Continuous stroke expansion bridges the discrete PingFang weights.
    for (const [i, row] of ["安静的字，", "响亮的想法。"].entries()) {
      const y = 381 + 162 * i;
      s.text(row, 0, y, 132, color, "left", 800, Math.round(400 + 400 * bold));
      if (bold > 0) {
        c.strokeStyle = color;
        c.lineWidth = 3.2 * bold;
        c.lineJoin = "round";
        c.strokeText(row, 0, y);
      }
    }
    c.restore();
  }
  if (swipe < 1) lettering(ink);
  const edge = s.reveal(left - 5, 284, 830, 365, swipe, () => lettering(blue));
  if (swipe > 0 && swipe < 1) s.line(edge, 308, edge, 618, "#FFFFFF", 2);

  const push = 1 - .07 * Math.sin(Math.PI * clamp(age / .2));
  c.save();
  c.translate(1325, 728);
  c.scale(push, push);
  const enabled = progress(age, -.03, .14);
  s.box(-92, -39, 184, 78, OilVideo.continuity.color(hair, ink, enabled), 39, { key: "bold", role: "button" });
  s.text("加粗", 0, 0, 36, OilVideo.continuity.color(ink, s.white, enabled), "center", 160, 600);
  c.restore();

  s.panel(1592, 272, 136, 496);
  s.box(1612, 292, 96, 96, hair, 24);
  [ink, "#C9CED6", "#8A9099"].forEach((color, i) =>
    s.box(1612, 412 + i * 120, 96, 96, color, 24));
  if (!reset) {
    c.save();
    c.globalAlpha = progress(t, 5.2, 5.55);
    s.box(1612, 652, 96, 96, "#FF5A36", 24);
    c.restore();
  }
  const size = reset ? 1 : 1 - progress(t, 7.4, 7.58);
  c.save();
  c.globalAlpha *= reset ? 1 : 1 - progress(t, 4.83, 5.16) + progress(t, 5.38, 5.59);
  if (size) s.draggable((reset ? tl.at(0) : state).drag("chip"), () => {
    c.translate(48, 48);
    c.scale(size, size);
    s.box(-48, -48, 96, 96, blue, 24, { key: "chip", role: "swatch", fraction: size * size });
  });
  c.restore();
}

function lockup(s, t, state, c) {
  if (t >= 12) return specimen(s, t, state, c);
  s.box(-500, -500, 3000, 2100, blue, 0, { backdrop: true });
  c.globalAlpha *= progress(t, 11.2, 11.38) * (1 - progress(t, 11.81, 12));
  s.text("Glyph", -82, 921, 220, s.white, "left", 1000, 800, "Arial", { bleed: true, key: "glyph" });
  s.text("试排台", 1810, 94, 28, s.white, "right");
}

mount({ tl, accent: blue, ratio: "16:9", fps: 60,
  draw(s, t, state) { s.scenes(state, { specimen, lockup }); },
});
