(() => {
  function noise(n) {
    const value = Math.sin(n * 324.171) * 43758.55;
    return value - Math.floor(value);
  }

  function microGlyphs(bounds, exclusionRect, { count = 12, size = bounds.h * .015,
    seed = 13, symbols = [">11", "#*", "%%", "/>", "12>", "*65", "23", "//"] } = {}) {
    const result = [], avoid = [exclusionRect].flat().filter(Boolean);
    const width = Math.max(...symbols.map(s => s.length)) * size;
    const dx = bounds.w - width, dy = bounds.h - size * 2;
    if (dx < 0 || dy < 0) return result;
    for (let i = 0; i < count * 8 && result.length < count; i++) {
      const a = ((i + .35 + noise(seed + i) * .3) * 4 / count) % 4;
      const inset = noise(seed - i) * size * 1.4;
      const x = (bounds.x ?? 0) + (a < 1 ? dx * a : a < 2 ? dx - inset : a < 3 ? dx * (3 - a) : inset);
      const y = (bounds.y ?? 0) + (a < 1 ? inset : a < 2 ? dy * (a - 1) : a < 3 ? dy - inset : dy * (4 - a));
      const box = { x, y, w: width, h: 2 * size };
      if (x < (bounds.x ?? 0) || x > (bounds.x ?? 0) + dx ||
          y < (bounds.y ?? 0) || y > (bounds.y ?? 0) + dy ||
          avoid.some(r => x < r.x + r.w && x + width > r.x && y < r.y + r.h && y + box.h > r.y)) continue;
      avoid.push(box);
      result.push({ ...box, size, text: symbols[i % symbols.length] });
    }
    return result;
  }

  function ambientDust(w, h, t, { count = 60, seed = 37 } = {}) {
    return Array.from({ length: count }, (_, i) => ({
      x: w * noise(seed + i) + 5 * Math.sin(i + t * .5),
      y: h * noise(seed + i + count) + 8 * Math.cos(i + t * .7),
      r: .45 + noise(i + seed * 3) * 1.4, alpha: .08 + .12 * noise(i),
    }));
  }
  Object.assign(globalThis.OilVideo ??= {}, { microGlyphs, ambientDust });
})();
