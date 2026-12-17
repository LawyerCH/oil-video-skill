(() => {
  const { lerp, ease, coverCrop, contrastInk } = OilVideo;
  const { sin, cos, PI, abs, min, max, sqrt, hypot, floor, ceil, round, exp } = Math;
  const clamp = (x, lo = 0, hi = 1) => max(lo, min(hi, x));

  // Deterministic 32-bit integer hash for procedural paper fibers, film grain
  // and triangular anti-banding dither. Pure function of coordinates and seed.
  function hashInt(x, y, seed = 0) {
    let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed | 0, 2246822519)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h = h ^ (h >>> 16);
    return (h >>> 0) / 4294967296;
  }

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
    paper: "#f8f3ea", warm: "#ebb98e", cool: "#b4aedd", card: "#fffdf8",
    ink: "#1f1b24", line: "#3b30422e", accent: "#6754ee", shadow: "#2d1f3a36",
    rim: ["#b8a3ff", "#96dffa", "#fffcec", "#ffbf94", "#ffacce"],
    glows: null,
    lightDir: [-0.62, -0.78],
    fiber: 0.085,
    beam: 0.14,
    serif: 'Georgia, "Songti SC", "STSong", serif',
    sans: '"PingFang SC", "HarmonyOS Sans SC", "Helvetica Neue", sans-serif',
    promptBg: "#fffffff5",
    promptText: "#201e27",
  };

  function checkHex(color, name = "color") {
    if (typeof color !== "string" || !/^#[0-9a-f]{6}$/i.test(color))
      throw Error("prism " + name + " requires 6-digit #RRGGBB hex: " + color);
    return color;
  }

  function normDir(dir) {
    const lx = dir?.[0] ?? -0.62, ly = dir?.[1] ?? -0.78;
    const len = hypot(lx, ly) || 1;
    return [lx / len, ly / len];
  }

  // Cached procedural cotton-paper fiber + subtle pulp tooth tile (256x256).
  // Calibrated for multiply compositing on bright paper stock so fibers remain
  // crisp and tactile even on #f6f0e4 cream paper (unlike overlay near white).
  const paperTileCache = new Map();
  function getPaperTile(seed = 17) {
    if (paperTileCache.has(seed)) return paperTileCache.get(seed);
    const size = 256;
    const tile = new OffscreenCanvas(size, size);
    const ctx = tile.getContext("2d", { willReadFrequently: true });
    const img = ctx.createImageData(size, size);
    const data = img.data;
    // Fine cotton tooth + directional embossed paper micro-relief
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const n1 = hashInt(x, y, seed);
        const n2 = hashInt(x >> 1, y >> 1, seed + 101);
        const n3 = hashInt((x + 1) & 255, y, seed) - hashInt((x - 1) & 255, y, seed);
        const n4 = hashInt(x, (y + 1) & 255, seed) - hashInt(x, (y - 1) & 255, seed);
        const tooth = (n1 - 0.5) * 34 + (n2 - 0.5) * 26 + (n3 * 0.62 + n4 * 0.78) * 18;
        const v = clamp(round(234 + tooth), 160, 255);
        const idx = (y * size + x) * 4;
        data[idx] = clamp(v + 3, 160, 255);
        data[idx + 1] = v;
        data[idx + 2] = clamp(v - 6, 150, 255);
        data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    // Woven cotton fibers (wrapped at tile boundaries for seamless repeat)
    ctx.lineCap = "round";
    for (let i = 0; i < 420; i++) {
      const fx = hashInt(i, 1, seed + 31) * size;
      const fy = hashInt(i, 2, seed + 31) * size;
      const ang = (hashInt(i, 3, seed + 31) - 0.5) * PI;
      const len = 6 + hashInt(i, 4, seed + 31) * 18;
      const light = hashInt(i, 5, seed + 31) > 0.55;
      ctx.strokeStyle = light ? "rgba(255,253,248,0.45)" : "rgba(148,132,114,0.34)";
      ctx.lineWidth = 0.65 + hashInt(i, 6, seed + 31) * 0.85;
      const dx = cos(ang) * len, dy = sin(ang) * len;
      for (const ox of [-size, 0, size]) {
        for (const oy of [-size, 0, size]) {
          if (fx + ox + abs(dx) < 0 || fx + ox - abs(dx) > size) continue;
          if (fy + oy + abs(dy) < 0 || fy + oy - abs(dy) > size) continue;
          ctx.beginPath();
          ctx.moveTo(fx + ox, fy + oy);
          ctx.lineTo(fx + ox + dx, fy + oy + dy);
          ctx.stroke();
        }
      }
    }
    // Subtle natural cotton pulp specks
    for (let i = 0; i < 56; i++) {
      const px = hashInt(i, 9, seed + 73) * size;
      const py = hashInt(i, 10, seed + 73) * size;
      const pr = 0.55 + hashInt(i, 11, seed + 73) * 1.0;
      ctx.fillStyle = "rgba(130,108,88,0.36)";
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, 2 * PI);
      ctx.fill();
    }
    if (paperTileCache.size >= 8) paperTileCache.clear();
    paperTileCache.set(seed, tile);
    return tile;
  }

  // Deterministic triangular-PDF film grain & anti-banding dither tiles.
  const FINISH_TILE_COUNT = 16;
  let finishTilePool = null;
  function getFinishTiles() {
    if (finishTilePool) return finishTilePool;
    const size = 256;
    finishTilePool = Array.from({ length: FINISH_TILE_COUNT }, (_, idx) => {
      const tile = new OffscreenCanvas(size, size);
      const ctx = tile.getContext("2d", { willReadFrequently: true });
      const img = ctx.createImageData(size, size);
      const d = img.data;
      const seedA = 911 + idx * 131;
      const seedB = 4729 + idx * 257;
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          // Exact triangular distribution on [-1, 1] from two uniform hashes
          const tri = hashInt(x, y, seedA) - hashInt(x, y, seedB);
          const v = clamp(round(128 + tri * 118), 0, 255);
          const k = (y * size + x) * 4;
          d[k] = v;
          d[k + 1] = v;
          d[k + 2] = v;
          d[k + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
      return tile;
    });
    return finishTilePool;
  }

  function finish(c, w, h, opts = {}) {
    if (opts === false || opts.enabled === false) return;
    const {
      frame = 0,
      grain = 0.028,
      dither = 1,
      vignette = 0.075,
      warmth = 0.02,
    } = opts;
    c.save();
    try {
      // Gentle tonal warmth & studio paper edge falloff
      if (vignette > 0) {
        const cx = w * 0.5, cy = h * 0.5;
        const inner = Math.min(w, h) * 0.36;
        const outer = hypot(w, h) * 0.62;
        const vg = c.createRadialGradient(cx, cy, inner, cx, cy, outer);
        vg.addColorStop(0, "rgba(28,22,34,0)");
        vg.addColorStop(0.68, "rgba(28,22,34," + (vignette * 0.32).toFixed(4) + ")");
        vg.addColorStop(1, "rgba(24,18,30," + clamp(vignette).toFixed(4) + ")");
        c.globalCompositeOperation = "multiply";
        c.fillStyle = vg;
        c.fillRect(0, 0, w, h);
      }
      if (warmth > 0) {
        c.globalCompositeOperation = "soft-light";
        c.globalAlpha *= clamp(warmth);
        c.fillStyle = "#ffe8cc";
        c.fillRect(0, 0, w, h);
        c.globalAlpha = 1;
      }
      // Deterministic frame-indexed film micro-grain + triangular dither.
      // Overlay naturally peaks at midtones and converges to 0 at pure black/white.
      const totalNoise = clamp(grain + (dither ? 0.008 * clamp(dither) : 0), 0, 0.25);
      if (totalNoise > 0) {
        const f = Math.round(Number.isFinite(frame) ? frame : 0);
        const tiles = getFinishTiles();
        const tile = tiles[((f % FINISH_TILE_COUNT) + FINISH_TILE_COUNT) % FINISH_TILE_COUNT];
        const ox = Math.floor(hashInt(f, 17, 503) * 256);
        const oy = Math.floor(hashInt(f, 53, 887) * 256);
        const pat = c.createPattern(tile, "repeat");
        c.globalCompositeOperation = "overlay";
        c.globalAlpha *= totalNoise;
        c.translate(-ox, -oy);
        c.fillStyle = pat;
        c.fillRect(ox, oy, w + 256, h + 256);
      }
    } finally {
      c.restore();
    }
  }

  function studio(c, w, h, theme = {}, opts = {}) {
    const themeObj = typeof theme === "string" ? { paper: theme } : (theme ?? {});
    const pal = { ...defaults, ...themeObj };
    const t = opts.t ?? themeObj.t ?? 0;
    const [lx, ly] = normDir(opts.lightDir ?? pal.lightDir);
    const fiber = opts.paperTexture === false ? 0 : (opts.fiber ?? pal.fiber);
    const beamAmt = opts.beam ?? pal.beam;
    const seed = opts.seed ?? themeObj.seed ?? 17;

    c.save();
    try {
      c.fillStyle = pal.paper;
      c.fillRect(0, 0, w, h);

      // Uneven directional raking illumination across physical cotton stock
      const diag = hypot(w, h) * 0.56;
      const cx = w * 0.5, cy = h * 0.5;
      const rake = c.createLinearGradient(
        cx + lx * diag, cy + ly * diag,
        cx - lx * diag, cy - ly * diag,
      );
      rake.addColorStop(0, "rgba(255,252,245,0.22)");
      rake.addColorStop(0.45, "rgba(255,250,242,0.03)");
      rake.addColorStop(1, "rgba(44,32,52,0.09)");
      c.fillStyle = rake;
      c.fillRect(0, 0, w, h);

      // Breathing & drifting studio diffused pastel light glows (signature Prism warmth)
      const glows = pal.glows ?? [[.14, .84, pal.warm], [.86, .16, pal.cool]];
      glows.forEach(([gx, gy, tint], idx) => {
        checkHex(tint, "glow tint");
        const driftX = t ? 0.038 * sin(t * (0.43 + idx * 0.19) + idx * 2.1) : 0;
        const driftY = t ? 0.032 * cos(t * (0.37 + idx * 0.13) + idx * 1.4) : 0;
        const breath = t ? 1 + 0.085 * sin(t * (0.61 + idx * 0.17) + idx * 1.7) : 1;
        const px = (gx + driftX) * w;
        const py = (gy + driftY) * h;
        const radius = min(w, h) * (0.98 + 0.06 * (idx % 2)) * breath;
        const g = c.createRadialGradient(px, py, 0, px, py, radius);
        g.addColorStop(0, tint + "82");
        g.addColorStop(0.52, tint + "30");
        g.addColorStop(1, tint + "00");
        c.fillStyle = g;
        c.fillRect(0, 0, w, h);
      });

      // Directional angled studio window light beam
      if (beamAmt > 0) {
        const angle = Math.atan2(-ly, -lx);
        const sweep = 0.08 * sin(t * 0.52 + 0.6);
        c.save();
        c.translate(w * (0.38 + sweep), h * 0.44);
        c.rotate(angle);
        const bw = hypot(w, h) * 0.42;
        const bh = hypot(w, h) * 1.4;
        const bg = c.createLinearGradient(0, -bw, 0, bw);
        bg.addColorStop(0, "rgba(255,251,242,0)");
        bg.addColorStop(0.32, "rgba(255,250,238," + (beamAmt * 0.55).toFixed(4) + ")");
        bg.addColorStop(0.5, "rgba(255,253,248," + clamp(beamAmt).toFixed(4) + ")");
        bg.addColorStop(0.72, "rgba(255,244,228," + (beamAmt * 0.42).toFixed(4) + ")");
        bg.addColorStop(1, "rgba(255,251,242,0)");
        c.fillStyle = bg;
        c.fillRect(-bh * 0.5, -bw, bh, bw * 2);
        c.restore();
      }

      // Procedural cotton-paper fiber texture (multiply keeps fibers legible on bright paper stock)
      if (fiber > 0) {
        const pat = c.createPattern(getPaperTile(seed), "repeat");
        c.globalCompositeOperation = "multiply";
        c.globalAlpha *= clamp(fiber * 4.5, 0, 0.58);
        c.fillStyle = pat;
        c.fillRect(0, 0, w, h);
      }
    } finally {
      c.restore();
    }
  }

  function rounded(c, x, y, w, h, radius, color) {
    c.fillStyle = color;
    c.beginPath();
    c.roundRect(x, y, w, h, radius);
    c.fill();
  }

  // Dual-layer physical shadow: crisp tight contact shadow + soft directional cast shadow.
  function drawPaperShadow(c, x, y, w, h, radius, {
    elevation = 1,
    lightDir = defaults.lightDir,
    shadow = defaults.shadow,
    fill = defaults.card,
  } = {}) {
    const [lx, ly] = normDir(lightDir);
    const e = max(0, elevation);
    if (e > 0) {
      c.save();
      // Layer 1: wide soft ambient cast shadow along light vector
      c.shadowColor = shadow;
      c.shadowBlur = 34 * e;
      c.shadowOffsetX = -lx * 18 * e;
      c.shadowOffsetY = -ly * 24 * e;
      rounded(c, x, y, w, h, radius, fill);
      // Layer 2: tight crisp contact shadow anchoring the sheet to the paper
      c.shadowColor = "rgba(28,20,38," + clamp(0.16 + 0.06 * min(e, 1.5), 0, 0.3).toFixed(3) + ")";
      c.shadowBlur = 5 + 4 * e;
      c.shadowOffsetX = -lx * 3.5 * e;
      c.shadowOffsetY = -ly * 4.5 * e;
      rounded(c, x, y, w, h, radius, fill);
      c.restore();
    } else {
      rounded(c, x, y, w, h, radius, fill);
    }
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
    // Subtle top frosted glass highlight across the spectral prompt pill
    const sheen = c.createLinearGradient(x, y + inset, x, y + h * 0.56);
    sheen.addColorStop(0, "rgba(255,255,255,0.52)");
    sheen.addColorStop(1, "rgba(255,255,255,0)");
    rounded(c, x + inset, y + inset, w - 2 * inset, (h - 2 * inset) * 0.52, h / 2, sheen);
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

  // Real optical glass body primitive: bar prism, cylindrical lens, crystal sphere.
  // Refracts underlying canvas pixels with RGB chromatic dispersion, Fresnel rim
  // highlights and colored caustics projected onto the paper beneath.
  let opticBuffer = null;
  let opticReadBuffer = null;
  function getOpticBuffer(w, h) {
    if (!opticBuffer || opticBuffer.width !== w || opticBuffer.height !== h) {
      opticBuffer = new OffscreenCanvas(w, h);
    }
    return opticBuffer;
  }
  function getOpticReadBuffer(w, h) {
    if (!opticReadBuffer || opticReadBuffer.width !== w || opticReadBuffer.height !== h) {
      opticReadBuffer = new OffscreenCanvas(w, h);
    }
    return opticReadBuffer;
  }

  function sampleBilinear(data, w, h, fx, fy, ch) {
    const cx = clamp(fx, 0, w - 1.001);
    const cy = clamp(fy, 0, h - 1.001);
    const x0 = cx | 0, y0 = cy | 0;
    const tx = cx - x0, ty = cy - y0;
    const x1 = min(w - 1, x0 + 1), y1 = min(h - 1, y0 + 1);
    const i00 = (y0 * w + x0) * 4 + ch;
    const i10 = (y0 * w + x1) * 4 + ch;
    const i01 = (y1 * w + x0) * 4 + ch;
    const i11 = (y1 * w + x1) * 4 + ch;
    const top = data[i00] + (data[i10] - data[i00]) * tx;
    const bot = data[i01] + (data[i11] - data[i01]) * tx;
    return top + (bot - top) * ty;
  }

  function drawCaustics(c, shape, cx, cy, halfW, halfH, angle, lightDir, caustics, dispersion) {
    if (!(caustics > 0)) return;
    const [lx, ly] = normDir(lightDir);
    const cast = min(halfW, halfH) * 0.42 + 18;
    const ox = -lx * cast, oy = -ly * cast;
    const dispShift = (6 + 18 * dispersion);
    c.save();
    try {
      c.translate(cx + ox, cy + oy);
      c.rotate(angle);
      // Soft refractive glass mass shadow (darker perimeter, bright focused core)
      c.globalCompositeOperation = "multiply";
      const shR = max(halfW, halfH) * 1.12;
      const sg = c.createRadialGradient(0, 0, min(halfW, halfH) * 0.25, 0, 0, shR);
      sg.addColorStop(0, "rgba(38,28,48," + (0.04 * caustics).toFixed(3) + ")");
      sg.addColorStop(0.62, "rgba(38,28,48," + (0.16 * caustics).toFixed(3) + ")");
      sg.addColorStop(1, "rgba(38,28,48,0)");
      c.fillStyle = sg;
      if (shape === "sphere") {
        c.beginPath();
        c.arc(0, 0, shR, 0, 2 * PI);
        c.fill();
      } else {
        c.beginPath();
        c.roundRect(-halfW * 1.08, -halfH * 1.05, halfW * 2.16, halfH * 2.1, min(halfW, halfH) * 0.35);
        c.fill();
      }

      // Focused spectral caustic ribbons projected onto the paper (softly feathered capsule/disc)
      c.globalCompositeOperation = "screen";
      const bands = [
        [-dispShift, "rgba(255,156,104," + (0.34 * caustics).toFixed(3) + ")"],
        [0, "rgba(255,250,234," + (0.36 * caustics).toFixed(3) + ")"],
        [dispShift * 0.72, "rgba(104,226,255," + (0.36 * caustics).toFixed(3) + ")"],
        [dispShift * 1.38, "rgba(164,132,255," + (0.30 * caustics).toFixed(3) + ")"],
      ];
      for (const [shift, col] of bands) {
        if (shape === "sphere") {
          const r = halfW * 0.68;
          const cg = c.createRadialGradient(shift * 0.7, shift * 0.35, 0, shift * 0.4, shift * 0.2, r);
          cg.addColorStop(0, col);
          cg.addColorStop(0.52, col.replace(/[\d.]+\)$/, (0.14 * caustics).toFixed(3) + ")"));
          cg.addColorStop(1, "rgba(255,255,255,0)");
          c.fillStyle = cg;
          c.beginPath();
          c.arc(shift * 0.4, shift * 0.2, r, 0, 2 * PI);
          c.fill();
        } else {
          // Elliptical radial caustic glow so top/bottom taper organically with no hard rect edges
          const rw = halfW * (shape === "bar" ? 0.62 : 0.78);
          const rh = halfH * 0.92;
          c.save();
          c.translate(shift, 0);
          c.scale(rw, rh);
          const cg = c.createRadialGradient(0, 0, 0, 0, 0, 1);
          cg.addColorStop(0, col);
          cg.addColorStop(0.55, col.replace(/[\d.]+\)$/, (0.16 * caustics).toFixed(3) + ")"));
          cg.addColorStop(1, "rgba(255,255,255,0)");
          c.fillStyle = cg;
          c.fillRect(-1, -1, 2, 2);
          c.restore();
        }
      }
    } finally {
      c.restore();
    }
  }

  function optic(c, opts = {}) {
    const shape = opts.shape ?? "bar";
    if (!["bar", "lens", "sphere"].includes(shape))
      throw RangeError("prism.optic shape must be bar, lens, or sphere: " + shape);
    const r = opts.r ?? (min(opts.w ?? 240, opts.h ?? 240) / 2);
    const w = shape === "sphere" ? r * 2 : (opts.w ?? 240);
    const h = shape === "sphere" ? r * 2 : (opts.h ?? 640);
    const cx = shape === "sphere"
      ? (opts.cx ?? opts.x ?? 0)
      : (opts.cx ?? ((opts.x ?? 0) + w / 2));
    const cy = shape === "sphere"
      ? (opts.cy ?? opts.y ?? 0)
      : (opts.cy ?? ((opts.y ?? 0) + h / 2));
    if (![cx, cy, w, h].every(Number.isFinite) || w <= 2 || h <= 2)
      throw RangeError("invalid prism.optic geometry");

    const angle = opts.angle ?? 0;
    const refract = opts.refract ?? (shape === "sphere" ? 34 : shape === "lens" ? 28 : 24);
    const dispersion = clamp(opts.dispersion ?? 0.38, 0, 1.5);
    const fresnelAmt = clamp(opts.fresnel ?? 0.85, 0, 1.5);
    const caustics = clamp(opts.caustics ?? 0.72, 0, 1.5);
    const bevel = clamp(opts.bevel ?? 0.24, 0.05, 0.45);
    const opacity = clamp(opts.opacity ?? 1, 0, 1);
    const cornerR = opts.radius ?? (shape === "bar" ? min(w, h) * 0.07 : min(w, h) * 0.42);
    const lightDir = normDir(opts.lightDir ?? defaults.lightDir);
    if (opacity <= 0) return;

    const halfW = w * 0.5, halfH = h * 0.5;
    // 1. Sample clean underlying canvas pixels BEFORE casting caustics so the
    //    glass refraction never re-samples and blows out its own caustic glow.
    const canvas = c.canvas;
    const cw = canvas?.width ?? 0, ch = canvas?.height ?? 0;
    if (!(cw > 0 && ch > 0)) return;
    const baseM = c.getTransform();
    const localM = new DOMMatrix()
      .translate(cx, cy)
      .rotate((angle * 180) / PI);
    const fullM = baseM.multiply(localM);
    const invM = fullM.inverse();

    const corners = [
      [-halfW, -halfH], [halfW, -halfH], [halfW, halfH], [-halfW, halfH],
    ].map(([px, py]) => fullM.transformPoint({ x: px, y: py }));
    const minX = max(0, floor(min(...corners.map(p => p.x)) - 2));
    const minY = max(0, floor(min(...corners.map(p => p.y)) - 2));
    const maxX = min(cw, ceil(max(...corners.map(p => p.x)) + 2));
    const maxY = min(ch, ceil(max(...corners.map(p => p.y)) + 2));
    const boxW = maxX - minX, boxH = maxY - minY;
    if (boxW <= 1 || boxH <= 1) return;

    const scalePx = hypot(fullM.a, fullM.b);
    const effRefract = refract * scalePx;
    const pad = ceil(effRefract * (1 + dispersion * 0.75) + 4);
    const rx0 = max(0, minX - pad), ry0 = max(0, minY - pad);
    const rx1 = min(cw, maxX + pad), ry1 = min(ch, maxY + pad);
    const rw = rx1 - rx0, rh = ry1 - ry0;
    // Read via a dedicated willReadFrequently scratch surface so Chromium never
    // demotes the main canvas backing store from GPU to CPU mid-render.
    const readBuf = getOpticReadBuffer(rw, rh);
    const readCtx = readBuf.getContext("2d", { willReadFrequently: true });
    readCtx.clearRect(0, 0, rw, rh);
    readCtx.drawImage(canvas, rx0, ry0, rw, rh, 0, 0, rw, rh);
    const srcImg = readCtx.getImageData(0, 0, rw, rh);
    const srcData = srcImg.data;

    // 2. Project colored caustics & glass shadow onto the paper beneath the glass
    drawCaustics(c, shape, cx, cy, halfW, halfH, angle, lightDir, caustics * opacity, dispersion);

    // Auto-bound working resolution so full-screen optics stay snappy while razor-sharp
    const maxPixels = opts.maxPixels ?? 440000;
    const resScale = boxW * boxH > maxPixels ? sqrt(maxPixels / (boxW * boxH)) : 1;
    const gw = max(2, round(boxW * resScale));
    const gh = max(2, round(boxH * resScale));
    const outCanvas = getOpticBuffer(gw, gh);
    const outCtx = outCanvas.getContext("2d", { willReadFrequently: true });
    const outImg = outCtx.createImageData(gw, gh);
    const out = outImg.data;

    // Affine mapping from output pixel (gx, gy) -> local glass coords (lx, ly)
    const stepX = boxW / gw, stepY = boxH / gh;
    const offX = minX - rx0, offY = minY - ry0;
    const [ldx, ldy] = lightDir;
    const axisX = fullM.a / (scalePx || 1), axisY = fullM.b / (scalePx || 1);
    const perpX = fullM.c / (scalePx || 1), perpY = fullM.d / (scalePx || 1);
    const radClamped = min(cornerR, halfW, halfH);
    const rbx = halfW - radClamped, rby = halfH - radClamped;
    const aaWidth = 1.6 / (scalePx || 1);

    for (let gy = 0; gy < gh; gy++) {
      const sy = minY + (gy + 0.5) * stepY;
      const srcBaseY = offY + (gy + 0.5) * stepY;
      for (let gx = 0; gx < gw; gx++) {
        const sx = minX + (gx + 0.5) * stepX;
        const lx = invM.a * sx + invM.c * sy + invM.e;
        const ly = invM.b * sx + invM.d * sy + invM.f;

        // Signed distance to glass silhouette for anti-aliased boundary
        let sdf;
        if (shape === "sphere") {
          sdf = hypot(lx, ly) - halfW;
        } else {
          const qx = abs(lx) - rbx;
          const qy = abs(ly) - rby;
          sdf = hypot(max(qx, 0), max(qy, 0)) + min(max(qx, qy), 0) - radClamped;
        }
        if (sdf > aaWidth) continue;
        const alpha = clamp(0.5 - sdf / (2 * aaWidth), 0, 1) * opacity;
        if (alpha <= 0.002) continue;

        const u = clamp(lx / halfW, -1, 1);
        const v = clamp(ly / halfH, -1, 1);
        let nx = 0, ny = 0, nz = 1, prismFacet = 0;

        if (shape === "sphere") {
          const r2 = min(0.985, u * u + v * v);
          nx = u;
          ny = v;
          nz = sqrt(max(0.04, 1 - r2));
          prismFacet = r2;
        } else if (shape === "lens") {
          nx = u * 0.88;
          ny = v * 0.24;
          const mag2 = min(0.96, nx * nx + ny * ny);
          nz = sqrt(max(0.06, 1 - mag2));
          prismFacet = min(1, abs(u) * 1.05);
        } else {
          // Crystal prism bar: beveled side facets + gentle curved crown
          const au = abs(u), av = abs(v);
          const facetStart = 1 - bevel;
          let slopeU = u * 0.28;
          if (au > facetStart) {
            const fu = (au - facetStart) / bevel;
            slopeU += Math.sign(u) * (0.34 + 0.56 * fu * fu);
            prismFacet = max(prismFacet, 0.35 + 0.65 * fu);
          } else {
            prismFacet = 0.14 + 0.2 * au * au;
          }
          let slopeV = v * 0.12;
          if (av > 0.86) {
            const fv = (av - 0.86) / 0.14;
            slopeV += Math.sign(v) * 0.42 * fv;
            prismFacet = max(prismFacet, 0.3 * fv);
          }
          nx = clamp(slopeU, -0.95, 0.95);
          ny = clamp(slopeV, -0.95, 0.95);
          nz = sqrt(max(0.05, 1 - min(0.95, nx * nx + ny * ny)));
        }

        // Convert local refraction vector into backing-pixel displacement
        const shiftGain = shape === "sphere"
          ? -effRefract * (0.35 + 0.95 * (1 - nz))
          : -effRefract * (0.85 + 0.45 * prismFacet);
        const dx = (nx * axisX + ny * perpX) * shiftGain;
        const dy = (nx * axisY + ny * perpY) * shiftGain;
        const srcBaseX = offX + (gx + 0.5) * stepX;

        // Cauchy RGB chromatic dispersion: R bends least, B bends most
        const disp = dispersion * 0.52;
        let R = sampleBilinear(srcData, rw, rh, srcBaseX + dx * (1 - disp), srcBaseY + dy * (1 - disp), 0);
        let G = sampleBilinear(srcData, rw, rh, srcBaseX + dx, srcBaseY + dy, 1);
        let B = sampleBilinear(srcData, rw, rh, srcBaseX + dx * (1 + disp), srcBaseY + dy * (1 + disp), 2);

        // Spectral edge dispersion fringe along steep facets/rims
        const fresnel = 0.05 + 0.95 * ((1 - nz) ** 2.6);
        const fringe = prismFacet * dispersion * (0.32 + 0.68 * fresnel);
        if (fringe > 0.02) {
          const side = u >= 0 ? 1 : -1;
          R += fringe * (side > 0 ? 48 : 16);
          G += fringe * 24;
          B += fringe * (side < 0 ? 54 : 18);
        }

        // Studio specular & Fresnel rim reflection + subtle glass body clarity
        const ndotl = clamp(nx * (-ldx) + ny * (-ldy) + nz * 0.68, 0, 1);
        const spec = (ndotl ** 16) * fresnelAmt * 72 + fresnel * fresnelAmt * (26 + 44 * ndotl);
        const darkRim = (1 - ndotl) * fresnel * 34;
        // Subtle cool crystal tint so glass reads cleanly against warm cream paper
        R = clamp(R * 0.975 + spec * 0.98 - darkRim * 1.05, 0, 255);
        G = clamp(G * 0.992 + spec * 1.01 - darkRim * 0.96, 0, 255);
        B = clamp(B * 1.015 + spec * 1.06 - darkRim * 0.85, 0, 255);

        const oi = (gy * gw + gx) * 4;
        out[oi] = R;
        out[oi + 1] = G;
        out[oi + 2] = B;
        out[oi + 3] = round(255 * alpha);
      }
    }
    outCtx.putImageData(outImg, 0, 0);

    // Composite refracted glass buffer in raw pixel space
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.imageSmoothingEnabled = true;
    c.drawImage(outCanvas, 0, 0, gw, gh, minX, minY, boxW, boxH);
    c.restore();

    // 3. Crisp vector Fresnel bevel lines & studio specular streak in local space
    c.save();
    try {
      c.globalAlpha *= opacity;
      c.translate(cx, cy);
      c.rotate(angle);
      c.beginPath();
      if (shape === "sphere") c.arc(0, 0, halfW, 0, 2 * PI);
      else c.roundRect(-halfW, -halfH, w, h, radClamped);
      const rimGrad = c.createLinearGradient(-halfW * ldx, -halfH * ldy, halfW * ldx, halfH * ldy);
      rimGrad.addColorStop(0, "rgba(255,255,255," + (0.88 * fresnelAmt).toFixed(3) + ")");
      rimGrad.addColorStop(0.32, "rgba(182,235,255," + (0.48 * fresnelAmt).toFixed(3) + ")");
      rimGrad.addColorStop(0.68, "rgba(255,204,174," + (0.36 * fresnelAmt).toFixed(3) + ")");
      rimGrad.addColorStop(1, "rgba(38,28,56," + (0.34 * fresnelAmt).toFixed(3) + ")");
      c.strokeStyle = rimGrad;
      c.lineWidth = max(1.2, min(w, h) * 0.008);
      c.stroke();

      // Internal facet crease highlight for prism bar
      if (shape === "bar") {
        c.clip();
        const facetX = halfW * (1 - bevel);
        for (const side of [-1, 1]) {
          const fx = side * facetX;
          const fg = c.createLinearGradient(fx - 10, 0, fx + 10, 0);
          fg.addColorStop(0, "rgba(255,255,255,0)");
          fg.addColorStop(0.5, side < 0
            ? "rgba(255,255,255," + (0.52 * fresnelAmt).toFixed(3) + ")"
            : "rgba(148,225,255," + (0.38 * fresnelAmt).toFixed(3) + ")");
          fg.addColorStop(1, "rgba(255,255,255,0)");
          c.fillStyle = fg;
          c.fillRect(fx - 10, -halfH, 20, h);
        }
      } else if (shape === "sphere") {
        // Specular studio softbox catchlight inside crystal sphere
        c.clip();
        const sx = halfW * ldx * 0.45, sy = halfH * ldy * 0.45;
        const sg = c.createRadialGradient(sx, sy, 0, sx, sy, halfW * 0.42);
        sg.addColorStop(0, "rgba(255,255,255," + (0.68 * fresnelAmt).toFixed(3) + ")");
        sg.addColorStop(0.45, "rgba(225,244,255," + (0.18 * fresnelAmt).toFixed(3) + ")");
        sg.addColorStop(1, "rgba(255,255,255,0)");
        c.fillStyle = sg;
        c.fillRect(-halfW, -halfH, w, h);
      }
    } finally {
      c.restore();
    }
  }

  // Editorial camera with continuous micro-drift (never dead-still) and
  // velocity-continuous `through` keyframes. Pure function of t.
  function camera(t, keyframes = [], opts = {}) {
    const {
      micro = 1,
      driftZoom = 0.012,
      driftX = 0.004,
      driftY = 0.003,
      driftRot = 0.0022,
    } = opts;
    const base = { x: 0.5, y: 0.5, zoom: 1, rotation: 0 };
    if (!Array.isArray(keyframes) || !keyframes.length) {
      return applyMicro(base, t, micro, driftZoom, driftX, driftY, driftRot);
    }
    const keys = keyframes.map(k => ({
      t: k.t,
      x: k.x ?? 0.5,
      y: k.y ?? 0.5,
      zoom: k.zoom ?? 1,
      rotation: k.rotation ?? 0,
      through: !!k.through,
    }));
    let pose;
    if (t <= keys[0].t) pose = { ...keys[0] };
    else if (t >= keys.at(-1).t) pose = { ...keys.at(-1) };
    else {
      let i = 0;
      while (i < keys.length - 2 && t >= keys[i + 1].t) i++;
      const a = keys[i], b = keys[i + 1];
      const dt = max(1e-6, b.t - a.t);
      const u = clamp((t - a.t) / dt, 0, 1);
      const prev = keys[max(0, i - 1)];
      const next = keys[min(keys.length - 1, i + 2)];
      const interp = (field, logSpace = false) => {
        const va = logSpace ? Math.log(max(0.05, a[field])) : a[field];
        const vb = logSpace ? Math.log(max(0.05, b[field])) : b[field];
        const vp = logSpace ? Math.log(max(0.05, prev[field])) : prev[field];
        const vn = logSpace ? Math.log(max(0.05, next[field])) : next[field];
        let val;
        if (a.through || b.through) {
          // Cubic Hermite with continuous tangent at `through` waypoints
          const m0 = a.through && i > 0
            ? ((vb - vp) / max(1e-6, b.t - prev.t)) * dt
            : 0;
          const m1 = b.through && i + 1 < keys.length - 1
            ? ((vn - va) / max(1e-6, next.t - a.t)) * dt
            : 0;
          const u2 = u * u, u3 = u2 * u;
          val = (2 * u3 - 3 * u2 + 1) * va + (u3 - 2 * u2 + u) * m0
            + (-2 * u3 + 3 * u2) * vb + (u3 - u2) * m1;
        } else {
          const s = OilVideo.velocityCurve ? OilVideo.velocityCurve(u) : ease.smooth(u);
          val = lerp(va, vb, s);
        }
        return logSpace ? exp(val) : val;
      };
      pose = {
        x: interp("x"),
        y: interp("y"),
        zoom: interp("zoom", true),
        rotation: interp("rotation"),
      };
    }
    return applyMicro(pose, t, micro, driftZoom, driftX, driftY, driftRot);
  }

  function applyMicro(pose, t, micro, driftZoom, driftX, driftY, driftRot) {
    if (!micro) return { x: pose.x, y: pose.y, zoom: pose.zoom, rotation: pose.rotation };
    // Incommensurable frequencies + gentle breathing motion so holds never stall
    const mz = 1 + micro * driftZoom * (0.68 * sin(t * 1.13 + 0.3) + 0.32 * cos(t * 0.67 + 1.2));
    const mx = micro * driftX * (0.65 * sin(t * 0.83 + 0.8) + 0.35 * cos(t * 1.27 + 2.1));
    const my = micro * driftY * (0.6 * cos(t * 0.77 + 0.4) + 0.4 * sin(t * 1.09 + 1.5));
    const mr = micro * driftRot * sin(t * 0.61 + 0.5);
    return {
      x: pose.x + mx,
      y: pose.y + my,
      zoom: pose.zoom * mz,
      rotation: pose.rotation + mr,
    };
  }

  function applyCamera(c, w, h, cam, paint) {
    c.save();
    try {
      c.translate(w * 0.5, h * 0.5);
      if (cam.rotation) c.rotate(cam.rotation);
      c.scale(cam.zoom, cam.zoom);
      c.translate(-w * cam.x, -h * cam.y);
      return paint();
    } finally {
      c.restore();
    }
  }

  // Physical editorial paper sheet with directional dual-layer shadow and subtle fiber.
  function sheet(c, rect, opts = {}, slot) {
    const { x, y, w, h, radius = 4, rotation = 0 } = rect;
    const {
      theme,
      elevation = 1,
      lightDir,
      fiber = 0.06,
      zoom = 1,
      focus = [.5, .5],
      border = true,
    } = opts;
    const ui = context(c, theme);
    const dir = normDir(lightDir ?? ui.palette.lightDir);
    c.save();
    try {
      c.translate(x + w / 2, y + h / 2);
      if (rotation) c.rotate(rotation);
      c.translate(-w / 2, -h / 2);
      drawPaperShadow(c, 0, 0, w, h, radius, {
        elevation, lightDir: dir, shadow: ui.palette.shadow, fill: ui.palette.card,
      });
      c.save();
      c.beginPath();
      c.roundRect(0, 0, w, h, radius);
      c.clip();
      if (zoom !== 1) {
        c.translate((1 - zoom) * w * focus[0], (1 - zoom) * h * focus[1]);
        c.scale(zoom, zoom);
      }
      slot?.(ui, { x: 0, y: 0, w, h });
      if (fiber > 0) {
        const pat = c.createPattern(getPaperTile(29), "repeat");
        c.globalCompositeOperation = "overlay";
        c.globalAlpha *= clamp(fiber * 1.8, 0, 0.25);
        c.fillStyle = pat;
        c.fillRect(0, 0, w, h);
      }
      c.restore();
      if (border) {
        const [lx, ly] = dir;
        const rim = c.createLinearGradient(
          w * (0.5 + lx * 0.5), h * (0.5 + ly * 0.5),
          w * (0.5 - lx * 0.5), h * (0.5 - ly * 0.5),
        );
        rim.addColorStop(0, "rgba(255,255,255,0.82)");
        rim.addColorStop(0.55, "rgba(255,255,255,0.08)");
        rim.addColorStop(1, "rgba(40,30,52,0.16)");
        c.strokeStyle = rim;
        c.lineWidth = 1.4;
        c.beginPath();
        c.roundRect(0.7, 0.7, w - 1.4, h - 1.4, radius);
        c.stroke();
      }
    } finally {
      c.restore();
    }
  }

  // Physical paper motion: folding editorial leaf / accordion unfold under directional light.
  function fold(c, rect, u, opts = {}) {
    const { x, y, w, h, radius = 4 } = rect;
    const {
      axis = "vertical",
      panels = 2,
      theme,
      elevation = 1,
      slot,
      lightDir,
    } = opts;
    const open = OilVideo.velocityCurve ? OilVideo.velocityCurve(clamp(u)) : ease.smooth(clamp(u));
    const ui = context(c, theme);
    const n = max(2, Math.round(panels));
    const foldAngle = (1 - open) * (PI * 0.46);
    const squash = max(0.08, cos(foldAngle));
    const vertical = axis === "vertical";

    c.save();
    try {
      const effW = vertical ? w * squash : w;
      const effH = vertical ? h : h * squash;
      const ox = x + (w - effW) * 0.5;
      const oy = y + (h - effH) * 0.5;
      drawPaperShadow(c, ox, oy, effW, effH, radius, {
        elevation: elevation * (0.45 + 0.55 * open),
        lightDir: lightDir ?? ui.palette.lightDir,
        shadow: ui.palette.shadow,
        fill: ui.palette.card,
      });
      c.beginPath();
      c.roundRect(ox, oy, effW, effH, radius);
      c.clip();

      // Render content mapped onto the unfolding paper planes
      c.save();
      c.translate(ox, oy);
      c.scale(effW / w, effH / h);
      slot?.(ui, { x: 0, y: 0, w, h });
      c.restore();

      // Directional lighting facets & crease shadows that flatten out as open -> 1
      const creasePower = (1 - open) * 0.42;
      if (creasePower > 0.004) {
        for (let i = 0; i < n; i++) {
          const lit = i % 2 === 0;
          if (vertical) {
            const px = ox + (i * effW) / n, pw = effW / n;
            const g = c.createLinearGradient(px, oy, px + pw, oy);
            if (lit) {
              g.addColorStop(0, "rgba(255,253,248," + (creasePower * 0.48).toFixed(3) + ")");
              g.addColorStop(1, "rgba(38,26,48," + (creasePower * 0.18).toFixed(3) + ")");
            } else {
              g.addColorStop(0, "rgba(32,22,42," + (creasePower * 0.72).toFixed(3) + ")");
              g.addColorStop(1, "rgba(32,22,42," + (creasePower * 0.14).toFixed(3) + ")");
            }
            c.fillStyle = g;
            c.fillRect(px, oy, pw + 0.5, effH);
          } else {
            const py = oy + (i * effH) / n, ph = effH / n;
            const g = c.createLinearGradient(ox, py, ox, py + ph);
            if (lit) {
              g.addColorStop(0, "rgba(255,253,248," + (creasePower * 0.48).toFixed(3) + ")");
              g.addColorStop(1, "rgba(38,26,48," + (creasePower * 0.18).toFixed(3) + ")");
            } else {
              g.addColorStop(0, "rgba(32,22,42," + (creasePower * 0.72).toFixed(3) + ")");
              g.addColorStop(1, "rgba(32,22,42," + (creasePower * 0.14).toFixed(3) + ")");
            }
            c.fillStyle = g;
            c.fillRect(ox, py, effW, ph + 0.5);
          }
        }
      }
    } finally {
      c.restore();
    }
  }

  // Physical paper page-turn transition between two editorial plates or slots.
  function pageTurn(c, rect, u, opts = {}) {
    const { x, y, w, h, radius = 4 } = rect;
    const {
      from,
      to,
      direction = "left",
      theme,
      elevation = 1,
      paperBack = "#efe7d9",
    } = opts;
    const p = OilVideo.velocityCurve ? OilVideo.velocityCurve(clamp(u)) : ease.smooth(clamp(u));
    const ui = context(c, theme);
    const drawContent = (content) => {
      if (typeof content === "function") content(ui, { x: 0, y: 0, w, h });
      else if (content) cover(c, content, { x: 0, y: 0, w, h }, opts.focus ?? [.5, .5]);
    };

    c.save();
    try {
      drawPaperShadow(c, x, y, w, h, radius, {
        elevation, shadow: ui.palette.shadow, fill: ui.palette.card,
      });
      c.beginPath();
      c.roundRect(x, y, w, h, radius);
      c.clip();
      c.translate(x, y);

      // Underlying destination page
      drawContent(to);

      // Turning leaf from right-to-left (or left-to-right)
      if (p < 0.999) {
        const foldX = direction === "left" ? w * (1 - p) : w * p;
        // Dynamic cast shadow thrown by the turning leaf onto the destination page
        const shW = max(12, w * 0.24 * sin(PI * p));
        const shG = direction === "left"
          ? c.createLinearGradient(foldX, 0, foldX + shW, 0)
          : c.createLinearGradient(foldX, 0, foldX - shW, 0);
        shG.addColorStop(0, "rgba(28,20,38," + (0.34 * sin(PI * p)).toFixed(3) + ")");
        shG.addColorStop(1, "rgba(28,20,38,0)");
        c.fillStyle = shG;
        c.fillRect(direction === "left" ? foldX : foldX - shW, 0, shW, h);

        // Remaining visible face of `from`
        c.save();
        c.beginPath();
        if (direction === "left") c.rect(0, 0, foldX, h);
        else c.rect(foldX, 0, w - foldX, h);
        c.clip();
        c.fillStyle = ui.palette.card;
        c.fillRect(0, 0, w, h);
        drawContent(from);
        c.restore();

        // Curled backside lip catching studio light
        const curlW = min(w * 0.28, w * 0.32 * sin(PI * p));
        if (curlW > 1) {
          const cx0 = direction === "left" ? max(0, foldX - curlW) : foldX;
          const cg = c.createLinearGradient(cx0, 0, cx0 + curlW, 0);
          if (direction === "left") {
            cg.addColorStop(0, "rgba(42,30,52,0.18)");
            cg.addColorStop(0.42, paperBack);
            cg.addColorStop(0.78, "#fffdf8");
            cg.addColorStop(1, "rgba(38,28,48,0.22)");
          } else {
            cg.addColorStop(0, "rgba(38,28,48,0.22)");
            cg.addColorStop(0.22, "#fffdf8");
            cg.addColorStop(0.58, paperBack);
            cg.addColorStop(1, "rgba(42,30,52,0.18)");
          }
          c.fillStyle = cg;
          c.fillRect(cx0, 0, curlW, h);
        }
      }
    } finally {
      c.restore();
    }
  }

  // Razor-edged editorial paper crop reveal with physical edge shadow.
  function cropReveal(c, rect, u, opts = {}) {
    const { x, y, w, h, radius = 0 } = rect;
    const { direction = "up", theme, slot, edgeShadow = 0.24 } = opts;
    const p = OilVideo.velocityCurve ? OilVideo.velocityCurve(clamp(u)) : ease.smooth(clamp(u));
    if (p <= 0.001) return;
    const ui = context(c, theme);
    let rx = x, ry = y, rw = w, rh = h;
    if (direction === "up") { ry = y + h * (1 - p); rh = h * p; }
    else if (direction === "down") { rh = h * p; }
    else if (direction === "left") { rx = x + w * (1 - p); rw = w * p; }
    else if (direction === "right") { rw = w * p; }
    else {
      rw = w * p; rh = h * p;
      rx = x + (w - rw) * 0.5; ry = y + (h - rh) * 0.5;
    }
    c.save();
    try {
      c.beginPath();
      c.roundRect(rx, ry, rw, rh, radius);
      c.clip();
      c.translate(x, y);
      slot?.(ui, { x: 0, y: 0, w, h });
      if (p < 0.99 && edgeShadow > 0) {
        const band = max(8, min(w, h) * 0.08 * (1 - p));
        let g;
        if (direction === "up") g = c.createLinearGradient(0, (1 - p) * h, 0, (1 - p) * h + band);
        else if (direction === "down") g = c.createLinearGradient(0, p * h, 0, p * h - band);
        else if (direction === "left") g = c.createLinearGradient((1 - p) * w, 0, (1 - p) * w + band, 0);
        else g = c.createLinearGradient(p * w, 0, p * w - band, 0);
        g.addColorStop(0, "rgba(24,18,32," + (edgeShadow * (1 - p)).toFixed(3) + ")");
        g.addColorStop(1, "rgba(24,18,32,0)");
        c.fillStyle = g;
        c.fillRect(0, 0, w, h);
      }
    } finally {
      c.restore();
    }
  }

  // Editorial display serif headline with masked vertical rise and tracking settle.
  function headline(c, {
    text, x, y, size, color, weight = 600, align = "left", maxWidth,
    progress = 1, tracking = 0, lineHeight = 1.08, theme, mask = true,
  }) {
    const pal = { ...defaults, ...theme };
    const lines = String(text).split("\n");
    const fill = color ?? pal.ink;
    const p = clamp(progress);
    c.save();
    try {
      c.textAlign = align;
      c.textBaseline = "alphabetic";
      c.font = weight + " " + size + "px " + pal.serif;
      c.fillStyle = fill;
      lines.forEach((line, idx) => {
        const lu = OilVideo.velocityCurve
          ? OilVideo.velocityCurve(clamp((p - idx * 0.14) / max(0.15, 1 - (lines.length - 1) * 0.14)))
          : ease.smooth(clamp((p - idx * 0.14) / max(0.15, 1 - (lines.length - 1) * 0.14)));
        if (lu <= 0.002) return;
        const baseY = y + idx * size * lineHeight;
        const rise = (1 - lu) * size * 0.65;
        c.save();
        c.globalAlpha *= ease.smooth(lu * 2.2);
        if ("letterSpacing" in c) {
          c.letterSpacing = (tracking + (1 - lu) * size * 0.05).toFixed(2) + "px";
        }
        if (mask) {
          c.beginPath();
          c.rect(-1e5, baseY - size * 1.05, 2e5, size * 1.32);
          c.clip();
        }
        if (maxWidth != null && Number.isFinite(maxWidth)) c.fillText(line, x, baseY + rise, maxWidth);
        else c.fillText(line, x, baseY + rise);
        c.restore();
      });
    } finally {
      c.restore();
    }
  }

  // Full-bleed photography plate with editorial framing, gentle Ken Burns and subtle vignette.
  function bleedPhoto(c, image, rect, opts = {}) {
    const { x, y, w, h } = rect;
    const { focus = [.5, .5], zoom = 1, radius = 0, vignette = 0.14 } = opts;
    c.save();
    try {
      c.beginPath();
      c.roundRect(x, y, w, h, radius);
      c.clip();
      const zw = w * zoom, zh = h * zoom;
      const zx = x - (zw - w) * focus[0];
      const zy = y - (zh - h) * focus[1];
      cover(c, image, { x: zx, y: zy, w: zw, h: zh }, focus);
      if (vignette > 0) {
        const g = c.createRadialGradient(
          x + w * 0.5, y + h * 0.5, min(w, h) * 0.25,
          x + w * 0.5, y + h * 0.5, hypot(w, h) * 0.6,
        );
        g.addColorStop(0, "rgba(18,14,22,0)");
        g.addColorStop(1, "rgba(18,14,22," + clamp(vignette).toFixed(3) + ")");
        c.fillStyle = g;
        c.fillRect(x, y, w, h);
      }
    } finally {
      c.restore();
    }
  }

  // Hairline editorial data curve illuminated by studio light (no clunky table card).
  function dataCurve(c, rect, values, u = 1, opts = {}) {
    if (!Array.isArray(values) || values.length < 2) return;
    const { x, y, w, h } = rect;
    const {
      theme,
      color,
      strokeWidth = 3,
      grid = true,
      fillGlow = true,
      peakLabel,
    } = opts;
    const pal = { ...defaults, ...theme };
    const accent = color ?? pal.accent;
    const progress = clamp(u);
    const minV = opts.min ?? Math.min(...values);
    const maxV = opts.max ?? Math.max(...values);
    const span = max(1e-6, maxV - minV);
    const pts = values.map((v, i) => [
      x + (i / (values.length - 1)) * w,
      y + h - ((v - minV) / span) * h,
    ]);

    c.save();
    try {
      if (grid) {
        c.strokeStyle = pal.line;
        c.lineWidth = 1;
        for (let r = 0; r <= 3; r++) {
          const gy = y + (r / 3) * h;
          c.beginPath();
          c.moveTo(x, gy);
          c.lineTo(x + w, gy);
          c.stroke();
        }
      }
      const totalSeg = pts.length - 1;
      const head = progress * totalSeg;
      const lastFull = floor(head);
      const frac = head - lastFull;
      if (head <= 0) return;

      const tipX = lastFull >= totalSeg ? pts[totalSeg][0] : lerp(pts[lastFull][0], pts[lastFull + 1][0], frac);
      const tipY = lastFull >= totalSeg ? pts[totalSeg][1] : lerp(pts[lastFull][1], pts[lastFull + 1][1], frac);

      const tracePath = () => {
        c.beginPath();
        c.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i <= min(lastFull, totalSeg); i++) {
          const prev = pts[i - 1], curr = pts[i];
          const midX = (prev[0] + curr[0]) * 0.5;
          c.bezierCurveTo(midX, prev[1], midX, curr[1], curr[0], curr[1]);
        }
        if (lastFull < totalSeg && frac > 0) {
          c.lineTo(tipX, tipY);
        }
      };

      if (fillGlow) {
        tracePath();
        c.lineTo(tipX, y + h);
        c.lineTo(pts[0][0], y + h);
        c.closePath();
        const fg = c.createLinearGradient(0, y, 0, y + h);
        fg.addColorStop(0, accent + "30");
        fg.addColorStop(1, accent + "00");
        c.fillStyle = fg;
        c.fill();
      }

      // Soft light halo beneath curve
      tracePath();
      c.lineCap = "round";
      c.lineJoin = "round";
      c.strokeStyle = accent + "44";
      c.lineWidth = strokeWidth * 3.2;
      c.stroke();

      // Razor-crisp editorial hairline
      tracePath();
      c.strokeStyle = accent;
      c.lineWidth = strokeWidth;
      c.stroke();

      // Illuminated focus bead at drawing head
      const g = c.createRadialGradient(tipX, tipY, 0, tipX, tipY, strokeWidth * 6);
      g.addColorStop(0, accent + "dd");
      g.addColorStop(0.45, accent + "40");
      g.addColorStop(1, accent + "00");
      c.fillStyle = g;
      c.beginPath();
      c.arc(tipX, tipY, strokeWidth * 6, 0, 2 * PI);
      c.fill();
      c.fillStyle = pal.card;
      c.beginPath();
      c.arc(tipX, tipY, strokeWidth * 1.35, 0, 2 * PI);
      c.fill();
      c.strokeStyle = accent;
      c.lineWidth = max(1.5, strokeWidth * 0.7);
      c.stroke();

      if (peakLabel && progress > 0.72) {
        let peakIdx = 0;
        for (let i = 1; i < values.length; i++) if (values[i] > values[peakIdx]) peakIdx = i;
        const [px, py] = pts[peakIdx];
        const la = ease.smooth((progress - 0.72) / 0.22);
        c.globalAlpha *= la;
        c.font = '600 ' + max(20, Math.round(h * 0.14)) + 'px ' + pal.serif;
        c.fillStyle = pal.ink;
        c.textAlign = peakIdx > values.length * 0.65 ? "right" : "left";
        c.fillText(peakLabel, px + (peakIdx > values.length * 0.65 ? -14 : 14), py - 14);
      }
    } finally {
      c.restore();
    }
  }

  // Optical chromatic dispersion spectrum for spectral wavefront crest
  const colors = [
    [139, 92, 246],
    [79, 141, 253],
    [47, 211, 195],
    [255, 184, 107],
    [255, 111, 163],
  ];
  function ribbon(v, k) {
    const t = clamp(v) * 3.9999,
      i = floor(t);
    return lerp(colors[i][k], colors[i + 1][k], t - i);
  }
  function field(x, y, seed) {
    return (
      0.5 +
      0.25 * sin(8 * x + 3 * y + seed) +
      0.15 * cos(11 * y - 3.2 * x + seed) +
      0.1 * sin(23 * x + 11 * y)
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
    // Low-res optical buffer shares the target's crop, in its own pixel coordinates.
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
    const { x, y, w, h, radius = .05 * min(w, h), rotation = 0 } = rect;
    const { theme, shadow = .09 * min(w, h), zoom = 1, focus = [.5, .5] } = opts;
    const ui = context(c, theme);
    c.save();
    try {
      c.translate(x + w / 2, y + h / 2);
      c.rotate(rotation);
      c.translate(-w / 2, -h / 2);
      if (shadow) {
        drawPaperShadow(c, 0, 0, w, h, radius, {
          elevation: shadow / max(1, 0.09 * min(w, h)),
          lightDir: ui.palette.lightDir,
          shadow: ui.palette.shadow,
          fill: ui.palette.card,
        });
      } else {
        rounded(c, 0, 0, w, h, radius, ui.palette.card);
      }
      c.beginPath();
      c.roundRect(0, 0, w, h, radius);
      c.clip();
      c.translate((1 - zoom) * w * focus[0], (1 - zoom) * h * focus[1]);
      c.scale(zoom, zoom);
      slot(ui, { x: 0, y: 0, w, h });
    } finally {
      c.restore();
    }
  }

  function rotatedBounds(rect, rot) {
    const ca = abs(cos(rot)), sa = abs(sin(rot));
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
      const sx = m ? hypot(m.a, m.b) : 1;
      canvasW = sx > 0 ? c.canvas.width / sx : c.canvas.width;
    }
    const baseRot = rect.rotation ?? 0;
    let effSpread = spread;
    let effAngle = angle;
    if (clampMargin !== false && canvasW > 0 && rect.w > 0 && spread > 0 && slots.length > 1) {
      const margin = max(0, Number(clampMargin) || 0) * canvasW;
      const rightEdge = leftEdge + canvasW;
      const cx = rect.x + rect.w / 2;
      const fitSpread = (ang) => {
        let limit = spread;
        for (const side of [-1, 1]) {
          const rot = baseRot + ang * side;
          const halfW = (rect.w * abs(cos(rot)) + rect.h * abs(sin(rot))) / 2;
          const avail = side < 0 ? cx - (leftEdge + margin) - halfW : (rightEdge - margin) - halfW - cx;
          limit = min(limit, max(0, avail / rect.w));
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
      .sort((a, b) => abs(b.side) - abs(a.side));
    order.forEach(({ slot, side }, index) => {
      const open = OilVideo.velocityCurve(OilVideo.stagger(u, index, order.length, lag));
      const offset = open * side;
      const front = index === order.length - 1;
      if (!front && !open) return;
      const cardRect = {
        ...rect,
        x: rect.x + rect.w * effSpread * offset,
        y: rect.y + rect.h * .1 * abs(offset),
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
    const canvas = new OffscreenCanvas(round(w), round(h));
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

  // Rewritten optical spectral transition: refracts image pixels across the
  // travelling luminance-bent wavefront and separates RGB channels with a crisp
  // prismatic caustic crest (optional transition, no longer a flat gradient wipe).
  function spectral(a, b, opts = {}) {
    const { seed = 47, focus = [.5, .5], refract = 14, dispersion = 0.042 } = opts;
    const [source, target] = plates(a, b, opts);
    const slider = compare(source, target, opts);
    const { naturalWidth, naturalHeight } = dimensions(target);
    const w = 420, h = max(1, round(w * naturalHeight / naturalWidth));
    const srcBuf = new OffscreenCanvas(w, h).getContext("2d", { willReadFrequently: true });
    const dstBuf = new OffscreenCanvas(w, h).getContext("2d", { willReadFrequently: true });
    const band = new OffscreenCanvas(w, h).getContext("2d", { willReadFrequently: true });
    const mask = new OffscreenCanvas(w, h).getContext("2d", { willReadFrequently: true });
    const layer = new OffscreenCanvas(naturalWidth, naturalHeight).getContext("2d", { willReadFrequently: true });

    srcBuf.drawImage(source, 0, 0, w, h);
    dstBuf.drawImage(target, 0, 0, w, h);
    const srcPx = srcBuf.getImageData(0, 0, w, h).data;
    const dstPx = dstBuf.getImageData(0, 0, w, h).data;
    const outBand = band.createImageData(w, h);
    const matte = mask.createImageData(w, h);
    const distance = new Float32Array(w * h);
    const lumaField = new Float32Array(w * h);
    const gradX = new Float32Array(w * h);
    const gradY = new Float32Array(w * h);

    for (let n = 0; n < distance.length; n++) {
      const i = n * 4, x = (n % w) / w, y = floor(n / w) / h;
      const luma = (.2126 * dstPx[i] + .7152 * dstPx[i + 1] + .0722 * dstPx[i + 2]) / 255;
      lumaField[n] = luma;
      distance[n] = .44 * x + .32 * y + .15 * (1 - luma) + .09 * field(x, y, seed);
    }
    for (let y = 0; y < h; y++) {
      const ym = max(0, y - 1), yp = min(h - 1, y + 1);
      for (let x = 0; x < w; x++) {
        const xm = max(0, x - 1), xp = min(w - 1, x + 1);
        const n = y * w + x;
        const gx = (distance[y * w + xp] - distance[y * w + xm]) * 0.5;
        const gy = (distance[yp * w + x] - distance[ym * w + x]) * 0.5;
        const mag = hypot(gx, gy) || 1;
        gradX[n] = gx / mag;
        gradY[n] = gy / mag;
      }
    }

    return function paint(c, rect, u, split = 0) {
      if (u >= 1) return slider(c, rect, split);
      cover(c, source, rect, focus);
      if (u <= 0) return;
      const out = outBand.data;
      const matteData = matte.data;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const n = y * w + x;
          const i = n * 4;
          const d = 1.34 * u - .17 - distance[n];
          // Crisp destination reveal mask
          matteData[i + 3] = round(255 * ease.smooth(.5 + d / .085));
          const env = exp(-((d / .095) ** 2));
          if (env < 0.015) {
            out[i + 3] = 0;
            continue;
          }
          // Optical refraction displacement along wavefront normal
          const slope = (-d / .095) * env;
          const baseShift = slope * refract;
          const nx = gradX[n], ny = gradY[n];
          const luma = lumaField[n];

          // Per-channel Cauchy RGB chromatic dispersion across the wavefront
          const offsets = [
            [d + dispersion, baseShift * 0.72, 0],
            [d, baseShift, 1],
            [d - dispersion, baseShift * 1.28, 2],
          ];
          const crest = exp(-((d / .082) ** 2));
          for (let ch = 0; ch < 3; ch++) {
            const [dc, shift, k] = offsets[ch];
            const sx = clamp(round(x + nx * shift), 0, w - 1);
            const sy = clamp(round(y + ny * shift), 0, h - 1);
            const si = (sy * w + sx) * 4 + k;
            const mixVal = ease.smooth(.5 + dc / .075);
            const refracted = lerp(srcPx[si], dstPx[si], mixVal);
            // Crisp luminous prismatic caustic crest along wavefront core
            const spectralTint = ribbon(.54 * distance[n] + .34 * luma + .12 * (ch * 0.35), k);
            const caustic = crest * (0.68 * spectralTint + 0.24 * (140 + luma * 95));
            out[i + k] = clamp(round(refracted * (1 - 0.45 * crest) + caustic), 0, 255);
          }
          out[i + 3] = round(248 * ease.smooth(clamp(env * 1.45, 0, 1)));
        }
      }
      mask.putImageData(matte, 0, 0);
      band.putImageData(outBand, 0, 0);
      layer.reset();
      layer.drawImage(target, 0, 0);
      layer.globalCompositeOperation = "destination-in";
      layer.drawImage(mask.canvas, 0, 0, layer.canvas.width, layer.canvas.height);
      cover(c, layer.canvas, rect, focus, target);
      cover(c, band.canvas, rect, focus, target);
    };
  }

  // Wrap OilVideo.mount so Prism films automatically get terminal deterministic
  // film grain & triangular anti-banding dither via mount({ finish }) and ?finish=off.
  if (typeof OilVideo.mount === "function" && !OilVideo.mount._prismFinishWrapped) {
    const baseMount = OilVideo.mount;
    const wrappedMount = function mountWithPrismFinish(config = {}) {
      const params = typeof location !== "undefined" ? new URLSearchParams(location.search) : new URLSearchParams();
      const finishOff = params.get("finish") === "off" || config.finish === false;
      const finishCfg = finishOff
        ? { enabled: false, grain: 0, dither: 0, vignette: 0, warmth: 0 }
        : {
            enabled: true,
            grain: 0.024,
            dither: 1,
            vignette: 0.07,
            warmth: 0.018,
            ...(typeof config.finish === "object" && config.finish ? config.finish : {}),
          };
      if (typeof window !== "undefined") window.prismFinish = finishCfg;
      const userDraw = config.draw;
      return baseMount({
        ...config,
        draw(s, t, state, c, w, h) {
          userDraw?.(s, t, state, c, w, h);
          if (finishCfg.enabled) {
            const frame = state?.frameIndex ?? round(t * (state?.frameRate ?? 60));
            finish(c, w ?? config.tl?.width ?? c.canvas.width, h ?? config.tl?.height ?? c.canvas.height, {
              ...finishCfg,
              frame,
            });
          }
        },
      });
    };
    wrappedMount._prismFinishWrapped = true;
    OilVideo.mount = wrappedMount;
  }

  OilVideo.prism = {
    load,
    studio,
    finish,
    optic,
    camera,
    applyCamera,
    sheet,
    fold,
    pageTurn,
    cropReveal,
    headline,
    bleedPhoto,
    dataCurve,
    prompt,
    slotSurface,
    cardSlot,
    cardFan,
    compare,
    spectral,
  };
})();
