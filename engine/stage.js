(() => {
  const ink = "#070809",
    white = "#ffffff";
  function stage(c, accent = "#00C4FF", bounds) {
    // Sheet-only checks in design coordinates, before the camera crops the plate.
    const origin = bounds && c.getTransform().inverse();
    function inspect(x, y, w, h, label) {
      const m = origin.multiply(c.getTransform());
      const centerX = m.a * (x + w / 2) + m.c * (y + h / 2) + m.e;
      const centerY = m.b * (x + w / 2) + m.d * (y + h / 2) + m.f;
      const rx = (Math.abs(m.a * w) + Math.abs(m.c * h)) / 2;
      const ry = (Math.abs(m.b * w) + Math.abs(m.d * h)) / 2;
      if (
        centerX - rx < -1 || centerY - ry < -1 ||
        centerX + rx > bounds.width + 1 || centerY + ry > bounds.height + 1
      )
        bounds.warn("out of bounds: " + label);
    }
    const box = (x, y, w, h, color, r = 0) => {
      if (bounds && Math.abs(w) < bounds.width && Math.abs(h) < bounds.height)
        inspect(x, y, w, h, "box " + Math.round(x) + "," + Math.round(y));
      c.fillStyle = color;
      c.beginPath();
      c.roundRect(x, y, w, h, r);
      c.fill();
    };
    const line = (x, y, X, Y, color, width = 2) => {
      c.strokeStyle = color;
      c.lineWidth = width;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(X, Y);
      c.stroke();
    };
    function text(
      str,
      x,
      y,
      size = 36,
      color = ink,
      align = "left",
      maxWidth = Infinity,
      weight = 750,
      font = 'Arial, "PingFang SC", sans-serif',
    ) {
      c.font = weight + " " + size + "px " + font;
      c.textAlign = align;
      c.textBaseline = "middle";
      c.fillStyle = color;
      const natural = c.measureText(str).width;
      const width = Math.min(natural + 0.1, maxWidth);
      if (bounds) {
        const label = String(str).slice(0, 36);
        if (natural > maxWidth * 1.25) bounds.warn("compressed text: " + label);
        const offset = align === "center" ? width / 2 : align === "right" ? width : 0;
        inspect(x - offset, y - size / 2, width, size, label);
      }
      c.fillText(str, x, y, width);
    }
    function panel(x, y, w, h, dark = false) {
      c.save();
      c.shadowColor = "#07080921";
      c.shadowBlur = 42;
      c.shadowOffsetY = 14;
      box(x, y, w, h, dark ? "#121416" : white, 24);
      c.restore();
      c.strokeStyle = dark ? "#ffffff36" : "#07080922";
      c.lineWidth = 2;
      c.stroke();
    }
    function chrome(x, y, w, title, dark = false) {
      const fg = dark ? white : ink;
      for (let i = 0; i < 3; i++)
        box(x + 32 + i * 26, y + 35, 16, 16, i ? fg + "40" : accent, 8);
      text(title, x + w / 2, y + 44, 30, fg, "center", w - 260);
      text("•••", x + w - 36, y + 42, 24, fg, "right");
      line(x, y + 86, x + w, y + 86, fg + "25");
    }
    function guide(x, y, w, h) {
      c.save();
      c.strokeStyle = accent;
      c.lineWidth = 2;
      c.setLineDash([7, 8]);
      for (const X of [x, x + w]) line(X, -500, X, 2400, accent + "55");
      for (const Y of [y, y + h]) line(-500, Y, 2600, Y, accent + "55");
      c.strokeRect(x, y, w, h);
      for (const X of [x, x + w])
        for (const Y of [y, y + h]) box(X - 10, Y - 10, 20, 20, accent);
      c.restore();
    }
    function badge(str, x, y, size = 52) {
      const w = [...str].length * size + 36;
      box(x, y, w, size * 1.35, accent);
      text(str, x + w / 2, y + size * 0.72, size, ink, "center", w - 24, 900);
    }
    function arrow(x, y, w, color = ink) {
      line(x, y, x + w, y, color, 5);
      for (const s of [-1, 1]) line(x + w, y, x + w - 24, y + 22 * s, color, 5);
    }
    function check(x, y, color = ink) {
      line(x - 13, y, x - 4, y + 10, color, 5);
      line(x - 4, y + 10, x + 16, y - 13, color, 5);
    }
    function progressGrid(x, y, w, u, cols = 20, rows = 4) {
      const d = w / cols;
      for (let i = 0; i < cols * rows; i++)
        box(
          x + (i % cols) * d,
          y + Math.floor(i / cols) * d,
          d - 6,
          d - 6,
          i < cols * rows * u ? accent : ink + "14",
          3,
        );
    }
    function flowNodes(x, y, w, labels, u) {
      const n = labels.length;
      for (let i = 0; i < n; i++) {
        const Y = y + 135 * i,
          X = x + w;
        c.beginPath();
        c.moveTo(x + 244, Y);
        c.bezierCurveTo(
          x + w * 0.67,
          Y,
          x + w * 0.55,
          y + (n - 1) * 67.5,
          X,
          y + (n - 1) * 67.5,
        );
        c.strokeStyle = u > i ? accent : "#ffffff45";
        c.lineWidth = 4;
        c.stroke();
        box(x, Y - 42, 244, 84, white, 13);
        text(labels[i], x + 26, Y, 34, ink, "left", 148);
        if (u > i) {
          box(x + 180, Y - 21, 42, 42, accent, 21);
          check(x + 201, Y);
        }
      }
    }
    function codeCard(x, y, w, lines, count) {
      panel(x, y, w, 210 + lines.length * 72, true);
      chrome(x, y, w, "Studio.js", true);
      lines.forEach((s, i) => {
        const Y = y + 165 + i * 72;
        if (i === Math.floor(count))
          box(x + 12, Y - 34, w - 24, 68, accent + "24");
        text(String(i + 1).padStart(2, "0"), x + 38, Y, 30, "#ffffff77");
        const part = s.slice(
          0,
          Math.ceil(s.length * OilVideo.clamp(count - i)),
        );
        text(
          part,
          x + 122,
          Y,
          38,
          i % 2 ? white : accent,
          "left",
          w - 154,
          550,
          "Menlo,monospace",
        );
      });
    }
    function promptCard(x, y, w, lines, selection, copied) {
      panel(x, y, w, 250 + lines.length * 86);
      text("✦   创作指令", x + 42, y + 65, 34);
      box(x + w - 220, y + 26, 184, 78, copied ? accent : ink + "0d", 16);
      text(
        copied ? "✓ 已复制" : "复制",
        x + w - 128,
        y + 66,
        34,
        ink,
        "center",
      );
      lines.forEach((s, i) => {
        const Y = y + 180 + 86 * i;
        const width = Math.min(w - 80, s.length * 42 + 12);
        box(x + 36, Y - 30, width * OilVideo.clamp(selection - i), 60, accent);
        text(s, x + 42, Y, 42, ink, "left", w - 84);
      });
      arrow(x + w - 132, y + 180 + 86 * lines.length, 80);
    }
    function pixelWash(u, W, H, color = accent) {
      const d = Math.ceil(W / 20);
      c.fillStyle = color;
      for (let i = -5; i < W / d + 5; i++)
        for (let j = -5; j < H / d + 5; j++) {
          if (
            u * 1.45 >
            (j * d) / H + (0.45 * ((i * 71 + j * 31 + 4096) % 97)) / 97
          )
            c.fillRect(i * d, j * d, d + 1, d + 1);
        }
    }
    return {
      box,
      line,
      text,
      panel,
      chrome,
      guide,
      badge,
      arrow,
      check,
      progressGrid,
      flowNodes,
      codeCard,
      promptCard,
      pixelWash,
      accent,
      ink,
      white,
    };
  }
  function mount({ tl, draw, accent, ratio = "3:4", fps = 60 }) {
    const params = new URLSearchParams(location.search);
    const [W, H] = OilVideo.ratios[params.get("ratio") || ratio];
    const canvas = document.querySelector("canvas");
    canvas.width = W;
    canvas.height = H;
    const render = OilVideo.camera(canvas, W, H, params.has("flat"));
    // Fit a fixed design space when an export overrides the aspect ratio.
    const scale = Math.min(W / tl.width, H / tl.height);
    const dx = (W - tl.width * scale) / 2,
      dy = (H - tl.height * scale) / 2;
    const track = {
      ...tl,
      camera(time) {
        const p = tl.camera(time);
        return { ...p, x: p.x * scale + dx, y: p.y * scale + dy };
      },
    };
    window.duration = tl.duration;
    window.exportAudioPlan = tl.exportAudioPlan;
    window.draw = (t, warnings) =>
      render(
        t,
        track,
        (c, time, state) => {
          c.save();
          c.translate(dx, dy);
          c.scale(scale, scale);
          const s = stage(c, accent, warnings && {
            width: tl.width,
            height: tl.height,
            warn: (message) => warnings.add(message),
          });
          draw(s, time, state, c, tl.width, tl.height);
          if (state.cursor && !state.hideCursor)
            OilVideo.drawCursor(c, {
              ...state.cursor,
              rings: state.rings,
              accent: s.accent,
            });
          c.restore();
          for (const wash of state.washes)
            s.pixelWash(wash.u, W, H, wash.color);
        },
        Number(params.get("fps")) || fps,
      );
    window.draw(0);
  }
  Object.assign((globalThis.OilVideo ??= {}), {
    stage,
    mount,
    ratios: {
      "3:4": [1152, 1536],
      "16:9": [1920, 1080],
      "9:16": [1080, 1920],
      "1:1": [1200, 1200],
    },
  });
})();
