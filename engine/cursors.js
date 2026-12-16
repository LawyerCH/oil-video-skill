(() => {
  const pointer =
    "M0 0 Q-3 -4 -5 1 L-4 78 Q-3 86 3 81 L23 61 L53 62 Q62 63 56 55 Z";
  const fist =
    "M-32 15 V-5 C-32 -16 -17 -16 -17 -5 V-14 C-17 -25 -1 -25 -1 -14 V-18 C-1 -30 16 -29 16 -17 V-11 C16 -22 32 -21 32 -9 V-2 C33 -11 47 -10 47 1 V21 Q44 42 31 51 H-9 Q-20 45 -39 23 C-52 7 -40 2 -32 15 Z";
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
      const u = r.age / 0.46;
      ctx.globalAlpha *= 1 - u;
      ctx.lineWidth = 2.8 * (1 - u) + .7;
      ctx.strokeStyle = "#090a0c";
      ctx.beginPath();
      ctx.arc(0, 0, 12 + 92 * Math.sqrt(u), 0, 7);
      ctx.stroke();
      ctx.strokeStyle = accent;
      ctx.lineWidth = 5 * (1 - u) + 1;
      for (let i = 0; i < 6; i++) {
        ctx.rotate(Math.PI / 3);
        ctx.beginPath();
        ctx.moveTo(44 + 72 * u, 0);
        ctx.lineTo(44 + 72 * u + 29 * (1 - u), 0);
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
    const s = size * (1 - 0.18 * press);
    ctx.scale(s, s);
    // The arrow tip, knuckle grip and I-beam midpoint all use the same origin.
    for (const [shape, alpha] of [[pointer, 1 - handMix], [fist, handMix]]) {
      if (!alpha || beamMix === 1) continue;
      ctx.save();
      ctx.globalAlpha *= (1 - beamMix) * alpha;
      ctx.shadowColor = "#0006";
      ctx.shadowBlur = 10;
      ctx.shadowOffsetY = 6;
      const path = new Path2D(shape);
      ctx.lineJoin = "round";
      ctx.lineWidth = 11;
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
