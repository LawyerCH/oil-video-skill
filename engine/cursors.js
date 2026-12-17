(() => {
  const pointer =
    "M0 0 Q-3 -4 -5 1 L-4 78 Q-3 86 3 81 L23 61 L53 62 Q62 63 56 55 Z";
  const fist =
    "M-25 9 V-12 Q-17 -26 -10 -12 V-2 V-19 Q-2 -32 6 -19 V-4 V-15 Q15 -26 22 -13 V0 V-6 Q31 -17 37 -4 V16 Q37 27 23 44 H-6 Q-14 39 -32 20 C-46 5 -38 -3 -25 9 Z";
  function drawCursor(
    ctx,
    {
      x,
      y,
      vx = 0,
      vy = 0,
      type = "arrow",
      opacity = 1,
      hand = false,
      handMix = hand ? 1 : 0,
      beamMix = type === "ibeam" ? 1 : 0,
      press = 0,
      rings = [],
      accent = "#00C4FF",
      size = 1,
    },
  ) {
    ctx.save();
    for (const r of rings) {
      ctx.save();
      ctx.translate(r.x, r.y);
      const u = r.age / .30;
      ctx.globalAlpha *= 1 - u;
      ctx.lineWidth = 2.8 * (1 - u) + .7;
      ctx.strokeStyle = "#090a0c";
      ctx.beginPath();
      ctx.arc(0, 0, 6 + 28 * Math.sqrt(u), 0, 7);
      ctx.stroke();
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2 * (1 - u) + 1;
      for (let i = 0; i < 6; i++) {
        ctx.rotate(Math.PI / 3);
        ctx.beginPath();
        ctx.moveTo(10 + 28 * Math.sqrt(u), 0);
        ctx.lineTo(10 + 28 * Math.sqrt(u) + 10 * (1 - u), 0);
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.translate(x, y);
    ctx.globalAlpha *= opacity;
    if (beamMix > 0) {
      ctx.save();
      ctx.globalAlpha *= beamMix;
      ctx.scale(size, size);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(0, -26);
      ctx.lineTo(0, 26);
      for (const d of [-1, 1]) {
        ctx.moveTo(-8, d * 28);
        ctx.quadraticCurveTo(0, d * 24, 8, d * 28);
      }
      for (const [width, color] of [[6, "white"], [2.6, "#070809"]]) {
        ctx.lineWidth = width;
        ctx.strokeStyle = color;
        ctx.stroke();
      }
      ctx.restore();
    }
    if (beamMix === 1) {
      ctx.restore();
      return;
    }
    // Let the horizontal tangent own a whip and keep vertical motion bounded.
    const speed = Math.hypot(vx, vy);
    const limit = OilVideo.lerp(10 + 20 * OilVideo.smoothstep((speed - 1100) / 2000), 18, handMix) * Math.PI / 180;
    const horizontal = Math.tanh(vx / 1500);
    const vertical = Math.tanh(vy / 2400) * (1 - Math.abs(horizontal));
    ctx.rotate(-limit * horizontal - Math.min(.38, limit) * vertical);
    const s = .5 * size * (1 - 0.18 * press);
    ctx.scale(s, s);
    // The arrow tip, knuckle grip and I-beam midpoint all use the same origin.
    for (const [shape, alpha] of [[pointer, 1 - handMix], [fist, handMix]]) {
      if (!alpha || beamMix === 1) continue;
      ctx.save();
      ctx.globalAlpha *= (1 - beamMix) * alpha;
      // Light contact lift: crisp on white/paper without a dirty grey halo.
      ctx.shadowColor = "rgba(16,24,36,0.22)";
      ctx.shadowBlur = 4;
      ctx.shadowOffsetY = 2;
      const path = new Path2D(shape);
      ctx.lineJoin = "round";
      ctx.lineWidth = 7;
      ctx.strokeStyle = shape === fist ? "#070809" : "white";
      ctx.stroke(path);
      ctx.shadowColor = "transparent";
      ctx.fillStyle = shape === fist ? "white" : "#070809";
      ctx.fill(path);
      ctx.restore();
    }
    ctx.restore();
  }
  OilVideo.drawCursor = drawCursor;
})();
