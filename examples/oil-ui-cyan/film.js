(() => {
  const O = OilVideo;
  const params = new URLSearchParams(location.search);
  const ratio = params.get("ratio") || "3:4";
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
  const themes = {
    cyan: { accent: "#00C4FF" },
    "oil-ui": { accent: "#435a47", background: "#faf8f1", ink: "#303c35", darkSurface: "#17201a" },
  };
  const theme = params.get("theme") || "cyan";
  if (!Object.hasOwn(themes, theme)) throw Error("Unknown Oil UI theme: " + theme);
  document.documentElement.style.setProperty("--accent", themes[theme].accent);
  const draft = { style: "draft", handle: 14, lineColor: "#929ba0" };
  const progress = (t, start, length = .3) => O.ease.whip((t - start) / length);
  const wide = W > H, extra = wide ? 142 : 0;
  const next = { x: W * (wide ? .78 : .9), y: H * .14 };
  const nextX = x => X(x) + next.x, nextY = y => Y(y) + next.y;
  const point = (t, x, y) => ({ t, x: t < 8 ? X(x) : nextX(x), y: t < 8 ? Y(y) : nextY(y) });
  const action = wide ? 48 : 0;
  const focus = (t, x, y, zoom, roll, pitch, yaw) =>
    tl.focus(t, { x: X(x) + (t >= 8.36 ? next.x : 0), y: Y(y) + (t >= 8.36 ? next.y : 0),
      zoom, roll, pitch, yaw }, { sound: false });
  focus(0, 42, 24, 1.24, -5, 8, -11);
  focus(.66, 4, -2, 1.13, -2, 4, -5);
  focus(1.09, 0, -21, 1.32, 3, -6, 10);
  focus(1.61, 0, 6, 1.48, 5, -8, 13);
  focus(1.99, -6, 15, 1.51, 4, -6, 8);
  focus(2.46, 0, 0, 1.06, 0, 0, 0);
  focus(2.96, -34, wide ? -4 : -65, wide ? 1.03 : 1.12, 0, 0, 0);
  focus(3.48, 16, wide ? -8 : -51, wide ? 1.06 : 1.13, 0, 0, 0);
  focus(3.64, 19, wide ? -6 : -47, wide ? 1.07 : 1.14, 0, 0, 0);
  focus(4.13, 0, 28, 1.05, 2, -5, 7);
  focus(4.45, 4, wide ? 15 : 58, wide ? 1.06 : 1.11, 4, -7, 11);
  focus(4.98, -12, 0, 1.04, 0, 0, 0);
  focus(5.58, -12, 0, 1.04, 0, 0, 0);
  focus(6.18, -34, 9, 1.09, 0, 0, 0);
  focus(6.66, -8, 20, 1.12, 0, 0, 0);
  focus(7.14, 88 + extra * .42, 53, 1.50, 5, -9, 14);
  focus(7.65, 97 + extra * .42, 68, 1.54, 6, -10, 15);
  focus(8.01, (next.x / scale) * .5, (next.y / scale) * .5, .76, 0, 0, 0);
  focus(8.36, 0, -2, 1.04, 0, 0, 0);
  focus(8.93, -20, -16, 1.09, 0, 0, 0);
  focus(9.61, 7, -20, 1.13, 0, 0, 0);
  focus(10.15, 25, 5, 1.08, 0, 0, 0);
  focus(10.72, wide ? 192 : 72, wide ? 109 : 95, 1.49, 5, -9, 13);
  focus(11.08, wide ? 202 : 84, wide ? 115 : 109, 1.53, 6, -10, 15);
  focus(11.57, 0, 3, 1.30, -4, 7, -11);
  focus(11.86, 0, -60, 1.35, -3, 5, -8);
  focus(12.23, 0, -12, 1.06, 0, 0, 0);
  focus(12.85, -14, 0, 1.12, 0, 0, 0);
  focus(13.55, -6, 18, 1.15, 0, 0, 0);
  focus(14.12, 8, 21, 1.11, 0, 0, 0);
  focus(14.68, 4, 0, 1.09, 0, 0, 0);
  focus(15.1, -23, -18, 1.16, 0, 0, 0);
  focus(15.79, -56, 4, 1.24, 0, 0, 0);
  focus(16.30, wide ? -4 : 218, wide ? 34 : 117, wide ? 1.48 : 1.72, 4, -7, 10);
  focus(16.73, wide ? 1 : 232, wide ? 42 : 129, wide ? 1.51 : 1.76, 5, -8, 11);
  focus(17.27, 0, 0, 1, 0, 0, 0);
  focus(17.88, 0, 0, 1, 0, 0, 0);
  focus(18.29, 0, 6, 1.19, -3, 6, -8);
  focus(18.62, action * .5, wide ? 0 : 45, 1.37, -5, 8, -12);
  focus(18.97, action * .55, wide ? 0 : 51, wide ? 1.39 : 1.42, -4, 7, -10);
  focus(19.5, 0, 18, 1.21, -2, 4, -5);
  tl.scene(0, "intro")
    .scene(2.12, "explore", { cut: true })
    .scene(4.31, "references", { cut: true })
    .scene(8, "compare", { cut: true })
    .scene(11.32, "build", { cut: true })
    .scene(14.21, "review", { cut: true })
    .scene(17.12, "finish", { duration: .96, wash: true, sound: false })
    .blur(2.04, 2.49).blur(4.31, 5.03).blur(11.21, 11.64).blur(14.21, 14.68)
    .sound("sheet", 2.13).sound("glide", 4.4).sound("sheet", 7.8)
    .sound("bump", 11.4).sound("slide", 14.25, { duration: .38, pan: -.35, endPan: .35 });
  const endX = wide ? 300 : 0, endY = wide ? 0 : 121;
  const dividerX = wide ? 121 : 0;
  const zero = { x: 0, y: 0 };
  tl.cursor([point(.91, 409, 260), point(2.67, -180, 89), point(3.09, 42, 20),
    point(3.41, 335 + extra, -72), point(3.63, 335 + extra, -72), point(4.18, 478 + extra, 175),
    point(8.52, -26, 146), point(10.48, 288 + dividerX, 205), point(10.73, 331 + dividerX, 311),
    point(10.92, 331 + dividerX, 311), point(11.35, 487 + dividerX, 426),
    point(14.77, -252 - extra, -15), point(16.29, 322 + extra, 197), point(16.48, 322 + extra, 197),
    point(17.04, 495 + extra, 337), point(18.02, endX + 386, endY + 184),
    point(18.49, endX + 201, endY + 27), point(18.69, endX + 201, endY + 27),
    point(19.35, endX + 435, endY + 276)])
    .drag("resize", { start: 0, end: .65, from: { x: X(410), y: Y(226) },
      to: { x: X(271), y: Y(97) }, anchor: zero, curve: O.ease.whip })
    .click(3.53, X(335 + extra), Y(-72))
    .drag("divider", { start: 8.95, end: 10.18, gain: .82, from: { x: nextX(dividerX - 376), y: nextY(-22) },
      to: { x: nextX(dividerX + 376), y: nextY(-22) }, anchor: zero, curve: O.smoothstep })
    .click(10.83, nextX(331 + dividerX), nextY(311))
    .selectText("audit", { start: 15, end: 15.89 })
    .click(16.4, nextX(322 + extra), nextY(197))
    .click(18.6, nextX(endX + 201), nextY(endY + 27))
    .hideCursor(.89, 2.61).hideCursor(4.1, 8.42).hideCursor(11.28, 14.63)
    .hideCursor(16.95, 17.99).hideCursor(19.25, 19.5);
  const notes = (t, freqs, interval = .13, gain = .73) =>
    tl.sound("tone", t, { freqs, interval, gain });
  tl.sound("key", .97).sound("key", 1.39)
    .sound("glide", 1.23).sound("glide", 3.13).sound("glide", 6.74)
    .sound("glide", 10.28).sound("glide", 15.96)
    .sound("slide", 15, { gain: .64, duration: .89, pan: -.3, endPan: .2 })
    .sound("sheen", 18.66, { duration: .69, pan: -.37, endPan: .4 });
  notes(.68, [659]);
  notes(2.55, [440, 554, 659], .25);
  notes(3.62, [587, 740, 880], .17);
  notes(5.62, [494, 659, 988], .38);
  notes(10.89, [659, 988]);
  notes(11.87, [740]);
  notes(14.03, [740, 988], .1);
  notes(16.46, [587, 880]);
  for (let i = 0; i < 19; i++)
    tl.sound("key", 17.2 + .041 * i, { gain: .36, pan: -.5 + i / 18, freq: 810 + i * 41 });
  tl.sound("tone", 17.21, { count: 7, scale: "pentatonic", freq: 392, interval: .108, gain: .45, duration: .15 });
  const lines = ['const hero = {', '  accent: "#DCFF00",', '  layout: "split"', '}', 'export default hero'];
  const starts = [12.1, 12.47, 12.96, 13.38, 13.55];
  const startFrames = lines.map((line, i) => Array.from(line, (_, j) => Math.round(starts[i] * 60) + j));
  startFrames.forEach(row => [0, 5, 12, 18].forEach((i, j) => {
    if (row[i]) tl.sound("key", row[i] / 60, { gain: .6 - j * .07 });
  }));
  function brand(s, x, y) {
    s.image(logo, x - 252, y - 79, 158, 158, { key: "logo" });
    s.text("Oil UI", x - 68, y + 8, 130, s.ink, "left", Infinity, 600);
  }
  function variant(s, index, x, y, width) {
    s.image(orvo, x, y, width, width * .625, {
      crop: [48 + index * 510, 254, 480, 300], radius: 9, key: "orvo/" + index,
    });
  }
  function intro(s, t, state, c) {
    const grip = state.drag("resize");
    const x = (grip.x - W / 2) / scale, y = (grip.y - H / 2) / scale;
    const u = progress(t, .78, .22);
    if (u < 1) {
      c.save();
      c.globalAlpha *= 1 - u;
      s.guide(-x, -y, x * 2, y * 2, draft);
      brand(s, 0, wide ? -128 * u : 52 * u);
      c.restore();
    }
    s.cyanTag("[1] 份需求", wide ? -247 : 0, wide ? 0 : -79, 89, { align: "center", u: O.ease.crisp((t - .916) / .27) });
    s.cyanTag("[3] 种方向", wide ? 247 : 0, wide ? 0 : 76, 89, { align: "center", u: O.ease.crisp((t - 1.366) / .27) });
  }
  function explore(s, t, state, c, carry = false) {
    const left = -466 - extra, width = -2 * left;
    s.panel(left, -352, width, 704, false, { key: "directions" });
    s.chrome(left, -352, width, "Oil UI  ·  方向探索");
    s.guide("directions", { ...draft, opacity: progress(t, 2.4, .2) });
    s.box(left + 30, -240, width / 2 - 38, 212, s.ink + "0a", 15);
    s.box(8, -240, width / 2 - 38, 212, s.ink + "0a", 15);
    ["品牌官网", "AI 建站工具", "三种独立方向"].forEach((label, i) => {
      const y = -193 + i * 59, x = left + 73;
      s.box(x - 17, y - 17, 34, 34, s.ink + "22", 6);
      const tick = O.springStep(t - 2.55 - i * .25, 29, .55);
      if (tick > 0) {
        c.save();
        c.translate(x, y);
        c.scale(tick, tick);
        s.box(-18, -18, 36, 36, s.accent, 6);
        s.check(0, 0);
        c.restore();
      }
      s.text(label, x + 40, y, 32);
    });
    const done = t >= 3.53;
    s.text("Orvo", 222 + extra / 2, -186, 48, s.ink, "center");
    s.button(48, -143, 348 + extra, 91, done ? "✓ 已生成" : "生成对比", done ? s.ink : s.accent, 37, done ? s.white : s.onAccent);
    const w = (width - 96) / 3;
    ["Launch Garden", "Open Doorway", "Side by Side"].forEach((label, i) => {
      const x = left + 30 + i * (w + 18), u = progress(t, 3.62 + i * .17, .26);
      s.box(x, 3, w, w * .625, s.ink + "0f", 9);
      s.line(x + w / 2 - 14, w * .31, x + w / 2 + 14, w * .31, s.ink + "55", 4);
      if (!carry || i !== 2) s.reveal(x, 3, w, w * .625, u, () => variant(s, i, x, 3, w));
      s.text("0" + (i + 1), x, 40 + w * .625, 22, s.ink + "b8");
      s.text(label, x, 81 + w * .625, 28);
    });
  }
  function references(s, t, state, c, carry = false) {
    const x = 450 + extra;
    c.save();
    c.globalAlpha *= 1 - progress(t, 6.74, .22);
    s.cyanTag("[视觉参考]", -x, -352, 50, { u: progress(t, 5.1) });
    c.restore();
    s.panel(-x, -283, 2 * x, 634, true, { dots: true, key: "sources" });
    s.chrome(-x, -283, 2 * x, "Oil UI  /  Orvo", true);
    s.guide("sources", { ...draft, opacity: progress(t, 5, .24) });
    const inputs = [[art, [110, 0, 1580, 1012], "版式"], [studio, [568, 224, 470, 290], "材质"], [gallery, [850, 1180, 672, 430], "细节"]];
    inputs.forEach(([asset, crop, label], i) => {
      const y = -99 + i * 168, age = t - 5.62 - i * .38;
      s.image(asset, -x + 41, y - 56, 175, 112, { crop, radius: 9 });
      s.text(label, -x + 232, y, 27, s.white);
      s.link(-x + 310, y, -41, 63, O.ease.crisp(age / .49), s.accentOnDark, { pulse: (age / .68) % 1 });
      s.box(-x + 303, y - 7, 14, 14, age > 0 ? s.accentOnDark : s.white, 7);
    });
    const w = x - 25;
    if (!carry) variant(s, 2, -14, 63 - w * .3125, w);
    s.box(-50, 54, 18, 18, s.accentOnDark, 9);
    s.text("03   Side by Side", -14, 110 + w * .3125, 30, s.white);
  }
  function compare(s, t, state, c) {
    const x = dividerX, w = 880 + 2 * x;
    s.panel(-w / 2, -380, w, 760, true, { key: "compare" });
    s.guide("compare", { ...draft, opacity: 1 - progress(t, 11.1, .11) });
    s.chrome(-w / 2, -380, w, "02   /   03     ·     方向对比", true);
    if (wide) {
      for (const i of [1, 2]) {
        const y = -257 + (i - 1) * 246;
        variant(s, i, -514, y, 211);
        c.save();
        c.globalAlpha *= 1 - progress(t, 10.19, .18);
        s.text("0" + (i + 1), -514, y + 171, 27, s.white);
        c.restore();
      }
      s.line(-275, -257, -275, 213, "#ffffff33");
    }
    const u = (state.drag("divider").x - nextX(x - 376)) / (752 * scale);
    variant(s, 1, x - 376, -257, 752);
    const edge = s.reveal(x - 376, -257, 752, 470, u, () => variant(s, 2, x - 376, -257, 752));
    c.save();
    c.globalAlpha *= 1 - progress(t, 10.18, .24);
    s.line(edge, -257, edge, 213, s.white, 8);
    s.line(edge, -257, edge, 213, s.accent, 5);
    s.box(edge - 28, -50, 56, 56, s.accent, 28);
    s.text("↔", edge, -22, 33, s.onAccent, "center");
    c.restore();
    c.save();
    c.globalAlpha *= 1 - progress(t, 10.19, .18);
    s.text(u < .5 ? "Open Doorway" : "Side by Side", x - 374, 290, 36, s.white);
    c.restore();
    const done = t >= 10.83;
    s.button(x + 90, 247, 286, 85, done ? "✓ 已选定" : "选定方向", done ? s.white : s.accentOnDark, 36,
      done ? s.ink : O.contrastInk(s.accentOnDark, s.ink));
  }
  function build(s, t, state, c) {
    const turn = progress(t, 11.76, .25), lift = progress(t, 11.80, .32);
    const x = 445 + extra;
    const tag = 80 + 34 * turn;
    c.save();
    c.translate(O.lerp(-238, -x, lift), -354 * lift);
    c.scale(1 - .23 * lift, 1 - .23 * lift);
    s.box(0, -49, tag, 98, s.accent);
    c.beginPath();
    c.rect(0, -49, 526, 98);
    c.clip();
    for (const i of [0, 1]) {
      const y = 4 + (i - turn) * 104;
      s.text(i ? "AI" : "1", tag / 2, y, 71, s.onAccent, "center");
      s.text(i ? "写代码" : "套设计规范", tag + 21, y, 71);
    }
    c.restore();
    const open = progress(t, 11.96, .19);
    if (!open) return;
    c.save();
    c.beginPath();
    c.rect(-x - 100, 286 - open * 572, 2 * x + 200, open * 690);
    c.clip();
    s.codeCard(-x, -284, 2 * x, lines, { time: t, starts, startFrames, end: 14.1,
      title: "Orvo  /  Design", key: "editor", tab: "hero.js", keywords: /\b(?:const|export|default|accent|layout)\b|#[A-F0-9]+/g });
    const fraction = O.clamp((t - 12.1) / 1.93);
    s.box(-x + 34, 251, 255, 9, "#ffffff33", 4);
    if (fraction) s.box(-x + 34, 251, 255 * fraction, 9, s.accentOnDark, 4);
    s.text(Math.round(fraction * 100) + "%", -x + 309, 256, 24, s.white);
    c.restore();
    s.guide("editor", { ...draft, opacity: open * (1 - progress(t, 14.09, .14)) });
  }
  function review(s, t, state, c) {
    const x = 408 + extra;
    s.panel(-x, -272, 2 * x, 544, false, { key: "browser" });
    s.guide("browser", { ...draft, opacity: progress(t, 14.59, .21) });
    s.chrome(-x, -272, 2 * x, "真浏览器盲审");
    s.line(x - 400 - extra / 2, -138, x - 400 - extra / 2, 221, s.ink + "22");
    const preview = wide ? 392 : 307;
    variant(s, 2, x - 51 - preview, wide ? -156 : -121, preview);
    const sel = state.selection("audit");
    const rows = ["对照真截图", "检查溢出与遮挡"];
    const { fills, row, offset } = sel.rows(rows.map(str => str.length * 42));
    c.save();
    if (!wide) c.globalAlpha *= 1 - progress(t, 15.91, .17) + progress(t, 17.06, .16);
    rows.forEach((str, i) => {
      const y = -77 + 83 * i;
      s.selectedText(str, 51 - x, y, fills[i]);
    });
    s.line(51 - x, 110, x - 452, 110, s.ink + "22");
    s.text("03   /   Side by Side", 51 - x, 171, 27, s.ink + "b8");
    c.restore();
    sel.lock(nextX(51 - x + offset), nextY(-77 + 83 * row));
    const done = t >= 16.4;
    s.button(x - 378, 119, 330, 103, done ? "✓ 已通过" : "验收通过", done ? s.ink : s.accent, 39, done ? s.white : s.onAccent);
  }
  function finish(s, t) {
    brand(s, wide ? -296 : 0, wide ? 0 : -91);
    const done = t >= 18.6;
    s.button(endX - 256, endY - 60, 512, 120, done ? "打开中…" : "开始使用  →",
      done ? s.ink : s.accent, 48, done ? s.white : s.onAccent);
    // In landscape both halves share the same alignment bounds.
    if (wide) s.guide(-565, -99, 1130, 198, { ...draft, opacity: 1 - progress(t, 18.7) });
    else s.guide(-256, 61, 512, 120, { ...draft, opacity: 1 - progress(t, 18.7) });
  }
  // A horizontal crease closes the title and opens into the checklist.
  function unfold(s, t, state, c) {
    const fold = progress(t, 2.04, .14), open = progress(t, 2.18, .31);
    if (fold < 1) {
      c.save();
      c.beginPath();
      c.rect(-W, -150 * (1 - fold), 2 * W, 300 * (1 - fold));
      c.clip();
      intro(s, t, state, c);
      c.restore();
    }
    if (open > 0) {
      c.save();
      c.beginPath();
      c.rect(-W, -460 * open, 2 * W, 920 * open);
      c.clip();
      explore(s, t, state, c);
      c.restore();
    }
    const w = (466 + extra) * O.smoothstep((fold - .65) / .35);
    if (w && open < 1) s.box(-w, -352 * open - 3, 2 * w, 6 * (1 - open), s.accent);
  }
  // Carry the third screenshot once, above both retreating and arriving frames.
  function carryTile(s, t, state, c) {
    const u = progress(t, 4.31, .72), exit = progress(t, 4.31, .39);
    const enter = progress(t, 4.44, .59);
    if (exit < 1) {
      c.save();
      c.globalAlpha *= 1 - exit;
      c.scale(1 - exit * .24, 1 - exit * .24);
      explore(s, t, state, c, true);
      c.restore();
    }
    if (enter > 0) {
      c.save();
      c.beginPath();
      const right = 450 + extra;
      c.rect(right - (2 * right + 120) * enter, -H, 130 + 2 * right * enter, 2 * H);
      c.clip();
      references(s, t, state, c, true);
      c.restore();
    }
    const from = (2 * (466 + extra) - 96) / 3, to = 425 + extra;
    const w = O.lerp(from, to, u);
    variant(s, 2, O.lerp(436 + extra - from, -14, u),
      O.lerp(3, 63 - to * .3125, u) - 92 * Math.sin(Math.PI * u), w);
  }
  function stamp(s, t, state, c) {
    const u = progress(t, 11.21, .26), reveal = progress(t, 11.47, .17);
    if (u < 1) {
      const w = O.lerp(880 + 2 * dividerX, 80, u), h = O.lerp(760, 98, u);
      c.save();
      c.beginPath();
      c.roundRect(-198 * u - w / 2, -h / 2, w, h, 24 * (1 - u));
      c.clip();
      compare(s, t, state, c);
      c.restore();
      c.save();
      c.globalAlpha *= O.smoothstep((u - .42) / .58);
      s.box(-198 * u - w / 2, -h / 2, w, h, s.accent);
      c.restore();
    } else {
      c.save();
      c.beginPath();
      c.rect(-238, -60, 80 + 450 * reveal, 120);
      c.clip();
      build(s, t, state, c);
      c.restore();
    }
  }
  function inspectBuild(s, t, state, c) {
    const u = O.smoothstep((t - 14.21) / .47), edge = (u * 2 - 1) * (wide ? 740 : 590);
    for (const side of [1, -1]) {
      c.save();
      c.beginPath();
      c.moveTo(edge - 160, 800);
      c.lineTo(edge + 160, -800);
      c.lineTo(side * 1500, -800);
      c.lineTo(side * 1500, 800);
      c.closePath();
      c.clip();
      (side > 0 ? build : review)(s, t, state, c);
      c.restore();
    }
    c.save();
    c.globalAlpha *= Math.min(1, u * 9, (1 - u) * 9);
    s.line(edge + 82, -410, edge - 82, 410, s.accent, 11);
    c.restore();
  }
  window.sheetTimes = [.42, 1.91, 2.32, 4.21, 4.67, 6.6, 8.01, 9.59, 10.93,
    11.35, 14.11, 14.43, 15.85, 16.51, 17.45, 18.75];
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
  O.mount({ tl, ratio, assets, bgm: "none", ...themes[theme],
    world: { x: -W * .2, y: -H * .2, w: 2.5 * W, h: 1.55 * H },
    overlay(c, t, w, h) {
      const size = 154 * O.ease.crisp(1 - Math.abs(t - 17.6) / .056);
      if (size > 0) c.drawImage(logo, (w - size) / 2, (h - size) / 2, size, size);
    },
    draw(s, t, state, c) {
      if (t >= 2.04 && t < 2.49) return local(unfold)(s, t, state, c);
      if (t >= 4.31 && t < 5.03) return local(carryTile)(s, t, state, c);
      if (t < 7.55) return s.scenes(state, views);
      if (t < 8.56) {
        const u = progress(t, 7.69, .62);
        O.moveContainer(c, zero, { x: -W * .12, y: H * .12 }, u,
          () => views.references(s, t, state, c), H * .035);
        O.moveContainer(c, { x: next.x, y: next.y + H * .25 }, next, u,
          () => views.compare(s, t, state, c), H * .06);
      } else {
        O.moveContainer(c, next, next, 1, () => {
          if (t >= 11.21 && t < 11.64) return local(stamp)(s, t, state, c);
          if (t >= 14.21 && t < 14.68) return local(inspectBuild)(s, t, state, c);
          s.scenes(state, views);
        });
      }
    },
  });
})();
