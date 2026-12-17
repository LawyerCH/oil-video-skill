(() => {
  const T = THREE;
  const mix = T.MathUtils.lerp;
  const clamp = T.MathUtils.clamp;
  const phase = (t, a, b) => T.MathUtils.smootherstep(t, a, b);

  const defaultSans = '"Geist", "Helvetica Neue", "HarmonyOS Sans SC", "PingFang SC", sans-serif';
  const defaultDisplay = '"Geist", "SF Pro Display", "Helvetica Neue", "HarmonyOS Sans SC", "PingFang SC", sans-serif';
  const DEFAULT_FOCAL_MM = 37.5; // Matches legacy 2*atan(0.32/min(1,aspect)) exact FOV.

  function mulberry32(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hash2D(ix, iy, seed) {
    let h = Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263) ^ Math.imul(seed, 1442695041);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  function tileNoise(u, v, freqX, freqY, seed) {
    const x = u * freqX, y = v * freqY;
    const x0 = Math.floor(x), y0 = Math.floor(y);
    const fx = x - x0, fy = y - y0;
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const ix0 = ((x0 % freqX) + freqX) % freqX;
    const iy0 = ((y0 % freqY) + freqY) % freqY;
    const ix1 = (ix0 + 1) % freqX;
    const iy1 = (iy0 + 1) % freqY;
    const n00 = hash2D(ix0, iy0, seed);
    const n10 = hash2D(ix1, iy0, seed);
    const n01 = hash2D(ix0, iy1, seed);
    const n11 = hash2D(ix1, iy1, seed);
    return mix(mix(n00, n10, sx), mix(n01, n11, sx), sy);
  }

  function catmull(p0, p1, p2, p3, u) {
    const u2 = u * u, u3 = u2 * u;
    return 0.5 * (
      2 * p1 +
      (-p0 + p2) * u +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * u2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * u3
    );
  }

  function hermite(p0, p1, m0, m1, u) {
    const u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * p0 + (u3 - 2 * u2 + u) * m0 +
      (-2 * u3 + 3 * u2) * p1 + (u3 - u2) * m1;
  }

  function normalizeKey(raw, index, throughSet) {
    if (Array.isArray(raw)) {
      const [time, yaw = 0, pitch = 0, distance, roll = 0, tx = 0, ty = 0, tz = 0,
        focalLength = DEFAULT_FOCAL_MM, focusDistance = 0, aperture = 0] = raw;
      return {
        t: time, yaw, pitch, distance, roll,
        target: [tx, ty, tz],
        focalLength: focalLength ?? DEFAULT_FOCAL_MM,
        focusDistance: focusDistance ?? 0,
        aperture: aperture ?? 0,
        through: throughSet.has(index),
      };
    }
    if (raw && typeof raw === "object") {
      const target = Array.isArray(raw.target)
        ? [raw.target[0] ?? 0, raw.target[1] ?? 0, raw.target[2] ?? 0]
        : [raw.tx ?? raw.x ?? 0, raw.ty ?? raw.y ?? 0, raw.tz ?? raw.z ?? 0];
      return {
        t: raw.t ?? raw.time ?? 0,
        yaw: raw.yaw ?? raw.azimuth ?? 0,
        pitch: raw.pitch ?? raw.elevation ?? 0,
        distance: raw.distance ?? raw.d ?? 5,
        roll: raw.roll ?? 0,
        target,
        focalLength: raw.focalLength ?? raw.focal ?? DEFAULT_FOCAL_MM,
        focusDistance: raw.focusDistance ?? raw.focus ?? 0,
        aperture: raw.aperture ?? raw.fStop ?? 0,
        through: Boolean(raw.through || throughSet.has(index)),
      };
    }
    throw Error("invalid camera rail keyframe at index " + index);
  }

  function computeDrift(t, driftOpt) {
    if (!driftOpt) return { yaw: 0, pitch: 0, roll: 0, ty: 0, tx: 0 };
    const amp = driftOpt === true ? 1 : typeof driftOpt === "number" ? driftOpt : (driftOpt.amp ?? 1);
    const speed = typeof driftOpt === "object" ? (driftOpt.speed ?? 1) : 1;
    const s = t * speed;
    return {
      yaw: amp * (0.0085 * Math.sin(s * 0.43 + 0.3) + 0.0045 * Math.sin(s * 1.13 + 1.7)),
      pitch: amp * (0.006 * Math.sin(s * 0.37 + 2.1) + 0.003 * Math.cos(s * 0.89 + 0.5)),
      roll: amp * (0.0045 * Math.sin(s * 0.29 + 1.1)),
      tx: amp * (0.012 * Math.sin(s * 0.51 + 0.8)),
      ty: amp * (0.014 * Math.sin(s * 0.67 + 2.4)),
    };
  }

  // [seconds, azimuth, elevation, distance, roll, targetX, targetY, targetZ, focalLength, focusDistance, aperture]
  // Or object form: { t, yaw, pitch, distance, roll, target, focalLength, focusDistance, aperture, through }
  // Angles are continuous (in degrees), distances & focal lengths interpolate geometrically.
  function rail(keys, { smooth = "stop", continuous = false, through = [], drift = 0 } = {}) {
    if (!["stop", "catmull"].includes(smooth)) throw Error("invalid rail smooth mode: " + smooth);
    const throughSet = new Set(Array.isArray(through) ? through : []);
    const parsed = keys.map((k, i) => normalizeKey(k, i, throughSet));
    if (!parsed.length || parsed.some((k, i) =>
      !Number.isFinite(k.t) || !(k.distance > 0) || !(k.focalLength > 0) ||
      (i && k.t <= parsed[i - 1].t))) throw Error("invalid camera rail");
    const spline = continuous || smooth === "catmull";
    const hasThrough = parsed.some(k => k.through);

    function sampleField(k, f) {
      if (f === "logDist") return Math.log(k.distance);
      if (f === "logFocal") return Math.log(k.focalLength);
      if (f === "tx") return k.target[0];
      if (f === "ty") return k.target[1];
      if (f === "tz") return k.target[2];
      return k[f];
    }

    function tangent(idx, f) {
      if (!parsed[idx].through || idx === 0 || idx === parsed.length - 1) return 0;
      const prev = parsed[idx - 1], next = parsed[idx + 1];
      const dt = next.t - prev.t;
      if (!(dt > 0)) return 0;
      return (sampleField(next, f) - sampleField(prev, f)) / dt;
    }

    return t => {
      const i = parsed.findIndex(k => k.t > t);
      const bIndex = i < 0 ? parsed.length - 1 : i;
      const aIndex = i < 0 ? parsed.length - 1 : Math.max(0, i - 1);
      const a = parsed[aIndex];
      const b = i > 0 ? parsed[bIndex] : a;
      const rad = Math.PI / 180;
      const d = computeDrift(t, drift);

      let yawDeg, pitchDeg, rollDeg, distance, tx, ty, tz, focalLength, focusDistance, aperture;
      if (a === b) {
        yawDeg = a.yaw; pitchDeg = a.pitch; rollDeg = a.roll;
        distance = a.distance;
        [tx, ty, tz] = a.target;
        focalLength = a.focalLength;
        focusDistance = a.focusDistance;
        aperture = a.aperture;
      } else if (spline && parsed.length >= 3) {
        const u = clamp((t - a.t) / (b.t - a.t), 0, 1);
        const k0 = parsed[Math.max(0, aIndex - 1)];
        const k3 = parsed[Math.min(parsed.length - 1, bIndex + 1)];
        const v = f => catmull(sampleField(k0, f), sampleField(a, f), sampleField(b, f), sampleField(k3, f), u);
        yawDeg = v("yaw"); pitchDeg = v("pitch"); rollDeg = v("roll");
        distance = Math.exp(v("logDist"));
        tx = v("tx"); ty = v("ty"); tz = v("tz");
        focalLength = Math.max(12, Math.exp(v("logFocal")));
        focusDistance = Math.max(0, v("focusDistance"));
        aperture = Math.max(0, v("aperture"));
      } else if (hasThrough && (a.through || b.through)) {
        const dt = b.t - a.t;
        const u = clamp((t - a.t) / dt, 0, 1);
        const v = f => hermite(
          sampleField(a, f), sampleField(b, f),
          tangent(aIndex, f) * dt, tangent(bIndex, f) * dt, u,
        );
        yawDeg = v("yaw"); pitchDeg = v("pitch"); rollDeg = v("roll");
        distance = Math.exp(v("logDist"));
        tx = v("tx"); ty = v("ty"); tz = v("tz");
        focalLength = Math.max(12, Math.exp(v("logFocal")));
        focusDistance = Math.max(0, v("focusDistance"));
        aperture = Math.max(0, v("aperture"));
      } else {
        const u = phase(t, a.t, b.t);
        const v = f => mix(sampleField(a, f), sampleField(b, f), u);
        yawDeg = v("yaw"); pitchDeg = v("pitch"); rollDeg = v("roll");
        distance = a.distance * (b.distance / a.distance) ** u;
        tx = v("tx"); ty = v("ty"); tz = v("tz");
        focalLength = a.focalLength * (b.focalLength / a.focalLength) ** u;
        focusDistance = Math.max(0, v("focusDistance"));
        aperture = Math.max(0, v("aperture"));
      }

      const resolvedFocus = focusDistance > 0 ? focusDistance : distance;
      return {
        yaw: yawDeg * rad + d.yaw,
        pitch: pitchDeg * rad + d.pitch,
        roll: rollDeg * rad + d.roll,
        distance,
        target: [tx + d.tx, ty + d.ty, tz],
        focalLength,
        focusDistance: resolvedFocus,
        aperture,
      };
    };
  }

  // One-line macro close-up keyframe builder for rail([...])
  function macro(target = [0, 0, 0], {
    t = 0, yaw = 34, pitch = 11, distance = 1.25, roll = -5,
    focalLength = 105, focusDistance = 0, aperture = 1.8, through = false,
  } = {}) {
    const tgt = Array.isArray(target) ? target
      : (target && typeof target.getWorldPosition === "function"
        ? (() => { const v = new T.Vector3(); target.getWorldPosition(v); return [v.x, v.y, v.z]; })()
        : [0, 0, 0]);
    return {
      t, yaw, pitch, distance, roll,
      target: tgt,
      focalLength,
      focusDistance: focusDistance > 0 ? focusDistance : distance,
      aperture,
      through,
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

  // 4 Studio Lighting & Environment Rigs (Softboxes, Strip Lights, Bounce Cards, Black Flags)
  const presets = {
    "obsidian-studio": {
      exposure: 1.06,
      background: ["#1c2330", "#090c12"],
      groundColor: 0x222938,
      sky: 0xdce6f5, floor: 0x1b2333, fill: .42,
      key: [0xfff6e7, 2.35, -4.5, 6.0, 3.8],
      fillDir: [0x9cb9dc, 0.55, 5.2, 2.6, 3.5],
      rim: [0xc0dbff, 3.1, 3.4, 2.6, -4.6],
      practical: [0x7eb8ff, 0.0, 0, 1.5, -2.5],
      env: {
        roomTop: "#202736", roomMid: "#10141d", roomBottom: "#07090e",
        softboxes: [
          { pos: [-7.5, 6.2, 5.0], size: [6.8, 4.6], color: "#fff5e6", intensity: 6.2, falloff: 0.72 },
          { pos: [0.5, 9.8, 0.5], size: [8.4, 3.2], color: "#f2f7ff", intensity: 4.4, falloff: 0.65 },
        ],
        strips: [
          { pos: [6.8, 3.2, -5.8], size: [1.3, 8.8], color: "#b6d8ff", intensity: 7.4 },
          { pos: [-6.4, 1.6, -5.2], size: [1.0, 7.2], color: "#ffe3c2", intensity: 3.6 },
        ],
        bounces: [
          { pos: [7.6, 1.2, 4.4], size: [6.0, 4.0], color: "#cfd8e6", intensity: 1.25 },
          { pos: [0, -7.8, 1.2], size: [12.0, 10.0], color: "#2b3342", intensity: 0.55 },
        ],
        flags: [
          { pos: [-2.2, 2.8, 8.5], size: [3.2, 7.6] },
          { pos: [4.2, 4.2, 6.4], size: [2.6, 6.8] },
          { pos: [0.0, 1.8, -8.8], size: [4.8, 7.4] },
        ],
      },
      palette: {
        base: "#12151c", panel: "#202530", ink: "#f7f8fa", muted: "#a2acb9",
        accent: "#e4ecf7", line: "#363e4d",
      },
    },
    "gallery-light": {
      exposure: 1.0,
      background: ["#f5f7fa", "#b8c4d1"],
      groundColor: 0xe6eaf0,
      sky: 0xffffff, floor: 0xc2bcb6, fill: .48,
      key: [0xfff9f2, 2.65, 2.8, 6.8, 4.4],
      fillDir: [0xe6effa, 0.42, -5.0, 3.2, 3.6],
      rim: [0xe0eeff, 2.0, -4.8, 2.0, -3.2],
      practical: [0xffffff, 0.0, 0, 2.2, -2.5],
      env: {
        roomTop: "#f3f5f8", roomMid: "#d7dde6", roomBottom: "#9ea7b4",
        softboxes: [
          { pos: [6.8, 6.8, 5.2], size: [8.2, 5.6], color: "#fffcf7", intensity: 5.0, falloff: 0.68 },
          { pos: [-1.2, 9.6, 0.8], size: [9.5, 4.4], color: "#ffffff", intensity: 3.8, falloff: 0.6 },
        ],
        strips: [
          { pos: [-7.2, 2.8, -4.6], size: [1.5, 8.4], color: "#e6f2ff", intensity: 4.8 },
        ],
        bounces: [
          { pos: [-7.5, 1.5, 4.6], size: [7.0, 4.6], color: "#ffffff", intensity: 1.75 },
          { pos: [0, -7.5, 0], size: [14.0, 14.0], color: "#dce2ea", intensity: 1.1 },
        ],
        flags: [
          { pos: [2.4, 2.4, -7.8], size: [4.6, 8.4] },
          { pos: [-3.8, 3.2, 7.6], size: [3.0, 7.8] },
          { pos: [7.8, 1.6, -2.2], size: [3.2, 7.4] },
        ],
      },
      palette: {
        base: "#1d2733", panel: "#2c3a4b", ink: "#f8fafc", muted: "#b0c0d0",
        accent: "#60a5fa", line: "#42556b",
      },
    },
    "cobalt-lab": {
      exposure: 1.05,
      background: ["#1d4e9a", "#050b1c"],
      groundColor: 0x09162e,
      sky: 0xaad4ff, floor: 0x121d54, fill: .52,
      key: [0xeafaff, 2.45, -5.0, 4.2, 4.2],
      fillDir: [0x4c82ff, 0.68, 4.6, 2.4, 3.2],
      rim: [0x2feaff, 3.8, 5.2, 1.8, -3.0],
      practical: [0x38f2ff, 0.0, 1.8, 1.4, -2.0],
      env: {
        roomTop: "#132c5c", roomMid: "#09183a", roomBottom: "#040a1a",
        softboxes: [
          { pos: [-7.2, 5.4, 5.2], size: [6.4, 4.4], color: "#dff6ff", intensity: 6.4, falloff: 0.7 },
          { pos: [0, 9.5, 0], size: [7.6, 2.8], color: "#88c9ff", intensity: 4.5, falloff: 0.65 },
        ],
        strips: [
          { pos: [7.0, 2.6, -4.4], size: [1.3, 8.8], color: "#2ceeff", intensity: 8.5 },
          { pos: [-6.6, 2.0, -5.6], size: [1.1, 7.0], color: "#4f7cff", intensity: 5.4 },
        ],
        bounces: [
          { pos: [6.8, 1.0, 5.2], size: [5.4, 3.6], color: "#578dff", intensity: 1.55 },
          { pos: [0, -7.6, 0], size: [12.0, 12.0], color: "#152b63", intensity: 0.7 },
        ],
        flags: [
          { pos: [1.4, 2.6, 8.6], size: [3.4, 7.6] },
          { pos: [-4.0, 3.2, -7.8], size: [3.2, 7.2] },
        ],
      },
      palette: {
        base: "#071329", panel: "#142949", ink: "#f5faff", muted: "#aec7e8",
        accent: "#56f1db", line: "#375378",
      },
    },
    "warm-atelier": {
      exposure: 1.04,
      background: ["#c98d4e", "#26100c"],
      groundColor: 0x26140f,
      sky: 0xffe8c7, floor: 0x6b321d, fill: .48,
      key: [0xffd799, 2.55, 5.0, 5.2, 3.2],
      fillDir: [0xe89e6b, 0.56, -4.8, 2.5, 3.4],
      rim: [0xff8c46, 3.4, -4.2, 3.0, -3.8],
      practical: [0xff9a45, 0.0, -1.6, 1.4, -2.0],
      env: {
        roomTop: "#4d2a1b", roomMid: "#2c1610", roomBottom: "#140907",
        softboxes: [
          { pos: [7.4, 5.8, 4.6], size: [6.8, 4.8], color: "#ffe1b0", intensity: 6.2, falloff: 0.74 },
          { pos: [-0.6, 9.5, 0.8], size: [7.8, 3.2], color: "#fff1d6", intensity: 4.0, falloff: 0.65 },
        ],
        strips: [
          { pos: [-6.8, 3.2, -5.0], size: [1.3, 8.6], color: "#ff9047", intensity: 7.8 },
          { pos: [6.0, 1.8, -6.0], size: [1.0, 7.2], color: "#ffd28c", intensity: 4.2 },
        ],
        bounces: [
          { pos: [-7.4, 1.2, 4.6], size: [5.8, 3.8], color: "#e5a97d", intensity: 1.45 },
          { pos: [0, -7.6, 0], size: [12.0, 12.0], color: "#5e301e", intensity: 0.65 },
        ],
        flags: [
          { pos: [-1.8, 2.8, 8.5], size: [3.2, 7.6] },
          { pos: [4.6, 2.6, -7.6], size: [3.4, 7.2] },
        ],
      },
      palette: {
        base: "#24130f", panel: "#3c2119", ink: "#fff6ea", muted: "#e0bfa0",
        accent: "#ff9b4a", line: "#643b2c",
      },
    },
  };

  function makeSoftboxTexture(isStrip = false, falloff = 0.72) {
    const w = isStrip ? 128 : 256;
    const h = 256;
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#08090b"; // subtle softbox housing bezel
    ctx.fillRect(0, 0, w, h);
    const padX = Math.round(w * 0.055), padY = Math.round(h * 0.045);
    const iw = w - padX * 2, ih = h - padY * 2;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(padX, padY, iw, ih, Math.min(iw, ih) * 0.08);
    ctx.clip();
    const cx = w / 2, cy = h / 2;
    ctx.translate(cx, cy);
    ctx.scale(iw / 2, ih / 2);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1.35);
    g.addColorStop(0, "#ffffff");
    g.addColorStop(clamp(falloff * 0.55, 0.2, 0.65), "#f2f2f2");
    g.addColorStop(clamp(falloff, 0.45, 0.88), "#b8b8b8");
    g.addColorStop(1, "#383838");
    ctx.fillStyle = g;
    ctx.fillRect(-1.5, -1.5, 3, 3);
    ctx.restore();
    const tex = new T.CanvasTexture(c);
    tex.colorSpace = T.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  function buildStudioEnv(renderer, presetName, presetCfg, envOverride = {}) {
    const cfg = {
      ...presetCfg.env,
      ...envOverride,
    };
    const intensityScale = envOverride.intensity ?? 1;
    const envScene = new T.Scene();
    const disposables = [];
    const track = obj => { disposables.push(obj); return obj; };

    // Smooth vertical studio room gradient dome (eliminates harsh flat-color bands)
    const domeTex = track(paint(64, 256, (c, W, H) => {
      const g = c.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, cfg.roomTop);
      g.addColorStop(0.48, cfg.roomMid);
      g.addColorStop(0.56, cfg.roomMid);
      g.addColorStop(1, cfg.roomBottom);
      c.fillStyle = g;
      c.fillRect(0, 0, W, H);
    }));
    const domeGeo = track(new T.SphereGeometry(24, 40, 24));
    const domeMat = track(new T.MeshBasicMaterial({ map: domeTex, side: T.BackSide }));
    envScene.add(new T.Mesh(domeGeo, domeMat));

    const softTex = track(makeSoftboxTexture(false, 0.72));
    const stripTex = track(makeSoftboxTexture(true, 0.78));
    const planeGeo = track(new T.PlaneGeometry(1, 1));
    const origin = new T.Vector3(0, 0, 0);

    function addPanel(item, tex, isFlag = false) {
      const col = isFlag ? new T.Color(0x020305)
        : new T.Color(item.color ?? "#ffffff").multiplyScalar((item.intensity ?? 1) * intensityScale);
      const mat = track(new T.MeshBasicMaterial({
        color: col,
        map: isFlag ? null : tex,
        side: T.DoubleSide,
      }));
      const panel = new T.Mesh(planeGeo, mat);
      panel.scale.set(item.size[0], item.size[1], 1);
      panel.position.set(item.pos[0], item.pos[1], item.pos[2]);
      panel.lookAt(origin);
      if (item.roll) panel.rotateZ(item.roll);
      envScene.add(panel);
    }

    const softboxes = cfg.softboxes ?? [];
    const strips = cfg.strips ?? [];
    const bounces = cfg.bounces ?? [];
    const flags = cfg.flags ?? [];
    softboxes.forEach(s => addPanel(s, softTex, false));
    strips.forEach(s => addPanel(s, stripTex, false));
    bounces.forEach(b => addPanel(b, softTex, false));
    flags.forEach(f => addPanel(f, null, true));

    if (envOverride.rotation) envScene.rotation.y = envOverride.rotation;

    const pmrem = new T.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const envRT = pmrem.fromScene(envScene, 0.032);
    pmrem.dispose();
    for (const d of disposables) d.dispose();

    const signature = [
      presetName, cfg.roomTop, cfg.roomBottom,
      softboxes.map(s => s.color + "@" + s.intensity).join("|"),
      strips.map(s => s.color + "@" + s.intensity).join("|"),
      "flags:" + flags.length,
    ].join(";");

    return {
      renderTarget: envRT,
      texture: envRT.texture,
      meta: {
        preset: presetName,
        signature,
        softboxCount: softboxes.length,
        stripCount: strips.length,
        bounceCount: bounces.length,
        flagCount: flags.length,
        mapping: envRT.texture.mapping,
      },
    };
  }

  function studio(renderer, scene, preset, { key, rim, fill, fillDir, practical, shadowSize = 7, env: envOpt } = {}) {
    if (!Object.hasOwn(presets, preset)) throw Error("unknown studio preset: " + preset);
    const p = presets[preset];
    scene.background = Array.isArray(p.background) ? paint(1024, 1024, c => {
      const glow = c.createRadialGradient(340, 120, 0, 380, 220, 1060);
      glow.addColorStop(0, p.background[0]);
      glow.addColorStop(1, p.background[1]);
      c.fillStyle = glow;
      c.fillRect(0, 0, 1024, 1024);
    }) : new T.Color(p.background);

    const bakedEnv = buildStudioEnv(renderer, preset, p, envOpt);
    scene.environment = bakedEnv.texture;
    scene.userData.studioEnv = bakedEnv.meta;

    const makeDir = ([color, power, x, y, z], override, shadows = false) => {
      const lamp = new T.DirectionalLight(color, override ?? power);
      lamp.position.set(x, y, z);
      if (shadows) {
        lamp.castShadow = true;
        lamp.shadow.mapSize.set(2048, 2048);
        lamp.shadow.camera.near = 0.5;
        lamp.shadow.camera.far = 36;
        const s = shadowSize;
        lamp.shadow.camera.left = -s;
        lamp.shadow.camera.right = s;
        lamp.shadow.camera.top = s;
        lamp.shadow.camera.bottom = -s;
        lamp.shadow.bias = -0.00045;
        lamp.shadow.normalBias = 0.02;
        lamp.shadow.radius = 3.2;
      }
      scene.add(lamp);
      return lamp;
    };

    const hemi = new T.HemisphereLight(p.sky, p.floor, fill ?? p.fill);
    scene.add(hemi);
    const keyLight = makeDir(p.key, key, true);
    const fillLight = makeDir(p.fillDir, fillDir, false);
    const rimLight = makeDir(p.rim, rim, false);
    const [pCol, pInt, px, py, pz] = p.practical;
    const practicalLight = new T.PointLight(pCol, practical ?? pInt, 18, 2);
    practicalLight.position.set(px, py, pz);
    scene.add(practicalLight);

    function setShadowBounds(size = 7, near = 0.5, far = 36) {
      keyLight.shadow.camera.left = -size;
      keyLight.shadow.camera.right = size;
      keyLight.shadow.camera.top = size;
      keyLight.shadow.camera.bottom = -size;
      keyLight.shadow.camera.near = near;
      keyLight.shadow.camera.far = far;
      keyLight.shadow.camera.updateProjectionMatrix();
    }

    return {
      key: keyLight,
      fill: fillLight,
      rim: rimLight,
      practical: practicalLight,
      hemi,
      env: bakedEnv.meta,
      setShadowBounds,
    };
  }

  // Band-limited deterministic procedural normal & roughness texture library (zero macro moire)
  function createTextureLibrary(maxAniso) {
    const cache = new Map();

    function heightToMaps(size, heightFn, normalStrength, roughBase, roughAmp, seed) {
      const hField = new Float32Array(size * size);
      for (let y = 0; y < size; y++) {
        const v = y / size;
        for (let x = 0; x < size; x++) {
          hField[y * size + x] = heightFn(x / size, v, x, y, seed);
        }
      }
      const normData = new Uint8Array(size * size * 4);
      const roughData = new Uint8Array(size * size * 4);
      for (let y = 0; y < size; y++) {
        const ym = (y - 1 + size) % size;
        const yp = (y + 1) % size;
        for (let x = 0; x < size; x++) {
          const xm = (x - 1 + size) % size;
          const xp = (x + 1) % size;
          const dx = (hField[y * size + xp] - hField[y * size + xm]) * normalStrength;
          const dy = (hField[yp * size + x] - hField[ym * size + x]) * normalStrength;
          const nz = 1.0;
          const inv = 1 / Math.hypot(dx, dy, nz);
          const idx = (y * size + x) * 4;
          normData[idx] = Math.round(((-dx * inv) * 0.5 + 0.5) * 255);
          normData[idx + 1] = Math.round(((-dy * inv) * 0.5 + 0.5) * 255);
          normData[idx + 2] = Math.round(((nz * inv) * 0.5 + 0.5) * 255);
          normData[idx + 3] = 255;

          const r = clamp(roughBase + (hField[y * size + x] - 0.5) * roughAmp, 0.02, 0.98);
          const rb = Math.round(r * 255);
          roughData[idx] = roughData[idx + 1] = roughData[idx + 2] = rb;
          roughData[idx + 3] = 255;
        }
      }
      const configure = data => {
        const tex = new T.DataTexture(data, size, size, T.RGBAFormat);
        tex.colorSpace = T.NoColorSpace;
        tex.wrapS = tex.wrapT = T.RepeatWrapping;
        tex.generateMipmaps = true;
        tex.minFilter = T.LinearMipmapLinearFilter;
        tex.magFilter = T.LinearFilter;
        tex.anisotropy = maxAniso;
        tex.needsUpdate = true;
        return tex;
      };
      return { normalMap: configure(normData), roughnessMap: configure(roughData) };
    }

    function get(key, builder) {
      if (!cache.has(key)) cache.set(key, builder());
      return cache.get(key);
    }

    return {
      brushedLinear(scale = 1) {
        return get("brushed-linear:" + scale, () => {
          const maps = heightToMaps(256, (u, v, _x, _y, seed) => {
            // Band-limited elongated directional micro-streaks (no 1px Nyquist moire)
            const n1 = tileNoise(u, v, 8, 96, seed);
            const n2 = tileNoise(u, v, 16, 48, seed + 17);
            const n3 = tileNoise(u, v, 4, 24, seed + 53);
            return 0.5 * n1 + 0.32 * n2 + 0.18 * n3;
          }, 1.35, 0.5, 0.22, 101);
          maps.normalMap.repeat.set(scale, scale);
          maps.roughnessMap.repeat.set(scale, scale);
          return maps;
        });
      },
      brushedRadial(scale = 1) {
        return get("brushed-radial:" + scale, () => {
          const maps = heightToMaps(256, (u, v, _x, _y, seed) => {
            const dx = u - 0.5, dy = v - 0.5;
            const r = Math.hypot(dx, dy);
            const theta = (Math.atan2(dy, dx) / (Math.PI * 2) + 1) % 1;
            // Smooth center fade eliminates central singularity moire
            const fade = clamp(r / 0.08, 0, 1);
            const rings = 0.5 + 0.35 * tileNoise(r * 0.9, theta, 48, 8, seed) +
              0.15 * tileNoise(r * 0.5, theta, 24, 6, seed + 29);
            return mix(0.5, rings, fade);
          }, 1.15, 0.5, 0.18, 202);
          maps.normalMap.repeat.set(scale, scale);
          maps.roughnessMap.repeat.set(scale, scale);
          return maps;
        });
      },
      beadBlasted(scale = 1) {
        return get("bead-blasted:" + scale, () => {
          const maps = heightToMaps(256, (u, v, _x, _y, seed) => (
            0.55 * tileNoise(u, v, 48, 48, seed) +
            0.30 * tileNoise(u, v, 24, 24, seed + 31) +
            0.15 * tileNoise(u, v, 12, 12, seed + 71)
          ), 0.95, 0.5, 0.16, 303);
          maps.normalMap.repeat.set(scale, scale);
          maps.roughnessMap.repeat.set(scale, scale);
          return maps;
        });
      },
      chromeMicro() {
        return get("chrome-micro", () => heightToMaps(128, (u, v, _x, _y, seed) => (
          0.6 * tileNoise(u, v, 8, 8, seed) + 0.4 * tileNoise(u, v, 16, 16, seed + 13)
        ), 0.25, 0.5, 0.12, 404));
      },
      polymerStipple(scale = 1) {
        return get("polymer:" + scale, () => {
          const maps = heightToMaps(256, (u, v, _x, _y, seed) => (
            0.6 * tileNoise(u, v, 40, 40, seed) + 0.4 * tileNoise(u, v, 16, 16, seed + 19)
          ), 1.05, 0.5, 0.18, 505);
          maps.normalMap.repeat.set(scale, scale);
          maps.roughnessMap.repeat.set(scale, scale);
          return maps;
        });
      },
      ceramicGlaze() {
        return get("ceramic-glaze", () => heightToMaps(128, (u, v, _x, _y, seed) => (
          0.65 * tileNoise(u, v, 6, 6, seed) + 0.35 * tileNoise(u, v, 12, 12, seed + 41)
        ), 0.4, 0.5, 0.14, 606));
      },
      fabricWeave(scale = 2) {
        return get("fabric:" + scale, () => {
          const maps = heightToMaps(256, (u, v, _x, _y, seed) => {
            const warp = Math.sin(u * Math.PI * 2 * 24);
            const weft = Math.sin(v * Math.PI * 2 * 24);
            const twill = Math.sin((u + v) * Math.PI * 2 * 12);
            const weave = 0.5 + 0.22 * warp * weft + 0.14 * twill;
            const fiber = tileNoise(u, v, 48, 48, seed) * 0.14;
            return clamp(weave + fiber - 0.07, 0, 1);
          }, 1.9, 0.5, 0.24, 707);
          maps.normalMap.repeat.set(scale, scale);
          maps.roughnessMap.repeat.set(scale, scale);
          return maps;
        });
      },
      cycloramaPaper() {
        return get("cyclo-paper", () => {
          const maps = heightToMaps(256, (u, v, _x, _y, seed) => (
            0.5 * tileNoise(u, v, 16, 16, seed) + 0.5 * tileNoise(u, v, 32, 32, seed + 23)
          ), 0.35, 0.5, 0.12, 808);
          maps.normalMap.repeat.set(4, 4);
          maps.roughnessMap.repeat.set(4, 4);
          return maps;
        });
      },
    };
  }

  // Keep the outer dimensions exact including the bevel.
  function slab(w, h, depth, radius, { bevel = Math.min(.022, depth / 4, radius / 2),
    bevelSegments = 6, curveSegments = 16 } = {}) {
    const r = Math.min(radius, w / 2, h / 2);
    const b = Math.min(bevel, depth / 2.4, r * 0.8);
    const x = Math.max(0.0001, w / 2 - r), y = Math.max(0.0001, h / 2 - r);
    const shape = new T.Shape();
    [[x, y], [-x, y], [-x, -y], [x, -y]].forEach(([a, c], i) => {
      shape.absarc(a, c, Math.max(0.0005, r - b), i * Math.PI / 2, (i + 1) * Math.PI / 2);
    });
    shape.closePath();
    const core = Math.max(0.001, depth - 2 * b);
    return new T.ExtrudeGeometry(shape, {
      depth: core, bevelSize: b, bevelThickness: b, bevelSegments, curveSegments,
    }).translate(0, 0, -core / 2);
  }

  // High-precision studio geometry builders (zero visible polygon faceting in macro)
  const geo = {
    bevelBox(w, h, d, { radius = Math.min(w, h) * 0.12, bevel = Math.min(0.025, d * 0.18),
      bevelSegments = 8, curveSegments = 24 } = {}) {
      return slab(w, h, d, radius, { bevel, bevelSegments, curveSegments });
    },
    chamferCylinder(rTop, rBottom = rTop, height = 1, { bevel = Math.min(rTop, rBottom, height) * 0.08,
      radialSegments = 144, bevelSegments = 6 } = {}) {
      const b = Math.min(bevel, height * 0.35, rTop * 0.45, rBottom * 0.45);
      const half = height / 2;
      const pts = [new T.Vector2(0, -half), new T.Vector2(Math.max(0.001, rBottom - b), -half)];
      for (let i = 0; i <= bevelSegments; i++) {
        const a = -Math.PI / 2 + (i / bevelSegments) * (Math.PI / 2);
        pts.push(new T.Vector2(rBottom - b + Math.cos(a) * b, -half + b + Math.sin(a) * b));
      }
      for (let i = 0; i <= bevelSegments; i++) {
        const a = (i / bevelSegments) * (Math.PI / 2);
        pts.push(new T.Vector2(rTop - b + Math.cos(a) * b, half - b + Math.sin(a) * b));
      }
      pts.push(new T.Vector2(0, half));
      return new T.LatheGeometry(pts, radialSegments);
    },
    lathe(profile, { segments = 160 } = {}) {
      const pts = profile.map(p => Array.isArray(p) ? new T.Vector2(p[0], p[1]) : p);
      return new T.LatheGeometry(pts, segments);
    },
    ring({ outer = 1, inner = 0.72, depth = 0.24, bevel = 0.015, segments = 160, bevelSegments = 5 } = {}) {
      const b = Math.min(bevel, depth * 0.38, (outer - inner) * 0.38);
      const a = -depth / 2, c = depth / 2;
      const pts = [];
      const arc = (cx, cy, startAng, endAng) => {
        for (let i = 0; i <= bevelSegments; i++) {
          const ang = mix(startAng, endAng, i / bevelSegments);
          pts.push(new T.Vector2(cx + Math.cos(ang) * b, cy + Math.sin(ang) * b));
        }
      };
      // Smoothly rounded 4-corner CNC cross-section for artifact-free macro highlights
      arc(inner + b, a + b, Math.PI, Math.PI * 1.5);
      arc(outer - b, a + b, -Math.PI * 0.5, 0);
      arc(outer - b, c - b, 0, Math.PI * 0.5);
      arc(inner + b, c - b, Math.PI * 0.5, Math.PI);
      pts.push(pts[0].clone());
      return new T.LatheGeometry(pts, segments);
    },
    capsule(radius = 0.3, length = 1, { capSegments = 20, radialSegments = 72 } = {}) {
      return new T.CapsuleGeometry(radius, length, capSegments, radialSegments);
    },
    torus(radius = 1, tube = 0.12, { radialSegments = 36, tubularSegments = 144 } = {}) {
      return new T.TorusGeometry(radius, tube, radialSegments, tubularSegments);
    },
  };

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

  // Deterministic WebGL2 Post-Processing & Finish Pipeline
  function createFinishPipeline(renderer, width, height, opts) {
    const cfg = {
      bloom: opts.bloom ?? 0.14,
      bloomThreshold: opts.bloomThreshold ?? 1.25,
      bloomRadius: opts.bloomRadius ?? 1.45,
      dof: opts.dof ?? 0,
      grain: opts.grain ?? 0.015,
      dither: opts.dither ?? 1,
      vignette: opts.vignette ?? 0.12,
      aberration: opts.aberration ?? 0.0007,
    };

    const hasHalfFloat = renderer.extensions.has("EXT_color_buffer_half_float") ||
      renderer.extensions.has("EXT_color_buffer_float");
    const targetType = hasHalfFloat ? T.HalfFloatType : T.UnsignedByteType;
    const msaaSamples = renderer.capabilities.isWebGL2 ? Math.min(4, renderer.capabilities.maxSamples || 0) : 0;

    const sceneRT = new T.WebGLRenderTarget(width, height, {
      type: targetType,
      samples: msaaSamples,
      minFilter: T.LinearFilter,
      magFilter: T.LinearFilter,
      depthBuffer: true,
      stencilBuffer: false,
    });

    const depthRT = new T.WebGLRenderTarget(width, height, {
      type: targetType,
      samples: 0,
      minFilter: T.NearestFilter,
      magFilter: T.NearestFilter,
      depthBuffer: true,
      stencilBuffer: false,
    });

    const dofRT = new T.WebGLRenderTarget(width, height, {
      type: targetType,
      samples: 0,
      minFilter: T.LinearFilter,
      magFilter: T.LinearFilter,
      depthBuffer: false,
    });

    const bw = Math.max(2, width >> 2), bh = Math.max(2, height >> 2);
    const bloomA = new T.WebGLRenderTarget(bw, bh, {
      type: targetType,
      minFilter: T.LinearFilter,
      magFilter: T.LinearFilter,
      depthBuffer: false,
    });
    const bloomB = new T.WebGLRenderTarget(bw, bh, {
      type: targetType,
      minFilter: T.LinearFilter,
      magFilter: T.LinearFilter,
      depthBuffer: false,
    });

    const postScene = new T.Scene();
    const postCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const quad = new T.Mesh(new T.PlaneGeometry(2, 2), null);
    quad.frustumCulled = false;
    postScene.add(quad);

    const baseVert = `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `;

    // Linear view-space depth material for physical DoF CoC
    const linearDepthMat = new T.ShaderMaterial({
      vertexShader: `
        varying float vViewZ;
        void main() {
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          vViewZ = -mvPos.z;
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        varying float vViewZ;
        void main() {
          gl_FragColor = vec4(vViewZ, 0.0, 0.0, 1.0);
        }
      `,
    });

    // 24-tap Golden-Angle Vogel Disc Optical Bokeh DoF in Linear HDR
    const dofMat = new T.ShaderMaterial({
      uniforms: {
        tColor: { value: null },
        tDepth: { value: null },
        uTexel: { value: new T.Vector2(1 / width, 1 / height) },
        uFocus: { value: 5.0 },
        uCocScale: { value: 0.0 },
        uMaxBlur: { value: 18.0 },
      },
      vertexShader: baseVert,
      fragmentShader: `
        uniform sampler2D tColor;
        uniform sampler2D tDepth;
        uniform vec2 uTexel;
        uniform float uFocus;
        uniform float uCocScale;
        uniform float uMaxBlur;
        varying vec2 vUv;

        float calcCoc(float z) {
          float dist = max(z, 0.05);
          return clamp(abs(dist - uFocus) / dist * uCocScale, 0.0, uMaxBlur);
        }

        void main() {
          vec4 center = texture2D(tColor, vUv);
          float centerZ = texture2D(tDepth, vUv).r;
          float centerCoc = calcCoc(centerZ);
          if (centerCoc < 0.35) {
            // Check small neighborhood for foreground bokeh bleed
            float nearCoc = centerCoc;
            for (int k = 0; k < 4; k++) {
              float a = float(k) * 1.5707963;
              vec2 o = vec2(cos(a), sin(a)) * uTexel * 5.0;
              float nz = texture2D(tDepth, vUv + o).r;
              if (nz < centerZ - 0.15) nearCoc = max(nearCoc, calcCoc(nz));
            }
            if (nearCoc < 0.5) {
              gl_FragColor = center;
              return;
            }
          }
          vec3 acc = center.rgb;
          float wSum = 1.0;
          const int TAPS = 24;
          const float GOLDEN = 2.39996323;
          for (int i = 1; i <= TAPS; i++) {
            float fi = float(i);
            float r = sqrt(fi / float(TAPS));
            float ang = fi * GOLDEN;
            vec2 dir = vec2(cos(ang), sin(ang));
            vec2 uv = clamp(vUv + dir * uTexel * (r * max(centerCoc, 2.0)), vec2(0.001), vec2(0.999));
            float sz = texture2D(tDepth, uv).r;
            float scoc = calcCoc(sz);
            // Allow foreground blur over sharp background, avoid background bleeding onto sharp foreground
            float w = (sz < centerZ) ? smoothstep(0.0, 1.0, scoc / max(centerCoc + 0.5, 1.0)) : 1.0;
            w *= smoothstep(r * max(centerCoc, 0.5) - 0.5, r * max(centerCoc, 0.5) + 1.5, max(scoc, centerCoc));
            vec3 c = texture2D(tColor, uv).rgb;
            // Preserve HDR specular highlights as bright optical bokeh discs
            float hiBoost = 1.0 + 0.35 * max(0.0, max(c.r, max(c.g, c.b)) - 1.0);
            acc += c * w * hiBoost;
            wSum += w * hiBoost;
          }
          gl_FragColor = vec4(acc / max(wSum, 1e-4), center.a);
        }
      `,
      depthTest: false,
      depthWrite: false,
    });

    const bloomExtractMat = new T.ShaderMaterial({
      uniforms: {
        tColor: { value: null },
        uThreshold: { value: cfg.bloomThreshold },
      },
      vertexShader: baseVert,
      fragmentShader: `
        uniform sampler2D tColor;
        uniform float uThreshold;
        varying vec2 vUv;
        void main() {
          vec3 c = texture2D(tColor, vUv).rgb;
          float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
          float knee = 0.45;
          float soft = clamp((luma - (uThreshold - knee)) / (2.0 * knee), 0.0, 1.0);
          float contrib = max(luma - uThreshold, 0.0) + soft * soft * knee * 0.5;
          float scale = contrib / max(luma, 1e-4);
          gl_FragColor = vec4(min(c * scale, vec3(8.0)), 1.0);
        }
      `,
      depthTest: false,
      depthWrite: false,
    });

    const bloomBlurMat = new T.ShaderMaterial({
      uniforms: {
        tColor: { value: null },
        uStep: { value: new T.Vector2(1 / bw, 0) },
      },
      vertexShader: baseVert,
      fragmentShader: `
        uniform sampler2D tColor;
        uniform vec2 uStep;
        varying vec2 vUv;
        void main() {
          vec3 sum = texture2D(tColor, vUv).rgb * 0.227027;
          sum += (texture2D(tColor, vUv + uStep * 1.384615).rgb + texture2D(tColor, vUv - uStep * 1.384615).rgb) * 0.316216;
          sum += (texture2D(tColor, vUv + uStep * 3.230769).rgb + texture2D(tColor, vUv - uStep * 3.230769).rgb) * 0.070270;
          gl_FragColor = vec4(sum, 1.0);
        }
      `,
      depthTest: false,
      depthWrite: false,
    });

    const compositeMat = new T.ShaderMaterial({
      uniforms: {
        tColor: { value: null },
        tBloom: { value: null },
        uBloom: { value: cfg.bloom },
        uAberration: { value: cfg.aberration },
        uVignette: { value: cfg.vignette },
        uGrain: { value: cfg.grain },
        uDither: { value: cfg.dither },
        uTimeSeed: { value: 0.0 },
      },
      toneMapped: true,
      vertexShader: baseVert,
      fragmentShader: `
        uniform sampler2D tColor;
        uniform sampler2D tBloom;
        uniform float uBloom;
        uniform float uAberration;
        uniform float uVignette;
        uniform float uGrain;
        uniform float uDither;
        uniform float uTimeSeed;
        varying vec2 vUv;

        // Deterministic pure hash of integer pixel coords + frame seed (order-independent)
        float hash13(vec3 p3) {
          p3 = fract(p3 * 0.1031);
          p3 += dot(p3, p3.zyx + 31.32);
          return fract((p3.x + p3.y) * p3.z);
        }

        void main() {
          vec2 delta = vUv - 0.5;
          float r2 = dot(delta, delta);
          vec2 caOffset = delta * r2 * uAberration * 4.0;

          vec3 col;
          if (uAberration > 0.00001) {
            col.r = texture2D(tColor, clamp(vUv + caOffset, 0.0, 1.0)).r;
            col.g = texture2D(tColor, vUv).g;
            col.b = texture2D(tColor, clamp(vUv - caOffset, 0.0, 1.0)).b;
          } else {
            col = texture2D(tColor, vUv).rgb;
          }

          if (uBloom > 0.0001) {
            col += texture2D(tBloom, vUv).rgb * uBloom;
          }

          gl_FragColor = vec4(max(col, vec3(0.0)), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>

          vec3 srgb = gl_FragColor.rgb;
          if (uVignette > 0.0001) {
            float vig = 1.0 - uVignette * smoothstep(0.28, 1.15, r2 * 2.2);
            srgb *= vig;
          }

          float luma = dot(srgb, vec3(0.2126, 0.7152, 0.0722));
          vec3 px = vec3(floor(gl_FragCoord.xy), uTimeSeed);
          float h1 = hash13(px + vec3(0.0, 0.0, 0.13));
          float h2 = hash13(px + vec3(19.37, 47.19, 11.73));

          if (uGrain > 0.0001) {
            // Luma-weighted film grain: peaks in midtones, quiet in pure blacks & highlights
            float midWeight = 4.0 * luma * (1.0 - luma);
            float gNoise = (h1 + h2 - 1.0) * uGrain * (0.18 + 0.82 * midWeight);
            srgb += gNoise;
          }

          if (uDither > 0.5) {
            // Triangular PDF dither removes 8-bit gradient banding cleanly
            srgb += (h1 - h2) / 255.0;
          }

          gl_FragColor = vec4(clamp(srgb, 0.0, 1.0), 1.0);
        }
      `,
      depthTest: false,
      depthWrite: false,
    });

    const clearCol = new T.Color();
    function render(scene, camera, t, camState) {
      // 1. Render linear HDR scene to MSAA render target
      renderer.setRenderTarget(sceneRT);
      renderer.clear(true, true, true);
      renderer.render(scene, camera);

      // 2. Optional physical depth-of-field pass
      const aperture = camState.aperture ?? 0;
      const focal = camState.focalLength ?? DEFAULT_FOCAL_MM;
      const dofActive = (aperture > 0.05 && cfg.dof >= 0) || cfg.dof > 0.001;
      let colorTex = sceneRT.texture;

      if (dofActive) {
        const effAperture = aperture > 0.05 ? aperture : (2.2 / Math.max(0.2, cfg.dof));
        const dofMult = cfg.dof > 0 ? cfg.dof : 1.0;
        const cocScale = clamp((focal / effAperture) * 0.42 * dofMult, 0, 26);
        if (cocScale > 0.25) {
          // Hide shadow-catcher / depth-skipped planes during depth pass
          const hidden = [];
          scene.traverse(obj => {
            if (obj.visible && obj.isMesh && (obj.material?.isShadowMaterial || obj.userData?.skipDepth)) {
              obj.visible = false;
              hidden.push(obj);
            }
          });
          const prevBg = scene.background;
          const prevOverride = scene.overrideMaterial;
          renderer.getClearColor(clearCol);
          const prevAlpha = renderer.getClearAlpha();
          scene.background = null;
          scene.overrideMaterial = linearDepthMat;
          renderer.setClearColor(new T.Color(camera.far, 0, 0), 1);
          renderer.setRenderTarget(depthRT);
          renderer.clear(true, true, true);
          renderer.render(scene, camera);
          scene.overrideMaterial = prevOverride;
          scene.background = prevBg;
          renderer.setClearColor(clearCol, prevAlpha);
          for (const obj of hidden) obj.visible = true;

          dofMat.uniforms.tColor.value = sceneRT.texture;
          dofMat.uniforms.tDepth.value = depthRT.texture;
          dofMat.uniforms.uFocus.value = camState.focusDistance ?? camState.distance;
          dofMat.uniforms.uCocScale.value = cocScale;
          quad.material = dofMat;
          renderer.setRenderTarget(dofRT);
          renderer.render(postScene, postCam);
          colorTex = dofRT.texture;
        }
      }

      // 3. Quarter-res separable HDR Bloom
      if (cfg.bloom > 0.0001) {
        bloomExtractMat.uniforms.tColor.value = colorTex;
        quad.material = bloomExtractMat;
        renderer.setRenderTarget(bloomA);
        renderer.render(postScene, postCam);

        const rad = cfg.bloomRadius;
        for (let pass = 0; pass < 2; pass++) {
          const spread = rad * (pass === 0 ? 1.0 : 2.1);
          bloomBlurMat.uniforms.tColor.value = bloomA.texture;
          bloomBlurMat.uniforms.uStep.value.set(spread / bw, 0);
          quad.material = bloomBlurMat;
          renderer.setRenderTarget(bloomB);
          renderer.render(postScene, postCam);

          bloomBlurMat.uniforms.tColor.value = bloomB.texture;
          bloomBlurMat.uniforms.uStep.value.set(0, spread / bh);
          renderer.setRenderTarget(bloomA);
          renderer.render(postScene, postCam);
        }
      }

      // 4. Final composite to screen (ACES/AgX tone mapping + sRGB + vignette + deterministic grain + dither)
      compositeMat.uniforms.tColor.value = colorTex;
      compositeMat.uniforms.tBloom.value = bloomA.texture;
      compositeMat.uniforms.uTimeSeed.value = (Math.round(t * 6000) % 4096) * 0.173;
      quad.material = compositeMat;
      renderer.setRenderTarget(null);
      renderer.render(postScene, postCam);
    }

    return { render, config: cfg };
  }

  function resolveToneMapping(mode = "aces") {
    if (mode === "agx" && T.AgXToneMapping !== undefined) return T.AgXToneMapping;
    if (mode === "none") return T.NoToneMapping;
    return T.ACESFilmicToneMapping;
  }

  function projectBox(object, camera) {
    const box = new T.Box3().setFromObject(object);
    if (box.isEmpty()) return null;
    const corners = [
      new T.Vector3(box.min.x, box.min.y, box.min.z),
      new T.Vector3(box.min.x, box.min.y, box.max.z),
      new T.Vector3(box.min.x, box.max.y, box.min.z),
      new T.Vector3(box.min.x, box.max.y, box.max.z),
      new T.Vector3(box.max.x, box.min.y, box.min.z),
      new T.Vector3(box.max.x, box.min.y, box.max.z),
      new T.Vector3(box.max.x, box.max.y, box.min.z),
      new T.Vector3(box.max.x, box.max.y, box.max.z),
    ];
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    let inFront = 0;
    for (const c of corners) {
      c.project(camera);
      if (c.z >= -1 && c.z <= 1) inFront++;
      const sx = (c.x + 1) * 0.5;
      const sy = (1 - c.y) * 0.5; // 0 = top, 1 = bottom
      minX = Math.min(minX, sx); maxX = Math.max(maxX, sx);
      minY = Math.min(minY, sy); maxY = Math.max(maxY, sy);
    }
    const cMinX = clamp(minX, 0, 1), cMaxX = clamp(maxX, 0, 1);
    const cMinY = clamp(minY, 0, 1), cMaxY = clamp(maxY, 0, 1);
    const widthFrac = Math.max(0, cMaxX - cMinX);
    const heightFrac = Math.max(0, cMaxY - cMinY);
    return {
      minX: cMinX, maxX: cMaxX, minY: cMinY, maxY: cMaxY,
      rawMinX: minX, rawMaxX: maxX, rawMinY: minY, rawMaxY: maxY,
      widthFrac, heightFrac, areaFrac: widthFrac * heightFrac,
      visible: inFront > 0 && widthFrac > 0.001 && heightFrac > 0.001,
    };
  }

  function boxesOverlap(a, b, pad = 0) {
    if (!a || !b) return false;
    return !(a.maxX + pad <= b.minX || a.minX - pad >= b.maxX ||
      a.maxY + pad <= b.minY || a.minY - pad >= b.maxY);
  }

  function mount({
    ratio = "16:9", duration, images = {}, track, events = [], sfxEvents = [],
    beatPlan = [], bgm, bpm, masterGain, lighting, preset = "obsidian-studio",
    palette: customPalette, accent, setup,
    toneMapping = "aces", exposure, finish, env, drift,
  }) {
    const params = new URLSearchParams(location.search);
    const targetRatio = params.get("ratio") || ratio;
    if (!Object.hasOwn(OilVideo.ratios, targetRatio)) throw Error("invalid ratio: " + targetRatio);
    const [width, height] = OilVideo.ratios[targetRatio];
    const canvas = document.querySelector("canvas");
    const context = canvas.getContext("webgl2", { antialias: true, preserveDrawingBuffer: true });
    if (!context) throw Error("WebGL2 unavailable");
    const renderer = new T.WebGLRenderer({ canvas, context, antialias: true });
    renderer.setSize(width, height, false);
    renderer.outputColorSpace = T.SRGBColorSpace;
    renderer.toneMapping = resolveToneMapping(params.get("toneMapping") || toneMapping);
    const presetCfg = presets[preset];
    if (!presetCfg) throw Error("unknown studio preset: " + preset);
    renderer.toneMappingExposure = exposure ?? lighting?.exposure ?? presetCfg.exposure;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFSoftShadowMap;
    canvas.dataset.renderer = "WebGL2";

    const aspect = width / height;
    const isPortrait = aspect < 0.85;
    const fovForFocal = focal => 2 * Math.atan((12 / focal) / Math.min(1, aspect)) * 180 / Math.PI;
    const camera = new T.PerspectiveCamera(fovForFocal(DEFAULT_FOCAL_MM), aspect, .025, 120);
    const scene = new T.Scene();
    const lights = studio(renderer, scene, preset, { ...lighting, env: env ?? lighting?.env });
    const maxAniso = Math.min(16, renderer.capabilities.getMaxAnisotropy());
    const texLib = createTextureLibrary(maxAniso);

    const screenPalette = Object.freeze({
      ...presetCfg.palette,
      ...customPalette,
      ...(accent ? { accent } : {}),
    });
    const pureGain = masterGain ?? .3;
    const mixedGain = masterGain ?? .85;

    const finishParam = params.get("finish");
    const finishEnabled = finishParam === "off" || finishParam === "0" || finish === false
      ? false : true;
    const finishPipeline = finishEnabled
      ? createFinishPipeline(renderer, width, height, typeof finish === "object" && finish ? finish : {})
      : null;

    // Commercial PBR material library + backward-compatible material(color, metalness, roughness)
    function material(color, metalness = .8, roughness = .27, opts = {}) {
      return new T.MeshStandardMaterial({ color, metalness, roughness, ...opts });
    }

    const materials = {
      brushedMetal({ color = 0xcfd5dc, roughness = 0.24, metalness = 0.96, anisotropy = 0.85,
        anisotropyRotation = 0, direction = "linear", scale = 1, normalScale = 0.14,
        clearcoat = 0, envMapIntensity = 1.15 } = {}) {
        const maps = direction === "radial" ? texLib.brushedRadial(scale) : texLib.brushedLinear(scale);
        return new T.MeshPhysicalMaterial({
          color, metalness, roughness,
          normalMap: maps.normalMap,
          normalScale: new T.Vector2(normalScale, normalScale),
          roughnessMap: maps.roughnessMap,
          anisotropy,
          anisotropyRotation,
          clearcoat,
          envMapIntensity,
        });
      },
      anodizedAluminum({ color = 0x2b313b, roughness = 0.34, metalness = 0.88, grain = 0.22,
        scale = 2, clearcoat = 0.12, envMapIntensity = 1.05 } = {}) {
        const maps = texLib.beadBlasted(scale);
        return new T.MeshPhysicalMaterial({
          color, metalness, roughness,
          normalMap: maps.normalMap,
          normalScale: new T.Vector2(grain * 0.45, grain * 0.45),
          roughnessMap: maps.roughnessMap,
          clearcoat,
          clearcoatRoughness: 0.28,
          envMapIntensity,
        });
      },
      polishedChrome({ color = 0xf2f5f9, roughness = 0.06, metalness = 1.0,
        clearcoat = 0.28, envMapIntensity = 1.25 } = {}) {
        const maps = texLib.chromeMicro();
        return new T.MeshPhysicalMaterial({
          color, metalness, roughness,
          normalMap: maps.normalMap,
          normalScale: new T.Vector2(0.03, 0.03),
          roughnessMap: maps.roughnessMap,
          clearcoat,
          clearcoatRoughness: 0.04,
          envMapIntensity,
        });
      },
      mattePolymer({ color = 0x22262e, roughness = 0.62, metalness = 0.04, sheen = 0.18,
        scale = 2, normalScale = 0.12 } = {}) {
        const maps = texLib.polymerStipple(scale);
        return new T.MeshPhysicalMaterial({
          color, metalness, roughness,
          normalMap: maps.normalMap,
          normalScale: new T.Vector2(normalScale, normalScale),
          roughnessMap: maps.roughnessMap,
          sheen,
          sheenRoughness: 0.65,
        });
      },
      softRubber({ color = 0x16181c, roughness = 0.84, metalness = 0.0, sheen = 0.35,
        sheenRoughness = 0.78, scale = 3 } = {}) {
        const maps = texLib.polymerStipple(scale);
        return new T.MeshPhysicalMaterial({
          color, metalness, roughness,
          normalMap: maps.normalMap,
          normalScale: new T.Vector2(0.18, 0.18),
          roughnessMap: maps.roughnessMap,
          sheen,
          sheenRoughness,
          sheenColor: new T.Color(color).lerp(new T.Color(0xffffff), 0.18),
        });
      },
      opticalGlass({ color = 0xffffff, tint = 0xe8f4ff, transmission = 0.94, thickness = 0.45,
        ior = 1.52, roughness = 0.04, clearcoat = 1.0, iridescence = 0.16,
        attenuationDistance = 2.4, envMapIntensity = 1.35 } = {}) {
        return new T.MeshPhysicalMaterial({
          color,
          metalness: 0,
          roughness,
          transmission,
          thickness,
          ior,
          attenuationColor: new T.Color(tint),
          attenuationDistance,
          clearcoat,
          clearcoatRoughness: 0.03,
          iridescence,
          iridescenceIOR: 1.35,
          envMapIntensity,
        });
      },
      ceramic({ color = 0xf2eee7, roughness = 0.16, metalness = 0.02, clearcoat = 0.88,
        clearcoatRoughness = 0.08, envMapIntensity = 1.05 } = {}) {
        const maps = texLib.ceramicGlaze();
        return new T.MeshPhysicalMaterial({
          color, metalness, roughness,
          normalMap: maps.normalMap,
          normalScale: new T.Vector2(0.05, 0.05),
          roughnessMap: maps.roughnessMap,
          clearcoat,
          clearcoatRoughness,
          envMapIntensity,
        });
      },
      fabric({ color = 0x3b4049, roughness = 0.88, metalness = 0.0, sheen = 0.85,
        sheenRoughness = 0.62, weave = 3 } = {}) {
        const maps = texLib.fabricWeave(weave);
        return new T.MeshPhysicalMaterial({
          color, metalness, roughness,
          normalMap: maps.normalMap,
          normalScale: new T.Vector2(0.32, 0.32),
          roughnessMap: maps.roughnessMap,
          sheen,
          sheenRoughness,
          sheenColor: new T.Color(color).lerp(new T.Color(0xffffff), 0.32),
        });
      },
    };
    Object.assign(material, materials);

    function mesh(geometry, surface, parent = scene, shadowOpts = {}) {
      const object = new T.Mesh(geometry, surface);
      const isLit = surface && !surface.isMeshBasicMaterial && !surface.isShaderMaterial &&
        !surface.isShadowMaterial && surface.depthWrite !== false;
      object.castShadow = shadowOpts.castShadow ?? isLit;
      object.receiveShadow = shadowOpts.receiveShadow ?? isLit;
      parent.add(object);
      return object;
    }

    // Tone-mapped calibrated emissive screen surface (prevents clipped highlights & washed-out blacks)
    function makeCalibratedScreenMaterial(map) {
      const exp = Math.max(0.5, renderer.toneMappingExposure);
      return new T.MeshStandardMaterial({
        map,
        color: 0x07090d,
        emissive: 0xffffff,
        emissiveMap: map,
        emissiveIntensity: 1.06 / exp,
        roughness: 0.24,
        metalness: 0.04,
        envMapIntensity: 0.35,
        toneMapped: true,
      });
    }

    function screen(map, w, edge = .045, depth = .1) {
      const h = w * map.image.height / map.image.width;
      const frame = mesh(new T.BoxGeometry(w + edge * 2, h + edge * 2, depth),
        materials.anodizedAluminum({ color: 0x5c6673, roughness: 0.28, metalness: 0.88 }));
      map.anisotropy = Math.min(8, maxAniso);
      const face = mesh(new T.PlaneGeometry(w, h), makeCalibratedScreenMaterial(map), frame,
        { castShadow: false, receiveShadow: false });
      face.position.z = depth / 2 + .001;
      return frame;
    }

    // Studio ground primitive: cyclorama sweep, micro-reflective polished tabletop, or shadowCatcher + baked Contact AO
    function ground({
      type = "cyclorama",
      y = 0,
      size = 24,
      color = presetCfg.groundColor,
      roughness,
      metalness,
      opacity = 0.42,
      contactAO = true,
      parent = scene,
    } = {}) {
      const group = new T.Group();
      group.name = "studioGround";
      group.position.y = y;
      parent.add(group);

      let surface;
      if (type === "shadowCatcher") {
        const mat = new T.ShadowMaterial({ color: 0x000000, opacity, transparent: true, depthWrite: false });
        surface = new T.Mesh(new T.PlaneGeometry(size, size), mat);
        surface.rotation.x = -Math.PI / 2;
        surface.receiveShadow = true;
        surface.castShadow = false;
        surface.userData.skipDepth = true;
        group.add(surface);
      } else if (type === "polished") {
        const maps = texLib.chromeMicro();
        const mat = new T.MeshPhysicalMaterial({
          color,
          roughness: roughness ?? 0.2,
          metalness: metalness ?? 0.28,
          clearcoat: 0.65,
          clearcoatRoughness: 0.14,
          normalMap: maps.normalMap,
          normalScale: new T.Vector2(0.025, 0.025),
          roughnessMap: maps.roughnessMap,
          envMapIntensity: 1.25,
        });
        surface = new T.Mesh(new T.PlaneGeometry(size, size), mat);
        surface.rotation.x = -Math.PI / 2;
        surface.receiveShadow = true;
        surface.castShadow = false;
        group.add(surface);
      } else {
        // Seamless studio cyclorama (flat floor smoothly curving up into rear cove backdrop)
        const floorFront = size * 0.55;
        const floorBack = -size * 0.24;
        const curveR = size * 0.24;
        const wallH = size * 0.55;
        const profile = [];
        const steps = 24;
        profile.push([floorFront, 0], [floorBack, 0]);
        for (let i = 1; i <= steps; i++) {
          const a = (i / steps) * (Math.PI / 2);
          profile.push([floorBack - Math.sin(a) * curveR, curveR - Math.cos(a) * curveR]);
        }
        profile.push([floorBack - curveR, curveR + wallH]);
        const pos = [], uvs = [], idx = [];
        const halfW = size * 0.75;
        for (let i = 0; i < profile.length; i++) {
          const [z, py] = profile[i];
          const v = i / (profile.length - 1);
          pos.push(-halfW, py, z, halfW, py, z);
          uvs.push(0, v, 1, v);
          if (i < profile.length - 1) {
            const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
            // Counter-clockwise winding facing +Y on floor and +Z on cove wall
            idx.push(a, b, c, b, d, c);
          }
        }
        const cycloGeo = new T.BufferGeometry();
        cycloGeo.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
        cycloGeo.setAttribute("uv", new T.Float32BufferAttribute(uvs, 2));
        cycloGeo.setIndex(idx);
        cycloGeo.computeVertexNormals();
        const maps = texLib.cycloramaPaper();
        const mat = new T.MeshStandardMaterial({
          color,
          roughness: roughness ?? 0.9,
          metalness: metalness ?? 0.02,
          normalMap: maps.normalMap,
          normalScale: new T.Vector2(0.06, 0.06),
          roughnessMap: maps.roughnessMap,
          envMapIntensity: 0.22,
        });
        surface = new T.Mesh(cycloGeo, mat);
        surface.receiveShadow = true;
        surface.castShadow = false;
        group.add(surface);
      }

      let contactMesh = null;
      if (contactAO) {
        const ao = typeof contactAO === "object" ? contactAO : {};
        const rx = ao.radiusX ?? ao.radius ?? 1.65;
        const rz = ao.radiusZ ?? ao.radius ?? 1.65;
        const aoOpacity = ao.opacity ?? (type === "shadowCatcher" ? 0.55 : 0.62);
        const aoTex = paint(256, 256, (c, W, H) => {
          const g = c.createRadialGradient(W / 2, H / 2, W * 0.06, W / 2, H / 2, W * 0.49);
          g.addColorStop(0, "rgba(0,0,0,0.92)");
          g.addColorStop(0.38, "rgba(0,0,0,0.52)");
          g.addColorStop(0.72, "rgba(0,0,0,0.14)");
          g.addColorStop(1, "rgba(0,0,0,0)");
          c.fillStyle = g;
          c.fillRect(0, 0, W, H);
        });
        const aoMat = new T.MeshBasicMaterial({
          map: aoTex, transparent: true, opacity: aoOpacity,
          depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1,
        });
        contactMesh = new T.Mesh(new T.PlaneGeometry(rx * 2, rz * 2), aoMat);
        contactMesh.rotation.x = -Math.PI / 2;
        contactMesh.position.set(ao.x ?? 0, 0.0025, ao.z ?? 0);
        contactMesh.userData.skipDepth = true;
        group.add(contactMesh);
      }

      group.surface = surface;
      group.contactAO = contactMesh;
      group.userData = { type, hasContactAO: !!contactMesh };
      group.setContact = (x = 0, z = 0, scaleX = 1, scaleZ = scaleX, op) => {
        if (!contactMesh) return;
        contactMesh.position.x = x;
        contactMesh.position.z = z;
        contactMesh.scale.set(scaleX, scaleZ, 1);
        if (op !== undefined) contactMesh.material.opacity = op;
      };
      return group;
    }

    const updates = [];
    let overlay, flatCamera;
    function ensureOverlay() {
      if (!overlay) {
        overlay = new T.Scene();
        flatCamera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 2);
        flatCamera.position.z = 1;
      }
    }

    function hud(draw) {
      ensureOverlay();
      const { map, entry } = slot(width, height, draw, updates, screenPalette);
      map.generateMipmaps = false;
      map.minFilter = T.LinearFilter;
      const plane = mesh(new T.PlaneGeometry(2, 2), new T.MeshBasicMaterial({
        map, transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
      }), overlay, { castShadow: false, receiveShadow: false });
      entry.target = plane;
      return plane;
    }

    // Hero tracking & Portrait 9:16 composition helper
    let heroObject = null;
    function registerHero(obj) {
      heroObject = obj;
      return obj;
    }

    function portraitLayout(items, {
      mode = "diagonal",
      spanY = 2.6,
      spanX = isPortrait ? 0.72 : 3.2,
      spanZ = 1.35,
      tilt = 0.14,
      portraitScale = 1.12,
    } = {}) {
      const n = items.length;
      if (!n) return items;
      items.forEach((item, i) => {
        const u = n === 1 ? 0 : (i / (n - 1)) * 2 - 1; // -1 .. 1
        if (isPortrait) {
          if (mode === "vertical") {
            item.position.set(0, -u * spanY * 0.5, -Math.abs(u) * spanZ * 0.35);
          } else if (mode === "depthStack") {
            item.position.set(u * spanX * 0.38, -u * spanY * 0.48, -u * spanZ * 0.55);
          } else {
            item.position.set(u * spanX * 0.5, -u * spanY * 0.5, -u * spanZ * 0.4);
          }
          item.rotation.z = tilt * (mode === "vertical" ? 0 : -1);
          item.scale.multiplyScalar(portraitScale);
        } else {
          item.position.set(u * spanX * 0.5, -u * spanY * 0.12, -Math.abs(u) * spanZ * 0.35);
        }
      });
      return items;
    }

    // Scene-Space 3D Text: silkscreen/engraved on surfaces, floors, or studio walls
    function surfaceText(text, {
      width: w = 2.4,
      height: h = 0.5,
      fontSize = 140,
      color = screenPalette.ink,
      weight = 600,
      family = defaultDisplay,
      align = "center",
      tracking = 0,
      metalness = 0.18,
      roughness = 0.35,
      emissive = null,
      emissiveIntensity = 0.25,
      opacity = 1,
      pxPerUnit = 512,
      parent = scene,
    } = {}) {
      const pxW = Math.max(64, Math.round(w * pxPerUnit));
      const pxH = Math.max(64, Math.round(h * pxPerUnit));
      const map = paint(pxW, pxH, (ctx, W, H) => {
        ctx.clearRect(0, 0, W, H);
        ctx.fillStyle = color;
        ctx.font = `${weight} ${fontSize}px ${family}`;
        ctx.textBaseline = "middle";
        const lines = String(text).split("\n");
        const lineH = fontSize * 1.18;
        const startY = H / 2 - ((lines.length - 1) * lineH) / 2;
        lines.forEach((line, li) => {
          const y = startY + li * lineH;
          if (tracking > 0) {
            const chars = [...line];
            const widths = chars.map(ch => ctx.measureText(ch).width);
            const total = widths.reduce((a, b) => a + b, 0) + tracking * Math.max(0, chars.length - 1);
            let x = align === "center" ? (W - total) / 2 : align === "right" ? W - total - 16 : 16;
            ctx.textAlign = "left";
            chars.forEach((ch, ci) => {
              ctx.fillText(ch, x, y);
              x += widths[ci] + tracking;
            });
          } else {
            ctx.textAlign = align;
            const x = align === "center" ? W / 2 : align === "right" ? W - 16 : 16;
            ctx.fillText(line, x, y, W - 32);
          }
        });
      });
      map.anisotropy = maxAniso;
      const mat = new T.MeshStandardMaterial({
        map,
        transparent: true,
        opacity,
        metalness,
        roughness,
        emissive: emissive ? new T.Color(emissive) : new T.Color(color),
        emissiveMap: map,
        emissiveIntensity,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      });
      const plane = mesh(new T.PlaneGeometry(w, h), mat, parent, { castShadow: false, receiveShadow: true });
      plane.userData.role = "surfaceText";
      return plane;
    }

    // Scene-Space 3D Floating Typography (participates in 3D depth, lighting & DoF)
    function spaceType(text, {
      width: w = 3.2,
      height: h = 0.85,
      fontSize = 190,
      sub = "",
      subSize = 54,
      color = screenPalette.ink,
      subColor = screenPalette.accent,
      weight = 700,
      family = defaultDisplay,
      align = "center",
      tracking = 10,
      emissiveIntensity = 0.65,
      parent = scene,
    } = {}) {
      const group = new T.Group();
      parent.add(group);
      const pxW = 1536, pxH = Math.max(256, Math.round(1536 * h / w));
      const canvas = document.createElement("canvas");
      canvas.width = pxW;
      canvas.height = pxH;
      const ctx = canvas.getContext("2d");
      const map = new T.CanvasTexture(canvas);
      map.colorSpace = T.SRGBColorSpace;
      map.anisotropy = maxAniso;

      function renderCanvas(u = 1) {
        const rev = clamp(u, 0, 1);
        ctx.reset();
        const extraTrack = (1 - rev) * 28;
        ctx.fillStyle = color;
        ctx.font = `${weight} ${fontSize}px ${family}`;
        ctx.textBaseline = "middle";
        const mainY = sub ? pxH * 0.4 : pxH * 0.5;
        const chars = [...String(text)];
        const widths = chars.map(ch => ctx.measureText(ch).width);
        const step = tracking + extraTrack;
        const total = widths.reduce((a, b) => a + b, 0) + step * Math.max(0, chars.length - 1);
        let x = align === "center" ? (pxW - total) / 2 : align === "right" ? pxW - total - 24 : 24;
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, pxW, pxH);
        ctx.clip();
        ctx.globalAlpha = rev;
        ctx.textAlign = "left";
        const yOff = (1 - rev) * fontSize * 0.38;
        chars.forEach((ch, ci) => {
          ctx.fillText(ch, x, mainY + yOff);
          x += widths[ci] + step;
        });
        if (sub) {
          ctx.fillStyle = subColor;
          ctx.font = `600 ${subSize}px ${defaultSans}`;
          ctx.textAlign = align;
          const sx = align === "center" ? pxW / 2 : align === "right" ? pxW - 24 : 24;
          ctx.fillText(sub, sx, pxH * 0.78 + yOff * 0.5);
        }
        ctx.restore();
        map.needsUpdate = true;
      }

      renderCanvas(1);
      const mat = new T.MeshStandardMaterial({
        map,
        transparent: true,
        metalness: 0.12,
        roughness: 0.28,
        emissive: new T.Color(0xffffff),
        emissiveMap: map,
        emissiveIntensity,
        depthWrite: false,
      });
      const plane = mesh(new T.PlaneGeometry(w, h), mat, group, { castShadow: false, receiveShadow: false });
      group.setReveal = u => {
        const rev = clamp(u, 0, 1);
        group.visible = rev > 0.001;
        if (group.visible) renderCanvas(rev);
      };
      group.mesh = plane;
      group.userData.role = "spaceType";
      return group;
    }

    // 3D-Anchored Precision Leader Callout with Automatic Hero Bounding-Box Avoidance & Overlap Detection
    const callouts = [];
    let calloutLayer = null;
    function ensureCalloutLayer() {
      if (calloutLayer) return calloutLayer;
      ensureOverlay();
      const c = document.createElement("canvas");
      c.width = width;
      c.height = height;
      const ctx = c.getContext("2d");
      const map = new T.CanvasTexture(c);
      map.colorSpace = T.SRGBColorSpace;
      map.generateMipmaps = false;
      map.minFilter = T.LinearFilter;
      const plane = mesh(new T.PlaneGeometry(2, 2), new T.MeshBasicMaterial({
        map, transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
      }), overlay, { castShadow: false, receiveShadow: false });
      plane.renderOrder = 10;
      calloutLayer = { canvas: c, ctx, map, plane };
      return calloutLayer;
    }

    function callout({
      label,
      sub = "",
      anchor = [0, 0, 0],
      targetObject = null,
      localOffset = [0, 0, 0],
      side = "auto", // "auto" | "left" | "right" | "top" | "bottom"
      avoidHero = true,
      color = screenPalette.ink,
      accentColor = screenPalette.accent,
      lineWidth = 2,
      fontSize,
      margin = 0.055,
      visible = true,
      opacity = 1,
    }) {
      ensureCalloutLayer();
      const entry = {
        label, sub, anchor, targetObject, localOffset, side, avoidHero,
        color, accentColor, lineWidth, fontSize, margin, visible, opacity,
        state: { anchorScreen: null, labelBox: null, heroBox: null, overlapsHero: false, outOfBounds: false },
        setAnchor(a) { entry.anchor = a; },
        setOpacity(o) { entry.opacity = clamp(o, 0, 1); },
        setVisible(v) { entry.visible = Boolean(v); },
        getState() { return entry.state; },
      };
      callouts.push(entry);
      return entry;
    }

    function updateCallouts(issues) {
      if (!calloutLayer) return;
      const { ctx, map, plane } = calloutLayer;
      ctx.reset();
      const active = callouts.filter(c => c.visible && c.opacity > 0.01);
      plane.visible = active.length > 0;
      if (!active.length) {
        map.needsUpdate = true;
        return;
      }

      const heroBox = heroObject && isVisible(heroObject) ? projectBox(heroObject, camera) : null;
      const placedBoxes = [];
      const shortSide = Math.min(width, height);
      const tmpV = new T.Vector3();

      for (const item of active) {
        if (item.targetObject) {
          tmpV.set(item.localOffset[0] ?? 0, item.localOffset[1] ?? 0, item.localOffset[2] ?? 0);
          item.targetObject.localToWorld(tmpV);
        } else {
          tmpV.set(item.anchor[0], item.anchor[1], item.anchor[2]);
        }
        tmpV.project(camera);
        if (tmpV.z < -1 || tmpV.z > 1) {
          item.state = { anchorScreen: null, labelBox: null, heroBox, overlapsHero: false, outOfBounds: true };
          continue;
        }
        const ax = (tmpV.x + 1) * 0.5;
        const ay = (1 - tmpV.y) * 0.5;
        const fSize = item.fontSize ?? Math.round(shortSide * 0.028);
        const subSize = Math.round(fSize * 0.68);
        ctx.font = `600 ${fSize}px ${defaultDisplay}`;
        const labelW = ctx.measureText(item.label).width;
        ctx.font = `500 ${subSize}px ${defaultSans}`;
        const subW = item.sub ? ctx.measureText(item.sub).width : 0;
        const boxW = (Math.max(labelW, subW) + fSize * 1.1) / width;
        const boxH = ((item.sub ? fSize + subSize * 1.45 : fSize * 1.35) + fSize * 0.5) / height;
        const m = item.margin;
        const pad = 0.018;

        const candidates = [];
        const pushCand = (cx, cy) => {
          const minX = clamp(cx - boxW / 2, m, 1 - m - boxW);
          const minY = clamp(cy - boxH / 2, m, 1 - m - boxH);
          candidates.push({ minX, maxX: minX + boxW, minY, maxY: minY + boxH });
        };

        if (!item.avoidHero) {
          const dirX = item.side === "left" ? -1 : 1;
          pushCand(ax + dirX * (boxW * 0.5 + 0.06), ay - 0.04);
        } else {
          const hLeft = heroBox ? heroBox.minX - pad - boxW / 2 : ax - 0.16;
          const hRight = heroBox ? heroBox.maxX + pad + boxW / 2 : ax + 0.16;
          const hTop = heroBox ? heroBox.minY - pad - boxH / 2 : ay - 0.14;
          const hBottom = heroBox ? heroBox.maxY + pad + boxH / 2 : ay + 0.14;

          const pref = item.side === "auto"
            ? (ax >= 0.5 ? ["right", "left", "top", "bottom"] : ["left", "right", "top", "bottom"])
            : [item.side, "right", "left", "top", "bottom"];

          for (const s of pref) {
            if (s === "right") pushCand(Math.max(ax + 0.08 + boxW / 2, hRight), ay);
            else if (s === "left") pushCand(Math.min(ax - 0.08 - boxW / 2, hLeft), ay);
            else if (s === "top") pushCand(ax, Math.min(ay - 0.08 - boxH / 2, hTop));
            else if (s === "bottom") pushCand(ax, Math.max(ay + 0.08 + boxH / 2, hBottom));
          }
          // Corner fallbacks if hero spans wide
          pushCand(1 - m - boxW / 2, m + boxH / 2);
          pushCand(m + boxW / 2, m + boxH / 2);
          pushCand(1 - m - boxW / 2, 1 - m - boxH / 2);
          pushCand(m + boxW / 2, 1 - m - boxH / 2);
        }

        let chosen = candidates[0];
        let bestScore = Infinity;
        for (const cand of candidates) {
          const hitHero = heroBox ? boxesOverlap(cand, heroBox, 0.008) : false;
          const hitOther = placedBoxes.some(b => boxesOverlap(cand, b, 0.01));
          const cx = (cand.minX + cand.maxX) * 0.5;
          const cy = (cand.minY + cand.maxY) * 0.5;
          const dist = Math.hypot(cx - ax, cy - ay);
          const score = (hitHero ? 100 : 0) + (hitOther ? 40 : 0) + dist;
          if (score < bestScore) {
            bestScore = score;
            chosen = cand;
          }
        }
        placedBoxes.push(chosen);

        const overlapsHero = heroBox ? boxesOverlap(chosen, heroBox, 0.002) : false;
        const outOfBounds = chosen.minX < 0 || chosen.maxX > 1 || chosen.minY < 0 || chosen.maxY > 1;
        item.state = {
          anchorScreen: { x: ax, y: ay },
          labelBox: chosen,
          heroBox,
          overlapsHero,
          outOfBounds,
        };
        if (overlapsHero && issues) issues.add("3d callout overlaps hero: " + item.label);
        if (outOfBounds && issues) issues.add("text out of bounds: callout " + item.label);

        // Draw crisp precision leader line + anchor dot + label
        const axPx = ax * width, ayPx = ay * height;
        const bx1 = chosen.minX * width, bx2 = chosen.maxX * width;
        const byMid = ((chosen.minY + chosen.maxY) * 0.5) * height;
        const onRight = (chosen.minX + chosen.maxX) * 0.5 >= ax;
        const endX = onRight ? bx1 - fSize * 0.35 : bx2 + fSize * 0.35;
        const elbowX = onRight ? Math.min(endX - fSize * 0.6, (axPx + endX) * 0.5)
          : Math.max(endX + fSize * 0.6, (axPx + endX) * 0.5);

        ctx.save();
        ctx.globalAlpha = item.opacity;
        ctx.strokeStyle = item.accentColor;
        ctx.lineWidth = item.lineWidth;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();
        ctx.moveTo(axPx, ayPx);
        ctx.lineTo(elbowX, byMid);
        ctx.lineTo(endX, byMid);
        ctx.stroke();

        // Anchor ring & core dot
        ctx.fillStyle = item.accentColor;
        ctx.beginPath();
        ctx.arc(axPx, ayPx, Math.max(3, item.lineWidth * 2), 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = item.color;
        ctx.lineWidth = Math.max(1, item.lineWidth * 0.7);
        ctx.beginPath();
        ctx.arc(axPx, ayPx, Math.max(6, item.lineWidth * 4.2), 0, Math.PI * 2);
        ctx.stroke();

        // Label text
        const textX = onRight ? bx1 + fSize * 0.2 : bx2 - fSize * 0.2;
        ctx.textAlign = onRight ? "left" : "right";
        ctx.textBaseline = "middle";
        ctx.fillStyle = item.color;
        ctx.font = `600 ${fSize}px ${defaultDisplay}`;
        const labelY = item.sub ? byMid - subSize * 0.55 : byMid;
        ctx.fillText(item.label, textX, labelY);
        if (item.sub) {
          ctx.fillStyle = item.accentColor;
          ctx.font = `500 ${subSize}px ${defaultSans}`;
          ctx.fillText(item.sub, textX, byMid + fSize * 0.62);
        }
        ctx.restore();
      }
      map.needsUpdate = true;
    }

    function glassCard({ width: w = 2, height: h = 1, depth = .06, radius = .1,
      color = 0xc8e8ff, opacity = .25, parent = scene } = {}) {
      return mesh(slab(w, h, depth, radius), new T.MeshPhysicalMaterial({
        color, transparent: true, opacity, depthWrite: false, roughness: .14,
        clearcoat: 1, clearcoatRoughness: .06, reflectivity: .88, envMapIntensity: 1.2,
      }), parent, { castShadow: false, receiveShadow: false });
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

        c.fillStyle = "rgba(255,255,255,0.022)";
        for (let y = 2; y < H; y += 5) c.fillRect(0, y, W, 1);

        const pad = Math.round(m * 0.055);
        const rad = Math.round(m * 0.036);
        c.strokeStyle = hex(lineColor);
        c.lineWidth = Math.max(1.5, m * 0.004);
        c.beginPath();
        c.roundRect(pad, pad, W - pad * 2, H - pad * 2, rad);
        c.stroke();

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

      map.anisotropy = Math.min(8, maxAniso);
      emissiveMap.anisotropy = Math.min(8, maxAniso);
      return { map, emissiveMap };
    }

    function canvasScreen({ width: w = 3, pxW = 1440, pxH = 810, height: h = w * pxH / pxW,
      edge = .055, depth = .12, glass = true, draw, parent = scene, palette: localPalette }) {
      if (![w, h, edge, depth].every(v => Number.isFinite(v) && v > 0))
        throw Error("invalid canvasScreen dimensions");
      const activePalette = localPalette ? Object.freeze({ ...screenPalette, ...localPalette }) : screenPalette;
      const { map, entry } = slot(pxW, pxH, draw, updates, activePalette);
      map.anisotropy = Math.min(8, maxAniso);
      const frame = mesh(slab(w + 2 * edge, h + 2 * edge, depth, edge),
        materials.anodizedAluminum({ color: 0x9aa5b8, roughness: 0.22, metalness: 0.9 }), parent);
      // Calibrated tone-mapped emissive front face remains frame.children[0]
      const face = mesh(new T.PlaneGeometry(w, h), makeCalibratedScreenMaterial(map), frame,
        { castShadow: false, receiveShadow: false });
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
        emissiveIntensity: .95,
        metalness: .76,
        roughness: .34,
      });
      const back = mesh(new T.PlaneGeometry(backW, backH), backMat, frame,
        { castShadow: false, receiveShadow: true });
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
      const base = mesh(geo.chamferCylinder(radius, radius, height, { bevel: 0.014, radialSegments: 144 }),
        materials.anodizedAluminum({ color, metalness: .82, roughness: .24 }), parent);
      base.position.y = -height / 2;
      const trim = mesh(geo.torus(radius, .012, 20, 144), materials.polishedChrome({ color: 0xcedbea }), base);
      trim.rotation.x = Math.PI / 2;
      trim.position.y = height / 2 - .016;
      return base;
    }

    let pose;
    const mountDrift = drift;
    function draw(t, issues) {
      if (!pose) throw Error("await assetsReady before draw");
      if (context.isContextLost()) throw Error("WebGL2 context lost");
      const camState = track(t);
      const md = computeDrift(t, mountDrift);
      const yaw = camState.yaw + md.yaw;
      const pitch = camState.pitch + md.pitch;
      const roll = camState.roll + md.roll;
      const target = [camState.target[0] + md.tx, camState.target[1] + md.ty, camState.target[2]];
      const focal = camState.focalLength ?? DEFAULT_FOCAL_MM;
      const nextFov = fovForFocal(focal);
      if (Math.abs(camera.fov - nextFov) > 1e-4) {
        camera.fov = nextFov;
        camera.updateProjectionMatrix();
      }
      camera.position.setFromSphericalCoords(camState.distance, Math.PI / 2 - pitch, yaw);
      camera.position.add(new T.Vector3(target[0], target[1], target[2]));
      camera.lookAt(target[0], target[1], target[2]);
      camera.rotateZ(roll);
      camera.updateMatrixWorld();

      pose(t);
      scene.updateMatrixWorld(true);

      for (const update of updates) {
        if (update.target && !isVisible(update.target)) continue;
        update.fn(t);
      }

      if (calloutLayer) updateCallouts(issues);

      if (finishPipeline) {
        finishPipeline.render(scene, camera, t, camState);
      } else {
        renderer.setRenderTarget(null);
        renderer.render(scene, camera);
      }

      if (overlay) {
        renderer.autoClear = false;
        renderer.render(overlay, flatCamera);
        renderer.autoClear = true;
      }
    }

    const assetsReady = Promise.all([document.fonts.ready, ...Object.entries(images).map(load)])
      .then(([, ...entries]) => {
        pose = setup({
          T, scene, camera, renderer, lights, mesh, screen, material, materials, geo,
          ground, aspect, isPortrait, paint, canvasScreen, glassCard, pillarGroup,
          pedestal, ringLayout, portraitLayout, registerHero, surfaceText, spaceType,
          callout, macro, hud, palette: screenPalette, maps: Object.fromEntries(entries),
        });
        draw(0);
      });

    Object.assign(window, {
      draw, duration, assetsReady, beatPlan,
      scaleTrack: t => {
        const s0 = track(0), st = track(t);
        const f0 = s0.focalLength ?? DEFAULT_FOCAL_MM;
        const ft = st.focalLength ?? DEFAULT_FOCAL_MM;
        return (s0.distance / st.distance) * (ft / f0);
      },
      heroCoverage: t => {
        if (t !== undefined) draw(t);
        return heroObject ? projectBox(heroObject, camera) : null;
      },
      auditCallouts: () => callouts.map(c => ({ label: c.label, visible: c.visible, ...c.state })),
      studioMeta: () => ({
        preset,
        toneMapping: renderer.toneMapping,
        exposure: renderer.toneMappingExposure,
        outputColorSpace: renderer.outputColorSpace,
        shadowMapEnabled: renderer.shadowMap.enabled,
        shadowMapType: renderer.shadowMap.type,
        env: lights.env,
        finishEnabled,
        finish: finishPipeline?.config ?? null,
      }),
      exportAudioPlan: () => ({
        duration, events, sfxEvents, beatPlan, bgm, bpm,
        masterGain: pureGain, mixedGain,
      }),
    });
  }

  OilVideo.three = { rail, macro, phase, mount, paint, geo };
})();
