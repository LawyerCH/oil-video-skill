(() => {
  const { prism, velocityCurve, morphRect } = OilVideo;
  const ratio = new URLSearchParams(location.search).get("ratio") || "16:9";
  const [w, h] = OilVideo.ratios[ratio], d = Math.min(w, h);
  const theme = { warm: "#ffbc84", cool: "#bba3ee", accent: "#6253ab", ink: "#302644" };
  const tl = OilVideo.timeline(9, w, h).scene(0, "folio");
  const label = "标出阅读最久的一天";
  const keys = [.64, .75, .91, 1.03, 1.14, 1.32, 1.46, 1.6, 1.72];
  tl.beat(2.2, "burst").beat(4).beat(6.3, "hold");
  keys.forEach(at => tl.sound("key", at, { gain: .36 }));
  tl.tap("press", "submit", 2.2);
  tl.sound("sheen", 2.56, { pan: -.35, endPan: .35, gain: .68 });
  tl.sound("slide", 4.06, { duration: .78, pan: -.36, endPan: .08 });
  tl.tap("tick", "return", 5.48);
  tl.sound("glide", 6.84);

  const minutes = [22, 38, 18, 46, 32, 64, 50];
  const peak = Math.max(...minutes), total = minutes.reduce((a, b) => a + b);
  const report = chart => ui => {
    const { c, palette } = ui;
    ui.title("Folio", 72, 113, 82);
    ui.body("阅读周报  /  分钟", 285, 108, 42, palette.ink, { weight: 500 });
    ui.pill("WEEK   24", 930, 52, 32);
    ui.rule(72, 163, 1056, 2);
    minutes.forEach((value, i) => {
      const x = 144 + 152 * i, height = value * 4.4;
      const highlight = value === peak;
      if (chart) {
        const gradient = c.createLinearGradient(x, 560 - height, x, 560);
        gradient.addColorStop(0, highlight ? "#ed9349" : palette.accent);
        gradient.addColorStop(1, highlight ? "#ffdbac" : "#ddd3fb");
        c.fillStyle = gradient;
        c.beginPath();
        c.roundRect(x - 46, 560 - height, 92, height, [46, 46, 12, 12]);
        c.fill();
      } else if (i) {
        c.fillStyle = palette.line;
        c.fillRect(x - 76, 240, 2, 235);
      }
      ui.title(String(value), x, chart ? 534 - height : 387, 62,
        chart && highlight ? "#a54b19" : palette.ink, { align: "center" });
      ui.body("周" + "一二三四五六日"[i], x, 638, 42, palette.ink, { align: "center", weight: 600 });
    });
  };
  let paint = null;
  window.assetsReady = document.fonts.ready.then(() => {
    paint = prism.spectral(report(false), report(true), { w: 1200, h: 700, theme });
  });
  const left = (ui, r) => {
    ui.c.scale(r.w / 1200, r.h / 700);
    ui.pill("本周累计", 68, 104, 52, "#afd4c2");
    ui.title(String(total), 68, 430, 210);
    ui.body("分钟", 72, 540, 56, ui.palette.ink, { weight: 500 });
  };
  const right = (ui, r) => {
    ui.c.scale(r.w / 1200, r.h / 700);
    const pillW = ui.pill("单日最长", 740, 104, 52, "#ffcc92");
    void pillW;
    ui.title(String(peak), 1132, 430, 210, ui.palette.ink, { align: "right" });
    ui.body("分钟  /  周六", 1132, 540, 52, ui.palette.ink, { align: "right", weight: 500 });
  };
  const plate = width => ({ x: (w - width) / 2, y: h / 2 - width * 7 / 24,
    w: width, h: width * 7 / 12, radius: width * .04 });
  const large = plate(Math.min(w * .9, d * 1.24));
  const small = plate(Math.min(w * .54, d * .92));
  OilVideo.mount({ tl, ratio, bgm: "clean-pluck", draw(s, t, state, c) {
    const move = (a, b) => velocityCurve((t - a) / (b - a));
    const input = move(.1, .6) - move(2.22, 2.68);
    const split = .57 * (move(4.06, 4.84) - move(5.48, 6.12));
    const shrink = move(6.3, 7.25);
    const r = morphRect(large, small, shrink);
    r.y -= input * d * .082;
    prism.studio(c, w, h, theme);
    if (!paint) return;
    s.entity("report", "image", r.x, r.y, r.w, r.h);
    const main = (ui, box) => {
      paint(ui.c, box, move(2.38, 3.77), split);
      if (split > 0) {
        const x = split * box.w;
        ui.c.fillStyle = theme.accent;
        ui.c.fillRect(x - 2, 0, 4, box.h);
        ui.c.beginPath();
        ui.c.arc(x, box.h / 2, d * .027, 0, 2 * Math.PI);
        ui.c.fill();
        ui.c.fillStyle = "white";
        for (const dx of [-5, 2]) ui.c.fillRect(x + dx, box.h / 2 - 9, 3, 18);
      }
    };
    if (t <= 6.85) prism.cardSlot(c, r, { theme }, main);
    else prism.cardFan(c, r, [left, main, right], (t - 6.85) / 1.16, { theme, spread: .39, angle: .08 });
    if (input) {
      c.save();
      c.globalAlpha = input;
      prism.prompt(c, { x: w / 2 - d * .414, y: r.y + r.h + d * (.072 - .03 * input),
        w: d * .828, h: d * .12, label, count: keys.filter(at => t >= at).length,
        accent: theme.accent, theme, press: move(2.06, 2.2) - move(2.2, 2.34) });
      c.restore();
    }
  } });
  window.assetsReady.then(() => window.draw(0));
})();
