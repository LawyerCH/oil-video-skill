OilVideo.drawCursor = (c, { path, t, size, colors, hit = Infinity }) => {
  if (
    !Array.isArray(path) ||
    path.length < 2 ||
    path.some(
      (point, i) =>
        ![3, 5].includes(point.length) ||
        !point.every(Number.isFinite) ||
        (i && point[0] <= path[i - 1][0]),
    )
  )
    throw Error("invalid cursor path");
  const [x, y, tilt] = OilVideo.pointer(t, path);
  const age = t - hit;
  const push = OilVideo.press(age);
  c.save();
  c.globalAlpha *= OilVideo.ease.smooth((t - path[0][0]) / 0.14);
  c.translate(x, y);
  if (age >= 0 && age < 0.43) {
    const u = OilVideo.ease.settle(age / 0.43);
    c.save();
    c.globalAlpha *= 1 - u;
    c.strokeStyle = colors[0];
    c.lineWidth = size * 0.038;
    c.beginPath();
    c.arc(0, 0, size * (0.14 + 0.76 * u), 0, Math.PI * 2);
    c.stroke();
    c.restore();
  }
  c.rotate(-0.24 + tilt);
  c.scale(size * (1 - 0.12 * push), size * (1 - 0.23 * push));
  c.lineJoin = "round";
  c.lineWidth = 0.085;
  const g = c.createLinearGradient(0, 0, 0.57, 1);
  g.addColorStop(0, colors[0]);
  g.addColorStop(1, colors.at(-1));
  c.shadowBlur = size * 0.3;
  c.shadowColor = colors[0];
  const a = new Path2D("M0 0 L.055 1 L.32 .71 L.764 .718 Z");
  c.fillStyle = "white";
  c.fill(a);
  c.strokeStyle = g;
  c.stroke(a);
  c.restore();
};
