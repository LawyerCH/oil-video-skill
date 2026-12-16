// A concept exhibition made from Oil UI's own art-landing and intro plates.
// One continuous take on one white stage: every change of subject is carried
// by a shared element (unpack, collapse, handoff, morph, expandToBleed).
(() => {
  const { timeline, mount, lnLerp, ease, velocityCurve, continuity, morphRect, unpack,
    expandToBleed, handoff, frontView } = OilVideo;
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
  const keys = [126, 130, 135, 139, 143, 148, 152];
  const T = {
    duration: 14, enter: span(39, 63), guideOut: span(61, 78), guideEnd: span(818, 830),
    unpack: span(84, 126), field: span(100, 124), keys: keys.map(f => f / fps), keyFade: 3 / fps,
    send: 157 / fps, press: .18, collapse: span(160, 182), mark: span(164, 190),
    handoff: span(206, 246), edit: 228 / fps,
    grab: 4.6, land: 6.1, release: span(366, 379), paint: span(366, 389), target: span(302, 316),
    isolate: span(276, 313), restore: span(366, 401), titleOut: span(274, 292), titleIn: span(378, 397),
    morph: span(420, 460), morphOut: span(420, 436), morphIn: span(440, 460),
    publishIn: span(428, 466), proofFade: span(420, 440), stagger: 4 / fps, publish: 484 / fps,
    dismiss: span(488, 493), receipt: span(493, 498),
    expand: span(516, 556), cut: 540 / fps, caption: span(552, 575),
    next: span(650, 690), nextOut: span(650, 664), nextIn: span(676, 690),
    pond: span(765, 795), pondOut: span(778, 795), leave: span(516, 530), close: span(790, 830), exit: span(800, 836),
    sheet: [0, .9, 1.75, 2.3, 3.3, 4.2, 5.35, 5.91, 6.75, 7.4, 8.3, 9.8,
      10.5, 11.2, 12.2, 13.9],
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
  const macro = 1.62, centre = { x: 540, y: 960 };
  const layout = { header: 236, inset: 206, menuRight: 844, top: 380, w: 744, h: 1120 };
  const swatch = { from: { x: 666, y: 492 }, to: { x: 619, y: 1182 }, anchor: { x: 78, y: 77 } };
  const hit = { x: 768, y: 873 }, publish = { x: 774, y: 661 }, sendAt = { x: 760, y: 852 };
  const pivot = { x: swatch.from.x + 48, y: swatch.from.y + 48 };
  // Shared slots. The same keyed plates travel between these layouts.
  const slots = {
    painting: { x: 206, y: 518, w: 668, h: 734, radius: 10 },
    sunlight: { x: 206, y: 1272, w: 324, h: 182, radius: 9 },
    aerial: { x: 550, y: 1272, w: 324, h: 182, radius: 9 },
    canvas: { x: 206, y: 614, w: 668, h: 734, radius: 10 },
    palette: { x: 260, y: 476, w: 560, h: 128, radius: 64 },
    toolbar: { x: 248, y: 568, w: 584, h: 134, radius: 36 },
    proof: i => ({ x: 226 + i * 214, y: 950, w: 200, h: 410, radius: 12 }),
  };
  const card = i => ({ x: 440 + (i - 1) * 168, y: 469 + Math.abs(i - 1) * 24, w: 200, h: 262,
    radius: 8, rotation: (i - 1) * .14 });
  const fanOrder = ["sunlight", "aerial", "painting"];
  const macroView = frontView({ ...centre, zoom: macro }, 1080, 1920);
  const screen = { x: 0, y: 0, w: 1080, h: 1920 };
  tl.targets = { swatch, hit, publish, pivot };
  tl.pageLayout = () => ({ ...layout });
  // Zoom only ever pushes in during the first shot. The single match cut
  // happens under a full-bleed plate, where the stage is re-based to 1x.
  tl.camera = t => {
    const zoom = t < T.cut ? lnLerp(1, 1.21, ramp(t, T.enter)) * lnLerp(1, macro / 1.21, ramp(t, T.unpack)) : 1;
    const tilt = t < T.cut ? enterTilt : exitTilt;
    return { x: 540, y: 960, zoom, ...tilt(t) };
  };

  const proofY = (t, i) => 950 + 240 * (1 - ramp(t - i * T.stagger, T.publishIn, i ? ease.settle : front));
  const expandAt = t => ramp(t, T.expand, ease.smooth);
  // The plate's box in output pixels, identical on both sides of the match cut.
  function plateRect(t) {
    const k = expandAt(t), move = expandToBleed(slots.proof(1), macroView, k);
    const r = slots.proof(1), p = move.point(r), s = move.scale * macro;
    return { x: centre.x + (p.x - centre.x) * macro, y: centre.y + (p.y - centre.y) * macro,
      w: r.w * s, h: r.h * s, radius: 12 * (1 - k) * s };
  }

  function paintFrame(s, t, state, c) {
    function layer(alpha, paint) {
      if (alpha <= 0) return;
      c.save();
      c.globalAlpha *= Math.min(1, alpha);
      paint();
      c.restore();
    }
    // Centre-crop to the actual box, without distorting the brushwork.
    function cover(key, asset, x, y, w, h, radius = 0, options = {}) {
      if (!asset.naturalWidth) return;
      const crop = OilVideo.coverCrop(asset, w, h);
      s.image(asset, x, y, w, h, { key, radius, crop, ...options });
    }
    function plate(key, asset, r, options) {
      c.save();
      c.translate(r.x + r.w / 2, r.y + r.h / 2);
      c.rotate(r.rotation ?? 0);
      cover(key, asset, -r.w / 2, -r.h / 2, r.w, r.h, r.radius ?? 0, options);
      c.restore();
    }
    // Map one slot onto another uniformly, so overlays ride on their plate.
    function ride(from, to) {
      const k = Math.min(to.w / from.w, to.h / from.h);
      c.translate(to.x + to.w / 2, to.y + to.h / 2);
      c.scale(k, k);
      c.translate(-(from.x + from.w / 2), -(from.y + from.h / 2));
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
    function heroLayers(editing, alpha = 1) {
      const dim = editing ? ramp(t, T.isolate, ease.smooth) - ramp(t, T.restore, ease.smooth) : 0;
      const painted = editing ? ramp(t, T.paint) : 1;
      const { inset } = layout;
      layer(alpha * dim * .46, () => s.box(inset, 518, 668, 734, "#071E2C", 10));
      const type = editing ? 1 - ramp(t, T.titleOut) + ramp(t, T.titleIn) : 1;
      layer(alpha * type, () => title(540, 705, 118));
      layer(alpha, () => enterButton(540, 1134, continuity.color(blue, coral, painted), 1.1));
      if (editing && alpha === 1) s.guide("cta", {
        opacity: ramp(t, T.target) * (1 - painted), extension: 620,
        color: "#78AEFF", lineColor: "#D6E5FF99", handleFill: paper,
      });
    }
    function site(fade = 1) {
      const { inset, top, w, h, menuRight } = layout;
      layer(fade, () => {
        s.box((1080 - w) / 2, top, w, h, paper, 30, { key: "cover", material: true });
        s.text(facts.brand, layout.header - 20, 451, 56, ink, "left", 360, "italic", serif, { key: "brand" });
        for (const y of [440, 458]) s.line(menuRight - 54, y, menuRight, y, ink, 4);
      });
      cover("painting", art.dusk, inset, 518, 668, 734, 10);
      heroLayers(false, fade);
      cover("sunlight", art.sunlight, inset, 1272, 324, 182, 9);
      cover("aerial", art.aerial, 550, 1272, 324, 182, 9);
      const opacity = t < 4 ? 1 - ramp(t, T.guideOut) : ramp(t, T.guideEnd);
      s.guide("cover", { opacity, color: blue });
    }
    // The page's three plates unpack into a fan of cards: same keys, same pixels.
    function fan(k) {
      const from = fanOrder.map(key => slots[key]), to = fanOrder.map((_, i) => card(i));
      const rects = unpack(from, to, k, { spread: .18, curve: ease.smooth });
      const assets = [art.sunlight, art.aerial, art.dusk];
      for (const [i, r] of rects.entries()) {
        const settled = OilVideo.stagger(k, i, 3, .18);
        layer(settled, () => {
          c.save();
          c.translate(r.x + r.w / 2, r.y + r.h / 2);
          c.rotate(r.rotation);
          s.box(-r.w / 2 - 8, -r.h / 2 - 8, r.w + 16, r.h + 16, paper, 14, { material: true });
          c.restore();
        });
        plate(fanOrder[i], assets[i], r);
      }
    }
    function field() {
      const u = ramp(t, T.field, ease.settle);
      layer(u, () => {
        c.translate(0, 60 * (1 - u));
        s.box(256, 791, 568, 122, paper, 61, { key: "prompt", material: true });
        // One glyph per keystroke; each fades over three frames.
        for (const [i, glyph] of [...facts.prompt].entries()) {
          const a = OilVideo.clamp((t - T.keys[i]) / T.keyFade);
          layer(a, () => s.text(glyph, 300 + i * 51, 852, 51, ink, "left", 51, 600, { key: "prompt/" + i }));
        }
        c.save();
        c.translate(sendAt.x, sendAt.y);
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
    function opening() {
      const k = ramp(t, T.unpack, OilVideo.clamp);
      if (k <= 0) return site();
      // Page chrome lets go first; the plates keep travelling.
      const chrome = 1 - ramp(t, [T.unpack[0], T.unpack[0] + .3], ease.smooth);
      layer(chrome, () => {
        const { top, w, h, menuRight } = layout;
        s.box((1080 - w) / 2, top, w, h, paper, 30, { key: "cover", material: true });
        s.text(facts.brand, layout.header - 20, 451, 56, ink, "left", 360, "italic", serif, { key: "brand" });
        for (const y of [440, 458]) s.line(menuRight - 54, y, menuRight, y, ink, 4);
      });
      fan(k);
      const hero = unpack(fanOrder.map(key => slots[key]), fanOrder.map((_, i) => card(i)), k,
        { spread: .18, curve: ease.smooth })[2];
      layer(chrome * legible(hero, slots.painting), () => {
        c.save();
        ride(slots.painting, hero);
        heroLayers(false);
        c.restore();
      });
      // The send press gathers the request into the button, which opens as the wordmark.
      gatherInto(false);
    }
    // Text fades before its scale drops below the legibility floor.
    function legible(r, from) {
      return OilVideo.clamp((Math.min(r.w / from.w, r.h / from.h) - .72) / .28);
    }
    function gatherInto(cards) {
      const gather = ramp(t, T.collapse, ease.smooth), k = 1 - .82 * gather;
      const toward = () => {
        c.translate(sendAt.x, sendAt.y);
        c.scale(k, k);
        c.translate(-sendAt.x, -sendAt.y);
      };
      if (cards) layer(1 - gather, () => {
        toward();
        fan(1);
      });
      layer(Math.min(1 - gather, OilVideo.clamp((k - .72) / .28)), () => {
        toward();
        field();
      });
    }
    // The wordmark rests on pure paper: the studio falloff lifts away and returns.
    function paperWash() {
      layer(ramp(t, T.collapse, ease.smooth) * (1 - ramp(t, T.handoff, ease.smooth)),
        () => s.box(-2160, -3840, 5400, 9600, paper, 0, { bleed: true }));
    }
    function wordmark(dy = 0, alpha = 1) {
      const u = ramp(t, T.mark, ease.smooth);
      const x = sendAt.x + (centre.x - sendAt.x) * u, y = sendAt.y + (centre.y - sendAt.y) * u + dy;
      const size = 268 / macro;
      layer(alpha * ramp(t, [T.mark[0], T.mark[0] + .16], ease.smooth), () => {
        c.translate(x, y);
        c.scale(.72 + .28 * u, .72 + .28 * u);
        c.letterSpacing = size * -.06 + "px";
        s.text(facts.source, size * .03, 0, size, ink, "center", 700, 700, 'Arial, "PingFang SC", sans-serif',
          { key: "wordmark" });
      });
    }
    function palette(shift = 0, overlay = 1) {
      const grip = state.drag("coral"), painted = ramp(t, T.paint);
      c.save();
      c.translate(0, shift);
      c.save();
      c.translate(0, 96);
      cover("canvas", art.dusk, layout.inset, 518, 668, 734, 10);
      heroLayers(true, overlay);
      c.restore();
      pill(0);
      layer(1 - ramp(t, T.release), () => {
        s.draggable(grip, () => {
          const r = 48 + 10 * grip.lift;
          s.box(48 - r, 48 - r, 2 * r, 2 * r, coral, r,
            { key: "coral", role: "swatch", focus: [swatch.anchor.x, swatch.anchor.y] });
        });
      });
      c.restore();
      function pill() {
        const p = slots.palette;
        s.box(p.x, p.y, p.w, p.h, paper, p.radius, { key: "toolbar", material: true });
        s.text(facts.theme, 298, 542, 39, ink, "left", 152, 600, { key: "theme" });
        for (const [i, color] of [blue, "#6B8879", coral].entries())
          s.box(462 + i * 104, 496, 88, 88, color, 44);
        layer(1 - painted, () => s.check(506, 540, paper));
        layer(painted, () => s.check(714, 540, paper));
      }
    }
    // The finished canvas folds into the first proof while the palette
    // pill reshapes into the export toolbar.
    function publishLayer() {
      const m = ramp(t, T.morph, ease.smooth);
      const proofIn = ramp(t, T.morphIn, ease.smooth), out = 1 - ramp(t, T.morphOut, ease.smooth);
      const bar = morphRect(slots.palette, slots.toolbar, m), stay = 1 - ramp(t, T.leave, ease.smooth);
      layer(stay, () => s.box(bar.x, bar.y, bar.w, bar.h, paper, bar.radius, { key: "toolbar", material: true }));
      layer(out, () => {
        c.save();
        c.translate(bar.x - slots.palette.x, bar.y - slots.palette.y);
        s.text(facts.theme, 298, 542, 39, ink, "left", 152, 600, { key: "theme" });
        for (const [i, color] of [blue, "#6B8879", coral].entries())
          s.box(462 + i * 104, 496, 88, 88, color, 44);
        s.check(714, 540, paper);
        c.restore();
      });
      const sheet = morphRect(slots.canvas, slots.proof(0), ease.smooth(m));
      layer(stay, () => plate("canvas", art.dusk, sheet));
      layer(out * legible(sheet, slots.canvas), () => {
        c.save();
        ride(slots.painting, sheet);
        heroLayers(false);
        c.restore();
      });
      for (const [i, asset] of [art.aerial, art.sunlight].entries()) {
        const r = slots.proof(i + 1);
        layer(ramp(t - (i + 1) * T.stagger, T.proofFade, ease.smooth) * (i ? stay : 1), () =>
          cover("proof/" + (i + 1), asset, r.x, proofY(t, i + 1), r.w, r.h, r.radius * (1 - expandAt(t))));
      }
      layer(proofIn * stay, () => {
        s.text(facts.title, 268, 871, 66, ink, "left", 240, 600, serif, { key: "proof/title" });
        s.text(facts.count, 781, 879, 34, ink, "right", 192, 500, { key: "proof/count" });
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
      });
    }
    function publishStage() {
      c.save();
      expandToBleed(slots.proof(1), macroView, expandAt(t)).apply(c);
      publishLayer();
      c.restore();
    }
    function exhibition() {
      const r = plateRect(t), u = ramp(t, T.next, ease.smooth);
      const drift = -96 * u;
      const box = { ...r, y: r.y + drift };
      cover("exhibition", art.aerial, box.x, box.y, box.w, box.h, box.radius,
        { fullBleed: true, fraction: 1 - u });
      layer(u, () => cover("next", art.sunlight, box.x, box.y, box.w, box.h, 0, { fullBleed: true }));
      const reveal = ramp(t, T.caption, ease.smooth);
      layer(reveal, () => {
        const shadow = c.createRadialGradient(232, 1360, 0, 232, 1360, 670);
        shadow.addColorStop(0, continuity.color("#071B1B52", "#06191BD0", u));
        shadow.addColorStop(.42, continuity.color("#071B1B30", "#06191B99", u));
        shadow.addColorStop(1, "#071B1B00");
        c.fillStyle = shadow;
        c.fillRect(0, 640, 1080, 1280);
      });
      c.save();
      c.translate(0, 56 * (1 - ramp(t, T.caption, ease.snap)));
      for (const [i, label] of facts.works.entries()) {
        const opacity = i ? ramp(t, T.nextIn) : reveal * (1 - ramp(t, T.nextOut));
        layer(opacity, () => {
          s.text(facts.indices[i], 128, 1256, 43, paper, "left", 400, 500, serif, { key: "number/" + i });
          s.text(label, 122, 1384, 131, paper, "left", 830, 600, serif, { key: "work/" + i });
        });
      }
      c.restore();
    }
    // 水边 returns full-bleed, then the page collapses around it into the tilted card.
    function closing() {
      const d = ramp(t, T.pond, ease.smooth);
      layer(1 - ramp(t, T.pondOut, ease.smooth), exhibition);
      layer(d, () => {
        c.save();
        expandToBleed(slots.painting, screen, 1 - ramp(t, T.close, ease.smooth)).apply(c);
        site();
        c.restore();
      });
    }
    function scene() {
      if (t < T.unpack[0] || t >= T.close[1]) site();
      else if (t < T.collapse[0]) opening();
      else if (t < T.handoff[0]) {
        paperWash();
        gatherInto(true);
        wordmark();
      } else if (t < T.morph[0]) {
        paperWash();
        const h = handoff(ramp(t, T.handoff, ease.smooth), 1100);
        if (h.progress < 1) wordmark(h.out.y, 1 - h.progress);
        layer(ease.smooth(1.6 * h.progress), () => palette(h.in.y, ease.smooth((h.progress - .72) / .28)));
      } else if (t < T.cut) publishStage();
      else if (t < T.pond[0]) exhibition();
      else closing();
    }
    // Shared elements may cross the frame edge only while a transition runs.
    const moving = [T.unpack, T.collapse, T.handoff, T.morph, T.expand, T.pond, T.close]
      .some(([a, b]) => t >= a && t <= b);
    if (moving) s.transit(scene);
    else scene();
  }

  tl.beat(0, "breath");
  for (const [at, kind] of [[1.4, "burst"], [2.5, "hold"], [3.42, "burst"], [4.6, "breath"], [7, "burst"],
    [8.6, "burst"], [9.6, "hold"], [650 / fps, "breath"], [11.5, "hold"], [12.75, "burst"]]) tl.beat(at, kind);
  // The only edit: a match cut under the full-bleed plate re-bases the camera.
  tl.bridge({ id: "cut/exhibition", kind: "cut", atFrame: Math.round(T.cut * fps), fromAnchor: "proof/1",
    toAnchor: "exhibition", intent: "满版遮挡下的匹配剪，舞台倍率回到 1", shutterIsolation: true });
  const grip = position => ({ x: position.x + swatch.anchor.x, y: position.y + swatch.anchor.y });
  const silent = { sound: false, bump: false, ring: false };
  tl.hideCursor(0, 1.9).cursor([{ t: 1.7, x: 732, y: 1110 }, { t: 2.3, x: 732, y: 1110 }])
    .click(T.send, hit.x, hit.y, silent)
    .cursor([{ t: 2.68, ...hit }, { t: 3.92, x: 572, y: 534 }, { t: 4.37, ...grip(swatch.from) }])
    .hideCursor(2.8, 3.92)
    .drag("coral", { ...swatch, start: T.grab, end: T.land, contacts: false, gain: .3, rotation: 0,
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
    ["proof/1", 439 / fps, ...T.publishIn, t => ({ x: 540, y: proofY(t, 1) + 205 })],
  ]) {
    tl.trackCut({ at }, subject);
    tl.bridge(id, at, { key: id, peakKey: id, pre: (at - start) * fps, post: (end - at) * fps });
  }
  for (const span of [T.unpack, T.field, T.collapse, T.mark, T.handoff, T.morph, T.publishIn, T.expand,
    T.caption, T.next, T.close]) tl.blur(...span);
  // Foreground rhythm: every visible contact gets one crisp, short transient.
  const fanLand = [.82, .91, 1].map(u => T.unpack[0] + (T.unpack[1] - T.unpack[0]) * u);
  const landed = [0, 1, 2].map(i => T.publishIn[1] + i * T.stagger);
  fanLand.forEach((at, i) => tl.tap("deal", "fan/" + i, at, { point: { x: 540 + (i - 1) * 168, y: 600 } }));
  T.keys.forEach((at, i) => tl.tap("type", "prompt/key/" + i, at,
    { point: { x: 325 + i * 51, y: 852 }, gainDb: [-7, -9, -8, -7, -10, -8, -7][i] }));
  tl.tap("press", "prompt/send", T.send, { point: hit })
    .tap("lift", "prompt/send/up", T.send + .075, { point: hit })
    .tap("knock", "wordmark/land", T.mark[1] - .1)
    .tap("air", "editor/in", T.handoff[0] + .03)
    .tap("tick", "coral/hover", 4.37, { point: grip(swatch.from) })
    .tap("press", "coral/grab", T.grab, { point: pivot })
    .tap("tick", "cta/guide", T.target[0], { point: { x: 540, y: 1230 } })
    .tap("release", "coral/release", T.land, { point: swatch.to })
    .tap("snap", "coral/drop", T.land, { layerOf: "coral/release", point: swatch.to })
    .tap("tick", "theme/check", T.paint[1], { point: { x: 714, y: 540 } })
    .tap("air", "toolbar/in", T.morph[0] + .03, { gainDb: -18 });
  landed.forEach((at, i) => tl.tap("snap", "proof/" + i + "/land", at,
    { point: { x: 326 + i * 214, y: 1155 }, gainDb: -8 - i }));
  tl.tap("press", "export/press", T.publish, { point: publish })
    .tap("lift", "export/press/up", T.publish + .075, { point: publish })
    .tap("tap", "export/saved", T.receipt[0], { point: publish })
    .tap("glint", "export/receipt", T.receipt[0] + .07, { layerOf: "export/saved", lowpass: 4200, gainDb: -19 })
    .tap("air", "exhibit/in", T.expand[0] + .03, { gainDb: -14 })
    .tap("tick", "caption/land", T.caption[1] - .1, { point: { x: 240, y: 1384 }, gainDb: -12 })
    .tap("air", "pond/in", T.close[0] + .03, { gainDb: -18 })
    .tap("snap", "cover/guide", T.guideEnd[0] + .05, { point: { x: 540, y: 400 } });
  window.sheetTimes = T.sheet;
  mount({ tl, ratio: "9:16", fps, accent: blue, assets: Object.values(art),
    bgm: { preset: "clean-pluck", bpm: 114, energy: .47, gain: -6, duck: true }, draw: paintFrame });
  window.assetsReady.then(() => draw(0));
})();
