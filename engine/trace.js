(() => {
  const O = globalThis.OilVideo;
  // One screen-space grid feeds both painters and the visibility calculation.
  function washGrid(u, W, H, color, { reverse = false, seed = 13, t = 0, end = .6, swap = false, alpha = false } = {}) {
    const d = Math.ceil(W / (alpha ? 20 : 24)), cols = Math.ceil(W / d), rows = Math.ceil(H / d);
    const rgba = new Uint8Array(cols * rows * 4), blocks = [];
    const rgb = color.slice(1).match(/../g).map(v => parseInt(v, 16));
    const phase = O.clamp(u), half = Math.min(.48, 3.5 / (60 * (end - t)));
    let coverage = 0;
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const x = (i + .5) / cols, y = (j + .5) / rows;
        // A stable cell hash keeps the front irreversible even on reversed seeks.
        const hash = Math.imul((i + seed) * 71 ^ (j + 7) * 1949, 0x45d9f3b);
        const scatter = (Math.imul(hash ^ (hash >>> 16), 0x45d9f3b) >>> 0) / 2 ** 32;
        const early = (Math.imul(hash, 0x27d4eb2d) >>> 0) < .055 * 2 ** 32;
        const front = .64 * x + .36 * y + .5 * (scatter - .5) - (early ? .34 : 0);
        const ripple = .036 * Math.sin(18 * y + 5 * x) + .018 * Math.sin(43 * y - 8 * x);
        const axis = O.clamp(.64 * x + .36 * y + ripple);
        const threshold = half + (1 - 2 * half) * (axis + .052 * Math.sin(2 * Math.PI * axis));
        const p = alpha ? O.smoothstep((phase - threshold + half) / (2 * half))
          : Number(phase >= .12 + .76 * O.clamp((front + .12) / 1.24));
        const a = Math.round(255 * (reverse ? 1 - p : p));
        const k = j * cols + i;
        rgba.set(rgb, k * 4);
        rgba[k * 4 + 3] = a;
        blocks.push(a / 255);
        coverage += a / 255 * Math.min(d, W - i * d) * Math.min(d, H - j * d);
      }
    }
    return { d, cols, rows, rgba, blocks, color, swap, coverage: coverage / (W * H),
      key: "wash/" + t, front: phase * Math.min(W, H) };
  }
  // Container-level diagonal 1-bit wavefront: same hard-edged block language as
  // washGrid, travelling from the top-left corner through the centre to the
  // bottom-right corner. Pure f(u): state 0 = untouched, 1 = accent frontier
  // block, 2 = revealed. u <= 0 leaves every cell untouched, u >= 1 reveals all.
  function scanGrid(rect, u, { cols = 24, seed = 47, band = 0.1, jitter = 0.08 } = {}) {
    const { x, y, w, h } = rect;
    const d = Math.max(6, Math.ceil(w / Math.max(1, cols)));
    const nx = Math.ceil(w / d), ny = Math.ceil(h / d);
    const p = O.clamp(u);
    const width = Math.max(.01, Math.min(.5, band));
    const span = Math.max(1, nx + ny - 2);
    const cells = [];
    let revealed = 0, frontier = 0;
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        const hv0 = Math.imul((i + seed) * 73 ^ (j + 11) * 2027, 0x45d9f3b);
        const hv = Math.imul(hv0 ^ (hv0 >>> 16), 0x45d9f3b);
        const scatter = ((hv ^ (hv >>> 16)) >>> 0) / 2 ** 32 - .5;
        const diag = O.clamp((i + j) / span + jitter * scatter);
        // Arrival lives in (0, 1 - band) so both endpoints close exactly.
        const arrive = .001 + (1 - width - .002) * diag;
        const state = p >= arrive + width ? 2 : p > arrive ? 1 : 0;
        if (state === 2) revealed++;
        else if (state === 1) frontier++;
        cells.push({ i, j, x: x + i * d, y: y + j * d,
          w: Math.min(d, x + w - (x + i * d)), h: Math.min(d, y + h - (y + j * d)), arrive, state });
      }
    }
    return { d, cols: nx, rows: ny, cells, revealed, frontier, progress: p,
      coverage: revealed / cells.length };
  }
  function fillGrid(c, { blocks, cols, d, color }) {
    const initial = c.globalAlpha;
    c.fillStyle = color;
    for (const [k, alpha] of blocks.entries()) {
      if (!alpha) continue;
      c.globalAlpha = initial * alpha;
      c.fillRect((k % cols) * d, Math.floor(k / cols) * d, d, d);
    }
    c.globalAlpha = initial;
  }
  function frameTrace({ W, H, time, track, pose, flat, dx, dy, scale, grid }) {
    const { plan } = track;
    const project = (x, y) => {
      const p = O.project({ x, y }, pose, W, H, flat);
      return [p.x, p.y];
    };
    const camera = [[.18, .18], [.82, .18], [.82, .82], [.18, .82], [.5, .5]]
      .map(([x, y]) => project(W * x, H * y));
    const objects = [], maskStats = [], types = [];
    if (grid) {
      const { key, front, blocks, coverage } = grid;
      maskStats.push({ key, front, blocks, coverage, swap: grid.swap, perPixel: !grid.swap });
    }
    function uncovered([x, y, X, Y]) {
      if (!grid) return 1;
      const { d, cols, blocks } = grid;
      let sum = 0;
      for (let j = Math.floor(y / d); j < Y / d; j++)
        for (let i = Math.floor(x / d); i < X / d; i++)
          sum += (1 - blocks[j * cols + i]) *
            (Math.min(X, (i + 1) * d) - Math.max(x, i * d)) *
            (Math.min(Y, (j + 1) * d) - Math.max(y, j * d));
      return O.clamp(sum / ((X - x) * (Y - y)));
    }
    function record(key, role, x, y, width, height, m, alpha, opts = {}) {
      const point = (u, v) => project(dx + (m.a * u + m.c * v + m.e) * scale,
        dy + (m.b * u + m.d * v + m.f) * scale);
      const center = point(x + width / 2, y + height / 2);
      const corners = [point(x, y), point(x + width, y), point(x + width, y + height), point(x, y + height)];
      const xs = corners.map(p => p[0]), ys = corners.map(p => p[1]);
      const w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys);
      const clip = [Math.max(0, Math.min(...xs)), Math.max(0, Math.min(...ys)),
        Math.min(W, Math.max(...xs)), Math.min(H, Math.max(...ys))];
      const area = Math.max(0, clip[2] - clip[0]) * Math.max(0, clip[3] - clip[1]);
      const coverage = area ? uncovered(clip) : 0;
      const visible = O.clamp(alpha * (opts.fraction ?? 1) * area * coverage / (w * h));
      objects.push({ key, role, center, corners, w, h, alpha, visible, clip, area, coverage,
        z: objects.length, contentKey: opts.contentKey ?? key, host: opts.host, uv: opts.uv,
        focus: opts.focus ? point(...opts.focus) : center, shape: opts.shape });
    }
    return { n: Math.round(time * plan.fps), pts: time, camera, pose, objects, types, maskStats,
      bridgeIds: plan.activeAt(time).map(b => b.id), record };
  }
  Object.assign(O, { washGrid, scanGrid, fillGrid, frameTrace });
})();
