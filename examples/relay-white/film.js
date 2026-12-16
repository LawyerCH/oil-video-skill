(() => {
  const O = OilVideo, theme = window.relayTheme;
  const ratio = new URLSearchParams(location.search).get("ratio") || "16:9";
  const [W, H] = O.ratios[ratio], S = Math.min(W, H), tall = H > W;
  const X = W / 2, Y = H / 2, blue = "#1763ff", ink = "#101522";
  const tl = O.timeline(19.85, W, H);
  const images = theme.assets.map(id => {
    const img = new Image();
    img.src = "assets/" + id + ".webp";
    return img;
  });
  const starts = [0, 88, 231, 433, 548, 638, 744, 866, 980, 990, 999];
  for (const frame of starts) tl.beat(frame / 60, frame === 999 ? "hold" : "breath");
  for (const [start, end] of [[88, 112], [216, 231], [548, 561], [581, 609], [626, 669]])
    tl.blur(start / 60, end / 60);
  for (const [frame, role] of [[1, "tick"], [30, "tap"], [80, "lift"], [88, "air"], [112, "snap"],
    [216, "release"], [231, "deal"], [245, "press"], [291, "air"], [423, "enter"],
    [433, "glint"], [548, "deal"], [560, "tick"], [581, "air"], [605, "snap"],
    [626, "release"], [638, "air"], [653, "deal"], [658, "knock"], [663, "deal"],
    [744, "press"], [866, "glint"], [980, "snap"], [990, "knock"], [999, "enter"]])
    tl.tap(role, role + frame, frame / 60);

  function typing(text, start, duration) {
    const chars = Array.from(text);
    const frames = chars.map((_, i) => start + Math.floor(duration * i / chars.length));
    frames.forEach((n, i) => {
      if (chars[i].trim()) tl.tap("type", "type" + n, n / 60, { x: .37 + .26 * i / chars.length });
    });
    return n => chars.slice(0, frames.filter(frame => n >= frame).length).join("");
  }
  const prompt = typing(theme.prompt, 308, 105), refine = typing(theme.refine, 753, 65);
  // A quiet 14 ms top layer adds a crisp edge to the woody button and data ticks.
  for (const cue of tl.sfxEvents.slice()) {
    if (cue.id === "click-button-soft" || cue.id === "data-tick")
      tl.tap("tick", "edge-" + cue.key, cue.at, { x: cue.x, gainDb: cue.gainDb - 4, lowpass: 9500 });
  }
  const progress = (n, start, length) => O.clamp((n - start) / length);
  const font = (size, weight) => weight + " " + size + 'px "Helvetica Neue", "PingFang SC", sans-serif';

  function paint(s, time, state, c) {
    const f = time * 60, n = Math.round(state.frameIndex * 60 / state.frameRate);
    function label(text, x, y, size, color = ink, align = "center", weight = 500) {
      c.font = font(size, weight);
      c.textAlign = align;
      c.textBaseline = "middle";
      c.fillStyle = color;
      c.fillText(text, x, y);
      return c.measureText(text).width;
    }
    function panel({ x, y, w, h }, r, fill, stroke, line = 1) {
      c.beginPath();
      c.roundRect(x, y, w, h, r);
      c.fillStyle = fill;
      c.fill();
      if (stroke) {
        c.lineWidth = line;
        c.strokeStyle = stroke;
        c.stroke();
      }
    }
    function circle(x, y, r, color) {
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      c.fillStyle = color;
      c.fill();
    }
    function picture(id, { x, y, w, h }, radius = 0, pose) {
      const image = images[id];
      if (!image.naturalWidth || w <= 0) return;
      const scale = Math.max(w / image.naturalWidth, h / image.naturalHeight);
      const sw = w / scale, sh = h / scale;
      const sx = (image.naturalWidth - sw) / 2, sy = (image.naturalHeight - sh) / 2;
      c.save();
      if (pose && Math.abs(pose.yaw) > .001) {
        // Each column has its own perspective divide. Subpixel overlap closes raster cracks.
        // Match the camera plate so compositing this plane cannot change its raster backend mid-seek.
        const plane = new OffscreenCanvas(Math.ceil(w * 1.6), Math.ceil(h * 1.6));
        const ctx = plane.getContext("2d", { willReadFrequently: true });
        ctx.translate(plane.width / 2, plane.height / 2);
        const columns = Math.ceil(w / 2);
        for (let i = 0; i < columns; i++) {
          const a = O.deckEdge(pose, i / columns), b = O.deckEdge(pose, (i + 1) / columns);
          ctx.drawImage(image, sx + sw * i / columns, sy, sw / columns, sh, a.x, -a.h / 2, b.x - a.x + 1, a.h);
        }
        c.drawImage(plane, -plane.width / 2, -plane.height / 2);
      } else {
        if (radius) {
          c.beginPath();
          c.roundRect(x, y, w, h, radius);
          c.clip();
        }
        c.drawImage(image, sx, sy, sw, sh, x, y, w, h);
      }
      c.restore();
    }
    function symbols(exclusion) {
      const bounds = { x: W * .018, y: H * .034, w: W * .964, h: H * .932 };
      for (const g of O.microGlyphs(bounds, exclusion, { size: S * .015, count: 12 })) {
        c.font = "500 " + g.size + "px Menlo, monospace";
        c.textAlign = "center";
        c.textBaseline = "middle";
        c.fillStyle = "#86adf7";
        c.fillText(g.text, g.x + g.w / 2, g.y + g.h / 2);
      }
    }
    function deck(poses, ids) {
      for (const p of poses) {
        if (!p.alpha) continue;
        c.save();
        c.translate(p.x, p.y);
        c.rotate(p.rotation);
        c.globalAlpha = p.alpha;
        if (p.blur > .1) c.filter = "blur(" + p.blur + "px)";
        picture(ids[p.i], { x: -p.w / 2, y: -p.h / 2, w: p.w, h: p.h }, 0, p);
        c.restore();
      }
    }
    c.fillStyle = n >= 638 && n < 866 ? "#080b13" : "white";
    c.fillRect(-160, -160, W + 320, H + 320);
    const lead = O.typeScale(H).lead;
    const [first, last] = theme.words;
    if (n < 88) {
      c.font = font(lead, 500);
      const a = c.measureText(first).width, b = c.measureText(last).width;
      if (n < 80) label(first, X - (n >= 30 ? b / 2 : 0), Y, lead, n < 12 ? blue : ink);
      if (n >= 30) label(last.trim(), X + (n < 80 ? a / 2 : 0), Y, lead, n < 42 ? blue : ink);
    } else if (n < 231) {
      const exit = n >= 216;
      const poses = O.orbitPoses(10, exit ? (f - 216) / 15 : (f - 88) / 24,
        { w: W, h: H, exit, width: W * (tall ? .84 : .865),
          cardWidth: W * (tall ? .17 : .121), cardHeight: H * (tall ? .117 : .171),
          turns: exit ? .75 : 1.25, duration: exit ? .25 : .4 });
      symbols(tall ? { x: W * .09, y: H * .13, w: W * .82, h: H * .74 } :
        { x: W * .065, y: H * .09, w: W * .87, h: H * .82 });
      label(last.trim(), X, Y, lead);
      poses.forEach((p, i) => {
        c.save();
        c.translate(p.x, p.y);
        c.rotate(p.rotation);
        const w = p.w * p.scale, h = p.h * p.scale;
        if (p.arc > 2) c.filter = "blur(" + Math.min(14, p.arc / 7) + "px)";
        picture(i % images.length, { x: -w / 2, y: -h / 2, w, h }, 8);
        c.restore();
      });
    } else if (n < 433) {
      const phone = O.deviceFrame(W, H, { bottom: H * (tall ? .72 : .78) });
      const layout = O.composerLayout(phone, { expandU: O.smoothstep(progress(f, 291, 17)),
        attachU: 1 - (1 - progress(f, 236, 9)) ** 3 });
      const { box, thumb, plus, send, unit, text } = layout;
      const inset = d => ({ x: phone.x + d, y: phone.y + d, w: phone.w - 2 * d, h: phone.h - 2 * d });
      panel(phone, unit * .16, "#b6bdc9", "#798493", 2);
      panel(inset(5), unit * .16 - 5, ink);
      panel(inset(23), unit * .16 - 23, "#fafbfe");
      panel({ x: X - unit * .16, y: phone.y + phone.h - unit * .064, w: unit * .32, h: 9 }, 5, ink);
      c.shadowColor = "#14305418";
      c.shadowBlur = 28;
      c.shadowOffsetY = 8;
      panel(box, .068 * unit, "white", "#d8dfea", 2);
      c.shadowColor = "transparent";
      picture(1, thumb, 14);
      panel({ x: plus.x - 16, y: plus.y - 2, w: 32, h: 4 }, 2, ink);
      panel({ x: plus.x - 2, y: plus.y - 16, w: 4, h: 32 }, 2, ink);
      const typed = prompt(n);
      const width = label(typed, text.x, text.y, unit * .042, ink, "left");
      if (n < 423) panel({ x: text.x + width + 5, y: text.y - 24, w: 4, h: 48 }, 2, blue);
      circle(send.x, send.y, unit * (n >= 423 && n < 428 ? .037 : .045), typed ? blue : "#b4c5dd");
      c.strokeStyle = "white";
      c.lineWidth = 5;
      c.lineCap = "round";
      c.beginPath();
      c.moveTo(send.x, send.y + 17);
      c.lineTo(send.x, send.y - 17);
      c.moveTo(send.x - 15, send.y - 2);
      c.lineTo(send.x, send.y - 17);
      c.lineTo(send.x + 15, send.y - 2);
      c.stroke();
    } else if (n < 548) {
      const hero = O.heroFrame(W, H, { focusU: progress(f, 433, 6) });
      if (hero.blur) c.filter = "blur(" + hero.blur + "px)";
      picture(0, hero);
      c.filter = "none";
      for (const { x, y } of hero.corners) panel({ x: x - 4, y: y - 4, w: 8, h: 8 }, 0, ink);
    } else if (n < 638) {
      const flipU = O.smoothstep(progress(f, 581, 24));
      const poses = O.cardDeck(3, (f - 548) / 12, { w: W, h: H, flipU, exitU: progress(f, 626, 12) });
      const back = poses.find(p => p.i === 2);
      deck([{ ...back, i: 3, x: W - back.x, rotation: back.rotation + .18, alpha: flipU }, ...poses], [0, 2, 1, 4]);
    } else if (n < 866) {
      deck(O.darkStageEnter(3, (f - 638) / 24, { w: W, h: H }), [1, 0, 2]);
      if (n >= 744) {
        panel({ x: 0, y: 0, w: W, h: H }, 0, "#060a15c9");
        const pill = O.promptPill(W, H);
        panel(pill, pill.h / 2, "white");
        circle(pill.dot.x, Y, pill.dot.d / 2, blue);
        const x = pill.x + pill.h * 1.15;
        const width = label(refine(n), x, Y, pill.fontSize, ink, "left");
        if (n < 824) panel({ x: x + width + 4, y: Y - 20, w: 3, h: 40 }, 1, blue);
      }
    } else if (n < 999) {
      const step = O.onN(n, 970, 10);
      const scale = O.stepScale(step, .568, [[980, .482], [990, .386]]);
      const box = O.fitRect(W, H, { ratio: 1, hFrac: scale, wFrac: tall ? scale * 1.45 : 1 });
      symbols(box);
      for (const dust of O.ambientDust(W, H, time, { count: 130 }))
        circle(dust.x, dust.y, dust.r, "rgba(54,107,217," + dust.alpha + ")");
      picture(0, box);
    } else {
      const size = S * .10;
      c.font = font(size, 700);
      const left = X - (c.measureText(theme.brand).width + size * 1.15) / 2;
      label(theme.brand, left + size * 1.15, Y, size, ink, "left", 700);
      c.translate(left + size * .45, Y);
      for (let i = 0; i < 4; i++) {
        panel({ x: -size * .09, y: -size * .49, w: size * .24, h: size * .44 }, size * .1, blue);
        c.rotate(Math.PI / 2);
      }
    }
  }
  window.sheetTimes = [.7, 1.55, 2.5, 4.25, 5.9, 7.7, 9.5, 9.88, 10.72, 11.5, 13.7, 15, 16.25, 16.35, 16.55, 17.3];
  O.mount({ tl, draw: paint, assets: images, ratio, accent: blue,
    bgm: { preset: "clean-pluck", gain: -2, duck: true, energy: .48 } });
  window.assetsReady.then(() => window.draw(0));
})();
