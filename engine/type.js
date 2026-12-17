(() => {
  const O = (globalThis.OilVideo ??= {});

  const STACKS = Object.freeze({
    swiss: '"Helvetica Neue", "Inter", "HarmonyOS Sans SC", "PingFang SC", sans-serif',
    grotesk: '"Avenir Next", "Geist", "HarmonyOS Sans SC", "PingFang SC", sans-serif',
    editorial: '"Georgia", "Times New Roman", "Songti SC", "Noto Serif SC", serif',
    technical: '"SF Mono", "JetBrains Mono", "Menlo", "HarmonyOS Sans SC", monospace',
  });

  // Strictly three display-oriented tiers (no body-copy tier).
  const TIERS = Object.freeze({
    display: Object.freeze({ minRatio: 0.18, maxRatio: 0.45, defaultRatio: 0.24, defaultWeight: 680, defaultTracking: -0.04 }),
    headline: Object.freeze({ minRatio: 0.065, maxRatio: 0.16, defaultRatio: 0.092, defaultWeight: 580, defaultTracking: -0.02 }),
    caption: Object.freeze({ minRatio: 0.026, maxRatio: 0.055, defaultRatio: 0.036, defaultWeight: 520, defaultTracking: 0.04 }),
  });

  const CJK_RE = /[\u3000-\u303F\u3400-\u9FFF\uF900-\uFAFF\uFF00-\uFFEF]/;
  const LATIN_NUM_RE = /[A-Za-z0-9]/;
  const OPEN_PUNCT = new Set(["「", "『", "（", "《", "【", "“", "‘"]);
  const CLOSE_PUNCT = new Set(["」", "』", "）", "》", "】", "”", "’", "，", "。", "、", "：", "；", "！", "？"]);

  function resolveFont(font) {
    if (!font) return STACKS.swiss;
    return STACKS[font] ?? font;
  }

  function resolveSize(tier = "headline", shortSide = 1080, explicitSize) {
    const spec = TIERS[tier];
    if (!spec) throw RangeError("unknown type tier (expected display | headline | caption): " + tier);
    if (Number.isFinite(explicitSize) && explicitSize > 0) return explicitSize;
    return Math.round(shortSide * spec.defaultRatio);
  }

  // Parse [bracketed] highlight spans cleanly without losing grapheme order.
  function parseRuns(str, highlightMatch = null) {
    const raw = String(str ?? "");
    const runs = [];
    if (highlightMatch) {
      const target = String(highlightMatch);
      const idx = raw.indexOf(target);
      if (idx >= 0 && target.length) {
        if (idx > 0) runs.push({ text: raw.slice(0, idx), highlight: false });
        runs.push({ text: target, highlight: true });
        if (idx + target.length < raw.length) runs.push({ text: raw.slice(idx + target.length), highlight: false });
        return runs;
      }
    }
    for (const part of raw.split(/(\[[^\]]+\])/).filter(Boolean)) {
      if (part.startsWith("[") && part.endsWith("]")) {
        runs.push({ text: part.slice(1, -1), highlight: true });
      } else {
        runs.push({ text: part, highlight: false });
      }
    }
    return runs;
  }

  // Layout a single line into optical glyph slots with CJK/Latin alignment & punctuation squeeze.
  function layoutLine(ctx, str, {
    size = 96,
    weight = 600,
    font = STACKS.swiss,
    tracking = -0.02,
    unit = "char",
    highlight = null,
  } = {}) {
    const family = resolveFont(font);
    const runs = parseRuns(str, highlight);
    const seg = typeof Intl !== "undefined" && Intl.Segmenter
      ? new Intl.Segmenter("zh", { granularity: "grapheme" })
      : null;
    const splitChars = text => seg ? Array.from(seg.segment(text), s => s.segment) : [...text];

    ctx.save();
    ctx.font = `${Math.round(weight)} ${size}px ${family}`;

    const glyphs = [];
    let cursor = 0;
    let prevKind = null;
    const trackPx = tracking * size;

    for (const run of runs) {
      const items = unit === "word"
        ? run.text.split(/(\s+)/).filter(Boolean)
        : splitChars(run.text);
      for (const ch of items) {
        const isCjk = CJK_RE.test(ch);
        const isLatin = !isCjk && LATIN_NUM_RE.test(ch);
        const kind = isCjk ? "cjk" : isLatin ? "latin" : "other";
        // Optical thin space between adjacent CJK and Latin/digits.
        if (prevKind && ((prevKind === "cjk" && kind === "latin") || (prevKind === "latin" && kind === "cjk"))) {
          cursor += size * 0.14;
        }
        const rawW = ctx.measureText(ch).width;
        const leadTrim = OPEN_PUNCT.has(ch) ? rawW * 0.34 : 0;
        const trailTrim = CLOSE_PUNCT.has(ch) ? rawW * 0.34 : 0;
        const x = cursor - leadTrim;
        const advance = Math.max(2, rawW - leadTrim - trailTrim);
        // Subtle optical vertical lift on CJK glyphs when mixed with Latin caps.
        const opticalDy = isCjk ? -size * 0.032 : 0;
        glyphs.push({
          ch,
          x,
          advance,
          rawWidth: rawW,
          opticalDy,
          highlight: run.highlight,
          isCjk,
        });
        cursor += advance + trackPx;
        prevKind = kind;
      }
    }
    ctx.restore();
    const totalWidth = Math.max(0, glyphs.length ? cursor - trackPx : 0);
    return { glyphs, width: totalWidth, size, family };
  }

  function draw(ctx, {
    text = "",
    tier = "headline",
    x = 0,
    y = 0,
    u = 1,
    size,
    shortSide = 1080,
    color = "#070809",
    accent = "#00C4FF",
    onAccent = "#070809",
    align = "left",
    font = "swiss",
    weight,
    weightFrom,
    weightTo,
    tracking,
    trackingFrom,
    trackingTo,
    mode = "rise",
    unit = "char",
    stagger = 0.42,
    highlight = null,
    highlightStyle = "color",
    maxWidth = Infinity,
    lit = false,
    light = null,
    lineHeight = 1.08,
  } = {}) {
    const spec = TIERS[tier];
    if (!spec) throw RangeError("unknown type tier: " + tier);
    const px = resolveSize(tier, shortSide, size);
    const p = O.clamp ? O.clamp(u) : Math.max(0, Math.min(1, u));
    const snap = O.ease?.snap ?? (v => 1 - (1 - v) ** 3);
    const smooth = O.smoothstep ?? (v => v * v * (3 - 2 * v));

    const wStart = weightFrom ?? (mode === "weight" ? 280 : (weight ?? spec.defaultWeight));
    const wEnd = weightTo ?? (mode === "weight" ? 760 : (weight ?? spec.defaultWeight));
    const activeWeight = mode === "weight"
      ? wStart + (wEnd - wStart) * snap(p)
      : (weight ?? spec.defaultWeight);

    const tStart = trackingFrom ?? (mode === "track" ? 0.24 : (tracking ?? spec.defaultTracking));
    const tEnd = trackingTo ?? (tracking ?? spec.defaultTracking);
    const activeTracking = mode === "track"
      ? tStart + (tEnd - tStart) * snap(p)
      : (tracking ?? spec.defaultTracking);

    const lines = String(text).split("\n");
    const family = resolveFont(font);
    const layouts = lines.map(line =>
      layoutLine(ctx, line, {
        size: px,
        weight: activeWeight,
        font: family,
        tracking: activeTracking,
        unit,
        highlight,
      }),
    );

    const maxLineW = Math.max(0, ...layouts.map(l => l.width));
    const fitScale = Number.isFinite(maxWidth) && maxLineW > maxWidth && maxLineW > 0
      ? maxWidth / maxLineW
      : 1;
    const totalH = lines.length * px * lineHeight;
    const startY = y - ((lines.length - 1) * px * lineHeight) / 2;

    const totalGlyphs = Math.max(1, layouts.reduce((n, l) => n + l.glyphs.length, 0));
    let globalIdx = 0;

    ctx.save();
    ctx.font = `${Math.round(activeWeight)} ${px}px ${family}`;
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";

    if (lit && light?.dir) {
      const [lx, ly] = light.dir;
      ctx.shadowColor = "rgba(10,14,20,0.14)";
      ctx.shadowOffsetX = -lx * Math.max(2, px * 0.045);
      ctx.shadowOffsetY = -ly * Math.max(2, px * 0.045);
      ctx.shadowBlur = Math.max(4, px * 0.09);
    }

    for (const [lineIdx, lineLayout] of layouts.entries()) {
      const lineY = startY + lineIdx * px * lineHeight;
      const drawW = lineLayout.width * fitScale;
      const lineLeft = align === "center"
        ? x - drawW / 2
        : align === "right"
          ? x - drawW
          : x;

      ctx.save();
      ctx.translate(lineLeft, lineY);
      if (fitScale < 1) ctx.scale(fitScale, fitScale);

      for (const g of lineLayout.glyphs) {
        const idx = globalIdx++;
        const lag = totalGlyphs > 1 ? (stagger * idx) / (totalGlyphs - 1) : 0;
        const localU = Math.max(0, Math.min(1, (p - lag) / Math.max(0.05, 1 - stagger)));
        const k = snap(localU);
        if (k <= 0.001 && mode === "rise") continue;

        ctx.save();
        if (mode === "rise") {
          // Masked baseline rise: each glyph rises cleanly from below its baseline clip.
          ctx.beginPath();
          ctx.rect(g.x - px * 0.15, -px * 0.68, g.rawWidth + px * 0.3, px * 1.36);
          ctx.clip();
          ctx.globalAlpha *= smooth(localU * 1.8);
          ctx.translate(0, (1 - k) * px * 0.88);
        } else if (mode === "track" || mode === "weight") {
          ctx.globalAlpha *= smooth(p * 1.6);
        }

        if (g.highlight && highlightStyle === "bar") {
          const barU = smooth(Math.min(1, localU * 1.4));
          ctx.fillStyle = accent;
          ctx.fillRect(g.x - px * 0.05, -px * 0.56, (g.advance + px * 0.1) * barU, px * 1.12);
          ctx.fillStyle = onAccent;
        } else if (g.highlight) {
          ctx.fillStyle = accent;
        } else {
          ctx.fillStyle = color;
        }
        ctx.fillText(g.ch, g.x, g.opticalDy);
        ctx.restore();
      }
      ctx.restore();
    }
    ctx.restore();

    const boxW = Math.min(maxLineW, maxWidth);
    const boxLeft = align === "center" ? x - boxW / 2 : align === "right" ? x - boxW : x;
    return {
      x: boxLeft,
      y: y - totalH / 2,
      w: boxW,
      h: totalH,
      size: px * fitScale,
      chars: String(text).replace(/[\[\]\s]+/g, "").length,
    };
  }

  // Mechanical rolling-digit odometer (pure function of u in [0, 1]).
  function odometer(ctx, {
    from = 0,
    to = 100,
    u = 1,
    decimals = 0,
    prefix = "",
    suffix = "",
    x = 0,
    y = 0,
    tier = "display",
    size,
    shortSide = 1080,
    color = "#070809",
    accent = "#00C4FF",
    suffixColor,
    align = "center",
    font = "swiss",
    weight = 680,
  } = {}) {
    const px = resolveSize(tier, shortSide, size);
    const family = resolveFont(font);
    const p = O.clamp ? O.clamp(u) : Math.max(0, Math.min(1, u));
    const ease = O.ease?.snap ?? (v => 1 - (1 - v) ** 3);
    const val = from + (to - from) * ease(p);
    const formatted = val.toFixed(decimals);
    const targetStr = to.toFixed(decimals);
    const padded = formatted.padStart(targetStr.length, " ");

    ctx.save();
    ctx.font = `${Math.round(weight)} ${px}px ${family}`;
    ctx.textBaseline = "middle";
    ctx.textAlign = "center";

    const digitW = ctx.measureText("0").width * 1.02;
    const dotW = ctx.measureText(".").width;
    const prefixW = prefix ? ctx.measureText(prefix).width : 0;
    const suffixW = suffix ? ctx.measureText(suffix).width : 0;
    const bodyW = [...padded].reduce((acc, ch) => acc + (ch === "." || ch === "-" ? dotW : digitW), 0);
    const totalW = prefixW + bodyW + suffixW;
    let cx = align === "center" ? x - totalW / 2 : align === "right" ? x - totalW : x;

    if (prefix) {
      ctx.fillStyle = suffixColor ?? color;
      ctx.textAlign = "left";
      ctx.fillText(prefix, cx, y);
      cx += prefixW;
    }

    const absVal = Math.abs(val);
    const digits = [...padded];
    const dotIdx = digits.indexOf(".");
    const intDigits = dotIdx >= 0 ? dotIdx : digits.length;

    ctx.textAlign = "center";
    for (let i = 0; i < digits.length; i++) {
      const ch = digits[i];
      if (ch === "." || ch === "-" || ch === " ") {
        const w = ch === " " ? digitW : dotW;
        if (ch !== " ") {
          ctx.fillStyle = color;
          ctx.fillText(ch, cx + w / 2, y);
        }
        cx += w;
        continue;
      }
      // Compute continuous decimal place value for smooth mechanical roll.
      const place = dotIdx >= 0 && i > dotIdx ? -(i - dotIdx) : (intDigits - 1 - i);
      const scale = 10 ** place;
      const continuous = absVal / scale;
      const floored = Math.floor(continuous + 1e-9);
      const floorDigit = floored % 10;
      const nextDigit = (floorDigit + 1) % 10;
      const frac = Math.max(0, continuous - floored);
      // Roll higher places in lockstep only during the top 28% of the lowest displayed
      // digit's carry window so resting values ending in 8/9 (e.g. 18, 19) sit centered.
      const carryWindow = 0.28 * (10 ** -decimals) / scale;
      const carryStart = 1 - carryWindow;
      const roll = O.smoothstep
        ? O.smoothstep((frac - carryStart) / Math.max(1e-6, carryWindow))
        : Math.max(0, Math.min(1, (frac - carryStart) / Math.max(1e-6, carryWindow)));

      ctx.save();
      ctx.beginPath();
      ctx.rect(cx - 2, y - px * 0.56, digitW + 4, px * 1.12);
      ctx.clip();
      ctx.fillStyle = color;
      ctx.fillText(String(floorDigit), cx + digitW / 2, y - roll * px * 1.05);
      if (roll > 0.001) {
        ctx.fillText(String(nextDigit), cx + digitW / 2, y + (1 - roll) * px * 1.05);
      }
      ctx.restore();
      cx += digitW;
    }

    if (suffix) {
      ctx.fillStyle = suffixColor ?? accent;
      ctx.textAlign = "left";
      ctx.fillText(suffix, cx, y);
    }
    ctx.restore();

    const left = align === "center" ? x - totalW / 2 : align === "right" ? x - totalW : x;
    return {
      x: left,
      y: y - px * 0.56,
      w: totalW,
      h: px * 1.12,
      size: px,
      value: val,
      chars: (prefix + formatted + suffix).replace(/\s+/g, "").length,
    };
  }

  O.type = Object.freeze({
    STACKS,
    TIERS,
    resolveFont,
    resolveSize,
    layoutLine,
    draw,
    odometer,
  });
})();
