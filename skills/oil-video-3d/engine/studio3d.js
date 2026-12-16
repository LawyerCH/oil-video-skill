(() => {
  const T = THREE;
  const mix = T.MathUtils.lerp;
  const phase = (t, a, b) => T.MathUtils.smootherstep(t, a, b);

  const defaultSans = '"Geist", "Helvetica Neue", "HarmonyOS Sans SC", "PingFang SC", sans-serif';

  function catmull(p0, p1, p2, p3, u) {
    const u2 = u * u, u3 = u2 * u;
    return 0.5 * (
      2 * p1 +
      (-p0 + p2) * u +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * u2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * u3
    );
  }

  // [seconds, azimuth, elevation, distance, roll, targetX, targetY, targetZ]
  // Angles are continuous (in degrees), distances interpolate geometrically.
  function rail(keys, { smooth = "stop", continuous = false } = {}) {
    if (!["stop", "catmull"].includes(smooth)) throw Error("invalid rail smooth mode: " + smooth);
    if (!keys.length || keys.some(([time, , , d], i) =>
      !(d > 0) || (i && time <= keys[i - 1][0]))) throw Error("invalid camera rail");
    const spline = continuous || smooth === "catmull";
    return t => {
      const i = keys.findIndex(k => k[0] > t);
      const bIndex = i < 0 ? keys.length - 1 : i;
      const aIndex = i < 0 ? keys.length - 1 : Math.max(0, i - 1);
      const a = keys[aIndex];
      const b = i > 0 ? keys[bIndex] : a;
      const rad = Math.PI / 180;
      if (a === b) {
        return { yaw: (a[1] ?? 0) * rad, pitch: (a[2] ?? 0) * rad, roll: (a[4] ?? 0) * rad,
          distance: a[3], target: [a[5] ?? 0, a[6] ?? 0, a[7] ?? 0] };
      }
      if (spline && keys.length >= 3) {
        const u = T.MathUtils.clamp((t - a[0]) / (b[0] - a[0]), 0, 1);
        const k0 = keys[Math.max(0, aIndex - 1)];
        const k3 = keys[Math.min(keys.length - 1, bIndex + 1)];
        const v = j => catmull(k0[j] ?? 0, a[j] ?? 0, b[j] ?? 0, k3[j] ?? 0, u);
        const logDist = catmull(Math.log(k0[3]), Math.log(a[3]), Math.log(b[3]), Math.log(k3[3]), u);
        return { yaw: v(1) * rad, pitch: v(2) * rad, roll: v(4) * rad,
          distance: Math.exp(logDist), target: [v(5), v(6), v(7)] };
      }
      const u = phase(t, a[0], b[0]);
      const v = j => mix(a[j] ?? 0, b[j] ?? 0, u);
      return { yaw: v(1) * rad, pitch: v(2) * rad, roll: v(4) * rad,
        distance: a[3] * (b[3] / a[3]) ** u, target: [v(5), v(6), v(7)] };
    };
  }

  function paint(width, height, draw) {
    const c = document.createElement("canvas");
    c.width = width;
    c.height = height;
    draw(c.getContext("2d"), width, height);
    const texture = new T.CanvasTexture(c);
    texture.colorSpace = T.SRGBColorSpace;
    return texture;
  }

  // Environment swatches are ordered left bank, ceiling, strip, rim, bounce, floor.
  const presets = {
    "obsidian-studio": {
      background: 0x101319, wall: "#171c26",
      boxes: ["#fff8ef", "#ffffff", "#9acbff", "#ffffff", "#dacabb", "#697586"],
      sky: 0xfffaff, floor: 0x667799, fill: .55,
      key: [0xfff6e7, 2, -4, 5, 3], rim: [0xc0dbff, 3, 3, 2, -4],
      palette: {
        base: "#12151c", panel: "#202530", ink: "#f7f8fa", muted: "#a2acb9",
        accent: "#e4ecf7", line: "#363e4d",
      },
    },
    "gallery-light": {
      background: ["#ffffff", "#b4c1cf"], wall: "#8b919d",
      boxes: ["#ffffff", "#fffef7", "#303949", "#fafcff", "#fff7e7", "#454c59"],
      sky: 0xffffff, floor: 0xcac2bb, fill: 1.05,
      key: [0xfff9f2, 1.55, 2, 6, 4], rim: [0xe0eeff, 2, -5, 1, -2],
      palette: {
        base: "#1d2733", panel: "#2c3a4b", ink: "#f8fafc", muted: "#b0c0d0",
        accent: "#60a5fa", line: "#42556b",
      },
    },
    "cobalt-lab": {
      background: ["#215cb2", "#04091b"], wall: "#071642",
      boxes: ["#489aff", "#e5faff", "#31e9ff", "#ffffff", "#3348ff", "#1b3d88"],
      sky: 0xb7dbff, floor: 0x182383, fill: .72,
      key: [0xeafaff, 2.4, -5, 3, 4], rim: [0x2feaff, 4, 5, 1, -2],
      palette: {
        base: "#071329", panel: "#142949", ink: "#f5faff", muted: "#aec7e8",
        accent: "#56f1db", line: "#375378",
      },
    },
    "warm-atelier": {
      background: ["#e3a662", "#351611"], wall: "#381e1a",
      boxes: ["#ffe2b2", "#fff5df", "#ff9049", "#ffc679", "#faba93", "#784835"],
      sky: 0xffeed5, floor: 0xa04e30, fill: .67,
      key: [0xffd799, 2.6, 5, 4, 2], rim: [0xff8c46, 3.5, -4, 3, -3],
      palette: {
        base: "#24130f", panel: "#3c2119", ink: "#fff6ea", muted: "#e0bfa0",
        accent: "#ff9b4a", line: "#643b2c",
      },
    },
  };

  function studio(scene, preset, { key, rim, fill } = {}) {
    if (!Object.hasOwn(presets, preset)) throw Error("unknown studio preset: " + preset);
    const p = presets[preset];
    scene.background = Array.isArray(p.background) ? paint(1024, 1024, c => {
      const glow = c.createRadialGradient(330, 100, 0, 330, 100, 965);
      glow.addColorStop(0, p.background[0]);
      glow.addColorStop(1, p.background[1]);
      c.fillStyle = glow;
      c.fillRect(0, 0, 1024, 1024);
    }) : new T.Color(p.background);
    const env = paint(1024, 512, c => {
      c.fillStyle = p.wall;
      c.fillRect(0, 0, 1024, 512);
      const boxes = [
        [35, 80, 190, 248], [310, 60, 380, 68], [620, 210, 80, 185],
        [750, 130, 28, 238], [865, 195, 108, 160], [75, 397, 800, 56],
      ];
      boxes.forEach(([x, y, w, h], i) => {
        c.fillStyle = p.boxes[i];
        c.fillRect(x, y, w, h);
      });
    });
    env.mapping = T.EquirectangularReflectionMapping;
    scene.environment = env;
    const light = ([color, power, x, y, z], override) => {
      const lamp = new T.DirectionalLight(color, override ?? power);
      lamp.position.set(x, y, z);
      scene.add(lamp);
      return lamp;
    };
    scene.add(new T.HemisphereLight(p.sky, p.floor, fill ?? p.fill));
    return { key: light(p.key, key), rim: light(p.rim, rim) };
  }

  const defaultPalette = presets["cobalt-lab"].palette;

  function isVisible(obj) {
    for (let cur = obj; cur; cur = cur.parent) {
      if (!cur.visible) return false;
    }
    return true;
  }

  function slot(pxW, pxH, draw, updates, activePalette = defaultPalette) {
    if (![pxW, pxH].every(n => Number.isInteger(n) && n > 0) || typeof draw !== "function")
      throw Error("slot requires positive integer pixel dimensions and draw()");
    const canvas = document.createElement("canvas");
    canvas.width = pxW;
    canvas.height = pxH;
    const ctx = canvas.getContext("2d");
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    function text(value, x, y, size, { color = activePalette.ink, weight = 600, align = "left",
      family = defaultSans, maxWidth = pxW } = {}) {
      ctx.save();
      ctx.font = weight + " " + size + "px " + family;
      ctx.textAlign = align;
      ctx.textBaseline = "middle";
      ctx.fillStyle = color;
      ctx.fillText(value, x, y, maxWidth);
      ctx.restore();
    }
    function rect(x, y, w, h, color = activePalette.panel, radius = 0) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, radius);
      ctx.fill();
    }
    const ui = Object.freeze({ ctx, palette: activePalette, text, rect });
    const entry = {
      target: null,
      fn(t) {
        // Clear the clip, path, state stack and pixels, even on repeated seeks.
        ctx.reset();
        draw(ui, pxW, pxH, t);
        map.needsUpdate = true;
      },
    };
    updates.push(entry);
    return { map, entry };
  }

  // Keep the outer dimensions exact including the bevel.
  function slab(w, h, depth, radius) {
    const r = Math.min(radius, w / 2, h / 2);
    const bevel = Math.min(.022, depth / 4, r / 2);
    const x = w / 2 - r, y = h / 2 - r;
    const shape = new T.Shape();
    [[x, y], [-x, y], [-x, -y], [x, -y]].forEach(([a, b], i) => {
      shape.absarc(a, b, r - bevel, i * Math.PI / 2, (i + 1) * Math.PI / 2);
    });
    shape.closePath();
    const core = depth - 2 * bevel;
    return new T.ExtrudeGeometry(shape, {
      depth: core, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 4,
      curveSegments: 6,
    }).translate(0, 0, -core / 2);
  }

  async function load([id, src]) {
    try {
      const url = new URL(src, document.baseURI);
      if (url.origin !== location.origin || !["http:", "https:"].includes(url.protocol))
        throw Error();
      const image = new Image();
      image.src = url.href;
      await image.decode();
      const texture = new T.Texture(image);
      texture.colorSpace = T.SRGBColorSpace;
      texture.needsUpdate = true;
      return [id, texture];
    } catch {
      throw Error("cannot decode local texture: " + id + " (" + src + ")");
    }
  }

  function mount({ ratio = "16:9", duration, images = {}, track, events = [], sfxEvents = [],
    beatPlan = [], bgm, bpm, masterGain, lighting, preset = "obsidian-studio",
    palette: customPalette, accent, setup }) {
    const params = new URLSearchParams(location.search);
    const targetRatio = params.get("ratio") || ratio;
    if (!Object.hasOwn(OilVideo.ratios, targetRatio)) throw Error("invalid ratio: " + targetRatio);
    const [width, height] = OilVideo.ratios[targetRatio];
    const canvas = document.querySelector("canvas");
    const context = canvas.getContext("webgl2", { antialias: true, preserveDrawingBuffer: true });
    if (!context) throw Error("WebGL2 unavailable");
    const renderer = new T.WebGLRenderer({ canvas, context, antialias: true });
    renderer.setSize(width, height, false);
    canvas.dataset.renderer = "WebGL2";
    const aspect = width / height;
    const camera = new T.PerspectiveCamera(2 * Math.atan(.32 / Math.min(1, aspect)) * 180 / Math.PI,
      aspect, .025, 120);
    const scene = new T.Scene();
    const lights = studio(scene, preset, lighting);
    const screenPalette = Object.freeze({
      ...presets[preset].palette,
      ...customPalette,
      ...(accent ? { accent } : {}),
    });
    const pureGain = masterGain ?? .3;
    const mixedGain = masterGain ?? .85;
    const material = (color, metalness = .8, roughness = .27) =>
      new T.MeshStandardMaterial({ color, metalness, roughness });
    function mesh(geometry, surface, parent = scene) {
      const object = new T.Mesh(geometry, surface);
      parent.add(object);
      return object;
    }
    function screen(map, w, edge = .045, depth = .1) {
      const h = w * map.image.height / map.image.width;
      const frame = mesh(new T.BoxGeometry(w + edge * 2, h + edge * 2, depth), material(0x737d88));
      map.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      const face = mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map, toneMapped: false }), frame);
      face.position.z = depth / 2 + .001;
      return frame;
    }

    const updates = [];
    let overlay, flatCamera;
    function hud(draw) {
      if (!overlay) {
        overlay = new T.Scene();
        flatCamera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 2);
        flatCamera.position.z = 1;
      }
      const { map, entry } = slot(width, height, draw, updates, screenPalette);
      map.generateMipmaps = false;
      map.minFilter = T.LinearFilter;
      const plane = mesh(new T.PlaneGeometry(2, 2), new T.MeshBasicMaterial({
        map, transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
      }), overlay);
      entry.target = plane;
      return plane;
    }

    function glassCard({ width = 2, height = 1, depth = .06, radius = .1,
      color = 0xc8e8ff, opacity = .25, parent = scene } = {}) {
      return mesh(slab(width, height, depth, radius), new T.MeshPhysicalMaterial({
        color, transparent: true, opacity, depthWrite: false, roughness: .16,
        clearcoat: 1, clearcoatRoughness: .08, reflectivity: .85,
      }), parent);
    }

    function backplateMaps(w, h, palette) {
      const bw = w >= h ? 512 : Math.max(256, Math.round(512 * w / h));
      const bh = w >= h ? Math.max(256, Math.round(512 * h / w)) : 512;
      const m = Math.min(bw, bh);
      const baseColor = new T.Color(palette.base);
      const panelColor = new T.Color(palette.panel ?? palette.base);
      const lineColor = new T.Color(palette.line ?? "#363e4d");
      const accentColor = new T.Color(palette.accent);
      const shellDark = baseColor.clone().multiplyScalar(0.86);
      const shellMid = baseColor.clone().lerp(panelColor, 0.42);
      const shellHi = panelColor.clone().lerp(new T.Color(0xffffff), 0.08);
      const hex = c => "#" + c.getHexString();

      const map = paint(bw, bh, (c, W, H) => {
        const bg = c.createLinearGradient(0, 0, W, H);
        bg.addColorStop(0, hex(shellHi));
        bg.addColorStop(0.45, hex(shellMid));
        bg.addColorStop(1, hex(shellDark));
        c.fillStyle = bg;
        c.fillRect(0, 0, W, H);

        // Subtle horizontal anodized aluminum brushing
        c.fillStyle = "rgba(255,255,255,0.022)";
        for (let y = 2; y < H; y += 5) c.fillRect(0, y, W, 1);

        // Outer machined recess groove
        const pad = Math.round(m * 0.055);
        const rad = Math.round(m * 0.036);
        c.strokeStyle = hex(lineColor);
        c.lineWidth = Math.max(1.5, m * 0.004);
        c.beginPath();
        c.roundRect(pad, pad, W - pad * 2, H - pad * 2, rad);
        c.stroke();

        // Recessed inner chassis plate
        const inPad = Math.round(m * 0.095);
        const inW = W - inPad * 2, inH = H - inPad * 2;
        const inner = c.createLinearGradient(inPad, inPad, inPad, inPad + inH);
        inner.addColorStop(0, hex(shellDark));
        inner.addColorStop(0.5, hex(baseColor));
        inner.addColorStop(1, hex(shellMid));
        c.fillStyle = inner;
        c.beginPath();
        c.roundRect(inPad, inPad, inW, inH, rad * 0.72);
        c.fill();
        c.strokeStyle = "rgba(255,255,255,0.09)";
        c.lineWidth = Math.max(1, m * 0.0025);
        c.stroke();

        // Subtle cooling vents along upper chassis
        const ventCount = 9;
        const ventSpan = inW * 0.42;
        const ventX = (W - ventSpan) / 2;
        const ventY = inPad + inH * 0.11;
        const ventGap = ventSpan / ventCount;
        c.fillStyle = "rgba(0,0,0,0.45)";
        for (let i = 0; i < ventCount; i++) {
          c.beginPath();
          c.roundRect(ventX + i * ventGap + ventGap * 0.18, ventY, ventGap * 0.64, Math.max(4, m * 0.012), 3);
          c.fill();
        }

        // Precision corner alignment ticks & fasteners
        const corners = [
          [inPad + m * 0.055, inPad + m * 0.055],
          [W - inPad - m * 0.055, inPad + m * 0.055],
          [inPad + m * 0.055, H - inPad - m * 0.055],
          [W - inPad - m * 0.055, H - inPad - m * 0.055],
        ];
        for (const [cx, cy] of corners) {
          c.strokeStyle = hex(lineColor);
          c.lineWidth = Math.max(1.2, m * 0.003);
          c.beginPath();
          c.arc(cx, cy, m * 0.014, 0, Math.PI * 2);
          c.stroke();
          c.fillStyle = "rgba(255,255,255,0.16)";
          c.beginPath();
          c.arc(cx, cy, m * 0.0045, 0, Math.PI * 2);
          c.fill();
        }

        // Center industrial precision mark & hairline crosshairs
        const midX = W / 2, midY = H / 2;
        const markR = m * 0.078;
        c.strokeStyle = "rgba(255,255,255,0.14)";
        c.lineWidth = Math.max(1.2, m * 0.003);
        c.beginPath();
        c.moveTo(inPad + m * 0.06, midY);
        c.lineTo(midX - markR * 1.45, midY);
        c.moveTo(midX + markR * 1.45, midY);
        c.lineTo(W - inPad - m * 0.06, midY);
        c.stroke();

        // Brand accent precision light bar & emblem ring
        const barW = inW * 0.46, barH = Math.max(4, m * 0.014);
        const barY = inPad + inH * 0.24;
        const barGrad = c.createLinearGradient(midX - barW / 2, barY, midX + barW / 2, barY);
        barGrad.addColorStop(0, "rgba(0,0,0,0)");
        barGrad.addColorStop(0.18, hex(accentColor));
        barGrad.addColorStop(0.82, hex(accentColor));
        barGrad.addColorStop(1, "rgba(0,0,0,0)");
        c.fillStyle = barGrad;
        c.fillRect(midX - barW / 2, barY, barW, barH);

        c.strokeStyle = hex(accentColor);
        c.lineWidth = Math.max(2, m * 0.006);
        c.beginPath();
        c.arc(midX, midY, markR, 0, Math.PI * 2);
        c.stroke();
        c.save();
        c.translate(midX, midY);
        c.rotate(Math.PI / 4);
        const d = markR * 0.46;
        c.strokeStyle = "rgba(255,255,255,0.42)";
        c.lineWidth = Math.max(1.4, m * 0.004);
        c.strokeRect(-d / 2, -d / 2, d, d);
        c.restore();

        // Lower calibration scale & 3 hardware status dots
        const footY = H - inPad - inH * 0.14;
        c.strokeStyle = "rgba(255,255,255,0.12)";
        c.lineWidth = Math.max(1, m * 0.0025);
        for (let i = -6; i <= 6; i++) {
          const tx = midX + i * m * 0.028;
          const th = i % 3 === 0 ? m * 0.022 : m * 0.011;
          c.beginPath();
          c.moveTo(tx, footY - th / 2);
          c.lineTo(tx, footY + th / 2);
          c.stroke();
        }
        for (let i = -1; i <= 1; i++) {
          c.fillStyle = i === 0 ? hex(accentColor) : "rgba(255,255,255,0.22)";
          c.beginPath();
          c.arc(midX + i * m * 0.036, footY + m * 0.048, m * 0.007, 0, Math.PI * 2);
          c.fill();
        }
      });

      const emissiveMap = paint(bw, bh, (c, W, H) => {
        c.fillStyle = "#000000";
        c.fillRect(0, 0, W, H);
        const inPad = Math.round(m * 0.095);
        const inW = W - inPad * 2, inH = H - inPad * 2;
        const midX = W / 2, midY = H / 2;
        const barW = inW * 0.46, barH = Math.max(4, m * 0.014);
        const barY = inPad + inH * 0.24;
        const barGrad = c.createLinearGradient(midX - barW / 2, barY, midX + barW / 2, barY);
        barGrad.addColorStop(0, "#000000");
        barGrad.addColorStop(0.2, "#ffffff");
        barGrad.addColorStop(0.8, "#ffffff");
        barGrad.addColorStop(1, "#000000");
        c.fillStyle = barGrad;
        c.fillRect(midX - barW / 2, barY, barW, barH);

        const markR = m * 0.078;
        c.strokeStyle = "#d8d8d8";
        c.lineWidth = Math.max(2, m * 0.006);
        c.beginPath();
        c.arc(midX, midY, markR, 0, Math.PI * 2);
        c.stroke();

        const footY = H - inPad - inH * 0.14;
        c.fillStyle = "#ffffff";
        c.beginPath();
        c.arc(midX, footY + m * 0.048, m * 0.008, 0, Math.PI * 2);
        c.fill();
      });

      const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      map.anisotropy = maxAniso;
      emissiveMap.anisotropy = maxAniso;
      return { map, emissiveMap };
    }

    function canvasScreen({ width: w = 3, pxW = 1440, pxH = 810, height: h = w * pxH / pxW,
      edge = .055, depth = .12, glass = true, draw, parent = scene, palette: localPalette }) {
      if (![w, h, edge, depth].every(v => Number.isFinite(v) && v > 0))
        throw Error("invalid canvasScreen dimensions");
      const activePalette = localPalette ? Object.freeze({ ...screenPalette, ...localPalette }) : screenPalette;
      const { map, entry } = slot(pxW, pxH, draw, updates, activePalette);
      map.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      const frame = mesh(slab(w + 2 * edge, h + 2 * edge, depth, edge),
        material(0xadb7c9, .91, .2), parent);
      const face = mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map, toneMapped: false }), frame);
      face.position.z = depth / 2 + .001;
      if (glass) {
        const cover = glassCard({ width: w + edge, height: h + edge, depth: .014,
          radius: edge / 2, opacity: .065, parent: frame });
        cover.position.z = face.position.z + .009;
      }
      const bevel = Math.min(.022, depth / 4, edge / 2);
      const backW = Math.max(w * .9, w + 2 * edge - 2 * bevel);
      const backH = Math.max(h * .9, h + 2 * edge - 2 * bevel);
      const { map: backMap, emissiveMap: backEmissive } = backplateMaps(backW, backH, activePalette);
      const backMat = new T.MeshStandardMaterial({
        map: backMap,
        emissive: new T.Color(activePalette.accent),
        emissiveMap: backEmissive,
        emissiveIntensity: .72,
        metalness: .76,
        roughness: .32,
      });
      const back = mesh(new T.PlaneGeometry(backW, backH), backMat, frame);
      back.name = "canvasScreenBackplate";
      back.position.z = -(depth / 2 + .0015);
      back.rotation.y = Math.PI;
      back.userData = { role: "backplate", base: activePalette.base, accent: activePalette.accent };
      entry.target = frame;
      return frame;
    }

    function pillarGroup({ heights, size = .25, gap = .06, columns = heights.length,
      color = 0x87bafc, parent = scene }) {
      const group = new T.Group();
      parent.add(group);
      const geometry = slab(size, size, 1, size * .1).rotateX(-Math.PI / 2).translate(0, .5, 0);
      const surface = material(color, .55, .28);
      const rows = Math.ceil(heights.length / columns);
      heights.forEach((value, i) => {
        const bar = mesh(geometry, surface, group);
        bar.position.x = (i % columns - (columns - 1) / 2) * (size + gap);
        bar.position.z = (Math.floor(i / columns) - (rows - 1) / 2) * (size + gap);
        bar.scale.y = value;
      });
      return group;
    }

    function ringLayout(items, radius, angle = 0) {
      items.forEach((item, i) => {
        const yaw = angle + i * Math.PI * 2 / items.length;
        item.position.x = radius * Math.sin(yaw);
        item.position.z = radius * Math.cos(yaw);
        item.rotation.y = yaw;
      });
    }

    function pedestal({ radius = 2, height = .18, color = 0x344360, parent = scene } = {}) {
      const base = mesh(new T.CylinderGeometry(radius, radius, height, 128),
        material(color, .82, .24), parent);
      base.position.y = -height / 2;
      const trim = mesh(new T.TorusGeometry(radius, .012, 12, 128), material(0xcedbea), base);
      trim.rotation.x = Math.PI / 2;
      trim.position.y = height / 2 - .016;
      return base;
    }

    let pose;
    function draw(t) {
      if (!pose) throw Error("await assetsReady before draw");
      if (context.isContextLost()) throw Error("WebGL2 context lost");
      const { yaw, pitch, distance, roll, target } = track(t);
      camera.position.setFromSphericalCoords(distance, Math.PI / 2 - pitch, yaw);
      camera.position.add(new T.Vector3(...target));
      camera.lookAt(...target);
      camera.rotateZ(roll);
      pose(t);
      for (const update of updates) {
        if (update.target && !isVisible(update.target)) continue;
        update.fn(t);
      }
      renderer.render(scene, camera);
      if (overlay) {
        renderer.autoClear = false;
        renderer.render(overlay, flatCamera);
        renderer.autoClear = true;
      }
    }
    const assetsReady = Promise.all([document.fonts.ready, ...Object.entries(images).map(load)])
      .then(([, ...entries]) => {
        pose = setup({ T, scene, camera, lights, mesh, screen, material, aspect, paint,
          canvasScreen, glassCard, pillarGroup, pedestal, ringLayout, hud, palette: screenPalette,
          maps: Object.fromEntries(entries) });
        draw(0);
      });
    Object.assign(window, { draw, duration, assetsReady, beatPlan,
      scaleTrack: t => track(0).distance / track(t).distance,
      exportAudioPlan: () => ({ duration, events, sfxEvents, beatPlan, bgm, bpm,
        masterGain: pureGain, mixedGain }) });
  }
  OilVideo.three = { rail, phase, mount, paint };
})();
