(() => {
  const { smoothstep, lerp, springStep } = OilVideo;
  // Monotone cubic Hermite interpolation. Shared tangents make even unevenly
  // spaced keys C1. Extrema and holds always have zero velocity.
  function track(time, keys) {
    const last = keys.length - 2;
    if (time <= keys[0]) return keys[1];
    if (time >= keys[last]) return keys[last + 1];
    const secant = (i) => (keys[i + 3] - keys[i + 1]) / (keys[i + 2] - keys[i]);
    function tangent(i) {
      if (i === 0 || i === last) return 0;
      const a = secant(i - 2),
        b = secant(i);
      return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
    }
    let i = 0;
    while (time > keys[i + 2]) i += 2;
    const dt = keys[i + 2] - keys[i],
      u = (time - keys[i]) / dt;
    return (
      lerp(keys[i + 1], keys[i + 3], smoothstep(u)) +
      dt * u * (1 - u) * ((1 - u) * tangent(i) - u * tangent(i + 2))
    );
  }
  // Anticipate before launch. Blend into an underdamped tail only near
  // arrival, keeping the middle of the move aligned with the cue.
  function detent(u) {
    const prep = smoothstep((u + 0.19) / 0.19) * (1 - smoothstep(u / 0.25));
    const over = springStep(u - 0.66, 12, 0.57) - 1;
    return (
      smoothstep(u) -
      0.029 * prep +
      0.23 *
        over *
        smoothstep((u - 0.76) / 0.2) *
        (1 - smoothstep((u - 1.3) / 0.4))
    );
  }
  function pointer(time, path) {
    const coordinate = (t, k) => {
      let i = 1;
      while (i < path.length && t > path[i][0]) i++;
      if (i === path.length) return path.at(-1)[k];
      const [a, b] = [path[i - 1], path[i]];
      const u = smoothstep((t - a[0]) / (b[0] - a[0]));
      return OilVideo.quadBezier(
        a[k],
        b[k + 2] ?? lerp(a[k], b[k], 0.5),
        b[k],
        u,
      );
    };
    const vx =
      (coordinate(time - 0.018, 1) - coordinate(time - 0.088, 1)) / 0.07;
    const vy =
      (coordinate(time - 0.018, 2) - coordinate(time - 0.088, 2)) / 0.07;
    return [
      coordinate(time, 1),
      coordinate(time, 2),
      0.23 * Math.tanh((vx + 0.24 * vy) / 660),
    ];
  }
  function press(age) {
    if (age <= 0) return smoothstep((age + 0.092) / 0.092);
    return (
      (1 - springStep(age, 29, 0.48)) * (1 - smoothstep((age - 0.22) / 0.1))
    );
  }
  // Convolve with a short asymmetric exposure kernel; never store IIR state.
  function envelope(sample, time) {
    return (
      0.12 * sample(time + 0.045) +
      0.29 * sample(time + 0.018) +
      0.3 * sample(time - 0.01) +
      0.19 * sample(time - 0.045) +
      0.1 * sample(time - 0.085)
    );
  }
  Object.assign(OilVideo, { track, detent, settle: detent, pointer, press, envelope });
})();
