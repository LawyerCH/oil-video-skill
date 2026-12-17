(() => {
  const O = (globalThis.OilVideo ??= {});

  function parseHex(hex) {
    if (typeof hex !== "string" || !/^#[\da-f]{6}$/i.test(hex)) return [255, 255, 255];
    return [
      parseInt(hex.slice(1, 3), 16),
      parseInt(hex.slice(3, 5), 16),
      parseInt(hex.slice(5, 7), 16),
    ];
  }

  function rgba(rgb, alpha) {
    return `rgba(${Math.round(rgb[0])},${Math.round(rgb[1])},${Math.round(rgb[2])},${Math.max(0, Math.min(1, alpha)).toFixed(4)})`;
  }

  function mixRgb(a, b, t) {
    const u = O.clamp ? O.clamp(t) : Math.max(0, Math.min(1, t));
    return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
  }

  function normalizeDir(dir) {
    const raw = Array.isArray(dir) && dir.length >= 2 ? dir : [-0.48, -0.76, 0.92];
    const x = Number.isFinite(raw[0]) ? raw[0] : -0.48;
    const y = Number.isFinite(raw[1]) ? raw[1] : -0.76;
    const z = Number.isFinite(raw[2]) && raw[2] > 0.05 ? raw[2] : 0.92;
    const len = Math.hypot(x, y, z) || 1;
    return [x / len, y / len, z / len];
  }

  function create({
    dir = [-0.48, -0.76, 0.92],
    softness = 0.45,
    color = "#FFFDF9",
    ambient = "#E8EEF5",
    ambientIntensity = 0.28,
    shadowColor = "#0C121A",
  } = {}) {
    const unitDir = normalizeDir(dir);
    return Object.freeze({
      dir: Object.freeze(unitDir),
      softness: Number.isFinite(softness) ? Math.max(0.05, Math.min(1.5, softness)) : 0.45,
      color,
      ambient,
      ambientIntensity: Number.isFinite(ambientIntensity) ? Math.max(0, Math.min(1, ambientIntensity)) : 0.28,
      shadowColor,
      rgb: Object.freeze(parseHex(color)),
      ambientRgb: Object.freeze(parseHex(ambient)),
      shadowRgb: Object.freeze(parseHex(shadowColor)),
    });
  }

  const MATERIALS = Object.freeze({
    paper: Object.freeze({
      fill: "#FFFFFF",
      litShift: 0.045,
      shadeShift: 0.045,
      specAlpha: 0.92,
      backAlpha: 0.14,
      contactAlpha: 0.12,
      castAlpha: 0.11,
      sheen: 0,
      blur: 0,
    }),
    frostedGlass: Object.freeze({
      fill: "#F6F9FC",
      fillAlpha: 0.72,
      litShift: 0.08,
      shadeShift: 0.03,
      specAlpha: 0.95,
      backAlpha: 0.16,
      contactAlpha: 0.09,
      castAlpha: 0.12,
      sheen: 0.22,
      blur: 14,
    }),
    brushedMetal: Object.freeze({
      fill: "#E8ECF1",
      litShift: 0.14,
      shadeShift: 0.12,
      specAlpha: 0.98,
      backAlpha: 0.26,
      contactAlpha: 0.17,
      castAlpha: 0.15,
      sheen: 0.34,
      blur: 0,
    }),
    ink: Object.freeze({
      fill: "#14171C",
      litShift: 0.075,
      shadeShift: 0.04,
      specAlpha: 0.32,
      backAlpha: 0.36,
      contactAlpha: 0.28,
      castAlpha: 0.24,
      sheen: 0.08,
      blur: 0,
    }),
  });

  // Compute physical shadow geometry and edge lighting for a rect given light, elevation, and camera pose.
  function computeShadow(lightRig, elevation = 1, pose = null) {
    const rig = lightRig?.dir ? lightRig : create(lightRig);
    const elev = Math.max(0, Number.isFinite(elevation) ? elevation : 1);
    const [lx, ly, lz] = rig.dir;
    const parallaxX = pose?.yaw ? Math.sin((pose.yaw * Math.PI) / 180) * 0.45 : 0;
    const parallaxY = pose?.pitch ? -Math.sin((pose.pitch * Math.PI) / 180) * 0.45 : 0;
    // Shadow falls opposite the light source direction, scaled by elevation and camera tilt parallax.
    const sx = -(lx / Math.max(0.25, lz)) + parallaxX;
    const sy = -(ly / Math.max(0.25, lz)) + parallaxY;
    return {
      dir: rig.dir,
      contact: {
        dx: sx * (1.8 + elev * 2.4),
        dy: sy * (1.8 + elev * 2.4) + 0.8 * elev,
        blur: 1.5 + elev * (2.6 + rig.softness * 2),
      },
      cast: {
        dx: sx * (8 + elev * 15),
        dy: sy * (8 + elev * 15) + 4 * elev,
        blur: 12 + elev * (22 + rig.softness * 26),
      },
    };
  }

  // Seamless cyclorama studio sweep ("无影棚") with directional top-light falloff.
  function backdrop(ctx, W, H, lightRig, {
    base = "#FFFFFF",
    dark = false,
    intensity = 1,
    bleed = Math.max(W, H) * 1.8,
  } = {}) {
    const rig = lightRig?.dir ? lightRig : create(lightRig);
    const [lx, ly] = rig.dir;
    const baseRgb = parseHex(base);
    const k = Math.max(0, Math.min(2, intensity));
    const litRgb = dark
      ? mixRgb(baseRgb, rig.rgb, 0.08 * k)
      : mixRgb(baseRgb, rig.rgb, 0.25 * k);
    const midRgb = dark
      ? mixRgb(baseRgb, [0, 0, 0], 0.14 * k)
      : mixRgb(baseRgb, rig.ambientRgb, 0.28 * k);
    const deepRgb = dark
      ? mixRgb(baseRgb, [0, 0, 0], 0.34 * k)
      : mixRgb(baseRgb, mixRgb(rig.ambientRgb, rig.shadowRgb, 0.12), 0.42 * k);

    const x0 = -bleed, y0 = -bleed, w = W + 2 * bleed, h = H + 2 * bleed;
    ctx.save();
    // Primary directional studio sweep gradient aligned with light direction.
    const cx = W * 0.5, cy = H * 0.5;
    const span = Math.hypot(W, H) * 0.65;
    const sweep = ctx.createLinearGradient(
      cx + lx * span, cy + ly * span,
      cx - lx * span, cy - ly * span,
    );
    sweep.addColorStop(0, rgba(litRgb, 1));
    sweep.addColorStop(0.55, rgba(midRgb, 1));
    sweep.addColorStop(1, rgba(deepRgb, 1));
    ctx.fillStyle = sweep;
    ctx.fillRect(x0, y0, w, h);

    // Soft overhead cyclorama key pool.
    const poolX = W * (0.5 + lx * 0.42);
    const poolY = H * (0.5 + ly * 0.42);
    const pool = ctx.createRadialGradient(poolX, poolY, 0, poolX, poolY, Math.max(W, H) * 0.92);
    pool.addColorStop(0, rgba(rig.rgb, (dark ? 0.08 : 0.35) * k));
    pool.addColorStop(0.6, rgba(rig.rgb, 0));
    pool.addColorStop(1, rgba(rig.shadowRgb, (dark ? 0.18 : 0.03) * k));
    ctx.fillStyle = pool;
    ctx.fillRect(x0, y0, w, h);
    ctx.restore();
  }

  function surface(ctx, rect, opts = {}, lightRig = create()) {
    const { x, y, w, h } = rect;
    if (![x, y, w, h].every(Number.isFinite) || !(w > 0 && h > 0))
      throw RangeError("invalid surface rect");
    const matName = opts.material ?? "paper";
    const mat = MATERIALS[matName];
    if (!mat) throw RangeError("unknown surface material: " + matName);
    const rig = opts.light?.dir ? opts.light : (lightRig?.dir ? lightRig : create(lightRig));
    const elevation = Number.isFinite(opts.elevation) ? Math.max(0, opts.elevation) : 1;
    const radius = opts.radius ?? rect.r ?? rect.radius ?? 16;
    const fillHex = opts.color ?? mat.fill;
    const fillRgb = parseHex(fillHex);
    const pose = opts.pose ?? opts.cameraPose ?? null;
    const shadow = computeShadow(rig, elevation, pose);
    const [lx, ly] = rig.dir;

    const m = ctx.getTransform();
    const scale = Math.max(0.25, Math.hypot(m.a, m.b));
    const shape = new Path2D();
    shape.roundRect(x, y, w, h, radius);

    // 1. Directional dual-layer shadow (cast soft shadow + tight grounded contact shadow).
    if (elevation > 0.01 && opts.shadow !== false) {
      const inset = Math.min(w * 0.15, h * 0.15, 6 + elevation * 3);
      const inner = new Path2D();
      inner.roundRect(x + inset, y + inset, w - inset * 2, h - inset * 2, Math.max(0, radius - inset));
      const castOpacity = Math.min(0.42, mat.castAlpha * (0.65 + 0.32 * elevation));
      const contactOpacity = Math.min(0.45, mat.contactAlpha * (0.75 + 0.18 * elevation));

      ctx.save();
      ctx.fillStyle = rgba(fillRgb, mat.fillAlpha ?? 1);
      ctx.shadowColor = rgba(rig.shadowRgb, castOpacity);
      ctx.shadowOffsetX = shadow.cast.dx * scale;
      ctx.shadowOffsetY = shadow.cast.dy * scale;
      ctx.shadowBlur = shadow.cast.blur * scale;
      ctx.fill(inner);
      ctx.restore();

      ctx.save();
      ctx.fillStyle = rgba(fillRgb, mat.fillAlpha ?? 1);
      ctx.shadowColor = rgba(rig.shadowRgb, contactOpacity);
      ctx.shadowOffsetX = shadow.contact.dx * scale;
      ctx.shadowOffsetY = shadow.contact.dy * scale;
      ctx.shadowBlur = shadow.contact.blur * scale;
      ctx.fill(shape);
      ctx.restore();
    }

    // 2. Surface body with directional micro-gradient & optional frosted backdrop refraction.
    ctx.save();
    ctx.clip(shape);

    if (matName === "frostedGlass" && opts.backdrop) {
      ctx.save();
      const blurPx = (opts.blur ?? mat.blur) * scale;
      if ("filter" in ctx) ctx.filter = `blur(${blurPx.toFixed(1)}px)`;
      const refract = 4 * elevation;
      ctx.drawImage(opts.backdrop, x + lx * refract, y + ly * refract, w, h, x, y, w, h);
      ctx.restore();
    }

    const cx = x + w * 0.5, cy = y + h * 0.5;
    const halfSpan = Math.hypot(w, h) * 0.52;
    const grad = ctx.createLinearGradient(
      cx + lx * halfSpan, cy + ly * halfSpan,
      cx - lx * halfSpan, cy - ly * halfSpan,
    );
    const litRgb = mixRgb(fillRgb, rig.rgb, mat.litShift);
    const shadeRgb = mixRgb(fillRgb, mixRgb(rig.ambientRgb, rig.shadowRgb, 0.35), mat.shadeShift);
    const alpha = opts.alpha ?? mat.fillAlpha ?? 1;
    grad.addColorStop(0, rgba(litRgb, alpha));
    grad.addColorStop(0.55, rgba(fillRgb, alpha));
    grad.addColorStop(1, rgba(shadeRgb, alpha));
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, w, h);

    // Anisotropic sheen band for brushedMetal / frostedGlass.
    if (mat.sheen > 0) {
      const sheenGrad = ctx.createLinearGradient(
        cx - ly * halfSpan, cy + lx * halfSpan,
        cx + ly * halfSpan, cy - lx * halfSpan,
      );
      sheenGrad.addColorStop(0, rgba(rig.rgb, 0));
      sheenGrad.addColorStop(0.42, rgba(rig.rgb, mat.sheen * 0.45));
      sheenGrad.addColorStop(0.5, rgba(rig.rgb, mat.sheen));
      sheenGrad.addColorStop(0.58, rgba(rig.rgb, mat.sheen * 0.45));
      sheenGrad.addColorStop(1, rgba(rig.rgb, 0));
      ctx.fillStyle = sheenGrad;
      ctx.fillRect(x, y, w, h);
      if (matName === "brushedMetal") {
        ctx.strokeStyle = rgba(rig.rgb, 0.06);
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let row = y + 3; row < y + h; row += 5) {
          ctx.moveTo(x, row);
          ctx.lineTo(x + w, row);
        }
        ctx.stroke();
      }
    }

    // 3. Directional 1px lit highlight rim + backlit shade rim.
    const rimGrad = ctx.createLinearGradient(
      cx + lx * halfSpan, cy + ly * halfSpan,
      cx - lx * halfSpan, cy - ly * halfSpan,
    );
    rimGrad.addColorStop(0, rgba(rig.rgb, mat.specAlpha));
    rimGrad.addColorStop(0.45, rgba(rig.rgb, mat.specAlpha * 0.14));
    rimGrad.addColorStop(0.6, rgba(rig.shadowRgb, 0));
    rimGrad.addColorStop(1, rgba(rig.shadowRgb, mat.backAlpha));
    ctx.strokeStyle = rimGrad;
    ctx.lineWidth = Math.max(1, 1.5 / Math.min(2, scale));
    ctx.stroke(shape);
    ctx.restore();

    return { shadow, light: rig, material: matName };
  }

  O.light = Object.freeze({
    create,
    MATERIALS,
    computeShadow,
    backdrop,
    surface,
  });
})();
