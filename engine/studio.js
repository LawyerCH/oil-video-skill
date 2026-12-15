(() => {
  // Reusable mobile editor. The film owns the clock, copy, crop sources and gesture bindings.
  OilVideo.studio = (tl, T, { logo, site, sources, facts, blue, coral }) => {
    const { ease, velocityCurve, springStep, clamp, lerp, continuity } = OilVideo;
    const ink = "#0A0C10", hair = "#E8EAED";
    const ramp = (t, a, b, curve = ease.smooth) => curve((t - a) / (b - a));
    const pain = OilVideo.bubbles({ items: facts.pain, ...T.bubbles });
    const field = { dx: -16, dy: -15 };
    const home = { x: 719 + field.dx, y: 1349 + field.dy };
    const hit = { x: 785 + field.dx, y: 1331 + field.dy };
    const swatch = { from: { x: 588, y: 205 }, to: { x: 426, y: 856 }, anchor: { x: 74, y: 73 } };
    const pivot = { x: swatch.from.x + 44, y: swatch.from.y + 44 };
    const publish = { x: 802, y: 402 }, page = { x: 540, y: 805 };
    const pose = (x, y, zoom, pitch = 0, yaw = 0, roll = 0) => ({ x, y, zoom, pitch, yaw, roll });
    const format = new URLSearchParams(globalThis.location?.search).get("ratio") ?? "9:16";
    const [width, height] = OilVideo.ratios[format];
    const open = pose(540, 960, 1.3, 4, -6, -1.6);
    // Keep the upper selection grip and the lower send target in view throughout the push.
    const pressView = width >= height ? pose(690, 982, 1.51, 3, -4) : pose(550, 1064, 1.51, 3, -4);
    const editor = pose(552, 748, 1.22), wide = pose(540, 889, 1.026);
    const macro = pose(578, 574, 1.54, 3, 3, 1.2), fruit = pose(520, 1008, 1.46, -3, -3, -1.2);
    const button = pose(528, 990, 1.62, -3, -4, -1), overview = pose(476, 913, 1.12);
    const exportKey = pose(560, 661, 1.62, 3, -4, -1), delivered = pose(540, 974, 1);
    const neutral = pose(540, 960, 1), returning = pose(545, 978, 1.15);
    // Fit the active workspace, omitting the top and bottom paper margins on wide canvases.
    tl.wideHeight = 1540;
    const between = tl.pose;
    function phase(t, interval) {
      const u = clamp((t - interval[0]) / (interval[1] - interval[0]));
      // Bias the export push toward the touch while retaining zero endpoint derivatives.
      return velocityCurve(interval === T.exportBridge ? u - .18 * u * (1 - u) : u);
    }
    tl.camera = t => {
      if (t < T.rebuildBridge[1]) {
        const p = between(open, pressView, ramp(t, ...T.approach, ease.settle));
        return between(p, editor, phase(t, T.rebuildBridge), page);
      }
      if (t < T.widen[1]) {
        const p = between(editor, wide, ramp(t, ...T.widen, ease.settle));
        p.x += 38 * Math.sin(Math.PI * ramp(t, ...T.widen));
        return p;
      }
      if (t < T.grab) return between(wide, macro, phase(t, T.pickupBridge), pivot);
      if (t < T.followEnd) {
        const { from, to } = swatch;
        const near = tl.at(Math.min(T.land, t + T.advance)).drag("coral");
        const u = clamp((near.y - from.y) / (to.y - from.y));
        const p = between(macro, fruit, u);
        p.x += .10 * (near.x - lerp(from.x, to.x, u));
        const follow = between(macro, p, ease.settle((t - T.grab) / T.blend));
        const down = between(follow, button, ramp(t, ...T.frameButton, ease.settle));
        return between(down, overview, phase(t, T.overview));
      }
      if (t < T.exit) {
        const push = between(overview, exportKey, phase(t, T.exportBridge), publish);
        return between(push, delivered, ramp(t, ...T.pullBack, ease.settle));
      }
      if (t < T.reset) return between(delivered, neutral, ramp(t, T.exit, T.lockup));
      const underWash = between(neutral, returning, ramp(t, T.reset, T.returnPose[0]));
      return between(underWash, open, ramp(t, ...T.returnPose, ease.settle));
    };
    function pageLayout(t) {
      const close = 1 - phase(t, T.rebuildBridge) + phase(t, T.pickupBridge) - phase(t, T.overview)
        + phase(t, T.exportBridge) - ramp(t, ...T.pullBack, ease.settle);
      const header = lerp(165, 272, close), label = header + 221;
      const labelWidth = Math.min(146, 758 - 85 - 32 - label);
      return { close, header, label, labelWidth, inset: lerp(164, 286, close),
        menuRight: lerp(916, 800, close), arrow: lerp(778, 660, close) };
    }
    tl.pageLayout = pageLayout;
    tl.targets = { home, hit, swatch, field, publish, pivot, page };
    const press = age => 1 - .092 * (springStep(age, 55, .68) - springStep(age - T.press, 31, .6));
    function layer(c, opacity, draw) {
      if (opacity <= 1e-12) return;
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
      const typeIn = ramp(t, ...T.typeIn);
      const typeOut = 1 - ramp(t, ...T.typeOut);
      const old = typeIn * (1 - ramp(t, ...T.oldOut));
      const layout = pageLayout(t);
      const { inset, menuRight } = layout;
      const ui = 1 - ramp(t, ...T.clearEditor);
      const select = state.selection("prompt");
      const selected = t >= 0 ? 1 : select.progress;
      const headerOpacity = (1 - ramp(t, ...T.firstHeader) * (1 - ramp(t, ...T.raise))) *
        (1 - ramp(t, ...T.headerOut) * (1 - ramp(t, ...T.headerIn)));
      const bezel = phase(t, T.bezel);
      const enabled = ramp(t, ...T.enabled);
      function handset() {
        c.translate(540, 882 + 150 * final);
        const k = 1 - .29 * final;
        c.scale(k, k);
        c.translate(-540, -882);
      }
      c.save();
      handset();
      const leftEdge = 96 + 30 * bezel, topEdge = 300 + 74 * bezel;
      const pageWidth = 888 - 60 * bezel, pageHeight = 943 + 67 * ramp(t, ...T.grow) + 24 * bezel;
      const border = 16 * bezel, radius = 46 + 34 * bezel;
      s.box(leftEdge, topEdge, pageWidth, pageHeight, continuity.color("#ffffff", ink, bezel), radius,
        { key: "page", material: true });
      s.box(leftEdge + border, topEdge + border, pageWidth - 2 * border, pageHeight - 2 * border, "#FFF", radius - 14 * bezel);
      const extension = phase(t, T.accessories);
      layer(c, extension, () => {
        const w = .2 + .8 * extension;
        s.box(540 - 82 * w, topEdge + 8 + 31 * extension, 164 * w, 29, ink, 15,
          { key: "speaker", host: "page", role: "hardware" });
        s.box(540 - 92 * w, topEdge + pageHeight - 10 - 50 * extension, 184 * w, 9, ink, 5,
          { key: "indicator", host: "page", role: "hardware" });
      });
      c.restore();

      layer(c, ui, () => {
        const left = layout.header;
        layer(c, headerOpacity * typeIn, () => {
          c.translate(0, 36 * (1 - ramp(t, ...T.raise)));
          s.image(logo, left, 346, 66, 66);
          s.text(facts.source, left + 80, 383, 47, ink, "left", 135, 750);
          const change = ramp(t, ...T.swapHint);
          const hint = (label, progress, alpha) => layer(c, alpha, () => {
            c.beginPath();
            c.rect(layout.label, 354, layout.labelWidth + 1, 56);
            c.clip();
            s.text(label, layout.label, 382 + 40 * progress, 36, "#555D68", "left", layout.labelWidth,
              500, { key: "hint/" + label });
          });
          const start = ramp(t, ...T.raise);
          hint(facts.context, 0, 1 - ramp(t, ...T.firstHeader) + ramp(t, ...T.returnHint));
          hint(facts.apply, -change, start * (1 - ramp(change, 0, .6)));
          hint(facts.drag, 1 - change, ramp(change, .4, 1) * (1 - ramp(t, ...T.dropHint)));
          const push = press(t - T.publish);
          layer(c, 1 - ramp(t, ...T.exportOut) * (1 - ramp(t, ...T.exportIn)), () => {
            c.translate(758, 381);
            c.scale(push, push);
            // Sweep complete foreground/background pairs together, including subframe taps.
            s.entity("export", "button", -85, -42, 170, 84);
            const paintKey = (fill, label) => {
              s.box(-85, -42, 170, 84, fill, 42);
              s.text(facts.publish, -7, 0, 41, label, "center", 116, 600);
            };
            if (enabled < 1) paintKey(hair, "#343D49");
            if (enabled > 0) {
              c.save();
              c.beginPath();
              c.rect(-86, -43, 172 * enabled, 86);
              c.clip();
              paintKey(ink, "#FFF");
              c.restore();
            }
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
          c.font = '560 60px Arial, "PingFang SC", sans-serif';
          const w = Math.min(640, c.measureText(title).width);
          s.box(x - 8, y - 48, (w + 16) * selected, 92, "#D6DEFF", 6,
            { key: "old/selection", role: "selection", host: "old/title", fraction: selected });
          s.text(title, x, y, size, "#353D49", "left", 640, 560, { key: "old/title" });
          const handles = ramp(t, ...T.handles);
          layer(c, handles, () => {
            const edge = x - 8 + (w + 16) * selected;
            s.line(x - 8, y - 48, x - 8, y + 44, blue, 4);
            s.line(edge, y - 48, edge, y + 44, blue, 4);
            s.box(x - 8 - 8 * handles, y - 52 - 8 * handles, 16 * handles, 16 * handles, blue, 8,
              { role: "handle", key: "old/start", host: "old/title" });
            s.box(edge - 8 * handles, y + 48 - 8 * handles, 16 * handles, 16 * handles, blue, 8,
              { role: "handle", key: "old/end", host: "old/title" });
          });
        });
        for (let i = 0; i < 3; i++) {
          const x = 152 + i * 264;
          s.box(x, 686, 246, 304, "#C9CED6", 14,
            { key: "placeholder/" + i, fraction: clamp((x + 246 - 152 - 776 * rebuilt) / 246) });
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
          s.box(192, top, 696, 402, "#FFF", 32, { material: true, key: "desktop" });
          // The photograph carries through the wash after embedded type leaves.
          if (typeOut < 1)
            s.image(site, 204, top + 12, 672, 378, { radius: 20, crop: sources.detail, key: "detail", fraction: 1 - typeOut });
          layer(c, typeOut, () =>
            s.image(site, 204, top + 12, 672, 378, { radius: 20, crop: sources.hero, key: "hero" }));
        });
        c.save();
        handset();
        function paintAtDrop(draw) {
          if (painted < 1) draw(blue);
          if (painted <= 0) return;
          c.save();
          c.beginPath();
          c.arc(swatch.to.x + 44, swatch.to.y + 44, 680 * painted, 0, Math.PI * 2);
          c.clip();
          draw(coral);
          c.restore();
        }
        function design() {
          s.box(152, 466, 776, 820, "#FFF", 16);
          // Expand the photo into the vacated title area as the hand approaches.
          const height = 374 + 154 * inspect;
          const sourceWidth = lerp(904 - 44 * layout.close, 752, inspect);
          const crop = sourceWidth * height / 752;
          layer(c, inspect, () => paintAtDrop(color =>
            s.box(155, 748 - 154 * inspect, 770, height + 18, color, 39)));
          s.image(site, 164, 757 - 154 * inspect, 752, height,
            { crop: [sources.right - sourceWidth, sources.top, sourceWidth, crop], radius: 30,
              key: "fruit", fraction: clamp((776 * rebuilt - 12) / 752) });
          const cta = 1 - ramp(t, ...T.ctaOut) * (1 - ramp(t, ...T.ctaIn));
          layer(c, cta, () => {
            s.entity("cta", "button", 164, 1170, 752, 110,
              { fraction: clamp((776 * rebuilt - 12) / 752), shape: { painted }, focus: [layout.arrow, 1225] });
            paintAtDrop(color => {
              s.box(164, 1170, 752, 110, color, 55);
              layer(c, typeOut * ramp(t, ...T.actionIn), () => {
                s.text(facts.action, inset + 48, 1227, 44, color === coral ? ink : "#FFF", "left", 238, 650);
              });
              s.arrow(layout.arrow, 1225, 76, color === coral ? ink : "#FFF");
            });
          });
        }
        const edge = s.reveal(152, 466, 776, 820, rebuilt, design);
        layer(c, enabled * ramp(1 - rebuilt, 0, .08), () => s.box(edge - 4, 470, 8, 810, blue, 4,
          { key: "scan", role: "reveal" }));
        layer(c, ramp(t, ...T.headlineIn) * (1 - hideTitle) * typeOut, () => {
          s.text(facts.brand, inset, 509, 38, ink, "left", 290, 700, "Georgia");
          const menu = (1 - ramp(t, ...T.menuOut) * (1 - ramp(t, ...T.titleIn))) * (1 - ramp(t, ...T.menuExit));
          layer(c, menu, () => {
            s.line(menuRight - 60, 506, menuRight, 506, ink, 4);
            s.line(menuRight - 60, 524, menuRight, 524, ink, 4);
          });
          s.text(facts.headline[0], inset - 4, 598, 91, ink, "left", 585, 800, { key: "headline" });
          s.text(facts.headline[1], inset - 4, 702, 91, ink, "left", 585, 800);
          s.box(inset + 370, 717, 23, 23, continuity.color(blue, coral, painted), 12);
        });
        c.restore();
      }

      if (t >= T.trayIn[0] && t < T.land + T.swatchFade) {
        layer(c, ramp(t, ...T.trayIn) * (1 - ramp(t, T.land, T.land + T.swatchFade)), () => {
          s.draggable(grip, () => {
            const r = 44 + grip.lift * 31;
            s.box(44 - r, 44 - r, r * 2, r * 2, coral, r, { key: "coral", role: "swatch", focus: [74, 73] });
          });
        });
      }
      s.bubbles(pain(t).map((b, i) => {
        const exit = ramp(t - i * 3 / T.fps, ...T.bubbleExit);
        return { ...b, fall: 74 * exit, rotation: b.angle * (1 + .35 * exit), opacity: 1 - exit };
      }), 96, 792, 888, 145);
      layer(c, 1 - ramp(t, ...T.promptOut), () => {
        c.translate(field.dx, field.dy);
        s.box(189, 1264, 682, 132, "#FFF", 66, { material: true });
        c.font = '620 61px Arial, "PingFang SC", sans-serif';
        const promptWidth = Math.min(500, c.measureText(facts.prompt).width) + 8;
        const edge = 254 + promptWidth * selected;
        const selectionInk = 1 - ramp(t, ...T.inkOut);
        if (t < 0) {
          layer(c, selectionInk, () => s.box(254, 1287, promptWidth * selected, 85, "#D6DEFF", 5,
            { key: "prompt/selection", host: "prompt", role: "selection", fraction: selected }));
          select.lock(edge + field.dx, 1307 + field.dy + 46 * selected);
        }
        layer(c, typeIn, () => s.text(facts.prompt, 258, 1333, 61, ink, "left", 500, 620, { key: "prompt" }));
        c.translate(802, 1330);
        const k = press(t - T.send);
        c.scale(k, k);
        s.box(-54, -54, 108, 108, blue, 54, { key: "send", role: "button" });
        c.lineCap = "round";
        s.line(0, 23, 0, -21, "#FFF", 8);
        s.line(-21, 0, 0, -22, "#FFF", 8);
        s.line(21, 0, 0, -22, "#FFF", 8);
      });
      layer(c, typeOut, () => s.enter(t, T.receipt, () => {
        s.box(368, 1431, 344, 92, ink, 56, { material: true, key: "receipt" });
        s.check(447, 1476, "#FFF");
        s.text(facts.saved, 496, 1478, 48, "#FFF", "left", 195, 600);
      }, { layer: 1, x: 540, y: 1477 }));
    }

    return {
      targets: tl.targets,
      draw(s, t, state, c) {
        if (t < T.lockup || t >= T.reset) {
          const local = t >= T.reset ? t - T.duration : t;
          return studio(s, local, state, c);
        }
        s.box(-1400, -220, 3880, 2360, blue, 0, { backdrop: true });
        c.globalAlpha *= 1 - ramp(t, ...T.brandOut);
        s.enter(t, T.lockup, () => {
          s.image(logo, 398, 493, 216, 216, { key: "logo" });
          s.text(facts.source, 504, 922, 277, "#FFF", "center", 864, 800, { key: "wordmark" });
        });
        s.enter(t, T.lockup, () => {
          s.text(facts.result, 504, 1152, 73, "#FFF", "center", 852, 600, { key: "tagline" });
        }, { layer: 1 });
      },
    };
  };
})();
