(() => {
  // Source-space crop for an undistorted image covering a destination box.
  // Anchors run from the left/top (0) to the right/bottom (1).
  function coverCrop(asset, width, height, anchorX = .5, anchorY = .5) {
    const { naturalWidth: w, naturalHeight: h } = asset;
    if (![w, h, width, height].every(v => Number.isFinite(v) && v > 0) ||
      ![anchorX, anchorY].every(v => v >= 0 && v <= 1 && Number.isFinite(v)))
      throw RangeError("invalid cover crop");
    const scale = Math.max(width / w, height / h);
    const cw = width / scale, ch = height / scale;
    return [(w - cw) * anchorX, (h - ch) * anchorY, cw, ch];
  }

  // Shared-element transitions on one white stage. Every helper is a pure
  // function of a progress value, so draw(t) stays seekable in any order.
  const unit = u => Math.min(1, Math.max(0, u));
  const mix = (a, b, u) => a + (b - a) * u;
  const rectKeys = ["x", "y", "w", "h", "radius", "rotation"];
  function rect(r) {
    if (!r || !["x", "y", "w", "h"].every(k => Number.isFinite(r[k])) || !(r.w > 0 && r.h > 0))
      throw RangeError("invalid stage rect");
    return r;
  }
  // One object keeps its key while its box, corner radius and rotation
  // (radians, about the centre) move from one layout slot to another.
  function morphRect(from, to, u) {
    rect(from);
    rect(to);
    const k = unit(u), out = {};
    for (const key of rectKeys) out[key] = mix(from[key] ?? 0, to[key] ?? 0, k);
    return out;
  }
  // Per-item progress for a group that leaves its container together.
  // spread is the fraction of the span by which the last item trails the first.
  function stagger(u, index, count, spread = .18) {
    if (!(count >= 1) || !(index >= 0 && index < count) || !(spread >= 0 && spread < 1))
      throw RangeError("invalid stagger");
    const lag = count > 1 ? spread * index / (count - 1) : 0;
    return unit((u - lag) / (1 - spread));
  }
  // Unpack several items from their slots in a source layout into a target
  // layout, e.g. page images into a fan of cards. Returns one rect per item.
  function unpack(from, to, u, { spread = .18, curve = v => v } = {}) {
    if (!Array.isArray(from) || from.length !== to?.length || !from.length)
      throw RangeError("unpack needs matching slot lists");
    return from.map((slot, i) => morphRect(slot, to[i], curve(stagger(u, i, from.length, spread))));
  }
  // World rectangle seen by a front-facing camera pose. Tilt is ignored:
  // full-bleed transitions happen while the precision view is locked.
  function frontView(pose, width, height) {
    if (!(pose?.zoom > 0) || ![pose.x, pose.y, width, height].every(Number.isFinite))
      throw RangeError("invalid front view");
    return { x: pose.x - width / 2 / pose.zoom, y: pose.y - height / 2 / pose.zoom,
      w: width / pose.zoom, h: height / pose.zoom };
  }
  // The box a container reaches when it uniformly covers the view.
  function bleedRect(box, view) {
    rect(box);
    rect(view);
    const scale = Math.max(view.w / box.w, view.h / box.h);
    const w = box.w * scale, h = box.h * scale;
    return { x: view.x + (view.w - w) / 2, y: view.y + (view.h - h) / 2, w, h, scale };
  }
  // Camera-through-container: a uniform layer transform that grows box until
  // it covers view at u = 1, carrying all its neighbours out of frame with it.
  // Log-interpolated scale keeps the apparent speed even. Reverse u to
  // collapse a full-bleed plate back into its slot.
  function expandToBleed(box, view, u) {
    const end = bleedRect(box, view), k = unit(u);
    const scale = end.scale ** k;
    const cx = box.x + box.w / 2, cy = box.y + box.h / 2;
    const x = mix(cx, end.x + end.w / 2, k) - cx * scale;
    const y = mix(cy, end.y + end.h / 2, k) - cy * scale;
    return {
      scale, x, y, progress: k,
      apply(c) {
        c.translate(x, y);
        c.scale(scale, scale);
      },
      point: p => ({ x: x + p.x * scale, y: y + p.y * scale }),
    };
  }
  // A paired scroll: the outgoing layer leaves along the same vector the
  // incoming layer arrives on, so momentum reads as one continuous push.
  function handoff(u, distance, axis = "y") {
    if (!["x", "y"].includes(axis) || !Number.isFinite(distance)) throw RangeError("invalid handoff");
    const k = unit(u), shift = -distance * k;
    return { progress: k, out: { [axis]: shift }, in: { [axis]: distance + shift } };
  }
  // Position a local coordinate system on a curved path between two slots.
  function moveContainer(c, from, to, u, paint, arc = 0) {
    const k = unit(u), x = mix(from.x, to.x, k);
    const y = mix(from.y, to.y, k) - arc * 4 * k * (1 - k);
    c.save();
    try {
      c.translate(x, y);
      return paint(x, y);
    } finally {
      c.restore();
    }
  }
  Object.assign(OilVideo, { moveContainer, coverCrop, morphRect, stagger, unpack, frontView, bleedRect,
    expandToBleed, handoff });
})();
