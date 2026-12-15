// An illustrative mobile redesign of the gallery's TerraBrew subscription page.
(() => {
  const { timeline, mount, peakCut, ease, springStep, clamp, lerp, lnLerp } = OilVideo;
  const facts = {
    headline: ["好咖啡，", "按周送达"], prompt: "重做这个页面", brand: "TerraBrew",
    source: "Oil UI", context: "概念演示", result: "一句话，重做界面",
    apply: "应用规范", drag: "拖动换色", action: "开启订阅", publish: "导出", saved: "已导出",
    pain: [{ text: "重点在哪？", weight: 1.16, color: "#0A0C10" },
      { text: "看着像模板", weight: .92, color: "#8A9099" }],
  };
  const sources = { logo: "assets/oil-logo.png", desktop: "assets/terrabrew.webp",
    hero: [0, 0, 1600, 900], detail: [768, 144, 832, 468], right: 1600, top: 112 };
  // All event times in seconds. Negative offsets belong to the end of the previous cycle.
  const T = {
    duration: 14, fps: 60, send: .34, rebuild: .9, trayBeat: 3.8, pickup: 4.2, grab: 4.55,
    dragBeat: 4.7, land: 6.3, exportBeat: 7.6, output: 7.95, publish: 8.14, finish: 8.6,
    exit: 10.35, wash: 10.45, accent: 10.65, lockup: 11.05, reset: 12.5, return: 13.1,
    bubbles: { pop: -.29, hold: .39, drop: .33 }, press: .09, advance: .13, blend: .30,
    cutOutFrames: 16, cutIn: .4, glide: .34, move: .16, sent: .57, trayReady: 3.94,
    clear: [.65, 3.92], afterDrop: 6.64, aim: 7.56, hide: [8.53, 12.99], resume: 13.04,
    select: [13.15, 13.63], home: 13.91, slide: .5, sheen: [1.01, 1.32], receive: 9.51,
    approach: [.16, .48], widen: [1.3, 2.9], frameButton: [6.15, 6.68], overview: [7.01, 7.49],
    followEnd: 7.5, pullBack: [8.61, 9.54], returnPose: [13.08, 13.84],
    phone: [8.64, 9.55], reveal: [1.03, 2.28], paintEnd: 6.92, trayIn: [2.35, 2.8],
    trayOut: [5.22, 5.48], swatchFade: .18, titleOut: [5.44, 5.61], titleIn: [7.3, 7.46],
    expand: [5.61, 5.95], shrink: [7.05, 7.3], hint: 2.46, hintEnd: 6, typeIn: [-1, -.86],
    typeOut: [10.29, 10.44], oldOut: [.91, 1.12], clearEditor: [8.46, 8.63],
    firstHeader: [.12, .21], headerOut: [5.17, 5.36], headerIn: [7.18, 7.36],
    grow: [.9, 1.16], raise: [.89, 1.04], exportOut: [2.18, 2.36], exportIn: [7.18, 7.34],
    desktopOut: [10.43, 10.61], ctaOut: [4.18, 4.2], ctaIn: [4.99, 5.17],
    actionIn: [1.43, 1.61], headlineIn: [1.59, 1.91], menuOut: [5.22, 5.32],
    menuExit: [7.60, 7.76], promptOut: [.48, .61], inkOut: [-.34, -.17], receipt: 9.31,
    sheet: [0, .39, 1.57, 2.95, 4.4, 5.11, 5.89, 6.55, 7.41, 8.21, 9.02, 10,
      10.74, 11.92, 12.81, 13.45],
  };
  const load = src => Object.assign(new Image(), { src });
  const logo = load(sources.logo), site = load(sources.desktop);
  const blue = "#2447FF", coral = "#FF5A36", ink = "#0A0C10", hair = "#E8EAED";
  const tl = timeline(T.duration, 1080, 1920);
  tl.loop = true;
  tl.masterGain = .34;
  const beats = [[0, "burst"], [T.rebuild, "breath"], [T.trayBeat, "burst"], [T.dragBeat, "breath"],
    [T.exportBeat, "burst"], [T.finish, "breath"], [T.exit, "burst", T.accent], [T.lockup, "hold"],
    [T.reset, "burst"], [T.return, "breath"]];
  for (const [at, kind, accent] of beats) tl.beat(at, kind, accent);
  const ramp = (t, a, b, curve = ease.smooth) => curve((t - a) / (b - a));
  const pain = OilVideo.bubbles({ items: facts.pain, ...T.bubbles });
  const field = { dx: -16, dy: -15 };
  const home = { x: 719 + field.dx, y: 1349 + field.dy };
  const hit = { x: 785 + field.dx, y: 1331 + field.dy };
  const swatch = { from: { x: 588, y: 205 }, to: { x: 426, y: 856 }, anchor: { x: 74, y: 73 } };
  tl.cursor([{ t: 0, ...home }, { t: T.move, ...home }])
    .click(T.send, hit.x, hit.y)
    .cursor([{ t: T.sent, ...hit }, { t: T.trayReady, x: 776, y: 211 }])
    .hideCursor(...T.clear)
    .drag("coral", { start: T.grab, end: T.land, ...swatch, rotation: -.12, inertia: true,
      control: { x: 934, y: 423 }, curve: OilVideo.bezier(.39, .01, .57, .94) })
    .cursor([{ t: T.afterDrop, x: swatch.to.x + swatch.anchor.x, y: swatch.to.y + swatch.anchor.y },
      { t: T.aim, x: 615, y: 708 }])
    .click(T.publish, 802, 402, { ring: false, bump: false })
    .hideCursor(...T.hide)
    .cursor([{ t: T.resume, x: 220 + field.dx, y: 1378 + field.dy },
      { t: T.home, ...home }, { t: T.duration, ...home }])
    .selectText("prompt", { start: T.select[0], end: T.select[1] })
    .sound("slide", T.select[0], { duration: T.slide, pan: -.17, endPan: .1, gain: .6 })
    .sound("sheen", T.sheen[0], { duration: T.sheen[1], pan: -.21, endPan: .21, gain: .65 })
    .sound("sheen", T.land, { duration: T.paintEnd - T.land, pan: -.15, endPan: .19, gain: .6 })
    .sound("release", T.receive, { gain: .74, pan: 0 })
    .wash(T.wash, T.lockup, { color: blue, sound: "sheet" })
    .wash(T.reset, T.return, { color: blue, reverse: true, sound: "sheet" });
  function cutAt(at, point, dist) {
    const cut = peakCut({ at, fps: T.fps, out: { dur: T.cutOutFrames / T.fps, dist, dir: "down" },
      in: { dur: T.cutIn, dist: dist * 1.34 }, prep: .03 });
    tl.trackCut(cut, () => point);
    let stop = cut.at;
    while (cut.inU(stop) < .9) stop += 1 / T.fps;
    tl.sound("glide", at - T.glide / 2, { duration: T.glide, gain: .65, point })
      .sound("bump", stop, { gain: .6 });
    return cut;
  }
  const rebuild = cutAt(T.rebuild, { x: 540, y: 808 }, 174);
  const pickup = cutAt(T.pickup, { x: swatch.from.x + 44, y: swatch.from.y + 44 }, 55);
  const output = cutAt(T.output, { x: 758, y: 381 }, 32);
  const pose = (x, y, zoom, pitch = 0, yaw = 0, roll = 0) => ({ x, y, zoom, pitch, yaw, roll });
  const open = pose(540, 960, 1.3, 4, -6, -1.6);
  const wide = pose(540, 889, 1.026);
  const delivered = pose(540, 974, 1);
  const neutral = pose(540, 960, 1);
  const returning = pose(545, 978, 1.15);
  const overview = pose(476, 913, 1.12);
  function between(a, b, u) {
    const p = {};
    for (const k in a) p[k] = (k === "zoom" ? lnLerp : lerp)(a[k], b[k], u);
    return p;
  }
  function ride(p, cut, t) {
    const delta = cut.offset(t);
    return { ...p, x: p.x - delta.x / p.zoom, y: p.y - delta.y / p.zoom };
  }
  const macro = pose(578, 574, 1.54, 3, 3, 1.2);
  const fruit = pose(520, 1008, 1.46, -3, -3, -1.2);
  const button = pose(528, 990, 1.62, -3, -4, -1);
  const exportKey = pose(560, 692, 1.62, 3, -4, -1);
  tl.camera = t => {
    if (t < rebuild.at)
      return ride(between(open, pose(550, 1064, 1.51, 3, -4), ramp(t, ...T.approach, ease.settle)), rebuild, t);
    if (t < T.widen[1]) {
      const p = between(pose(552, 748, 1.22), wide, ramp(t, ...T.widen, ease.settle));
      p.x += 38 * Math.sin(Math.PI * ramp(t, ...T.widen));
      return ride(p, rebuild, t);
    }
    if (t < pickup.at) return ride(wide, pickup, t);
    if (t < T.grab) return ride(macro, pickup, t);
    if (t < T.followEnd) {
      const { from, to } = swatch;
      const near = tl.at(Math.min(T.land, t + T.advance)).drag("coral");
      const u = clamp((near.y - from.y) / (to.y - from.y));
      const p = between(macro, fruit, u);
      p.x += .10 * (near.x - lerp(from.x, to.x, u));
      // Keep the tail of snap while the pre-viewed drag gradually takes control.
      const follow = between(macro, p, ease.settle((t - T.grab) / T.blend));
      const down = between(follow, button, ramp(t, ...T.frameButton, ease.settle));
      return ride(between(down, overview, ramp(t, ...T.overview, ease.settle)), pickup, t);
    }
    if (t < output.at) return ride(overview, output, t);
    if (t < T.exit) return ride(between(exportKey, delivered, ramp(t, ...T.pullBack, ease.settle)), output, t);
    if (t < T.reset) return between(delivered, neutral, ramp(t, T.exit, T.lockup));
    const underWash = between(neutral, returning, ramp(t, T.reset, T.returnPose[0]));
    return between(underWash, open, ramp(t, ...T.returnPose, ease.settle));
  };
  window.sheetTimes = T.sheet;

  // The type grid follows shot intent. Changing the lens cannot push labels into controls.
  function pageLayout(t) {
    const close = t < T.rebuild ? 1 : t < T.pickup ? 0 : t < T.output
      ? 1 - ramp(t, ...T.overview, ease.settle) : 1 - ramp(t, ...T.pullBack, ease.settle);
    const header = lerp(165, 272, close);
    const label = header + 221;
    const labelWidth = Math.min(146, 758 - 85 - 32 - label);
    return { header, label, labelWidth, inset: lerp(164, 286, close),
      menuRight: lerp(916, 800, close), arrow: lerp(778, 660, close) };
  }

  const press = age => 1 - .092 * (springStep(age, 55, .68) - springStep(age - T.press, 31, .6));
  function layer(c, opacity, draw) {
    if (opacity <= 0) return;
    c.save();
    c.globalAlpha *= opacity;
    draw();
    c.restore();
  }
  function studio(s, t, state, c) {
    const final = ramp(t, ...T.phone, ease.settle);
    const rebuilt = ramp(t, ...T.reveal, OilVideo.bezier(.5, 0, .24, 1));
    const painted = ramp(t, T.land, T.paintEnd, ease.settle);
    const grip = state.drag("coral");
    const showTray = ramp(t, ...T.trayIn) * (1 - ramp(t, ...T.trayOut));
    const hideTitle = ramp(t, ...T.titleOut) * (1 - ramp(t, ...T.titleIn));
    const inspect = ramp(t, ...T.expand) * (1 - ramp(t, ...T.shrink));
    const label = t >= T.rebuild && t < T.hint ? facts.apply : t >= T.hint && t < T.hintEnd ? facts.drag : facts.context;
    const typeIn = ramp(t, ...T.typeIn);
    const typeOut = 1 - ramp(t, ...T.typeOut);
    const old = typeIn * (1 - ramp(t, ...T.oldOut));
    const layout = pageLayout(t);
    const { inset, menuRight } = layout;
    const ui = 1 - ramp(t, ...T.clearEditor);
    const select = state.selection("prompt");
    const selected = t >= 0 ? 1 : select.progress;
    const headerOpacity = t >= 0 && t < T.rebuild ? 1 - ramp(t, ...T.firstHeader)
      : 1 - ramp(t, ...T.headerOut) * (1 - ramp(t, ...T.headerIn));

    layer(c, ui, () => {
      s.box(96, 300, 888, 1010 - 67 * (1 - ramp(t, ...T.grow)), "#FFF", 46, { material: true });
      const left = layout.header;
      layer(c, headerOpacity * typeIn, () => {
        c.translate(0, 36 * (1 - ramp(t, ...T.raise)));
        s.image(logo, left, 346, 66, 66);
        s.text(facts.source, left + 80, 383, 47, ink, "left", 135, 750);
        s.text(label, layout.label, 382, 36, "#555D68", "left", layout.labelWidth, 500);
        const push = press(t - T.publish);
        layer(c, 1 - ramp(t, ...T.exportOut) * (1 - ramp(t, ...T.exportIn)), () => {
          c.translate(758, 381);
          c.scale(push, push);
          s.box(-85, -42, 170, 84, rebuilt ? ink : hair, 42);
          s.text(facts.publish, -7, 0, 41, rebuilt ? "#FFF" : "#4E5660", "center", 116, 600);
        });
      });
      const y = 452 + 24 * (1 - ramp(t, ...T.raise));
      layer(c, headerOpacity, () => s.line(96, y, 984, y, hair));
    });

    layer(c, showTray, () => {
      s.box(462, 187, 428, 124, "#FFF", 60, { material: true });
      [blue, hair, ink, "#C9CED6"].forEach((color, i) => {
        s.box(486 + i * 102, 205, 88, 88, color, 44);
      });
    });

    if (rebuilt < 1) {
      layer(c, old, () => {
        const x = 251, y = 565, size = 60;
        const title = facts.headline.join("");
        const w = Math.min(640, [...title].length * size);
        s.box(x - 8, y - 48, (w + 16) * selected, 92, "#D6DEFF", 6);
        s.text(title, x, y, size, "#353D49", "left", 640, 560);
        if (selected === 1) {
          const edge = x - 8 + (w + 16) * selected;
          s.line(x - 8, y - 48, x - 8, y + 44, blue, 4);
          s.line(edge, y - 48, edge, y + 44, blue, 4);
          s.box(x - 16, y - 60, 16, 16, blue, 8);
          s.box(edge - 8, y + 40, 16, 16, blue, 8);
        }
      });
      for (let i = 0; i < 3; i++) {
        const x = 152 + i * 264;
        s.box(x, 686, 246, 304, "#C9CED6", 14);
        s.box(x, 1015, 200, 20, "#9DA4AE", 10);
        s.box(x, 1056, 236, 14, hair, 7);
        s.box(x, 1086, 182, 14, hair, 7);
        s.box(x, 1131, 238, 65, "#C9CED6", 12);
      }
    }

    if (rebuilt) {
      // Keep the full desktop hero clear of the moving handset. Its next row starts at y=905.
      layer(c, ramp(final, .68, 1) * (1 - ramp(t, ...T.desktopOut)), () => {
        const top = 205 - 298 * (1 - final);
        s.box(192, top, 696, 402, "#FFF", 32, { material: true });
        // The photograph carries through the wash after embedded type leaves.
        if (typeOut < 1)
          s.image(site, 204, top + 12, 672, 378, { radius: 20, crop: sources.detail });
        layer(c, typeOut, () =>
          s.image(site, 204, top + 12, 672, 378, { radius: 20, crop: sources.hero }));
      });
      c.save();
      c.translate(540, 882 + 150 * final);
      const k = 1 - .29 * final;
      c.scale(k, k);
      c.translate(-540, -882);
      if (final) {
        s.box(126, 374, 828, 1034, ink, 80, { material: true });
        s.box(142, 390, 796, 1002, "#FFF", 66);
        s.box(458, 413, 164, 29, ink, 15);
        s.box(448, 1348, 184, 9, ink, 5);
      }
      function design(color) {
        s.box(152, 466, 776, 820, "#FFF", 16);
        // Expand the photo into the vacated title area as the hand approaches.
        const height = 374 + 154 * inspect;
        const sourceWidth = lerp(904, 752, inspect);
        const crop = sourceWidth * height / 752;
        layer(c, inspect, () => s.box(155, 748 - 154 * inspect, 770, height + 18, color, 39));
        s.image(site, 164, 757 - 154 * inspect, 752, height,
          { crop: [sources.right - sourceWidth, sources.top, sourceWidth, crop], radius: 30 });
        const cta = 1 - ramp(t, ...T.ctaOut) * (1 - ramp(t, ...T.ctaIn));
        layer(c, cta, () => {
          s.box(164, 1170, 752, 110, color, 55);
          if (rebuilt > .55) layer(c, typeOut * ramp(t, ...T.actionIn), () => {
            s.text(facts.action, inset + 48, 1227, 44, color === coral ? ink : "#FFF", "left", 238, 650);
          });
          s.arrow(layout.arrow, 1225, 76, color === coral ? ink : "#FFF");
        });
      }
      const edge = s.reveal(152, 466, 776, 820, rebuilt, () => design(blue));
      if (rebuilt < 1) s.box(edge - 4, 470, 8, 810, blue, 4);
      if (painted) s.reveal(152, 466, 776, 820, painted, () => design(coral));
      layer(c, ramp(t, ...T.headlineIn) * (1 - hideTitle) * typeOut, () => {
        s.text(facts.brand, inset, 509, 38, ink, "left", 290, 700, "Georgia");
        const menu = (1 - ramp(t, ...T.menuOut) * (1 - ramp(t, ...T.titleIn))) * (1 - ramp(t, ...T.menuExit));
        layer(c, menu, () => {
          s.line(menuRight - 60, 506, menuRight, 506, ink, 4);
          s.line(menuRight - 60, 524, menuRight, 524, ink, 4);
        });
        s.text(facts.headline[0], inset - 4, 598, 91, ink, "left", 585, 800);
        s.text(facts.headline[1], inset - 4, 702, 91, ink, "left", 585, 800);
        s.box(inset + 370, 717, 23, 23, painted > .5 ? coral : blue, 12);
      });
      c.restore();
    }

    if (t >= T.trayIn[0] && t < T.land + T.swatchFade) {
      layer(c, ramp(t, ...T.trayIn) * (1 - ramp(t, T.land, T.land + T.swatchFade)), () => {
        s.draggable(grip, () => {
          const r = 44 + grip.lift * 31;
          s.box(44 - r, 44 - r, r * 2, r * 2, coral, r);
        });
      });
    }
    if (t < T.rebuild) s.bubbles(pain(t), 96, 792, 888, 145);
    layer(c, 1 - ramp(t, ...T.promptOut), () => {
      c.translate(field.dx, field.dy);
      s.box(189, 1264, 682, 132, "#FFF", 66, { material: true });
      const edge = 254 + 374 * selected;
      const selectionInk = 1 - ramp(t, ...T.inkOut);
      if (t < 0) {
        layer(c, selectionInk, () => s.box(254, 1287, 374 * selected, 85, "#D6DEFF", 5));
        select.lock(edge + field.dx, 1307 + field.dy + 46 * selected);
      }
      layer(c, typeIn, () => s.text(facts.prompt, 258, 1333, 61, ink, "left", 500, 620));
      c.translate(802, 1330);
      const k = press(t - T.send);
      c.scale(k, k);
      s.box(-54, -54, 108, 108, blue, 54);
      c.lineCap = "round";
      s.line(0, 23, 0, -21, "#FFF", 8);
      s.line(-21, 0, 0, -22, "#FFF", 8);
      s.line(21, 0, 0, -22, "#FFF", 8);
    });
    layer(c, typeOut, () => s.enter(t, T.receipt, () => {
      s.box(368, 1431, 344, 92, ink, 56, { material: true });
      s.check(447, 1476, "#FFF");
      s.text(facts.saved, 496, 1478, 48, "#FFF", "left", 195, 600);
    }, { layer: 1, x: 540, y: 1477 }));
  }

  mount({ tl, ratio: "9:16", fps: T.fps, accent: blue, assets: [logo, site],
    bgm: { preset: "clean-pluck", bpm: 114, energy: .47, duck: true },
    draw(s, t, state, c) {
      if (t < T.lockup || t >= T.reset) {
        const local = t >= T.reset ? t - T.duration : t;
        return studio(s, local, state, c);
      }
      s.box(-220, -220, 1520, 2360, blue);
      s.enter(t, T.lockup, () => {
        s.image(logo, 398, 493, 216, 216);
        s.text(facts.source, 504, 922, 277, "#FFF", "center", 864, 800);
      });
      s.enter(t, T.lockup, () => {
        s.text(facts.result, 504, 1152, 73, "#FFF", "center", 852, 600);
      }, { layer: 1 });
    },
  });
  window.assetsReady.then(() => draw(0));
})();
