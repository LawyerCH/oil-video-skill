(() => {
  const tau = Math.PI * 2;
  // Normalized exponential with zero terminal velocity. Reverse time for departure.
  function spin(u, { turns = 1.25, decay = 3, direction = 1, exit = false } = {}) {
    const v = Math.min(1, Math.max(0, exit ? 1 - u : u));
    const k = Math.max(.001, decay), end = Math.exp(-k), e = Math.exp(-k * v);
    const gain = tau * turns * direction / (1 - end * (1 + k));
    return {
      angle: (exit ? 1 : -1) * gain * (e - end - k * end * (1 - v)),
      speed: u < 0 || u > 1 ? 0 : gain * k * (e - end),
    };
  }

  function orbitPoses(count, u, opts = {}) {
    const { w = 1920, h = 1080, duration = .4, exposure = 1 / 120,
      width = .84 * w, height = h * (w < h ? .69 : .79),
      cx = w / 2, cy = h / 2, start = -Math.PI / 2, tilt = .08 } = opts;
    const side = opts.side ?? Math.min(.166 * Math.min(w, h), Math.min(width, height) * .24 * 11 / count);
    const cardWidth = opts.cardWidth ?? side, cardHeight = opts.cardHeight ?? side;
    const rx = (width - cardWidth) / 2, ry = (height - cardHeight) / 2;
    const { angle, speed } = spin(u, opts);
    return Array.from({ length: count }, (_, i) => {
      const a = start + angle + tau * i / count;
      const x = Math.cos(a), y = Math.sin(a);
      const vx = -rx * y * speed / duration, vy = ry * x * speed / duration;
      return { x: cx + rx * x, y: cy + ry * y, side, w: cardWidth, h: cardHeight, angle: a, rotation: tilt * x,
        scale: 1 + .06 * y, vx, vy, blurAngle: Math.atan2(vy, vx), arc: Math.hypot(vx, vy) * exposure };
    });
  }
  Object.assign(globalThis.OilVideo ??= {}, { orbitAngle: (u, opts) => spin(u, opts).angle, orbitPoses });
})();
