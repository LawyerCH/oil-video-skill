globalThis.OilVideo ??= {};
// A transition can overlap both scenes. Continuous shots share the rig and
// painter across a beat boundary, so there is only one copy of the subject.
OilVideo.sequence = (scenes, w, h, gain = 0.8, fps = 60) => {
  let total = 0;
  if (!scenes.length) throw Error("empty sequence");
  const shots = scenes.map((scene, i) => {
    const {
      duration,
      draw,
      kind = duration <= 1.2 ? "burst" : "breath",
      transition = kind === "burst" ? "whip" : kind === "breath" ? "punch" : "defocus",
    } = scene;
    if (!Number.isFinite(duration) || duration <= 0 || typeof draw !== "function")
      throw Error("invalid scene " + i);
    const spec = typeof transition === "string" ? { type: transition } : transition;
    const { type, direction = "up", color } = spec;
    if (!["burst", "breath", "hold"].includes(kind))
      throw Error("invalid scene kind");
    const length = !i
      ? 0
      : type === "cut" || type === "continuous"
        ? 0
        : type === "flash"
          ? 6 / fps
          : type === "punch"
            ? Math.min(0.28, duration)
            : type === "whip"
              ? Math.min(spec.duration ?? 0.4, duration)
              : (spec.duration ?? Math.min(0.5, duration * 0.4));
    if (
      (color != null && !/^#[a-f0-9]{6}$/i.test(color)) ||
      !["continuous", "defocus", "wash", "in", "slide", "flash", "cut", "punch", "whip"].includes(type) ||
      !["left", "right", "up", "down"].includes(direction) ||
      !Number.isFinite(length) ||
      length < 0 ||
      length > duration
    )
      throw Error("invalid transition " + i);
    if (scene.cuts?.some((t) => !Number.isFinite(t) || t <= 0 || t >= duration))
      throw Error("invalid internal cut");
    const pre = spec.pre ?? (type === "whip" ? length / 2 : 0);
    if (!(pre >= 0 && pre <= length)) throw Error("invalid pre-roll");
    const start = total;
    total = Math.round((total + duration) * 1e9) / 1e9;
    return { ...scene, kind, start, type, length, pre, direction, color };
  });
  if (!Number.isFinite(gain) || gain < 0 || gain > 1) throw Error("invalid gain");
  const events = [];
  const d = Math.min(w, h);
  for (const shot of shots) {
    if (
      shot.camera?.some(
        (k, i, keys) =>
          !Number.isFinite(k.t) ||
          Object.values(k).some((v) => !Number.isFinite(v)) ||
          k.aperture < 0 ||
          (i && keys[i - 1].t >= k.t) ||
          k.z >= 0 ||
          k.focus <= 0,
      )
    )
      throw Error("invalid camera");
  }
  const impacts = [];
  function impact(shot, at, { x = 0.5, y = 0.5, strength = 1, ring = true } = {}) {
    const time = shot.start + at;
    if (
      !Number.isFinite(at) ||
      at < 0 ||
      at >= shot.duration ||
      impacts.some((e) => Math.abs(e.time - time) < 1e-6)
    )
      return;
    impacts.push({ time, x, y, strength, ring });
    if (!events.some((e) => Math.abs(e.t - time) < 1e-6 && ["bump", "click", "sheen"].includes(e.type))) {
      tl.sound("bump", time, { gain: strength });
      tl.sound("sheen", time, { gain: strength * 0.55 });
    }
  }
  function shock(time, smooth = false) {
    const fx = { x: 0, y: 0, z: 0, roll: 0, gain: 1, air: 1, aberration: 0, rings: [] };
    for (const e of impacts) {
      const age = time - e.time;
      if (age < -1e-9 || age > 1.6) continue;
      const amp = e.strength * (smooth ? .65 * OilVideo.smoothstep(age/.095) : 1),
        decay = (n) => amp * Math.exp(-n * age),
        [x, y] = OilVideo.shake(smooth ? age*.45 : age, e.time);
      fx.x += x * d * (smooth ? .002 : .006) * amp;
      fx.y += y * d * (smooth ? .002 : .006) * amp;
      fx.roll += 0.25 * decay(9) * Math.sin(107 * age);
      fx.z += (smooth ? .05 : .12) * decay(7);
      fx.air += 1.8 * decay(6);
      fx.gain += 1.2 * decay(8);
      fx.aberration += 2.5 * decay(10);
      if (e.ring) fx.rings.push({
        x: e.x * w,
        y: e.y * h,
        r: 1.6 * d * (smooth ? OilVideo.velocityCurve(age/.68) : OilVideo.ease.snap(age / 0.7)),
        alpha: 0.5 * decay(5),
      });
    }
    return fx;
  }
  const tl = {
    duration: total,
    exportAudioPlan: () => ({
      duration: total,
      masterGain: gain,
      events: events.slice().sort((a, b) => a.t - b.t),
    }),
    sound(type, t, opts = {}) {
      const { count = 1, interval = 0.08, rise = 0, ...voice } = opts;
      if (
        !Number.isSafeInteger(count) ||
        count < 1 ||
        !Number.isFinite(interval) ||
        interval <= 0 ||
        !Number.isFinite(rise)
      )
        throw RangeError("invalid sound sequence");
      if (t + (count - 1) * interval >= total) throw Error("sound outside film");
      for (let i = 0; i < count; i++) {
        const e = { pan: 0, ...voice, type, t: t + i * interval };
        if (type === "key" && e.freq == null) {
          const n = events.length + 1;
          // Keep adjacent notes ordered even on a narrow pitch staircase.
          const cents = rise ? Math.min(25, Math.abs(rise) * 40) : 280;
          e.freq = 960 * 2 ** ((cents * Math.sin(n * 2.4)) / 1200);
          e.gain = (e.gain ?? 1) * (1 + 0.12 * Math.cos(n * 1.7));
        }
        if (rise) e.freq = (e.freq ?? 740) * 2 ** ((i * rise) / 12);
        events.push(e);
      }
      return tl;
    },
  };
  for (const shot of shots) {
    const { start, duration, sounds = [], type, length } = shot;
    if (length)
      tl.sound(type === "wash" ? "sheen" : "glide", start, {
        duration: length,
        gain: 0.67,
      });
    for (const [at, voice, opts] of sounds) {
      if (!Number.isFinite(at) || at < 0 || at >= duration) throw Error("sound outside scene");
      tl.sound(voice, start + at, opts);
    }
  }
  for (const shot of shots) for (const [at, opts] of shot.impacts ?? []) impact(shot, at, opts);
  function samples(time) {
    const at = Math.max(0, Math.min(total, time));
    const index = shots.findLastIndex((s) => at + 1e-9 >= s.start - s.pre);
    const shot = shots[index],
      age = at - shot.start + shot.pre;
    const pose = (scene, extra = {}) => ({
      scene,
      at,
      t: at - scene.start,
      ...extra,
    });
    // A rounded scene start can trail its exact frame PTS by a fraction of a ns.
    if (!shot.length || age >= shot.length) return [[pose(shot), 1]];
    const prev = shots[index - 1],
      p = age / shot.length;
    const { type, direction, color } = shot;
    if (type === "wash") return [[pose(p < 0.5 ? prev : shot, { wash: { p, direction, color } }), 1]];
    if (type === "flash") return [[pose(shot, { invert: Math.sin(Math.PI * p) ** 2 }), 1]];
    if (type === "slide" || type === "whip")
      return [
        [
          pose(shot, {
            blur: 0.016 * Math.sin(p * Math.PI) ** 2,
            slide: { prev: pose(prev), p: OilVideo.velocityCurve(p), direction },
          }),
          1,
        ],
      ];
    const mix = OilVideo.ease.smooth(p),
      rack = Math.sin(Math.PI * p) ** 2;
    const blur = (type === "defocus" ? 0.038 : 0.021) * rack,
      shade = (type === "defocus" ? 0.26 : 0.51) * rack;
    return [
      [
        pose(prev, {
          zoom: OilVideo.lnLerp(1, type === "punch" ? 2.4 : type === "in" ? 1.58 : 1.24, mix),
          blur,
          shade,
        }),
        1 - mix,
      ],
      [
        pose(shot, {
          zoom: OilVideo.lnLerp(
            type === "punch" ? 0.6 : type === "in" ? 0.63 : 0.87,
            1,
            type === "punch" ? OilVideo.ease.snap(p) : mix,
          ),
          blur,
          shade,
        }),
        mix,
      ],
    ];
  }
  return { tl, shots, samples, impact, shock };
};
