const { mount, rail, phase } = OilVideo.three;
const samples = [18, 22, 17, 29, 24, 33, 38, 31, 45, 50, 41, 47, 54, 49, 63, 76, 68, 82];
// The display and the physical chart follow the same playhead.
const playhead = t => 3 + 14 * phase(t, 1, 4.5);

function monitor({ ctx, text, rect, palette: p }, w, h, t) {
  const k = playhead(t);
  const i = Math.floor(k);
  const rate = THREE.MathUtils.lerp(samples[i], samples[Math.min(i + 1, 17)], k - i);
  rect(0, 0, w, h, p.base);
  for (let j = 0; j < 3; j++) rect(72 + 18 * j, 70 - 11 * j, 11, 24 + 11 * j, p.accent, 5);
  text("FLUX", 149, 74, 50, { weight: 800 });
  text("Network monitor", 355, 76, 35, { color: p.muted, weight: 400 });
  rect(1162, 38, 206, 72, "#0e3945", 36);
  rect(1194, 65, 18, 18, p.accent, 9);
  text("LIVE", 1235, 76, 32, { color: p.accent });
  rect(72, 147, w - 144, 2, p.line);
  text("Throughput", 72, 236, 42, { color: p.muted });
  text(rate.toFixed(1), 60, 373, 164, { weight: 500 });
  text("Gb/s", 76, 501, 50, { color: p.accent });
  const x = n => 550 + n * 48;
  const y = v => 560 - v * 4;
  for (let j = 0; j <= 4; j++) {
    rect(x(0), y(j * 20), 816, 2, p.line);
    text(j * 20, 522, y(j * 20), 26, { align: "right", color: p.muted });
  }
  const gradient = ctx.createLinearGradient(0, 210, 0, 560);
  gradient.addColorStop(0, "#41ffdc85");
  gradient.addColorStop(1, "#41ffdc05");
  ctx.beginPath();
  for (let j = 0; j <= i; j++) ctx.lineTo(x(j), y(samples[j]));
  ctx.lineTo(x(k), y(rate));
  ctx.strokeStyle = p.accent;
  ctx.lineWidth = 8;
  ctx.lineJoin = "round";
  ctx.stroke();
  ctx.lineTo(x(k), 560);
  ctx.lineTo(x(0), 560);
  ctx.fillStyle = gradient;
  ctx.fill();
  rect(x(k) - 21, y(rate) - 21, 42, 42, "#56f1db50", 21);
  rect(x(k) - 11, y(rate) - 11, 22, 22, p.ink, 11);
  rect(72, 621, w - 144, 2, p.line);
  text("EDGE   /   01", 72, 680, 32, { family: "monospace" });
  text("SAMPLE   " + String(i + 1).padStart(2, "0") + "   /   18", 1368, 680, 32,
    { align: "right", family: "monospace", color: p.muted });
}

mount({
  duration: 7, preset: "cobalt-lab", bgm: "kinetic-beat",
  track: rail([
    [0, 66, 14, 3, -13, 1.36, 1.19, 0],
    [1.6, 10, 6, 4.7, 0, 0, 1.25, 0],
    [3.25, 0, 0, 4, 0, 0, 1.27, 0],
    [5.35, -33, 24, 6.6, 0, 0, .94, .58],
    [7, -16, 12, 5.95, 0, 0, .99, .47],
  ]),
  events: [
    { type: "slide", t: .37, duration: .75, pan: .6, endPan: 0 },
    { type: "click", t: 1.6 },
    ...[2.08, 2.42, 2.75, 3.08].map((t, i) => ({ type: "key", freq: 536 + 75 * i, t })),
    { type: "glide", t: 3.6, duration: .74 },
    { type: "tone", t: 4.5, freq: 659 },
    { type: "sheen", t: 5.35, freq: 988 },
  ],
  setup({ T, canvasScreen, pillarGroup, pedestal, material, lights, aspect, mesh, paint }) {
    const screen = canvasScreen({ width: 4, pxW: 1440, pxH: 756, draw: monitor });
    const base = pedestal({ radius: 2.76, height: .26 });
    base.position.z = .43;
    const dial = paint(2048, 2048, c => {
      c.translate(1024, 1024);
      for (let i = 0; i < 180; i++) {
        c.fillStyle = i % 5 ? "#97ceff80" : "#ddfcff";
        c.fillRect(-1.5, 942, 3, i % 5 ? 12 : 32);
        c.rotate(Math.PI / 90);
      }
      for (const r of [912, 990]) {
        c.beginPath();
        c.arc(0, 0, r, 0, 2 * Math.PI);
        c.lineWidth = 2;
        c.strokeStyle = "#83beff73";
        c.stroke();
      }
    });
    const ticks = mesh(new T.PlaneGeometry(5.52, 5.52),
      new T.MeshBasicMaterial({ map: dial, transparent: true, depthWrite: false }), base);
    ticks.rotation.x = -Math.PI / 2;
    ticks.position.y = .132;
    const chart = pillarGroup({ heights: samples, size: .177, gap: .037, color: 0x548fff });
    chart.position.z = 1.34;
    const highlight = material(0x46ffe3, .32, .23);
    chart.children.at(-1).material = highlight;
    const shadowMap = paint(128, 128, c => {
      const shade = c.createRadialGradient(64, 64, 18, 64, 64, 64);
      shade.addColorStop(0, "#000419da");
      shade.addColorStop(1, "#00041900");
      c.fillStyle = shade;
      c.fillRect(0, 0, 128, 128);
    });
    const shadow = mesh(new T.PlaneGeometry(5.3, .83),
      new T.MeshBasicMaterial({ map: shadowMap, transparent: true, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.set(0, .004, chart.position.z);
    const fit = Math.min(1, Math.max(aspect, 1) / 1.4);
    screen.scale.setScalar(fit);
    chart.scale.x = shadow.scale.x = fit;
    return t => {
      const lift = phase(t, 3.3, 5.3);
      screen.position.y = 1.27 + lift * .23;
      screen.position.z = -.25 * lift;
      lights.key.position.x = -5 + 8 * phase(t, 0, 6);
      chart.children.forEach((bar, i) => {
        bar.scale.y = .0001 + samples[i] * .011 * phase(t, 3.42 + .046 * i, 4.48 + .046 * i);
      });
      chart.visible = t >= 3.3;
      shadow.material.opacity = lift;
    };
  },
});
