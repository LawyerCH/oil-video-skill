(() => {
  const { prism, velocityCurve, lerp, morphRect } = OilVideo;
  const ratio = new URLSearchParams(location.search).get("ratio") || "16:9";
  const [w, h] = OilVideo.ratios[ratio];
  const d = Math.min(w, h), wide = w > h;
  const tl = OilVideo.timeline(9, w, h).scene(0, "waterside");
  const submit = 3.4, label = "保留暮色，画成油画";
  const keys = [1.8, 1.9, 2.07, 2.18, 2.27, 2.48, 2.6, 2.75, 2.85];
  tl.beat(1.1).beat(submit, "burst").beat(4.8).beat(7, "hold");
  tl.sound("tone", .05, { freq: 293.66, gain: .45 });
  tl.sound("glide", 1.08);
  keys.forEach((t, i) => tl.sound("key", t, { pan: -.18 + i * .04, gain: .38 }));
  tl.tap("press", "send", submit, { x: .73 });
  tl.sound("sheen", 3.84, { pan: -.38, endPan: .38, gain: .68 });
  tl.sound("slide", 4.95, { duration: .75, pan: -.42, endPan: .12 });
  tl.tap("tick", "retract", 6.2);
  tl.sound("glide", 7.23, { gain: .8 });
  tl.blur(.95, 1.65).blur(7, 7.85);

  const full = { x: 0, y: 0, w, h };
  const width = Math.min(w * .91, h * 1.08);
  const plate = { x: (w - width) / 2, y: h / 2 - width / 3, w: width, h: width / 1.5, radius: d * .025 };
  let paint;
  window.assetsReady = prism.load({
    original: "assets/plein-pond-dusk.webp", oil: "assets/vessel-dusk-oil.webp",
  }).then(({ original, oil }) => {
    paint = prism.spectral(original, oil, { focus: [.90, .54] });
  });

  OilVideo.mount({ tl, ratio, bgm: "clean-pluck", draw(s, t, state, c) {
    if (!paint) return;
    const move = (a, b) => velocityCurve((t - a) / (b - a));
    const enter = move(.95, 1.65), exit = move(7, 7.85);
    const dock = move(1.22, 1.77) - move(3.47, 4.06);
    const split = .58 * (move(4.95, 5.7) - move(6.2, 6.8));
    const r = morphRect(full, plate, enter - exit);
    r.y -= dock * d * .085;
    const push = 1 + .042 * (1 - enter) * move(0, 1.2) + .032 * move(7.6, 9);
    r.w *= push;
    r.h *= push;
    r.x -= (push - 1) * w * .77;
    r.y -= (push - 1) * h * .52;

    prism.studio(c, w, h);
    s.entity("art", "image", r.x, r.y, r.w, r.h);
    c.save();
    c.beginPath();
    c.roundRect(r.x, r.y, r.w, r.h, r.radius);
    c.shadowColor = "#23162954";
    c.shadowBlur = d * .055;
    c.shadowOffsetY = d * .022;
    c.fillStyle = "#262637";
    c.fill();
    c.shadowColor = "transparent";
    c.clip();
    paint(c, r, move(3.57, 4.75), split);
    const title = 1 - move(.7, 1.19), signature = move(7.58, 8.14);
    if (title || signature) {
      const shade = c.createLinearGradient(0, 0, wide ? w * .7 : 0, wide ? 0 : h * .53);
      shade.addColorStop(0, "#0f1018b8");
      shade.addColorStop(1, "#0f101800");
      c.globalAlpha = title || signature;
      c.fillStyle = shade;
      c.fillRect(0, 0, w, h);
      c.fillStyle = "#fff9eb";
      c.translate(w * .085, (wide ? .52 : .235) * h - d * .045 * (1 - c.globalAlpha));
      c.font = title ? '600 ' + d * .115 + 'px "Songti SC", serif' : 'italic ' + d * .155 + 'px Georgia, serif';
      c.fillText(title ? "留住暮色" : "Oil UI", 0, 0);
      c.font = '500 ' + d * .032 + 'px "PingFang SC", sans-serif';
      c.fillText(title ? "Oil UI   /   概念演示" : "水 岸 暮 色", 3, d * .075);
    }
    c.restore();

    if (dock > 0) {
      c.save();
      c.globalAlpha = dock;
      const size = Math.min(w * .83, d * .94), height = d * .134;
      prism.prompt(c, {
        x: (w - size) / 2, y: plate.y + plate.h - d * (.04 - .036 * (1 - dock)),
        w: size, h: height, label, count: keys.filter(at => t >= at).length,
        press: move(3.28, submit) - move(submit, 3.56),
      });
      c.restore();
    }
    const compare = move(4.77, 5.02) - move(6.7, 6.98);
    if (compare > 0) {
      c.save();
      c.globalAlpha = compare;
      c.translate(r.x + r.w * split, h / 2);
      c.fillStyle = "#fffcf4";
      c.shadowColor = "#1c142889";
      c.shadowBlur = 12;
      const inset = r.radius * (1 - velocityCurve(split / .04));
      c.fillRect(-2, -r.h / 2 + inset, 4, r.h - 2 * inset);
      c.beginPath();
      c.arc(0, 0, d * .032, 0, 2 * Math.PI);
      c.fill();
      c.shadowColor = "transparent";
      c.fillStyle = "#29222e";
      for (const dx of [-6, 3]) c.fillRect(dx, -10, 3, 20);
      c.restore();
      c.save();
      c.globalAlpha = move(5.15, 5.57) - move(6.21, 6.55);
      c.font = '500 ' + d * .034 + 'px "PingFang SC", sans-serif';
      c.fillStyle = "#373437";
      c.fillText("原景", r.x, r.y + r.h + d * .072);
      c.textAlign = "right";
      c.fillText("油画", r.x + r.w, r.y + r.h + d * .072);
      c.restore();
    }
  } });
  window.assetsReady.then(() => draw(0));
})();
