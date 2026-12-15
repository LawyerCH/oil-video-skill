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
    const tl = {
      duration,
      width,
      height,
      masterGain: 1,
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
      drag(t, end, from, to) {
        checkTime(end);
        if (!(end > t)) throw RangeError("invalid drag interval");
        drags.push({ t, end });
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
        washes.push({ ...opts, t, end });
        return tl.sound("sheen", t, { duration: end - t });
      },
      camera(t) {
        const p = { ...start };
        for (const { t: s, prev, to } of focuses) {
          if (s > t) break;
          const u = s === 0 ? 1 : springStep(t - s, 13, 0.84);
          for (const k in start)
            p[k] +=
              u *
              (k === "zoom" ? Math.log(to.zoom / prev.zoom) : to[k] - prev[k]);
        }
        p.zoom = Math.exp(p.zoom - 1);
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
            hand: drag,
            press: drag
              ? 1
              : Math.max(
                  0,
                  ...rings.map((r) => Math.sin(Math.PI * clamp(r.age / 0.21))),
                ),
          });
        return {
          cursor: c,
          rings,
          washes: washes
            .filter((w) => t >= w.t && t <= w.end)
            .map((w) => ({ ...w, u: (t - w.t) / (w.end - w.t) })),
        };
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
