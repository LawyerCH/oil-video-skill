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
  const selection = ease.settle((t - .96) / .66) * (1 - progress(t, 1.8, 2.09));
  const scan = ease.snap((t - 2.91) / 1.75) * (1 - progress(t, 5.25, 5.6));
  p.x += 258 * selection + 240 * scan;
  p.y += 72 * selection;
  p.yaw += 10 * scan;
  if (t >= 6.2 && t < 8.7) {
    const chip = tl.at(t).drag("chip");
    const u = 1 - progress(t, 8.36, 8.7);
    const x = t < 7.4 ? lerp(1480, 575, (1612 - chip.x) / 1220)
      : 575 + 306 * ease.snap(clamp((t - 7.4) / .5) ** 2.5);
    p.x = lerp(p.x, x, u);
    p.y = lerp(p.y, 425 + 55 * progress(t, 6.2, 7.45), u);
  }
  return p;
};

tl.selectText("line", { start: .7, end: 1.7 })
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
  .wash(10.4, 11.2, { color: blue, sound: "sheet" })
  .wash(12, 13, { color: blue, reverse: true, sound: "sheet" });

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
  if (t >= .7 && t < 3.4) {
    c.save();
    c.globalAlpha = .13 * (1 - progress(t, 3.07, 3.4));
    const width = u * 792 * stretch;
    s.box(left, 304, u < .5 ? width : 660 * stretch, 154, blue, 3);
    if (u >= .5) s.box(left, 466, width, 154, blue, 3);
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
  s.box(-92, -39, 184, 78, age < 0 ? hair : ink, 39);
  s.text("加粗", 0, 0, 36, age < 0 ? ink : s.white, "center", 160, 600);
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
  if (size) s.draggable((reset ? tl.at(0) : state).drag("chip"), () => {
    c.translate(48, 48);
    c.scale(size, size);
    s.box(-48, -48, 96, 96, blue, 24);
  });
}

function lockup(s, t, state, c) {
  if (t >= 12) return specimen(s, t, state, c);
  s.box(-500, -500, 3000, 2100, blue);
  s.text("Glyph", -82, 921, 220, s.white, "left", 1000, 800, "Arial", { bleed: true });
  s.text("试排台", 1810, 94, 28, s.white, "right");
}

mount({ tl, accent: blue, ratio: "16:9", fps: 60,
  draw(s, t, state) { s.scenes(state, { specimen, lockup }); },
});
