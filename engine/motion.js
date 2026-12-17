// @core-begin
(() => {
  const clamp = (x) => Math.max(0, Math.min(1, x));
  const lerp = (a, b, u) => a + (b - a) * u;
  const lnLerp = (a, b, u) => Math.exp(lerp(Math.log(a), Math.log(b), u));
  const quadBezier = (a, b, c, u) => lerp(lerp(a, b, u), lerp(b, c, u), u);
  const smoothstep = (x) => {
    const u = clamp(x);
    return u * u * (3 - 2 * u);
  };
  const easeOutExpo = (x) => (x >= 1 ? 1 : 1 - 2 ** (-10 * clamp(x)));
  const velocityCurve = (x) => {
    const u = clamp(x);
    return u ** 3 * (10 + u * (6 * u - 15));
  };
  function bezier(x1, y1, x2, y2) {
    const at = (a, b, t) => 3 * t * (1 - t) * lerp(a, b, t) + t ** 3;
    return (x) => {
      if (x <= 0 || x >= 1) return clamp(x);
      let l = 0,
        r = 1;
      for (let i = 0; i < 22; i++) {
        const m = (l + r) / 2;
        if (at(x1, x2, m) < x) l = m;
        else r = m;
      }
      return at(y1, y2, (l + r) / 2);
    };
  }
  // A small reverse lead and its time mirror, both at rest at either end.
  const anticipate = (x) => {
    const u = clamp(x);
    return velocityCurve(u) - 4 * u ** 2 * (1 - u) ** 5;
  };
  const ease = Object.freeze({
    smooth: smoothstep,
    settle: bezier(0.2, 0, 0.22, 1),
    whip: bezier(0.67, 0, 0.18, 1),
    crisp: bezier(.17, .86, .16, 1),
    anticipate,
    pop: (x) => 1 - anticipate(1 - x),
    snap: bezier(0.16, 1, 0.3, 1),   // 爆发镜到位：极快起步，长尾柔停
    slam: bezier(0.7, 0, 0.84, 0),   // 切出前加速，不减速，留给硬切
  });
  function createFollower(initial = 0, w = 18, damping = 0.86) {
    let x = initial,
      v = 0;
    return {
      step(target, dt) {
        if (!Number.isFinite(dt) || dt < 0) throw RangeError("invalid dt");
        const n = Math.ceil(dt * 240);
        for (let i = 0; i < n; i++) {
          const h = dt / n;
          v += (w * w * (target - x) - 2 * damping * w * v) * h;
          x += h * v;
        }
        return x;
      },
      reset(value = initial) {
        x = value;
        v = 0;
      },
    };
  }
  function springStep(t, w = 15, d = 0.8) {
    if (t <= 0) return 0;
    const b = Math.sqrt(Math.abs(1 - d * d)),
      a = w * t;
    if (!b) return 1 - (1 + a) * Math.exp(-a);
    if (d > 1)
      return (
        1 -
        ((d + b) * Math.exp((b - d) * a) - (d - b) * Math.exp(-(b + d) * a)) /
          (2 * b)
      );
    return 1 - Math.exp(-a * d) * (Math.cos(a * b) + (d * Math.sin(a * b)) / b);
  }
  const recoil = (t) => (t < 0 ? 0 : Math.sin(40 * t) * Math.exp(-13 * t));
  const shake = (age, seed = 0) => age < 0 ? [0, 0] :
    [Math.sin(106.8 * age + seed), Math.sin(144.5 * age + 1.7 * seed)].map(v => v * Math.exp(-9 * age));
  function bounce(age, e = 0.38, T = 0.16) {      // 物理挡片回弹，返回 0..1 的离挡距离
    if (age < 0) return 0;
    for (let k = 0, h = 1, d = T; k < 5; k++, h *= e * e, d *= e) {
      if (age < d) { const u = age / d; return 4 * h * u * (1 - u); }
      age -= d;
    }
    return 0;
  }
  Object.assign((globalThis.OilVideo ??= {}), {
    ease,
    clamp,
    lerp,
    lnLerp,
    quadBezier,
    smoothstep,
    easeOutExpo,
    velocityCurve,
    bezier,
    createFollower,
    springStep,
    recoil,
    shake,
    bounce,
  });
})();
// @core-end

// Discrete cut: the last outgoing exposure is one frame before the first incoming one.
(() => {
  const { ease, clamp, lerp, smoothstep } = OilVideo;
  function peakCut({ at, out, in: enter, prep = .03, fps = 60 }) {
    const directions = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };
    const vector = Array.isArray(out?.dir) ? out.dir : directions[out?.dir];
    if (!Array.isArray(vector) || vector.length !== 2 || !vector.every(Number.isFinite) || !Math.hypot(...vector))
      throw RangeError("invalid peakCut direction");
    if (![at, fps, out.dur, out.dist, enter?.dur, enter?.dist].every(n => Number.isFinite(n) && n > 0)
      || !Number.isInteger(fps) || !Number.isFinite(prep) || !(prep >= 0 && prep < 1))
      throw RangeError("invalid peakCut timing or distance");
    const speedOut = 6.25 * out.dist / out.dur;
    const speedIn = 6.25 * enter.dist / enter.dur;
    if (speedIn / speedOut < .8 || speedIn / speedOut > 1.25)
      throw RangeError("peakCut speed ratio outside 0.8–1.25");
    const cutFrame = Math.round(at * fps);
    const start = (cutFrame - 1) / fps - out.dur;
    const dir = vector.map(v => v / Math.hypot(...vector));
    const outU = t => t < start ? -prep * smoothstep(1 + (t - start) * fps / 7)
      : ease.slam((t - start) / out.dur) - prep * (1 - smoothstep((t - start) / out.dur));
    const inU = t => ease.snap((t - cutFrame / fps) / enter.dur);
    function offset(t) {
      const d = t < cutFrame / fps ? out.dist * outU(t) : enter.dist * (inU(t) - 1);
      return { x: dir[0] * d, y: dir[1] * d };
    }
    return { at: cutFrame / fps, outU, inU, offset, cutFrame, speedOut, speedIn };
  }

  // Pre-integrate the angular response without putting the grip on a spring.
  function pendulum(path, duration, bias = 0) {
    const hz = 240, w = 6 * Math.PI;
    const angles = new Float64Array(Math.ceil((duration + .85) * hz) + 1);
    let v = 0, a = 0, last = path(0).x, speed = 0;
    for (let i = 1; i < angles.length; i++) {
      const t = i / hz, loaded = t <= duration;
      const x = loaded ? path(t).x : last;
      const vx = (x - last) * hz;
      const target = loaded ? bias * smoothstep(t / .22) + .29 * Math.tanh((vx - speed) * hz / 13000) : 0;
      v += (w * w * (target - a) - 2 * w * (loaded ? .72 : .56) * v) / hz;
      a += v / hz;
      angles[i] = a;
      last = x;
      speed = vx;
    }
    return t => {
      const k = Math.max(0, t * hz), i = Math.floor(k);
      return lerp(angles[i] ?? 0, angles[i + 1] ?? 0, k - i);
    };
  }

  function bubbles({ items, pop, hold = .35, drop = .26, seed = 1, fps = 60 }) {
    if (!items?.length || ![pop, hold, drop, fps, seed].every(Number.isFinite)
      || hold < 0 || drop <= 0 || fps <= 0) throw RangeError("invalid bubbles");
    let delay = 0;
    const stack = [...items].sort((a, b) => b.weight - a.weight).map((item, i) => {
      const start = pop + delay / fps;
      delay += [5, 3, 6, 4][i % 4];
      const angle = (2.5 + .5 * Math.sin(seed * 37 + i)) * Math.PI / 180;
      // Drop the nearest (heaviest) tier first, with no labels below it to cross.
      return { ...item, start, angle: i % 2 ? angle : -angle, x: i % 2 ? .62 : .39, y: items.length - i - 1 };
    });
    const release = stack.at(-1).start + .2 + hold;
    return t => stack.map((b, i) => {
      const age = t - release - Math.min(i * 3, 5) / fps;
      const u = ease.slam(age / (drop * (1 + i * .08)));
      return { ...b, scale: ease.pop((t - b.start) / .2), rotation: b.angle * (1 + u * 4),
        fall: -8 * smoothstep(1 + age / .11) + 1650 * u, opacity: 1 - smoothstep((u - .1) / .3) };
    });
  }
  // Same optical centre and yaw/pitch/roll order as the plate vertex shader.
  function project(point, camera, width, height, flat = false) {
    const x = (point.x - camera.x) * camera.zoom, y = (point.y - camera.y) * camera.zoom;
    const rad = Math.PI / 180;
    const yaw = flat ? 0 : camera.yaw * rad, pitch = flat ? 0 : camera.pitch * rad;
    const roll = camera.roll * rad;
    const a = x * Math.cos(yaw), b = y * Math.cos(pitch) + x * Math.sin(yaw) * Math.sin(pitch);
    const z = y * Math.sin(pitch) - x * Math.sin(yaw) * Math.cos(pitch);
    const focal = Number.isFinite(camera.focal) && camera.focal > 0 ? camera.focal : 50;
    const k = 1 / (1 + z / ((focal / 50) * 1.38 * Math.max(width, height)));
    return { x: width / 2 + k * (a * Math.cos(roll) - b * Math.sin(roll)),
      y: height / 2 + k * (b * Math.cos(roll) + a * Math.sin(roll)) };
  }
  Object.assign(OilVideo, { peakCut, pendulum, bubbles, project });
})();
