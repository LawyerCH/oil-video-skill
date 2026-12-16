(() => {
  const { clamp, lerp, ease, coverCrop, contrastInk } = OilVideo;

  // Decode before preparing the low-resolution colour field. Keep full-size
  // originals for both ends of the transition and the comparison slider.
  async function load(files) {
    return Object.fromEntries(await Promise.all(Object.entries(files).map(async ([id, path]) => {
      const image = new Image();
      image.src = path;
      try {
        await image.decode();
      } catch (cause) {
        throw Error("cannot decode image: " + id + " (" + path + ")", { cause });
      }
      return [id, image];
    })));
  }

  const defaults = {
    paper: "#faf6ee", warm: "#eab88e", cool: "#b2afde", card: "#fffcf8",
    ink: "#292536", line: "#41344c30", accent: "#6754ee", shadow: "#38275e38",
    rim: ["#b8a3ff", "#96dffa", "#fffcec", "#ffbf94", "#ffacce"],
    glows: null,
    serif: 'Georgia, "Songti SC", serif',
    sans: '"PingFang SC", "HarmonyOS Sans SC", sans-serif',
    promptBg: "#fffffff5",
    promptText: "#201e27",
  };

  function checkHex(color, name = "color") {
    if (typeof color !== "string" || !/^#[0-9a-f]{6}$/i.test(color))
      throw Error("prism " + name + " requires 6-digit #RRGGBB hex: " + color);
    return color;
  }

  function studio(c, w, h, theme = {}) {
    const pal = { ...defaults, ...(typeof theme === "string" ? { paper: theme } : theme) };
    c.fillStyle = pal.paper;
    c.fillRect(0, 0, w, h);
    const glows = pal.glows ?? [[.12, .85, pal.warm], [.88, .15, pal.cool]];
    for (const [x, y, tint] of glows) {
      checkHex(tint, "glow tint");
      const g = c.createRadialGradient(x * w, y * h, 0, x * w, y * h, Math.min(w, h));
      g.addColorStop(0, tint + "88");
      g.addColorStop(1, tint + "00");
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    }
  }

  function rounded(c, x, y, w, h, radius, color) {
    c.fillStyle = color;
    c.beginPath();
    c.roundRect(x, y, w, h, radius);
    c.fill();
  }

  function wrapLines(c, text, maxWidth) {
    const chars = Array.from(text);
    const lines = [];
    let current = "";
    for (const ch of chars) {
      if (current && c.measureText(current + ch).width > maxWidth) {
        lines.push(current);
        current = ch;
      } else {
        current += ch;
      }
    }
    if (current || !lines.length) lines.push(current);
    return lines;
  }

  // Keep the full line measured even when only a prefix is visible.
  function prompt(c, { x, y, w, h, label, count, press = 0, accent, theme = {},
    rim: customRim, promptBg, promptText, sans }) {
    const pal = { ...defaults, ...theme };
    const btnAccent = checkHex(accent ?? pal.accent, "accent");
    const rimColors = customRim ?? pal.rim;
    if (!Array.isArray(rimColors) || rimColors.length < 2)
      throw Error("prism rim requires at least 2 colors");
    const bg = promptBg ?? pal.promptBg;
    const textColor = promptText ?? pal.promptText;
    const fontSans = sans ?? pal.sans;
    c.save();
    const rim = c.createLinearGradient(x, y, x + w, y + h);
    rimColors.forEach((color, i) => rim.addColorStop(i / (rimColors.length - 1), color));
    c.shadowColor = pal.shadow;
    c.shadowBlur = h * .36;
    c.shadowOffsetY = h * .12;
    rounded(c, x, y, w, h, h / 2, rim);
    c.shadowColor = "transparent";
    const inset = h * .035;
    rounded(c, x + inset, y + inset, w - 2 * inset, h - 2 * inset, h / 2, bg);
    const button = x + w - h / 2, cy = y + h / 2;
    const radius = h * (.38 - .07 * clamp(press));
    rounded(c, button - radius, cy - radius, radius * 2, radius * 2, radius, btnAccent);
    c.strokeStyle = contrastInk(btnAccent);
    c.lineCap = c.lineJoin = "round";
    c.lineWidth = .095 * radius;
    c.beginPath();
    c.moveTo(button, cy + radius * .44);
    c.lineTo(button, cy - radius * .44);
    c.moveTo(button - radius * .37, cy - radius * .04);
    c.lineTo(button, cy - radius * .44);
    c.lineTo(button + radius * .37, cy - radius * .04);
    c.stroke();
    c.translate(x + h * .4, cy);
    const baseSize = h * .37;
    c.font = "500 " + baseSize + "px " + fontSans;
    c.textBaseline = "middle";
    const available = Math.max(1, w - h * 1.7);
    const rawScale = Math.min(1, available / (c.measureText(label).width || 1));
    const scale = Math.max(0.55, rawScale);
    const chars = Array.from(label);
    const visibleCount = count == null ? chars.length : Math.max(0, Math.min(chars.length, count));
    const text = chars.slice(0, visibleCount).join("");
    c.fillStyle = textColor;
    if (rawScale >= 0.55) {
      c.scale(scale, scale);
      c.fillText(text, 0, 0);
      if (text !== label) rounded(c, c.measureText(text).width + 5, -.22 * h, 4, .44 * h, 2, btnAccent);
    } else {
      const size = baseSize * scale;
      c.font = "500 " + size + "px " + fontSans;
      const lines = wrapLines(c, text, available);
      const shown = lines.slice(0, 2);
      if (lines.length > 2) {
        let last = shown[1];
        while (last.length > 1 && c.measureText(last + "…").width > available)
          last = Array.from(last).slice(0, -1).join("");
        shown[1] = last + "…";
      }
      const lh = size * 1.18;
      shown.forEach((line, idx) => {
        const ly = (idx - (shown.length - 1) / 2) * lh;
        c.fillText(line, 0, ly, available);
      });
      if (text !== label && lines.length <= 2) {
        const lastIdx = shown.length - 1;
        const lastY = (lastIdx - (shown.length - 1) / 2) * lh;
        const caretX = Math.min(available - 4, c.measureText(shown[lastIdx]).width + 4);
        rounded(c, caretX, lastY - size * .55, Math.max(2, 3 * scale), size * 1.1, 2, btnAccent);
      }
    }
    c.restore();
  }

  // Adapted from Prism optics. Luminance bends the leading edge. Only the
  // travelling band is false colour, so fine detail never changes resolution.
  const colors = [
    [139, 92, 246],
    [79, 141, 253],
    [47, 211, 195],
    [255, 184, 107],
    [255, 111, 163],
  ];
  function ribbon(v, k) {
    const t = clamp(v) * 3.9999,
      i = Math.floor(t);
    return lerp(colors[i][k], colors[i + 1][k], t - i);
  }
  function field(x, y, seed) {
    return (
      0.5 +
      0.25 * Math.sin(8 * x + 3 * y + seed) +
      0.15 * Math.cos(11 * y - 3.2 * x + seed) +
      0.1 * Math.sin(23 * x + 11 * y)
    );
  }

  function dimensions(image) {
    return {
      naturalWidth: image.naturalWidth ?? image.width,
      naturalHeight: image.naturalHeight ?? image.height,
    };
  }

  function cover(c, image, rect, focus, original = image) {
    const { x, y, w, h } = rect;
    const size = dimensions(original);
    const [sx, sy, sw, sh] = coverCrop(size, w, h, ...focus);
    // The 420px band shares the target's crop, in its own pixel coordinates.
    const scaleX = image === original ? 1 : image.width / size.naturalWidth;
    const scaleY = image === original ? 1 : image.height / size.naturalHeight;
    c.drawImage(image, sx * scaleX, sy * scaleY, sw * scaleX, sh * scaleY, x, y, w, h);
  }

  function context(c, theme) {
    const palette = { ...defaults, ...theme };
    function text(label, x, y, size, color, family, opts) {
      const { weight, align = "left", maxWidth } = opts ?? {};
      c.save();
      c.textAlign = align;
      c.textBaseline = "alphabetic";
      c.font = (weight ? weight + " " : "") + size + "px " + family;
      c.fillStyle = color;
      if (maxWidth != null && Number.isFinite(maxWidth)) c.fillText(label, x, y, maxWidth);
      else c.fillText(label, x, y);
      c.restore();
    }
    function resolveArgs(colorOrOpts, maybeOpts) {
      if (colorOrOpts && typeof colorOrOpts === "object") return [palette.ink, colorOrOpts];
      return [colorOrOpts ?? palette.ink, maybeOpts];
    }
    const body = (label, x, y, size, color, opts) => {
      const [fill, o] = resolveArgs(color, opts);
      text(label, x, y, size, fill, palette.sans, o);
    };
    return {
      c, palette, body,
      title: (label, x, y, size, color, opts) => {
        const [fill, o] = resolveArgs(color, opts);
        text(label, x, y, size, fill, palette.serif, o);
      },
      rule(x, y, width, thickness = 1) {
        c.save();
        c.fillStyle = palette.line;
        c.fillRect(x, y, width, thickness);
        c.restore();
      },
      pill(label, x, y, size, color = palette.accent) {
        checkHex(color, "pill color");
        c.save();
        c.font = size + "px " + palette.sans;
        const width = c.measureText(label).width + size * 1.6;
        rounded(c, x, y, width, size * 1.9, size, color);
        body(label, x + size * .8, y + size * 1.3, size, contrastInk(color));
        c.restore();
        return width;
      },
      media(image, rect, focus = [.5, .5]) {
        c.save();
        try {
          c.beginPath();
          c.roundRect(rect.x, rect.y, rect.w, rect.h, rect.radius ?? 0);
          c.clip();
          cover(c, image, rect, focus);
        } finally {
          c.restore();
        }
      },
    };
  }

  function cardSlot(c, rect, opts, slot) {
    const { x, y, w, h, radius = .05 * Math.min(w, h), rotation = 0 } = rect;
    const { theme, shadow = .09 * Math.min(w, h), zoom = 1, focus = [.5, .5] } = opts;
    const ui = context(c, theme);
    c.save();
    try {
      c.translate(x + w / 2, y + h / 2);
      c.rotate(rotation);
      c.translate(-w / 2, -h / 2);
      c.shadowColor = shadow ? ui.palette.shadow : "transparent";
      c.shadowBlur = shadow;
      c.shadowOffsetY = shadow * .42;
      rounded(c, 0, 0, w, h, radius, ui.palette.card);
      c.shadowColor = "transparent";
      c.clip();
      c.translate((1 - zoom) * w * focus[0], (1 - zoom) * h * focus[1]);
      c.scale(zoom, zoom);
      slot(ui, { x: 0, y: 0, w, h });
    } finally {
      c.restore();
    }
  }

  function rotatedBounds(rect, rot) {
    const ca = Math.abs(Math.cos(rot)), sa = Math.abs(Math.sin(rot));
    const bw = rect.w * ca + rect.h * sa;
    const bh = rect.w * sa + rect.h * ca;
    const cx = rect.x + rect.w / 2, cy = rect.y + rect.h / 2;
    return { x: cx - bw / 2, y: cy - bh / 2, w: bw, h: bh };
  }

  // Outer cards leave the stack first. Keep the centre on top throughout.
  function cardFan(c, rect, slots, u, opts = {}) {
    const { spread = .76, angle = .13, lag = .25, clampMargin = .03, stage } = opts;
    const activeStage = stage ?? OilVideo._stageFor?.(c);
    const leftEdge = activeStage?.area?.x ?? 0;
    let canvasW = activeStage?.area?.w;
    if (!(canvasW > 0) && c?.canvas?.width > 0) {
      const m = c.getTransform?.();
      const sx = m ? Math.hypot(m.a, m.b) : 1;
      canvasW = sx > 0 ? c.canvas.width / sx : c.canvas.width;
    }
    const baseRot = rect.rotation ?? 0;
    let effSpread = spread;
    let effAngle = angle;
    if (clampMargin !== false && canvasW > 0 && rect.w > 0 && spread > 0 && slots.length > 1) {
      const margin = Math.max(0, Number(clampMargin) || 0) * canvasW;
      const rightEdge = leftEdge + canvasW;
      const cx = rect.x + rect.w / 2;
      const fitSpread = (ang) => {
        let limit = spread;
        for (const side of [-1, 1]) {
          const rot = baseRot + ang * side;
          const halfW = (rect.w * Math.abs(Math.cos(rot)) + rect.h * Math.abs(Math.sin(rot))) / 2;
          const avail = side < 0 ? cx - (leftEdge + margin) - halfW : (rightEdge - margin) - halfW - cx;
          limit = Math.min(limit, Math.max(0, avail / rect.w));
        }
        return limit;
      };
      effSpread = fitSpread(effAngle);
      if (effSpread < spread && angle !== 0) {
        effAngle = angle * (0.5 + 0.5 * (effSpread / spread));
        effSpread = fitSpread(effAngle);
      }
    }
    const middle = (slots.length - 1) / 2;
    const order = slots.map((slot, i) => ({ slot, side: (i - middle) / (middle || 1) }))
      .sort((a, b) => Math.abs(b.side) - Math.abs(a.side));
    order.forEach(({ slot, side }, index) => {
      const open = OilVideo.velocityCurve(OilVideo.stagger(u, index, order.length, lag));
      const offset = open * side;
      const front = index === order.length - 1;
      if (!front && !open) return;
      const cardRect = {
        ...rect,
        x: rect.x + rect.w * effSpread * offset,
        y: rect.y + rect.h * .1 * Math.abs(offset),
        rotation: baseRot + effAngle * offset,
      };
      if (activeStage?.checkBounds) {
        const box = rotatedBounds(cardRect, cardRect.rotation);
        activeStage.checkBounds(box.x, box.y, box.w, box.h,
          front ? "cardFan center card" : "cardFan side card " + index,
          { key: "cardFan/" + index, role: "card" });
      }
      c.save();
      if (!front) c.globalAlpha *= ease.smooth(open * 6);
      try {
        cardSlot(c, cardRect, opts, slot);
      } finally {
        c.restore();
      }
    });
  }

  // One immutable plate per slot. The painter reuses it for every seek.
  function slotSurface(w, h, drawSlot, theme) {
    if (![w, h].every(n => Number.isFinite(n) && n >= 1)) throw RangeError("invalid slot size");
    const canvas = new OffscreenCanvas(Math.round(w), Math.round(h));
    const c = canvas.getContext("2d", { willReadFrequently: true });
    const ui = context(c, theme);
    c.fillStyle = ui.palette.card;
    c.fillRect(0, 0, canvas.width, canvas.height);
    drawSlot(ui, { x: 0, y: 0, w: canvas.width, h: canvas.height });
    return canvas;
  }

  function plates(a, b, { w, h, theme }) {
    const reference = typeof b !== "function" ? b : typeof a !== "function" ? a : {};
    const { naturalWidth = 1200, naturalHeight = 800 } = dimensions(reference);
    return [a, b].map(value => typeof value === "function"
      ? slotSurface(w ?? naturalWidth, h ?? naturalHeight, value, theme) : value);
  }

  function compare(a, b, opts = {}) {
    const [source, target] = plates(a, b, opts);
    const focus = opts.focus ?? [.5, .5];
    return (c, rect, split) => {
      const { x, y, w, h } = rect;
      cover(c, target, rect, focus);
      if (split > 0) {
        c.save();
        c.beginPath();
        c.rect(x, y, w * clamp(split), h);
        c.clip();
        cover(c, source, rect, focus);
        c.restore();
      }
    };
  }

  function spectral(a, b, opts = {}) {
    const { seed = 47, focus = [.5, .5] } = opts;
    const [source, target] = plates(a, b, opts);
    const slider = compare(source, target, opts);
    const { naturalWidth, naturalHeight } = dimensions(target);
    const w = 420, h = Math.max(1, Math.round(w * naturalHeight / naturalWidth));
    const band = new OffscreenCanvas(w, h).getContext("2d", { willReadFrequently: true });
    const mask = new OffscreenCanvas(w, h).getContext("2d", { willReadFrequently: true });
    const layer = new OffscreenCanvas(naturalWidth, naturalHeight).getContext("2d", { willReadFrequently: true });
    band.drawImage(target, 0, 0, w, h);
    const tint = band.getImageData(0, 0, w, h), matte = mask.createImageData(w, h);
    const distance = new Float32Array(w * h);
    for (let n = 0; n < distance.length; n++) {
      const i = n * 4, x = n % w / w, y = Math.floor(n / w) / h;
      const luma = (.2126 * tint.data[i] + .7152 * tint.data[i + 1] + .0722 * tint.data[i + 2]) / 255;
      distance[n] = .44 * x + .32 * y + .15 * (1 - luma) + .09 * field(x, y, seed);
      for (let k = 0; k < 3; k++)
        tint.data[i + k] = ribbon(.59 * distance[n] + .41 * luma, k) * .82 + luma * 113 - 14;
    }
    return function paint(c, rect, u, split = 0) {
      if (u >= 1) return slider(c, rect, split);
      cover(c, source, rect, focus);
      if (u <= 0) return;
      for (let n = 0; n < distance.length; n++) {
        const d = 1.34 * u - .17 - distance[n];
        matte.data[n * 4 + 3] = 255 * ease.smooth(.5 + d / .12);
        tint.data[n * 4 + 3] = 240 * ease.smooth(1 - Math.abs(d) / .17);
      }
      mask.putImageData(matte, 0, 0);
      band.putImageData(tint, 0, 0);
      layer.reset();
      layer.drawImage(target, 0, 0);
      layer.globalCompositeOperation = "destination-in";
      layer.drawImage(mask.canvas, 0, 0, layer.canvas.width, layer.canvas.height);
      cover(c, layer.canvas, rect, focus, target);
      cover(c, band.canvas, rect, focus, target);
    };
  }

  OilVideo.prism = { load, studio, prompt, slotSurface, cardSlot, cardFan, compare, spectral };
})();
