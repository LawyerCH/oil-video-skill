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

  function studio(scene, { key = 2, rim = 3, fill = .55 } = {}) {
    const env = paint(1024, 512, c => {
      c.fillStyle = "#171c26";
      c.fillRect(0, 0, 1024, 512);
      for (const [x, y, w, h, color] of [
        [35, 80, 190, 248, "#fff8ef"], [310, 60, 380, 68, "#ffffff"],
        [620, 210, 80, 185, "#9acbff"], [750, 130, 28, 238, "#ffffff"],
        [865, 195, 108, 160, "#dacabb"], [75, 397, 800, 56, "#697586"],
      ]) {
        c.fillStyle = color;
        c.fillRect(x, y, w, h);
      }
    });
    env.mapping = T.EquirectangularReflectionMapping;
    scene.environment = env;
    const light = (color, power, x, y, z) => {
      const lamp = new T.DirectionalLight(color, power);
      lamp.position.set(x, y, z);
      scene.add(lamp);
      return lamp;
    };
    scene.add(new T.HemisphereLight(0xfffaff, 0x667799, fill));
    return { key: light(0xfff6e7, key, -4, 5, 3), rim: light(0xc0dbff, rim, 3, 2, -4) };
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
    beatPlan = [], bgm, bpm, masterGain = 1, lighting, setup }) {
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
    scene.background = new T.Color(0x101319);
    const lights = studio(scene, lighting);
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
      renderer.render(scene, camera);
    }
    const assetsReady = Promise.all([document.fonts.ready, ...Object.entries(images).map(load)])
      .then(([, ...entries]) => {
        pose = setup({ T, scene, camera, lights, mesh, screen, material, aspect, paint,
          maps: Object.fromEntries(entries) });
        draw(0);
      });
    Object.assign(window, { draw, duration, assetsReady, beatPlan,
      scaleTrack: t => track(0).distance / track(t).distance,
      exportAudioPlan: () => ({ duration, events, sfxEvents, beatPlan, bgm, bpm, masterGain }) });
  }
  OilVideo.three = { rail, phase, mount, paint };
})();
