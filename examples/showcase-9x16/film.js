// A concept exhibition made from Oil UI's own art-landing and intro plates.
(() => {
  const { timeline, mount, lnLerp, ease, velocityCurve, continuity } = OilVideo;
  const facts = {
    brand: "Plein Air", title: "水边", subtitle: "By the Pond", enter: "进入画展",
    prompt: "做一个线上画展", source: "Oil UI", concept: "Oil UI · 概念演示",
    theme: "主题色", label: "画布", publish: "导出", saved: "已导出", count: "3 幅作品",
    works: ["池畔", "日光"], indices: ["02   /   03", "03   /   03"],
  };
  const load = src => Object.assign(new Image(), { src });
  const art = { logo: load("assets/oil-logo.png"), dusk: load("assets/vessel-dusk-oil.webp"),
    sunlight: load("assets/pond-sunlight-r2.webp"),
    aerial: load("assets/oil-aerial.webp") };
  const blue = "#2657FF", coral = "#FF5A36";
  // All edits, gestures and exposure windows share the same frame clock.
  const fps = 60, span = (a, b) => [a / fps, b / fps];
  const T = {
    duration: 14, enter: span(39, 63), guideIn: span(16, 25), guideOut: span(61, 78),
    prompt: 96 / fps, cards: span(96, 141), field: span(113, 138), send: 2.46, press: .18,
    sendAway: span(143, 165), type: 165 / fps, snap: .42, edit: 228 / fps, palette: span(228, 268),
    grab: 4.6, land: 6.1, release: span(366, 379), paint: span(366, 389), target: span(302, 316),
    isolate: span(276, 313), restore: span(366, 401), titleOut: span(274, 292), titleIn: span(378, 397),
    proof: 432 / fps, publishIn: span(432, 475), stagger: 4 / fps, publish: 484 / fps,
    dismiss: span(488, 493), receipt: span(493, 498),
    exhibit: 516 / fps, caption: span(516, 535), nextOut: span(610, 624), next: span(610, 660),
    nextIn: span(646, 660), cover: 736 / fps, exit: span(736, 812),
    sheet: [0, .44, 1.42, 2.31, 3.24, 4.4, 5.35, 5.91, 6.75, 7.95, 8.43, 9.6,
      10.58, 11.72, 12.94, 13.6],
  };
  const tl = timeline(T.duration, 1080, 1920);
  tl.loop = true;
  tl.masterGain = .34;
  const front = OilVideo.bezier(.18, .52, .39, 1);
  const ink = "#101113", paper = "#FFFFFF";
  const serif = 'Georgia, "Songti SC", serif';
  const ramp = (t, [a, b], curve = velocityCurve) => curve((t - a) / (b - a));
  const side = { yaw: -14, pitch: 4, roll: -5.5 };
  const enterTilt = OilVideo.studioTilt({ enter: T.enter, ...side });
  const exitTilt = OilVideo.studioTilt({ exit: T.exit, ...side, timing: "settle" });
  const macro = 1.62;
  const layout = { header: 236, inset: 206, menuRight: 844, top: 380, w: 744, h: 1120 };
  const swatch = { from: { x: 666, y: 492 }, to: { x: 619, y: 1182 }, anchor: { x: 78, y: 77 } };
  const hit = { x: 768, y: 873 }, publish = { x: 774, y: 661 };
  const pivot = { x: swatch.from.x + 48, y: swatch.from.y + 48 };
  tl.targets = { swatch, hit, publish, pivot };
  tl.pageLayout = () => ({ ...layout });
  tl.camera = t => {
    let zoom;
    if (t < T.prompt) zoom = lnLerp(1, 1.21, ramp(t, T.enter));
    else if (t < T.type) zoom = macro;
    else if (t < T.edit) zoom = 1;
    else zoom = t < T.exhibit ? macro : 1;
    const tilt = t < T.cover ? enterTilt : exitTilt;
    const offset = t < T.cover ? 0 : 1 - ramp(t, T.exit, front);
    return { x: 540 - 116 * offset, y: 960 - 258 * offset, zoom, ...tilt(t) };
  };

  const proofY = (t, i) => 950 + 240 * (1 - ramp(t - i * T.stagger, T.publishIn, i ? ease.settle : front));

  function paintFrame(s, t, state, c) {
    function layer(alpha, paint) {
      if (alpha <= 0) return;
      c.save();
      c.globalAlpha *= alpha;
      paint();
      c.restore();
    }
    // Centre-crop to the actual viewport, without distorting the brushwork.
    function cover(key, asset, x, y, w, h, radius = 0, options = {}) {
      if (!asset.naturalWidth) return;
      const crop = OilVideo.coverCrop(asset, w, h);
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
    function enterButton(x, y, color, size = 1) {
      c.save();
      c.translate(x, y);
      c.scale(size, size);
      s.box(-120, -42, 240, 84, color, 42, { key: "cta", role: "button" });
      s.text(facts.enter, -88, 1, 35, paper, "left", 144, 600, { key: "cta/label" });
      arrow(78, 0, paper, .88);
      c.restore();
    }
    // The editor crops the same composed page. Only its viewport and
    // temporary editing layers change, never the relative title or CTA.
    function hero(editing = false) {
      const dim = editing ? ramp(t, T.isolate, ease.smooth) - ramp(t, T.restore, ease.smooth) : 0;
      const painted = editing ? ramp(t, T.paint) : 1;
      const { inset } = layout;
      cover(editing ? "canvas" : "painting", art.dusk, inset, 518, 668, 734, 10);
      layer(dim * .46, () => s.box(inset, 518, 668, 734, "#071E2C", 10));
      const type = editing ? 1 - ramp(t, T.titleOut) + ramp(t, T.titleIn) : 1;
      layer(type, () => title(540, 705, 118));
      enterButton(540, 1134, continuity.color(blue, coral, painted), 1.1);
      if (editing) s.guide("cta", {
        opacity: ramp(t, T.target) * (1 - painted), extension: 620,
        color: "#78AEFF", lineColor: "#D6E5FF99", handleFill: paper,
      });
    }
    function site() {
      const { inset, top, w, h, menuRight } = layout;
      s.box((1080 - w) / 2, top, w, h, paper, 30, { key: "cover", material: true });
      s.text(facts.brand, layout.header - 20, 451, 56, ink, "left", 360, "italic", serif, { key: "brand" });
      for (const y of [440, 458]) s.line(menuRight - 54, y, menuRight, y, ink, 4);
      hero();
      cover("sunlight", art.sunlight, inset, 1272, 324, 182, 9);
      cover("aerial", art.aerial, 550, 1272, 324, 182, 9);
      const opacity = ramp(t, T.guideIn) * (1 - ramp(t, T.guideOut));
      s.guide("cover", { opacity, color: blue });
    }
    function request() {
      const arrive = ramp(t, T.cards, front);
      c.save();
      c.translate(0, 330 * (1 - arrive) - 38 * ramp(t, T.sendAway, ease.slam));
      for (const [i, asset] of [art.sunlight, art.aerial, art.dusk].entries()) {
        c.save();
        c.translate(540 + (i - 1) * (54 + 114 * arrive), 600 + Math.abs(i - 1) * 24);
        c.rotate((i - 1) * .14 * arrive);
        s.box(-108, -139, 216, 278, paper, 14, { material: true });
        cover("sample/" + i, asset, -100, -131, 200, 262, 8);
        c.restore();
      }
      c.restore();
      const u = ramp(t, T.field, ease.settle);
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
      const settle = ramp(t, T.palette, front);
      c.save();
      c.translate(0, 96);
      hero(true);
      c.restore();
      c.save();
      c.translate(-44 * (1 - settle), -40 * (1 - settle));
      s.box(260, 476, 560, 128, paper, 64, { key: "palette", material: true });
      s.text(facts.theme, 298, 542, 39, ink, "left", 152, 600, { key: "theme" });
      for (const [i, color] of [blue, "#6B8879", coral].entries())
        s.box(462 + i * 104, 496, 88, 88, color, 44);
      layer(1 - painted, () => s.check(506, 540, paper));
      layer(painted, () => s.check(714, 540, paper));
      layer(1 - ramp(t, T.release), () => {
        s.draggable(grip, () => {
          const r = 48 + 10 * grip.lift;
          s.box(48 - r, 48 - r, 2 * r, 2 * r, coral, r,
            { key: "coral", role: "swatch", focus: [swatch.anchor.x, swatch.anchor.y] });
        });
      });
      c.restore();
    }
    function publish() {
      // Inspect the exhibition as a set of plates, not a smaller copy
      // of the page that would immediately have to be enlarged again.
      for (const [i, asset] of [art.dusk, art.aerial, art.sunlight].entries()) {
        const x = 226 + i * 214;
        const y = proofY(t, i);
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
      layer(1 - ramp(t, T.dismiss), () => {
        s.text(facts.publish, 0, 2, 39, paper, "center", 114, 600, { key: "export/label" });
      });
      layer(ramp(t, T.receipt), () => {
        s.check(-54, 1, paper);
        s.text(facts.saved, 13, 2, 32, paper, "center", 104, 600, { key: "saved" });
      });
      c.restore();
    }
    function exhibition() {
      const w = Math.max(tl.width, s.viewport.w);
      const left = 540 - w / 2, u = ramp(t, T.next, ease.smooth);
      const travel = 128 * (tl.width / w);
      const entry = ramp(t, T.caption, front);
      // A continuous drift through the water, blending the two paintings
      // in place. Both layers cover the entire output throughout.
      const x = left - travel * (1 - u) - 92 * (1 - entry);
      if (u < 1) cover("exhibition", art.aerial, x, 0, w + travel + 92, 1920, 0,
        { fullBleed: true, fraction: 1 - u });
      layer(u, () => cover("next", art.sunlight, x, 0, w + travel, 1920, 0, { fullBleed: true }));
      const shadow = c.createRadialGradient(232, 1360, 0, 232, 1360, 670);
      shadow.addColorStop(0, continuity.color("#071B1B52", "#06191BD0", u));
      shadow.addColorStop(.42, continuity.color("#071B1B30", "#06191B99", u));
      shadow.addColorStop(1, "#071B1B00");
      c.fillStyle = shadow;
      c.fillRect(left, 640, w, 1280);
      c.save();
      c.translate(0, 56 * (1 - ramp(t, T.caption, ease.snap)));
      for (const [i, label] of facts.works.entries()) {
        const opacity = i ? ramp(t, T.nextIn) : 1 - ramp(t, T.nextOut);
        layer(opacity, () => {
          s.text(facts.indices[i], 128, 1256, 43, paper, "left", 400, 500, serif, { key: "number/" + i });
          s.text(label, 122, 1384, 131, paper, "left", 830, 600, serif, { key: "work/" + i });
        });
      }
      c.restore();
    }
    if (t < T.prompt || t >= T.cover) site();
    else if (t < T.type) request();
    else if (t < T.edit) s.typographyBeat(facts.source, (t - T.type) / T.snap, { size: 268 });
    else if (t < T.proof) palette();
    else if (t < T.exhibit) publish();
    else exhibition();
  }

  tl.beat(0, "breath");
  for (const [at, beat, fromAnchor, toAnchor, intent] of [
    [T.prompt, "burst", "cover", "sample/2", "从画展封面切到三幅原作"],
    [T.type, "hold", "prompt", "wordmark", "发送后停在纯白字标"],
    [T.edit, "burst", "wordmark", "canvas", "将视线交给主题色和画展入口"],
    [T.proof, "burst", "canvas", "toolbar", "换色完成，直接给出导出操作"],
    [T.exhibit, "burst", "toolbar", "exhibition", "进入全幅作品"],
    [T.cover, "hold", "next", "cover", "将成品留在白棚中"],
  ]) {
    tl.beat(at, beat);
    tl.bridge({ id: "cut/" + toAnchor, kind: "cut", atFrame: Math.round(at * fps),
      fromAnchor, toAnchor, intent, shutterIsolation: true });
  }
  tl.beat(T.grab, "breath").beat(T.next[0], "burst");
  const grip = position => ({ x: position.x + swatch.anchor.x, y: position.y + swatch.anchor.y });
  const silent = { sound: false, bump: false, ring: false };
  tl.cursor([{ t: T.prompt, x: 732, y: 1110 }, { t: 2.15, x: 732, y: 1110 }])
    .click(T.send, hit.x, hit.y, silent)
    .cursor([{ t: 2.52, ...hit }, { t: 3.86, x: 572, y: 534 }, { t: 4.37, ...grip(swatch.from) }])
    .hideCursor(2.68, 3.86)
    .drag("coral", { ...swatch, start: T.grab, end: T.land, contacts: false, gain: .68, rotation: 0,
      curve: u => velocityCurve((u - .15) / .7), control: { x: 740, y: 895 } })
    .cursor([{ t: 6.39, ...grip(swatch.to) }, { t: 7.55, x: 542, y: 756 },
      { t: 7.69, x: 542, y: 756 }])
    .hideCursor(6.38, 7.55)
    .click(T.publish, publish.x, publish.y, silent)
    .hideCursor(8.18, T.duration);
  for (const [id, at, start, end, subject] of [
    ["aerial", 51 / fps, ...T.enter, () => ({ x: 712, y: 1363 })],
    ["coral", (T.grab + T.land) / 2, T.grab, T.land, t => {
      const d = tl.at(t).drag("coral");
      return { x: d.x + 48, y: d.y + 48 };
    }],
    ["proof/1", 444 / fps, ...T.publishIn, t => ({ x: 540, y: proofY(t, 1) + 205 })],
  ]) {
    tl.trackCut({ at }, subject);
    tl.bridge(id, at, { key: id, peakKey: id, pre: (at - start) * fps, post: (end - at) * fps });
  }
  for (const span of [T.cards, T.field, T.sendAway, T.palette, T.publishIn, T.caption, T.next, T.exit]) tl.blur(...span);
  tl.blur(T.type, T.type + T.snap)
    .sound("sheet", T.prompt, { freq: 360, gain: .55, duration: .32 })
    .cue("click-button-soft", "prompt/send", T.send, { point: hit, gainDb: -15, lowpass: 2350 })
    .cue("whoosh-fast-soft", "editor/in", T.edit, { meets: "move-peak", gainDb: -18, lowpass: 2200 })
    .cue("click-mouse-medium", "coral/grab", T.grab, { point: pivot, gainDb: -15, lowpass: 1100 })
    .cue("zip-out-soft", "coral/release", T.land, { meets: "release", point: swatch.to, gainDb: -16, lowpass: 2200 })
    .cue("click-button-soft", "coral/drop", T.land, { layerOf: "coral/release", point: swatch.to, gainDb: -21, lowpass: 2200 })
    .cue("click-mouse-medium", "export/press", T.publish, { point: publish, gainDb: -13, lowpass: 1100 })
    .cue("shimmer-short-soft", "export/saved", T.receipt[0], { gainDb: -23, lowpass: 2400 })
    .sound("sheet", T.exhibit, { freq: 277, gain: .25, duration: .3 });
  window.sheetTimes = T.sheet;
  mount({ tl, ratio: "9:16", fps, accent: blue, assets: Object.values(art),
    bgm: { preset: "clean-pluck", bpm: 114, energy: .47, duck: true }, draw: paintFrame });
  window.assetsReady.then(() => draw(0));
})();
