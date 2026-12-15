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
