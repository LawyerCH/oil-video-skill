(() => {
  const { clamp, lerp, ease, coverCrop, contrastInk } = OilVideo;

  // Decode before preparing the low-resolution colour field. Keep full-size
  // originals for both ends of the transition and the comparison slider.
  async function load(files) {
    return Object.fromEntries(await Promise.all(Object.entries(files).map(async ([id, path]) => {
      const image = new Image();
      image.src = path;
      try {
        await image.decode();
      } catch (cause) {
        throw Error("cannot decode image: " + id + " (" + path + ")", { cause });
      }
      return [id, image];
    })));
  }

  function studio(c, w, h, paper = "#faf6ee") {
    c.fillStyle = paper;
    c.fillRect(0, 0, w, h);
    for (const [x, y, tint] of [[.12, .85, "#eab88e"], [.88, .15, "#b2afde"]]) {
      const g = c.createRadialGradient(x * w, y * h, 0, x * w, y * h, Math.min(w, h));
      g.addColorStop(0, tint + "88");
      g.addColorStop(1, tint + "00");
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    }
  }

  function rounded(c, x, y, w, h, radius, color) {
    c.fillStyle = color;
    c.beginPath();
    c.roundRect(x, y, w, h, radius);
    c.fill();
  }

  // Keep the full line measured even when only a prefix is visible.
  function prompt(c, { x, y, w, h, label, count, press = 0, accent = "#6754ee" }) {
    c.save();
    const rim = c.createLinearGradient(x, y, x + w, y + h);
    ["#b8a3ff", "#96dffa", "#fffcec", "#ffbf94", "#ffacce"].forEach((color, i) =>
      rim.addColorStop(i / 4, color));
    c.shadowColor = "#38275e35";
    c.shadowBlur = h * .36;
    c.shadowOffsetY = h * .12;
    rounded(c, x, y, w, h, h / 2, rim);
    c.shadowColor = "transparent";
    const inset = h * .035;
    rounded(c, x + inset, y + inset, w - 2 * inset, h - 2 * inset, h / 2, "#fffffff5");
    const button = x + w - h / 2, cy = y + h / 2;
    const radius = h * (.38 - .07 * clamp(press));
    rounded(c, button - radius, cy - radius, radius * 2, radius * 2, radius, accent);
    c.strokeStyle = contrastInk(accent);
    c.lineCap = c.lineJoin = "round";
    c.lineWidth = .095 * radius;
    c.beginPath();
    c.moveTo(button, cy + radius * .44);
    c.lineTo(button, cy - radius * .44);
    c.moveTo(button - radius * .37, cy - radius * .04);
    c.lineTo(button, cy - radius * .44);
    c.lineTo(button + radius * .37, cy - radius * .04);
    c.stroke();
    c.translate(x + h * .4, cy);
    c.font = '500 ' + h * .37 + 'px "PingFang SC", sans-serif';
    c.textBaseline = "middle";
    const scale = Math.min(1, (w - h * 1.7) / (c.measureText(label).width || 1));
    c.scale(scale, scale);
    const text = Array.from(label).slice(0, count).join("");
    c.fillStyle = "#201e27";
    c.fillText(text, 0, 0);
    if (text !== label) rounded(c, c.measureText(text).width + 5, -.22 * h, 4, .44 * h, 2, accent);
    c.restore();
  }

  // Adapted from Prism optics. Luminance bends the leading edge. Only the
  // travelling band is false colour, so fine detail never changes resolution.
  const colors = [
    [139, 92, 246],
    [79, 141, 253],
    [47, 211, 195],
    [255, 184, 107],
    [255, 111, 163],
  ];
  function ribbon(v, k) {
    const t = clamp(v) * 3.9999,
      i = Math.floor(t);
    return lerp(colors[i][k], colors[i + 1][k], t - i);
  }
  function field(x, y, seed) {
    return (
      0.5 +
      0.25 * Math.sin(8 * x + 3 * y + seed) +
      0.15 * Math.cos(11 * y - 3.2 * x + seed) +
      0.1 * Math.sin(23 * x + 11 * y)
    );
  }

  function spectral(source, target, { seed = 47, focus = [.5, .5] } = {}) {
    const w = 420, h = Math.max(1, Math.round(w * target.naturalHeight / target.naturalWidth));
    const band = new OffscreenCanvas(w, h).getContext("2d", { willReadFrequently: true });
    const mask = new OffscreenCanvas(w, h).getContext("2d", { willReadFrequently: true });
    const layer = new OffscreenCanvas(target.naturalWidth, target.naturalHeight).getContext("2d", { willReadFrequently: true });
    band.drawImage(target, 0, 0, w, h);
    const tint = band.getImageData(0, 0, w, h), matte = mask.createImageData(w, h);
    const distance = new Float32Array(w * h);
    for (let n = 0; n < distance.length; n++) {
      const i = n * 4, x = n % w / w, y = Math.floor(n / w) / h;
      const luma = (.2126 * tint.data[i] + .7152 * tint.data[i + 1] + .0722 * tint.data[i + 2]) / 255;
      distance[n] = .44 * x + .32 * y + .15 * (1 - luma) + .09 * field(x, y, seed);
      for (let k = 0; k < 3; k++)
        tint.data[i + k] = ribbon(.59 * distance[n] + .41 * luma, k) * .82 + luma * 113 - 14;
    }
    return function paint(c, { x, y, w: width, h: height }, u, split = 0) {
      const dest = [x, y, width, height];
      const draw = (image, original) => c.drawImage(image, ...coverCrop(original, width, height, ...focus), ...dest);
      if (u < 1) draw(source, source);
      if (u <= 0) return;
      if (u >= 1) {
        draw(target, target);
        if (split > 0) {
          c.save();
          c.beginPath();
          c.rect(x, y, width * clamp(split), height);
          c.clip();
          draw(source, source);
          c.restore();
        }
        return;
      }
      for (let n = 0; n < distance.length; n++) {
        const d = 1.34 * u - .17 - distance[n];
        matte.data[n * 4 + 3] = 255 * ease.smooth(.5 + d / .12);
        tint.data[n * 4 + 3] = 240 * ease.smooth(1 - Math.abs(d) / .17);
      }
      mask.putImageData(matte, 0, 0);
      band.putImageData(tint, 0, 0);
      layer.reset();
      layer.drawImage(target, 0, 0);
      layer.globalCompositeOperation = "destination-in";
      layer.drawImage(mask.canvas, 0, 0, layer.canvas.width, layer.canvas.height);
      draw(layer.canvas, target);
      draw(band.canvas, target);
    };
  }

  OilVideo.prism = { load, studio, prompt, spectral };
})();
