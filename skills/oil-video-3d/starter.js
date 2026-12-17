const { rail, macro, mount, phase } = OilVideo.three;
const isDefaultInit = cues.length === 5 && cues[4].end === 10 && cues[0].label === "录制";
const durationSeconds = isDefaultInit ? 6 : Math.ceil(Math.max(...cues.map(c => c.end)) * 60) / 60;
const s = durationSeconds / 6;

// 6s 4-shot physical studio skeleton:
// 01 Establishing (wide grounded monolith) -> 02 Macro (shallow DoF bevel & ring detail)
// -> 03 Hero Explode & Light Sweep (through-move) -> 04 Settled Land (spaceType reveal)
const track = rail([
  { t: 0, yaw: -36, pitch: 20, distance: 6.2, roll: -3, target: [0, 0.72, 0], focalLength: 42, aperture: 5.6 },
  { t: 1.4 * s, yaw: -14, pitch: 14, distance: 5.3, roll: -1, target: [0, 0.78, 0], focalLength: 50, aperture: 4.0, through: true },
  macro([0.28, 0.78, 0.28], { t: 2.15 * s, yaw: 26, pitch: 12, distance: 2.35, roll: -4, focalLength: 92, aperture: 1.8 }),
  macro([0.16, 0.86, 0.24], { t: 2.95 * s, yaw: 42, pitch: 15, distance: 2.55, roll: -2, focalLength: 86, aperture: 2.0, through: true }),
  { t: 4.1 * s, yaw: -46, pitch: 17, distance: 4.8, roll: 4, target: [0, 1.0, 0], focalLength: 60, aperture: 2.8, through: true },
  { t: 5.1 * s, yaw: 14, pitch: 13, distance: 5.7, roll: 0, target: [0, 0.96, 0], focalLength: 48, aperture: 4.5 },
  { t: durationSeconds, yaw: 18, pitch: 12, distance: 5.85, roll: 0, target: [0, 0.96, 0], focalLength: 48, aperture: 5.0 },
], { drift: 0.42 });

mount({
  ratio, accent, duration: durationSeconds, preset: "obsidian-studio",
  ...(typeof palette === "object" ? { palette } : {}),
  track,
  beatPlan: [
    { t: 0, kind: "groove" },
    { t: 1.5 * s, kind: "breath" },
    { t: 3.1 * s, kind: "burst" },
    { t: 4.8 * s, kind: "hold" },
  ],
  events: [
    { type: "slide", t: 0.35 * s, duration: 0.7 },
    { type: "click", t: 1.65 * s },
    { type: "sheen", t: 3.15 * s, freq: 740 },
    { type: "tone", t: 4.85 * s, freq: 440 },
  ],
  setup({ T, scene, lights, mesh, materials, geo, ground, isPortrait,
    registerHero, surfaceText, spaceType }) {
    const stage = ground({ type: "cyclorama", y: 0, contactAO: { radius: 1.9, opacity: 0.68 } });
    const hero = new T.Group();
    scene.add(hero);
    registerHero(hero);

    const chassisMat = materials.anodizedAluminum({ color: 0x252b36, roughness: 0.34, metalness: 0.86 });
    const brushedMat = materials.brushedMetal({ color: 0xd5dce6, roughness: 0.24, direction: "radial", scale: 2 });
    const chromeMat = materials.polishedChrome({ color: 0xf4f7fb });
    const accentMat = materials.anodizedAluminum({ color: accent, roughness: 0.28, metalness: 0.8 });
    const glassMat = materials.opticalGlass({ tint: 0xdff2ff, thickness: 0.48, iridescence: 0.24 });

    const base = mesh(geo.chamferCylinder(1.08, 1.16, 0.36, { bevel: 0.035 }), chassisMat, hero);
    base.position.y = 0.18;

    const midRing = mesh(geo.ring({ outer: 1.02, inner: 0.72, depth: 0.24, bevel: 0.02 }), brushedMat, hero);
    midRing.position.y = 0.56;

    const accentRing = mesh(geo.ring({ outer: 0.96, inner: 0.82, depth: 0.08, bevel: 0.014 }), accentMat, hero);
    accentRing.position.y = 0.8;

    const cap = mesh(geo.chamferCylinder(0.86, 0.94, 0.28, { bevel: 0.03 }), chassisMat, hero);
    cap.position.y = 1.02;

    const crown = mesh(geo.torus(0.56, 0.045, 28, 144), chromeMat, cap);
    crown.rotation.x = Math.PI / 2;
    crown.position.y = 0.15;

    const core = mesh(new T.SphereGeometry(0.46, 96, 64), glassMat, hero);
    core.position.y = 0.72;

    if (isPortrait) hero.scale.setScalar(1.06);

    const floorMark = surfaceText("PRECISION MONOLITH · 01", {
      width: 1.85, height: 0.28, fontSize: 54, tracking: 6,
      color: "#9aa6b8", emissiveIntensity: 0.14, parent: stage,
    });
    floorMark.rotation.x = -Math.PI / 2;
    floorMark.position.set(0, 0.004, 1.48);

    const title = spaceType("MONOLITH", {
      width: isPortrait ? 2.05 : 2.85, height: 0.76, fontSize: 168,
      sub: "MACHINED ACOUSTIC CORE", subSize: 44,
      color: "#f5f7fb", subColor: accent, parent: scene,
    });
    title.position.set(isPortrait ? 0.3 : 0.28, isPortrait ? 2.15 : 1.72, -1.15);
    title.rotation.y = 0.28;

    lights.practical.color.set(accent);

    return t => {
      const split = phase(t, 3.0 * s, 4.05 * s) - phase(t, 4.45 * s, 5.1 * s);
      midRing.position.y = 0.56 + 0.24 * split;
      accentRing.position.y = 0.8 + 0.52 * split;
      cap.position.y = 1.02 + 0.82 * split;
      core.position.y = 0.72 + 0.36 * split;
      midRing.rotation.y = 0.65 * phase(t, 1.4 * s, 4.2 * s);
      cap.rotation.y = -0.45 * split;

      // Studio light sweep across hero silhouette
      lights.key.position.x = -5.2 + 9.4 * phase(t, 0.2 * s, 5.2 * s);
      lights.practical.intensity = 2.4 * phase(t, 2.9 * s, 4.1 * s) * (1 - 0.5 * phase(t, 4.6 * s, 5.6 * s));

      stage.setContact(0, 0, 1 + 0.14 * split, 1 + 0.14 * split, 0.68 - 0.18 * split);
      title.setReveal(phase(t, 4.65 * s, 5.35 * s));
    };
  },
});
