(() => {
  const clamp = u => Math.max(0, Math.min(1, u));

  function deviceFrame(w, h, { wFrac = w < h ? .93 : .61, bottom = .78 * h } = {}) {
    const width = w * wFrac;
    return { x: (w - width) / 2, y: bottom - width * 2, w: width, h: width * 2 };
  }

  function composerLayout(rect, { expandU = 0, attachU = 1, width = rect.w * 51 / 61 } = {}) {
    // A phone spanning 61% of 16:9 measures 1.084444 frame heights across.
    // Scale the whole component from that reference width on narrower screens.
    const u = clamp(expandU), a = clamp(attachU), unit = rect.w / 1.084444;
    const bottom = rect.y + rect.h - .145 * unit;
    const h = (.15 + .21 * u) * unit;
    const box = { x: rect.x + (rect.w - width) / 2, y: bottom - h, w: width, h };
    const size = unit * .108 * a;
    const plus = { x: box.x + .07 * unit, y: bottom - .075 * unit };
    const send = { x: box.x + width - .07 * unit, y: plus.y };
    const thumb = { x: box.x + (.14 - .11 * u) * unit + (.108 * unit - size) / 2,
      y: box.y + (.075 + .014 * u) * unit - size / 2, w: size, h: size };
    return { box, thumb, plus, send, unit, text: { x: plus.x + (.22 - .145 * u) * unit, y: plus.y } };
  }

  function promptPill(w, h, opts = {}) {
    const unit = Math.min(h, w / 1.08);
    const rect = OilVideo.fitRect(w, h, { wFrac: w < h ? .88 : .36, hFrac: .097 * unit / h, ...opts });
    return { ...rect, dot: { x: rect.x + rect.h / 2, y: rect.y + rect.h / 2, d: rect.h * 70 / 97 },
      fontSize: rect.h * 35 / 97 };
  }
  Object.assign(globalThis.OilVideo ??= {}, { deviceFrame, composerLayout, promptPill });
})();
