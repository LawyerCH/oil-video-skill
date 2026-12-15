(() => {
  const { lerp, quadBezier, velocityCurve, springStep, recoil, clamp } =
    OilVideo;
  function timeline(duration, width = 1152, height = 1536) {
    if (![duration, width, height].every((v) => Number.isFinite(v) && v > 0))
      throw RangeError("invalid timeline duration or size");
    function checkTime(t, end = false) {
      if (!Number.isFinite(t) || t < 0 || (end ? t > duration : t >= duration))
        throw RangeError("timeline time out of range: " + t);
    }
    const start = {
      x: width / 2,
      y: height / 2,
      zoom: 1,
      roll: 0,
      pitch: 0,
      yaw: 0,
    };
    const focuses = [],
      points = [],
      clicks = [],
      drags = [],
      washes = [],
      hidden = [],
      blurs = [],
      selections = new Map(),
      transitions = new Map(),
      events = [];
    const pan = (x) => 2 * clamp(x / width) - 1;
    function sample(t) {
      let a = points[0];
      if (!a || t < a.t) return null;
      for (const b of points.slice(1)) {
        if (t < b.t) {
          const u = velocityCurve((t - a.t) / (b.t - a.t));
          return {
            x: quadBezier(a.x, b.cx ?? lerp(a.x, b.x, 0.63), b.x, u),
            y: quadBezier(a.y, b.cy ?? lerp(a.y, b.y, 0.24), b.y, u),
          };
        }
        a = b;
      }
      return { x: a.x, y: a.y };
    }
    function interval(t, end) {
      checkTime(t);
      checkTime(end, true);
      if (!(end > t)) throw RangeError("invalid interval");
    }
    const inside = (t, [a, b]) => t >= a && t <= b;
    function visible(t) {
      return Math.min(1, ...hidden.map(([a, b]) =>
        velocityCurve(Math.max(a - t, t - b) / 0.14)));
    }
    function opacity(t) {
      const prev = points.findLast((p) => p.t <= t);
      if (!prev) return 0;
      const next = points.find((p) => p.t > t);
      const idle = velocityCurve((t - prev.t - 0.58) / 0.24);
      const wake = next ? velocityCurve((t - next.t + 0.46) / 0.22) : 0;
      return (1 - idle * (1 - wake)) * visible(t);
    }
    // Methods live on the prototype so sampled state remains comparable on seeks.
    const methods = {
      dragOffset(id) {
        const d = drags.findLast((d) => d.id === id && d.t <= this.time);
        if (!d) return { x: 0, y: 0, rotation: 0 };
        const point = sample(Math.min(this.time, d.end));
        const rest = 1 - springStep(this.time - d.end, 18, 0.74);
        const lift = velocityCurve((this.time - d.t) / Math.min(0.25, d.end - d.t));
        return {
          x: (point.x - d.from.x) * rest,
          y: (point.y - d.from.y) * rest,
          rotation: lift * rest * d.rotation,
        };
      },
      transition(id) {
        const { t, end, ...options } = transitions.get(id);
        return { ...options, u: velocityCurve((this.time - t) / (end - t)) };
      },
      selection(id) {
        const sel = selections.get(id);
        if (!sel) throw RangeError("unknown selection " + id);
        const { start, end } = sel;
        const time = this.time;
        const next = points.find((p) => p.t > end);
        const prev = points.findLast((p) => p.t < start);
        const u = clamp((time - start) / (end - start));
        return {
          ...sel,
          progress: lerp(u, OilVideo.smoothstep(u), 0.38),
          lock: (x, y) => {
            if (time < (prev?.t ?? start) || time >= (next?.t ?? end + 0.48)) return;
            const before = time < start;
            const target = before ? prev : next;
            const v = before ? (start - time) / (start - prev.t)
              : next ? (time - end) / (next.t - end) : 0;
            const mix = velocityCurve((v - 0.24) / 0.76);
            const beam = v < 0.24;
            this.cursor = {
              type: beam ? "ibeam" : "arrow",
              x: lerp(x, target?.x ?? x, mix),
              y: lerp(y, target?.y ?? y, mix),
              opacity: visible(time) * (next || before ? 1 : 1 - velocityCurve((time - end - 0.28) / 0.2)),
            };
          },
        };
      },
    };
    const tl = {
      duration,
      width,
      height,
      masterGain: 0.3,
      lookahead: 0.27,
      drift: 1,
      hideCursor(t, end) {
        interval(t, end);
        hidden.push([t, end]);
        return tl;
      },
      blur(t, end) {
        interval(t, end);
        blurs.push([t, end]);
        return tl;
      },
      blurring(t) {
        return blurs.some((range) => inside(t, range));
      },
      slideVelocity(time) {
        let x = 0, y = 0;
        for (const { t, end, dx = 0, dy = 960 } of transitions.values()) {
          if (time <= t || time >= end) continue;
          const u = (time - t) / (end - t);
          // Analytic derivative of velocityCurve. Both layers have the same velocity.
          const rate = 30 * u ** 2 * (1 - u) ** 2 / (end - t);
          x -= dx * rate;
          y -= dy * rate;
        }
        return { x, y };
      },
      transition(id, t, end, options = {}) {
        tl.blur(t, end);
        transitions.set(id, { ...options, t, end });
        return tl;
      },
      selectText(id, { start, end, fromLine = 0, toLine }) {
        interval(start, end);
        if (!Number.isInteger(fromLine) || fromLine < 0 ||
            (toLine != null && (!Number.isInteger(toLine) || toLine < fromLine)))
          throw RangeError("invalid selection lines");
        selections.set(id, { start, end, fromLine, toLine });
        return tl;
      },
      sound(type, t, opts = {}) {
        events.push({ pan: 0, ...opts, type, t });
        return tl;
      },
      focus(t, target) {
        checkTime(t);
        for (const [k, v] of Object.entries(target))
          if (!Object.hasOwn(start, k) || !Number.isFinite(v))
            throw RangeError("invalid focus field: " + k);
        const prev = focuses.at(-1)?.to ?? start,
          to = { ...prev, ...target };
        if (t < (focuses.at(-1)?.t ?? 0) || !(to.zoom > 0))
          throw RangeError("focus order or zoom");
        focuses.push({ t, prev, to });
        if (
          t > 0 &&
          (Math.hypot(to.x - prev.x, to.y - prev.y) > width * 0.11 ||
            Math.abs(Math.log(to.zoom / prev.zoom)) > 0.18 ||
            ["pitch", "roll", "yaw"].some((k) => Math.abs(to[k] - prev[k]) > 9))
        )
          tl.sound("glide", t, { pan: pan(to.x) });
        return tl;
      },
      cursor(waypoints) {
        for (const { t, x, y, cx = x, cy = y } of waypoints) {
          checkTime(t, true);
          if (![x, y, cx, cy].every(Number.isFinite))
            throw RangeError("invalid cursor coordinates at " + t);
        }
        points.push(...waypoints);
        points.sort((a, b) => a.t - b.t);
        return tl;
      },
      click(t, x, y, opts = {}) {
        clicks.push({ t, x, y });
        tl.cursor([{ t, x, y }]);
        const p = { pan: opts.pan ?? pan(x) };
        return tl.sound("click", t, p).sound("bump", t, p);
      },
      drag(t, end, from, to, { id, rotation = 0.09 } = {}) {
        checkTime(end);
        if (!(end > t)) throw RangeError("invalid drag interval");
        drags.push({ t, end, id, from, rotation });
        tl.cursor([
          { ...from, t },
          { ...to, t: end },
        ]);
        return tl
          .sound("grab", t, { pan: pan(from.x) })
          .sound("slide", t, {
            duration: end - t,
            pan: pan(from.x),
            endPan: pan(to.x),
          })
          .sound("release", end, { pan: pan(to.x) });
      },
      wash(t, end, opts = {}) {
        checkTime(t);
        checkTime(end, true);
        if (!(end > t)) throw RangeError("invalid wash interval");
        tl.blur(t, end);
        washes.push({ ...opts, t, end });
        return tl.sound("sheen", t, { duration: end - t });
      },
      camera(t) {
        const p = { ...start };
        for (const { t: s, prev, to } of focuses) {
          const lead = Math.min(tl.lookahead, s);
          if (s > t + lead) break;
          const u = s === 0 ? 1 : springStep(t - s + lead, 15, 0.83);
          for (const k in start)
            p[k] +=
              u *
              (k === "zoom" ? Math.log(to.zoom / prev.zoom) : to[k] - prev[k]);
        }
        const breath = tl.drift * Math.min(1, focuses.length);
        p.x += breath * 5 * Math.sin(1.77 * t);
        p.y += breath * 7 * Math.sin(1.33 * t);
        p.roll += breath * 0.38 * Math.sin(2.07 * t);
        p.zoom = Math.exp(p.zoom - 1 + breath * 0.008 * Math.sin(1.52 * t));
        for (const c of clicks) {
          const r = recoil(t - c.t);
          p.zoom *= 1 + 0.018 * r;
          p.y += 4 * r;
        }
        return p;
      },
      at(t) {
        const c = sample(t),
          drag = drags.some((d) => t >= d.t && t < d.end);
        const rings = clicks
          .filter((e) => t >= e.t && t - e.t < 0.46)
          .map((e) => ({ ...e, age: t - e.t }));
        if (c)
          Object.assign(c, {
            vx: (sample(t + 0.008).x - c.x) / 0.008,
            opacity: drag ? visible(t) : opacity(t),
            hand: drag,
            press: drag
              ? 1
              : Math.max(
                  0,
                  ...rings.map((r) => Math.sin(Math.PI * clamp(r.age / 0.21))),
                ),
          });
        return Object.assign(Object.create(methods), {
          time: t,
          hideCursor: hidden.some((range) => inside(t, range)),
          cursor: c,
          rings,
          washes: washes
            .filter((w) => t >= w.t && t <= w.end)
            .map((w) => ({ ...w, u: (t - w.t) / (w.end - w.t) })),
        });
      },
      exportAudioPlan() {
        return {
          duration,
          masterGain: tl.masterGain,
          events: events.map((e) => ({ ...e })).sort((a, b) => a.t - b.t),
        };
      },
    };
    return tl;
  }
  OilVideo.timeline = timeline;
})();
