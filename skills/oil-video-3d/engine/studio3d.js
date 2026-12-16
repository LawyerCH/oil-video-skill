(() => {
  const T = THREE;
  const mix = T.MathUtils.lerp;
  const phase = (t, a, b) => T.MathUtils.smootherstep(t, a, b);

  // [seconds, azimuth, elevation, distance, roll, targetX, targetY, targetZ]
  // Angles are continuous (in degrees), distances interpolate geometrically.
  function rail(keys) {
    if (!keys.length || keys.some(([time, , , d], i) =>
      !(d > 0) || (i && time <= keys[i - 1][0]))) throw Error("invalid camera rail");
    return t => {
      const i = keys.findIndex(k => k[0] > t);
      const a = keys[i < 0 ? keys.length - 1 : Math.max(0, i - 1)];
      const b = i > 0 ? keys[i] : a;
      const u = a === b ? 0 : phase(t, a[0], b[0]);
      const v = j => mix(a[j] ?? 0, b[j] ?? 0, u);
      const rad = Math.PI / 180;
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
    },
    "gallery-light": {
      background: ["#ffffff", "#b4c1cf"], wall: "#8b919d",
      boxes: ["#ffffff", "#fffef7", "#303949", "#fafcff", "#fff7e7", "#454c59"],
      sky: 0xffffff, floor: 0xcac2bb, fill: 1.05,
      key: [0xfff9f2, 1.55, 2, 6, 4], rim: [0xe0eeff, 2, -5, 1, -2],
    },
    "cobalt-lab": {
      background: ["#215cb2", "#04091b"], wall: "#071642",
      boxes: ["#489aff", "#e5faff", "#31e9ff", "#ffffff", "#3348ff", "#1b3d88"],
      sky: 0xb7dbff, floor: 0x182383, fill: .72,
      key: [0xeafaff, 2.4, -5, 3, 4], rim: [0x2feaff, 4, 5, 1, -2],
    },
    "warm-atelier": {
      background: ["#e3a662", "#351611"], wall: "#381e1a",
      boxes: ["#ffe2b2", "#fff5df", "#ff9049", "#ffc679", "#faba93", "#784835"],
      sky: 0xffeed5, floor: 0xa04e30, fill: .67,
      key: [0xffd799, 2.6, 5, 4, 2], rim: [0xff8c46, 3.5, -4, 3, -3],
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

  const palette = Object.freeze({
    base: "#071329", panel: "#142949", ink: "#f5faff", muted: "#aec7e8",
    accent: "#56f1db", line: "#375378",
  });

  function slot(pxW, pxH, draw, updates) {
    if (![pxW, pxH].every(n => Number.isInteger(n) && n > 0) || typeof draw !== "function")
      throw Error("slot requires positive integer pixel dimensions and draw()");
    const canvas = document.createElement("canvas");
    canvas.width = pxW;
    canvas.height = pxH;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    function text(value, x, y, size, { color = palette.ink, weight = 600, align = "left",
      family = "sans-serif", maxWidth = pxW } = {}) {
      ctx.save();
      ctx.font = weight + " " + size + "px " + family;
      ctx.textAlign = align;
      ctx.textBaseline = "middle";
      ctx.fillStyle = color;
      ctx.fillText(value, x, y, maxWidth);
      ctx.restore();
    }
    function rect(x, y, w, h, color = palette.panel, radius = 0) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, radius);
      ctx.fill();
    }
    const ui = Object.freeze({ ctx, palette, text, rect });
    updates.push(t => {
      // Clear the clip, path, state stack and pixels, even on repeated seeks.
      ctx.reset();
      draw(ui, pxW, pxH, t);
      map.needsUpdate = true;
    });
    return map;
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
    beatPlan = [], bgm, bpm, masterGain = 1, lighting, preset = "obsidian-studio", setup }) {
    const params = new URLSearchParams(location.search);
    const [width, height] = OilVideo.ratios[params.get("ratio") || ratio];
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
      const map = slot(width, height, draw, updates);
      map.generateMipmaps = false;
      map.minFilter = T.LinearFilter;
      return mesh(new T.PlaneGeometry(2, 2), new T.MeshBasicMaterial({
        map, transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
      }), overlay);
    }

    function glassCard({ width = 2, height = 1, depth = .06, radius = .1,
      color = 0xc8e8ff, opacity = .25, parent = scene } = {}) {
      return mesh(slab(width, height, depth, radius), new T.MeshPhysicalMaterial({
        color, transparent: true, opacity, depthWrite: false, roughness: .16,
        clearcoat: 1, clearcoatRoughness: .08, reflectivity: .85,
      }), parent);
    }

    function canvasScreen({ width: w = 3, pxW = 1440, pxH = 810, height: h = w * pxH / pxW,
      edge = .055, depth = .12, glass = true, draw, parent = scene }) {
      if (![w, h, edge, depth].every(v => Number.isFinite(v) && v > 0))
        throw Error("invalid canvasScreen dimensions");
      const map = slot(pxW, pxH, draw, updates);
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
      for (const update of updates) update(t);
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
          canvasScreen, glassCard, pillarGroup, pedestal, ringLayout, hud,
          maps: Object.fromEntries(entries) });
        draw(0);
      });
    Object.assign(window, { draw, duration, assetsReady, beatPlan,
      scaleTrack: t => track(0).distance / track(t).distance,
      exportAudioPlan: () => ({ duration, events, sfxEvents, beatPlan, bgm, bpm, masterGain }) });
  }
  OilVideo.three = { rail, phase, mount, paint };
})();
