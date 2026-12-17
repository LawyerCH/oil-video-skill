(() => {
  // Kit keyboard and mouse samples ring near 1.6 kHz once they are opened up,
  // so the crisp presets use the short plastic and woody ticks instead.
  const TAPS = Object.freeze({
    type: { id: "click-button-soft", gainDb: -7, lowpass: 7800 },
    enter: { id: "data-tick", gainDb: -5, lowpass: 7800 },
    press: { id: "click-button-soft", gainDb: -3, lowpass: 8000 },
    lift: { id: "click-hover-soft", gainDb: -7, lowpass: 8000 },
    tap: { id: "click-button-soft", gainDb: -5, lowpass: 8000 },
    tick: { id: "click-hover-soft", gainDb: -8, lowpass: 8000 },
    snap: { id: "data-tick", gainDb: -6, lowpass: 7200 },
    deal: { id: "foley-paper-touch", gainDb: -11, lowpass: 7000 },
    knock: { id: "data-tick", gainDb: -3, lowpass: 6500 },
    glint: { id: "shimmer-short-soft", gainDb: -17, lowpass: 5200 },
    air: { id: "foley-paper-slide", gainDb: -16, lowpass: 6000, meets: "action-start" },
    release: { id: "zip-out-soft", gainDb: -13, lowpass: 6500, meets: "release" },
  });
  globalThis.OilVideo = Object.assign(globalThis.OilVideo ?? {}, {
    tapPresets: TAPS,
    crispTransient: /^(click-|keyboard-|data-tick$)/,
  });
  const { lerp, quadBezier, velocityCurve, springStep, smoothstep, clamp } =
    OilVideo;
  function timeline(duration, width = 1920, height = 1080) {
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
    const travel = OilVideo.ease.whip;
    const glide = OilVideo.bezier(0.28, 0, 0.24, 1);
    const scenes = [],
      focuses = [],
      points = [],
      clicks = [],
      drags = [],
      washes = [],
      hidden = [],
      blurs = [],
      selections = new Map(),
      subjects = new Map(),
      shots = [],
      cuts = [],
      events = [];
    let driftCfg = null;
    let hasFocal = false;
    const pan = (x) => .5 * (clamp(x / width) - .5);
    function sample(t) {
      let a = points[0];
      if (!a || t < a.t) return null;
      for (const b of points.slice(1)) {
        if (t < b.t) {
          const u = (b.curve ?? glide)((t - a.t) / (b.t - a.t));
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
      drag(id) {
        const d = drags.find((item) => item.id === id);
        if (!d) throw RangeError("unknown drag " + id);
        const { t, end, from, to, anchor, rotation } = d;
        const landed = this.time >= end;
        const active = !landed && this.time >= t;
        const p = active ? this.cursor : null;
        const x = p ? p.x - anchor.x : (landed ? to : from).x;
        const y = p ? p.y - anchor.y : (landed ? to : from).y;
        const lift = velocityCurve((this.time - t) / Math.min(0.25, end - t));
        return {
          x, y, dx: x - from.x, dy: y - from.y, active, landed,
          anchor: { ...anchor },
          press: smoothstep((this.time - t + 0.05) / 0.05) *
            (1 - smoothstep((this.time - t) / Math.min(0.09, end - t))),
          lift: lift * (1 - smoothstep((this.time - end) / 0.2)),
          rotation: d.swing ? d.swing(this.time - t) : rotation * lift * (1 - springStep(this.time - end, 18, 0.74)),
        };
      },
      scene() {
        const i = scenes.findLastIndex((scene) => scene.start <= this.time);
        if (i < 0) throw RangeError("missing first scene");
        const { name, start, end, wash, dx, dy } = scenes[i];
        if (this.time >= end) return { name };
        const previous = scenes[i - 1].name;
        if (wash) return { name: this.time < (start + end) / 2 ? previous : name };
        const progress = (this.time - start) / (end - start);
        if (!dx && !dy) return { name, previous, depth: progress };
        const u = travel(progress);
        return { name, previous, slide: { dx, dy, u } };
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
          ...sel, id,
          progress: lerp(u, OilVideo.smoothstep(u), sel.ease),
          // Consume physical width in reading order. A wrap resets only the caret.
          rows(widths) {
            const first = sel.fromLine, last = sel.toLine ?? widths.length - 1;
            if (last >= widths.length || widths.some(w => !Number.isFinite(w) || w < 0))
              throw RangeError("invalid selection widths");
            const span = widths.slice(first, last + 1).reduce((sum, w) => sum + w, 0);
            let remaining = span * this.progress, row = first;
            const fills = widths.map((w, i) => {
              if (i < first || i > last) return 0;
              const visible = Math.min(w, remaining);
              if (remaining > 0) row = i;
              remaining -= visible;
              return visible;
            });
            return { fills, row, offset: fills[row] };
          },
          lock: (x, y) => {
            if (this.cursor?.hand || time < (prev?.t ?? start) || time >= (next?.t ?? end + 0.48)) return;
            const before = time < start;
            const target = before ? prev : next;
            const v = before ? (start - time) / (start - prev.t)
              : next ? (time - end) / (next.t - end) : 0;
            const mix = velocityCurve((v - 0.24) / 0.76);
            const distance = before ? start - time : time - end;
            const beamMix = 1 - smoothstep((distance - 1 / 60) / .1);
            this.cursor = {
              type: beamMix > .5 ? "ibeam" : "arrow", beamMix,
              target: id,
              x: lerp(x, target?.x ?? x, mix),
              y: lerp(y, target?.y ?? y, mix),
              opacity: visible(time) * (next || before ? 1 : 1 - velocityCurve((time - end - 0.28) / 0.2)),
            };
          },
        };
      },
    };
    // Piecewise eased targets, measured from the neutral pose (log scale for zoom).
    // Supports velocity-continuous "through" keyframes via cubic Hermite splines.
    let rig, table, gain;
    const hz = 240;
    function bakeCamera() {
      const { freq, damping, zetaBack, lookahead } = rig;
      const w = 2 * Math.PI * freq;
      const poses = Array.from({ length: Math.ceil(duration * hz) + 1 }, () => ({}));
      const baseStart = hasFocal ? { ...start, focal: 50 } : start;
      const keys = [{ t: 0, to: baseStart, through: false }, ...focuses];
      for (const field in baseStart) {
        const values = keys.map(({ to }) => {
          const val = to[field] ?? baseStart[field];
          return field === "zoom" ? Math.log(val) : val;
        });
        const tangents = keys.map((k, idx) => {
          if (!k.through || idx === 0 || idx === keys.length - 1) return 0;
          const dtPrev = k.t - keys[idx - 1].t;
          const dtNext = keys[idx + 1].t - k.t;
          if (!(dtPrev > 0 && dtNext > 0)) return 0;
          const sPrev = (values[idx] - values[idx - 1]) / dtPrev;
          const sNext = (values[idx + 1] - values[idx]) / dtNext;
          if (sPrev * sNext <= 0) return 0.5 * (sPrev + sNext);
          return (values[idx + 1] - values[idx - 1]) / (dtPrev + dtNext);
        });
        const neutral = values[0];
        let x, v = 0, index = 0;
        for (const [i, pose] of poses.entries()) {
          const time = Math.max(0, i - .5) / hz + lookahead;
          while (keys[index + 1]?.t <= time) index++;
          const next = keys[index + 1];
          let target;
          if (next) {
            const span = next.t - keys[index].t;
            const u = span > 0 ? clamp((time - keys[index].t) / span) : 1;
            const m0 = tangents[index], m1 = tangents[index + 1];
            if (!m0 && !m1) {
              target = lerp(values[index], values[index + 1], smoothstep(u));
            } else {
              const u2 = u * u, u3 = u2 * u;
              target =
                (2 * u3 - 3 * u2 + 1) * values[index] +
                (u3 - 2 * u2 + u) * span * m0 +
                (-2 * u3 + 3 * u2) * values[index + 1] +
                (u3 - u2) * span * m1;
            }
          } else {
            target = values[index];
          }
          if (!i) x = target;
          const returning = (target - x) * (x - neutral) < 0;
          const friction = 2 * w * (returning ? zetaBack : damping);
          v += (w * w * (target - x) - friction * v) / hz;
          x += v / hz;
          pose[field] = x;
        }
      }
      return poses;
    }
    function applyDrift(p, t) {
      if (!driftCfg) return p;
      const fn = OilVideo.cameraDrift;
      const d = fn ? fn(t, { ...driftCfg, duration, loop: tl.loop }) : (() => {
        const amp = driftCfg.amp ?? 1;
        const env = tl.loop ? smoothstep(t / Math.min(0.6, duration * 0.25)) *
          smoothstep((duration - t) / Math.min(0.6, duration * 0.25)) : 1;
        const a = amp * env;
        const f = driftCfg.freq ?? 1;
        const w = (f1, f2, f3, p1, p2, p3) =>
          0.52 * Math.sin(2 * Math.PI * f1 * f * t + p1) +
          0.31 * Math.sin(2 * Math.PI * f2 * f * t + p2) +
          0.17 * Math.sin(2 * Math.PI * f3 * f * t + p3);
        return {
          x: a * (driftCfg.x ?? 4.2) * w(0.17, 0.31, 0.53, 0.4, 1.9, 3.7),
          y: a * (driftCfg.y ?? 3.1) * w(0.19, 0.37, 0.61, 1.1, 2.8, 4.9),
          zoom: a * (driftCfg.zoom ?? 0.007) * w(0.13, 0.29, 0.47, 2.2, 0.7, 5.1),
          yaw: a * (driftCfg.yaw ?? 0.55) * w(0.15, 0.33, 0.57, 0.9, 3.3, 1.5),
          pitch: a * (driftCfg.pitch ?? 0.38) * w(0.18, 0.35, 0.59, 2.7, 1.2, 4.2),
          roll: a * (driftCfg.roll ?? 0.22) * w(0.14, 0.27, 0.49, 1.6, 4.1, 0.3),
        };
      })();
      p.x += d.x;
      p.y += d.y;
      p.zoom *= Math.exp(d.zoom);
      p.yaw += d.yaw;
      p.pitch += d.pitch;
      p.roll += d.roll;
      return p;
    }
    function follow(t) {
      table ??= bakeCamera();
      const frame = clamp(t / duration) * duration * hz;
      const i = Math.floor(frame), p = {};
      const a = table[i], b = table[i + 1] ?? a;
      const fields = hasFocal ? { ...start, focal: 50 } : start;
      for (const key in fields) p[key] = lerp(a[key], b[key], frame - i);
      p.zoom = Math.exp(p.zoom);
      for (const click of clicks) {
        const age = Math.round((t - click.t) * 1e12) / 1e12;
        if (age > 0 && age < .45)
          p.zoom *= 1 - rig.recoil * Math.sin(27 * age) * Math.exp(-10 * age);
      }
      return applyDrift(p, t);
    }
    function autoAir(type, t, pan = 0) {
      if (!events.some(e => ["glide", "sheet", "slide"].includes(e.type) && Math.abs(e.t - t) < .25))
        tl.sound(type, t, { pan });
    }
    const tl = {
      springCamera({ freq = 3.85, damping = .84, response = .76, zetaBack = response, lookahead = .069,
        recoil = .028, depthBlur = 1.6, drift = 0 } = {}) {
        if (![freq, damping, response, zetaBack, lookahead, recoil, depthBlur].every(Number.isFinite) ||
            freq <= 0 || freq > 15 || damping <= 0 || damping > 2 || zetaBack <= 0 || zetaBack > 2 ||
            lookahead < 0 || recoil < 0 || recoil >= 1 || depthBlur < 0)
          throw RangeError("invalid spring camera");
        rig = { freq, damping, zetaBack, lookahead, recoil };
        tl.depthBlur = depthBlur;
        if (drift) tl.cameraDrift(drift === true ? { amp: 1 } : typeof drift === "number" ? { amp: drift } : drift);
        table = null;
        return tl;
      },
      cameraDrift(opts = { amp: 1 }) {
        if (opts === false || opts === 0) {
          driftCfg = null;
          return tl;
        }
        const cfg = typeof opts === "number" ? { amp: opts } : { amp: 1, ...opts };
        if (!Number.isFinite(cfg.amp) || cfg.amp < 0) throw RangeError("invalid cameraDrift");
        driftCfg = cfg.amp === 0 ? null : cfg;
        return tl;
      },
      shots,
      cuts,
      subject(key, boxOrFn) {
        if (!key || (typeof boxOrFn !== "function" &&
            (!boxOrFn || ![boxOrFn.x, boxOrFn.y, boxOrFn.w, boxOrFn.h].every(Number.isFinite) ||
              !(boxOrFn.w > 0 && boxOrFn.h > 0))))
          throw RangeError("invalid subject bounds: " + key);
        subjects.set(key, boxOrFn);
        return tl;
      },
      shot(t, {
        size = "medium",
        subject,
        angle = "level",
        move = "push",
        end,
        duration: span,
        focal,
        through = false,
        drift,
        moveAmount,
        sound = false,
        key,
      } = {}) {
        checkTime(t, true);
        const SIZES = {
          establishing: 0.22,
          wide: 0.34,
          medium: 0.5,
          close: 0.74,
          macro: 1.28,
        };
        const ANGLES = {
          level: { yaw: 0, pitch: 0, roll: 0 },
          left: { yaw: -10, pitch: 4, roll: -2.4 },
          right: { yaw: 10, pitch: 4, roll: 2.4 },
          heroLeft: { yaw: -12, pitch: 5, roll: -3 },
          heroRight: { yaw: 12, pitch: 5, roll: 3 },
          high: { yaw: 0, pitch: 11, roll: 0 },
          low: { yaw: 0, pitch: -9, roll: 0 },
          dutch: { yaw: -6, pitch: 3, roll: -5.5 },
        };
        const MOVES = ["push", "pull", "arc", "crane", "whip", "lock"];
        if (!Object.hasOwn(SIZES, size)) throw RangeError("invalid shot size: " + size);
        if (!MOVES.includes(move)) throw RangeError("invalid shot move: " + move);
        const anglePose = typeof angle === "string" ? ANGLES[angle] : angle;
        if (!anglePose || ![anglePose.yaw, anglePose.pitch, anglePose.roll].every(Number.isFinite))
          throw RangeError("invalid shot angle");
        const resolveBox = time => {
          if (!subject) return { x: width * 0.2, y: height * 0.2, w: width * 0.6, h: height * 0.6 };
          if (typeof subject === "string") {
            const entry = subjects.get(subject);
            if (!entry) throw RangeError("unknown shot subject: " + subject);
            return typeof entry === "function" ? entry(time) : entry;
          }
          return typeof subject === "function" ? subject(time) : subject;
        };
        const rect = resolveBox(t);
        if (!rect || ![rect.x, rect.y, rect.w, rect.h].every(Number.isFinite) || !(rect.w > 0 && rect.h > 0))
          throw RangeError("invalid resolved shot subject");
        const cx = rect.x + rect.w * 0.5;
        const cy = rect.y + rect.h * 0.5;
        const fill = SIZES[size];
        const rawZoom = size === "establishing"
          ? Math.min(1.04, Math.max(0.86, Math.min((width * 0.84) / rect.w, (height * 0.84) / rect.h, 1)))
          : Math.min(4.2, Math.max(0.75, Math.min((width * fill) / rect.w, (height * fill) / rect.h)));
        const shotEnd = end ?? (span != null ? Math.min(duration, t + span) : null);
        if (shotEnd != null) checkTime(shotEnd, true);
        if (!rig) tl.springCamera({ drift: drift === false ? 0 : move === "lock" ? 0.25 : 0.65 });
        else if (drift !== undefined) tl.cameraDrift(drift === true ? { amp: 0.65 } : drift);
        else if (!driftCfg && move !== "lock") tl.cameraDrift({ amp: 0.65 });
        const amt = Number.isFinite(moveAmount) ? moveAmount : 1;
        const entryPose = {
          x: cx,
          y: cy,
          zoom: rawZoom,
          yaw: anglePose.yaw,
          pitch: anglePose.pitch,
          roll: anglePose.roll,
          ...(focal != null ? { focal } : {}),
        };
        if (move === "arc") {
          entryPose.yaw -= 5.5 * amt;
          entryPose.roll -= 1.4 * amt;
        } else if (move === "crane") {
          entryPose.y += rect.h * 0.08 * amt;
          entryPose.pitch += 3.5 * amt;
        }
        tl.focus(t, entryPose, { sound, through: through || move === "whip" });
        if (shotEnd != null && shotEnd > t + 0.04) {
          const endRect = resolveBox(shotEnd);
          const exitPose = {
            x: endRect.x + endRect.w * 0.5,
            y: endRect.y + endRect.h * 0.5,
            zoom: rawZoom,
            yaw: anglePose.yaw,
            pitch: anglePose.pitch,
            roll: anglePose.roll,
            ...(focal != null ? { focal } : {}),
          };
          if (move === "push") exitPose.zoom = rawZoom * (1 + 0.11 * amt);
          else if (move === "pull") exitPose.zoom = rawZoom * Math.max(0.65, 1 - 0.11 * amt);
          else if (move === "arc") {
            exitPose.yaw = anglePose.yaw + 5.5 * amt;
            exitPose.roll = anglePose.roll + 1.4 * amt;
          } else if (move === "crane") {
            exitPose.y -= endRect.h * 0.08 * amt;
            exitPose.pitch = anglePose.pitch - 3.5 * amt;
          } else if (move === "whip") {
            exitPose.zoom = rawZoom * (1 + 0.16 * amt);
            exitPose.yaw = anglePose.yaw + 7 * amt;
          }
          tl.focus(shotEnd, exitPose, { sound: false, through: move === "whip" });
        }
        shots.push({
          t,
          end: shotEnd,
          size,
          move,
          subject: typeof subject === "string" ? subject : key ?? null,
          zoom: rawZoom,
          focal: focal ?? 50,
        });
        return tl;
      },
      cut(t, {
        match = "position",
        from,
        to,
        color,
        direction,
        sound = false,
      } = {}) {
        checkTime(t);
        if (!["position", "scale", "motion", "color"].includes(match))
          throw RangeError("invalid match cut type: " + match);
        const resolveRect = s => {
          if (!s) return null;
          if (typeof s === "string") {
            const entry = subjects.get(s);
            return typeof entry === "function" ? entry(t) : entry ?? null;
          }
          return typeof s === "function" ? s(t) : s;
        };
        const outRect = resolveRect(from), inRect = resolveRect(to);
        const record = { t, match, color: color ?? null, direction: direction ?? null, aligned: null };
        if (outRect && inRect) {
          const outPose = tl.camera(Math.max(0, t - 1 / 120));
          const outCenter = { x: outRect.x + outRect.w * 0.5, y: outRect.y + outRect.h * 0.5 };
          const inCenter = { x: inRect.x + inRect.w * 0.5, y: inRect.y + inRect.h * 0.5 };
          if (match === "position") {
            const screenOut = OilVideo.project(outCenter, outPose, width, height);
            const dx = (screenOut.x - width * 0.5) / outPose.zoom;
            const dy = (screenOut.y - height * 0.5) / outPose.zoom;
            record.aligned = { x: inCenter.x - dx, y: inCenter.y - dy, zoom: outPose.zoom };
          } else if (match === "scale") {
            const outSpan = Math.hypot(outRect.w, outRect.h);
            const inSpan = Math.hypot(inRect.w, inRect.h);
            const matchedZoom = Math.min(4.2, Math.max(0.5, outPose.zoom * (outSpan / Math.max(1, inSpan))));
            record.aligned = { x: inCenter.x, y: inCenter.y, zoom: matchedZoom };
          } else if (match === "motion") {
            const prevPose = tl.camera(Math.max(0, t - 1 / 30));
            record.aligned = {
              vx: (outPose.x - prevPose.x) * 30,
              vy: (outPose.y - prevPose.y) * 30,
              vZoom: Math.log(outPose.zoom / Math.max(0.01, prevPose.zoom)) * 30,
            };
          }
        }
        const fromAnchor = typeof from === "string" && from ? from : "shot/" + cuts.length;
        const toAnchor = typeof to === "string" && to ? to : "shot/" + (cuts.length + 1);
        tl.bridge({
          id: "cut/" + (cuts.length + 1),
          kind: "cut",
          atFrame: Math.max(1, Math.round(t * 60)),
          _cutAt: t,
          fromAnchor,
          toAnchor,
          intent: "match-" + match,
          match,
          shutterIsolation: true,
        });
        if (sound) autoAir("sheet", t);
        cuts.push(record);
        return tl;
      },
      duration,
      width,
      height,
      get masterGain() { return gain ?? .3; },
      set masterGain(value) { gain = value; },
      lookahead: 0.3,
      drift: 1,
      loop: false,
      beatPlan: [],
      bridges: [],
      sfxEvents: [],
      bridge(id, at, options = {}) {
        if (id && typeof id === "object") {
          tl.bridges.push({ ...id });
          return tl;
        }
        checkTime(at);
        tl.bridges.push({ id, at, ...options });
        return tl;
      },
      pose(a, b, u, pivot) {
        return OilVideo.pivotPose(a, b, clamp(u), pivot, width, height);
      },
      projectedPeak([start, end], point, fps = 60) {
        interval(start, end);
        const screen = t => OilVideo.project(point, tl.camera(t), width, height);
        let best = -Infinity, peak;
        for (let f = Math.ceil(start * fps); f <= end * fps; f++) {
          const a = screen((f - .5) / fps), b = screen((f + .5) / fps);
          const speed = Math.hypot(b.x - a.x, b.y - a.y);
          if (speed > best) {
            peak = f / fps;
            best = speed;
          }
        }
        return peak;
      },
      cue(id, key, at, { point, ...opts } = {}) {
        checkTime(at);
        if (opts.lowpass != null && !(Number.isFinite(opts.lowpass) && opts.lowpass > 200 && opts.lowpass <= 20000))
          throw RangeError("invalid lowpass");
        const x = point ? clamp(OilVideo.project(point, tl.camera(at), width, height).x / width) : .5;
        tl.sfxEvents.push(OilVideo.sfx(id, { key, at, x, ...opts }));
        return tl;
      },
      // Semantic foreground presets for software interaction. Options override the preset.
      tap(role, key, at, opts = {}) {
        const preset = OilVideo.tapPresets[role];
        if (!preset) throw RangeError("unknown tap role " + role);
        return tl.cue(preset.id, key, at, { gainDb: preset.gainDb, lowpass: preset.lowpass, ...opts });
      },
      sceneCuts: () => scenes.filter(s => s.cut).map(s => s.start),
      beat(t, kind = "breath", accent) {
        checkTime(t);
        if (!["burst", "breath", "hold"].includes(kind)) throw RangeError("invalid beat");
        if (accent != null) checkTime(accent);
        const beat = { t, kind };
        if (accent != null) beat.accent = accent;
        const index = tl.beatPlan.findIndex(b => b.t === t);
        if (index < 0) tl.beatPlan.push(beat);
        else tl.beatPlan[index] = beat;
        tl.beatPlan.sort((a, b) => a.t - b.t);
        return tl;
      },
      auditFraming(fps = 60) {
        const count = Math.ceil(duration * fps);
        let close = 0;
        for (let i = 0; i < count; i++) close += tl.camera(i / fps).zoom >= 1.35;
        return close / count;
      },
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
        for (const { start: t, end, dx, dy, wash } of scenes) {
          if (wash || time <= t || time >= end) continue;
          const u = (time - t) / (end - t);
          const rate = (travel(u + 0.0001) - travel(u - 0.0001)) / (0.0002 * (end - t));
          x -= dx * rate;
          y -= dy * rate;
        }
        return { x, y };
      },
      scene(start, name, { duration: length = 0.65, direction = "left", wash = false, kind = "breath", cut = false, sound = true } = {}) {
        const prev = scenes.at(-1);
        if (!name || (!prev && start !== 0) || (prev && (start <= prev.start || start < prev.end)))
          throw RangeError("first scene must start at 0 and transitions cannot overlap");
        const end = prev && !cut ? start + length : start;
        let dx = 0, dy = 0;
        if (prev && !cut) {
          interval(start, end);
          const mid = (start + end) / 2;
          if (wash) {
            const audio = sound ? {} : { sound: false };
            tl.wash(start, mid, audio).wash(mid, end, { ...audio, reverse: true });
          } else if (direction !== "in") {
            const delta = { left: [width, 0], right: [-width, 0], up: [0, height], down: [0, -height] };
            if (!Object.hasOwn(delta, direction)) throw RangeError("invalid scene direction");
            [dx, dy] = delta[direction];
            tl.blur(start, end);
          }
          if (!wash && sound) autoAir("sheet", start + length * .24);
          tl.hideCursor(start, end);
        }
        tl.beat(start, kind);
        scenes.push({ start, end, name, wash, dx, dy, cut });
        return tl;
      },
      audit(fps = 60, projectGrip = point => point) {
        const issues = [];
        for (const { start, end, name, cut } of scenes.slice(1))
          if (!cut && (end - start) * fps <= 1 + 1e-9)
            issues.push("scene " + name + " transition lasts at most one frame");
        for (const { id, from, to, anchor, t, end } of drags) {
          for (const [key, p] of Object.entries({ from, to })) {
            const { x, y } = projectGrip({ x: p.x + anchor.x, y: p.y + anchor.y }, key === "from" ? t : end);
            if (x <= 0 || y <= 0 || x >= width || y >= height)
              issues.push("drag " + id + " " + key + " grip on or outside canvas");
          }
        }
        return issues;
      },
      selectText(id, { start, end, fromLine = 0, toLine, ease = .38 }) {
        interval(start, end);
        if (!Number.isInteger(fromLine) || fromLine < 0 ||
            (toLine != null && (!Number.isInteger(toLine) || toLine < fromLine)))
          throw RangeError("invalid selection lines");
        if (!id || selections.has(id) || drags.some(d => d.t < end && d.end > start))
          throw RangeError("duplicate selection or conflicting grip");
        if (!(ease >= 0 && ease <= 1)) throw RangeError("selection easing");
        selections.set(id, { start, end, fromLine, toLine, ease });
        return tl;
      },
      sound(type, t, opts = {}) {
        const { freqs, scale, count = freqs?.length ?? 1, interval = .08, rise = 0, ...voice } = opts;
        const steps = scale === "major" ? [0, 2, 4, 5, 7, 9, 11] :
          scale === "pentatonic" ? [0, 2, 4, 7, 9] : null;
        if ((scale != null && !steps) || (freqs != null && (!Array.isArray(freqs) ||
            freqs.length !== count || !Array.from(freqs).every(f => Number.isFinite(f) && f > 0 && f <= 24000))) ||
            ((steps || freqs) && (type !== "tone" || rise || (steps && freqs))))
          throw RangeError("invalid tone pitches");
        if (!Number.isSafeInteger(count) || count < 1 || !Number.isFinite(interval) ||
            interval <= 0 || !Number.isFinite(rise))
          throw RangeError("invalid sound sequence");
        if (count > 1) checkTime(t + (count - 1) * interval);
        for (let i = 0; i < count; i++) {
          const e = { pan: 0, ...voice, type, t: t + i * interval };
          if (type === "key" && e.freq == null) {
            const n = events.length + 1;
            // Keep adjacent notes ordered even on a narrow pitch staircase.
            const cents = rise ? Math.min(25, Math.abs(rise) * 40) : 280;
            e.freq = 960 * 2 ** (cents * Math.sin(n * 2.4) / 1200);
            e.gain = (e.gain ?? 1) * (1 + 0.12 * Math.cos(n * 1.7));
          }
          if (freqs) e.freq = freqs[i];
          if (steps) e.freq = (e.freq ?? 440) * 2 ** (Math.floor(i / steps.length) + steps[i % steps.length] / 12);
          if (rise) e.freq = (e.freq ?? 740) * 2 ** (i * rise / 12);
          events.push(e);
        }
        return tl;
      },
      focus(t, target, { sound = true, through = false } = {}) {
        checkTime(t, true);
        for (const [k, v] of Object.entries(target)) {
          if (k === "focal") {
            if (!Number.isFinite(v) || v < 12 || v > 200)
              throw RangeError("invalid focus field: focal");
            hasFocal = true;
            continue;
          }
          if (!Object.hasOwn(start, k) || !Number.isFinite(v))
            throw RangeError("invalid focus field: " + k);
        }
        const prev = focuses.at(-1)?.to ?? (hasFocal ? { ...start, focal: 50 } : start),
          to = { ...prev, ...target };
        if (t < (focuses.at(-1)?.t ?? 0) || !(to.zoom > 0))
          throw RangeError("focus order or zoom");
        table = null;
        focuses.push({ t, prev, to, through: !!through });
        if (
          sound && t > 0 && t < duration &&
          (Math.hypot(to.x - prev.x, to.y - prev.y) > width * 0.11 ||
            Math.abs(Math.log(to.zoom / prev.zoom)) > 0.18 ||
            ["pitch", "roll", "yaw"].some((k) => Math.abs(to[k] - prev[k]) > 9))
        )
          autoAir("glide", t, pan(to.x));
        return tl;
      },
      cursor(waypoints) {
        for (const { t, x, y, cx = x, cy = y } of waypoints) {
          checkTime(t, true);
          if (drags.some((d) => t >= d.t && t <= d.end)) throw RangeError("conflicting drag path");
          if (![x, y, cx, cy].every(Number.isFinite))
            throw RangeError("invalid cursor coordinates at " + t);
        }
        points.push(...waypoints);
        points.sort((a, b) => a.t - b.t);
        return tl;
      },
      click(t, x, y, opts = {}) {
        tl.cursor([{ t, x, y }]);
        clicks.push({ t, x, y, ring: opts.ring ?? true });
        const p = { pan: opts.pan ?? pan(x), gain: opts.gain ?? 1, point: opts.pan == null ? { x, y } : null };
        if (opts.sound !== false) tl.sound("click", t, p);
        // The sub layer stays central unless the author requests a particular pan.
        return opts.bump === false ? tl : tl.sound("bump", t, { pan: opts.pan ?? 0, gain: p.gain });
      },
      drag(id, { start: t, end, from, to, anchor, rotation = 0.09, inertia = false, control, curve, gain = 1, contacts = true }) {
        if (!id || !from || !to || !anchor ||
            ![from.x, from.y, to.x, to.y, anchor.x, anchor.y, rotation].every(Number.isFinite))
          throw RangeError("drag needs id, absolute from/to and local anchor");
        interval(t, end);
        checkTime(end);
        if ([...selections.values()].some(s => s.start < end && s.end > t) ||
            drags.some((d) => d.id === id || (t <= d.end && end >= d.t)) ||
            points.some((p) => p.t >= t && p.t <= end))
          throw RangeError("duplicate drag id or conflicting cursor path");
        const a = { t, x: from.x + anchor.x, y: from.y + anchor.y };
        const b = { t: end, x: to.x + anchor.x, y: to.y + anchor.y,
          cx: control?.x, cy: control?.y, curve };
        tl.cursor([a, b]);
        const swing = inertia ? OilVideo.pendulum(age => sample(t + age), end - t, rotation) : null;
        drags.push({ id, t, end, swing, from: { ...from }, to: { ...to }, anchor: { ...anchor }, rotation });
        if (contacts) tl.sound("grab", t, { gain, point: a, pan: pan(a.x) })
          .sound("release", end, { gain, point: b, pan: pan(b.x) });
        return tl.sound("slide", t, { gain, follow: id, duration: end - t, pan: pan(a.x), endPan: pan(b.x) });
      },
      wash(t, end, opts = {}) {
        checkTime(t);
        checkTime(end, true);
        if (!(end > t)) throw RangeError("invalid wash interval");
        tl.blur(t, end);
        washes.push({ seed: opts.reverse ? 71 : 13, ...opts, t, end });
        const side = opts.reverse ? .19 : -.19;
        return opts.sound === false ? tl : tl.sound(opts.sound ?? "sheen", t, {
          duration: end - t, pan: side, endPan: -side, ...opts.voice,
        });
      },
      camera(t) {
        const p = rig ? follow(t) : tl.baseCamera(t);
        const span = Math.min(.8, duration / 3);
        if (tl.loop && t > duration - span) {
          const first = tl.camera(0);
          const u = smoothstep((duration - t) / span);
          for (const k in first) p[k] = lerp(first[k], p[k], u);
        }
        return p;
      },
      baseCamera(t) {
        const p = { ...start };
        // Each new spring absorbs the previous follow-through without a velocity cut.
        const tail = {};
        for (const { t: s, prev, to } of focuses) {
          const age = t - s + Math.min(tl.lookahead, s);
          if (age < 0) break;
          // Ramp the clock speed through the first eight frames to avoid an impulse at lookahead.
          const local = age < .14 ? age * age / .28 : age - .07;
          const u = s === 0 ? 1 : springStep(local, 15, 0.83);
          const tau = Math.max(0, age - (s === 0 ? 0 : 0.23));
          const ease = tl.drift * smoothstep(tau / 0.18) * (1 - Math.exp(-tau / 2));
          for (const k in start) {
            const delta = k === "zoom" ? Math.log(to.zoom / prev.zoom) : to[k] - prev[k];
            const gain = k === "x" || k === "y" || k === "zoom" ? 0.07 : 0.025;
            p[k] += u * delta;
            tail[k] = (tail[k] ?? 0) * (1 - u) + ease * gain * delta;
          }
        }
        const envelope = tl.loop ? smoothstep(t / .6) * smoothstep((duration - t) / .8) : 1;
        for (const k in tail) p[k] += tail[k] * envelope;
        p.zoom = Math.exp(p.zoom - 1);
        for (const c of clicks) {
          const age = t - c.t;
          const weight = 1 - smoothstep(Math.abs(age) / (age < 0 ? 0.28 : 0.45));
          p.x = lerp(p.x, c.x, 0.04 * weight);
          p.y = lerp(p.y, c.y, 0.04 * weight);
          p.zoom *= 1 + 0.025 * weight;
        }
        return p;
      },
      at(t) {
        const c = sample(t),
          load = drags.find((d) => t >= d.t && t < d.end);
        const rings = clicks
          .filter((e) => t >= e.t && t - e.t < .30)
          .map((e) => ({ ...e, age: t - e.t }));
        if (c) {
          const grip = drags.find(d => t > d.t - .05 && t < d.end + .05);
          const handMix = grip ? (grip.t === 0 ? 1 : smoothstep((t - grip.t + .05) / .1)) *
            smoothstep((grip.end + .05 - t) / .1) : 0;
          const lag = 0.048;
          const prev = sample(t - lag) ?? points[0];
          const older = sample(t - 2 * lag) ?? points[0];
          const inertia = (k) => ((c[k] - prev[k]) +
            0.35 * (c[k] - 2 * prev[k] + older[k])) / lag;
          Object.assign(c, {
            vx: inertia("x"),
            vy: inertia("y"),
            opacity: load ? visible(t) : opacity(t),
            hand: !!load, handMix, target: grip?.id,
            press: grip
              ? .6 * smoothstep((t - grip.t) / .048) * smoothstep((grip.end + .05 - t) / .1)
              : Math.max(
                  0,
                  ...rings.map((r) => smoothstep(r.age / .047) * (1 - smoothstep((r.age - .047) / .094))),
                ),
          });
        }
        return Object.assign(Object.create(methods), {
          time: t,
          hideCursor: hidden.some((range) => inside(t, range)),
          cursor: c,
          rings: rings.filter(r => r.ring),
          washes: washes
            .filter(w => t >= w.t - (w.swap && w.reverse ? 1 / 60 : 0) &&
              t <= w.end + (w.swap && !w.reverse ? 1 / 60 : 0))
            .map(w => ({ ...w, swap: w.swap && Math.abs(t - (w.reverse ? w.t : w.end)) < 1e-7,
              u: clamp((t - w.t) / (w.end - w.t)) })),
        });
      },
      peakCuts: [],
      trackCut(cut, subject) {
        if (typeof subject !== "function") throw Error("peakCut needs a tracked point");
        checkTime(cut.at);
        tl.peakCuts.push({ cut, subject });
        return tl;
      },
      exportAudioPlan() {
        return {
          duration,
          masterGain: tl.masterGain,
          mixedGain: gain ?? .85,
          sfxEvents: tl.sfxEvents.slice(),
          events: events.map(({ point, follow, ...e }) => {
            const projectPan = (p, time) => pan(OilVideo.project(p, tl.camera(time), width, height).x);
            if (point) e.pan = projectPan(point, e.t);
            if (follow) {
              const n = Math.ceil(e.duration * 40);
              e.panPath = Array.from({ length: n + 1 }, (_, i) => {
                const time = e.t + e.duration * i / n;
                return projectPan(sample(time), time);
              });
              e.pan = e.panPath[0];
              e.endPan = e.panPath.at(-1);
            }
            return e;
          }).sort((a, b) => a.t - b.t),
        };
      },
    };
    return tl;
  }
  OilVideo.timeline = timeline;
})();
