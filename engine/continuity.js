(() => {
  const O = (globalThis.OilVideo ??= {}),
    { velocityCurve: s, clamp, lerp } = O,
    eps = 1e-7;
  const decode = (x) =>
    x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  const encode = (x) =>
    x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055;
  function rgba(v) {
    if (Array.isArray(v)) return v;
    if (!/^#[a-f0-9]{6}([a-f0-9]{2})?$/i.test(v))
      throw Error("expected #rrggbb[aa]");
    return v
      .slice(1)
      .match(/../g)
      .map((x) => parseInt(x, 16) / 255);
  }
  function color(a, b, u) {
    const x = rgba(a),
      y = rgba(b),
      p = x[3] ?? 1,
      q = y[3] ?? 1,
      alpha = lerp(p, q, u);
    const c = [0, 1, 2].map((i) =>
      encode(lerp(decode(x[i]) * p, decode(y[i]) * q, u) / (alpha || 1)),
    );
    c.push(alpha);
    return Array.isArray(a)
      ? c
      : "#" +
          c
            .map((v) =>
              Math.round(clamp(v) * 255)
                .toString(16)
                .padStart(2, "0"),
            )
            .join("");
  }
  function hermite(a, b, u, D, v0, v1) {
    const m = (b - a) / D;
    if (!m) return a;
    let l = Math.max(0, (v0 ?? 0) / m),
      r = Math.max(0, (v1 ?? 0) / m);
    const k = Math.max(1, Math.hypot(l, r) / 3);
    l /= k;
    r /= k;
    return lerp(
      a,
      b,
      u * u * (3 - 2 * u) + u * (1 - u) * ((1 - u) * l - u * r),
    );
  }
  function projected(p) {
    if (p.w != null && p.h != null) return p;
    if (p.corners?.length !== 4)
      throw Error("rectangle requires extents or four corners");
    const [a, b, c] = p.corners;
    const distance = (u, v) => Math.hypot(u[0] - v[0], u[1] - v[1]);
    return {
      ...p,
      w: distance(a, b),
      h: distance(b, c),
      angle: p.angle ?? Math.atan2(b[1] - a[1], b[0] - a[0]),
    };
  }
  const timings = Object.freeze({
    symmetric: s,
    interior: s,
    cutIn: O.ease.snap,
    cutOut: O.ease.slam,
    snap: O.ease.snap,
    settle: O.ease.settle,
  });
  function progress(timing, u) {
    if (!Object.hasOwn(timings, timing))
      throw Error("invalid timing " + timing);
    return timings[timing](u);
  }
  function morphRect(
    a,
    b,
    { u, seconds = 1, v0 = {}, v1 = {}, timing = "symmetric" },
  ) {
    a = projected(a);
    b = projected(b);
    if (
      !Number.isFinite(u) ||
      ![a, b].every((p) => (p.center ?? [p.x, p.y]).every(Number.isFinite))
    )
      throw Error("invalid rectangle center");
    if (
      !(seconds > 0) ||
      ![a.w, a.h, b.w, b.h].every((x) => Number.isFinite(x) && x > 0)
    )
      throw Error("invalid rectangle");
    u = clamp(u);
    // Explicit endpoint velocities take precedence on that channel only.
    const phase = progress(timing, u);
    const f = (x, y, l, r) =>
      l == null && r == null
        ? lerp(x, y, phase)
        : hermite(x, y, u, seconds, l, r);
    const size = (k) =>
      Math.exp(
        f(
          Math.log(a[k]),
          Math.log(b[k]),
          v0[k] == null ? null : v0[k] / a[k],
          v1[k] == null ? null : v1[k] / b[k],
        ),
      );
    const w = size("w"),
      h = size("h");
    const center = [0, 1].map((i) => {
      const k = i ? "y" : "x";
      return f(
        a.center?.[i] ?? a[k],
        b.center?.[i] ?? b[k],
        v0.center?.[i] ?? v0[k],
        v1.center?.[i] ?? v1[k],
      );
    });
    const angle0 = a.angle ?? 0,
      d = (b.angle ?? 0) - angle0,
      angle = f(
        angle0,
        angle0 + Math.atan2(Math.sin(d), Math.cos(d)),
        v0.angle,
        v1.angle,
      );
    const cosine = Math.cos(angle),
      sine = Math.sin(angle),
      [x, y] = center;
    const corners = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].map(([i, j]) => [
      x + (i * w * cosine - j * h * sine) / 2,
      y + (i * w * sine + j * h * cosine) / 2,
    ]);
    const radius = (r, i) =>
      (r.radii?.[i] ?? r.radius ?? 0) / Math.min(r.w, r.h);
    const radii = corners.map(
      (_, i) =>
        Math.min(0.5, clamp(f(radius(a, i), radius(b, i)))) * Math.min(w, h),
    );
    const out = {
      x,
      y,
      center,
      w,
      h,
      angle,
      corners,
      radii,
      radius: radii[0],
      alpha: f(a.alpha ?? 1, b.alpha ?? 1),
    };
    for (const k of ["focus", "uv"])
      if (a[k] && b[k])
        out[k] = a[k].map((v, i) => f(v, b[k][i], v0[k]?.[i], v1[k]?.[i]));
    if (a.fill && b.fill) out.fill = color(a.fill, b.fill, phase);
    if (a.shadow && b.shadow)
      out.shadow = Object.fromEntries(
        Object.keys(a.shadow).map((k) => [
          k,
          k === "color"
            ? color(a.shadow[k], b.shadow[k], phase)
            : f(a.shadow[k], b.shadow[k]),
        ]),
      );
    return out;
  }
  const hard = (b) => b.kind === "cut" || b.kind === "worldCut";
  const named = (v) => typeof v === "string" && v.trim().length > 0;
  function shutter({
    t,
    fps,
    angle = 180,
    taps = 5,
    frames,
    loop = false,
    bridges = [],
  }) {
    if (
      !(
        Number.isInteger(taps) &&
        taps > 0 &&
        taps % 2 &&
        angle >= 0 &&
        angle <= 360 &&
        fps > 0
      )
    )
      throw Error("invalid shutter");
    if (!angle) taps = 1;
    if (frames && !loop) t = Math.min((frames - 1) / fps, Math.max(0, t));
    // The cut is at the incoming frame's PTS, not halfway between frames.
    // Clip before wrapping so F0 is isolated even on a looping timeline.
    const cuts = bridges.filter(hard);
    if (cuts.length && loop && frames && (t < 0 || t >= frames / fps))
      t = ((t % (frames / fps)) + frames / fps) % (frames / fps);
    const a = [];
    for (let j = 0; j < taps; j++) {
      const dt = (((j + 0.5) / taps - 0.5) * angle) / (360 * fps);
      let time = t + dt;
      const crosses = (edge) =>
        Math.min(t, time) < edge && Math.max(t, time) >= edge;
      if (
        cuts.some(
          ({ atFrame: k }) =>
            crosses(k / fps) || (loop && k === 0 && crosses(frames / fps)),
        )
      )
        continue;
      if (frames && loop)
        time =
          time < 0 || time >= frames / fps
            ? ((time % (frames / fps)) + frames / fps) % (frames / fps)
            : time;
      else if (frames && (time < 0 || time > (frames - 1) / fps)) continue;
      a.push({ t: time, dt, weight: 1 });
    }
    if (!a.length) throw Error("shutter outside film");
    return a.map((v) => ({ ...v, weight: 1 / a.length }));
  }
  function presence(
    t,
    {
      start = 0,
      end = Infinity,
      inSec = 10 / 60,
      outSec = 8 / 60,
      distance = 16,
      mode = "alpha",
    } = {},
  ) {
    if (!(inSec >= 0 && outSec >= 0 && end >= start))
      throw Error("presence duration");
    const p = Math.min(
      inSec ? s((t - start) / inSec) : Number(t >= start),
      outSec ? s((end - t) / outSec) : Number(t < end),
    );
    return {
      progress: p,
      alpha: mode === "clip" ? 1 : p,
      coverage: p,
      dy: distance * (1 - p),
      scale: 0.965 + 0.035 * p,
    };
  }
  // PCHIP tangents, shared by both intervals. Log extents are converted
  // back to screen velocities before handing the knots to morphRect.
  function track(knots) {
    if (
      knots.length < 2 ||
      knots.some(
        (p, i) => !Number.isFinite(p.t) || (i && p.t <= knots[i - 1].t),
      )
    )
      throw Error("invalid knots");
    const poses = knots.map(projected),
      v = poses.map(() => ({}));
    const fields = ["x", "y", "w", "h", "angle"];
    for (const key of fields) {
      const log = key === "w" || key === "h";
      const values = poses.map((p) =>
        log
          ? Math.log(p[key])
          : key === "angle"
            ? (p.angle ?? 0)
            : (p.center?.[key === "x" ? 0 : 1] ?? p[key]),
      );
      if (key === "angle")
        for (let i = 1; i < values.length; i++) {
          const d = values[i] - values[i - 1];
          values[i] = values[i - 1] + Math.atan2(Math.sin(d), Math.cos(d));
        }
      const durations = poses.slice(1).map((p, i) => p.t - poses[i].t);
      const slope = durations.map((h, i) => (values[i + 1] - values[i]) / h);
      const m = poses.map((p, i) => {
        if (p.velocity?.[key] != null)
          return p.velocity[key] / (log ? p[key] : 1);
        if (!i || i === poses.length - 1 || slope[i - 1] * slope[i] <= 0)
          return 0;
        const a = 2 * durations[i] + durations[i - 1],
          b = durations[i] + 2 * durations[i - 1];
        return (a + b) / (a / slope[i - 1] + b / slope[i]);
      });
      for (const [i, d] of slope.entries()) {
        if (!d) {
          m[i] = m[i + 1] = 0;
          continue;
        }
        const l = Math.max(0, m[i] / d),
          r = Math.max(0, m[i + 1] / d),
          k = Math.max(1, Math.hypot(l, r) / 3);
        m[i] = (l * d) / k;
        m[i + 1] = (r * d) / k;
      }
      for (let i = 0; i < v.length; i++)
        v[i][key] = m[i] * (log ? poses[i][key] : 1);
    }
    return (t) => {
      let i = 0;
      while (i + 2 < poses.length && t > poses[i + 1].t) i++;
      const a = poses[i],
        b = poses[i + 1],
        seconds = b.t - a.t;
      return morphRect(a, b, {
        seconds,
        u: (t - a.t) / seconds,
        v0: v[i],
        v1: v[i + 1],
      });
    };
  }
  function compile({ fps = 60, frames, loop = false, seed = 0, bridges = [] }) {
    if (
      !(
        Number.isFinite(fps) &&
        fps > 0 &&
        Number.isInteger(frames) &&
        frames > 0
      )
    )
      throw Error("invalid timeline");
    const ids = new Set(),
      cuts = new Set(),
      quantized = [];
    const list = bridges
      .map((b) => {
        const frame = b.atFrame ?? b.at * fps,
          k = Math.round(frame);
        if (
          !b.id ||
          ids.has(b.id) ||
          !(k >= 0 && k < frames) ||
          (b.at != null && b.atFrame != null)
        )
          throw Error("invalid bridge " + b.id);
        ids.add(b.id);
        if (hard(b)) {
          const [from, to] =
            b.kind === "cut"
              ? [b.fromAnchor, b.toAnchor]
              : [b.fromWorld, b.toWorld];
          if (
            !Number.isInteger(b.atFrame) ||
            (!loop && !k) ||
            cuts.has(k) ||
            ![b.id, b.intent, from, to].every(named) ||
            b.shutterIsolation !== true ||
            (b.kind === "worldCut" && from === to) ||
            b.key ||
            b.carry?.length ||
            b.peakKey ||
            b.fullCover
          )
            throw Error("invalid cut " + b.id);
          cuts.add(k);
          return { ...b, atFrame: k, lo: k, hi: k, pre: 0, post: 0, carry: [] };
        }
        if (b.timing !== undefined) progress(b.timing, 0);
        if (Math.abs(frame - k) > eps) quantized.push({ id: b.id, frame, k });
        const carry =
          b.carry ?? (b.key ? [{ from: b.key, to: b.key, key: b.key }] : []);
        if (
          new Set(carry.map((m) => m.key)).size !== carry.length ||
          carry.some((m) => !m.from || !m.key || !m.to)
        )
          throw Error("invalid carry");
        const pre = b.pre ?? 8,
          post = b.post ?? 10;
        if (!(pre >= 0 && post >= 0 && Number.isFinite(pre + post)))
          throw Error("invalid window");
        return {
          ...b,
          timing: b.timing ?? "symmetric",
          carry,
          kind: b.kind ?? (carry.length ? "morph" : "whip"),
          atFrame: k,
          lo: k - pre,
          hi: k + post,
        };
      })
      .sort((a, b) => a.atFrame - b.atFrame);
    const layers = new Map();
    for (const b of list) {
      if (hard(b)) continue;
      const layer = b.layer ?? b.carry[0]?.key ?? "root",
        a = layers.get(layer);
      if (a && a.hi > b.lo) {
        if (a.atFrame === b.atFrame) throw Error("bridge conflict " + layer);
        const mid = (b.atFrame + a.atFrame) / 2;
        a.hi = b.lo = mid;
        if (a.track || Math.min(a.hi - a.lo, b.hi - b.lo) < 6) {
          // Do not silently replace an authored burst with a PCHIP spline.
          if ([a, b].every((v) => timings[v.timing] === s))
            a.track = b.track = layer;
        }
      }
      layers.set(layer, b);
    }
    // Keep a local, unwrapped frame clock for bridges straddling the seam.
    const frameAt = (t) =>
      loop
        ? (((t * fps) % frames) + frames) % frames
        : Math.min(frames - 1, Math.max(0, t * fps));
    const localFrame = (b, f) => {
      if (!loop) return f;
      if (f < b.lo - eps) return f + frames;
      if (f > b.hi + eps) return f - frames;
      return f;
    };
    const activeAt = (t) => {
      const f = frameAt(t);
      return list.filter((b) => {
        const i = localFrame(b, f);
        return i >= b.lo - eps && i <= b.hi + eps;
      });
    };
    function at(t, viewport, resolvePose) {
      const frame = frameAt(t),
        active = activeAt(t);
      const outgoing = {},
        incoming = {},
        shared = {},
        mask = {},
        local = {};
      for (const b of active) {
        const f = localFrame(b, frame);
        const u = b.hi === b.lo ? 1 : clamp((f - b.lo) / (b.hi - b.lo));
        const phase = hard(b) ? 1 : progress(b.timing, u);
        local[b.id] = { u, phase, t: (f - b.atFrame) / fps };
        for (const m of b.carry) {
          const a = (outgoing[m.from] = resolvePose(
              m.from,
              b.lo / fps,
              viewport,
            )),
            z = (incoming[m.to] = resolvePose(m.to, b.hi / fps, viewport));
          if (!a || !z) throw Error("unresolved carry " + m.key);
          let pose;
          if (b.track) {
            const group = list.filter(
              (q) =>
                q.track === b.track && q.carry.some((c) => c.key === m.key),
            );
            const head = group[0],
              from = head.carry.find((c) => c.key === m.key).from;
            const knots = [
              {
                ...resolvePose(from, head.lo / fps, viewport),
                t: head.lo / fps,
              },
            ];
            for (const q of group) {
              const to = q.carry.find((c) => c.key === m.key).to;
              knots.push({
                ...resolvePose(to, q.hi / fps, viewport),
                t: q.hi / fps,
              });
            }
            pose = track(knots)(f / fps);
          } else
            pose = morphRect(a, z, {
              u,
              timing: b.timing,
              seconds: (b.hi - b.lo) / fps || 1,
              v0: a.velocity,
              v1: z.velocity,
            });
          shared[m.key] = Object.freeze({ ...a, ...pose, key: m.key });
        }
        if (b.kind === "whip" || b.kind === "mask") {
          const [x, y] = b.direction ?? [1, 0],
            len = Math.hypot(x, y);
          if (!len) throw Error("direction");
          const W = viewport.W ?? viewport.width,
            H = viewport.H ?? viewport.height;
          const span = (Math.abs(x) * W + Math.abs(y) * H) / len,
            feather = 0.045 * Math.min(W, H);
          const edge = lerp(-span / 2 - feather, span / 2 + feather, phase);
          mask[b.id] = {
            edge,
            feather,
            direction: [x / len, y / len],
            alpha: (i, j) =>
              O.smoothstep(
                0.5 +
                  (edge - ((i - W / 2) * x + (j - H / 2) * y) / len) /
                    (2 * feather),
              ),
          };
        }
      }
      return Object.freeze({
        f: frame,
        t: frame / fps,
        active: Object.freeze(active),
        outgoing: Object.freeze(outgoing),
        incoming: Object.freeze(incoming),
        shared: Object.freeze(shared),
        mask: Object.freeze(mask),
        local: Object.freeze(local),
      });
    }
    return {
      fps,
      frames,
      loop,
      seed,
      bridges: list,
      quantized,
      activeAt,
      at,
      shutter: (options) =>
        shutter({ ...options, fps, frames, loop, bridges: list }),
    };
  }
  function resolveRelayEase(ease) {
    if (typeof ease === "function") return ease;
    if (ease === "linear") return clamp;
    if (ease === "symmetric") return s;
    if (typeof ease === "string") {
      if (O.ease && Object.hasOwn(O.ease, ease)) return O.ease[ease];
      if (Object.hasOwn(timings, ease)) return timings[ease];
    }
    throw RangeError("invalid slotRelay ease: " + ease);
  }
  function normalizeRelaySlot(slots, key) {
    if (typeof key !== "string" || !key.trim())
      throw RangeError("invalid slotRelay key");
    const raw =
      slots instanceof Map
        ? slots.get(key)
        : slots && typeof slots === "object" && Object.hasOwn(slots, key)
          ? slots[key]
          : undefined;
    if (!raw || typeof raw !== "object")
      throw RangeError("unknown slotRelay slot: " + key);
    const { w, h } = raw;
    if (!Number.isFinite(w) || !Number.isFinite(h) || !(w > 0 && h > 0))
      throw RangeError("invalid slotRelay rect: " + key);
    let x, y, cx, cy;
    if (Number.isFinite(raw.x) && Number.isFinite(raw.y)) {
      x = raw.x;
      y = raw.y;
      cx = x + w * 0.5;
      cy = y + h * 0.5;
    } else if (
      Array.isArray(raw.center) &&
      raw.center.length === 2 &&
      raw.center.every(Number.isFinite)
    ) {
      cx = raw.center[0];
      cy = raw.center[1];
      x = cx - w * 0.5;
      y = cy - h * 0.5;
    } else if (Number.isFinite(raw.cx) && Number.isFinite(raw.cy)) {
      cx = raw.cx;
      cy = raw.cy;
      x = cx - w * 0.5;
      y = cy - h * 0.5;
    } else {
      throw RangeError("invalid slotRelay position: " + key);
    }
    const r = raw.r ?? raw.radius ?? 0;
    const rotation = raw.rotation ?? raw.angle ?? 0;
    const alpha = raw.alpha ?? 1;
    if (!Number.isFinite(r) || r < 0)
      throw RangeError("invalid slotRelay radius: " + key);
    if (!Number.isFinite(rotation))
      throw RangeError("invalid slotRelay rotation: " + key);
    if (!Number.isFinite(alpha) || alpha < 0 || alpha > 1)
      throw RangeError("invalid slotRelay alpha: " + key);
    return { x, y, w, h, cx, cy, r, rotation, alpha };
  }
  // Named-slot cross-shot shared-element relay. Pure deterministic f(t) so
  // draw(t) stays seekable in any order without manual coordinate interpolation.
  function slotRelay(
    slots,
    fromKey,
    toKey,
    t,
    {
      start = 0,
      duration = 0.6,
      ease = "smooth",
      scaleMode = "log",
      arc = 0,
    } = {},
  ) {
    if (!Number.isFinite(t)) throw RangeError("invalid slotRelay time");
    if (!Number.isFinite(start)) throw RangeError("invalid slotRelay start");
    if (!Number.isFinite(duration) || !(duration > 0))
      throw RangeError("invalid slotRelay duration");
    if (scaleMode !== "log" && scaleMode !== "linear")
      throw RangeError("invalid slotRelay scaleMode: " + scaleMode);
    if (!Number.isFinite(arc)) throw RangeError("invalid slotRelay arc");
    const easeFn = resolveRelayEase(ease);
    const a = normalizeRelaySlot(slots, fromKey);
    const b = normalizeRelaySlot(slots, toKey);

    const rawProgress = clamp((t - start) / duration);
    const progress =
      rawProgress <= 0 ? 0 : rawProgress >= 1 ? 1 : easeFn(rawProgress);

    let w, h;
    if (progress === 0) {
      w = a.w;
      h = a.h;
    } else if (progress === 1) {
      w = b.w;
      h = b.h;
    } else if (scaleMode === "log") {
      w = Math.exp(lerp(Math.log(a.w), Math.log(b.w), progress));
      h = Math.exp(lerp(Math.log(a.h), Math.log(b.h), progress));
    } else {
      w = Math.max(1e-6, lerp(a.w, b.w, progress));
      h = Math.max(1e-6, lerp(a.h, b.h, progress));
    }

    const arcLift = arc ? -arc * 4 * progress * (1 - progress) : 0;
    const cx = progress === 0 ? a.cx : progress === 1 ? b.cx : lerp(a.cx, b.cx, progress);
    const cy = (progress === 0 ? a.cy : progress === 1 ? b.cy : lerp(a.cy, b.cy, progress)) + arcLift;
    const x = cx - w * 0.5;
    const y = cy - h * 0.5;
    const r = Math.min(Math.min(w, h) * 0.5, Math.max(0, lerp(a.r, b.r, progress)));
    const dRot = b.rotation - a.rotation;
    const rotation =
      progress === 0
        ? a.rotation
        : progress === 1
          ? b.rotation
          : lerp(a.rotation, a.rotation + Math.atan2(Math.sin(dRot), Math.cos(dRot)), progress);
    const alpha = clamp(lerp(a.alpha, b.alpha, progress));
    const scaleX = w / a.w;
    const scaleY = h / a.h;
    const scale = Math.sqrt(scaleX * scaleY);
    const deltaRot = rotation - a.rotation;

    function apply(ctx) {
      ctx.translate(cx, cy);
      if (deltaRot) ctx.rotate(deltaRot);
      ctx.scale(scaleX, scaleY);
      ctx.translate(-a.cx, -a.cy);
    }

    return {
      x,
      y,
      w,
      h,
      cx,
      cy,
      center: [cx, cy],
      r,
      radius: r,
      rotation,
      angle: rotation,
      alpha,
      scale,
      scaleX,
      scaleY,
      progress,
      rawProgress,
      active: rawProgress > 0 && rawProgress < 1,
      fromKey,
      toKey,
      apply,
    };
  }
  O.slotRelay = slotRelay;
  O.continuity = Object.freeze({
    compile,
    morphRect,
    slotRelay,
    track,
    color,
    shutter,
    presence,
  });
})();
