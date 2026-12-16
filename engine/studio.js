(() => {
  // A small exhibition editor. The film owns all times, copy and artworks.
  OilVideo.studio = (tl, T, { art, facts, blue, coral }) => {
    const { lnLerp, ease, velocityCurve, continuity } = OilVideo;
    const ink = "#101113", silver = "#E5E6E9", paper = "#FFFFFF";
    const serif = 'Georgia, "Songti SC", serif';
    const ramp = (t, [a, b], curve = velocityCurve) => curve((t - a) / (b - a));
    const tilt = OilVideo.studioTilt({ enter: T.enter, exit: T.exit, yaw: -14, pitch: 4, roll: -5.5 });
    const macro = 1.62;
    const layout = { header: 236, inset: 206, menuRight: 844, top: 380, w: 744, h: 1120 };
    const swatch = { from: { x: 666, y: 492 }, to: { x: 642, y: 1132 }, anchor: { x: 78, y: 77 } };
    const hit = { x: 768, y: 873 }, publish = { x: 774, y: 661 };
    const pivot = { x: swatch.from.x + 48, y: swatch.from.y + 48 };
    tl.targets = { swatch, hit, publish, pivot };
    tl.pageLayout = () => ({ ...layout });
    tl.camera = t => {
      let zoom;
      if (t < T.prompt) zoom = lnLerp(1, 1.21, ramp(t, T.enter));
      else if (t < T.type) zoom = macro;
      else if (t < T.edit) zoom = 1;
      else zoom = lnLerp(macro, 1, ramp(t, T.pull));
      const offset = t < T.cover ? 0 : 1 - ramp(t, T.exit);
      return { x: 540 - 116 * offset, y: 960 - 258 * offset, zoom, ...tilt(t) };
    };

    function draw(s, t, state, c) {
      function layer(alpha, paint) {
        if (alpha <= 0) return;
        c.save();
        c.globalAlpha *= alpha;
        paint();
        c.restore();
      }
      // Centre-crop to the actual viewport, without distorting the brushwork.
      function cover(key, asset, x, y, w, h, radius = 0, options = {}) {
        const W = asset.naturalWidth, H = asset.naturalHeight;
        const k = Math.max(w / W, h / H);
        const crop = [(W - w / k) / 2, (H - h / k) / 2, w / k, h / k];
        s.image(asset, x, y, w, h, { key, radius, crop, ...options });
      }
      const press = at => 1 - .07 * Math.sin(Math.PI * OilVideo.clamp((t - at) / T.press)) ** 2;
      function arrow(x, y, color, size = 1) {
        c.save();
        c.translate(x, y);
        c.scale(size, size);
        c.lineCap = "round";
        s.line(-12, 12, 12, -12, color, 4);
        s.line(-9, -12, 12, -12, color, 4);
        s.line(12, 9, 12, -12, color, 4);
        c.restore();
      }
      function title(x, y, size) {
        const center = y + size * .32;
        const shade = c.createRadialGradient(x, center, 0, x, center, size * 1.8);
        shade.addColorStop(0, "#081C2988");
        shade.addColorStop(1, "#081C2900");
        c.fillStyle = shade;
        c.fillRect(x - size * 2, center - size * 2, size * 4, size * 4);
        s.text(facts.title, x, y, size, paper, "center", size * 2.6, 600, serif, { key: "title" });
        s.text(facts.subtitle, x, y + size * 1.05, size * .39, paper,
          "center", size * 3.2, "italic", serif, { key: "subtitle" });
      }
      function enterButton(x, y, color, size = 1, extra = 0) {
        c.save();
        c.translate(x, y);
        c.scale(size, size);
        s.box(-120, -42, 240 + extra, 84, color, 42, { key: "cta", role: "button" });
        s.text(facts.enter, -88, 1, 35, paper, "left", 144, 600, { key: "cta/label" });
        arrow(78 + extra, 0, paper, .88);
        c.restore();
      }
      function site(device) {
        const { inset, top, w, h, menuRight } = layout;
        const x = (1080 - w) / 2;
        if (device) {
          c.save();
          c.translate(540, 902);
          c.scale(.81, .81);
          c.translate(-540, -940);
          s.box(x - 14, top - 66, w + 28, h + 116, ink, 88, { key: "phone", material: true });
          s.box(x, top - 52, w, h + 88, paper, 74);
          s.box(451, top - 35, 178, 36, ink, 18, { key: "speaker", host: "phone" });
          s.box(438, top + h + 5, 204, 10, ink, 5, { key: "indicator", host: "phone" });
        } else {
          s.box(x, top, w, h, paper, 30, { key: "cover", material: true });
        }
        s.text(facts.brand, layout.header - 20, 451, 56, ink, "left", 360, "italic", serif, { key: "brand" });
        for (const y of [440, 458]) s.line(menuRight - 54, y, menuRight, y, ink, 4);
        cover("painting", art.dusk, inset, 518, 668, 734, 10);
        title(540, 705, 118);
        enterButton(540, 1134, coral, device ? 1.29 : 1.1);
        cover("sunlight", art.sunlight, inset, 1272, 324, 182, 9);
        cover("aerial", art.aerial, 550, 1272, 324, 182, 9);
        if (!device) {
          const opacity = ramp(t, T.guideIn) * (1 - ramp(t, T.guideOut));
          s.guide("cover", { opacity, color: blue });
        } else {
          c.restore();
          const progress = ramp(t, T.receipt);
          layer(progress, () => {
            const y = 1480 + 18 * (1 - progress);
            s.box(397, y - 48, 286, 96, ink, 48, { key: "receipt" });
            s.check(460, y, paper);
            s.text(facts.saved, 502, y, 44, paper, "left", 160, 600, { key: "saved" });
          });
        }
      }
      function request() {
        const arrive = ramp(t, T.cards);
        c.save();
        c.translate(0, 330 * (1 - arrive));
        for (const [i, asset] of [art.sunlight, art.aerial, art.dusk].entries()) {
          c.save();
          c.translate(540 + (i - 1) * (54 + 114 * arrive), 600 + Math.abs(i - 1) * 24);
          c.rotate((i - 1) * .14 * arrive);
          s.box(-108, -139, 216, 278, paper, 14, { material: true });
          cover("sample/" + i, asset, -100, -131, 200, 262, 8);
          c.restore();
        }
        c.restore();
        const u = ramp(t, T.field);
        layer(u, () => {
          c.translate(0, 60 * (1 - u));
          s.box(256, 791, 568, 122, paper, 61, { key: "prompt", material: true });
          s.text(facts.prompt, 300, 852, 51, ink, "left", 388, 600, { key: "prompt/label" });
          c.save();
          c.translate(760, 852);
          const scale = press(T.send);
          c.scale(scale, scale);
          s.box(-46, -46, 92, 92, blue, 46, { key: "send", role: "button" });
          c.lineCap = "round";
          s.line(0, 17, 0, -17, paper, 5);
          for (const sign of [-1, 1]) s.line(sign * 16, -1, 0, -17, paper, 5);
          c.restore();
          s.image(art.logo, 405, 970, 44, 44, { key: "logo" });
          s.text(facts.concept, 464, 994, 30, "#4B5059", "left", 260, 500, { key: "concept" });
        });
      }
      function palette() {
        const grip = state.drag("coral"), painted = ramp(t, T.paint);
        const settle = ramp(t, T.palette);
        const x = 540 - 44 * (1 - settle);
        c.save();
        c.translate(0, 198 * (1 - settle));
        // Isolate the drop target on the working plane during pickup.
        const clear = ramp(t, T.isolate, ease.smooth);
        const restore = ramp(t, T.restore, ease.smooth);
        const progress = 1 - clear + restore;
        if (progress > 0) {
          c.save();
          c.beginPath();
          if (restore > 0) c.rect(168, 614, 744 * restore, 744);
          else c.rect(168, 614 + 744 * clear, 744, 744 * (1 - clear));
          c.clip();
          cover("canvas", art.dusk, 168, 614, 744, 744, 10, { fraction: progress });
          c.restore();
        }
        layer(1 - ramp(t, T.titleOut) + ramp(t, T.titleIn), () => title(434, 802, 100));
        c.translate(0, -110 * (1 - settle));
        enterButton(504, 1180, continuity.color(blue, coral, painted), 1.14, 86);
        s.guide("cta", { opacity: ramp(t, T.target) * (1 - ramp(t, T.paint)), extension: 620,
          color: blue, handle: 12 });
        c.restore();
        c.save();
        c.translate(x - 540, 0);
        s.box(260, 476, 560, 128, paper, 64, { key: "palette", material: true });
        s.text(facts.theme, 298, 542, 39, ink, "left", 152, 600, { key: "theme" });
        for (const [i, color] of [blue, "#6B8879", silver].entries())
          s.box(462 + i * 104, 496, 88, 88, color, 44);
        c.restore();
        layer(1 - ramp(t, T.release), () => {
          c.translate(x - 540, 0);
          s.draggable(grip, () => {
            const r = 48 + 29 * grip.lift;
            s.box(48 - r, 48 - r, 2 * r, 2 * r, coral, r,
              { key: "coral", role: "swatch", focus: [swatch.anchor.x, swatch.anchor.y] });
          });
        });
      }
      function publish() {
        // Inspect the exhibition as a set of plates, not a smaller copy
        // of the page that would immediately have to be enlarged again.
        const top = 950;
        for (const [i, asset] of [art.dusk, art.aerial, art.sunlight].entries()) {
          const u = ramp(t - i * T.stagger, T.publishIn);
          const x = 226 + i * 214;
          const y = top + 240 * (1 - u);
          cover("proof/" + i, asset, x, y, 200, 410, 12);
        }
        s.text(facts.title, 268, 871, 66, ink, "left", 240, 600, serif, { key: "proof/title" });
        s.text(facts.count, 781, 879, 34, ink, "right", 192, 500, { key: "proof/count" });
        s.box(248, 568, 584, 134, paper, 36, { key: "toolbar", material: true });
        s.image(art.logo, 274, 608, 54, 54, { key: "logo" });
        s.text(facts.source, 339, 637, 41, ink, "left", 120, 700, { key: "source" });
        s.text(facts.label, 510, 637, 36, ink, "left", 99, 500, { key: "label" });
        c.save();
        c.translate(722, 635);
        const scale = press(T.publish);
        c.scale(scale, scale);
        s.box(-82, -40, 164, 80, ink, 40, { key: "export", role: "button" });
        s.text(facts.publish, 0, 2, 39, paper, "center", 114, 600, { key: "export/label" });
        c.restore();
      }
      function exhibition() {
        const w = Math.max(tl.width, s.viewport.w);
        const left = 540 - w / 2, u = ramp(t, T.next, ease.smooth);
        // Advance the two prints together under the wipe. Their common
        // travel is much shorter than moving a full screen through the lens.
        const travel = .12 * tl.width * (tl.width / w), x = left - travel * (1 - u);
        if (u < 1) cover("exhibition", art.aerial, x, 0, w + travel, 1920, 0, { fullBleed: true, fraction: 1 - u });
        s.reveal(left, 0, w, 1920, u, () =>
          cover("next", art.sunlight, x, 0, w + travel, 1920, 0, { fullBleed: true, fraction: u }));
        const shadow = c.createLinearGradient(0, 920, 0, 1650);
        shadow.addColorStop(0, "transparent");
        shadow.addColorStop(1, "#071B1BB8");
        c.fillStyle = shadow;
        c.fillRect(540 - w / 2, 920, w, 1000);
        c.save();
        c.translate(0, 59 * (1 - ramp(t, T.caption, ease.snap)));
        for (const [i, label] of facts.works.entries()) {
          const opacity = i ? ramp(t, T.nextIn) : 1 - ramp(t, T.nextOut);
          layer(opacity, () => {
            s.text(facts.indices[i], 128, 1256, 43, paper, "left", 400, 500, serif, { key: "number/" + i });
            s.text(label, 122, 1384, 131, paper, "left", 830, 600, serif, { key: "work/" + i });
          });
        }
        c.restore();
      }
      if (t < T.prompt || t >= T.cover) site(false);
      else if (t < T.type) request();
      else if (t < T.edit) s.typographyBeat(facts.source, (t - T.type) / T.snap, { size: 278 });
      else if (t < T.proof) palette();
      else if (t < T.device) publish();
      else if (t < T.exhibit) site(true);
      else exhibition();
    }
    return { targets: tl.targets, draw };
  };
})();
