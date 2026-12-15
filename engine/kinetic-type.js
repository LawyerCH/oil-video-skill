(() => {
  const O = (globalThis.OilVideo ??= {}),
    { velocityCurve: s, clamp, springStep } = O;
  function compile({
    id = "type",
    text,
    tokens,
    groups = tokens,
    typedAt,
    startFrames,
    start = 0,
    end = Infinity,
    lang = "zh",
    fps = 60,
    seed = 47,
    settleMs = 120,
    caret = {},
    layout = {},
    measure,
    atomic = false,
  }) {
    text ??= groups?.join("");
    groups ??= [text];
    const {
      lineHeight = 72,
      maxWidth = Infinity,
      maxLines = Infinity,
      align = "left",
      font,
      em = 52,
    } = layout;
    const segment = new Intl.Segmenter(lang, { granularity: "grapheme" });
    const split = (str) => Array.from(segment.segment(str), (s) => s.segment);
    const parts = atomic ? [...groups] : split(text),
      D = settleMs / 1000;
    if (
      !text ||
      (typedAt && typedAt.length !== groups.length) ||
      groups.join("") !== text ||
      !(lineHeight > 0 && D >= 0.09 && D <= 0.14 && fps > 0)
    )
      throw Error("typeBudget");
    const width = (str) => {
      const m = measure(str, font);
      return m.width ?? m;
    };
    const lines = [""],
      glyphs = [],
      keys = [],
      heads = [];
    let offset = 0;
    for (const group of groups) {
      heads.push(offset);
      offset += atomic ? 1 : split(group).length;
    }
    if (
      (!atomic && groups.flatMap(split).some((ch, i) => ch !== parts[i])) ||
      offset !== parts.length ||
      (startFrames && startFrames.length !== parts.length)
    )
      throw Error("typeBudget: grapheme count");
    let f = Math.round(start * fps);
    for (const [i, ch] of parts.entries()) {
      const g = heads.indexOf(i),
        head = g >= 0;
      const random = Math.sin(seed * 92 + i * 32) * 12145,
        noise = random - Math.floor(random);
      if (startFrames) f = startFrames[i];
      else if (head && typedAt) f = Math.round(typedAt[g] * fps);
      else if (i) {
        const pause = /\p{P}/u.test(parts[i - 1]) ? 0.125 : 0;
        const step =
          (0.078 + 0.045 * noise + (head ? 0.045 : 0) + pause) *
          (1 + 0.08 * Math.sin(i * 41 + seed));
        f += Math.max(1, Math.round(step * fps));
        const next = heads.findIndex((h) => h > i);
        if (next > 0 && typedAt)
          f = Math.min(
            f,
            Math.round(typedAt[next] * fps) -
              (heads[next] - i) * Math.ceil(0.075 * fps),
          );
      }
      if (
        !Number.isInteger(f) ||
        f < 0 ||
        (i && f <= keys[i - 1].atFrame) ||
        f / fps + D > end
      )
        throw Error("typeBudget at " + i);
      if (width(lines.at(-1) + ch) > maxWidth) lines.push("");
      if (lines.length > maxLines || width(ch) > maxWidth)
        throw Error("typeBudget: line overflow");
      const row = lines.length - 1,
        x = width(lines[row]);
      lines[row] += ch;
      const advance = width(lines[row]) - x;
      if (!Number.isFinite(advance)) throw Error("invalid measurement");
      glyphs.push({ ch, row, x, y: row * lineHeight, advance, startFrame: f });
      keys.push({ key: id + "/g" + i, atFrame: f, at: f / fps, head, i });
    }
    const origins = lines.map(
      (line) =>
        (Number.isFinite(maxWidth) ? maxWidth - width(line) : 0) *
        (align === "right" ? 1 : align === "center" ? 0.5 : 0),
    );
    glyphs.forEach((g) => (g.x += origins[g.row]));
    const wraps = glyphs.filter((g, i) => i && g.row !== glyphs[i - 1].row);
    function at(t) {
      const f = t * fps,
        wrap = wraps.some((g) => Math.abs(f - g.startFrame) < 4);
      const row = wraps.filter((g) => f >= g.startFrame).length;
      let pulse = 0,
        caretAlpha = 1,
        caretX = origins[row] + (caret.gap ?? 9),
        target = caretX,
        last = -Infinity;
      for (const g of wraps)
        caretAlpha *= s((Math.abs(f - g.startFrame) - 0.5) / 3.5);
      const letters = glyphs.map((g) => {
        const age = t - g.startFrame / fps,
          q = clamp(age / D),
          alpha = s(q);
        if (age >= -1e-7) last = g.startFrame / fps;
        if (row === g.row) {
          caretX +=
            g.advance * springStep(age, caret.omega ?? 40, caret.damping ?? 1);
          if (age >= -1e-7) target += g.advance;
        }
        pulse += Math.sin(Math.PI * clamp(age / 0.16)) ** 2;
        return {
          ...g,
          alpha,
          dx: 0.018 * em * (1 - alpha),
          dy: 0.075 * em * (1 - alpha),
          scale: 0.974 + 0.026 * alpha + 0.008 * Math.sin(Math.PI * q) ** 2,
        };
      });
      if (Number.isFinite(last) && t - last > 0.35)
        caretAlpha *=
          0.55 + 0.45 * Math.cos(((t - last - 0.35) * Math.PI * 2) / 0.78);
      if (caret.sendAt != null) caretAlpha *= s((caret.sendAt - t) / 0.12);
      return {
        id,
        glyphs: letters,
        em,
        caretX,
        caretY: row * lineHeight,
        caretAlpha,
        target,
        row,
        wrap,
        pulse: clamp(pulse),
        ready: s((t - keys.at(-1).at - D) / 0.16),
        settleMs,
      };
    }
    return Object.freeze({
      at,
      lines,
      events: () => keys.map((k) => ({ ...k })),
    });
  }
  O.kineticType = Object.freeze({ compile });
})();
