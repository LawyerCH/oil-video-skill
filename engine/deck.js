(() => {
  const clamp = u => Math.max(0, Math.min(1, u));
  const ease = u => 1 - (1 - clamp(u)) ** 3;

  function heroFrame(w, h, { focusU = 1, marks = true, ...opts } = {}) {
    const box = OilVideo.fitRect(w, h, { ratio: 1, hFrac: .75, wFrac: w < h ? .84 : 1, ...opts });
    const gap = .01 * Math.min(w, h);
    const corners = marks ? [-1, 1].flatMap(dx => [-1, 1].map(dy => ({
      x: box.x + box.w / 2 + dx * (box.w / 2 + gap),
      y: box.y + box.h / 2 + dy * (box.h / 2 + gap),
    }))) : [];
    return { ...box, corners, blur: gap * 2 * (1 - ease(focusU)) };
  }

  // Project vertical rulings of a camera-facing plane rotated around its Y axis.
  function deckEdge(pose, u) {
    const x = (u - .5) * pose.w;
    const k = 1 / (1 + Math.sin(pose.yaw) * x / (pose.w * 1.65));
    return { x: x * Math.cos(pose.yaw) * k, h: pose.h * k };
  }

  function cardDeck(count, u, { w = 1920, h = 1080, flipU = 0, exitU = 0,
    size = Math.min(.60 * h, .64 * w), spread = (w < h ? .155 : .248) * w } = {}) {
    const flip = clamp(flipU), leave = clamp(exitU) ** 2;
    return Array.from({ length: count }, (_, i) => {
      // Keep the back pair symmetric while the next face advances from the right.
      const slot = i % 2 ? Math.ceil(i / 2) : -i / 2;
      const offset = (i === 1 ? 1 - flip : slot) * ease(u);
      const depth = Math.abs(offset);
      const scale = 1 - .1 * depth;
      return { i, x: w / 2 + spread * offset - (i ? 0 : .56 * w * flip ** 2),
        y: h / 2 + .026 * h * depth - .25 * h * leave,
        w: size * scale, h: size * scale, rotation: offset * .09 + leave * .31,
        yaw: leave * .78 + (i ? 0 : flip * 1.55), alpha: i ? 1 : 1 - clamp((flip - .78) / .22),
        blur: leave * 14, z: i ? -depth : 1 };
    }).sort((a, b) => a.z - b.z);
  }

  function darkStageEnter(count, u, { w = 1920, h = 1080, rotation = -.38,
    yaw = -.8, stagger = .14, groupWidth = (w < h ? .92 : .72) * w } = {}) {
    const height = Math.min(.76 * h, .81 * w), width = Math.min(.63 * height, groupWidth * .48);
    return Array.from({ length: count }, (_, i) => {
      const offset = (2 * i + 1 - count) / Math.max(1, count - 1);
      const rest = 1 - ease(u - i * stagger);
      const scale = (1 - .16 * Math.abs(offset)) * (1 - .46 * rest);
      return { i, x: w / 2 + offset * (groupWidth - width * .84) / 2 * (1 - rest),
        y: h / 2 + rest * h * .18, w: width * scale, h: height * scale,
        rotation: rotation * rest, yaw: yaw * rest, blur: 24 * rest, alpha: 1 - rest * .65,
        z: -Math.abs(offset) };
    }).sort((a, b) => a.z - b.z);
  }
  Object.assign(globalThis.OilVideo ??= {}, { heroFrame, cardDeck, darkStageEnter, deckEdge });
})();
