(() => {
  const O = (globalThis.OilVideo ??= {});

  // Strictly deterministic pure PRNG hash (zero Math.random()).
  function hash(n, seed = 13) {
    let h = Math.imul((n | 0) ^ Math.imul(seed | 0, 0x9e3779b1), 0x45d9f3b);
    h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  // Smooth deterministic 2D field value in [-1, 1].
  function field2(x, y, t, seed = 13) {
    const s = seed * 0.37;
    return (
      0.46 * Math.sin(x * 1.7 + t * 1.1 + s) * Math.cos(y * 1.5 - t * 0.8 + s * 1.3) +
      0.32 * Math.sin(x * 3.1 - y * 2.4 + t * 1.7 + s * 2.1) +
      0.22 * Math.cos(x * 2.3 + y * 3.7 - t * 1.3 - s * 0.7)
    );
  }

  // Built-in normalized geometric path generators (centered in rect).
  function shapePoints(kind, rect, count = 48, { phase = 0 } = {}) {
    const { x, y, w, h } = rect;
    const cx = x + w * 0.5, cy = y + h * 0.5;
    const rx = w * 0.44, ry = h * 0.44;
    const pts = [];
    for (let i = 0; i < count; i++) {
      const u = i / count;
      const a = u * Math.PI * 2 + phase;
      if (kind === "circle" || kind === "ring") {
        pts.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]);
      } else if (kind === "diamond") {
        const ca = Math.cos(a), sa = Math.sin(a);
        const norm = Math.abs(ca) + Math.abs(sa) || 1;
        pts.push([cx + (ca / norm) * rx, cy + (sa / norm) * ry]);
      } else if (kind === "square" || kind === "rect") {
        const ca = Math.cos(a), sa = Math.sin(a);
        const norm = Math.max(Math.abs(ca), Math.abs(sa)) || 1;
        pts.push([cx + (ca / norm) * rx, cy + (sa / norm) * ry]);
      } else if (kind === "wave") {
        const px = x + u * w;
        const py = cy + Math.sin(u * Math.PI * 4 + phase) * ry * 0.65;
        pts.push([px, py]);
      } else if (kind === "hexagon") {
        const seg = Math.floor(u * 6), f = u * 6 - seg;
        const a0 = (seg / 6) * Math.PI * 2 + phase;
        const a1 = ((seg + 1) / 6) * Math.PI * 2 + phase;
        pts.push([
          cx + (Math.cos(a0) * (1 - f) + Math.cos(a1) * f) * rx,
          cy + (Math.sin(a0) * (1 - f) + Math.sin(a1) * f) * ry,
        ]);
      } else {
        // Default: precision architectural bracket/capsule contour.
        const ca = Math.cos(a), sa = Math.sin(a);
        const pow = v => Math.sign(v) * Math.abs(v) ** 0.55;
        pts.push([cx + pow(ca) * rx, cy + pow(sa) * ry]);
      }
    }
    return pts;
  }

  // Arc-length resample any polyline/polygon to exactly N points.
  function resamplePath(points, n = 48, closed = true) {
    if (!Array.isArray(points) || points.length < 2) throw RangeError("path needs at least 2 points");
    const src = closed ? [...points, points[0]] : points;
    const dists = [0];
    for (let i = 1; i < src.length; i++) {
      dists.push(dists[i - 1] + Math.hypot(src[i][0] - src[i - 1][0], src[i][1] - src[i - 1][1]));
    }
    const total = dists.at(-1) || 1;
    const out = [];
    for (let i = 0; i < n; i++) {
      const target = (closed ? i / n : i / Math.max(1, n - 1)) * total;
      let seg = 0;
      while (seg < dists.length - 2 && dists[seg + 1] < target) seg++;
      const span = Math.max(1e-7, dists[seg + 1] - dists[seg]);
      const f = (target - dists[seg]) / span;
      out.push([
        src[seg][0] + (src[seg + 1][0] - src[seg][0]) * f,
        src[seg][1] + (src[seg + 1][1] - src[seg][1]) * f,
      ]);
    }
    return out;
  }

  // 1. Parametric Dot Matrix Field (wave / converge / pulse / radial).
  function dotField(ctx, rect, t, {
    cols = 18,
    rows = 10,
    seed = 13,
    mode = "wave",
    progress = 1,
    color = "#10141A",
    accent = "#00C4FF",
    accentThreshold = 0.64,
    radius = 3.5,
    targetPoints = null,
  } = {}) {
    const { x, y, w, h } = rect;
    const p = O.clamp ? O.clamp(progress) : Math.max(0, Math.min(1, progress));
    const stepX = w / Math.max(1, cols - 1);
    const stepY = h / Math.max(1, rows - 1);
    const cx = x + w * 0.5, cy = y + h * 0.5;
    let drawn = 0;
    ctx.save();
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const idx = j * cols + i;
        const u = cols > 1 ? i / (cols - 1) : 0.5;
        const v = rows > 1 ? j / (rows - 1) : 0.5;
        let px = x + i * stepX;
        let py = y + j * stepY;
        const n = field2(u * 3.2, v * 3.2, t, seed);
        let energy = (n + 1) * 0.5;

        if (mode === "wave") {
          py += Math.sin(u * 5.2 + t * 2.4 + v * 1.4) * stepY * 0.34 * p;
          px += Math.cos(v * 4.1 - t * 1.8) * stepX * 0.16 * p;
        } else if (mode === "radial") {
          const dist = Math.hypot(px - cx, py - cy) / (Math.hypot(w, h) * 0.5);
          const wave = Math.sin(dist * 10 - t * 3.4);
          energy = (wave + 1) * 0.5;
          const push = wave * 8 * p;
          const ang = Math.atan2(py - cy, px - cx);
          px += Math.cos(ang) * push;
          py += Math.sin(ang) * push;
        } else if (mode === "converge") {
          const tgt = targetPoints?.length
            ? targetPoints[idx % targetPoints.length]
            : [cx + Math.cos(idx * 2.39996) * Math.min(w, h) * 0.28,
              cy + Math.sin(idx * 2.39996) * Math.min(w, h) * 0.28];
          const ease = O.ease?.snap ? O.ease.snap(p) : p;
          px = px + (tgt[0] - px) * ease;
          py = py + (tgt[1] - py) * ease;
          energy = ease;
        } else if (mode === "pulse") {
          const hVal = hash(idx, seed);
          energy = 0.5 + 0.5 * Math.sin(t * 2.8 + hVal * Math.PI * 2);
        }

        const r = radius * (0.45 + 0.85 * energy) * (0.25 + 0.75 * p);
        if (r <= 0.2) continue;
        const isAccent = energy >= accentThreshold;
        ctx.fillStyle = isAccent ? accent : color;
        ctx.globalAlpha = (isAccent ? 0.92 : 0.2 + 0.5 * energy) * Math.min(1, p * 1.4);
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
        drawn++;
      }
    }
    ctx.restore();
    return { count: drawn };
  }

  // 2. Deterministic Vector-Field Flow Lines.
  function flowLines(ctx, rect, t, {
    count = 14,
    steps = 36,
    seed = 29,
    speed = 0.85,
    curl = 1.4,
    color = "#10141A",
    accent = "#00C4FF",
    lineWidth = 2,
    progress = 1,
  } = {}) {
    const { x, y, w, h } = rect;
    const p = O.clamp ? O.clamp(progress) : Math.max(0, Math.min(1, progress));
    const maxSteps = Math.max(2, Math.floor(steps * p));
    const stepLen = (w / steps) * 1.05;
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (let i = 0; i < count; i++) {
      const ratio = (i + 0.5) / count;
      let px = x + hash(i * 3, seed) * w * 0.08;
      let py = y + ratio * h;
      const isAccent = i === Math.floor(count * 0.5) || i === Math.floor(count * 0.35);
      ctx.beginPath();
      ctx.moveTo(px, py);
      for (let s = 1; s <= maxSteps; s++) {
        const nx = (px - x) / Math.max(1, w);
        const ny = (py - y) / Math.max(1, h);
        const ang = field2(nx * 2.4, ny * 2.4, t * speed, seed) * curl * 0.65;
        px += Math.cos(ang) * stepLen;
        py += Math.sin(ang) * stepLen;
        ctx.lineTo(px, py);
      }
      ctx.strokeStyle = isAccent ? accent : color;
      ctx.lineWidth = isAccent ? lineWidth * 1.55 : lineWidth;
      ctx.globalAlpha = isAccent ? 0.92 : 0.16 + 0.16 * hash(i, seed + 5);
      ctx.stroke();
    }
    ctx.restore();
    return { count, steps: maxSteps };
  }

  // 3. Deformable Architectural Wireframe Grid.
  function morphGrid(ctx, rect, t, {
    cols = 14,
    rows = 8,
    seed = 41,
    amplitude = 26,
    frequency = 2.6,
    color = "#10141A",
    accent = "#00C4FF",
    lineWidth = 1.5,
    progress = 1,
  } = {}) {
    const { x, y, w, h } = rect;
    const p = O.clamp ? O.clamp(progress) : Math.max(0, Math.min(1, progress));
    const pts = [];
    for (let j = 0; j <= rows; j++) {
      const row = [];
      for (let i = 0; i <= cols; i++) {
        const u = i / cols, v = j / rows;
        const bx = x + u * w;
        const by = y + v * h;
        const d = field2(u * frequency, v * frequency, t, seed) * amplitude * p;
        const ridge = Math.sin(u * Math.PI) * Math.sin(v * Math.PI);
        row.push([bx + d * 0.45 * ridge, by + d * ridge]);
      }
      pts.push(row);
    }
    ctx.save();
    ctx.lineWidth = lineWidth;
    for (let j = 0; j <= rows; j++) {
      const highlight = j === Math.floor(rows / 2);
      ctx.strokeStyle = highlight ? accent : color;
      ctx.globalAlpha = highlight ? 0.88 * p : 0.18 * p;
      ctx.beginPath();
      for (let i = 0; i <= cols; i++) {
        const [px, py] = pts[j][i];
        if (!i) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    for (let i = 0; i <= cols; i++) {
      const highlight = i === Math.floor(cols / 2);
      ctx.strokeStyle = highlight ? accent : color;
      ctx.globalAlpha = highlight ? 0.65 * p : 0.14 * p;
      ctx.beginPath();
      for (let j = 0; j <= rows; j++) {
        const [px, py] = pts[j][i];
        if (!j) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    ctx.restore();
    return { cols, rows };
  }

  // 4. Shape / Path Morph between any two paths.
  function morphPath(ctx, pathA, pathB, u, {
    samples = 56,
    closed = true,
    stroke = "#070809",
    fill = null,
    lineWidth = 3,
  } = {}) {
    const p = O.clamp ? O.clamp(u) : Math.max(0, Math.min(1, u));
    const ease = O.ease?.whip ? O.ease.whip(p) : p;
    const a = resamplePath(pathA, samples, closed);
    const b = resamplePath(pathB, samples, closed);
    const out = a.map((pt, i) => [
      pt[0] + (b[i][0] - pt[0]) * ease,
      pt[1] + (b[i][1] - pt[1]) * ease,
    ]);
    ctx.save();
    ctx.beginPath();
    out.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
    if (closed) ctx.closePath();
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lineWidth;
      ctx.lineJoin = "round";
      ctx.stroke();
    }
    ctx.restore();
    return out;
  }

  // 5. Deterministic Instanced Particle Swarm (orbit / converge / split / grid / stream).
  function swarm(ctx, rect, t, {
    count = 64,
    seed = 73,
    formation = "orbit",
    progress = 1,
    color = "#070809",
    accent = "#00C4FF",
    size = 6,
    shape = "dot",
  } = {}) {
    const { x, y, w, h } = rect;
    const cx = x + w * 0.5, cy = y + h * 0.5;
    const p = O.clamp ? O.clamp(progress) : Math.max(0, Math.min(1, progress));
    const ease = O.ease?.snap ? O.ease.snap(p) : p;
    const cols = Math.ceil(Math.sqrt(count * (w / Math.max(1, h))));
    const rows = Math.ceil(count / Math.max(1, cols));
    ctx.save();
    for (let i = 0; i < count; i++) {
      const h1 = hash(i * 5 + 1, seed);
      const h2 = hash(i * 5 + 2, seed);
      const h3 = hash(i * 5 + 3, seed);
      let px, py, rot = 0;

      if (formation === "orbit") {
        const ring = 0.16 + 0.34 * h1;
        const ang = h2 * Math.PI * 2 + t * (0.55 + h3 * 0.9) * (i % 2 ? 1 : -1);
        px = cx + Math.cos(ang) * w * ring;
        py = cy + Math.sin(ang) * h * ring * 0.72;
        rot = ang + Math.PI / 2;
      } else if (formation === "converge") {
        const startX = x + h1 * w;
        const startY = y + h2 * h;
        const ang = (i / count) * Math.PI * 2 + t * 0.5;
        const r = Math.min(w, h) * (0.08 + 0.06 * Math.sin(t * 2 + i));
        px = startX + (cx + Math.cos(ang) * r - startX) * ease;
        py = startY + (cy + Math.sin(ang) * r - startY) * ease;
        rot = Math.atan2(cy - startY, cx - startX);
      } else if (formation === "split") {
        const side = i % 2 ? 1 : -1;
        const spread = w * 0.28 * ease;
        const ang = h2 * Math.PI * 2 + t * 0.8;
        px = cx + side * spread + Math.cos(ang) * w * 0.12 * h1;
        py = cy + Math.sin(ang) * h * 0.24 * h3;
        rot = side * 0.35;
      } else if (formation === "grid") {
        const gx = x + ((i % cols) + 0.5) * (w / cols);
        const gy = y + (Math.floor(i / cols) + 0.5) * (h / rows);
        const jx = (h1 - 0.5) * w * 0.35 * (1 - ease);
        const jy = (h2 - 0.5) * h * 0.35 * (1 - ease);
        px = gx + jx;
        py = gy + jy + Math.sin(t * 2.2 + i * 0.3) * 3;
      } else {
        // stream
        const flow = (h1 + t * (0.28 + 0.22 * h3)) % 1;
        px = x + flow * w;
        py = cy + (h2 - 0.5) * h * 0.6 + Math.sin(flow * Math.PI * 4 + t * 2) * 18;
        rot = Math.cos(flow * Math.PI * 4 + t * 2) * 0.35;
      }

      const isAccent = h3 > 0.82;
      const r = size * (0.55 + 0.7 * h3);
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(rot);
      ctx.fillStyle = isAccent ? accent : color;
      ctx.globalAlpha = (isAccent ? 0.94 : 0.26 + 0.48 * h1) * Math.min(1, p * 1.4);
      if (shape === "dash") {
        ctx.fillRect(-r * 1.5, -r * 0.32, r * 3, r * 0.64);
      } else if (shape === "diamond") {
        ctx.beginPath();
        ctx.moveTo(0, -r);
        ctx.lineTo(r, 0);
        ctx.lineTo(0, r);
        ctx.lineTo(-r, 0);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.65, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.restore();
    return { count };
  }

  O.form = Object.freeze({
    hash,
    field2,
    shapePoints,
    resamplePath,
    dotField,
    flowLines,
    morphGrid,
    morphPath,
    swarm,
  });
})();
