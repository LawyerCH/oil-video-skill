// An illustrative mobile redesign of the gallery's TerraBrew subscription page.
(() => {
  const { timeline, mount, peakCut, ease, springStep, clamp, lerp, lnLerp } = OilVideo;
  const facts = {
    title: "好咖啡，按周送达", prompt: "重做这个页面", brand: "TerraBrew",
    source: "Oil UI", context: "概念演示", result: "一句话，重做界面",
    pain: [{ text: "重点在哪？", weight: 1.16, color: "#0A0C10" },
      { text: "看着像模板", weight: .92, color: "#8A9099" }],
  };
  const sources = { logo: "assets/oil-logo.png", desktop: "assets/terrabrew.webp" };
  const load = src => Object.assign(new Image(), { src });
  const logo = load(sources.logo), site = load(sources.desktop);
  const blue = "#2447FF", coral = "#FF5A36", ink = "#0A0C10", hair = "#E8EAED";
  const tl = timeline(14, 1080, 1920);
  tl.loop = true;
  tl.masterGain = .34;
  const beats = [[0, "burst"], [.9, "breath"], [3.8, "burst"], [4.7, "breath"],
    [7.6, "burst"], [8.6, "breath"], [10.6, "burst"], [11.3, "hold"],
    [12.5, "burst"], [13.1, "breath"]];
  for (const [at, kind] of beats) tl.beat(at, kind);
  const ramp = (t, a, b, curve = ease.smooth) => curve((t - a) / (b - a));
  const pain = OilVideo.bubbles({ items: facts.pain, pop: -.29, hold: .49, drop: .33 });
  const send = .34, grab = 4.55, land = 6.3, publish = 8.14;
  const home = { x: 719, y: 1349 };
  tl.cursor([{ t: 0, ...home }, { t: .16, ...home }])
    .click(send, 785, 1331)
    .cursor([{ t: .57, x: 785, y: 1331 }, { t: 3.94, x: 776, y: 211 }])
    .hideCursor(.69, 3.92)
    .drag("coral", { start: grab, end: land, from: { x: 588, y: 205 },
      to: { x: 426, y: 856 }, anchor: { x: 32, y: 26 }, rotation: -.12, inertia: true,
      control: { x: 934, y: 423 }, curve: OilVideo.bezier(.39, .01, .57, .94) })
    .cursor([{ t: 6.64, x: 458, y: 882 }, { t: 7.56, x: 615, y: 708 }])
    .click(publish, 802, 402, { ring: false, bump: false })
    .hideCursor(8.53, 12.99)
    .cursor([{ t: 13.04, x: 220, y: 1378 }, { t: 13.91, ...home }, { t: 14, ...home }])
    .selectText("prompt", { start: 13.15, end: 13.63 })
    .sound("slide", 13.15, { duration: .5, pan: -.17, endPan: .1, gain: .6 })
    .sound("sheen", 1.01, { duration: 1.32, pan: -.21, endPan: .21, gain: .65 })
    .sound("sheen", land, { duration: .62, pan: -.15, endPan: .19, gain: .6 })
    .sound("release", 9.51, { gain: .74, pan: -.02 })
    .wash(10.7, 11.3, { color: blue, sound: "sheet" })
    .wash(12.5, 13.1, { color: blue, reverse: true, sound: "sheet" });
  function cutAt(at, point, dist) {
    const cut = peakCut({ at, out: { dur: 16 / 60, dist, dir: "down" },
      in: { dur: .4, dist: dist * 1.34 }, prep: .03 });
    tl.trackCut(cut, () => point);
    let stop = cut.at;
    while (cut.inU(stop) < .9) stop += 1 / 60;
    tl.sound("glide", at - .17, { duration: .34, gain: .65, point })
      .sound("bump", stop, { gain: .6 });
    return cut;
  }
  const rebuild = cutAt(.9, { x: 540, y: 808 }, 174);
  const pickup = cutAt(4.2, { x: 632, y: 249 }, 55);
  const output = cutAt(7.95, { x: 758, y: 381 }, 32);
  const pose = (x, y, zoom, pitch = 0, yaw = 0, roll = 0) => ({ x, y, zoom, pitch, yaw, roll });
  const open = pose(540, 960, 1.3, 4, -6, -1.6);
  const wide = pose(540, 889, 1.026);
  const delivered = pose(540, 978, 1.026);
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
  const button = pose(528, 1256, 1.55, -3, -4, -1);
  const exportKey = pose(560, 692, 1.62, 3, -4, -1);
  tl.camera = t => {
    if (t < rebuild.at)
      return ride(between(open, pose(550, 1064, 1.51, 3, -4), ramp(t, .16, .48, ease.settle)), rebuild, t);
    if (t < 2.9) {
      const p = between(pose(552, 748, 1.22), wide, ramp(t, 1.3, 2.9, ease.settle));
      p.x += 38 * Math.sin(Math.PI * ramp(t, 1.3, 2.9));
      return ride(p, rebuild, t);
    }
    if (t < pickup.at) return ride(wide, pickup, t);
    if (t < 4.7) return ride(macro, pickup, t);
    if (t < 7.5) {
      const near = tl.at(Math.min(land, t + .13)).drag("coral");
      const p = between(macro, fruit, clamp((near.y - 205) / 651));
      p.x += .10 * (near.x - lerp(588, 426, clamp((near.y - 205) / 651)));
      const down = between(p, button, ramp(t, 6.15, 6.68, ease.settle));
      return between(down, pose(476, 913, 1.12), ramp(t, 7.01, 7.49, ease.settle));
    }
    if (t < output.at) return ride(pose(476, 913, 1.12), output, t);
    if (t < 10.6) return ride(between(exportKey, delivered, ramp(t, 8.61, 9.54, ease.settle)), output, t);
    if (t < 12.5) return between(delivered, pose(540, 960, 1), ramp(t, 10.6, 11.3));
    return between(pose(545, 978, 1.15), open, ramp(t, 13.08, 13.84, ease.settle));
  };
  window.sheetTimes = [0, .39, 1.57, 2.95, 4.4, 5.11, 5.89, 6.55, 7.41, 8.21, 9.02, 10,
    10.91, 11.92, 12.81, 13.45];

  const press = age => 1 - .092 * (springStep(age, 55, .68) - springStep(age - .09, 31, .6));
  function layer(c, opacity, draw) {
    if (opacity <= 0) return;
    c.save();
    c.globalAlpha *= opacity;
    draw();
    c.restore();
  }
  function studio(s, t, state, c) {
    const final = ramp(t, 8.64, 9.55, ease.settle);
    const rebuilt = ramp(t, 1.03, 2.28, OilVideo.bezier(.5, 0, .24, 1));
    const painted = ramp(t, land, 6.92, ease.settle);
    const grip = state.drag("coral");
    const showTray = ramp(t, 2.35, 2.8) * (1 - ramp(t, 5.22, 5.48));
    const hideTitle = ramp(t, 5.44, 5.61) * (1 - ramp(t, 7.3, 7.46));
    const inspect = ramp(t, 5.61, 5.95) * (1 - ramp(t, 7.05, 7.3));
    const label = t >= .9 && t < 2.46 ? "应用规范" : t >= 2.46 && t < 6 ? "拖动换色" : facts.context;
    const typeIn = ramp(t, -1.00, -.86);
    const typeOut = 1 - ramp(t, 10.54, 10.69);
    const old = typeIn * (1 - ramp(t, .91, 1.12));
    const zoom = tl.camera(state.time).zoom;
    const compact = clamp((zoom - 1.07) / .35);
    const inset = 164 + compact * 122;
    const ui = 1 - ramp(t, 8.46, 8.63);
    const select = state.selection("prompt");
    const selected = t >= 0 ? 1 : select.progress;
    const headerOpacity = t >= 0 && t < .9 ? 1 - ramp(t, .12, .21)
      : 1 - ramp(t, 5.17, 5.36) * (1 - ramp(t, 7.18, 7.36));

    layer(c, ui, () => {
      s.box(96, 300, 888, 1010 - 67 * (1 - ramp(t, .9, 1.16)), "#FFF", 46, { material: true });
      const left = lerp(165, 286, compact);
      layer(c, headerOpacity * typeIn, () => {
        c.translate(0, 36 * (1 - ramp(t, .89, 1.04)));
        s.image(logo, left, 346, 66, 66);
        s.text(facts.source, left + 80, 383, 49, ink, "left", 180, 750);
        s.text(label, left + 233, 382, 36, "#555D68", "left", 160, 500);
        const push = press(t - publish);
        layer(c, 1 - ramp(t, 2.18, 2.36) * (1 - ramp(t, 7.18, 7.34)), () => {
          c.translate(758, 381);
          c.scale(push, push);
          s.box(-85, -42, 170, 84, rebuilt ? ink : hair, 42);
          s.text("导出", -7, 0, 41, rebuilt ? "#FFF" : "#4E5660", "center", 116, 600);
        });
      });
      const y = 452 + 24 * (1 - ramp(t, .89, 1.04));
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
        const w = [...facts.title].length * size;
        s.box(x - 8, y - 48, (w + 16) * selected, 92, "#D6DEFF", 6);
        s.text(facts.title, x, y, size, "#353D49", "left", 640, 560);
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
      layer(c, ramp(final, .68, 1) * (1 - ramp(t, 10.68, 10.86)), () => {
        const top = 206 - 303 * (1 - final);
        s.box(155, top, 770, 446, "#FFF", 32, { material: true });
        // The photograph carries through the wash after embedded type leaves.
        if (typeOut < 1)
          s.image(site, 170, top + 15, 740, 416, { radius: 20, crop: [768, 144, 832, 468] });
        layer(c, typeOut, () =>
          s.image(site, 170, top + 15, 740, 416, { radius: 20, crop: [0, 0, 1600, 900] }));
      });
      c.save();
      c.translate(540 - 24 * final, 882 + 160 * final);
      const k = 1 - .28 * final;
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
          { crop: [1600 - sourceWidth, 112, sourceWidth, crop], radius: 30 });
        const cta = 1 - ramp(t, 4.18, 4.2) * (1 - ramp(t, 4.99, 5.17));
        layer(c, cta, () => {
          s.box(164, 1170, 752, 110, color, 55);
          if (rebuilt > .55) layer(c, typeOut * ramp(t, 1.43, 1.61), () => {
            s.text("开启订阅", inset + 48, 1227, 44, color === coral ? ink : "#FFF", "left", 238, 650);
          });
          s.arrow(778 - 118 * compact, 1225, 76, color === coral ? ink : "#FFF");
        });
      }
      const edge = s.reveal(152, 466, 776, 820, rebuilt, () => design(blue));
      if (rebuilt < 1) s.box(edge - 4, 470, 8, 810, blue, 4);
      if (painted) s.reveal(152, 466, 776, 820, painted, () => design(coral));
      layer(c, ramp(t, 1.59, 1.91) * (1 - hideTitle) * typeOut, () => {
        s.text(facts.brand, inset, 521, 38, ink, "left", 290, 700, "Georgia");
        const menu = 1 - ramp(t, 5.22, 5.32) * (1 - ramp(t, 7.3, 7.46));
        layer(c, menu, () => {
          s.line(856 - compact * 116, 506, 916 - compact * 116, 506, ink, 4);
          s.line(856 - compact * 116, 524, 916 - compact * 116, 524, ink, 4);
        });
        s.text("好咖啡，", inset - 4, 598, 88, ink, "left", 585, 800);
        s.text("按周送达", inset - 4, 702, 88, ink, "left", 585, 800);
        s.box(inset + 362, 717, 23, 23, painted > .5 ? coral : blue, 12);
      });
      c.restore();
    }

    if (t >= 2.35 && t < land + .25) {
      layer(c, ramp(t, 2.35, 2.8) * (1 - ramp(t, land, land + .18)), () => {
        s.draggable(grip, () => {
          const r = 44 + grip.lift * 14;
          s.box(44 - r, 44 - r, r * 2, r * 2, coral, r);
        });
      });
    }
    if (t < .9) s.bubbles(pain(t), 96, 792, 888, 145);
    layer(c, 1 - ramp(t, .53, .69), () => {
      s.box(189, 1264, 682, 132, "#FFF", 66, { material: true });
      const edge = 254 + 374 * selected;
      const selectionInk = 1 - ramp(t, -.34, -.17);
      if (t < 0) {
        layer(c, selectionInk, () => s.box(254, 1287, 374 * selected, 85, "#D6DEFF", 5));
        select.lock(edge, 1307 + 46 * selected);
      }
      layer(c, typeIn, () => s.text(facts.prompt, 258, 1333, 61, ink, "left", 500, 620));
      c.translate(802, 1330);
      const k = press(t - send);
      c.scale(k, k);
      s.box(-54, -54, 108, 108, blue, 54);
      c.lineCap = "round";
      s.line(0, 23, 0, -21, "#FFF", 8);
      s.line(-21, 0, 0, -22, "#FFF", 8);
      s.line(21, 0, 0, -22, "#FFF", 8);
    });
    layer(c, typeOut, () => s.enter(t, 9.35, () => {
      s.box(344, 1442, 344, 104, ink, 56, { material: true });
      s.check(423, 1493, "#FFF");
      s.text("已导出", 472, 1495, 48, "#FFF", "left", 195, 600);
    }, { layer: 1, x: 508, y: 1493 }));
  }

  mount({ tl, ratio: "9:16", fps: 60, accent: blue, assets: [logo, site],
    bgm: { preset: "clean-pluck", bpm: 114, energy: .47, duck: true },
    draw(s, t, state, c) {
      if (t < 11.3 || t >= 12.5) {
        const local = t >= 12.5 ? t - 14 : t;
        return studio(s, local, state, c);
      }
      s.box(-220, -220, 1520, 2360, blue);
      s.enter(t, 11.3, () => {
        s.image(logo, 398, 493, 216, 216);
        s.text(facts.source, 504, 922, 277, "#FFF", "center", 864, 800);
      });
      s.enter(t, 11.3, () => {
        s.text(facts.result, 504, 1152, 73, "#FFF", "center", 852, 600);
      }, { layer: 1 });
    },
  });
  window.assetsReady.then(() => draw(0));
})();
