import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { launch } from "../scripts/chrome.mjs";

function scaffold(t, ratio = "16:9") {
  const dir = mkdtempSync(join(tmpdir(), "oil-studio3d-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  execFileSync(process.execPath, ["scripts/init.mjs", dir, "--style", "3d", "--ratio", ratio]);
  return dir;
}

async function openPage(browser, filePath, query = "render=1") {
  const url = new URL("file://" + filePath + "?" + query).href;
  await browser.call("Page.navigate", { url });
  for (let i = 0; i < 120 && !await browser.evaluate("!!window.assetsReady"); i++) await wait(50);
  await browser.evaluate("assetsReady");
}

test("studio3d: ACES/AgX tone mapping and PMREM softbox/black-flag reflections differentiate all 4 presets", async t => {
  const dir = scaffold(t, "1:1");
  writeFileSync(join(dir, "film.js"), `
    const params = new URLSearchParams(location.search);
    const preset = params.get("preset") || "obsidian-studio";
    const toneMapping = params.get("tm") || "aces";
    OilVideo.three.mount({
      duration: 1, preset, toneMapping,
      track: OilVideo.three.rail([[0, 0, 8, 3.4]]),
      setup({ T, mesh, materials }) {
        mesh(new T.SphereGeometry(1.05, 96, 64), materials.polishedChrome({ color: 0xf6f8fb }));
        return () => {};
      },
    });
  `);
  const errors = [];
  const browser = await launch(errors);
  t.after(browser.close);

  const presetStats = [];
  for (const preset of ["obsidian-studio", "gallery-light", "cobalt-lab", "warm-atelier"]) {
    await openPage(browser, join(dir, "index.html"), `render=1&ratio=1:1&preset=${preset}`);
    const stat = await browser.evaluate(`(() => {
      draw(0);
      const canvas = document.querySelector("canvas"), gl = canvas.getContext("webgl2");
      const { width, height } = canvas;
      const px = new Uint8Array(width * height * 4);
      gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, px);
      let rSum = 0, gSum = 0, bSum = 0, minL = 255, maxL = 0, n = 0;
      const cx = width / 2, cy = height / 2, rad = width * 0.24;
      for (let y = Math.floor(cy - rad); y < Math.floor(cy + rad); y += 2) {
        for (let x = Math.floor(cx - rad); x < Math.floor(cx + rad); x += 2) {
          if ((x - cx) ** 2 + (y - cy) ** 2 > rad * rad) continue;
          const i = (y * width + x) * 4;
          const r = px[i], g = px[i + 1], b = px[i + 2];
          const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
          rSum += r; gSum += g; bSum += b;
          if (l < minL) minL = l;
          if (l > maxL) maxL = l;
          n++;
        }
      }
      return {
        meta: studioMeta(),
        glErr: gl.getError(),
        avg: [Math.round(rSum / n), Math.round(gSum / n), Math.round(bSum / n)],
        contrast: maxL - minL,
        maxL, minL,
      };
    })()`);
    assert.equal(stat.glErr, 0);
    assert.equal(stat.meta.outputColorSpace, "srgb");
    assert.equal(stat.meta.toneMapping, 4); // ACESFilmicToneMapping
    assert.equal(stat.meta.env.mapping, 306); // CubeUVReflectionMapping
    assert.ok(stat.meta.env.softboxCount >= 2, `${preset} missing softboxes`);
    assert.ok(stat.meta.env.stripCount >= 1, `${preset} missing strip lights`);
    assert.ok(stat.meta.env.flagCount >= 2, `${preset} missing black flags`);
    assert.ok(stat.contrast > 110, `${preset} chrome reflection lacks studio softbox-vs-flag contrast: ${stat.contrast}`);
    presetStats.push(stat);
  }
  assert.equal(new Set(presetStats.map(s => s.meta.env.signature)).size, 4);
  assert.equal(new Set(presetStats.map(s => s.avg.join(","))).size, 4);

  // Verify AgX vs ACES vs None tone mapping modes are distinct
  const tmAvg = [];
  for (const tm of ["aces", "agx", "none"]) {
    await openPage(browser, join(dir, "index.html"), `render=1&ratio=1:1&preset=warm-atelier&tm=${tm}`);
    const res = await browser.evaluate(`(() => {
      draw(0);
      const c = document.querySelector("canvas"), gl = c.getContext("webgl2");
      const px = new Uint8Array(c.width * c.height * 4);
      gl.readPixels(0, 0, c.width, c.height, gl.RGBA, gl.UNSIGNED_BYTE, px);
      let s = 0;
      for (let i = 0; i < px.length; i += 16) s += px[i] + px[i + 1] + px[i + 2];
      return { tm: studioMeta().toneMapping, sum: s, err: gl.getError() };
    })()`);
    assert.equal(res.err, 0);
    tmAvg.push(res);
  }
  assert.equal(new Set(tmAvg.map(r => r.tm)).size, 3, "expected 3 distinct Three.js toneMapping enums");
  assert.notEqual(tmAvg[0].sum, tmAvg[2].sum, "ACESFilmic must differ from NoToneMapping");
  assert.deepEqual(errors, []);
});

test("studio3d: PCFSoftShadowMap and ground() modes cast real soft shadows and dynamic contact AO", async t => {
  const dir = scaffold(t, "1:1");
  writeFileSync(join(dir, "film.js"), `
    const mode = new URLSearchParams(location.search).get("mode") || "cyclorama";
    const cast = new URLSearchParams(location.search).get("cast") !== "0";
    OilVideo.three.mount({
      duration: 2, preset: "gallery-light",
      track: OilVideo.three.rail([[0, 0, 38, 6.2, 0, 0, 0.3, 0]]),
      setup({ ground, mesh, geo, materials, lights }) {
        lights.key.position.set(4.2, 5.5, 2.2);
        lights.key.castShadow = cast;
        const g = ground({ type: mode, y: 0, contactAO: { radius: 1.3, opacity: 0.72 } });
        const pillar = mesh(geo.chamferCylinder(0.65, 0.65, 1.8, { bevel: 0.04 }),
          materials.anodizedAluminum({ color: 0x262c36 }), undefined, { castShadow: cast });
        pillar.position.y = 0.9;
        return t => {
          const lift = t > 0.5 ? 1 : 0;
          pillar.position.y = 0.9 + lift * 1.4;
          g.setContact(0, 0, 1 + lift * 0.4, 1 + lift * 0.4, 0.72 * (1 - 0.8 * lift));
        };
      },
    });
  `);
  const errors = [];
  const browser = await launch(errors);
  t.after(browser.close);

  // Compare shadow ON vs shadow OFF on bright cyclorama ground
  const sampleFloor = async query => {
    await openPage(browser, join(dir, "index.html"), query);
    return browser.evaluate(`(() => {
      const c = document.querySelector("canvas"), gl = c.getContext("webgl2");
      const { width, height } = c;
      function avgRegion(t, x0, y0, x1, y1) {
        draw(t);
        const px = new Uint8Array(width * height * 4);
        gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, px);
        let sum = 0, n = 0;
        for (let y = Math.floor(height * y0); y < Math.floor(height * y1); y += 2) {
          for (let x = Math.floor(width * x0); x < Math.floor(width * x1); x += 2) {
            const i = (y * width + x) * 4;
            sum += 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2];
            n++;
          }
        }
        return sum / n;
      }
      // Key light is at +X,+Z so cast shadow falls toward -X,-Z to the left of the cylinder
      const shadowPatch0 = avgRegion(0, 0.24, 0.50, 0.37, 0.60);
      const litPatch0 = avgRegion(0, 0.66, 0.25, 0.80, 0.38);
      const contact0 = avgRegion(0, 0.45, 0.34, 0.55, 0.42);
      const contact1 = avgRegion(1, 0.45, 0.34, 0.55, 0.42);
      return { meta: studioMeta(), glErr: gl.getError(), shadowPatch0, litPatch0, contact0, contact1 };
    })()`);
  };

  const withShadow = await sampleFloor("render=1&ratio=1:1&mode=cyclorama&cast=1");
  const noShadow = await sampleFloor("render=1&ratio=1:1&mode=cyclorama&cast=0");
  assert.equal(withShadow.glErr, 0);
  assert.equal(withShadow.meta.shadowMapEnabled, true);
  assert.equal(withShadow.meta.shadowMapType, 2); // PCFSoftShadowMap
  assert.ok(noShadow.shadowPatch0 - withShadow.shadowPatch0 > 18,
    `expected real cast shadow to darken floor: with=${withShadow.shadowPatch0.toFixed(1)} no=${noShadow.shadowPatch0.toFixed(1)}`);
  assert.ok(withShadow.contact1 - withShadow.contact0 > 12,
    `expected lifting hero + fading contact AO to brighten floor beneath: t0=${withShadow.contact0.toFixed(1)} t1=${withShadow.contact1.toFixed(1)}`);

  for (const mode of ["polished", "shadowCatcher"]) {
    const res = await sampleFloor(`render=1&ratio=1:1&mode=${mode}&cast=1`);
    assert.equal(res.glErr, 0, `ground mode ${mode} had WebGL error`);
  }
  assert.deepEqual(errors, []);
});

test("studio3d: commercial PBR material library filters procedural maps cleanly with zero macro moire", async t => {
  const dir = scaffold(t, "16:9");
  writeFileSync(join(dir, "film.js"), `
    const { mount, rail, macro } = OilVideo.three;
    mount({
      duration: 2, preset: "obsidian-studio",
      track: rail([
        macro([0, 0, 0], { t: 0, yaw: 12, pitch: 58, distance: 1.45, focalLength: 105, aperture: 0 }),
        { t: 2, yaw: 18, pitch: 52, distance: 1.5, focalLength: 105, aperture: 0 },
      ]),
      setup({ T, mesh, materials, geo }) {
        const all = [
          materials.brushedMetal({ direction: "radial", scale: 2 }),
          materials.brushedMetal({ direction: "linear", scale: 2 }),
          materials.anodizedAluminum(),
          materials.polishedChrome(),
          materials.mattePolymer(),
          materials.softRubber(),
          materials.opticalGlass(),
          materials.ceramic(),
          materials.fabric(),
        ];
        // Radial brushed metal disc fills the macro frame
        mesh(geo.chamferCylinder(1.2, 1.2, 0.2, { bevel: 0.025, radialSegments: 160 }), all[0]);
        // Keep the remaining materials bound to valid geometries off to the side
        mesh(geo.bevelBox(0.3, 0.3, 0.3), all[1]).position.set(5, 0, 0);
        mesh(geo.ring({ outer: 0.4, inner: 0.25, depth: 0.1 }), all[2]).position.set(6, 0, 0);
        mesh(geo.torus(0.3, 0.06), all[3]).position.set(7, 0, 0);
        mesh(geo.capsule(0.15, 0.3), all[4]).position.set(8, 0, 0);
        mesh(geo.lathe([[0.1, 0], [0.2, 0.2], [0.1, 0.4]]), all[5]).position.set(9, 0, 0);
        mesh(new T.SphereGeometry(0.2, 32, 24), all[6]).position.set(10, 0, 0);
        mesh(new T.SphereGeometry(0.2, 32, 24), all[7]).position.set(11, 0, 0);
        mesh(new T.BoxGeometry(0.2, 0.2, 0.2), all[8]).position.set(12, 0, 0);

        window.matCheck = all.map(m => ({
          type: m.type,
          hasNormal: !!m.normalMap,
          hasRough: !!m.roughnessMap,
          minFilter: m.normalMap?.minFilter ?? null,
          mipmaps: m.normalMap?.generateMipmaps ?? null,
          aniso: m.normalMap?.anisotropy ?? null,
          colorSpace: m.normalMap?.colorSpace ?? null,
          transmission: m.transmission ?? 0,
        }));
        return () => {};
      },
    });
  `);
  const errors = [];
  const browser = await launch(errors);
  t.after(browser.close);
  await openPage(browser, join(dir, "index.html"), "render=1&finish=off");
  const res = await browser.evaluate(`(() => {
    draw(0);
    const c = document.querySelector("canvas"), gl = c.getContext("webgl2");
    const { width, height } = c;
    const px = new Uint8Array(width * height * 4);
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, px);
    // Measure high-frequency adjacent pixel oscillation (sign reversals of gradient) across center macro crop
    let flips = 0, total = 0, maxAdj = 0;
    for (let y = Math.floor(height * 0.3); y < Math.floor(height * 0.7); y += 2) {
      let prevDiff = 0;
      for (let x = Math.floor(width * 0.3); x < Math.floor(width * 0.7) - 1; x++) {
        const i0 = (y * width + x) * 4;
        const i1 = (y * width + x + 1) * 4;
        const l0 = 0.2126 * px[i0] + 0.7152 * px[i0 + 1] + 0.0722 * px[i0 + 2];
        const l1 = 0.2126 * px[i1] + 0.7152 * px[i1 + 1] + 0.0722 * px[i1 + 2];
        const d = l1 - l0;
        if (Math.abs(d) > maxAdj) maxAdj = Math.abs(d);
        if (Math.abs(d) > 8 && Math.abs(prevDiff) > 8 && d * prevDiff < 0) flips++;
        prevDiff = d;
        total++;
      }
    }
    return { matCheck, glErr: gl.getError(), flipRate: flips / total, maxAdj };
  })()`);
  assert.equal(res.glErr, 0);
  assert.equal(res.matCheck.length, 9);
  for (const m of res.matCheck) {
    assert.equal(m.type, "MeshPhysicalMaterial");
    if (m.hasNormal) {
      assert.equal(m.minFilter, 1008); // LinearMipmapLinearFilter
      assert.equal(m.mipmaps, true);
      assert.ok(m.aniso >= 4, `expected anisotropy >= 4, got ${m.aniso}`);
      assert.equal(m.colorSpace, ""); // NoColorSpace for normal maps
    }
  }
  assert.ok(res.matCheck[6].transmission > 0.8, "opticalGlass must enable transmission");
  assert.ok(res.flipRate < 0.005, `macro brushed metal showed high-frequency moire flipRate=${res.flipRate}`);
  assert.deepEqual(errors, []);
});

test("studio3d: deterministic HDR finish, rack-focus DoF, through/drift rail & 300s out-of-order WebGL2 parity", async t => {
  const dir = scaffold(t, "16:9");
  writeFileSync(join(dir, "film.js"), `
    const { mount, rail } = OilVideo.three;
    const baseKeys = [
      { t: 0, yaw: 0, pitch: 4, distance: 5.5, focalLength: 85, focusDistance: 2.2, aperture: 1.6 },
      { t: 150, yaw: 10, pitch: 6, distance: 5.5, focalLength: 85, focusDistance: 8.8, aperture: 1.6, through: true },
      { t: 300, yaw: 20, pitch: 8, distance: 5.5, focalLength: 85, focusDistance: 8.8, aperture: 1.6 },
    ];
    const rThrough = rail(baseKeys);
    const rStop = rail(baseKeys.map(k => ({ ...k, through: false })));
    const rDrift = rail([{ t: 0, yaw: 0, pitch: 0, distance: 5 }, { t: 10, yaw: 0, pitch: 0, distance: 5 }], { drift: 1 });
    window.railDiag = {
      throughDelta: Math.abs(rThrough(150.5).yaw - rThrough(149.5).yaw),
      stopDelta: Math.abs(rStop(150.5).yaw - rStop(149.5).yaw),
      driftDelta: Math.abs(rDrift(2.5).yaw - rDrift(0).yaw),
    };
    mount({
      duration: 300, preset: "cobalt-lab", drift: 0.4,
      track: rThrough,
      setup({ T, mesh, materials }) {
        // High-contrast checkerboard painted textures on foreground (z=+3.3 -> dist ~2.2) & background (z=-3.3 -> dist ~8.8)
        const checker = OilVideo.three.paint(256, 256, (c, W, H) => {
          for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
            c.fillStyle = (x + y) % 2 ? "#f8fbff" : "#0b1220";
            c.fillRect(x * 32, y * 32, 32, 32);
          }
        });
        const fg = mesh(new T.BoxGeometry(0.9, 0.9, 0.2), new T.MeshStandardMaterial({ map: checker, roughness: 0.3 }));
        fg.position.set(-0.55, 0, 3.3);
        const bg = mesh(new T.BoxGeometry(2.6, 2.6, 0.2), new T.MeshStandardMaterial({ map: checker, roughness: 0.3 }));
        bg.position.set(1.6, 0, -3.3);
        // Bright emissive highlight to exercise HDR Bloom
        const lamp = mesh(new T.SphereGeometry(0.25, 32, 24),
          new T.MeshBasicMaterial({ color: new T.Color(4, 4, 4) }));
        lamp.position.set(0, 1.1, 0);
        return () => {};
      },
    });
  `);
  const errors = [];
  const browser = await launch(errors);
  t.after(browser.close);

  await openPage(browser, join(dir, "index.html"), "render=1&ratio=1:1");
  const finishOn = await browser.evaluate(`(() => {
    const c = document.querySelector("canvas"), gl = c.getContext("webgl2");
    const { width, height } = c;
    function read(t) {
      draw(t);
      const px = new Uint8Array(width * height * 4);
      gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, px);
      return px;
    }
    const times = [0, 0.017, 42.33, 150, 299.983, 300];
    const refs = times.map(read);
    for (const idx of [5, 2, 4, 0, 3, 1, 5]) {
      const cur = read(times[idx]);
      const bad = cur.findIndex((v, j) => v !== refs[idx][j]);
      if (bad !== -1) throw Error("300s finish mismatch at t=" + times[idx] + " byte=" + bad);
    }
    function edgeEnergy(px, x0, y0, x1, y1) {
      let e = 0, n = 0;
      for (let y = Math.floor(height * y0); y < Math.floor(height * y1); y += 2) {
        for (let x = Math.floor(width * x0); x < Math.floor(width * x1) - 1; x += 2) {
          const a = (y * width + x) * 4, b = (y * width + x + 1) * 4;
          e += Math.abs(px[a] - px[b]);
          n++;
        }
      }
      return e / n;
    }
    return {
      meta: studioMeta(),
      railDiag,
      glErr: gl.getError(),
      // At t=0 focus is on foreground (left side); at t=150 focus is on background (right side)
      fgSharp0: edgeEnergy(refs[0], 0.08, 0.25, 0.44, 0.75),
      fgSharp150: edgeEnergy(refs[3], 0.08, 0.25, 0.44, 0.75),
      sum0: refs[0].reduce((a, b, i) => i % 16 === 0 ? a + b : a, 0),
    };
  })()`);

  assert.equal(finishOn.glErr, 0);
  assert.equal(finishOn.meta.finishEnabled, true);
  assert.ok(finishOn.railDiag.throughDelta > finishOn.railDiag.stopDelta * 2,
    `through keyframe should keep velocity: through=${finishOn.railDiag.throughDelta} stop=${finishOn.railDiag.stopDelta}`);
  assert.ok(finishOn.railDiag.driftDelta > 0.001, `drift should move camera smoothly: ${finishOn.railDiag.driftDelta}`);
  assert.ok(finishOn.fgSharp0 > finishOn.fgSharp150 * 1.25,
    `rack-focus DoF should blur foreground when focus shifts to background: fg0=${finishOn.fgSharp0.toFixed(2)} fg150=${finishOn.fgSharp150.toFixed(2)}`);

  // Verify ?finish=off disables post-processing cleanly and changes rendered output
  await openPage(browser, join(dir, "index.html"), "render=1&ratio=1:1&finish=off");
  const finishOff = await browser.evaluate(`(() => {
    draw(0);
    const c = document.querySelector("canvas"), gl = c.getContext("webgl2");
    const px = new Uint8Array(c.width * c.height * 4);
    gl.readPixels(0, 0, c.width, c.height, gl.RGBA, gl.UNSIGNED_BYTE, px);
    return {
      meta: studioMeta(),
      glErr: gl.getError(),
      sum0: px.reduce((a, b, i) => i % 16 === 0 ? a + b : a, 0),
    };
  })()`);
  assert.equal(finishOff.glErr, 0);
  assert.equal(finishOff.meta.finishEnabled, false);
  assert.notEqual(finishOn.sum0, finishOff.sum0, "finish=on must visibly process frame compared to finish=off");
  assert.deepEqual(errors, []);
});

test("studio3d: portrait 9:16 portraitLayout, 3D surfaceText/spaceType & callout automatic hero avoidance", async t => {
  const dir = scaffold(t, "9:16");
  writeFileSync(join(dir, "film.js"), `
    const { mount, rail } = OilVideo.three;
    mount({
      ratio: "9:16", duration: 2, preset: "obsidian-studio",
      track: rail([[0, 0, 8, 5.2, 0, 0, 0, 0]]),
      setup({ T, scene, mesh, geo, materials, portraitLayout, registerHero,
        surfaceText, spaceType, callout, isPortrait }) {
        window.portraitFlag = isPortrait;
        const hero = new T.Group();
        scene.add(hero);
        const parts = [0, 1, 2].map(i =>
          mesh(geo.chamferCylinder(0.42, 0.46, 0.5, { bevel: 0.03 }),
            materials.brushedMetal({ color: i === 1 ? 0xff7a33 : 0xd0d7e2 }), hero)
        );
        portraitLayout(parts, { mode: "diagonal", spanY: 2.8, spanX: 0.65, spanZ: 1.0 });
        registerHero(hero);

        const label3d = surfaceText("TITANIUM", { width: 1.4, height: 0.3, parent: scene });
        label3d.position.set(0, -1.8, 0);
        const title3d = spaceType("CORE", { width: 2.2, height: 0.6, sub: "9:16 STACK", parent: scene });
        title3d.position.set(0, 2.2, -0.8);

        window.cSafeA = callout({ label: "TOP RING", sub: "TI-6AL-4V", targetObject: parts[0], side: "auto" });
        window.cSafeB = callout({ label: "BASE CORE", sub: "ANODIZED", targetObject: parts[2], side: "auto" });
        window.cBad = callout({ label: "BAD OVERLAP", anchor: [0, 0, 0], avoidHero: false, visible: false });
        return t => {
          window.cBad.setVisible(t >= 1);
          title3d.setReveal(1);
        };
      },
    });
  `);
  const errors = [];
  const browser = await launch(errors);
  t.after(browser.close);
  await openPage(browser, join(dir, "index.html"), "render=1&ratio=9:16");
  const res = await browser.evaluate(`(() => {
    const issues0 = new Set();
    draw(0, issues0);
    const cov = heroCoverage();
    const audit0 = auditCallouts();
    const issues1 = new Set();
    draw(1.2, issues1);
    const audit1 = auditCallouts();
    return {
      isPortrait: portraitFlag,
      cov,
      audit0,
      issues0: [...issues0],
      audit1,
      issues1: [...issues1],
    };
  })()`);

  assert.equal(res.isPortrait, true);
  assert.equal(res.cov.visible, true);
  assert.ok(res.cov.heightFrac >= 0.4, `expected portrait hero to fill >= 40% height, got ${res.cov.heightFrac}`);
  assert.equal(res.audit0[0].overlapsHero, false, "auto callout A must avoid hero bounding box");
  assert.equal(res.audit0[1].overlapsHero, false, "auto callout B must avoid hero bounding box");
  assert.equal(res.audit0[0].outOfBounds, false);
  assert.equal(res.audit0[1].outOfBounds, false);
  assert.deepEqual(res.issues0, []);
  // When avoidHero is disabled and callout lands on hero, detector must flag it!
  assert.equal(res.audit1[2].overlapsHero, true, "deliberate overlap must be detected");
  assert.ok(res.issues1.some(m => m.includes("3d callout overlaps hero: BAD OVERLAP")),
    `expected overlap warning in issues, got ${JSON.stringify(res.issues1)}`);
  assert.deepEqual(errors, []);
});
