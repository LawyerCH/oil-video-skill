(() => {
  const sans = '"Geist", "Helvetica Neue", "HarmonyOS Sans SC", "PingFang SC", sans-serif';
  const activeStages = new WeakMap();
  const duotoneCache = new WeakMap();
  const STYLE_ALIASES = Object.freeze({ piko: "cyan", whitebox: "cyan" });
  function normalizeStyle(style = "cyan") {
    return STYLE_ALIASES[style] ?? style;
  }
  function parseHexRGB(hex, fallback = [7, 8, 9]) {
    if (typeof hex !== "string") return fallback;
    const raw = hex.trim().replace(/^#/, "");
    const full = raw.length === 3 ? raw.replace(/(.)/g, "$1$1") : raw;
    if (!/^[\da-f]{6}$/i.test(full)) return fallback;
    return [parseInt(full.slice(0, 2), 16), parseInt(full.slice(2, 4), 16), parseInt(full.slice(4, 6), 16)];
  }
  // Map any illustration or bitmap to a crisp two-colour print (ink + accent),
  // caching offscreen plates by source image and options so frames never recompute pixels.
  function duotone(image, opts = {}) {
    if (!image) return null;
    if ("complete" in image && !image.complete) return null;
    const srcW = image.naturalWidth ?? image.width ?? 0;
    const srcH = image.naturalHeight ?? image.height ?? 0;
    if (!(srcW > 0 && srcH > 0)) return null;
    const darkHex = opts.dark ?? opts.ink ?? "#070809";
    const lightHex = opts.light ?? opts.accent ?? "#00C4FF";
    const invert = Boolean(opts.invert);
    const rawLow = Number.isFinite(opts.low) ? opts.low : 0.35;
    const rawHigh = Number.isFinite(opts.high) ? opts.high : 0.85;
    const scale255 = rawLow > 1 || rawHigh > 1;
    const lo = Math.min(0.99, Math.max(0, scale255 ? rawLow / 255 : rawLow));
    const hi = Math.min(1, Math.max(lo + 0.01, scale255 ? rawHigh / 255 : rawHigh));
    const crop = Array.isArray(opts.crop) && opts.crop.length === 4 ? opts.crop : null;
    const sx = crop ? crop[0] : 0;
    const sy = crop ? crop[1] : 0;
    const sw = crop ? crop[2] : srcW;
    const sh = crop ? crop[3] : srcH;
    const outW = Math.max(1, Math.round(Number.isFinite(opts.width) && opts.width > 0 ? opts.width : sw));
    const outH = Math.max(1, Math.round(Number.isFinite(opts.height) && opts.height > 0 ? opts.height : sh));
    const key = `${darkHex}|${lightHex}|${invert ? 1 : 0}|${lo.toFixed(4)}|${hi.toFixed(4)}|${sx},${sy},${sw},${sh}|${outW}x${outH}`;
    let bucket = duotoneCache.get(image);
    if (!bucket) {
      bucket = new Map();
      duotoneCache.set(image, bucket);
    }
    const cached = bucket.get(key);
    if (cached) return cached;
    const plate = typeof document !== "undefined"
      ? Object.assign(document.createElement("canvas"), { width: outW, height: outH })
      : new OffscreenCanvas(outW, outH);
    const ctx = plate.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(image, sx, sy, sw, sh, 0, 0, outW, outH);
    const imgData = ctx.getImageData(0, 0, outW, outH);
    const px = imgData.data;
    const dark = parseHexRGB(darkHex, [7, 8, 9]);
    const light = parseHexRGB(lightHex, [0, 196, 255]);
    const span = Math.max(1e-4, hi - lo);
    for (let i = 0; i < px.length; i += 4) {
      const l = (0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]) / 255;
      let v = (l - lo) / span;
      if (v < 0) v = 0;
      else if (v > 1) v = 1;
      if (invert) v = 1 - v;
      px[i] = Math.round(dark[0] + (light[0] - dark[0]) * v);
      px[i + 1] = Math.round(dark[1] + (light[1] - dark[1]) * v);
      px[i + 2] = Math.round(dark[2] + (light[2] - dark[2]) * v);
    }
    ctx.putImageData(imgData, 0, 0);
    bucket.set(key, plate);
    return plate;
  }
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
      onAccent = contrastInk(accent, ink), world, light, pose, studioStats } = {}) {
    const accentOnDark = darkAccent(accent, darkSurface);
    const lightRig = OilVideo.light ? OilVideo.light.create(light) : {
      dir: [-0.48, -0.76, 0.92], softness: 0.45, color: "#FFFDF9", ambient: "#E8EEF5",
    };
    const area = world ?? { x: 0, y: 0, w: bounds?.width ?? width, h: bounds?.height ?? height };
    if (![area.x, area.y, area.w, area.h].every(Number.isFinite) || area.w <= 0 || area.h <= 0)
      throw RangeError("invalid world bounds");
    // Layout checks in design coordinates, before the camera crops the plate.
    let inspecting = true, entry = 1, shadow = null;
    const origin = c.getTransform().inverse();
    // Rebuilt per exposure. A guide reuses the actual local frame even if
    // the caller has popped the component's transform by the time it paints.
    const hosts = new Map();
    function entity(key, role, x, y, w, h, opts = {}) {
      if (!(w > 0 && h > 0)) return;
      const matrix = c.getTransform(), alpha = c.globalAlpha;
      if (key) hosts.set(key, { x, y, w, h, matrix, alpha });
      const local = origin.multiply(matrix);
      const isHero = role === "hero" || opts.hero === true;
      trace?.record(key, isHero ? "hero" : role, x, y, w, h, local, alpha, opts);
      if (studioStats && isHero && alpha > 0.05) {
        const rec = trace?.objects?.at(-1);
        if (rec) {
          const areaRatio = rec.area / Math.max(1, studioStats.W * studioStats.H);
          if (!studioStats.hero || areaRatio >= studioStats.hero.areaRatio) {
            studioStats.hero = {
              key: key || "hero",
              areaRatio,
              cx: rec.center[0] / studioStats.W,
              cy: rec.center[1] / studioStats.H,
              w: rec.w / studioStats.W,
              h: rec.h / studioStats.H,
            };
          }
        }
      }
    }
    function hero(key, x, y, w, h, opts = {}) {
      entity(key || "hero", "hero", x, y, w, h, { ...opts, hero: true });
    }
    function countSmallChars(str, pxSize) {
      if (!studioStats || c.globalAlpha <= 0.05 || !str) return;
      const m = origin.multiply(c.getTransform());
      const sy = Math.hypot(m.c, m.d);
      const screenH = pxSize * sy * studioStats.scale * (pose?.zoom ?? 1);
      if (screenH > 0 && screenH < studioStats.shortSide * 0.02) {
        studioStats.smallChars += [...String(str).replace(/\s+/g, "")].length;
      }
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
        if (!transit && Math.min(sx, sy) < .7) bounds.warn("small text: " + label);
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
      const { bleed = false, material = false, key, role = "surface", hero: isHero = false } = opts;
      if (key || isHero) entity(key ?? "hero/box", isHero ? "hero" : role, x, y, w, h, opts);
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
      if (options.key || options.hero) {
        const offset = align === "center" ? width / 2 : align === "right" ? width : 0;
        entity(options.key ?? "hero/text", options.hero ? "hero" : "text", x - offset, y - size / 2, width, size, { contentKey: str, ...options });
      }
      countSmallChars(str, size);
      if (bounds) {
        const label = String(str).slice(0, 36);
        if (natural * .88 > maxWidth) bounds.warn("compressed text: " + label);
        const offset = align === "center" ? width / 2 : align === "right" ? width : 0;
        inspect(x - offset, y - size / 2, width, size, label, true, options.bleed);
      }
      c.fillText(str, x, y, width);
    }
    function panel(x, y, w, h, dark = false, { dots = false, key, hero: isHero = false } = {}) {
      if (studioStats && !isHero) studioStats.containers++;
      box(x, y, w, h, dark ? darkSurface : white, 24, { material: true, key, hero: isHero });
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
      padding = 32, key, hero: isHero = false } = {}, slot) {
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
        panel(x, y, w, h, dark, { dots, key, hero: isHero });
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
        // Overlap outgoing and incoming opacity so transitions never flash white or drop abruptly.
        const outFade = OilVideo.smoothstep((depth - 0.08) / 0.5);
        const inFade = OilVideo.smoothstep(depth / 0.52);
        const outScale = 1 + 0.06 * OilVideo.smoothstep(depth / 0.58);
        const inScale = 0.92 + 0.08 * OilVideo.springStep(depth, 11.5, 0.76);
        function plane(key, scale, opacity) {
          if (opacity <= 0.001) return;
          c.save();
          c.globalAlpha *= opacity;
          c.translate(width / 2, height / 2);
          c.scale(scale, scale);
          c.translate(-width / 2, -height / 2);
          draw(key);
          c.restore();
        }
        return transitLayer(() => {
          plane(previous, outScale, 1 - outFade);
          plane(name, inScale, inFade);
        });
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
      return transitLayer(() => {
        const prevInspecting = inspecting;
        inspecting = false;
        try {
          layer(previous, -slide.u);
          layer(name, 1 - slide.u);
        } finally {
          inspecting = prevInspecting;
        }
      });
    }
    function pixelWash(u, W, H, color = accent, opts) {
      const grid = OilVideo.washGrid(u, W, H, color, opts);
      OilVideo.fillGrid(c, grid);
      return grid;
    }
    function image(asset, x, y, w, h, opts = {}) {
      const { crop, radius = 0, key, hero: isHero = false } = opts;
      if (key || isHero) entity(key ?? "hero/image", isHero ? "hero" : "image", x, y, w, h, { ...opts, uv: crop });
      const aw = asset?.naturalWidth ?? asset?.width ?? 0;
      const ah = asset?.naturalHeight ?? asset?.height ?? 0;
      if (!asset || ("complete" in asset && !asset.complete) || !aw || !ah) return;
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
      c.drawImage(asset, ...(crop ?? [0, 0, aw, ah]), x, y, w, h);
      c.restore();
    }
    function duotoneAsset(asset, x, y, w, h, opts = {}) {
      if (typeof x !== "number") {
        const cfg = x && typeof x === "object" ? x : {};
        return duotone(asset, { ink, accent, ...cfg });
      }
      const plate = duotone(asset, { ink, accent, ...opts });
      if (plate) image(plate, x, y, w, h, { ...opts, crop: undefined });
      return plate;
    }
    // Untangle crossed Bezier wires between left and right label pills as u moves 0 -> 1.
    function untangle(leftLabels, rightLabels, u = 0, opts = {}) {
      if (!Array.isArray(leftLabels) || !Array.isArray(rightLabels) ||
          leftLabels.length < 2 || leftLabels.length !== rightLabels.length) {
        throw RangeError("untangle needs matching label lists of length >= 2");
      }
      const n = leftLabels.length;
      const p = OilVideo.clamp(u);
      const dark = Boolean(opts.dark);
      const w = Number.isFinite(opts.w) ? opts.w : Math.round(width * 0.54);
      const pillH = Number.isFinite(opts.pillH) ? opts.pillH : Math.round(Math.min(86, Math.max(54, height * 0.072)));
      const gap = Number.isFinite(opts.gap) ? opts.gap : Math.round(pillH * 1.15);
      const h = Number.isFinite(opts.h) ? opts.h : (n - 1) * (pillH + gap) + pillH;
      const x = Number.isFinite(opts.x) ? opts.x : Math.round((width - w) / 2);
      const y = Number.isFinite(opts.y) ? opts.y : Math.round((height - h) / 2);
      const pillW = Number.isFinite(opts.pillW) ? opts.pillW : Math.round(Math.min(w * 0.34, Math.max(160, pillH * 2.55)));
      const fontSize = Number.isFinite(opts.fontSize) ? opts.fontSize : Math.round(pillH * 0.44);
      const radius = Number.isFinite(opts.radius) ? opts.radius : Math.round(pillH * 0.22);
      if (opts.key || opts.hero) {
        entity(opts.key ?? "hero/untangle", opts.hero ? "hero" : "graphic", x, y, w, h, { hero: opts.hero });
      }
      const activeAccent = dark ? accentOnDark : accent;
      const activeOnAccent = dark ? contrastInk(accentOnDark, ink) : onAccent;
      const pillFill = dark ? "#f5f7f9" : "#f2f5f8";
      const mutedWire = dark ? "#f5f7f9cc" : "#9ba4ae";
      const leftX = x;
      const rightX = x + w - pillW;
      const wireX1 = leftX + pillW;
      const wireX2 = rightX;
      const wireSpan = Math.max(40, wireX2 - wireX1);
      const rowStep = n > 1 ? (h - pillH) / (n - 1) : 0;
      const rowY = i => y + pillH / 2 + i * rowStep;
      const order = Array.isArray(opts.order) && opts.order.length === n
        ? opts.order
        : Array.from({ length: n }, (_, i) => (n % 2 === 1 ? (i + 1) % n : n - 1 - i));
      const wireColor = p >= 0.4 ? activeAccent : mutedWire;
      const lit = p >= 0.78;
      const pulse = Number.isFinite(opts.pulse)
        ? opts.pulse
        : (p > 0.55 && p < 1 ? (p - 0.55) / 0.45 : -1);
      const leftPoints = [];
      const rightPoints = [];

      c.save();
      for (let i = 0; i < n; i++) {
        const y1 = rowY(i);
        const yFrom = rowY(order[i]);
        const ty = OilVideo.lerp(yFrom, y1, p);
        leftPoints.push({ x: wireX1, y: y1 });
        rightPoints.push({ x: wireX2, y: ty });

        // Left capsule
        box(leftX, y1 - pillH / 2, pillW, pillH, pillFill, radius);
        if (!dark) {
          c.save();
          c.strokeStyle = "#d8dfe6";
          c.lineWidth = 1.5;
          c.beginPath();
          c.roundRect(leftX, y1 - pillH / 2, pillW, pillH, radius);
          c.stroke();
          c.restore();
        }
        text(leftLabels[i], leftX + pillW / 2, y1, fontSize, ink, "center", pillW - 28, 560);

        // Right capsule (pops and lights up as untangle locks in)
        const pop = 1 - 0.06 * Math.sin(Math.PI * p);
        const rcx = rightX + pillW / 2;
        c.save();
        c.translate(rcx, y1);
        c.scale(pop, pop);
        box(-pillW / 2, -pillH / 2, pillW, pillH, lit ? activeAccent : pillFill, radius);
        if (!dark && !lit) {
          c.strokeStyle = "#d8dfe6";
          c.lineWidth = 1.5;
          c.beginPath();
          c.roundRect(-pillW / 2, -pillH / 2, pillW, pillH, radius);
          c.stroke();
        }
        text(rightLabels[i], 0, 0, fontSize, lit ? activeOnAccent : ink, "center", pillW - 28, 560);
        c.restore();

        // Crossing -> parallel Bezier wire
        const c1x = wireX1 + wireSpan * 0.38;
        const c2x = wireX2 - wireSpan * 0.38;
        c.save();
        c.beginPath();
        c.moveTo(wireX1, y1);
        c.bezierCurveTo(c1x, y1, c2x, ty, wireX2, ty);
        c.strokeStyle = wireColor;
        c.lineWidth = Math.max(3, Math.round(pillH * 0.055));
        c.lineCap = "round";
        c.stroke();
        c.restore();

        // Connector terminal dots
        const dotR = Math.max(5, Math.round(pillH * 0.1));
        c.save();
        c.fillStyle = activeAccent;
        for (const [dxPt, dyPt] of [[wireX1, y1], [wireX2, ty]]) {
          c.beginPath();
          c.arc(dxPt, dyPt, dotR, 0, Math.PI * 2);
          c.fill();
        }
        // Flowing pulse light dot along the wire
        if (pulse > 0 && pulse < 1) {
          const m = 1 - pulse;
          const px = m * m * m * wireX1 + 3 * m * m * pulse * c1x + 3 * m * pulse * pulse * c2x + pulse * pulse * pulse * wireX2;
          const py = m * m * m * y1 + 3 * m * m * pulse * y1 + 3 * m * pulse * pulse * ty + pulse * pulse * pulse * ty;
          c.shadowBlur = 12;
          c.shadowColor = activeAccent;
          c.fillStyle = white;
          c.beginPath();
          c.arc(px, py, dotR * 0.95, 0, Math.PI * 2);
          c.fill();
        }
        c.restore();
      }

      // Center cross badge while wires are tangled
      const cx = (wireX1 + wireX2) / 2;
      const cy = y + h / 2;
      const crossAlpha = 1 - OilVideo.smoothstep(p / 0.34);
      if (crossAlpha > 0.01) {
        const badgeR = Math.max(18, Math.round(pillH * 0.32));
        const arm = badgeR * 0.38;
        c.save();
        c.globalAlpha *= crossAlpha;
        c.translate(cx, cy);
        const sCross = 0.65 + 0.35 * crossAlpha;
        c.scale(sCross, sCross);
        c.fillStyle = activeAccent;
        c.beginPath();
        c.arc(0, 0, badgeR, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = activeOnAccent;
        c.lineWidth = Math.max(3, Math.round(badgeR * 0.16));
        c.lineCap = "round";
        c.beginPath();
        c.moveTo(-arm, -arm);
        c.lineTo(arm, arm);
        c.moveTo(arm, -arm);
        c.lineTo(-arm, arm);
        c.stroke();
        c.restore();
      }
      c.restore();

      return {
        center: { x: cx, y: cy },
        bounds: { x, y, w, h },
        progress: p,
        crossed: crossAlpha > 0.01,
        lit,
        leftPoints,
        rightPoints,
      };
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
      if (opts.key || opts.hero) entity(opts.key ?? "hero/bounds", opts.hero ? "hero" : (opts.role ?? "card"), x, y, w, h, opts);
      if (bounds) inspect(x, y, w, h, label, false, !!opts.bleed);
    }

    // --- Studio Wave 1: 2D Lighting, Showcase Typography, Generative Forms & Cyan Drafting ---

    function backdrop(opts = {}) {
      if (OilVideo.light) {
        OilVideo.light.backdrop(c, width, height, lightRig, { base: white, ...opts });
      } else {
        c.fillStyle = opts.base ?? white;
        c.fillRect(-240, -240, width + 480, height + 480);
      }
    }

    function surface(rect, opts = {}) {
      const r = typeof rect === "object" ? rect : { x: rect, y: opts, w: arguments[2], h: arguments[3] };
      const cfg = typeof rect === "object" ? opts : (arguments[4] ?? {});
      if (cfg.key || cfg.hero) {
        entity(cfg.key ?? "hero/surface", cfg.hero ? "hero" : (cfg.role ?? "surface"), r.x, r.y, r.w, r.h, cfg);
      }
      if (OilVideo.light) {
        return OilVideo.light.surface(c, r, { pose, ...cfg }, lightRig);
      }
      box(r.x, r.y, r.w, r.h, cfg.color ?? white, cfg.radius ?? r.r ?? 16, { material: true });
      return null;
    }

    function type(spec = {}) {
      if (!OilVideo.type) {
        text(spec.text ?? "", spec.x ?? width / 2, spec.y ?? height / 2, spec.size ?? 96,
          spec.color ?? ink, spec.align ?? "center");
        return null;
      }
      const metrics = OilVideo.type.draw(c, {
        shortSide: Math.min(width, height),
        color: ink,
        accent,
        onAccent,
        light: lightRig,
        ...spec,
      });
      if (metrics) {
        if (spec.key || spec.hero) {
          entity(spec.key ?? "hero/type", spec.hero ? "hero" : "text",
            metrics.x, metrics.y, Math.max(1, metrics.w), Math.max(1, metrics.h),
            { contentKey: spec.text, hero: spec.hero });
        }
        countSmallChars(spec.text, metrics.size);
      }
      return metrics;
    }

    function odometer(spec = {}) {
      if (!OilVideo.type) return null;
      const metrics = OilVideo.type.odometer(c, {
        shortSide: Math.min(width, height),
        color: ink,
        accent,
        ...spec,
      });
      if (metrics && (spec.key || spec.hero)) {
        entity(spec.key ?? "hero/odometer", spec.hero ? "hero" : "text",
          metrics.x, metrics.y, Math.max(1, metrics.w), Math.max(1, metrics.h),
          { hero: spec.hero });
      }
      return metrics;
    }

    const form = OilVideo.form ? Object.freeze({
      dotField: (rect, t, opts = {}) => OilVideo.form.dotField(c, rect, t, { color: ink, accent, ...opts }),
      flowLines: (rect, t, opts = {}) => OilVideo.form.flowLines(c, rect, t, { color: ink, accent, ...opts }),
      morphGrid: (rect, t, opts = {}) => OilVideo.form.morphGrid(c, rect, t, { color: ink, accent, ...opts }),
      morphPath: (a, b, u, opts = {}) => OilVideo.form.morphPath(c, a, b, u, { stroke: ink, ...opts }),
      swarm: (rect, t, opts = {}) => OilVideo.form.swarm(c, rect, t, { color: ink, accent, ...opts }),
      shapePoints: OilVideo.form.shapePoints,
      resamplePath: OilVideo.form.resamplePath,
    }) : null;

    const atoms = OilVideo.atoms ? Object.freeze({
      portalZoom: (t, anchor, opts = {}) => {
        const portal = OilVideo.atoms.portalZoom(t, anchor, { viewport: { x: 0, y: 0, w: width, h: height }, ...opts });
        // Layers drawn through the camera are mid-transition by definition: the
        // geometry stays exact and small-text inspection is muted via transit.
        const layer = (applyFn, alpha) => paint => {
          if (!(alpha > 0.001)) return;
          c.save();
          c.globalAlpha *= alpha;
          applyFn(c);
          transitLayer(() => paint(api));
          c.restore();
        };
        const guide = (gOpts = {}) => portal.drawGuide(c, { color: accent, ...gOpts });
        const pushIn = portal.applyOutgoing === portal.apply;
        // The containing world stays opaque; only the inner shot (locked inside
        // the anchor) fades, so the handover never washes out to a lighter mix.
        const world = layer(portal.apply, 1);
        const inner = layer(portal.applyInner, pushIn ? portal.inAlpha : portal.outAlpha);
        const paintGuide = () => { if (opts.guide) guide(typeof opts.guide === "object" ? opts.guide : {}); };
        return {
          ...portal,
          outgoing: pushIn ? world : inner,
          incoming: pushIn ? inner : world,
          // Correct order for either direction: world, inner, then drafting guide.
          paint: (worldPaint, innerPaint) => {
            world(worldPaint);
            inner(innerPaint);
            paintGuide();
          },
          guide,
        };
      },
      dotMatrixField: (...args) => {
        if (args[0] && typeof args[0] === "object" && typeof args[0].save === "function") {
          const [ctx, dw, dh, t, opts = {}] = args;
          return OilVideo.atoms.dotMatrixField(ctx, dw, dh, t, { accent, ...opts });
        }
        const [t, opts = {}] = args;
        const res = OilVideo.atoms.dotMatrixField(c, width, height, t, { accent, ...opts });
        if (opts.key || opts.hero) {
          const r = res.focusRect ?? { x: opts.x ?? 0, y: opts.y ?? 0, w: width, h: height };
          entity(opts.key ?? "hero/dotMatrix", opts.hero ? "hero" : "graphic", r.x, r.y, r.w, r.h, { hero: opts.hero });
        }
        return res;
      },
      layeredParallax: (...args) => {
        if (args[0] && typeof args[0] === "object" && typeof args[0].save === "function") {
          const [ctx, layers, t, opts = {}] = args;
          return OilVideo.atoms.layeredParallax(ctx, layers, t, { w: width, h: height, color: ink, accent, ...opts });
        }
        const [layers, t, opts = {}] = args;
        return OilVideo.atoms.layeredParallax(c, layers, t, { w: width, h: height, color: ink, accent, ...opts });
      },
      rippleMask: (...args) => {
        if (args[0] && typeof args[0] === "object" && typeof args[0].save === "function") {
          const [ctx, originPt, progress, drawBefore, drawAfter, opts = {}] = args;
          return OilVideo.atoms.rippleMask(ctx, originPt, progress, drawBefore, drawAfter, { ringColor: accent, ...opts });
        }
        const [originPt, progress, drawBefore, drawAfter, opts = {}] = args;
        return OilVideo.atoms.rippleMask(c, originPt, progress, drawBefore, drawAfter, {
          bounds: { x: 0, y: 0, w: width, h: height }, ringColor: accent, ...opts,
        });
      },
      lenticularCard: (...args) => {
        if (args[0] && typeof args[0] === "object" && typeof args[0].save === "function") {
          return OilVideo.atoms.lenticularCard(...args);
        }
        const [rect, tilt, drawFaces, opts = {}] = args;
        if (opts.key || opts.hero) {
          entity(opts.key ?? "hero/lenticular", opts.hero ? "hero" : "card", rect.x, rect.y, rect.w, rect.h, { hero: opts.hero });
        }
        return OilVideo.atoms.lenticularCard(c, rect, tilt, drawFaces, opts);
      },
      promptBar: (...args) => {
        if (args[0] && typeof args[0] === "object" && typeof args[0].save === "function") {
          const [ctx, rect, state = {}, theme = {}] = args;
          const dark = Boolean(theme.dark);
          return OilVideo.atoms.promptBar(ctx, rect, state, {
            accent: dark ? accentOnDark : accent,
            onAccent: dark ? contrastInk(accentOnDark, ink) : onAccent,
            surface: dark ? darkSurface : "#FFFFFF",
            ink: dark ? white : ink,
            ...theme,
          });
        }
        const [rect, state = {}, theme = {}] = args;
        const dark = Boolean(theme.dark);
        if (state.key || state.hero || theme.key || theme.hero) {
          const isHero = Boolean(state.hero || theme.hero);
          entity(state.key ?? theme.key ?? "hero/promptBar", isHero ? "hero" : "card",
            rect.x, rect.y, rect.w, rect.h, { hero: isHero });
        }
        return OilVideo.atoms.promptBar(c, rect, state, {
          accent: dark ? accentOnDark : accent,
          onAccent: dark ? contrastInk(accentOnDark, ink) : onAccent,
          surface: dark ? darkSurface : "#FFFFFF",
          ink: dark ? white : ink,
          ...theme,
        });
      },
      dampedDrag: OilVideo.atoms.dampedDrag,
      universal: OilVideo.atoms.universal,
      product: OilVideo.atoms.product,
    }) : null;

    // Water-lake Cyan signature: engineering construction lines grow first, then dimensions roll,
    // then the physical entity materializes inside the drafted frame.
    function blueprint(rect, u = 1, {
      key,
      hero: isHero = false,
      color = "#8E9AA6",
      accentColor = accent,
      unit = "mm",
      scaleFactor = 0.25,
      labelX,
      labelY,
      extension = 120,
      handles = true,
      grid = false,
      material = null,
      elevation = 1,
      radius = 16,
      paint = null,
    } = {}) {
      const { x, y, w, h } = rect;
      if (![x, y, w, h].every(Number.isFinite) || !(w > 0 && h > 0))
        throw RangeError("invalid blueprint rect");
      const p = OilVideo.clamp(u);
      const lineU = OilVideo.ease.snap(OilVideo.clamp(p / 0.52));
      const dimU = OilVideo.smoothstep((p - 0.18) / 0.45);
      const bodyU = OilVideo.ease.snap(OilVideo.clamp((p - 0.42) / 0.58));

      if (key || isHero) {
        entity(key ?? "hero/blueprint", isHero ? "hero" : "blueprint", x, y, w, h, { hero: isHero });
      }

      const cx = x + w * 0.5, cy = y + h * 0.5;
      c.save();

      // Phase 1: Growing dashed construction axes & perimeter frame.
      if (lineU > 0.001) {
        c.save();
        c.strokeStyle = color;
        c.lineWidth = 1.5;
        c.setLineDash([5, 6]);
        c.globalAlpha *= 0.85 * Math.min(1, lineU * 1.6);

        const ext = extension * lineU;
        const halfW = (w * 0.5 + ext) * lineU;
        const halfH = (h * 0.5 + ext) * lineU;
        // Horizontal and vertical bounding construction lines growing out from midpoints.
        for (const Y of [y, y + h]) {
          c.beginPath();
          c.moveTo(cx - halfW, Y);
          c.lineTo(cx + halfW, Y);
          c.stroke();
        }
        for (const X of [x, x + w]) {
          c.beginPath();
          c.moveTo(X, cy - halfH);
          c.lineTo(X, cy + halfH);
          c.stroke();
        }

        if (grid) {
          c.globalAlpha *= 0.45;
          const cols = 4, rows = 4;
          for (let i = 1; i < cols; i++) {
            const gx = x + (w * i) / cols;
            c.beginPath();
            c.moveTo(gx, cy - (h * 0.5) * lineU);
            c.lineTo(gx, cy + (h * 0.5) * lineU);
            c.stroke();
          }
          for (let j = 1; j < rows; j++) {
            const gy = y + (h * j) / rows;
            c.beginPath();
            c.moveTo(cx - (w * 0.5) * lineU, gy);
            c.lineTo(cx + (w * 0.5) * lineU, gy);
            c.stroke();
          }
        }
        c.restore();

        // Precision solid inner border trace + cyan corner registration handles.
        c.save();
        c.strokeStyle = ink;
        c.globalAlpha *= 0.24 * lineU;
        c.lineWidth = 1.5;
        c.strokeRect(x, y, w * lineU, h * lineU);
        if (handles) {
          const hs = 9 * lineU;
          c.globalAlpha = 1;
          c.fillStyle = accentColor;
          for (const X of [x, x + w]) {
            for (const Y of [y, y + h]) {
              c.fillRect(X - hs / 2, Y - hs / 2, hs, hs);
            }
          }
        }
        c.restore();
      }

      // Phase 2: Rolling numeric dimension callouts.
      if (dimU > 0.01) {
        c.save();
        c.globalAlpha *= dimU;
        const dimY = y - 28;
        const dimX = x + w + 32;
        const tick = 7;
        const valW = labelX ?? `${Math.round(w * scaleFactor * dimU)} ${unit}`;
        const valH = labelY ?? `${Math.round(h * scaleFactor * dimU)} ${unit}`;

        c.strokeStyle = color;
        c.lineWidth = 1.4;
        // Width callout line + ticks.
        c.beginPath();
        c.moveTo(x, dimY);
        c.lineTo(x + w * dimU, dimY);
        c.moveTo(x, dimY - tick);
        c.lineTo(x, dimY + tick);
        c.moveTo(x + w * dimU, dimY - tick);
        c.lineTo(x + w * dimU, dimY + tick);
        c.stroke();

        // Height callout line + ticks.
        c.beginPath();
        c.moveTo(dimX, y);
        c.lineTo(dimX, y + h * dimU);
        c.moveTo(dimX - tick, y);
        c.lineTo(dimX + tick, y);
        c.moveTo(dimX - tick, y + h * dimU);
        c.lineTo(dimX + tick, y + h * dimU);
        c.stroke();

        const fontSize = Math.max(22, Math.round(Math.min(width, height) * 0.022));
        c.font = `520 ${fontSize}px "SF Mono", Menlo, monospace`;
        c.fillStyle = ink;
        c.textAlign = "center";
        c.textBaseline = "bottom";
        c.fillText(valW, x + (w * dimU) * 0.5, dimY - 8);
        c.textAlign = "left";
        c.textBaseline = "middle";
        c.fillText(valH, dimX + 12, y + (h * dimU) * 0.5);
        c.restore();
      }

      // Phase 3: Materialize entity inside drafted geometry.
      if (bodyU > 0.005 && (material || paint)) {
        c.save();
        c.globalAlpha *= OilVideo.smoothstep(bodyU * 1.4);
        if (material) {
          surface(rect, { material, elevation: elevation * bodyU, radius });
        }
        if (paint) {
          c.beginPath();
          c.roundRect(x, y, w, h, radius);
          c.clip();
          paint(api, rect, bodyU);
        }
        c.restore();
      }
      c.restore();
      return { lineU, dimU, bodyU };
    }

    // 1-bit pixel wash family: converge pixels into crisp display glyph/shape.
    function pixelMorph(target, rect, u = 1, {
      cols = 42,
      color = accent,
      seed = 19,
      reverse = false,
      font = '"Helvetica Neue", "HarmonyOS Sans SC", sans-serif',
      weight = 700,
      hero: isHero = false,
      key,
    } = {}) {
      const { x, y, w, h } = rect;
      if (key || isHero) entity(key ?? "hero/pixelMorph", isHero ? "hero" : "graphic", x, y, w, h, { hero: isHero });
      const d = Math.max(4, Math.ceil(w / cols));
      const nx = Math.max(1, Math.ceil(w / d));
      const ny = Math.max(1, Math.ceil(h / d));
      const off = new OffscreenCanvas(nx, ny);
      const oc = off.getContext("2d", { willReadFrequently: true });
      oc.clearRect(0, 0, nx, ny);
      if (typeof target === "function") {
        target(oc, nx, ny);
      } else {
        const str = String(target ?? "");
        const fs = Math.min(ny * 0.78, (nx * 0.92) / Math.max(1, str.length * 0.62));
        oc.fillStyle = "#000000";
        oc.font = `${weight} ${Math.max(8, fs)}px ${font}`;
        oc.textAlign = "center";
        oc.textBaseline = "middle";
        oc.fillText(str, nx * 0.5, ny * 0.52);
      }
      const data = oc.getImageData(0, 0, nx, ny).data;
      const phase = OilVideo.clamp(reverse ? 1 - u : u);
      const snap = OilVideo.ease.snap(phase);
      const hashCell = (i, j) => {
        let hv = Math.imul((i + seed) * 73 ^ (j + 11) * 1951, 0x45d9f3b);
        hv = Math.imul(hv ^ (hv >>> 16), 0x45d9f3b);
        return ((hv ^ (hv >>> 16)) >>> 0) / 4294967296;
      };
      c.save();
      c.fillStyle = color;
      let lit = 0;
      for (let j = 0; j < ny; j++) {
        for (let i = 0; i < nx; i++) {
          if (data[(j * nx + i) * 4 + 3] < 110) continue;
          const h1 = hashCell(i, j);
          const h2 = hashCell(j + 31, i + 17);
          const scatter = 1 - snap;
          const ox = (h1 - 0.5) * w * 0.42 * scatter;
          const oy = (h2 - 0.5) * h * 0.42 * scatter;
          const threshold = 0.06 + 0.68 * h1;
          if (phase < threshold * 0.5) continue;
          const px = Math.round(x + i * d + ox);
          const py = Math.round(y + j * d + oy);
          c.fillRect(px, py, d - 1, d - 1);
          lit++;
        }
      }
      c.restore();
      return { cells: lit, cols: nx, rows: ny };
    }

    // 1-bit pixel dissolve: deterministically dissolves painted content cell-by-cell.
    function pixelDissolve(rect, u = 0, paint, {
      cols = 28,
      seed = 31,
      reverse = false,
      color = accent,
      flashBand = 0.14,
    } = {}) {
      const { x, y, w, h } = rect;
      const p = OilVideo.clamp(reverse ? 1 - u : u);
      const d = Math.max(6, Math.ceil(w / cols));
      const nx = Math.max(1, Math.ceil(w / d));
      const ny = Math.max(1, Math.ceil(h / d));
      const keep = [];
      const frontier = [];
      for (let j = 0; j < ny; j++) {
        for (let i = 0; i < nx; i++) {
          let hv = Math.imul((i + seed) * 89 ^ (j + 13) * 1973, 0x45d9f3b);
          hv = Math.imul(hv ^ (hv >>> 16), 0x45d9f3b);
          const r = ((hv ^ (hv >>> 16)) >>> 0) / 4294967296;
          const thresh = 0.55 * (i / Math.max(1, nx - 1)) + 0.45 * r;
          if (p <= thresh) keep.push([x + i * d, y + j * d]);
          else if (p <= thresh + flashBand) frontier.push([x + i * d, y + j * d]);
        }
      }
      if (keep.length && paint) {
        c.save();
        c.beginPath();
        for (const [cx, cy] of keep) c.rect(cx, cy, d, d);
        c.clip();
        paint(api, rect);
        c.restore();
      }
      if (frontier.length) {
        c.save();
        c.fillStyle = color;
        for (const [cx, cy] of frontier) c.fillRect(cx, cy, d - 1, d - 1);
        c.restore();
      }
      return { remaining: keep.length, frontier: frontier.length };
    }

    // 1-bit pixel reveal. Default "diagonal" is the container-scale sibling of
    // pixelWash: hard-edged blocks travel from the top-left corner through the
    // centre to the bottom-right corner, revealing content cell by cell behind a
    // crisp accent frontier. "horizontal" / "vertical" keep the legacy scanline.
    function pixelScan(rect, u = 1, paint, {
      direction,
      axis,
      cols,
      seed = 47,
      color = accent,
      band,
      jitter = 0.08,
    } = {}) {
      const { x, y, w, h } = rect;
      const p = OilVideo.clamp(u);
      const mode = direction ?? (axis === "y" ? "vertical" : axis === "x" ? "horizontal" : "diagonal");
      if (mode === "diagonal") {
        const grid = OilVideo.scanGrid(rect, p, { cols: cols ?? 24, seed, band: band ?? 0.1, jitter });
        if (grid.revealed && paint) {
          c.save();
          c.beginPath();
          if (grid.revealed === grid.cells.length) c.rect(x, y, w, h);
          else for (const cell of grid.cells) if (cell.state === 2) c.rect(cell.x, cell.y, cell.w, cell.h);
          c.clip();
          paint(api, rect);
          c.restore();
        }
        if (grid.frontier) {
          c.save();
          c.fillStyle = color;
          for (const cell of grid.cells) {
            if (cell.state === 1) c.fillRect(cell.x, cell.y, Math.max(1, cell.w - 1), Math.max(1, cell.h - 1));
          }
          c.restore();
        }
        const lead = x + w * p;
        return { progress: p, lead, direction: mode, revealed: grid.revealed, frontier: grid.frontier,
          coverage: grid.coverage, cells: grid.cells.length };
      }
      if (mode !== "horizontal" && mode !== "vertical") throw RangeError("pixelScan direction must be diagonal, horizontal or vertical");
      const vertical = mode === "vertical";
      const bandU = band ?? 0.08;
      const d = Math.max(6, Math.ceil((vertical ? h : w) / (cols ?? 32)));
      const lead = vertical ? y + h * p : x + w * p;
      if (p > 0.001 && paint) {
        c.save();
        c.beginPath();
        if (vertical) c.rect(x, y, w, h * p);
        else c.rect(x, y, w * p, h);
        c.clip();
        paint(api, rect);
        c.restore();
      }
      if (p > 0.005 && p < 0.995) {
        c.save();
        c.fillStyle = color;
        const span = Math.max(d, (vertical ? h : w) * bandU);
        const cross = vertical ? w : h;
        const nCross = Math.ceil(cross / d);
        const nBand = Math.max(1, Math.ceil(span / d));
        for (let i = 0; i < nCross; i++) {
          for (let b = 0; b < nBand; b++) {
            let hv = Math.imul((i + seed) * 67 ^ (b + 3) * 1013, 0x45d9f3b);
            hv = Math.imul(hv ^ (hv >>> 16), 0x45d9f3b);
            const r = ((hv ^ (hv >>> 16)) >>> 0) / 4294967296;
            if (r > 1 - b / nBand) continue;
            const px = vertical ? x + i * d : lead - b * d;
            const py = vertical ? lead - b * d : y + i * d;
            c.fillRect(px, py, d - 1, d - 1);
          }
        }
        c.restore();
      }
      return { progress: p, lead, direction: mode };
    }

    // Macro detail presentation of a small UI asset region or vector redraw callback.
    function detail(assetOrPaint, region, dest = { x: 0, y: 0, w: width, h: height }, {
      key,
      hero: isHero = true,
      radius = 0,
      draft = false,
      elevation = 0,
      material = null,
      normalized = false,
    } = {}) {
      const { x, y, w, h } = dest;
      if (![x, y, w, h].every(Number.isFinite) || !(w > 0 && h > 0))
        throw RangeError("invalid detail destination");
      if (key || isHero) {
        entity(key ?? "hero/detail", isHero ? "hero" : "detail", x, y, w, h, { hero: isHero });
      }
      if (material) surface(dest, { material, elevation, radius });

      c.save();
      c.beginPath();
      c.roundRect(x, y, w, h, radius);
      c.clip();
      if (typeof assetOrPaint === "function") {
        // Vector macro redraw: zoom local region cleanly into dest with zero raster blur.
        const rx = region?.x ?? 0, ry = region?.y ?? 0;
        const rw = region?.w ?? w, rh = region?.h ?? h;
        const sx = w / Math.max(1e-4, rw), sy = h / Math.max(1e-4, rh);
        c.translate(x, y);
        c.scale(sx, sy);
        c.translate(-rx, -ry);
        assetOrPaint(c, rw, rh, api);
      } else if (assetOrPaint && (assetOrPaint.naturalWidth || assetOrPaint.width)) {
        const aw = assetOrPaint.naturalWidth ?? assetOrPaint.width;
        const ah = assetOrPaint.naturalHeight ?? assetOrPaint.height;
        const isNorm = normalized || (region && region.w <= 1 && region.h <= 1 && region.x <= 1 && region.y <= 1);
        const sx = (region?.x ?? 0) * (isNorm ? aw : 1);
        const sy = (region?.y ?? 0) * (isNorm ? ah : 1);
        const sw = (region?.w ?? (isNorm ? 1 : aw)) * (isNorm ? aw : 1);
        const sh = (region?.h ?? (isNorm ? 1 : ah)) * (isNorm ? ah : 1);
        c.imageSmoothingEnabled = true;
        c.imageSmoothingQuality = "high";
        c.drawImage(assetOrPaint, sx, sy, sw, sh, x, y, w, h);
      }
      c.restore();

      if (draft) {
        c.save();
        c.strokeStyle = "#8E9AA6";
        c.lineWidth = 1.5;
        c.setLineDash([4, 5]);
        c.strokeRect(x, y, w, h);
        c.fillStyle = accent;
        for (const X of [x, x + w]) for (const Y of [y, y + h]) c.fillRect(X - 5, Y - 5, 10, 10);
        c.restore();
      }
      return dest;
    }

    // Named-slot cross-shot shared-element relay helper (thin wrapper over OilVideo.slotRelay).
    function relay(slots, fromKey, toKey, t, opts = {}, paint) {
      if (typeof opts === "function") {
        paint = opts;
        opts = {};
      }
      const pose = OilVideo.slotRelay(slots, fromKey, toKey, t, opts);
      if (opts.key || opts.hero) {
        entity(
          opts.key ?? `relay/${fromKey}->${toKey}`,
          opts.hero ? "hero" : (opts.role ?? "surface"),
          pose.x,
          pose.y,
          pose.w,
          pose.h,
          { hero: !!opts.hero, ...opts },
        );
      }
      if (typeof paint === "function") {
        return transitLayer(() => {
          c.save();
          try {
            if (pose.alpha < 1) c.globalAlpha *= pose.alpha;
            if (pose.rotation) {
              c.translate(pose.cx, pose.cy);
              c.rotate(pose.rotation);
              c.translate(-pose.cx, -pose.cy);
            }
            return paint(api, pose, c);
          } finally {
            c.restore();
          }
        });
      }
      return pose;
    }

    const api = {
      viewport,
      area: Object.freeze({ ...area }),
      light: lightRig,
      entity,
      hero,
      checkBounds,
      backdrop,
      surface,
      type,
      odometer,
      form,
      atoms,
      blueprint,
      pixelMorph,
      pixelDissolve,
      pixelScan,
      detail,
      image,
      duotone: duotoneAsset,
      untangle,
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
      relay,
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
  function mount({ tl, draw, accent, background, ink, darkSurface, onAccent, world, overlay, finish, light, style = "cyan", ratio = "16:9", fps = 60, assets = [], bgm, bpm, maxTaps }) {
    const params = new URLSearchParams(location.search);
    const [W, H] = OilVideo.ratios[params.get("ratio") || ratio];
    const canvas = document.querySelector("canvas");
    canvas.width = W;
    canvas.height = H;
    const finishForcedOff = params.get("finish") === "off" || params.get("finish") === "0";
    const resolvedStyle = normalizeStyle(style);
    const finishConfig = OilVideo.finish
      ? OilVideo.finish.normalize(finish, resolvedStyle, finishForcedOff)
      : null;
    window.finishConfig = finishConfig ? OilVideo.finish.summary(finishConfig) : null;
    const paramMaxTaps = Number(params.get("maxTaps"));
    const resolvedMaxTaps = Number.isFinite(maxTaps) && maxTaps >= 1
      ? Math.round(maxTaps)
      : Number.isFinite(paramMaxTaps) && paramMaxTaps >= 1
        ? Math.round(paramMaxTaps)
        : undefined;
    const render = OilVideo.camera(
      canvas,
      W,
      H,
      params.has("flat"),
      background,
      finishConfig,
      resolvedMaxTaps != null ? { maxTaps: resolvedMaxTaps } : undefined,
    );
    window.renderMode = render.mode;
    const screen = overlay && new OffscreenCanvas(W, H).getContext("2d");
    // Fit a fixed design space when an export overrides the aspect ratio.
    const fitHeight = W >= H && tl.wideHeight ? tl.wideHeight : tl.height;
    const scale = Math.min(W / tl.width, H / fitHeight);
    const dx = (W - tl.width * scale) / 2,
      dy = (H - tl.height * scale) / 2;
    const viewport = Object.freeze({ x: -dx / scale, y: -dy / scale, w: W / scale, h: H / scale });
    const rate = Number(params.get("fps")) || fps;
    const plan = OilVideo.continuity.compile({ fps: rate, loop: tl.loop,
      frames: Math.ceil(rate * tl.duration - 1e-7), bridges: tl.bridges.map(b => {
        if (b.kind === "cut" && b._cutAt != null) {
          const { _cutAt, ...rest } = b;
          return { ...rest, atFrame: Math.max(1, Math.round(_cutAt * rate)) };
        }
        return { ...b, pre: b.pre * rate / fps || 8, post: b.post * rate / fps || 10 };
      }) });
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
      const wash = tl.at(time).washes.find((w) => {
        if ((w.reverse ? w.u : 1 - w.u) <= 0.02) return true;
        return OilVideo.washGrid?.(w.u, W, H, w.color ?? accent ?? "#00C4FF", w)?.coverage >= 0.999;
      });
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
        const studioStats = center ? { W, H, scale, shortSide: Math.min(W, H), hero: null, smallChars: 0, containers: 0 } : null;
        const s = stage(c, accent, center && warnings && {
          width: tl.width, height: tl.height, warn: message => warnings.add(message),
        }, tl.width, tl.height, state.rings, sample, view, {
          world, ink, background, darkSurface, onAccent, light, pose, studioStats,
        });
        s.entity("plate", "surface", 0, 0, tl.width, tl.height, { contentKey: "paper" });
        state.frameIndex = Math.round(t * rate);
        state.frameRate = rate;
        draw(s, time, state, c, tl.width, tl.height);
        if (center && studioStats) {
          window.frameStudio = {
            t: time,
            hero: studioStats.hero,
            smallChars: studioStats.smallChars,
            unregisteredContainer: studioStats.containers > 0 && !studioStats.hero,
          };
        }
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
    stage, contrastInk, worldSpace, duotone, normalizeStyle,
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
