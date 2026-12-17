// Oil Video Universal Optical & Optional Product Atoms (pure f(t), zero external deps).
//
// HARD RULE — portalZoom 防误用红线：
// portalZoom 只允许用于前后两镜存在真实视觉/物理包含关系的锚点
// （例如从 dotMatrixField 图海中的真实缩略卡片冲进去展开成全屏画面，或冲进窗口/画框内部）。
// 严禁把背景里一颗与下一镜无视觉包含关系的圆点放大成粗环再叠化。
(() => {
  const O = (globalThis.OilVideo ??= {});
  const sans = '"Geist", "Helvetica Neue", "HarmonyOS Sans SC", "PingFang SC", sans-serif';

  function clamp01(x) {
    return x <= 0 ? 0 : x >= 1 ? 1 : x;
  }

  function lerp(a, b, u) {
    return a + (b - a) * u;
  }

  function smoothstep(x) {
    const u = clamp01(x);
    return u * u * (3 - 2 * u);
  }

  function hash(n, seed = 17) {
    let h = Math.imul((n | 0) ^ Math.imul(seed | 0, 0x9e3779b1), 0x45d9f3b);
    h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  function resolveCurve(curve, fallback = "smooth") {
    if (typeof curve === "function") return curve;
    const name = typeof curve === "string" ? curve : fallback;
    if (name === "linear") return clamp01;
    if (name === "expo") return u => {
      const k = clamp01(u);
      return k === 0 || k === 1 ? k : k < 0.5 ? (2 ** (16 * k - 8)) * 0.5 : 1 - (2 ** (-16 * k + 8)) * 0.5;
    };
    if (O.ease && typeof O.ease[name] === "function") return O.ease[name];
    return smoothstep;
  }

  function parseHex(hex, fallback = [0, 196, 255]) {
    if (typeof hex !== "string" || !/^#[\da-f]{6}$/i.test(hex)) return fallback;
    return [
      parseInt(hex.slice(1, 3), 16),
      parseInt(hex.slice(3, 5), 16),
      parseInt(hex.slice(5, 7), 16),
    ];
  }

  function rgba(hexOrRgb, alpha) {
    const rgb = Array.isArray(hexOrRgb) ? hexOrRgb : parseHex(hexOrRgb);
    return `rgba(${Math.round(rgb[0])},${Math.round(rgb[1])},${Math.round(rgb[2])},${clamp01(alpha).toFixed(4)})`;
  }

  function assertRect(r, label = "rect") {
    if (!r || ![r.x, r.y, r.w, r.h].every(Number.isFinite) || !(r.w > 0 && r.h > 0)) {
      throw RangeError(`invalid ${label}`);
    }
    return r;
  }

  function resolveAnchor(anchor) {
    if (!anchor || !Number.isFinite(anchor.x) || !Number.isFinite(anchor.y)) {
      throw RangeError("invalid portalZoom anchor");
    }
    const cx = Number.isFinite(anchor.w) ? anchor.x + anchor.w * 0.5 : anchor.x;
    const cy = Number.isFinite(anchor.h) ? anchor.y + anchor.h * 0.5 : anchor.y;
    return { x: cx, y: cy };
  }

  // =========================================================================
  // A. Universal Space & Optical Camera Atoms (style-agnostic, pure f(t))
  // =========================================================================

  /**
   * 1. portalZoom(t, anchor, opts)
   * Exponential portal push-in / pull-out through a visually contained anchor
   * (e.g. a real thumbnail card inside a dotMatrixField sea, or a window/frame
   * containing the next shot), with velocity-peak motion-separated blur coefficients.
   *
   * HARD RULE: NEVER target a bare background dot that has no real visual or
   * physical containment relationship with the incoming shot.
   */
  function portalZoom(t, anchor, {
    start = 0,
    duration = 1,
    direction = "in",
    fromZoom = 1,
    toZoom = null,
    viewport = { x: 0, y: 0, w: 1920, h: 1080 },
    center = null,
    curve = "whip",
    handover = 0.62,
    handoverBand = 0.24,
    // Deprecated: incoming scale is now derived from the anchor lock; kept so old callers still parse.
    incomingMinScale: _incomingMinScale = 0.78,
    maxBlur = 1,
    roll = 0,
  } = {}) {
    if (!Number.isFinite(t) || !Number.isFinite(start) || !(duration > 0)) {
      throw RangeError("invalid portalZoom timing");
    }
    const rectAnchor = Number.isFinite(anchor?.w) && Number.isFinite(anchor?.h) && anchor.w > 0 && anchor.h > 0;
    // A framed anchor pushes in until it exactly covers the viewport, so the
    // inner shot lands 1:1 on the destination frame at u = 1.
    const resolvedToZoom = toZoom == null
      ? (rectAnchor ? Math.max(viewport.w / anchor.w, viewport.h / anchor.h) : 10)
      : toZoom;
    if (!(fromZoom > 0) || !(resolvedToZoom > 0) || !Number.isFinite(fromZoom) || !Number.isFinite(resolvedToZoom)) {
      throw RangeError("invalid portalZoom zoom bounds");
    }
    if (direction !== "in" && direction !== "out") {
      throw RangeError("portalZoom direction must be 'in' or 'out'");
    }
    const pt = resolveAnchor(anchor);
    const cx = center?.x ?? (viewport.x + viewport.w * 0.5);
    const cy = center?.y ?? (viewport.y + viewport.h * 0.5);
    const curveFn = resolveCurve(curve, "whip");

    const rawU = clamp01((t - start) / duration);
    const zStart = direction === "in" ? fromZoom : resolvedToZoom;
    const zEnd = direction === "in" ? resolvedToZoom : fromZoom;
    const logSpan = Math.log(zEnd / zStart);

    const p = curveFn(rawU);
    const zoom = zStart * Math.exp(logSpan * p);

    // Log-compensated focus trajectory keeps the portal anchor travelling on a straight optical ray.
    let focusWeight = p;
    if (Math.abs(zEnd - zStart) > 1e-6) {
      focusWeight = clamp01((1 - zStart / zoom) / (1 - zStart / zEnd));
    }
    const anchorBlend = direction === "in" ? focusWeight : 1 - focusWeight;
    const focusX = lerp(cx, pt.x, anchorBlend);
    const focusY = lerp(cy, pt.y, anchorBlend);

    // Velocity in log-zoom space normalized against peak derivative (0 at rest, 1 at velocity peak).
    const eps = 1e-3;
    const uA = clamp01(rawU - eps);
    const uB = clamp01(rawU + eps);
    const dp = uB > uA ? (curveFn(uB) - curveFn(uA)) / (uB - uA) : 0;
    const edgeEnvelope = rawU <= 0 || rawU >= 1 ? 0 : Math.sin(Math.PI * rawU);
    const velocity = clamp01((Math.abs(dp) / 2.2) * Math.min(1, edgeEnvelope * 3.2));

    // Motion-separated blur: background streaks strongly at velocity peak while locked subject stays crisp.
    const blur = Math.max(0, maxBlur) * smoothstep(velocity);
    const bgBlur = blur;
    const fgBlur = blur * 0.16;
    const rollDeg = roll * Math.sin(Math.PI * rawU) * velocity;

    const band = Math.max(0.02, handoverBand);
    const blend = smoothstep((rawU - (handover - band * 0.5)) / band);
    const outAlpha = 1 - blend;
    const inAlpha = blend;

    const rad = (rollDeg * Math.PI) / 180;
    const cosR = Math.cos(rad);
    const sinR = Math.sin(rad);

    // Geometric lock: the inner shot (the one living inside the anchor frame)
    // is drawn through the outer camera plus a fixed anchor-local map, so it is
    // rigidly glued to the projected anchor at every u. With the fully pushed
    // zoom zFull the composite is the identity at the pushed-in end; no second
    // scale curve exists that could drift away from the anchor (no ghosting).
    const zFull = resolvedToZoom;
    const innerK = 1 / zFull;
    const incomingScale = zoom * innerK;

    function apply(ctx) {
      ctx.translate(cx, cy);
      if (rad) ctx.rotate(rad);
      ctx.scale(zoom, zoom);
      ctx.translate(-focusX, -focusY);
    }

    function applyInner(ctx) {
      apply(ctx);
      ctx.translate(pt.x, pt.y);
      ctx.scale(innerK, innerK);
      ctx.translate(-cx, -cy);
    }

    const applyIncoming = direction === "in" ? applyInner : apply;
    const applyOutgoing = direction === "in" ? apply : applyInner;

    function projectInner(point) {
      return project({
        x: pt.x + (point.x - cx) * innerK,
        y: pt.y + (point.y - cy) * innerK,
      });
    }

    function project(point) {
      const dx = (point.x - focusX) * zoom;
      const dy = (point.y - focusY) * zoom;
      return {
        x: cx + dx * cosR - dy * sinR,
        y: cy + dx * sinR + dy * cosR,
      };
    }

    const anchorRect = rectAnchor ? anchor : null;
    function anchorCorners() {
      if (!anchorRect) return null;
      const { x, y, w, h } = anchorRect;
      return [
        project({ x, y }),
        project({ x: x + w, y }),
        project({ x: x + w, y: y + h }),
        project({ x, y: y + h }),
      ];
    }
    // Whitebox drafting guide: 1px dashed hairline + 4 solid accent corner
    // squares locked to the projected anchor. It rides the push-in and fades
    // as the frame swells past the viewport edge.
    const guideAlpha = direction === "in"
      ? 1 - smoothstep((rawU - 0.55) / 0.4)
      : smoothstep((rawU - 0.05) / 0.4);
    function drawGuide(ctx, {
      color = "#00C4FF",
      line = "rgba(16,18,22,0.42)",
      dash = [6, 5],
      corner = 10,
      alpha = 1,
      inset = 12, // positive = guide floats just outside the frame, like s.guide()
    } = {}) {
      const pts = anchorCorners();
      const a = clamp01(alpha * guideAlpha);
      if (!pts || !ctx || a <= 0.001) return null;
      const ccx = (pts[0].x + pts[2].x) * 0.5, ccy = (pts[0].y + pts[2].y) * 0.5;
      const q = pts.map(p => {
        const dx = p.x - ccx, dy = p.y - ccy, len = Math.hypot(dx, dy) || 1;
        return { x: p.x + dx / len * inset, y: p.y + dy / len * inset };
      });
      ctx.save();
      ctx.globalAlpha *= a;
      ctx.strokeStyle = line;
      ctx.lineWidth = 1;
      ctx.setLineDash?.(dash);
      ctx.beginPath();
      ctx.moveTo(q[0].x, q[0].y);
      for (let i = 1; i < 4; i++) ctx.lineTo(q[i].x, q[i].y);
      ctx.closePath();
      ctx.stroke();
      ctx.setLineDash?.([]);
      ctx.fillStyle = color;
      for (const p of q) ctx.fillRect(Math.round(p.x - corner / 2), Math.round(p.y - corner / 2), corner, corner);
      ctx.restore();
      return q;
    }

    return {
      t,
      u: rawU,
      p,
      zoom,
      incomingScale,
      zFull,
      focusX,
      focusY,
      anchorX: pt.x,
      anchorY: pt.y,
      velocity,
      blur,
      bgBlur,
      fgBlur,
      roll: rollDeg,
      outAlpha,
      inAlpha,
      cameraPose: { x: focusX, y: focusY, zoom, yaw: 0, pitch: 0, roll: rollDeg },
      apply,
      applyOuter: apply,
      applyInner,
      applyIncoming,
      applyOutgoing,
      project,
      projectInner,
      anchorCorners,
      guideAlpha,
      drawGuide,
    };
  }

  /**
   * 2. dotMatrixField(c, w, h, t, opts)
   * Dot-matrix spatial field & 3D floating image/card sea expansion/collapse primitive.
   * mode: "grid" | "expand" | "sea" | "collapse"
   * Exact loop closure: (mode="expand", progress=0) matches (mode="collapse", progress=1).
   */
  function dotMatrixField(c, w, h, t, {
    x = 0,
    y = 0,
    cols = 12,
    rows = 7,
    mode = "grid",
    progress = 1,
    dark = false,
    color = null,
    accent = "#00C4FF",
    surface = null,
    borderColor = null,
    dotRadius = 3.4,
    frameWidth = null,
    frameHeight = null,
    frameRadius = 12,
    paddingX = null,
    paddingY = null,
    focusIndex = -1,
    items = null,
    depth = 0.42,
    drift = 1,
    seed = 17,
    opacity = 1,
  } = {}) {
    if (!c || !(w > 0 && h > 0) || !Number.isFinite(t)) {
      throw RangeError("invalid dotMatrixField arguments");
    }
    const validModes = ["grid", "expand", "sea", "collapse"];
    if (!validModes.includes(mode)) {
      throw RangeError("invalid dotMatrixField mode: " + mode);
    }
    const nCols = Math.max(1, Math.round(cols));
    const nRows = Math.max(1, Math.round(rows));
    const rawP = clamp01(progress);
    const morph = mode === "grid"
      ? 0
      : mode === "sea"
        ? 1
        : mode === "expand"
          ? smoothstep(rawP)
          : 1 - smoothstep(rawP);

    const padX = paddingX ?? w * 0.08;
    const padY = paddingY ?? h * 0.11;
    const usableW = Math.max(1, w - padX * 2);
    const usableH = Math.max(1, h - padY * 2);
    const stepX = nCols > 1 ? usableW / (nCols - 1) : 0;
    const stepY = nRows > 1 ? usableH / (nRows - 1) : 0;
    const cx = x + w * 0.5;
    const cy = y + h * 0.5;

    const fw = frameWidth ?? Math.max(36, (nCols > 1 ? stepX * 0.82 : usableW * 0.34));
    const fh = frameHeight ?? Math.max(26, (nRows > 1 ? stepY * 0.78 : usableH * 0.34));

    const dotFill = color ?? (dark ? "rgba(232,240,248,0.42)" : "rgba(18,24,32,0.22)");
    const cardFill = surface ?? (dark ? "#1B212A" : "#FFFFFF");
    const cardStroke = borderColor ?? (dark ? "rgba(255,255,255,0.16)" : "rgba(18,24,32,0.13)");

    let focusFlat = -1;
    if (Array.isArray(focusIndex) && focusIndex.length === 2) {
      focusFlat = Math.round(focusIndex[1]) * nCols + Math.round(focusIndex[0]);
    } else if (Number.isInteger(focusIndex) && focusIndex >= 0) {
      focusFlat = focusIndex;
    }

    const cells = [];
    for (let j = 0; j < nRows; j++) {
      for (let i = 0; i < nCols; i++) {
        const idx = j * nCols + i;
        const gx = nCols > 1 ? x + padX + i * stepX : cx;
        const gy = nRows > 1 ? y + padY + j * stepY : cy;

        const h1 = hash(idx * 3 + 1, seed);
        const h2 = hash(idx * 3 + 2, seed);
        const h3 = hash(idx * 3 + 3, seed);
        const isFocus = idx === focusFlat;

        // Deterministic 3D depth plane for floating sea (-1..+1, focus sits cleanly near front).
        const zPlane = isFocus ? 0.65 : (h3 * 2 - 1);
        const persp = 1 + morph * depth * zPlane * 0.55;

        const floatX = drift * morph * (12 + 16 * h1) * Math.sin(t * (0.85 + h2 * 0.5) + h1 * Math.PI * 2);
        const floatY = drift * morph * (10 + 14 * h2) * Math.cos(t * (0.75 + h1 * 0.5) + h3 * Math.PI * 2);
        const microBreath = drift * (1 - morph) * 2.2 * Math.sin(t * 1.6 + i * 0.55 + j * 0.42);

        const px = cx + (gx - cx) * persp + floatX;
        const py = cy + (gy - cy) * persp + floatY + microBreath;

        const targetW = fw * persp * (isFocus ? 1.18 : 1);
        const targetH = fh * persp * (isFocus ? 1.18 : 1);
        const dSize = dotRadius * 2 * (isFocus ? 1.55 : 1);
        const cw = lerp(dSize, targetW, morph);
        const ch = lerp(dSize, targetH, morph);
        const rad = lerp(Math.min(cw, ch) * 0.5, Math.min(frameRadius * persp, cw * 0.5, ch * 0.5), morph);
        const alpha = clamp01(opacity * lerp(isFocus ? 1 : 0.72 + 0.28 * h1, isFocus ? 1 : 0.52 + 0.48 * ((zPlane + 1) * 0.5), morph));

        cells.push({
          idx, i, j, isFocus, z: zPlane, persp,
          x: px - cw * 0.5, y: py - ch * 0.5, w: cw, h: ch, cx: px, cy: py, r: rad, alpha,
          h1, h2,
        });
      }
    }

    // Back-to-front draw order when frames overlap in 3D sea.
    const ordered = morph > 0.01 ? [...cells].sort((a, b) => a.z - b.z || a.idx - b.idx) : cells;
    let focusRect = null;

    c.save();
    for (const cell of ordered) {
      if (cell.isFocus) {
        focusRect = { x: cell.x, y: cell.y, w: cell.w, h: cell.h, cx: cell.cx, cy: cell.cy, r: cell.r };
      }
      c.save();
      c.globalAlpha *= cell.alpha;

      if (morph <= 0.015) {
        c.fillStyle = cell.isFocus ? accent : dotFill;
        c.beginPath();
        c.arc(cell.cx, cell.cy, cell.w * 0.5, 0, Math.PI * 2);
        c.fill();
        if (cell.isFocus) {
          c.strokeStyle = rgba(accent, 0.35);
          c.lineWidth = 2;
          c.beginPath();
          c.arc(cell.cx, cell.cy, cell.w * 0.95 + 2 * Math.sin(t * 3.2), 0, Math.PI * 2);
          c.stroke();
        }
        c.restore();
        continue;
      }

      // Expanded 3D floating tile/frame.
      c.beginPath();
      c.roundRect(cell.x, cell.y, cell.w, cell.h, cell.r);
      c.save();
      c.shadowColor = dark ? "rgba(0,0,0,0.28)" : "rgba(12,18,28,0.06)";
      c.shadowBlur = (6 + 9 * Math.max(0, cell.z + 0.5)) * morph;
      c.shadowOffsetY = (2.5 + 4.5 * Math.max(0, cell.z + 0.5)) * morph;
      c.fillStyle = cardFill;
      c.fill();
      c.restore();

      const item = Array.isArray(items) && items.length ? items[cell.idx % items.length] : null;
      if (item) {
        c.save();
        c.beginPath();
        c.roundRect(cell.x, cell.y, cell.w, cell.h, cell.r);
        c.clip();
        if (typeof item === "function") {
          item(c, { x: cell.x, y: cell.y, w: cell.w, h: cell.h, r: cell.r }, cell);
        } else if (item.naturalWidth || item.width) {
          const iw = item.naturalWidth || item.width;
          const ih = item.naturalHeight || item.height;
          const scale = Math.max(cell.w / iw, cell.h / ih);
          const sw = cell.w / scale;
          const sh = cell.h / scale;
          c.drawImage(item, (iw - sw) * 0.5, (ih - sh) * 0.5, sw, sh, cell.x, cell.y, cell.w, cell.h);
        }
        c.restore();
      } else {
        // Minimal editorial internal geometry so frames look crafted even without images.
        const inset = Math.max(5, Math.min(cell.w, cell.h) * 0.14);
        const bandH = Math.max(3, cell.h * 0.12);
        c.fillStyle = cell.isFocus
          ? rgba(accent, 0.24 * morph)
          : dark
            ? "rgba(255,255,255,0.06)"
            : "rgba(18,24,32,0.05)";
        c.beginPath();
        c.roundRect(cell.x + inset, cell.y + inset, cell.w - inset * 2, cell.h - inset * 2 - bandH - 4, Math.max(2, cell.r * 0.45));
        c.fill();

        c.fillStyle = cell.isFocus ? accent : (dark ? "rgba(255,255,255,0.2)" : "rgba(18,24,32,0.16)");
        c.beginPath();
        c.roundRect(cell.x + inset, cell.y + cell.h - inset - bandH, (cell.w - inset * 2) * (0.45 + 0.35 * cell.h1), bandH, bandH * 0.5);
        c.fill();
      }

      c.strokeStyle = cell.isFocus ? accent : cardStroke;
      c.lineWidth = cell.isFocus ? 2.2 : 1.1;
      c.beginPath();
      c.roundRect(cell.x, cell.y, cell.w, cell.h, cell.r);
      c.stroke();
      c.restore();
    }
    c.restore();

    return {
      count: cells.length,
      cols: nCols,
      rows: nRows,
      morph,
      focusRect,
      points: cells.map(cell => ({ x: cell.cx, y: cell.cy, w: cell.w, h: cell.h, z: cell.z })),
    };
  }

  /**
   * 3. layeredParallax(c, layers, t, opts)
   * Multi-plane layered parallax & text-sandwich compositing (bg -> mid giant display type -> fg subject).
   */
  function layeredParallax(c, layers, t, {
    w = 1920,
    h = 1080,
    pan = { x: 0, y: 0 },
    drift = { x: 24, y: 10 },
    freq = 0.52,
    zoom = 1,
    refDepth = 0.5,
    pivot = null,
    clipRect = null,
    color = "#070809",
    accent = "#00C4FF",
  } = {}) {
    if (!c || !layers || !Number.isFinite(t)) {
      throw RangeError("invalid layeredParallax arguments");
    }
    const roleDepth = { bg: 0.2, mid: 0.58, fg: 1.0, overlay: 1.28 };
    let list;
    if (Array.isArray(layers)) {
      list = layers.filter(Boolean).map((layer, idx) => ({
        role: layer.role ?? (idx === 0 ? "bg" : idx === 1 ? "mid" : "fg"),
        depth: Number.isFinite(layer.depth) ? layer.depth : (roleDepth[layer.role] ?? (0.2 + idx * 0.38)),
        orderIdx: idx,
        ...layer,
      }));
    } else if (typeof layers === "object") {
      list = [];
      for (const role of ["bg", "mid", "fg", "overlay"]) {
        const entry = layers[role];
        if (!entry) continue;
        const normalized = typeof entry === "function" ? { draw: entry } : entry;
        list.push({
          role,
          depth: Number.isFinite(normalized.depth) ? normalized.depth : roleDepth[role],
          orderIdx: list.length,
          ...normalized,
        });
      }
    } else {
      throw RangeError("layeredParallax layers must be an array or { bg, mid, fg } object");
    }

    list.sort((a, b) => a.depth - b.depth || a.orderIdx - b.orderIdx);

    const panVec = typeof pan === "function" ? pan(t) : pan;
    const panX = Number.isFinite(panVec?.x) ? panVec.x : 0;
    const panY = Number.isFinite(panVec?.y) ? panVec.y : 0;
    const driftX = typeof drift === "number" ? drift : (drift?.x ?? 0);
    const driftY = typeof drift === "number" ? drift * 0.45 : (drift?.y ?? 0);
    const swayX = driftX * Math.sin(t * freq * Math.PI * 2);
    const swayY = driftY * Math.cos(t * freq * Math.PI * 1.43);

    const pivX = pivot?.x ?? w * 0.5;
    const pivY = pivot?.y ?? h * 0.5;

    const transforms = [];
    c.save();
    if (clipRect) {
      assertRect(clipRect, "layeredParallax clipRect");
      c.beginPath();
      c.roundRect(clipRect.x, clipRect.y, clipRect.w, clipRect.h, clipRect.r ?? 0);
      c.clip();
    }

    for (const layer of list) {
      const alpha = layer.opacity ?? 1;
      if (alpha <= 0.001) continue;
      const dx = (panX + swayX) * (layer.depth - refDepth);
      const dy = (panY + swayY) * (layer.depth - refDepth);
      const scale = (layer.scale ?? 1) * (1 + (zoom - 1) * layer.depth);
      const info = { role: layer.role, depth: layer.depth, dx, dy, scale, t, w, h };
      transforms.push(info);

      c.save();
      c.globalAlpha *= clamp01(alpha);
      c.translate(pivX + dx, pivY + dy);
      c.scale(scale, scale);
      c.translate(-pivX, -pivY);

      if (typeof layer.draw === "function") {
        layer.draw(c, info);
      } else if (layer.image && (layer.image.naturalWidth || layer.image.width)) {
        const r = layer.rect ?? { x: 0, y: 0, w, h };
        const iw = layer.image.naturalWidth || layer.image.width;
        const ih = layer.image.naturalHeight || layer.image.height;
        const fit = layer.fit ?? "cover";
        if (fit === "contain") {
          const s = Math.min(r.w / iw, r.h / ih);
          const dw = iw * s, dh = ih * s;
          c.drawImage(layer.image, r.x + (r.w - dw) * 0.5, r.y + (r.h - dh) * 0.5, dw, dh);
        } else {
          const s = Math.max(r.w / iw, r.h / ih);
          const sw = r.w / s, sh = r.h / s;
          c.drawImage(layer.image, (iw - sw) * 0.5, (ih - sh) * 0.5, sw, sh, r.x, r.y, r.w, r.h);
        }
      } else if (typeof layer.text === "string") {
        const opts = layer.textOpts ?? {};
        if (O.type && typeof O.type.draw === "function") {
          O.type.draw(c, {
            text: layer.text,
            tier: opts.tier ?? "display",
            shortSide: Math.min(w, h),
            x: opts.x ?? w * 0.5,
            y: opts.y ?? h * 0.5,
            align: opts.align ?? "center",
            color: opts.color ?? color,
            accent: opts.accent ?? accent,
            u: opts.u ?? 1,
            mode: opts.mode ?? "rise",
            ...opts,
          });
        } else {
          const fs = opts.size ?? Math.round(Math.min(w, h) * 0.24);
          c.font = `${opts.weight ?? 700} ${fs}px ${opts.font ?? sans}`;
          c.fillStyle = opts.color ?? color;
          c.textAlign = opts.align ?? "center";
          c.textBaseline = "middle";
          c.fillText(layer.text, opts.x ?? w * 0.5, opts.y ?? h * 0.5);
        }
      }
      c.restore();
    }

    c.restore();
    return {
      order: transforms.map(tr => tr.role),
      transforms,
    };
  }

  /**
   * 4. rippleMask(c, origin, progress, drawBefore, drawAfter, opts)
   * Radial ripple mask expansion centered on a click/focus point for theme swap,
   * dark-mode toggle, or local state reversal.
   */
  function rippleMask(c, origin, progress, drawBefore, drawAfter, {
    bounds = null,
    maxRadius = null,
    minRadius = 0,
    curve = "smooth",
    ringColor = "#00C4FF",
    ringWidth = 4,
    ringGlow = 14,
    echo = true,
  } = {}) {
    if (!c || !origin || !Number.isFinite(origin.x) || !Number.isFinite(origin.y) || !Number.isFinite(progress)) {
      throw RangeError("invalid rippleMask arguments");
    }
    const rect = bounds ?? { x: 0, y: 0, w: c.canvas?.width || 1920, h: c.canvas?.height || 1080 };
    const corners = [
      [rect.x, rect.y],
      [rect.x + rect.w, rect.y],
      [rect.x, rect.y + rect.h],
      [rect.x + rect.w, rect.y + rect.h],
    ];
    const autoMax = Math.max(...corners.map(([cx, cy]) => Math.hypot(cx - origin.x, cy - origin.y))) + 8;
    const endR = Number.isFinite(maxRadius) && maxRadius > 0 ? maxRadius : autoMax;
    const startR = Math.max(0, Number.isFinite(minRadius) ? minRadius : 0);

    const u = clamp01(progress);
    const shaped = resolveCurve(curve, "smooth")(u);
    const radius = lerp(startR, endR, shaped);

    if (u <= 0) {
      if (drawBefore) {
        c.save();
        drawBefore(c);
        c.restore();
      }
      return { origin: { x: origin.x, y: origin.y }, progress: 0, shaped: 0, radius: startR, maxRadius: endR };
    }

    if (u >= 1) {
      if (drawAfter) {
        c.save();
        drawAfter(c);
        c.restore();
      }
      return { origin: { x: origin.x, y: origin.y }, progress: 1, shaped: 1, radius: endR, maxRadius: endR };
    }

    if (drawBefore) {
      c.save();
      drawBefore(c);
      c.restore();
    }

    if (drawAfter && radius > 0.25) {
      c.save();
      c.beginPath();
      c.arc(origin.x, origin.y, radius, 0, Math.PI * 2);
      c.clip();
      drawAfter(c);
      c.restore();
    }

    if (ringColor && ringWidth > 0 && radius > 0.5) {
      const fade = Math.sin(Math.PI * u);
      c.save();
      c.globalAlpha *= clamp01(fade * 1.15);
      c.strokeStyle = ringColor;
      c.lineWidth = ringWidth * (0.65 + 0.55 * fade);
      if (ringGlow > 0) {
        c.shadowColor = ringColor;
        c.shadowBlur = ringGlow;
      }
      c.beginPath();
      c.arc(origin.x, origin.y, radius, 0, Math.PI * 2);
      c.stroke();

      if (echo && radius > 18) {
        c.shadowBlur = 0;
        c.globalAlpha *= 0.34;
        c.lineWidth = Math.max(1, ringWidth * 0.45);
        c.beginPath();
        c.arc(origin.x, origin.y, Math.max(1, radius - 14 - 16 * shaped), 0, Math.PI * 2);
        c.stroke();
      }
      c.restore();
    }

    return { origin: { x: origin.x, y: origin.y }, progress: u, shaped, radius, maxRadius: endR };
  }

  /**
   * 5. lenticularCard(c, rect, tilt, drawFaces, opts)
   * 3D lenticular grating card flip across 2–4 faces/media with fine optical flutes
   * and zero strip tearing at resting stops.
   */
  function lenticularCard(c, rect, tilt, drawFaces, {
    strips = 28,
    axis = "x",
    radius = null,
    sheen = 0.22,
    restSnap = 0.045,
    perspective = 0.1,
    degrees = null,
    borderColor = "rgba(18,23,28,0.16)",
    shadow = true,
  } = {}) {
    assertRect(rect, "lenticularCard rect");
    if (!c || !Array.isArray(drawFaces) || drawFaces.length < 2 || drawFaces.length > 4) {
      throw RangeError("lenticularCard requires 2 to 4 face renderers");
    }
    if (!Number.isFinite(tilt)) throw RangeError("invalid lenticularCard tilt");
    if (axis !== "x" && axis !== "y") throw RangeError("lenticularCard axis must be 'x' or 'y'");

    const count = drawFaces.length;
    const rawU = Number.isFinite(degrees) && degrees > 0
      ? clamp01((tilt + degrees) / (2 * degrees))
      : clamp01(tilt);

    const scaled = rawU * (count - 1);
    const idxA = Math.min(count - 2, Math.floor(scaled));
    const idxB = idxA + 1;
    const localMix = scaled - idxA;

    const snap = Math.max(0, Math.min(0.24, restSnap));
    let mix = 0;
    let resting = false;
    let activeIndex = idxA;
    if (localMix <= snap) {
      mix = 0;
      resting = true;
      activeIndex = idxA;
    } else if (localMix >= 1 - snap) {
      mix = 1;
      resting = true;
      activeIndex = idxB;
    } else {
      mix = smoothstep((localMix - snap) / Math.max(1e-6, 1 - 2 * snap));
      activeIndex = mix < 0.5 ? idxA : idxB;
    }

    const r = radius ?? rect.r ?? 20;
    const nStrips = Math.max(6, Math.round(strips));
    const localRect = { x: rect.x, y: rect.y, w: rect.w, h: rect.h, r };
    const cx = rect.x + rect.w * 0.5;
    const cy = rect.y + rect.h * 0.5;

    // Subtle foreshortening during active flip, exact 1:1 scale when resting.
    const flipEnergy = Math.sin(Math.PI * mix);
    const squeeze = 1 - Math.max(0, perspective) * flipEnergy;

    function paintFace(face, faceIdx) {
      if (typeof face === "function") {
        face(c, localRect, { index: faceIdx, tilt: rawU, mix, resting });
      } else if (face && (face.naturalWidth || face.width)) {
        const iw = face.naturalWidth || face.width;
        const ih = face.naturalHeight || face.height;
        const s = Math.max(rect.w / iw, rect.h / ih);
        const sw = rect.w / s, sh = rect.h / s;
        c.drawImage(face, (iw - sw) * 0.5, (ih - sh) * 0.5, sw, sh, rect.x, rect.y, rect.w, rect.h);
      }
    }

    c.save();
    if (!resting && squeeze < 0.9999) {
      c.translate(cx, cy);
      if (axis === "x") c.scale(squeeze, 1);
      else c.scale(1, squeeze);
      c.translate(-cx, -cy);
    }

    if (shadow) {
      c.save();
      c.beginPath();
      c.roundRect(rect.x, rect.y, rect.w, rect.h, r);
      c.shadowColor = "rgba(10,14,22,0.08)";
      c.shadowBlur = 16 + 8 * flipEnergy;
      c.shadowOffsetY = 6 + 4 * flipEnergy;
      c.fillStyle = "rgba(255,255,255,0.01)";
      c.fill();
      c.restore();
    }

    c.save();
    c.beginPath();
    c.roundRect(rect.x, rect.y, rect.w, rect.h, r);
    c.clip();

    if (resting) {
      // Zero tearing at resting stops: render one completely clean un-sliced face.
      paintFace(drawFaces[activeIndex], activeIndex);
    } else {
      // Base face A, then fine optical lenticular flutes revealing face B.
      paintFace(drawFaces[idxA], idxA);

      c.save();
      c.beginPath();
      const span = axis === "x" ? rect.w : rect.h;
      const step = span / nStrips;
      for (let i = 0; i < nStrips; i++) {
        // Gentle wave lead across card simulates viewing angle across lenticular lenses.
        const posFrac = nStrips > 1 ? i / (nStrips - 1) : 0.5;
        const fluteMix = clamp01((mix - (posFrac - 0.5) * 0.16) / 0.84);
        if (fluteMix <= 0.002) continue;
        const slit = step * fluteMix;
        if (axis === "x") {
          c.rect(rect.x + i * step, rect.y, slit, rect.h);
        } else {
          c.rect(rect.x, rect.y + i * step, rect.w, slit);
        }
      }
      c.clip();
      paintFace(drawFaces[idxB], idxB);
      c.restore();

      // Subtle cylindrical flute refraction highlights during active tilt.
      if (sheen > 0) {
        c.save();
        const highlightAlpha = sheen * flipEnergy;
        const grad = axis === "x"
          ? c.createLinearGradient(rect.x, rect.y, rect.x + rect.w, rect.y)
          : c.createLinearGradient(rect.x, rect.y, rect.x, rect.y + rect.h);
        const peak = clamp01(0.15 + 0.7 * mix);
        grad.addColorStop(Math.max(0, peak - 0.22), "rgba(255,255,255,0)");
        grad.addColorStop(peak, `rgba(255,255,255,${highlightAlpha.toFixed(4)})`);
        grad.addColorStop(Math.min(1, peak + 0.22), "rgba(255,255,255,0)");
        c.fillStyle = grad;
        c.fillRect(rect.x, rect.y, rect.w, rect.h);

        c.strokeStyle = `rgba(255,255,255,${(highlightAlpha * 0.32).toFixed(4)})`;
        c.lineWidth = 1;
        for (let i = 1; i < nStrips; i++) {
          c.beginPath();
          if (axis === "x") {
            const sx = rect.x + i * (rect.w / nStrips);
            c.moveTo(sx, rect.y);
            c.lineTo(sx, rect.y + rect.h);
          } else {
            const sy = rect.y + i * (rect.h / nStrips);
            c.moveTo(rect.x, sy);
            c.lineTo(rect.x + rect.w, sy);
          }
          c.stroke();
        }
        c.restore();
      }
    }
    c.restore();

    if (borderColor) {
      c.strokeStyle = borderColor;
      c.lineWidth = 1.5;
      c.beginPath();
      c.roundRect(rect.x, rect.y, rect.w, rect.h, r);
      c.stroke();
    }
    c.restore();

    return { activeIndex, nextIndex: idxB, mix, resting, strips: nStrips, tilt: rawU };
  }

  // =========================================================================
  // B. Optional Themeable Product Interaction Atoms (software / AI films only)
  // =========================================================================

  // Sample a point at normalized arc fraction s in [0, 1] along a rounded-rect perimeter
  // starting from the left-middle and moving clockwise (dir = +1) or counter-clockwise (dir = -1).
  function sampleRoundedRectPerimeter(rect, r, s, dir = 1) {
    const { x, y, w, h } = rect;
    const rad = Math.max(0, Math.min(r, w * 0.5, h * 0.5));
    const straightX = Math.max(0, w - 2 * rad);
    const straightY = Math.max(0, h - 2 * rad);
    const arcLen = Math.PI * 0.5 * rad;
    const halfY = straightY * 0.5;
    // Half-perimeter from left-middle to right-middle along top (dir=+1) or bottom (dir=-1).
    const total = halfY + arcLen + straightX + arcLen + halfY;
    let d = clamp01(s) * total;

    if (d <= halfY) {
      return { x, y: y + h * 0.5 - dir * d };
    }
    d -= halfY;
    if (d <= arcLen) {
      const a = arcLen > 0 ? (d / arcLen) * (Math.PI * 0.5) : 0;
      const cx = x + rad;
      const cy = dir > 0 ? y + rad : y + h - rad;
      return {
        x: cx - Math.cos(a) * rad,
        y: cy - dir * Math.sin(a) * rad,
      };
    }
    d -= arcLen;
    if (d <= straightX) {
      return {
        x: x + rad + d,
        y: dir > 0 ? y : y + h,
      };
    }
    d -= straightX;
    if (d <= arcLen) {
      const a = arcLen > 0 ? (d / arcLen) * (Math.PI * 0.5) : 0;
      const cx = x + w - rad;
      const cy = dir > 0 ? y + rad : y + h - rad;
      return {
        x: cx + Math.sin(a) * rad,
        y: cy - dir * Math.cos(a) * rad,
      };
    }
    d -= arcLen;
    return {
      x: x + w,
      y: dir > 0 ? y + rad + d : y + h - rad - d,
    };
  }

  function computeNaturalTypedCount(chars, progress, seed = 41) {
    const n = chars.length;
    if (!n || progress <= 0) return 0;
    if (progress >= 1) return n;
    const weights = [];
    let sum = 0;
    for (let i = 0; i < n; i++) {
      const ch = chars[i];
      const pause = /[\s,，。、：:；;!?！？]/.test(ch) ? 2.15 : 1;
      const jitter = 0.72 + 0.56 * hash(i + 1, seed);
      const w = pause * jitter;
      sum += w;
      weights.push(sum);
    }
    const target = clamp01(progress) * sum;
    let count = 0;
    while (count < n && weights[count] <= target) count++;
    return count;
  }

  /**
   * 6. promptBar(c, rect, state, theme)
   * High-fidelity AI command bar with attachment spring-pop, non-uniform human typing,
   * dual cool/warm perimeter light beams converging onto the send button with ripple,
   * send->stop square morph, and automatic light/dark theming.
   */
  function promptBar(c, rect, state = {}, theme = {}) {
    assertRect(rect, "promptBar rect");
    if (!c) throw RangeError("invalid promptBar context");

    const dark = Boolean(theme.dark);
    const accent = theme.accent ?? "#00C4FF";
    const cool = theme.cool ?? accent;
    // Light whitebox is the default: pure white face, 1px pale-grey rim, ink
    // text, and a highlight beam derived from the accent (no off-brand orange).
    const accentRgb = parseHex(accent);
    const highlight = `#${accentRgb.map(v => Math.round(v + (255 - v) * 0.55).toString(16).padStart(2, "0")).join("")}`;
    const warm = theme.warm ?? theme.highlight ?? (dark ? "#FF8A3D" : highlight);
    const surface = theme.surface ?? (dark ? "#171A20" : "#FFFFFF");
    const ink = theme.ink ?? (dark ? "#F4F7FA" : "#101216");
    const muted = theme.muted ?? (dark ? "rgba(244,247,250,0.44)" : "#9AA3AE");
    const border = theme.border ?? (dark ? "rgba(255,255,255,0.16)" : "#DCE2EA");
    const onAccent = theme.onAccent ?? (O.contrastInk ? O.contrastInk(accent, "#070809") : "#070809");

    const r = rect.r ?? Math.min(rect.h * 0.5, 28);
    const text = String(state.text ?? "");
    const chars = [...text];
    const placeholder = state.placeholder ?? "输入你的创意指令…";
    const t = Number.isFinite(state.t) ? state.t : 0;
    const seed = state.seed ?? 41;

    let typedCount;
    if (Number.isInteger(state.typedChars)) {
      typedCount = Math.max(0, Math.min(chars.length, state.typedChars));
    } else if (Number.isFinite(state.typeProgress)) {
      typedCount = computeNaturalTypedCount(chars, state.typeProgress, seed);
    } else {
      const start = state.typeStart ?? 0;
      const end = state.typeEnd ?? 1.4;
      const p = end > start ? clamp01((t - start) / (end - start)) : 1;
      typedCount = computeNaturalTypedCount(chars, p, seed);
    }
    const visibleText = chars.slice(0, typedCount).join("");
    const sendMix = typeof state.sending === "boolean" ? (state.sending ? 1 : 0) : clamp01(state.sending ?? 0);
    const beamU = clamp01(state.beam ?? 0);
    const rippleU = clamp01(state.ripple ?? 0);
    const focusU = clamp01(state.focus ?? 1);

    const pad = Math.max(12, Math.round(rect.h * 0.16));
    const btnR = Math.max(16, Math.round((rect.h - pad * 2) * 0.5));
    const btnCx = rect.x + rect.w - pad - btnR;
    const btnCy = rect.y + rect.h * 0.5;

    c.save();
    // Base elevated container (crisp, airy contact lift without dark smog).
    c.save();
    c.beginPath();
    c.roundRect(rect.x, rect.y, rect.w, rect.h, r);
    if (theme.shadow !== false) {
      // Light: a barely-there contact shadow hugging the base, never a grey fog.
      c.shadowColor = dark ? "rgba(10,14,22,0.14)" : "rgba(16,24,36,0.06)";
      c.shadowBlur = dark ? 16 : 6;
      c.shadowOffsetY = dark ? 6 : 2;
    }
    c.fillStyle = surface;
    c.fill();
    c.restore();

    // Crisp rim border.
    c.strokeStyle = focusU > 0.1 ? (dark ? rgba(accent, 0.28 * focusU) : border) : border;
    c.lineWidth = dark ? 1.5 : 1;
    c.beginPath();
    c.roundRect(rect.x, rect.y, rect.w, rect.h, r);
    c.stroke();

    // Dual cool/warm (or brand) light beams racing along top & bottom borders toward Send button.
    if (beamU > 0.002 && beamU < 0.998) {
      const beamAlpha = Math.sin(Math.PI * beamU);
      const tailLen = 0.28;
      const steps = 20;
      for (const [dir, beamColor] of [[1, cool], [-1, warm]]) {
        c.save();
        c.lineCap = "round";
        for (let k = 0; k < steps; k++) {
          const frac = k / steps;
          const s0 = clamp01(beamU - tailLen * (1 - frac));
          const s1 = clamp01(beamU - tailLen * (1 - (k + 1) / steps));
          if (s1 <= s0 + 1e-4) continue;
          const p0 = sampleRoundedRectPerimeter(rect, r, s0, dir);
          const p1 = sampleRoundedRectPerimeter(rect, r, s1, dir);
          c.strokeStyle = rgba(beamColor, beamAlpha * frac * 0.95);
          c.lineWidth = 2 + 2.8 * frac;
          if (k > steps - 5) {
            c.shadowColor = beamColor;
            c.shadowBlur = 12;
          }
          c.beginPath();
          c.moveTo(p0.x, p0.y);
          c.lineTo(p1.x, p1.y);
          c.stroke();
        }
        c.restore();
      }
    }

    // Optional dragged-in thumbnail chip with spring overshoot pop-in.
    let textLeft = rect.x + pad * 1.4;
    let attachmentRect = null;
    if (state.attachment) {
      const att = state.attachment;
      const rawPop = clamp01(att.pop ?? 1);
      const springPop = O.springStep ? O.springStep(rawPop * 0.42, 18, 0.62) : smoothstep(rawPop);
      const chipH = rect.h - pad * 1.75;
      const chipW = Math.round(chipH * (att.aspect ?? 1.15));
      const chipX = rect.x + pad;
      const chipY = rect.y + (rect.h - chipH) * 0.5;
      attachmentRect = { x: chipX, y: chipY, w: chipW, h: chipH };
      if (springPop > 0.01) {
        c.save();
        c.translate(chipX + chipW * 0.5, chipY + chipH * 0.5);
        c.scale(springPop, springPop);
        c.translate(-(chipX + chipW * 0.5), -(chipY + chipH * 0.5));
        const chipR = Math.min(12, chipH * 0.24);
        c.beginPath();
        c.roundRect(chipX, chipY, chipW, chipH, chipR);
        c.clip();
        if (typeof att.draw === "function") {
          att.draw(c, { x: chipX, y: chipY, w: chipW, h: chipH, r: chipR });
        } else if (att.image && (att.image.naturalWidth || att.image.width)) {
          const iw = att.image.naturalWidth || att.image.width;
          const ih = att.image.naturalHeight || att.image.height;
          const sc = Math.max(chipW / iw, chipH / ih);
          const sw = chipW / sc, sh = chipH / sc;
          c.drawImage(att.image, (iw - sw) * 0.5, (ih - sh) * 0.5, sw, sh, chipX, chipY, chipW, chipH);
        } else {
          const grad = c.createLinearGradient(chipX, chipY, chipX + chipW, chipY + chipH);
          grad.addColorStop(0, att.color ?? accent);
          grad.addColorStop(1, dark ? "#2C3545" : "#DCE8F2");
          c.fillStyle = grad;
          c.fillRect(chipX, chipY, chipW, chipH);
        }
        c.strokeStyle = dark ? "rgba(255,255,255,0.28)" : border;
        c.lineWidth = dark ? 1.2 : 1;
        c.strokeRect(chipX, chipY, chipW, chipH);
        c.restore();
      }
      textLeft = chipX + chipW * Math.max(0.15, clamp01(springPop)) + pad;
    }

    // Command text & deterministic caret.
    const fontSize = Math.max(20, Math.round(rect.h * 0.34));
    const maxTextW = Math.max(40, btnCx - btnR - pad - textLeft);
    c.save();
    c.beginPath();
    c.rect(textLeft - 4, rect.y + 4, maxTextW + 10, rect.h - 8);
    c.clip();
    c.font = `520 ${fontSize}px ${sans}`;
    c.textAlign = "left";
    c.textBaseline = "middle";
    const displayStr = visibleText || placeholder;
    c.fillStyle = visibleText ? ink : muted;
    c.fillText(displayStr, textLeft, btnCy, maxTextW);
    const measuredW = visibleText ? Math.min(maxTextW, c.measureText(visibleText).width) : 0;
    const caretX = textLeft + measuredW + 4;
    if (state.caret !== false && sendMix < 0.2) {
      const blink = 0.55 + 0.45 * Math.cos(t * Math.PI * 3.2);
      c.fillStyle = rgba(accent, blink);
      c.fillRect(caretX, btnCy - fontSize * 0.54, 2.5, fontSize * 1.08);
    }
    c.restore();

    // Expanding convergence ripple around send button.
    if (rippleU > 0.005 && rippleU < 0.995) {
      const ripR = btnR + rippleU * btnR * 2.2;
      c.save();
      c.globalAlpha *= (1 - rippleU) * 0.72;
      c.strokeStyle = accent;
      c.lineWidth = 3 * (1 - rippleU * 0.5);
      c.beginPath();
      c.arc(btnCx, btnCy, ripR, 0, Math.PI * 2);
      c.stroke();
      c.restore();
    }

    // Send / Stop circular button.
    const btnBg = sendMix > 0.5 ? (dark ? "#F4F7FA" : "#12161B") : accent;
    const btnFg = sendMix > 0.5 ? (dark ? "#12161B" : "#FFFFFF") : onAccent;
    c.save();
    c.fillStyle = btnBg;
    c.beginPath();
    c.arc(btnCx, btnCy, btnR, 0, Math.PI * 2);
    c.fill();

    // Morph icon: upward arrow (sendMix = 0) -> rounded stop square (sendMix = 1).
    if (sendMix < 0.98) {
      c.save();
      c.globalAlpha *= 1 - smoothstep(sendMix * 1.4);
      const s = btnR * 0.42;
      c.strokeStyle = btnFg;
      c.lineWidth = Math.max(2.4, btnR * 0.13);
      c.lineCap = "round";
      c.lineJoin = "round";
      c.beginPath();
      c.moveTo(btnCx, btnCy + s);
      c.lineTo(btnCx, btnCy - s);
      c.moveTo(btnCx - s * 0.75, btnCy - s * 0.15);
      c.lineTo(btnCx, btnCy - s);
      c.lineTo(btnCx + s * 0.75, btnCy - s * 0.15);
      c.stroke();
      c.restore();
    }
    if (sendMix > 0.02) {
      c.save();
      const sqScale = smoothstep((sendMix - 0.15) / 0.85);
      c.globalAlpha *= sqScale;
      const sq = btnR * 0.62 * (0.7 + 0.3 * sqScale);
      c.fillStyle = btnFg;
      c.beginPath();
      c.roundRect(btnCx - sq * 0.5, btnCy - sq * 0.5, sq, sq, Math.max(2, sq * 0.22));
      c.fill();
      c.restore();
    }
    c.restore();
    c.restore();

    return {
      visibleText,
      typedCount,
      totalChars: chars.length,
      buttonCenter: { x: btnCx, y: btnCy },
      buttonRadius: btnR,
      caretX,
      attachmentRect,
      sending: sendMix,
    };
  }

  /**
   * 7. dampedDrag(t, from, to, opts)
   * Physics-damped gesture drag trajectory calculator with magnetic detent/tick snapping.
   * Pure deterministic function of t; supports scalar numbers, {x,y}, and {x,y,w,h}.
   */
  function dampedDrag(t, from, to, {
    start = 0,
    duration = 0.8,
    detents = null,
    snapRadius = 0.085,
    snapStrength = 0.68,
    stiffness = 18,
    damping = 0.76,
    overshoot = true,
    settle = 0.24,
    arc = 0,
  } = {}) {
    if (!Number.isFinite(t) || !Number.isFinite(start) || !(duration > 0)) {
      throw RangeError("invalid dampedDrag timing");
    }
    const isScalar = typeof from === "number" && typeof to === "number";
    const isObj = !isScalar && from && to && typeof from === "object" && typeof to === "object";
    if (!isScalar && !isObj) {
      throw RangeError("dampedDrag from/to must both be numbers or coordinate objects");
    }

    const normDetents = Array.isArray(detents)
      ? detents.filter(Number.isFinite).map(clamp01).sort((a, b) => a - b)
      : [];
    const effDamping = overshoot ? Math.max(0.45, damping) : Math.max(1, damping);
    const settleFrac = clamp01(settle);
    const driveSpan = Math.max(0.2, 1 - settleFrac);

    function evaluateProgress(time) {
      if (time <= start) return { p: 0, raw: 0, detent: normDetents.includes(0) ? 0 : -1 };
      if (time >= start + duration) {
        const finalP = normDetents.length ? normDetents.reduce((best, d) => (Math.abs(1 - d) < Math.abs(1 - best) ? d : best), 1) : 1;
        const endIdx = normDetents.length ? normDetents.indexOf(finalP) : -1;
        return { p: finalP, raw: 1, detent: endIdx };
      }
      const raw = clamp01((time - start) / duration);
      const driveU = clamp01(raw / driveSpan);
      const base = resolveCurve("whip")(driveU);

      // Apply magnetic detent wells during active drag so cursor visibly snaps across ticks.
      let warped = base;
      let activeIdx = -1;
      let bestDist = Infinity;
      const rad = Math.max(0.01, snapRadius);
      for (let i = 0; i < normDetents.length; i++) {
        const d = normDetents[i];
        const dist = Math.abs(base - d);
        if (dist < bestDist) {
          bestDist = dist;
          if (dist <= rad) activeIdx = i;
        }
        const pull = Math.exp(-(((base - d) / rad) ** 2));
        warped += (d - base) * clamp01(snapStrength) * pull;
      }

      // Physical damped spring settle near release (last settleFrac of duration).
      if (settleFrac > 0 && raw > driveSpan * 0.72) {
        const target = normDetents.length
          ? normDetents.reduce((best, d) => (Math.abs(1 - d) < Math.abs(1 - best) ? d : best), 1)
          : 1;
        const localT = Math.max(0, (raw - driveSpan * 0.72) * duration);
        const spring = O.springStep ? O.springStep(localT, stiffness, effDamping) : smoothstep(raw);
        const blend = smoothstep((raw - driveSpan * 0.72) / (1 - driveSpan * 0.72));
        // Fade any tiny residual overshoot smoothly to exact target at raw -> 1.
        const settled = lerp(warped, target, spring);
        const tailLock = smoothstep((raw - 0.92) / 0.08);
        warped = lerp(lerp(warped, settled, blend), target, tailLock);
      }

      return { p: warped, raw, detent: activeIdx };
    }

    const cur = evaluateProgress(t);
    const eps = Math.min(1e-3, duration * 0.01);
    const prev = evaluateProgress(t - eps);
    const next = evaluateProgress(t + eps);
    const velocity = (next.p - prev.p) / (2 * eps);
    const grabbed = t > start && t < start + duration * driveSpan ? smoothstep(Math.sin(Math.PI * clamp01((t - start) / (duration * driveSpan))) * 2.5) : 0;

    if (isScalar) {
      const value = lerp(from, to, cur.p);
      return {
        value,
        x: value,
        y: 0,
        progress: cur.p,
        rawProgress: cur.raw,
        velocity,
        activeDetent: cur.detent,
        snapped: cur.detent >= 0,
        grabbed,
      };
    }

    const value = {};
    for (const key of Object.keys(from)) {
      if (Number.isFinite(from[key]) && Number.isFinite(to[key])) {
        value[key] = lerp(from[key], to[key], cur.p);
      }
    }
    if (arc && Number.isFinite(value.y)) {
      value.y -= arc * 4 * clamp01(cur.p) * (1 - clamp01(cur.p));
    }

    return {
      value,
      x: value.x ?? 0,
      y: value.y ?? 0,
      progress: cur.p,
      rawProgress: cur.raw,
      velocity,
      activeDetent: cur.detent,
      snapped: cur.detent >= 0,
      grabbed,
    };
  }

  const atoms = Object.freeze({
    // A. Universal space & optical camera atoms
    portalZoom,
    dotMatrixField,
    layeredParallax,
    rippleMask,
    lenticularCard,
    // B. Optional themeable product interaction atoms
    promptBar,
    dampedDrag,
    // Metadata registries for clear separation
    universal: Object.freeze([
      "portalZoom",
      "dotMatrixField",
      "layeredParallax",
      "rippleMask",
      "lenticularCard",
    ]),
    product: Object.freeze([
      "promptBar",
      "dampedDrag",
    ]),
  });

  O.atoms = atoms;
})();
