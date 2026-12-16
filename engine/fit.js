(() => {
  function safeRect(w, h, { ratio, margin = .05 } = {}) {
    const width = w * (1 - 2 * margin), height = h * (1 - 2 * margin);
    if (!(width > 0 && height > 0 && margin >= 0)) throw RangeError("invalid safe area");
    const aspect = ratio ?? width / height;
    if (!(aspect > 0 && Number.isFinite(aspect))) throw RangeError("invalid aspect");
    const rw = Math.min(width, height * aspect), rh = Math.min(height, width / aspect);
    return { x: (w - rw) / 2, y: (h - rh) / 2, w: rw, h: rh };
  }

  function fitRect(w, h, { wFrac, hFrac, ratio, margin, cx = w / 2, cy = h / 2 } = {}) {
    const safe = safeRect(w, h, { margin });
    const rw = w * (wFrac ?? 1), rh = h * (hFrac ?? 1);
    const aspect = ratio ?? (wFrac != null && hFrac != null ? rw / rh : 1);
    if (!(aspect > 0 && Number.isFinite(aspect) && rw > 0 && rh > 0)) throw RangeError("invalid target");
    const width = Math.min(rw, rh * aspect, safe.w, safe.h * aspect), height = width / aspect;
    return {
      x: Math.max(safe.x, Math.min(cx - width / 2, safe.x + safe.w - width)),
      y: Math.max(safe.y, Math.min(cy - height / 2, safe.y + safe.h - height)),
      w: width, h: height,
    };
  }

  function typeScale(h) {
    return { micro: .015 * h, caption: .035 * h, body: .042 * h,
      lead: .055 * h, title: .09 * h, hero: .14 * h };
  }

  function measureWrap(ctx, text, maxWidth, font) {
    const words = new Intl.Segmenter("zh", { granularity: "word" });
    const chars = new Intl.Segmenter("zh");
    const lines = [];
    ctx.save();
    try {
      if (font) ctx.font = font;
      const fits = s => ctx.measureText(s).width <= maxWidth;
      for (const paragraph of text.split(/\r?\n/)) {
        let line = "";
        function add(s) {
          if (line && !fits(line + s)) {
            lines.push(line.trimEnd());
            line = "";
          }
          line += line ? s : s.trimStart();
        }
        for (const { segment } of words.segment(paragraph)) {
          if (fits(segment)) add(segment);
          else for (const part of chars.segment(segment)) add(part.segment);
        }
        lines.push(line.trimEnd());
      }
      return lines;
    } finally {
      ctx.restore();
    }
  }
  Object.assign(globalThis.OilVideo ??= {}, { safeRect, fitRect, typeScale, measureWrap });
})();
