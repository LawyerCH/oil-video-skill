(() => {
  const O = OilVideo;
  const ratio = new URLSearchParams(location.search).get("ratio") || "3:4";
  const [W, H] = O.ratios[ratio];
  const scale = Math.min(W / 1152, H / 1010);
  const X = x => W / 2 + x * scale, Y = y => H / 2 + y * scale;
  const tl = O.timeline(19.5, W, H).springCamera();
  const assets = ["A01.png", "A02.png", "A03.webp", "A04.png", "A05.webp"].map(file => {
    const image = new Image();
    image.src = "assets/" + file;
    return image;
  });
  const [logo, orvo, art, studio, gallery] = assets;
  const cyan = "#00C4FF", draft = { style: "draft", handle: 14 };
  const progress = (t, start, length = .3) => O.smoothstep((t - start) / length);
  const point = (t, x, y) => ({ t, x: X(x), y: Y(y) });
  const focus = (t, x, y, zoom, roll, pitch, yaw) =>
    tl.focus(t, { x: X(x), y: Y(y), zoom, roll, pitch, yaw });
  focus(0, 0, 0, 1.43, -6, 8, -12);
  focus(.4, 0, 0, 1.04, -2, 3, -4);
  focus(1.1, 0, -48, 1.28, 5, -8, 14);
  focus(1.59, 0, 12, 1.35, 3, -6, 9);
  focus(2.24, 0, 0, 1, 0, 0, 0);
  focus(2.79, -38, -80, 1.09, -5, 9, -13);
  focus(3.46, 22, -22, 1.13, -6, 8, -16);
  focus(3.97, 0, 62, 1.04, 2, -5, 7);
  focus(4.72, 0, 66, 1.1, 0, -2, 0);
  focus(5.33, 0, 0, 1, 4, -7, 12);
  focus(6.18, -35, 12, 1.08, 6, -9, 14);
  focus(7.19, 137, 8, 1.42, -6, 10, -16);
  focus(7.95, 0, 0, 1, 0, 0, 0);
  focus(8.65, 0, -20, 1.06, -4, 7, -10);
  focus(9.71, 0, -22, 1.09, 3, -6, 9);
  focus(10.73, 65, 33, 1.16, 5, -8, 13);
  focus(11.32, 0, 0, 1, 0, 0, 0);
  focus(11.59, 0, 0, 1.32, -4, 7, -11);
  focus(11.97, 0, 0, 1, 4, -7, 10);
  focus(13.46, -16, 23, 1.09, -3, 6, -11);
  focus(14.31, 0, 0, 1, 0, 0, 0);
  focus(14.9, -30, 16, 1.14, -5, 7, -13);
  focus(15.69, -55, 64, 1.26, -3, 6, -8);
  focus(16.34, 60, 52, 1.28, 6, -10, 15);
  focus(17.06, 0, 0, 1, 0, 0, 0);
  focus(17.78, 0, 0, 1.18, -5, 7, -9);
  focus(18.48, 0, 15, 1.32, -2, 3, -4);
  focus(18.97, 0, 0, 1.22, 0, 0, 0);
  tl.scene(0, "intro")
    .scene(2.12, "explore", { direction: "in", duration: .36 })
    .scene(5.03, "references", { duration: .42 })
    .scene(8, "compare", { direction: "up", duration: .44 })
    .scene(11.32, "build", { direction: "in", duration: .36 })
    .scene(14.21, "review", { direction: "up", duration: .43 })
    .scene(17.2, "finish", { wash: true, duration: .78 });
  tl.cursor([point(2.68, -150, 85), point(3.09, 42, 20), point(3.79, 299, -64),
    point(8.49, -4, 102), point(10.42, 291, 150), point(11.12, 299, 291),
    point(14.77, -252, -78), point(16.29, 269, 183), point(16.78, 302, 202),
    point(17.99, 385, 237), point(18.91, 191, 143)])
    .click(3.53, X(301), Y(-72))
    .drag("divider", { start: 8.95, end: 10.18, from: { x: X(-310), y: Y(-22) },
      to: { x: X(376), y: Y(-22) }, anchor: { x: 0, y: 0 }, curve: O.smoothstep })
    .click(10.83, X(307), Y(290))
    .selectText("audit", { start: 15, end: 15.89 })
    .click(16.4, X(302), Y(191))
    .click(18.6, X(188), Y(142))
    .hideCursor(4.13, 8.38).hideCursor(11.3, 14.63).hideCursor(17, 17.96);
  const notes = (t, count, interval, freq, gain = .77) =>
    tl.sound("tone", t, { count, interval, freq, gain, rise: 3 });
  tl.sound("bump", .4).sound("key", .97).sound("key", 1.39)
    .sound("sheet", 1.01).sound("sheet", 11.84).sound("slide", 15, { duration: .89, pan: -.3, endPan: .2 })
    .sound("sheen", 18.62, { duration: .79, pan: -.37, endPan: .4 });
  notes(2.55, 3, .25, 494);
  notes(3.62, 3, .17, 587);
  notes(5.62, 3, .38, 440);
  notes(10.85, 2, .09, 660);
  notes(14.07, 2, .09, 740);
  notes(16.46, 2, .11, 587);
  notes(17.22, 7, .075, 392, .52);
  const lines = ["# Side by Side", "accent: #DCFF00", "type: Bold", "<Hero layout=\"split\" />"];
  const starts = [12.1, 12.55, 13, 13.4];
  const startFrames = lines.map((line, i) => Array.from(line, (_, j) => Math.round(starts[i] * 60) + j));
  startFrames.forEach(row => row.forEach((f, i) => {
    if (!(i % 3)) tl.sound("key", f / 60, { gain: .82 });
  }));
  tl.sound("tone", 12.68, { count: 16, interval: .09, freq: 390, rise: 1, gain: .34, duration: .1 });

  function brand(s, y) {
    s.image(logo, -252, y - 79, 158, 158, { key: "logo" });
    s.text("Oil UI", -68, y + 8, 130, s.ink, "left", Infinity, 900);
  }
  function variant(s, index, x, y, width) {
    s.image(orvo, x, y, width, width * .625, {
      crop: [48 + index * 510, 254, 480, 300], radius: 9, key: "orvo/" + index,
    });
  }
  function intro(s, t, state, c) {
    const u = progress(t, .83, .29);
    if (u < 1) {
      c.save();
      c.globalAlpha *= 1 - u;
      const extra = 160 * (1 - O.springStep(t, 15, .74));
      s.guide(-271 - extra, -97 - extra, 542 + 2 * extra, 194 + 2 * extra, draft);
      brand(s, -25 * u);
      c.restore();
    }
    s.cyanTag("[1] 份需求", 0, -79, 89, { align: "center", u: progress(t, .88) });
    s.cyanTag("[3] 种方向", 0, 76, 89, { align: "center", u: progress(t, 1.36) });
  }
  function explore(s, t) {
    s.panel(-454, -335, 908, 670, false, { key: "directions" });
    s.chrome(-454, -335, 908, "Oil UI  ·  方向探索");
    s.guide("directions", draft);
    ["品牌官网", "AI 建站工具", "三种独立方向"].forEach((label, i) => {
      const y = -190 + i * 58;
      s.box(-398, y - 18, 36, 36, "#e5e9eb", 6);
      if (t >= 2.55 + i * .25) {
        s.box(-398, y - 18, 36, 36, cyan, 6);
        s.check(-380, y);
      }
      s.text(label, -342, y, 33);
    });
    s.text("Orvo", 221, -186, 54, s.ink, "center");
    s.button(66, -140, 310, 92, "生成对比", cyan, 40);
    ["Launch Garden", "Open Doorway", "Side by Side"].forEach((label, i) => {
      const x = -418 + i * 285, u = progress(t, 3.62 + i * .17, .26);
      s.box(x, 19, 266, 166, "#f0f2f4", 9);
      s.reveal(x, 18, 266, 169, u, () => variant(s, i, x, 19, 266));
      s.text("0" + (i + 1), x, 221, 23, "#656970");
      s.text(label, x, 265, 29);
    });
  }
  function references(s, t, state, c) {
    c.save();
    c.globalAlpha *= 1 - progress(t, 6.74, .22);
    s.cyanTag("[视觉参考]", -447, -344, 50, { u: progress(t, 5.1) });
    c.restore();
    s.panel(-450, -275, 900, 590, true, { dots: true });
    s.chrome(-450, -275, 900, "Oil UI  /  Orvo", true);
    const inputs = [[art, [110, 0, 1580, 1012]], [studio, [568, 224, 470, 290]], [gallery, [850, 1180, 672, 430]]];
    inputs.forEach(([asset, crop], i) => {
      const y = -97 + i * 157, u = progress(t, 5.62 + i * .38, .5);
      s.image(asset, -393, y - 64, 200, 128, { crop, radius: 12 });
      s.link(-183, y, -12, 60, u);
      s.box(-193, y - 10, 20, 20, u ? cyan : s.white, 10);
    });
    variant(s, 2, -12, -65, 414);
    s.box(-22, 50, 20, 20, cyan, 10);
    s.text("03   Side by Side", -12, 244, 32, s.white);
  }
  function compare(s, t, state) {
    s.panel(-440, -380, 880, 760, true);
    s.chrome(-440, -380, 880, "02   /   03     ·     方向对比", true);
    const divider = state.drag("divider");
    const u = (divider.x - X(-376)) / (752 * scale);
    variant(s, 1, -376, -257, 752);
    const edge = s.reveal(-376, -257, 752, 470, u, () => variant(s, 2, -376, -257, 752));
    if (u < .9999) {
      s.line(edge, -257, edge, 213, cyan, 6);
      s.box(edge - 33, -55, 66, 66, cyan, 33);
      s.text("↔", edge, -22, 36, s.ink, "center");
    }
    s.text(u < .5 ? "Open Doorway" : "Side by Side", -374, 290, 37, s.white);
    s.button(90, 247, 286, 85, t < 10.83 ? "选定方向" : "✓ 已选定", cyan, 36);
  }
  function build(s, t, state, c) {
    const u = progress(t, 11.82, .27);
    if (u < 1) {
      c.save();
      c.globalAlpha *= 1 - u;
      s.cyanTag("[1] 套设计规范", 0, -90 * u, 78, { align: "center" });
      c.restore();
    }
    if (!u) return;
    c.save();
    c.globalAlpha *= u;
    c.translate(0, 60 * (1 - u));
    s.cyanTag("[AI] 写代码", -430, -341, 58);
    s.codeCard(-430, -267, 860, lines, { time: t, starts, startFrames, end: 14.1, title: "DESIGN.md   /   Hero.tsx" });
    const fraction = O.clamp((Math.floor((t - 12.68) / .09) + 1) / 16);
    s.progressGrid(-426, 272, 688, fraction, 16, 2);
    s.text(Math.round(fraction * 100) + "%", 430, 313, 42, s.ink, "right");
    c.restore();
  }
  function review(s, t, state) {
    s.panel(-408, -272, 816, 544, false, { key: "browser" });
    s.guide("browser", draft);
    s.chrome(-408, -272, 816, "真浏览器盲审");
    variant(s, 2, 50, -121, 307);
    const sel = state.selection("audit");
    const dx = 298 * sel.progress;
    ["对照真截图", "检查溢出与遮挡"].forEach((str, i) => {
      const y = -77 + 83 * i;
      const w = Math.min(str.length * 42, i ? (sel.progress >= .5 ? dx : 0) : (sel.progress >= .5 ? 210 : dx));
      if (w) s.box(-357, y - 31, w, 62, cyan);
      s.text(str, -357, y, 42);
    });
    sel.lock(X(-357 + dx), Y(-77 + 83 * sel.progress));
    s.button(30, 119, 330, 103, t < 16.4 ? "验收通过" : "✓ 验收通过", cyan, 39);
  }
  function finish(s, t) {
    brand(s, -91);
    s.button(-256, 61, 512, 120, "开始使用  →", cyan, 51);
    s.guide(-256, 61, 512, 120, { ...draft, opacity: 1 - progress(t, 18.7) });
  }
  window.sheetTimes = [.42, 1.91, 3.05, 3.64, 4.66, 6.6, 7.56, 8.83, 9.59, 10.93,
    11.71, 14.11, 15.85, 16.51, 17.42, 18.75];
  function local(view) {
    return (s, t, state, c) => {
      c.save();
      c.translate(W / 2, H / 2);
      c.scale(scale, scale);
      view(s, t, state, c);
      c.restore();
    };
  }
  const views = Object.fromEntries(Object.entries({ intro, explore, references, compare, build, review, finish })
    .map(([key, view]) => [key, local(view)]));
  O.mount({ tl, ratio, assets, bgm: "none", draw(s, t, state) { s.scenes(state, views); } });
})();
