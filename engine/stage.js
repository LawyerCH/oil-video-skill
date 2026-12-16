(() => {
  const sans = '"Geist", "Helvetica Neue", "HarmonyOS Sans SC", "PingFang SC", sans-serif';
  const activeStages = new WeakMap();
  function adjustedLuminance(hex) {
    return hex.slice(1).match(/../g).reduce((sum, pair, i) => {
      const v = parseInt(pair, 16) / 255;
      return sum + [.2126, .7152, .0722][i] * (v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
    }, .05);
  }
  function blend(base, tint, fraction) {
    return "#" + base.slice(1).match(/../g).map((pair, i) => {
      const a = parseInt(pair, 16), b = parseInt(tint.slice(1 + 2 * i, 3 + 2 * i), 16);
      return Math.round(a + (b - a) * fraction).toString(16).padStart(2, "0");
    }).join("");
  }
  function darkAccent(accent, surface) {
    // Check against the brighter active row, including its translucent tint.
    for (let i = 0; i <= 20; i++) {
      const color = i ? blend(accent, "#ffffff", i / 20) : accent;
      const row = blend(surface, color, 26 / 255);
      if (adjustedLuminance(color) >= 4.5 * adjustedLuminance(row)) return color;
    }
    return contrastInk(surface);
  }
  function contrastInk(accent, ink = "#070809") {
    const level = adjustedLuminance(accent);
    if (1.05 / level >= 4.5) return "#ffffff";
    return level / adjustedLuminance(ink) >= 4.5 ? ink : "#000000";
  }
  const buttonPoint = (x, y, w, h) => ({ x: x + w * 0.84, y: y + h * 0.76 });
  function stage(c, accent = "#00C4FF", bounds, width = 1920, height = 1080, rings = [], trace,
    viewport = { x: 0, y: 0, w: bounds?.width ?? width, h: bounds?.height ?? height },
    { ink = "#070809", background: white = "#ffffff", darkSurface = "#15171a",
      onAccent = contrastInk(accent, ink), world } = {}) {
    const accentOnDark = darkAccent(accent, darkSurface);
    const area = world ?? { x: 0, y: 0, w: bounds?.width ?? width, h: bounds?.height ?? height };
    if (![area.x, area.y, area.w, area.h].every(Number.isFinite) || area.w <= 0 || area.h <= 0)
      throw RangeError("invalid world bounds");
    // Layout checks in design coordinates, before the camera crops the plate.
    let inspecting = true, entry = 1, shadow = null;
    const origin = c.getTransform().inverse();
    // Rebuilt per exposure. A guide reuses the actual local frame even if
    // the caller has popped the component's transform by the time it paints.
    const hosts = new Map();
    function entity(key, role, x, y, w, h, opts) {
      if (!(w > 0 && h > 0)) return;
      const matrix = c.getTransform(), alpha = c.globalAlpha;
      if (key) hosts.set(key, { x, y, w, h, matrix, alpha });
      trace?.record(key, role, x, y, w, h, origin.multiply(matrix), alpha, opts);
    }
    // Inside s.transit(), shared elements may cross the frame edge on purpose.
    // Text must still stay legible: the size checks keep running.
    let transit = 0;
    function transitLayer(paint) {
      transit++;
      try {
        return paint();
      } finally {
        transit--;
      }
    }
    function inspect(x, y, w, h, label, type = false, bleed = false) {
      if (!inspecting && !type) return;
      const m = origin.multiply(c.getTransform());
      if (type) {
        const sx = Math.hypot(m.a, m.b), sy = Math.hypot(m.c, m.d);
        if (sx < .88 * sy) bounds.warn("compressed text: " + label);
        if (Math.min(sx, sy) < .7) bounds.warn("small text: " + label);
      }
      if (!inspecting || bleed || transit) return;
      const centerX = m.a * (x + w / 2) + m.c * (y + h / 2) + m.e - area.x;
      const centerY = m.b * (x + w / 2) + m.d * (y + h / 2) + m.f - area.y;
      const rx = (Math.abs(m.a * w) + Math.abs(m.c * h)) / 2;
      const ry = (Math.abs(m.b * w) + Math.abs(m.d * h)) / 2;
      if (
        centerX - rx < -1 || centerY - ry < -1 ||
        centerX + rx > area.w + 1 || centerY + ry > area.h + 1
      )
        bounds.warn((type ? "text " : "") + "out of bounds: " + label);
      else if (type && (centerX - rx < area.w * .04 || centerX + rx > area.w * .96 ||
        centerY - ry < area.h * .04 || centerY + ry > area.h * .96))
        bounds.warn("text safe area: " + label);
    }
    const box = (x, y, w, h, color, r = 0, opts = {}) => {
      const { bleed = false, material = false, key, role = "surface" } = opts;
      if (key) entity(key, role, x, y, w, h, opts);
      if (trace && opts.backdrop) {
        const paper = trace.objects.find(o => o.key === "plate");
        if (paper) paper.visible *= 1 - c.globalAlpha;
      }
      if (bounds && !bleed && Math.abs(w) < area.w && Math.abs(h) < area.h)
        inspect(x, y, w, h, "box " + Math.round(x) + "," + Math.round(y));
      c.fillStyle = color;
      c.beginPath();
      c.roundRect(x, y, w, h, r);
      // Only the card background casts a shadow, never its contents.
      if (!globalThis.Path2D || (shadow == null && !material)) return c.fill();
      const lift = shadow ?? 0;
      shadow = null;
      c.save();
      const scale = Math.hypot(c.getTransform().a, c.getTransform().b);
      const inset = Math.min(12 + 4 * lift, w / 3, h / 3);
      const inner = new Path2D();
      inner.roundRect(x + inset, y + inset, w - inset * 2, h - inset * 2, Math.max(0, r - inset));
      c.shadowColor = "rgba(10,12,16," + (31 + 12 * lift) / 255 + ")";
      c.shadowOffsetY = (24 + lift * 16) * scale;
      c.shadowBlur = (48 + lift * 32) * scale;
      c.fill(inner);
      c.shadowColor = "#0A0C1014";
      c.shadowOffsetY = scale;
      c.shadowBlur = 2 * scale;
      c.fill();
      c.restore();
      c.save();
      c.clip();
      const edge = c.createLinearGradient(0, y, 0, y + h);
      edge.addColorStop(0, "#FFFFFF");
      edge.addColorStop(.5, "#FFFFFF00");
      edge.addColorStop(1, "#0A0C1010");
      c.strokeStyle = edge;
      c.lineWidth = 2;
      c.stroke();
      c.restore();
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
      weight = 540,
      font = sans,
      options = {},
    ) {
      if (typeof font === "object") {
        options = font;
        font = sans;
      }
      c.font = weight + " " + size + "px " + font;
      c.textAlign = align;
      c.textBaseline = "middle";
      c.fillStyle = color;
      const natural = c.measureText(str).width;
      const width = Math.min(natural + 0.1, maxWidth);
      if (options.key) {
        const offset = align === "center" ? width / 2 : align === "right" ? width : 0;
        entity(options.key, "text", x - offset, y - size / 2, width, size, { contentKey: str, ...options });
      }
      if (bounds) {
        const label = String(str).slice(0, 36);
        if (natural * .88 > maxWidth) bounds.warn("compressed text: " + label);
        const offset = align === "center" ? width / 2 : align === "right" ? width : 0;
        inspect(x - offset, y - size / 2, width, size, label, true, options.bleed);
      }
      c.fillText(str, x, y, width);
    }
    function panel(x, y, w, h, dark = false, { dots = false, key } = {}) {
      box(x, y, w, h, dark ? darkSurface : white, 24, { material: true, key });
      c.save();
      c.strokeStyle = dark ? "#ffffff21" : "#12171c21";
      c.lineWidth = 1;
      c.stroke();
      if (dots) {
        c.fillStyle = dark ? "#ffffff24" : "#10182022";
        for (let j = y + 110; j < y + h - 16; j += 24)
          for (let i = x + 22; i < x + w - 16; i += 24) c.fillRect(i, j, 2, 2);
      }
      c.restore();
    }
    function chrome(x, y, w, title, dark = false) {
      const fg = dark ? white : ink;
      for (let i = 0; i < 3; i++)
        box(x + 32 + i * 26, y + 35, 16, 16, i ? fg + "40" : dark ? accentOnDark : accent, 8);
      text(title, x + w / 2, y + 44, 30, fg, "center", w - 260);
      text("•••", x + w - 36, y + 42, 24, fg, "right");
      line(x, y + 86, x + w, y + 86, fg + "25");
    }
    function cardSlot(x, y, w, h, { dark = false, title, dots = false, guide: guides = false,
      padding = 32, key } = {}, slot) {
      const header = title ? 86 : 0;
      const rect = { x: x + padding, y: y + header + padding, w: w - padding * 2, h: h - header - padding * 2 };
      if (![x, y, w, h, padding].every(Number.isFinite) || padding < 0 ||
          rect.w <= 0 || rect.h <= 0 || (title && w <= 260))
        throw RangeError("invalid cardSlot dimensions or padding");
      const foreground = dark ? white : ink;
      const slotAccent = dark ? accentOnDark : accent;
      const slotOnAccent = dark ? contrastInk(accentOnDark, ink) : onAccent;
      const ui = {
        box, line, check, image, onAccent: slotOnAccent, ink, white, darkSurface,
        surface: dark ? darkSurface : white, foreground, accent: slotAccent,
        button: (bx, by, bw, bh, label, color = slotAccent, size = 42,
          fg = color === slotAccent ? slotOnAccent : foreground) =>
          button(bx, by, bw, bh, label, color, size, fg),
        text: (str, x, y, size, color = foreground, ...rest) => text(str, x, y, size, color, ...rest),
      };
      c.save();
      try {
        panel(x, y, w, h, dark, { dots, key });
        if (title) chrome(x, y, w, title, dark);
        c.save();
        try {
          c.beginPath();
          c.rect(rect.x, rect.y, rect.w, rect.h);
          c.clip();
          slot?.(ui, rect);
        } finally {
          c.restore();
        }
        if (guides) {
          if (key) guide(key);
          else guide(x, y, w, h);
        }
        return { ui, rect };
      } finally {
        c.restore();
      }
    }
    function guide(x, y, w, h, opts = {}) {
      if (typeof x === "string") return alignment(x, y);
      if (opts.style === "draft")
        return alignment(null, opts, { x, y, w, h, matrix: c.getTransform(), alpha: c.globalAlpha });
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
    function alignment(host, { opacity = 1, extension, color = accent, handle = 12,
      style, lineColor = style === "draft" ? "#b8c0c6" : "#647C9D55", handleFill = white } = {}, rect = hosts.get(host)) {
      if (opacity === 0) return;
      if (!rect) throw Error("unknown guide host " + host);
      const { x, y, w, h, matrix, alpha } = rect;
      if (!(opacity > 0 && alpha > 0)) return;
      const length = extension ?? Math.hypot(width, height);
      const scale = Math.hypot(matrix.a, matrix.b);
      const draft = style === "draft";
      const stroke = (draft ? 1.5 : 1.7) / scale, r = handle / (2 * scale);
      c.save();
      c.setTransform(matrix);
      c.globalAlpha = alpha * OilVideo.clamp(opacity);
      if (draft) c.setLineDash([2.6 / scale, 5.4 / scale]);
      if (host) trace?.record(host + "/guide", "guide", x, y, w, h, origin.multiply(matrix), c.globalAlpha, { host });
      if (draft) {
        const reach = Math.ceil(length * scale / 8) * 8 / scale;
        for (const X of [x, x + w]) line(X, y - reach, X, y + h + reach, lineColor, stroke);
        for (const Y of [y, y + h]) line(x - reach, Y, x + w + reach, Y, lineColor, stroke);
      } else {
        for (const X of [x, x + w]) {
          line(X, y - length, X, y, lineColor, stroke);
          line(X, y + h, X, y + h + length, lineColor, stroke);
        }
        for (const Y of [y, y + h]) {
          line(x - length, Y, x, Y, lineColor, stroke);
          line(x + w, Y, x + w + length, Y, lineColor, stroke);
        }
        c.lineWidth = stroke;
        c.strokeStyle = color;
        c.strokeRect(x, y, w, h);
      }
      for (const X of [x, x + w]) for (const Y of [y, y + h]) {
        c.fillStyle = draft ? color : handleFill;
        c.fillRect(X - r, Y - r, 2 * r, 2 * r);
        if (draft) continue;
        c.lineWidth = 2.5 / scale;
        c.strokeRect(X - r, Y - r, 2 * r, 2 * r);
      }
      c.restore();
    }
    function typographyBeat(str, u, { key = "wordmark", size = 240, weight = 600,
      color = ink, background = white, rise = 90, tracking = -.06, font = sans } = {}) {
      const rest = 1 - OilVideo.ease.snap(u);
      c.save();
      c.fillStyle = background;
      c.fillRect(-2 * width, -2 * height, 5 * width, 5 * height);
      c.letterSpacing = size * tracking + "px";
      text(str, width / 2 - size * tracking / 2, height / 2 + rise * rest,
        size, color, "center", .8 * width, weight, font, { key });
      c.restore();
    }
    // Brackets mark the highlighted runs. Coordinates anchor the whole title.
    function cyanTag(label, x, y, size = 52, { u = 1, align = "left", color = ink } = {}) {
      c.save();
      c.font = '610 ' + size + 'px ' + sans;
      const runs = label.split(/(\[[^\]]+\])/).filter(Boolean).map(part => {
        const active = part.startsWith("[");
        const value = active ? part.slice(1, -1) : part;
        const w = c.measureText(value).width + (active ? size * .38 : 0);
        return { value, active, w };
      });
      const width = runs.reduce((sum, run) => sum + run.w, 0);
      let left = x - (align === "center" ? width / 2 : align === "right" ? width : 0);
      c.beginPath();
      c.rect(left - 2, y - size * .8, (width + 4) * OilVideo.smoothstep(u), size * 1.6);
      c.clip();
      for (const { value, active, w } of runs) {
        if (active) box(left, y - size * .66, w, size * 1.32, accent);
        text(value, left + w / 2, y + size * .04, size, active ? onAccent : color, "center", Infinity, 610);
        left += w;
      }
      c.restore();
      return width;
    }
    function badge(str, x, y, size = 52) {
      const w = [...str].length * size + 36;
      c.save();
      c.beginPath();
      c.rect(x, y, w * OilVideo.smoothstep(entry * 1.4), size * 1.35);
      c.clip();
      box(x, y, w, size * 1.35, accent);
      c.globalAlpha *= OilVideo.smoothstep((entry - 0.24) / 0.76);
      text(str, x + w / 2, y + size * 0.72, size, onAccent, "center", w - 24, 900);
      c.restore();
    }
    function arrow(x, y, w, color = ink) {
      line(x, y, x + w, y, color, 5);
      for (const s of [-1, 1]) line(x + w, y, x + w - 24, y + 22 * s, color, 5);
    }
    function check(x, y, color = onAccent) {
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
    function flowNodes(x, y, w, labels, u, targetY = y + (labels.length - 1) * 67.5) {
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
          targetY,
          X,
          targetY,
        );
        const progress = OilVideo.clamp(u - i);
        c.strokeStyle = "#ffffff45";
        c.lineWidth = 4;
        c.stroke();
        if (progress > 0) {
          c.save();
          const length = Math.hypot(w - 244, targetY - Y);
          c.setLineDash([length * progress * 1.2, length * 2]);
          c.strokeStyle = accentOnDark;
          c.stroke();
          if (progress < 1) {
            c.setLineDash([18, length * 2]);
            c.lineDashOffset = 18 - length * progress * 1.2;
            c.strokeStyle = white;
            c.stroke();
          }
          c.restore();
        }
        box(x, Y - 42, 244, 84, white, 13);
        text(labels[i], x + 26, Y, 34, ink, "left", 148);
        if (u > i) {
          const pop = OilVideo.springStep(progress, 12, 0.62);
          c.save();
          c.translate(x + 201, Y);
          c.scale(pop, pop);
          box(-21, -21, 42, 42, accent, 21);
          check(0, 0);
          c.restore();
        }
      }
    }
    function codeCard(x, y, w, lines, timing = 0) {
      const height = 210 + lines.length * 72;
      panel(x, y, w, height, true, { key: timing.key });
      chrome(x, y, w, timing.title ?? "Studio.js", true);
      box(x + 24, y + 88, 238, 51, "#ffffff10");
      box(x + 24, y + 87, 238, 3, accentOnDark);
      text(timing.tab ?? "Studio.js", x + 48, y + 115, 24, white, "left", 190);
      line(x, y + 139, x + w, y + 139, "#ffffff21");
      line(x, y + height - 61, x + w, y + height - 61, "#ffffff21");
      text(timing.status ?? "UTF-8    JavaScript", x + w - 30, y + height - 30, 22, "#c4ccd0", "right");
      const font = "Menlo,monospace";
      const explicit = typeof timing === "object";
      lines.forEach((line, i) => {
        const Y = y + 176 + i * 72;
        text(String(i + 1).padStart(2, "0"), x + 38, Y, 30, "#aab3b8");
        if (!line) return;
        c.font = "550 38px " + font;
        const id = (timing.id ?? "code") + "/" + i;
        // A legacy fractional line count has no glyph budget. Reveal the shaped line as one unit.
        const run = OilVideo.kineticType.compile({ id, text: line, atomic: !explicit,
          startFrames: timing.startFrames?.[i],
          start: explicit ? timing.starts[i] : 0, fps: timing.fps ?? 60,
          end: explicit ? timing.starts[i + 1] ?? timing.end : undefined,
          layout: { em: 38, maxWidth: w - 164, maxLines: 1 }, measure: str => c.measureText(str) });
        const time = explicit ? timing.time : (timing - i) * .15;
        const state = run.at(time);
        const active = explicit ? OilVideo.smoothstep((time - timing.starts[i] + .1) / .1) *
          OilVideo.smoothstep(((timing.starts[i + 1] ?? timing.end) - time) / .1)
          : OilVideo.smoothstep((timing - i) * 5) * OilVideo.smoothstep((i + 1 - timing) * 5);
        c.save();
        c.globalAlpha *= active;
        box(x + 8, Y - 33, w - 16, 66, accentOnDark + "1a");
        c.restore();
        const pattern = timing.keywords ?? /\b(?:const|let|var|function|export|return|await|for|of|true|false|null)\b|#[\da-f]{6}\b/gi;
        const tokens = [...line.matchAll(new RegExp(pattern.source, pattern.flags.replace("g", "") + "g"))];
        let offset = 0;
        c.save();
        c.translate(x + 122, Y);
        for (const g of state.glyphs) {
          const start = offset;
          offset += g.ch.length;
          if (!g.alpha) continue;
          c.save();
          c.globalAlpha *= g.alpha;
          c.translate(g.x + g.dx, g.y + g.dy);
          c.scale(g.scale, g.scale);
          // Atomic legacy rows may span several tokens.
          let left = 0;
          while (left < g.ch.length) {
            const token = tokens.find(m => start + left < m.index + m[0].length);
            const highlight = token && start + left >= token.index;
            const end = token ? token.index + (highlight ? token[0].length : 0) - start : g.ch.length;
            text(g.ch.slice(left, end), c.measureText(g.ch.slice(0, left)).width, 0, 38,
              highlight ? accentOnDark : white, "left", w - 154, 550, font);
            left = end;
          }
          c.restore();
        }
        c.globalAlpha *= active;
        if (explicit) {
          state.caretAlpha *= active;
          trace?.types.push({ ...state, caret: true });
          c.globalAlpha *= state.caretAlpha / (active || 1);
          box(state.caretX, -21, 4, 42, white);
        }
        c.restore();
      });
    }
    function button(x, y, w, h, label, color = accent, size = 42, foreground = color === accent ? onAccent : ink) {
      c.save();
      if (rings.length) {
        const local = origin.multiply(c.getTransform()).inverse();
        for (const ring of rings) {
          if (ring.age >= 0.2) continue;
          const hit = local.transformPoint(ring);
          if (hit.x >= x && hit.x <= x + w && hit.y >= y && hit.y <= y + h) {
            const scale = 1 - 0.06 * Math.sin(Math.PI * ring.age / 0.2);
            c.translate(x + w / 2, y + h / 2);
            c.scale(scale, scale);
            c.translate(-x - w / 2, -y - h / 2);
            break;
          }
        }
      }
      box(x, y, w, h, color, 15);
      text(label, x + w / 2, y + h / 2, size, foreground, "center", w * 0.78);
      c.restore();
      return buttonPoint(x, y, w, h);
    }
    function selectedText(str, x, y, fill, maxWidth = Infinity, height = 60) {
      // Clip the same shaped line at the selection edge, even mid-glyph.
      text(str, x, y, 42, ink, "left", maxWidth);
      if (!(fill > 0)) return;
      c.save();
      c.beginPath();
      c.rect(x, y - height / 2, fill, height);
      c.clip();
      box(x, y - height / 2, fill, height, accent);
      text(str, x, y, 42, onAccent, "left", maxWidth);
      c.restore();
    }
    function promptCard(x, y, w, lines, { selection, title, copied = false } = {}) {
      panel(x, y, w, 250 + lines.length * 86);
      if (title) text(title, x + 42, y + 65, 34, ink, "left", w - 280);
      const hit = button(x + w - 220, y + 26, 184, 78,
        copied ? "✓ 已复制" : "复制", copied ? accent : ink + "0d", 32);
      const left = x + 42;
      const first = selection?.fromLine ?? 0;
      const last = selection?.toLine ?? lines.length - 1;
      if (selection && (first > last || last >= lines.length))
        throw RangeError("selection outside prompt");
      c.font = '540 42px ' + sans;
      const widths = lines.map((str) => Math.min(w - 84, c.measureText(str).width));
      let edge;
      if (selection) {
        const p = OilVideo.clamp(selection.progress);
        const startY = y + 180 + 86 * first;
        const endY = y + 180 + 86 * last;
        const { row, offset, fills } = selection.rows(widths);
        const cx = left + offset, cy = y + 180 + 86 * row;
        edge = { x: cx, y: cy };
        const host = selection.id ?? "prompt/" + (title ?? lines[0]);
        entity(host, "text", left, startY - 30, Math.max(...widths), endY - startY + 60,
          { contentKey: lines.join("\n") });
        entity(host + "/selection", "selection", left, startY - 30, Math.max(...widths), endY - startY + 60,
          { host, fraction: p, focus: [cx, cy] });
        lines.forEach((str, i) => {
          const Y = y + 180 + 86 * i;
          selectedText(str, left, Y, fills[i], w - 84);
        });
      } else {
        lines.forEach((str, i) => {
          text(str, left, y + 180 + 86 * i, 42, ink, "left", w - 84);
        });
      }
      if (edge) {
        const m = origin.multiply(c.getTransform());
        selection.lock(m.a * edge.x + m.c * edge.y + m.e,
          m.b * edge.x + m.d * edge.y + m.f);
      }
      const footer = y + 180 + 86 * lines.length;
      line(left, footer - 52, x + w - 42, footer - 52, "#e5e9ec");
      line(left, footer, left + 30, footer, ink, 3);
      line(left + 15, footer - 15, left + 15, footer + 15, ink, 3);
      box(x + w - 110, footer - 31, 62, 62, accent, 31);
      line(x + w - 79, footer + 14, x + w - 79, footer - 13, onAccent, 4);
      for (const side of [-1, 1])
        line(x + w - 79, footer - 14, x + w - 79 + side * 12, footer - 2, onAccent, 4);
      return hit;
    }
    function draggable({ x, y, rotation, anchor, lift = 0, press = 0 }, draw) {
      c.save();
      c.translate(x + anchor.x, y + anchor.y);
      c.rotate(rotation);
      const scale = 1 + 0.03 * lift;
      c.scale(scale + 0.006 * press, scale - 0.014 * press);
      const saved = shadow;
      shadow = lift;
      c.translate(-anchor.x, -anchor.y);
      draw();
      shadow = saved;
      c.restore();
    }
    function enter(t, start, draw, { x = width / 2, y = height / 2, rise = 54, layer = 0 } = {}) {
      start += layer * 0.065;
      if (t <= start) return;
      const rest = 1 - OilVideo.springStep(t - start, 16, 0.72);
      c.save();
      c.globalAlpha *= OilVideo.smoothstep((t - start) / 0.19);
      c.translate(x, y + rise * rest);
      c.scale(1 - 0.045 * rest, 1 - 0.045 * rest);
      c.translate(-x, -y);
      const saved = entry;
      entry = OilVideo.clamp((t - start) / 0.28);
      draw();
      entry = saved;
      c.restore();
    }
    // Keep content in design coordinates so two versions register exactly.
    function reveal(x, y, w, h, u, draw) {
      const edge = x + w * OilVideo.clamp(u);
      if (edge > x) {
        c.save();
        try {
          c.beginPath();
          c.rect(x, y, edge - x, h);
          c.clip();
          draw();
        } finally {
          c.restore();
        }
      }
      return edge;
    }
    function region(x, y, w, h, u = 1) {
      const p = OilVideo.clamp(u);
      if (!p) return;
      c.save();
      c.globalAlpha *= OilVideo.smoothstep(p * 5);
      c.strokeStyle = accent;
      c.lineWidth = 4;
      c.strokeRect(x, y, w * p, h * p);
      for (const X of [x, x + w * p])
        for (const Y of [y, y + h * p])
          box(X - 6, Y - 6, 12, 12, accent, 2);
      c.restore();
    }
    // Trace the same S path at every progress, including reverse seeks.
    function link(x, y, X, Y, u = 1, color = accent, { pulse } = {}) {
      const p = OilVideo.clamp(u);
      if (!p) return;
      c.save();
      c.beginPath();
      c.moveTo(x, y);
      const dx = (X - x) * p;
      c.bezierCurveTo(x + dx / 3, y, x + 2 * dx / 3, y + (Y - y) * p * p,
        x + dx, OilVideo.lerp(y, Y, OilVideo.smoothstep(p)));
      c.strokeStyle = color;
      c.lineWidth = 4;
      c.lineCap = "round";
      c.stroke();
      if (pulse >= 0 && pulse <= p) {
        const px = OilVideo.lerp(x, X, pulse), py = OilVideo.lerp(y, Y, OilVideo.smoothstep(pulse));
        c.shadowBlur = 12;
        c.shadowColor = color;
        box(px - 6, py - 6, 12, 12, white, 6);
      }
      c.restore();
    }
    function scenes(state, views) {
      const draw = (name) => views[name](api, state.time, state, c, width, height);
      const { name, previous, slide, depth } = state.scene();
      if (depth != null) {
        const fade = OilVideo.smoothstep(depth / 0.4);
        function plane(key, scale, opacity) {
          if (!opacity) return;
          c.save();
          c.globalAlpha *= opacity;
          c.translate(width / 2, height / 2);
          c.scale(scale, scale);
          c.translate(-width / 2, -height / 2);
          draw(key);
          c.restore();
        }
        plane(previous, 1 + 0.08 * fade, 1 - fade);
        plane(name, 0.9 + 0.1 * OilVideo.springStep(depth, 12, 0.7), fade);
        return;
      }
      if (!slide) return draw(name);
      function layer(key, v) {
        c.save();
        c.translate(slide.dx * v, slide.dy * v);
        c.beginPath();
        c.rect(area.x, area.y, area.w, area.h);
        c.clip();
        draw(key);
        c.restore();
      }
      inspecting = false;
      layer(previous, -slide.u);
      layer(name, 1 - slide.u);
      inspecting = true;
    }
    function pixelWash(u, W, H, color = accent, opts) {
      const grid = OilVideo.washGrid(u, W, H, color, opts);
      OilVideo.fillGrid(c, grid);
      return grid;
    }
    function image(asset, x, y, w, h, opts = {}) {
      const { crop, radius = 0, key } = opts;
      if (key) entity(key, "image", x, y, w, h, { ...opts, uv: crop });
      if (!asset.complete || !asset.naturalWidth) return;
      if (bounds && opts.fullBleed && !transit) {
        // A full-frame artwork has the opposite constraint to an inset:
        // cover the design and the fitted output, including under transforms.
        const local = origin.multiply(c.getTransform()).inverse();
        const xs = world ? [viewport.x, viewport.x + viewport.w]
          : [Math.min(0, viewport.x), Math.max(area.w, viewport.x + viewport.w)];
        const ys = world ? [viewport.y, viewport.y + viewport.h]
          : [Math.min(0, viewport.y), Math.max(area.h, viewport.y + viewport.h)];
        for (const X of xs) for (const Y of ys) {
          const p = local.transformPoint({ x: X, y: Y });
          if (!(p.x >= x - .01 && p.x <= x + w + .01 && p.y >= y - .01 && p.y <= y + h + .01))
            bounds.warn("incomplete full-bleed image: " + key);
        }
      } else if (bounds && !opts.fullBleed) inspect(x, y, w, h, "image");
      c.save();
      c.beginPath();
      c.roundRect(x, y, w, h, radius);
      c.clip();
      c.drawImage(asset, ...(crop ?? [0, 0, asset.naturalWidth, asset.naturalHeight]), x, y, w, h);
      c.restore();
    }
    function bubbles(items, x, y, width, gap = 115) {
      for (const item of items) {
        if (item.scale <= .01 || item.opacity <= 0) continue;
        const size = item.weight * 44;
        const w = size * [...item.text].length + 134;
        c.save();
        c.translate(x + item.x * width, y + item.y * gap + item.fall);
        c.rotate(item.rotation);
        const scale = .78 + .22 * item.scale;
        c.scale(scale, scale);
        c.globalAlpha *= item.opacity * OilVideo.smoothstep(item.scale * 3);
        c.translate(0, 24 * (1 - item.scale));
        const h = size + 52;
        entity("bubble/" + item.text, "text", -w / 2, -h / 2, w, h, { fraction: item.scale ** 2 });
        box(-w / 2, -h / 2, w, h, white, h / 2, { material: true });
        box(-w / 2 + 20, -26, 52, 52, item.color, 26);
        box(-w / 2 + 38, -14, 16, 16, white, 8);
        box(-w / 2 + 31, 5, 30, 12, white, [12, 12, 2, 2]);
        text(item.text, -w / 2 + 94, 1, size, ink, "left", w - 120, 600);
        c.restore();
      }
    }
    function checkBounds(x, y, w, h, label, opts = {}) {
      if (opts.key) entity(opts.key, opts.role ?? "card", x, y, w, h, opts);
      if (bounds) inspect(x, y, w, h, label, false, !!opts.bleed);
    }
    const api = {
      viewport,
      area: Object.freeze({ ...area }),
      entity,
      checkBounds,
      image,
      bubbles,
      box,
      line,
      text,
      panel,
      cardSlot,
      chrome,
      guide,
      typographyBeat,
      transit: transitLayer,
      cyanTag,
      badge,
      arrow,
      check,
      progressGrid,
      flowNodes,
      codeCard,
      promptCard, selectedText,
      button,
      draggable,
      enter,
      reveal,
      region,
      link,
      scenes,
      pixelWash,
      accent, onAccent, accentOnDark, darkSurface,
      ink,
      white,
    };
    if (c && typeof c === "object") activeStages.set(c, api);
    return api;
  }
  // Only positions move. Anchors, angles, time and partial focus fields stay local.
  function worldSpace({ x, y }, tl) {
    if (![x, y].every(Number.isFinite)) throw RangeError("invalid world origin");
    function point(p) {
      const result = { ...p };
      for (const key of ["x", "y", "cx", "cy"])
        if (p[key] !== undefined) result[key] += key.endsWith("x") ? x : y;
      return result;
    }
    const frame = {
      point,
      draw(c, paint) {
        c.save();
        try {
          c.translate(x, y);
          return paint();
        } finally {
          c.restore();
        }
      },
      focus(t, target, opts) {
        tl.focus(t, point(target), opts);
        return frame;
      },
      cursor(waypoints) {
        tl.cursor(waypoints.map(point));
        return frame;
      },
      click(t, X, Y, opts) {
        tl.click(t, x + X, y + Y, opts);
        return frame;
      },
      drag(id, opts) {
        tl.drag(id, { ...opts, from: point(opts.from), to: point(opts.to),
          control: opts.control && point(opts.control) });
        return frame;
      },
      localDrag(pose) {
        return { ...pose, x: pose.x - x, y: pose.y - y };
      },
      lock(selection, X, Y) {
        selection.lock(x + X, y + Y);
      },
    };
    return frame;
  }
  function mount({ tl, draw, accent, background, ink, darkSurface, onAccent, world, overlay, ratio = "16:9", fps = 60, assets = [], bgm, bpm }) {
    const params = new URLSearchParams(location.search);
    const [W, H] = OilVideo.ratios[params.get("ratio") || ratio];
    const canvas = document.querySelector("canvas");
    canvas.width = W;
    canvas.height = H;
    const render = OilVideo.camera(canvas, W, H, params.has("flat"), background);
    const screen = overlay && new OffscreenCanvas(W, H).getContext("2d");
    // Fit a fixed design space when an export overrides the aspect ratio.
    const fitHeight = W >= H && tl.wideHeight ? tl.wideHeight : tl.height;
    const scale = Math.min(W / tl.width, H / fitHeight);
    const dx = (W - tl.width * scale) / 2,
      dy = (H - tl.height * scale) / 2;
    const viewport = Object.freeze({ x: -dx / scale, y: -dy / scale, w: W / scale, h: H / scale });
    const rate = Number(params.get("fps")) || fps;
    const plan = OilVideo.continuity.compile({ fps: rate, loop: tl.loop,
      frames: Math.ceil(rate * tl.duration - 1e-7), bridges: tl.bridges.map(b => ({
        ...b, pre: b.pre * rate / fps || 8, post: b.post * rate / fps || 10,
      })) });
    window.bridgePlan = { bridges: plan.bridges, quantized: plan.quantized };
    const track = {
      plan,
      ...tl,
      slideVelocity(time) {
        const v = tl.slideVelocity(time);
        return { x: v.x * scale, y: v.y * scale };
      },
      camera(time) {
        const p = tl.camera(time);
        return { ...p, x: p.x * scale + dx, y: p.y * scale + dy };
      },
    };
    const pending = window.assetsReady;
    window.assetsReady = Promise.resolve().then(() => Promise.all([
      pending,
      document.fonts.ready,
      ...[...document.images, ...assets].map(asset => asset.decode?.() ?? asset),
    ]));
    window.beatPlan = tl.beatPlan;
    window.loop = tl.loop;
    window.scaleTrack = (time) => tl.camera(time).zoom;
    window.auditFraming = tl.auditFraming;
    window.auditTimeline = world ? fps => tl.audit(fps, (point, time) => {
      const projected = OilVideo.project({ x: point.x * scale + dx, y: point.y * scale + dy },
        track.camera(time), W, H, canvas.dataset.renderer === "2d");
      return { x: projected.x * tl.width / W, y: projected.y * tl.height / H };
    }) : tl.audit;
    window.washColor = (time) => {
      const wash = tl.at(time).washes.find((w) => (w.reverse ? w.u : 1 - w.u) <= 0.02);
      return wash && (wash.color ?? accent ?? "#00C4FF");
    };
    window.duration = tl.duration;
    window.exportAudioPlan = () => ({ ...tl.exportAudioPlan(), bgm, bpm });
    // Probe the actual rig at output cadence, even for a subsampled contact sheet.
    window.cameraTrack = rate => {
      const short = Math.min(W, H), flat = !canvas.dataset.renderer.startsWith("webgl");
      const cuts = tl.sceneCuts().map(t => Math.ceil(t * rate - 1e-8));
      const steps = [0];
      let previous = track.camera(0);
      for (let i = 1; i < Math.ceil(tl.duration * rate - 1e-7); i++) {
        const next = track.camera(i / rate);
        const span = .32 * short / previous.zoom;
        let max = 0;
        for (const [u, v] of [[0, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]]) {
          const point = { x: previous.x + u * span, y: previous.y + v * span };
          const a = OilVideo.project(point, previous, W, H, flat);
          const b = OilVideo.project(point, next, W, H, flat);
          max = Math.max(max, Math.hypot(b.x - a.x, b.y - a.y));
        }
        steps.push(Math.round(max * 1000) / 1000);
        previous = next;
      }
      return { short, steps, cuts };
    };
    window.trackPeakCuts = (rate) => tl.peakCuts.map(({ cut, subject }) => {
      const frame = Math.ceil(cut.at * rate - 1e-8);
      const history = Math.max(1, Math.ceil(.12 * rate));
      const points = Array.from({ length: history + 3 }, (_, i) => {
        const t = (frame - history - 1 + i) / rate;
        const p = subject(t);
        return OilVideo.project({ x: p.x * scale + dx, y: p.y * scale + dy },
          track.camera(t), W, H, !canvas.dataset.renderer.startsWith("webgl"));
      });
      return { at: cut.at, frame, points };
    });
    window.draw = (t, warnings) => {
      // Hold binary cells for the whole exposure. Only soft washes integrate over time.
      const mask = tl.at(t).washes.at(-1);
      let trace;
      const taps = render(t, track, (c, time, state, center, tap, pose) => {
        const wash = mask?.alpha ? state.washes.at(-1) : mask;
        const grid = wash && OilVideo.washGrid(wash.u, W, H, wash.color ?? accent ?? "#00C4FF", wash);
        const sample = OilVideo.frameTrace({ W, H, time, track, pose,
          flat: canvas.dataset.renderer === "2d", dx, dy, scale, grid });
        // The film selects the painted world independently of its cut declarations.
        state.world ??= tl.worldAt?.(time, state) ?? "paper";
        c.save();
        c.translate(dx, dy);
        c.scale(scale, scale);
        const view = world ? OilVideo.frontView(tl.camera(time), viewport.w, viewport.h) : viewport;
        const s = stage(c, accent, center && warnings && {
          width: tl.width, height: tl.height, warn: message => warnings.add(message),
        }, tl.width, tl.height, state.rings, sample, view, { world, ink, background, darkSurface, onAccent });
        s.entity("plate", "surface", 0, 0, tl.width, tl.height, { contentKey: "paper" });
        state.frameIndex = Math.round(t * rate);
        state.frameRate = rate;
        draw(s, time, state, c, tl.width, tl.height);
        const pointer = state.cursor;
        if (pointer && !state.hideCursor) {
          const { x, y, opacity, handMix = 0, beamMix = 0 } = pointer;
          const host = pointer.target ?? "plate";
          const left = x - 5 - 18 * handMix - 6 * beamMix, top = y - 4 - 12 * handMix - 27 * beamMix;
          s.entity("cursor", "pointer", left, top, 36 + 9 * handMix - 14 * beamMix, 48 - 6 * handMix + 14 * beamMix,
            { host, focus: [x, y], fraction: opacity, shape: { handMix, beamMix } });
          OilVideo.drawCursor(c, { ...pointer, rings: state.rings, accent: s.accent });
        }
        c.restore();
        const visible = sample.objects.filter(o => o.visible > .05);
        tap.world = state.world;
        tap.visibleKeys = visible.map(o => o.key);
        tap.visibleContent = Object.fromEntries(visible.map(o => [o.key, o.contentKey]));
        if (center) trace = { ...sample, world: tap.world, cameraPose: pose };
        if (screen && grid?.coverage === 1) {
          screen.reset();
          OilVideo.fillGrid(screen, grid);
          overlay(screen, time, W, H, s);
          grid.overlay = screen.canvas;
        }
        return grid;
      }, rate);
      window.frameTrace = { ...trace, taps };
    };
    window.draw(0);
  }
  Object.assign((globalThis.OilVideo ??= {}), {
    stage, contrastInk, worldSpace,
    _stageFor: c => activeStages.get(c),
    mount,
    buttonPoint,
    ratios: {
      "3:4": [1152, 1536],
      "16:9": [1920, 1080],
      "9:16": [1080, 1920],
      "1:1": [1080, 1080],
    },
  });
})();
