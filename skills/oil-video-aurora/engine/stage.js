(() => {
  const O = (globalThis.OilVideo ??= {});
  O.ratios = {
    "16:9": [1920, 1080],
    "3:4": [1152, 1536],
    "9:16": [1080, 1920],
    "1:1": [1080, 1080],
  };
  const { sin, cos, PI, abs, min, max } = Math;
  const white = "#f5f7ff";
  const words = new Intl.Segmenter("zh", { granularity: "word" });
  const glyphs = new Intl.Segmenter("zh", { granularity: "grapheme" });
  const split = (s) => Array.from(glyphs.segment(s), (x) => x.segment);
  // Keep natural word boundaries. Break an oversized word only at a grapheme.
  O.wrap = (text, width, measure) => {
    if (!(width > 0)) throw RangeError("text width");
    const lines = [];
    for (const paragraph of text.split("\n")) {
      let line = "";
      for (const { segment } of words.segment(paragraph)) {
        if (line && measure(line + segment) > width) {
          const letters = split(line);
          const carry =
            /^[，。、！？：；）》」】]/.test(segment) && letters.length > 1
              ? letters.pop()
              : "";
          lines.push(letters.join("").trimEnd());
          line = carry;
        }
        if (!line && !segment.trim()) continue;
        for (const char of split(segment)) {
          if (line && measure(line + char) > width) {
            lines.push(line);
            line = "";
          }
          line += char;
        }
      }
      lines.push(line.trimEnd());
    }
    return lines;
  };
  const hex = (c) => {
    if (!/^#[a-f0-9]{6}$/i.test(c))
      throw Error("expected #RRGGBB hex color: " + c);
    return c;
  };
  const masks = new WeakMap(), schedules = new Map(), layerPool = new Map();
  function acquireLayer(width, height, readback) {
    const key = width + "x" + height + (readback ? ":r" : "");
    const list = layerPool.get(key);
    const entry = list?.pop();
    if (entry) {
      entry.ctx.reset();
      return entry;
    }
    const canvas = Object.assign(document.createElement("canvas"), { width, height });
    const ctx = canvas.getContext("2d", readback ? { willReadFrequently: true } : undefined);
    return { canvas, ctx, key };
  }
  function releaseLayer(entry) {
    let list = layerPool.get(entry.key);
    if (!list) {
      if (layerPool.size >= 16) layerPool.clear();
      layerPool.set(entry.key, list = []);
    }
    if (list.length < 8) list.push(entry);
  }
  const faceFont = (size, weight) =>
    weight + " " + size + 'px "Plus Jakarta Sans", "PingFang SC", "Microsoft YaHei", sans-serif';
  function glyphMask(image, text, style) {
    if (!image && !text) throw Error("glyph requires text or src");
    if (image && masks.has(image)) return masks.get(image);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 200;
    const c = canvas.getContext("2d", { willReadFrequently: true });
    if (image) {
      const k = 196 / max(image.width, image.height);
      c.drawImage(
        image,
        100 - (image.width * k) / 2,
        100 - (image.height * k) / 2,
        image.width * k,
        image.height * k,
      );
    } else {
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.font = "bold 170px sans-serif";
      c.font =
        "bold " +
        min(170, (170 * 194) / c.measureText(text).width) +
        "px sans-serif";
      if (style) {
        c.font = faceFont(200 * style.em, style.weight ?? 600);
        c.letterSpacing = 200 * (style.spacing ?? 0) + "px";
        if (!(style.em > 0) || c.measureText(text).width > 200) throw Error("glyph exceeds mask");
      }
      c.fillText(text, 100, 100);
    }
    const data = c.getImageData(0, 0, 200, 200).data,
      points = [];
    for (let i = 0; i < 40000; i++)
      if (
        data[i * 4 + 3] > 100 &&
        (!image ||
          image.naturalWidth < 500 ||
          data[i * 4] + data[i * 4 + 1] + data[i * 4 + 2] > 390)
      )
        points.push([
          ((i % 200) - 99.5) / 100,
          (Math.floor(i / 200) - 99.5) / 100,
        ]);
    if (!points.length) throw Error("empty glyph");
    if (image) masks.set(image, points);
    return points;
  }
  O.loadImages = async (sources) => {
    if (!sources || typeof sources !== "object" || Array.isArray(sources))
      throw Error("expected image map");
    const entries = await Promise.all(
      Object.entries(sources).map(async ([id, url]) => {
        if (
          typeof url !== "string" ||
          !(
            /^(?![a-z]+:|[\\/]{2})[^?#]+\.(png|jpeg|jpg|webp)$/i.test(url) ||
            /^data:image\/(png|jpeg|webp);base64,/i.test(url)
          )
        )
          throw Error("expected local image or data URL: " + id);
        if (
          !url.startsWith("data:") &&
          new URL(url, location.href).origin !== location.origin
        )
          throw Error("image must be local: " + id);
        const img = new Image();
        img.src = url;
        try {
          await img.decode();
        } catch {
          throw Error("cannot decode image: " + id);
        }
        O.prepareImage(img);
        return [id, img];
      }),
    );
    return Object.fromEntries(entries);
  };
  const palette = ["#38bdf8", "#818cf8", "#fb7185"];
  function checkColors(colors) {
    if (
      !Array.isArray(colors) ||
      colors.length < 1 ||
      colors.length > 3 ||
      colors.some((v) => !/^#[0-9a-f]{6}$/i.test(v))
    )
      throw Error("use 1–3 hex colors");
    return colors.length === 1 ? [...colors, ...colors] : colors;
  }
  O.stage = (
    ctx,
    {
      t = 0,
      cam,
      background = "#05060B",
      light = false,
      register,
      colors = palette,
      fx = {},
      issues,
      images = {},
    } = {},
  ) => {
    colors = checkColors(colors);
    const { width: w, height: h } = ctx.canvas;
    const d = min(w, h),
      cx = w / 2,
      cy = h / 2,
      span = min(w * 0.83, d * 1.12);
    const { clamp, lerp, ease } = O;
    const portrait = h > w,
      safe = {
        left: w * 0.06,
        right: w * 0.94,
        top: h * 0.06,
        bottom: h * 0.94,
        w: w * 0.88,
        h: h * 0.88,
      };
    let layerSpace, parentAlpha = 1, parentSpace;
    const asset = (id) => {
      if (!Object.hasOwn(images, id) || !images[id].naturalWidth)
        throw Error("undeclared or pending image: " + id);
      return images[id];
    };
    const anchor = (align) => {
      if (!["left", "right", "center"].includes(align))
        throw Error("invalid align");
      return align === "left" ? 0 : align === "right" ? 1 : 0.5;
    };
    function availableWidth(x, pos) {
      return pos === 0
        ? safe.right - x
        : pos === 1
          ? x - safe.left
          : 2 * min(x - safe.left, safe.right - x);
    }
    const warn = (code, text) => issues?.add("note: " + code + " " + text);
    function audit(text, x, y, width, height, align = "center", bleed = false) {
      if (!text) return;
      const left = x - width * anchor(align);
      const local = s.localTransform?.() ?? ctx.getTransform();
      const m = layerSpace ? layerSpace.multiply(local) : local;
      const a = m.transformPoint({ x: left, y: y - height / 2 }),
        b = m.transformPoint({ x: left + width, y: y + height / 2 });
      if (bleed) return;
      if (
        a.x <= safe.left ||
        b.x >= safe.right ||
        a.y <= safe.top ||
        b.y >= safe.bottom
      )
        warn("unsafe-text", text);
    }
    function fit(text, x, y, size, width) {
      const natural = measure(text);
      if (width < natural * 0.88) warn("text-squeezed", text);
      audit(text, x, y, min(natural, width), size, ctx.textAlign);
      ctx.fillText(text, x, y, width);
    }
    const own = (fn, alpha = 1) => {
      if (alpha <= 0) return;
      ctx.save();
      try {
        ctx.globalAlpha *= clamp(alpha);
        fn();
      } finally {
        ctx.restore();
      }
    };
    function bounds(name, x, y, a, b) {
      if (![x, y, a, b].every(Number.isFinite) || a <= 0 || b <= 0)
        throw Error("invalid " + name + " dimensions");
      if (
        x - a / 2 < -0.01 ||
        x + a / 2 > w + 0.01 ||
        y - b / 2 < -0.01 ||
        y + b / 2 > h + 0.01
      )
        warn("outside canvas", name);
    }
    function gradient(x, y, r, b, stops) {
      const g = ctx.createLinearGradient(x, y, r, b);
      stops.forEach((color, i) =>
        g.addColorStop(i / (stops.length - 1), color),
      );
      return g;
    }
    function glow(x, y, rx, ry, color, alpha) {
      own(() => {
        ctx.globalCompositeOperation = "lighter";
        ctx.translate(x, y);
        ctx.scale(rx, ry);
        const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
        for (const [at, a] of [
          [0, "ff"],
          [0.25, "aa"],
          [0.55, "38"],
          [0.8, "09"],
          [1, "00"],
        ])
          g.addColorStop(at, color + a);
        ctx.fillStyle = g;
        ctx.fillRect(-1, -1, 2, 2);
      }, alpha);
    }
    function dot(x, y, r, fill) {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, 2 * PI);
      ctx.fill();
    }
    function rect(x, y, a, b, r, fill, line) {
      ctx.beginPath();
      ctx.roundRect(x - a / 2, y - b / 2, a, b, r);
      if (fill) {
        ctx.fillStyle = fill;
        ctx.fill();
      }
      if (line) {
        ctx.strokeStyle = line;
        ctx.lineWidth = d * 0.00155;
        ctx.stroke();
      }
    }
    function scale(x, y, a, b = a) {
      ctx.translate(x, y);
      ctx.scale(a, b);
      ctx.translate(-x, -y);
    }
    function font(size, weight = 500, spacing = 0) {
      if (!Number.isFinite(size) || size <= 0 || !Number.isFinite(spacing))
        throw Error("invalid font size or spacing");
      ctx.font = faceFont(size, weight);
      ctx.letterSpacing = spacing + "px";
      ctx.textBaseline = "middle";
      ctx.textAlign = "center";
    }
    const measure = (s) => ctx.measureText(s).width;
    function typeLine(timing,text,x,y,em,width,color) {
      const fps=s.fps ?? 60, font=ctx.font;
      const id=timing.id ?? text;
      const key=JSON.stringify([id,text,em,width,font,ctx.letterSpacing,fps,timing]);
      if (!schedules.has(key)) {
        if (schedules.size>=128) schedules.clear();
        schedules.set(key,O.kineticType.compile({...timing,id,text,fps,measure,
          layout:{font,em,lineHeight:em*1.32,maxWidth:width,...timing.layout}}));
      }
      const run=schedules.get(key), state=run.at(t);
      const {glyphs,caretX,caretY,caretAlpha}=state;
      const caret=timing.caret?.color ?? colors[0];
      ctx.textAlign="left";
      ctx.fillStyle=color;
      run.lines.forEach((line,j)=>audit(line,x,y+j*em*1.32,measure(line),em,"left"));
      for (const g of glyphs) own(()=>{
        ctx.translate(x+g.x+g.dx,y+g.y+g.dy);
        if (g.row===state.row && caretAlpha>.2 && g.alpha<1) {
          ctx.beginPath();
          ctx.rect(-em,-em,max(0,em+caretX-g.x-g.dx-.035*em),2*em);
          ctx.clip();
        }
        ctx.scale(g.scale,g.scale);
        ctx.fillText(g.ch,0,0);
      },g.alpha);
      own(()=>rect(x+caretX,y+caretY,em*.075,em,.03*em,caret),caretAlpha);
      if (s.trace) {
        const base=Math.round((s.at-t)*fps);
        s.trace.types.push({...state,x,y,caret:true,
          glyphs:glyphs.map(g=>({...g,startFrame:g.startFrame+base}))});
      }
    }
    function label(
      text,
      x,
      y,
      size,
      color = white,
      width = span,
      weight = 500,
    ) {
      font(size, weight);
      ctx.fillStyle = color;
      fit(text, x, y, size, width);
    }
    function glass(x, y, a, b, r, stops) {
      rect(
        x,
        y,
        a,
        b,
        r,
        gradient(x - a / 2, y - b / 2, x + a / 2, y + b / 2, [
          "#1c2234ed",
          "#0b101eea",
          "#15192bee",
        ]),
        gradient(x - a / 2, y - b / 2, x + a / 2, y + b / 2, [
          stops[0] + "b5",
          "#ffffff32",
          stops.at(-1) + "9a",
        ]),
      );
      own(() => {
        ctx.clip();
        glow(x - a * 0.42, y - b * 0.58, a * 0.64, b, stops[0], 0.22);
        glow(x + a * 0.48, y + b * 0.56, a * 0.56, b, stops.at(-1), 0.15);
      });
    }
    const s = {
      font:faceFont,
      // Every tap needs projected visibility. Only the centre retains geometry.
      record(key, role, x, y, width, height, options = {}) {
        if (!s.trace) return;
        const matrix = parentSpace ? parentSpace.multiply(ctx.getTransform()) : ctx.getTransform();
        const project = ([x,y]) => [matrix.a*x+matrix.c*y+matrix.e, matrix.b*x+matrix.d*y+matrix.f];
        const corners = (options.corners ?? [[-1,-1],[1,-1],[1,1],[-1,1]]
          .map(([u,v]) => [x+u*width/2, y+v*height/2])).map(project);
        const xs = corners.map(p=>p[0]), ys = corners.map(p=>p[1]);
        const l=min(...xs), r=max(...xs), a=min(...ys), b=max(...ys);
        const clip=[max(0,l),max(0,a),min(w,r),min(h,b)];
        const area=(r-l)*(b-a);
        const coverage = area > 0 ? clamp((max(0,clip[2]-clip[0])*max(0,clip[3]-clip[1]))/area) : 0;
        let revealed = 1;
        if (s.mask) {
          const {axis,front,sign,incoming} = s.mask;
          const edges = [clip[axis],clip[axis+2]].map(v=>sign*v).sort((a,b)=>a-b);
          const fraction = clamp((front-edges[0])/max(.001,edges[1]-edges[0]));
          revealed = incoming ? fraction : 1-fraction;
        }
        const alpha = clamp(ctx.globalAlpha * parentAlpha * s.opacity * (options.alpha ?? 1));
        const name = key ?? s.sceneId+"/"+role+"/"+(options.contentKey ?? "");
        const center = project([x,y]);
        const obj = {key:name,role,host:"stage",contentKey:name,...options,
          center,corners,focus:options.focus ? project(options.focus) : center,clip,area,
          w:r-l,h:b-a,alpha,visible:alpha*coverage*revealed*(options.coverage ?? 1),z:s.trace.objects.length};
        s.trace.objects.push(obj);
        return obj;
      },
      glow,
      background,
      light,
      cam: cam ?? O.rig({}, t, d),
      ctx,
      w,
      h,
      d,
      t,
      colors,
      fx,
      safe,
      portrait,
      layer({ alpha = 1, x = 0, y = 0, scale: k = 1, blur = 0, clip }, fn) {
        if (
          ![x, y, k, alpha, blur].every(Number.isFinite) ||
          k <= 0 ||
          blur < 0 ||
          alpha < 0 ||
          alpha > 1
        )
          throw Error("invalid layer");
        if (!alpha) return;
        const parent = ctx,
          previousSpace = layerSpace, prior = parentSpace, previousAlpha = parentAlpha;
        // Isolate overlapping children so opacity and blur apply once.
        const group = blur > 0 || alpha < 1;
        let pooled = null;
        if (group) {
          parentAlpha *= alpha * ctx.globalAlpha;
          parentSpace = prior ? prior.multiply(ctx.getTransform()) : ctx.getTransform();
          const local = s.localTransform?.() ?? ctx.getTransform();
          layerSpace = previousSpace ? previousSpace.multiply(local) : local;
          pooled = acquireLayer(w, h, parent.getContextAttributes().willReadFrequently);
          ctx = s.ctx = pooled.ctx;
        }
        try {
          own(() => {
            ctx.translate(x, y);
            scale(cx, cy, k);
            if (clip) {
              bounds("clip", clip.x, clip.y, clip.w, clip.h);
              rect(clip.x, clip.y, clip.w, clip.h, clip.radius ?? 0);
              ctx.clip();
            }
            fn(s);
          });
        } finally {
          ctx = s.ctx = parent;
          layerSpace = previousSpace;
          parentSpace = prior;
          parentAlpha = previousAlpha;
          if (group) {
            try {
              own(() => {
                if (blur) ctx.filter = "blur(" + blur + "px)";
                ctx.drawImage(pooled.canvas, 0, 0);
              }, alpha);
            } finally {
              releaseLayer(pooled);
            }
          }
        }
      },
      imageAspect(src) {
        const img=asset(src);
        return img.width/img.height;
      },
      image({
        key,
        src,
        x = cx,
        y = cy,
        w: a = d * 0.4,
        h: b,
        zoom = 1,
        panX = 0.5,
        panY = 0.5,
        radius = 0,
      }) {
        const img = asset(src);
        b ??= (a * img.height) / img.width;
        bounds("image", x, y, a, b);
        if (
          ![panX, panY, zoom, radius].every(Number.isFinite) ||
          zoom < 1 ||
          radius < 0 ||
          panX !== clamp(panX) ||
          panY !== clamp(panY)
        )
          throw Error("invalid image crop");
        const k = max(a / img.width, b / img.height) * zoom;
        const u = (img.width - a / k) * panX, v = (img.height - b / k) * panY;
        s.record(key,"image",x,y,a,b,{contentKey:src,uv:[u,v,a/k,b/k]});
        own(() => {
          rect(x, y, a, b, radius);
          ctx.clip();
          ctx.drawImage(
            img,
            u,
            v,
            a / k,
            b / k,
            x - a / 2,
            y - b / 2,
            a,
            b,
          );
        });
      },
      aurora({
        colors: stops = colors,
        direction = "horizontal",
        speed = 0.75, clock = t,
        strength = 0.73,
        focus = [0.62, 0.42],
        angle = 0.52,
        spread = 0.34,
      } = {}) {
        stops = checkColors(stops);
        if (![speed, strength].every(Number.isFinite) || strength < 0)
          throw Error("invalid aurora");
        const phase = clock * speed;
        if (direction === "volumetric") {
          const fx = (focus?.[0] ?? 0.25) * w, fy = (focus?.[1] ?? 0.12) * h;
          return s.volumetricBeam({
            x: fx, y: fy, angle: angle + 0.05 * sin(phase * 0.7),
            spread, color: stops[0], secondary: stops.at(-1),
            strength: strength * 0.92, clock, fogLayers: 3,
          });
        }
        if (direction === "focal") {
          const fx = (focus?.[0] ?? 0.56) * w, fy = (focus?.[1] ?? 0.48) * h;
          return s.focalLight({
            x: fx + 0.025 * w * sin(phase * 0.8),
            y: fy + 0.02 * h * cos(phase * 0.6),
            color: stops[0], secondary: stops.at(-1),
            radius: d * 0.58, strength: strength * 0.95,
            beamAngle: angle,
          });
        }
        if (direction === "spot") {
          glow(
            w * (0.76 + 0.07 * sin(phase)),
            h * 0.3,
            d * 0.91,
            d * 0.82,
            stops[0],
            strength * 0.81,
          );
          return glow(
            w * 0.92,
            h * 0.22,
            d * 0.42,
            d * 0.58,
            stops.at(-1),
            strength * 0.5,
          );
        }
        if (direction === "horizon") {
          glow(cx, h * 0.93, w * 0.82, h * 0.48, stops[0], strength * 0.55);
          return glow(
            w * (0.5 + 0.21 * sin(phase)),
            h * 0.88,
            w * 0.63,
            h * 0.071,
            stops.at(-1),
            strength * 0.64,
          );
        }
        const vertical = direction === "vertical";
        if (!vertical && direction !== "horizontal")
          throw Error("invalid aurora direction");
        const axis = vertical ? h : w,
          cross = vertical ? w : h;
        const lamp = (a, b, r, q, color, power) =>
          vertical
            ? glow(b, a, q, r, color, power)
            : glow(a, b, r, q, color, power);
        for (const i of [0, 1]) {
          const phase = clock * speed + i * PI;
          const pos = i ? axis * 1.035 : -axis * 0.035;
          lamp(
            pos,
            cross * (0.44 + 0.23 * sin(phase)),
            axis * 0.41,
            cross * 0.98,
            stops.at(-i),
            strength * (0.73 + 0.16 * cos(phase * 1.6)),
          );
          lamp(
            pos,
            cross * (0.59 + 0.25 * sin(phase + 0.85)),
            axis * 0.125,
            cross * 0.51,
            stops.at(-i),
            strength * 0.41,
          );
        }
        if (stops.length === 3)
          lamp(
            axis * (0.5 + 0.27 * sin(clock * speed)),
            cross * 1.1,
            axis * 0.67,
            cross * 0.58,
            stops[1],
            strength * 0.62,
          );
      },
      // Organic off-frame wide-aperture aurora light curtain / soft-feathered volumetric veil.
      // Diffuses softly from beyond the frame edge with undulating ribbon bands, foreground
      // occluder shadow lanes, and camera-parallax dark fog strata—no sharp laser apex or hard cone.
      volumetricBeam({
        x = w * 0.08,
        y = h * 0.08,
        angle = 0.62,
        spread = 0.34,
        length = Math.hypot(w, h) * 1.15,
        color = colors[0],
        secondary = colors.at(-1),
        strength = 0.72,
        occluders = [],
        fogLayers = 3,
        parallax = 1,
        clock = s.at ?? t,
      } = {}) {
        hex(color);
        hex(secondary);
        if (![x, y, angle, spread, length, strength].every(Number.isFinite) || strength < 0 || spread <= 0)
          throw Error("invalid volumetricBeam");
        if (strength <= 0) return;
        (s._beams ??= []).push({ x, y, angle, spread, length, color, strength });

        const pooled = acquireLayer(w, h, !!ctx.getContextAttributes?.().willReadFrequently);
        const bc = pooled.ctx;
        try {
          bc.save();
          bc.globalCompositeOperation = "lighter";

          // Pull the effective emitter aperture behind the entry point so light flows
          // in as a broad, organic aurora curtain rather than shooting from a visible apex.
          const backShift = d * 0.34;
          const baseHalfW = d * (0.20 + spread * 0.42);
          const farHalfW = baseHalfW + length * Math.tan(min(0.68, spread * 0.62));
          const ca = cos(angle), sa = sin(angle);

          bc.save();
          bc.translate(x, y);
          bc.rotate(angle);

          // Longitudinal aurora curtain gradient: gentle entry, lush mid-curtain bloom, clean fade into dark center
          const curtainGrad = bc.createLinearGradient(-backShift, 0, length * 0.96, 0);
          curtainGrad.addColorStop(0, color + "00");
          curtainGrad.addColorStop(0.16, color + "52");
          curtainGrad.addColorStop(0.38, color + "44");
          curtainGrad.addColorStop(0.66, secondary + "24");
          curtainGrad.addColorStop(1, secondary + "00");

          // Broad off-frame edge bloom (soft elliptical spill, never a pinpoint spotlight dot)
          bc.save();
          bc.scale(1.35, 0.92);
          const edgeR = d * (0.42 + spread * 0.38);
          const eg = bc.createRadialGradient(-backShift * 0.35, 0, 0, -backShift * 0.35, 0, edgeR);
          eg.addColorStop(0, color + "38");
          eg.addColorStop(0.45, secondary + "1c");
          eg.addColorStop(1, secondary + "00");
          bc.globalAlpha = clamp(strength * 0.85);
          bc.fillStyle = eg;
          bc.fillRect(-backShift * 0.35 - edgeR, -edgeR, edgeR * 2, edgeR * 2);
          bc.restore();

          // Wide feathered aurora curtain envelope with curved organic walls (no triangular vertex)
          bc.filter = "blur(" + max(8, d * 0.052).toFixed(1) + "px)";
          const veilLayers = [
            [1.18, 0.24 * strength],
            [0.74, 0.34 * strength],
          ];
          for (const [wScale, alpha] of veilLayers) {
            const w0 = baseHalfW * wScale;
            const wMid = lerp(baseHalfW, farHalfW, 0.48) * wScale;
            const w1 = farHalfW * wScale;
            const sway = d * 0.06 * sin(clock * 0.42 + wScale * 2.1);
            bc.save();
            bc.globalAlpha = clamp(alpha);
            bc.fillStyle = curtainGrad;
            bc.beginPath();
            bc.moveTo(-backShift, -w0);
            bc.quadraticCurveTo(length * 0.42, -wMid + sway, length * 0.96, -w1);
            bc.lineTo(length * 0.96, w1);
            bc.quadraticCurveTo(length * 0.42, wMid + sway * 0.8, -backShift, w0);
            bc.closePath();
            bc.fill();
            bc.restore();
          }

          // Undulating soft-feathered aurora ribbon drapes (organic liquid-light bands, not sharp rays)
          bc.filter = "blur(" + max(6, d * 0.036).toFixed(1) + "px)";
          bc.lineCap = "round";
          const ribbonCount = 5;
          for (let i = 0; i < ribbonCount; i++) {
            const u = (i + 0.5) / ribbonCount - 0.5;
            const y0 = u * baseHalfW * 1.45;
            const y1 = u * lerp(baseHalfW, farHalfW, 0.52) * 1.35 + d * 0.08 * sin(clock * (0.38 + i * 0.09) + i * 1.7);
            const y2 = u * farHalfW * 1.15 + d * 0.11 * cos(clock * (0.31 + i * 0.07) + i * 2.3);
            const ribColor = i % 2 === 0 ? color : secondary;
            const rg = bc.createLinearGradient(-backShift * 0.8, y0, length * 0.88, y2);
            rg.addColorStop(0, ribColor + "00");
            rg.addColorStop(0.22, ribColor + "54");
            rg.addColorStop(0.58, (i % 2 === 0 ? secondary : color) + "28");
            rg.addColorStop(1, secondary + "00");
            bc.save();
            bc.globalAlpha = clamp(strength * (0.24 + 0.08 * sin(clock * 0.65 + i * 1.9)));
            bc.strokeStyle = rg;
            bc.lineWidth = d * (0.11 + 0.045 * (1 - abs(u * 2)));
            bc.beginPath();
            bc.moveTo(-backShift * 0.8, y0);
            bc.bezierCurveTo(
              length * 0.25, y0 + (y1 - y0) * 0.65 + d * 0.045 * sin(clock * 0.5 + i),
              length * 0.58, y1 + (y2 - y1) * 0.45 - d * 0.045 * cos(clock * 0.44 + i * 1.3),
              length * 0.88, y2,
            );
            bc.stroke();
            bc.restore();
          }
          bc.filter = "none";
          bc.restore();

          // Project soft-penumbra dark shadow lanes behind foreground occluders
          if (Array.isArray(occluders) && occluders.length) {
            bc.globalCompositeOperation = "destination-out";
            const castDist = length * 1.2;
            const sx = x - ca * d * 0.08, sy = y - sa * d * 0.08;
            for (const occ of occluders) {
              const pts = occ.r != null
                ? (() => {
                    const dx = occ.x - sx, dy = occ.y - sy;
                    const dist = max(1, Math.hypot(dx, dy));
                    const px = (-dy / dist) * occ.r, py = (dx / dist) * occ.r;
                    return [[occ.x + px, occ.y + py], [occ.x - px, occ.y - py]];
                  })()
                : (() => {
                    const hw = (occ.w ?? 0) * 0.5, hh = (occ.h ?? 0) * 0.5;
                    const corners = [
                      [occ.x - hw, occ.y - hh], [occ.x + hw, occ.y - hh],
                      [occ.x + hw, occ.y + hh], [occ.x - hw, occ.y + hh],
                    ];
                    let minA = Infinity, maxA = -Infinity, pMin = corners[0], pMax = corners[1];
                    const baseA = Math.atan2(occ.y - sy, occ.x - sx);
                    for (const pt of corners) {
                      let da = Math.atan2(pt[1] - sy, pt[0] - sx) - baseA;
                      while (da > PI) da -= 2 * PI;
                      while (da < -PI) da += 2 * PI;
                      if (da < minA) { minA = da; pMin = pt; }
                      if (da > maxA) { maxA = da; pMax = pt; }
                    }
                    return [pMin, pMax];
                  })();
              const [p1, p2] = pts;
              const a1 = Math.atan2(p1[1] - sy, p1[0] - sx);
              const a2 = Math.atan2(p2[1] - sy, p2[0] - sx);
              const f1 = [p1[0] + cos(a1) * castDist, p1[1] + sin(a1) * castDist];
              const f2 = [p2[0] + cos(a2) * castDist, p2[1] + sin(a2) * castDist];
              bc.save();
              bc.filter = "blur(" + max(4, d * 0.018).toFixed(1) + "px)";
              bc.fillStyle = "rgba(0,0,0," + clamp(occ.opacity ?? 0.92).toFixed(3) + ")";
              bc.beginPath();
              bc.moveTo(p1[0], p1[1]);
              bc.lineTo(f1[0], f1[1]);
              bc.lineTo(f2[0], f2[1]);
              bc.lineTo(p2[0], p2[1]);
              bc.closePath();
              bc.fill();
              bc.restore();
            }
          }
          bc.restore();

          own(() => {
            ctx.globalCompositeOperation = "lighter";
            ctx.drawImage(pooled.canvas, 0, 0);
          }, 1);
        } finally {
          releaseLayer(pooled);
        }

        // Camera-parallax dark atmospheric fog strata
        const layersCount = max(0, min(5, Math.round(fogLayers)));
        if (layersCount > 0) {
          const camYaw = s.cam?.yaw ?? 0, camPitch = s.cam?.pitch ?? 0, camZ = s.cam?.z ?? -3;
          for (let i = 0; i < layersCount; i++) {
            const depthK = 0.35 + i * 0.45;
            const px = x + cos(angle) * length * (0.22 + i * 0.18)
              + parallax * (camYaw * w * 0.18 * depthK + w * 0.04 * sin(clock * (0.28 + i * 0.11) + i * 2.1));
            const py = y + sin(angle) * length * (0.22 + i * 0.18)
              + parallax * (camPitch * h * 0.14 * depthK + (camZ + 3) * h * 0.05 * depthK);
            const rx = d * (0.44 + i * 0.14);
            const ry = d * (0.24 + i * 0.08);
            glow(px, py, rx, ry, i % 2 ? secondary : color, strength * (0.095 - i * 0.016));
          }
        }
      },
      // Content-driven causal light pocket anchored to a narrative subject.
      focalLight({
        x = cx,
        y = cy,
        color = colors[0],
        secondary = colors.at(-1),
        radius = d * 0.48,
        strength = 0.68,
        beamAngle,
      } = {}) {
        hex(color);
        hex(secondary);
        if (![x, y, radius, strength].every(Number.isFinite) || radius <= 0 || strength < 0)
          throw Error("invalid focalLight");
        (s._emitters ??= []).push({ x, y, color, intensity: strength, radius });
        glow(x, y, radius * 1.15, radius * 0.85, secondary, strength * 0.24);
        glow(x, y, radius * 0.62, radius * 0.52, color, strength * 0.46);
        glow(x, y, radius * 0.22, radius * 0.18, "#f5f9ff", strength * 0.22);
        if (beamAngle != null && Number.isFinite(beamAngle)) {
          s.volumetricBeam({
            x: x - cos(beamAngle) * radius * 0.9,
            y: y - sin(beamAngle) * radius * 0.9,
            angle: beamAngle,
            spread: 0.24,
            length: radius * 2.6,
            color,
            secondary,
            strength: strength * 0.42,
            fogLayers: 1,
          });
        }
      },
      // Self-luminous dark-field oversized display typography that physically
      // illuminates surrounding atmospheric fog and nearby optical glass.
      luminousText({
        key,
        text,
        x,
        y = cy,
        size = d * 0.20,
        align = "center",
        weight = 650,
        spacing = -0.025,
        color = "#F7FAFF",
        glowColor = colors[0],
        intensity = 0.82,
        progress = 1,
        maxWidth = w * 0.86,
        bleed = false,
        lineHeight = 1.06,
      } = {}) {
        hex(color);
        hex(glowColor);
        if (!text || ![size, y, intensity, progress, maxWidth].every(Number.isFinite) || size <= 0)
          throw Error("invalid luminousText");
        const pos = anchor(align);
        const ax = x ?? (align === "center" ? cx : align === "left" ? w * 0.08 : w * 0.92);
        const u = O.velocityCurve ? O.velocityCurve(clamp(progress)) : ease.smooth(clamp(progress));
        if (u <= 0.002) return;
        const lines = String(text).split("\n");
        const em = size;

        own(() => {
          font(em, weight, spacing * em + (1 - u) * em * 0.08);
          const natural = max(...lines.map(measure), 1);
          const factor = min(1, maxWidth / natural);
          const drawW = natural * factor;
          const totalH = lines.length * em * lineHeight * factor;
          const centerX = ax + drawW * (0.5 - pos);

          // Register this luminous text as a physical light emitter in the dark room
          (s._emitters ??= []).push({
            x: centerX, y, color: glowColor, intensity: intensity * u, radius: max(drawW * 0.85, totalH * 1.4),
          });
          // Atmospheric volumetric haze lit by the glowing glyphs
          glow(centerX, y, max(drawW * 0.95, d * 0.36), max(totalH * 1.45, d * 0.28), glowColor, 0.28 * intensity * u);
          glow(centerX, y, max(drawW * 0.58, d * 0.20), max(totalH * 0.72, d * 0.14), glowColor, 0.36 * intensity * u);
          glow(centerX, y + totalH * 0.55, max(drawW * 0.82, d * 0.30), d * 0.06, glowColor, 0.18 * intensity * u);

          if (!bleed) {
            audit(text, ax, y, drawW, totalH, align, false);
            bounds("luminousText", centerX, y, drawW, totalH);
          }
          s.record(key, "title", centerX, y, drawW, totalH, { contentKey: text, luminous: true });

          ctx.textAlign = align;
          ctx.textBaseline = "middle";
          lines.forEach((line, i) => {
            const lu = clamp((u - i * 0.12) / max(0.2, 1 - (lines.length - 1) * 0.12));
            if (lu <= 0.002) return;
            const ly = y + (i - (lines.length - 1) / 2) * em * lineHeight * factor;
            const rise = (1 - lu) * em * 0.38 * factor;
            ctx.save();
            ctx.globalAlpha *= ease.smooth(lu * 2);
            // Masked line rise
            ctx.beginPath();
            ctx.rect(0, ly - em * factor * 0.72, w, em * factor * 1.44);
            ctx.clip();
            scale(ax, ly, factor);
            // Crisp emissive bloom halo + luminous white-hot glyph core
            ctx.shadowColor = glowColor;
            ctx.shadowBlur = em * 0.22 * intensity;
            ctx.fillStyle = glowColor;
            ctx.fillText(line, ax, ly + rise);
            ctx.shadowBlur = em * 0.08 * intensity;
            ctx.shadowColor = color;
            ctx.fillStyle = color;
            ctx.fillText(line, ax, ly + rise);
            ctx.restore();
          });
        }, 1);
      },
      orb(opts) {
        return s.points({ ...opts, shape: "sphere" });
      },
      waveBars(opts) {
        return s.pulse({ ...opts, layout: "wave" });
      },
      pulse({
        relay,
        layout = "wave",
        focus,
        rows = 5,
        yaw,
        depth,
        bleed = false,
        hit,
        value,
        x = cx,
        y = cy,
        w: a = w * 0.86,
        h: b = d * 0.27,
        trailWidth,
        count = layout === "lanes"
          ? 5
          : layout === "tiles"
            ? 8
            : portrait
              ? 33
              : 47,
        colors: stops = colors,
        energy = 0.7,
        height,
      } = {}) {
        stops = checkColors(stops);
        if (
          !["wave", "columns", "tiles", "lanes"].includes(layout) ||
          (trailWidth != null && !(Number.isFinite(trailWidth) && trailWidth > 0)) ||
          !Number.isInteger(rows) ||
          rows < 1 ||
          rows > 64
        )
          throw Error("invalid pulse layout or rows");
        if (relay) return O.relay(s,relay);
        height = value ?? height;
        if (!bleed) bounds("pulse", x, y, a, b);
        s.record(null,"pulse",x,y,a,b,{contentKey:layout});
        if (!Number.isInteger(count) || count < 2 || count > 512)
          throw RangeError("bar count");
        if (layout !== "wave") {
          if (layout === "lanes" && register) {
            let at = hit;
            if (height && at == null) {
              for (let i = 0; i < count; i++) {
                const u = (i + 0.5) / count;
                let lo = 0,
                  hi = register.duration;
                if (height(i, u, hi) < 1 || height(i, u, 0) >= 1) continue;
                for (let k = 0; k < 20; k++) {
                  const m = (lo + hi) / 2;
                  if (height(i, u, m) >= 1) hi = m;
                  else lo = m;
                }
                at = Math.min(at ?? Infinity, hi);
              }
            }
            if (Number.isFinite(at))
              register(at, { x: x / w, y: y / h, strength: 0.6 });
          }
          return s.volumePulse({
                  trailWidth,
            x,
            y,
            a,
            b,
            rows,
            count,
            height,
            focus,
            stops,
            yaw,
            depth,
            hit,
          });
        }
        const gap = a / count,
          bar = min(gap * 0.48, b);
        const g = gradient(x - a / 2, y, x + a / 2, y, stops);
        glow(x - a * 0.22, y, a * 0.51, b * 0.97, stops[0], 0.13);
        glow(x + a * 0.22, y, a * 0.51, b * 0.97, stops.at(-1), 0.13);
        for (let i = 0; i < count; i++) {
          const u = (i + 0.5) / count,
            dist = abs(u * 2 - 1);
          const amplitude = O.envelope(
            (time) =>
              height
                ? height(i, u, time)
                : (typeof energy === "function" ? energy(time) : energy) *
                  (1 - dist ** 2) *
                  (0.61 +
                    0.22 * sin(u * 15 - time * 6) +
                    0.17 * cos(u * 42 + time * 8)),
            t,
          );
          if (!Number.isFinite(amplitude)) throw Error("invalid bar height");
          const bh = lerp(bar, b, clamp(amplitude));
          own(
            () =>
              rect(
                x + a * (u - 0.5),
                y,
                bar,
                bh,
                bar / 2,
                i === focus ? white : g,
                "#ffffff36",
              ),
            1 - 0.74 * dist ** 5,
          );
        }
      },
      kineticText({
        key, timing,
        bleed = false,
        text,
        align = "center",
        x = align === "center" ? cx : align === "left" ? w * 0.08 : w * 0.92,
        y = cy,
        size = d * 0.137,
        w: a = w * 0.86,
        color = white,
        weight = 600,
        progress = 1,
        zoom = portrait ? 1.45 : 2.8,
        spacing = 0,
        blur = d * 0.024,
      }) {
        hex(color);
        if (
          ![zoom, size, a, progress, blur].every(Number.isFinite) ||
          zoom <= 0 ||
          size <= 0 ||
          a <= 0 ||
          blur < 0
        )
          throw Error("invalid kineticText");
        const u = ease.smooth(progress);

        fx.blur = max(fx.blur ?? 0, blur * (1 - u));
        own(() => {
          font(size, weight, spacing + size * 0.115 * (1 - u));
          const lines = text.split("\n");
          const natural = max(...lines.map(measure)),
            factor = min(1, a / natural);
          if (factor < 0.7) warn("text-shrunk", text);
          const width = natural * factor,
            height = size * 1.2 * lines.length * factor,
            pos = anchor(align);
          // Limit the entrance zoom without masking an unsafe resting pose.
          const limit = min(
            (availableWidth(x, pos) - 0.005 * d) / width,
            (2 * min(y - safe.top, safe.bottom - y) - 0.005 * d) / height,
          );
          const k = O.lnLerp(bleed ? zoom : min(zoom, max(1, limit)), 1, u);
          audit(text, x, y, width * k, height * k, align, bleed);
          if (!bleed)
            bounds(
              "kineticText",
              x + width * k * (0.5 - pos),
              y,
              width * k,
              height * k,
            );
          ctx.textAlign = align;
          scale(x, y, k * factor);
          s.record(key,"title", x + natural*(.5-pos),y,natural,size*1.2*lines.length,{contentKey:text});
          ctx.fillStyle = color;
          if (timing) return typeLine(timing,text,x-natural*pos,y,size,a/factor,color);
          lines.forEach((line, i) =>
            ctx.fillText(
              line,
              x,
              y + (i - (lines.length - 1) / 2) * size * 1.2,
            ),
          );
        });
      },
      caption({
        text,
        align = "center",
        x = align === "center" ? cx : align === "left" ? w * 0.08 : w * 0.92,
        y = cy,
        w: a = span,
        size = d * 0.045,
        color = white,
        dim = 0.24,
        progress = 1,
        dot: marker = false,
        prefix = "",
        start,
        interval = 0.19,
      }) {
        hex(color);
        if (marker && marker !== true) hex(marker);
        if (
          ![size, a, interval, dim].every(Number.isFinite) ||
          size <= 0 ||
          a <= 0 ||
          interval < 0 ||
          dim < 0 ||
          dim > 1 ||
          !(Array.isArray(progress)
            ? progress.every(Number.isFinite)
            : Number.isFinite(progress))
        )
          throw Error("invalid caption parameters");
        font(size);
        const lead =
          (marker ? size * 0.89 : 0) +
          (prefix ? measure(prefix) + size * 0.45 : 0);
        const pos = anchor(align);
        const available = availableWidth(x, pos);
        if (available > lead + size) a = min(a, available - d * 0.005);
        const lines = O.wrap(text, a - lead, measure);
        const tokens = lines.map((line) =>
          Array.from(words.segment(line), (s) => s.segment),
        );
        const count = tokens.flat().filter((x) => x.trim()).length;
        let index = 0;
        const widest = max(...lines.map(measure)) + lead;
        if (widest > a + 0.1) issues?.add("caption too narrow");
        s.record(null,"caption", x+widest*(.5-pos),y,widest,lines.length*size*1.42,{contentKey:text});
        audit(text, x, y, widest, lines.length * size * 1.42, align);
        bounds(
          "caption",
          x + widest * (0.5 - pos),
          y,
          widest,
          lines.length * size * 1.42,
        );
        lines.forEach((line, j) => {
          let pen = x - (measure(line) + (j ? 0 : lead)) * pos;
          const base = y + (j - (lines.length - 1) / 2) * size * 1.42;
          if (!j && marker) {
            const fill = marker === true ? colors[0] : marker;
            glow(pen + 0.26 * size, base, size, size, fill, 0.76);
            dot(pen + 0.26 * size, base, size * 0.155, fill);
            pen += 0.89 * size;
          }
          if (!j && prefix) {
            ctx.fillStyle = colors[0];
            ctx.fillText(prefix, pen + measure(prefix) / 2, base);
            pen += measure(prefix) + size * 0.45;
          }

          for (const part of tokens[j]) {
            const width = measure(part),
              mid = pen + width / 2;
            if (part.trim()) {
              const at = Array.isArray(progress)
                ? (progress[index] ?? Infinity)
                : start == null
                  ? null
                  : start + interval * index;
              const u =
                at == null
                  ? ease.smooth(clamp(progress) * count - index)
                  : ease.smooth((t - at) / 0.13);
              own(
                () => {
                  scale(mid, base, 0.972 + 0.028 * u + 0.014 * sin(PI * u));
                  ctx.fillStyle = color;
                  ctx.fillText(part, mid, base);
                },
                dim + (1 - dim) * u,
              );
              index++;
            }
            pen += width;
          }
        });
      },
      pillButton({
        key, bevel, sparkle,
        bleed = false,
        compression = 0.126,
        text = "",
        x = cx,
        y = cy,
        w: a = min(w * 0.62, d * 0.49),
        h: b = d * 0.128,
        size = b * 0.39,
        colors: stops = colors,
        hit = Infinity,
      }) {
        stops = checkColors(stops);
        const age = t - hit,
          // A macro bevel covers more of a short frame. Give its light more time.
          lightSpan = bevel ? .15+.05*ease.smooth((d/h-.75)/.25) : .15,
          push = ease.smooth((age + lightSpan/2) / lightSpan),
          tap = O.press(age);
        if (Number.isFinite(hit)) register?.(hit, { x: x / w, y: y / h });
        if (!bleed) bounds("pillButton", x, y, a, b);
        own(() => {
          scale(x, y, 1 - 0.05 * tap, 1 - compression * tap);
          s.record(key,"button",x,y,a,b,{contentKey:text || key || "pill"});
          glow(x, y, a * 0.79, b * 1.87, stops[0], 0.18 + push * 0.26);
          rect(
            x,
            y,
            a,
            b,
            b / 2,
            "#0c1426d9",
            gradient(x - a / 2, y, x + a / 2, y, stops),
          );
          own(() => rect(x, y, a, b, b / 2, white), push);
          if (bevel) {
            const left = x - a/2;
            // The polished bevel follows the physical compression of the capsule.
            ctx.save();
            ctx.beginPath();
            ctx.roundRect(left,y-b/2,a,b,b/2);
            ctx.clip();
            const edge = ctx.createLinearGradient(left,y-b/2,min(w,x+a/2),y+b/2);
            [stops[0],white,stops[0],stops.at(-1),bevel.accent ?? stops.at(-1)].forEach((color,i) => edge.addColorStop(i/4,color));
            ctx.strokeStyle = edge;
            ctx.shadowColor = stops[0];
            ctx.lineWidth = .0472*b;
            for (const blur of [.08,.03,.01]) {
              ctx.shadowBlur = blur*b/.36;
              ctx.stroke();
            }
            ctx.shadowBlur = 0;
            const glass = ctx.createLinearGradient(0,y-b/2,0,y+b/2);
            ["#D9FFFF65","#62DFFF11","#371B870A","#A076FF66"].forEach((v,i) => glass.addColorStop(i/3,v));
            ctx.fillStyle = glass;
            ctx.fillRect(left,y-b/2,a,b);
            ctx.restore();
          }
          if (sparkle) {
            const starX = sparkle.x ?? x - a*.24, size = sparkle.size ?? b*.17;
            ctx.save();
            ctx.translate(starX,y);
            ctx.rotate(.23*tap);
            ctx.fillStyle = sparkle.color ?? (push < .5 ? white : "#101833");
            ctx.beginPath();
            ctx.moveTo(0,-size);
            for (let i=0; i<4; i++) {
              ctx.quadraticCurveTo(.075*size,-.075*size,size,0);
              ctx.rotate(Math.PI/2);
            }
            ctx.fill();
            ctx.restore();
          }
          ctx.shadowColor = "#050810aa";
          ctx.shadowBlur = sin(PI * push) * size * 0.082;
          const ink = 255 - 236 * push;
          if (text)
            label(
              text,
              x,
              y,
              size,
              "rgb(" + ink + "," + ink + "," + ink + ")",
              a * 0.82,
              600,
            );
        });
        return { x, y, w: a, h: b, tip: { x: x + a * 0.39, y: y + b * 0.15 } };
      },
      promptBox({
        x = cx,
        y = cy,
        w: a = span,
        h: b = d * 0.41,
        colors: stops = colors,
        size = min(a * 0.046, b * 0.115),
        title = "",
        text = "",
        placeholder = "", timing,
        progress = 1,
        aux = "",
        cta = "→",
        hit = Infinity,
      } = {}) {
        stops = checkColors(stops);
        if (Number.isFinite(hit))
          register?.(hit, { x: (x + a * 0.3) / w, y: (y + b * 0.278) / h });
        bounds("promptBox", x, y, a, b);
        s.record(null,"prompt",x,y,a,b,{contentKey:title});
        const pad = a * 0.058,
          left = x - a / 2 + pad,
          top = y - b / 2;
        let button = { x: x + a * 0.5 - pad - a * 0.143, y: y + b * 0.278 };
        own(() => {
          glow(x, y, a * 0.78, b * 1.05, stops[1], 0.24);
          glass(x, y, a, b, b * 0.092, stops);
          font(size * 0.75, 600);
          ctx.textAlign = "left";
          ctx.fillStyle = stops[0];
          fit(title, left, top + b * 0.158, size * 0.75, a - 2 * pad);
          const typing = text && (timing || progress > 0 || !placeholder);
          const content = typing ? text : placeholder;
          let actual = size,
            lines;
          for (let j = 0; j < 10; j++) {
            font(actual);
            lines = O.wrap(content, a - pad * 2, measure);
            if (lines.length * actual * 1.32 <= b * 0.4) break;
            actual *= 0.91;
          }
          if (lines.length * actual * 1.32 > b * 0.4)
            issues?.add("prompt overflow");
          if (actual < size * 0.7) warn("text-shrunk", content);
          font(actual);
          if (timing) typeLine(timing,text,left,top+b*.31+actual*.5,actual,a-2*pad,white);
          else {
          const letters = lines.map(split);
          let remaining = clamp(progress) * letters.flat().length;
          ctx.textAlign = "left";
          ctx.fillStyle = typing ? white : "#9ba8be";
          letters.forEach((line, i) => {
            const part = typing
              ? line.slice(0, Math.floor(remaining)).join("")
              : line.join("");
            const row = top + b * 0.31 + actual * (0.5 + 1.32 * i);
            audit(part, left, row, measure(part), actual, "left");
            ctx.fillText(part, left, row);
            if (typing && remaining >= 0 && remaining < line.length) {
              const next = line[Math.floor(remaining)],
                frac = remaining % 1;
              const pen = left + measure(part);
              own(() => ctx.fillText(next, pen, row), frac);
              rect(
                pen + measure(next) * frac + actual * 0.06,
                row,
                actual * 0.045,
                actual,
                0.5,
                stops[0],
              );
            }
            remaining -= line.length;
          });
          }
          if (aux) {
            rect(
              left + a * 0.151,
              button.y,
              a * 0.302,
              b * 0.163,
              b * 0.082,
              "#ffffff0b",
              "#ffffff38",
            );
            label(
              aux,
              left + a * 0.151,
              button.y,
              size * 0.68,
              "#cdd6ed",
              a * 0.258,
            );
          }
          button = s.pillButton({
            ...button,
            text: cta,
            w: a * 0.286,
            h: b * 0.174,
            size: size * 0.72,
            hit,
            colors: stops,
          });
        });
        return button;
      },
      wheelList({
        items,
        index = 0,
        x = cx,
        y = cy,
        w: a = span,
        h: b = min(d * 0.145, a * 0.194),
        size = b * 0.29,
        colors: stops = colors,
        style = "card",
        renderItem,
      }) {
        stops = checkColors(stops);
        if (
          !["card", "list"].includes(style) ||
          !items.length ||
          !Number.isFinite(index)
        )
          throw Error("invalid wheel");
        bounds("wheelList", x, y, a, b);
        s.record(null,"wheel",x,y,a,b,{contentKey:style});
        items.forEach((item, i) => {
          const offset = i - index,
            dist = abs(offset),
            focus = expFocus(dist),
            row = y + offset * b * 1.19;
          const alpha =
            (0.29 + 0.71 * focus) * (1 - ease.smooth((dist - 1) / 1.27));
          own(() => {
            const k = 0.87 + 0.13 * focus;
            scale(x, row, k);
            if (dist > 0.09)
              ctx.filter = "blur(" + (1 - focus) * b * 0.018 + "px)";
            if (renderItem) {
              renderItem(item, {
                ctx,
                x,
                y: row,
                w: a,
                h: b,
                i,
                focus,
                offset,
                colors: stops,
              });
              return;
            }
            const name = typeof item === "string" ? item : item.title;
            const sub = item.subtitle;
            if (style === "card") {
              glass(x, row, a, b, b * 0.19, stops);
              own(() => rect(x, row, a, b, b * 0.19, white), focus);
            }
            const v = 245 - 220 * ease.smooth((focus - 0.28) / 0.29);
            const tone =
              style === "card"
                ? "rgb(" + v + "," + v + "," + (v + 8) + ")"
                : white;
            label(
              name,
              x,
              row - (sub ? b * 0.126 : 0),
              size,
              tone,
              a * 0.77,
              600,
            );
            if (sub)
              label(sub, x, row + b * 0.196, size * 0.63, tone, a * 0.83);
            if (style === "card")
              dot(x - a * 0.425, row, b * 0.051, stops[i % stops.length]);
          }, alpha);
        });
      },
      cursor({
        key, host, path,
        size = d * 0.081,
        colors: stops = colors,
        hit = Infinity,
      }) {
        stops = checkColors(stops);
        const [x,y] = O.pointer(t,path);
        s.record(key,"pointer",x,y,size,size,{host:host ?? "stage",alpha:ease.smooth((t-path[0][0])/.14)});
        O.drawCursor(ctx, { path, size, colors: stops, t, hit });
      },
      wash({ p, direction, color = colors[0] }) {
        hex(color);
        const horizontal = direction === "left" || direction === "right";
        const u = direction === "up" || direction === "left" ? 1 - p : p;
        const power = sin(PI * p) ** 2;
        const pos = lerp(-1, 2, u);
        glow(
          horizontal ? pos * w : cx,
          horizontal ? cy : pos * h,
          w * 1.3,
          h * 1.3,
          color,
          power,
        );
        own(() => rect(cx, cy, w, h, 0, color), power ** 3);
        glow(cx, cy, w, h, white, power ** 6 * 0.55);
      },
    };
    O.volume(s, { asset, glow, own, glyphMask, bounds, checkColors, issues });
    return s;
  };
  const expFocus = (dist) => Math.exp(-3.15 * dist * dist);
  O.mount = ({
    scenes,
    ratio = "16:9",
    colors = palette,
    background = "#050810",
    aurora = {},
    dust = {},
    bloom = {},
    defocus = {},
    finish = {},
    gain = 0.8,
    images: sources = {},
    sheetTimes,
    bgm, bpm, peakCuts = [], bridges = [], sfxEvents = [], seed = 47, shutter = {},
    manual = false, loop = false,
  } = {}) => {
    const query = new URLSearchParams(location.search);
    const finishOff = query.get("finish") === "off" || finish === false;
    const finishCfg = finishOff
      ? { enabled: false, grain: 0, dither: 0, vignette: 0 }
      : {
          enabled: true,
          grain: 0.018,
          dither: 1.0,
          vignette: 0.14,
          ...(typeof finish === "object" && finish ? finish : {}),
        };
    if (!Array.isArray(scenes) || !scenes.length)
      throw Error("expected scenes");
    ratio = query.get("ratio") || ratio;
    loop ||= query.has("loop");
    if (!Object.hasOwn(O.ratios, ratio)) throw Error("invalid ratio: " + ratio);
    const [w, h] = O.ratios[ratio];
    hex(background);
    checkColors(colors);
    for (const scene of scenes) {
      hex(scene.background ?? background);
      checkColors(scene.colors ?? colors);
    }
    let images;
    const ready = Promise.all([
      O.loadImages(sources),
      document.fonts.ready,
    ]).then(([result]) => {
      images = result;
      for (const sh of shots) {
        const register = Object.assign((at, opts) => impact(sh, at, opts), {
          duration: sh.duration,
        });
        for (const u of [0.2, 0.5, 0.85]) {
          const t = u * sh.duration,
            stage = O.stage(ctx, {
              t,
              images,
              register,
              colors: sh.colors ?? colors,
              cam: O.rig(sh, t, Math.min(w, h)),
            });
          ctx.save();
          stage.at = sh.start + t;
          stage.fps = fps;
          sh.draw(stage, t, u);
          ctx.restore();
        }
      }
      ctx.reset();
    });
    const fps = Number(query.get("fps") || 60);
    if (!Number.isInteger(fps) || fps < 1) throw Error("invalid fps");
    const canvas = document.querySelector("canvas");
    canvas.width = w;
    canvas.height = h;
    const source = Object.assign(document.createElement("canvas"), {
      width: w,
      height: h,
    });
    const ctx = source.getContext("2d", {
      alpha: false,
      willReadFrequently: true,
    });
    const wipe = document.createElement("canvas");
    wipe.width=w;
    wipe.height=h;
    const overlay=wipe.getContext("2d",{willReadFrequently:true});
    const expose = O.shutter(source, O.lens(canvas), fps);
    O.prewarm([...colors, "#F4FBFF", "#f5f7ff"]);
    const { tl, samples, shots, impact, shock } =
      O.sequence(scenes, w, h, gain, fps);
    const active = (t) => shots.findLast((s) => s.start <= t) ?? shots[0];
    const frames = Math.round(tl.duration*fps);
    const beats = shots.flatMap((sh,i) => [
      ...(i ? [{id:"scene/"+i,at:sh.start,kind:sh.type,
        pre:sh.pre*fps,post:(sh.length-sh.pre)*fps}] : []),
      ...(sh.cuts ?? []).map((at,j)=>({id:"internal/"+i+"/"+j,at:sh.start+at,kind:"accent"})),
    ]);
    for (const beat of beats)
      if (!bridges.some(b=>Math.abs((b.atFrame ?? b.at*fps)-beat.at*fps)<1e-6)) bridges = [...bridges,beat];
    for (const peak of peakCuts) {
      const key = peak.hero ?? active(peak.at).hero;
      if (!key) throw Error("peakCut requires a named hero");
      bridges = bridges.map(b=>Math.abs((b.atFrame ?? b.at*fps)-peak.at*fps)<1e-6 ?
        {...b,peakKey:key} : b);
      if (!bridges.some(b=>b.peakKey===key && Math.abs((b.atFrame ?? b.at*fps)-peak.at*fps)<1e-6))
        bridges.push({id:"peak/"+key,at:peak.at,peakKey:key,key});
    }
    const plan = O.continuity.compile({fps,frames,loop,seed,bridges});
    function draw(time, issues) {
      const n = Math.round(time*fps), activeBridges = plan.activeAt(time);
      const trace = {n,pts:time,bridgeIds:activeBridges.map(b=>b.id),objects:[],types:[],maskStats:[]};
      const d = min(w,h);
      function optics(scene) {
        const { strength = 0.22, threshold = 0.38 } = {
          ...bloom,
          ...scene.bloom,
        };
        const {
          radius = 0,
          edge = 0,
          vertical = 0,
          bokeh = 0,
        } = { ...defocus, ...scene.defocus };
        if (
          ![strength, threshold, radius, edge, vertical, bokeh].every(
            (v) => Number.isFinite(v) && v >= 0,
          ) ||
          threshold >= 1
        )
          throw Error("invalid optics");
        return {
          gain: strength,
          threshold,
          blur: (radius * min(w, h)) / 1080,
          bokeh,
          peripheral: edge,
          vertical,
        };
      }
      let dominant = -1;
      function paint(pose, middle, opacity, tap) {
        const { scene, t, at, slide } = pose;
        const fx = optics(scene),
          hit = shock(at,true);
        fx.gain *= hit.gain;
        fx.aberration = hit.aberration;
        fx.invert = pose.invert ?? 0;
        fx.rays = scene.rays?.strength ?? 0;
        fx.lightX = scene.rays?.x ?? 0.5;
        fx.lightY = scene.rays?.y ?? 0.5;
        if (slide) {
          const prev = optics(slide.prev.scene);
          for (const key of Object.keys(prev))
            fx[key] = O.lerp(prev[key], fx[key], slide.p);
        }
        fx.blur += (pose.blur ?? 0) * min(w, h);
        const s = O.stage(ctx, {
          cam: O.rig(scene, t, min(w, h), hit),
          background: scene.background ?? background,
          light: scene.tone === "light",
          images,
          t,
          colors: scene.colors ?? colors,
          fx,
          issues:middle ? issues : null,
        });
        function view(frame, dx, dy, mask) {
          const sh = frame.scene;
          const stage =
            sh === scene
              ? s
              : O.stage(ctx, {
                  images,
                  t: frame.t,
                  cam: O.rig(sh, frame.t, min(w, h), hit),
                  colors: sh.colors ?? colors,
                  fx,
                  issues:middle ? issues : null,
                });
          ctx.save();
          ctx.translate(dx, dy);
          ctx.beginPath();
          ctx.rect(0, 0, w, h);
          ctx.clip();
          ctx.fillStyle = stage.light
            ? "#EAF6FF"
            : pose.invert > 0.99
              ? "#150900"
              : (sh.background ?? background);
          ctx.fillRect(0, 0, w, h);
          const air = sh.aurora ?? aurora,
            particles = sh.dust ?? dust;
          ctx.translate(hit.x, hit.y);
          if (air && !stage.light)
            stage.aurora({
              clock: at, ...air,
              strength: (air.strength ?? 0.73) * hit.air,
            });
          if (particles) stage.dust(at, particles);
          const zoom = frame.zoom ?? 1;
          ctx.translate(w / 2, h / 2);
          ctx.scale(zoom, zoom);
          ctx.translate(-w / 2, -h / 2);
          const origin = ctx.getTransform().inverse();
          stage.localTransform = () =>
            stage.ctx === ctx
              ? origin.multiply(ctx.getTransform())
              : stage.ctx.getTransform();
          stage.at = at;
          stage.fps = fps;
          stage.sceneId = sh.type==="continuous" ? "world" : String(sh.start);
          stage.trace = middle ? trace : {objects:[],types:[],maskStats:[]};
          stage.opacity = opacity;
          stage.mask = mask;
          const world = typeof sh.world === "function" ? sh.world(frame.t, at) : sh.world ?? "world";
          tap.world = tap.world == null || tap.world === world ? world : "mixed";
          tap.visibleContent.stage = "canvas";
          if (middle) {
            if (!trace.camera) {
              const corners = [[0,0],[w,0],[w,h],[0,h]], center = [w/2,h/2];
              trace.objects.push({key:"stage",role:"background",contentKey:"canvas",
                center,corners,clip:[0,0,w,h],w,h,alpha:1,visible:1,z:0});
              trace.camera = [...corners,center].map(([x,y])=>[x+hit.x,y+hit.y]);
            }
            const {cx,cy,f,z,yaw,pitch,roll,focus,aperture} = stage.cam;
            (trace.rigs ??= []).push({id:sh.start,z,yaw,pitch,roll,focus,aperture,dx,dy,zoom});
            // Follow the dominant view during a blend. Report screen pixels,
            // magnification per short edge and degrees, as used by the audit.
            const weight = opacity * (slide ? (mask.incoming ? slide.p : 1-slide.p) : 1);
            if (weight > dominant) {
              dominant = weight;
              trace.cameraPose = {x:cx+dx+hit.x,y:cy+dy+hit.y,zoom:zoom*f/(-z*d),
                yaw:yaw*180/PI,pitch:pitch*180/PI,roll:roll*180/PI};
            }
          }
          const objects = stage.trace.objects, first = objects.length;
          sh.draw(stage, frame.t, O.clamp(frame.t / sh.duration));
          for (let i=first;i<objects.length;i++) {
            const o = objects[i];
            if (o.visible > .05) tap.visibleContent[o.key] = o.contentKey;
          }
          ctx.globalCompositeOperation = "lighter";
          for (const ring of hit.rings) {
            ctx.strokeStyle = stage.colors[0];
            ctx.globalAlpha = ring.alpha;
            ctx.lineWidth = 0.08 * stage.d;
            ctx.beginPath();
            ctx.arc(ring.x, ring.y, ring.r, 0, 2 * PI);
            ctx.stroke();
          }
          ctx.restore();
        }
        if (slide) {
          ctx.fillStyle=background;
          ctx.fillRect(0,0,w,h);
          const [dx, dy] = {
            up: [0, h],
            down: [0, -h],
            left: [w, 0],
            right: [-w, 0],
          }[slide.direction];
          const axis = dx ? 0 : 1, sign = -Math.sign(dx || dy);
          const dist = abs(dx || dy), b = d*.045, u = slide.p;
          const front = (dist+2*b)*u - b - (sign<0 ? dist : 0);
          const mask={axis,front,sign};
          const pos = front*sign, x = axis ? 0 : pos, y = axis ? pos : 0;
          // Parallax behind a feathered leading edge. No dual readable titles.
          const drift = .16*d;
          const offset = q=>[axis ? 0 : q*sign*drift, axis ? q*sign*drift : 0];
          view(pose,...offset(u-1),{...mask,incoming:true});
          overlay.save();
          overlay.globalCompositeOperation="copy";
          overlay.drawImage(source,0,0);
          overlay.globalCompositeOperation="destination-in";
          const [a,c]=offset(b/drift);
          const edge=overlay.createLinearGradient(x-a,y-c,x+a,y+c);
          edge.addColorStop(0,"white");
          edge.addColorStop(1,"transparent");
          overlay.fillStyle=edge;
          overlay.fillRect(0,0,w,h);
          overlay.restore();
          view(slide.prev,...offset(u),mask);
          ctx.drawImage(wipe,0,0);
          if (middle) trace.maskStats.push({key:"slide/"+scene.start,front,perPixel:true});
        } else view(pose, 0, 0);
        if (pose.shade) {
          ctx.save();
          ctx.fillStyle = scene.background ?? background;
          ctx.globalAlpha = pose.shade;
          ctx.fillRect(0, 0, w, h);
          ctx.restore();
        }
        if (pose.wash) s.wash(pose.wash);
        return fx;
      }
      const moving = activeBridges.filter(b=>b.kind !== "identity");
      const high = moving.some(b=>Math.abs(b.atFrame-time*fps)<=3.5);
      const taps = Math.max(shutter.taps ?? 3, high ? 5 : 3,
        ...moving.map(b=>b.shutter?.taps ?? 3));
      const angle = moving.find(b=>b.shutter)?.shutter.angle ?? shutter.angle ?? 180;
      const track = shutter.track && (at=>{
        const scene=active(at), t=at-scene.start;
        return shutter.track({w,h,d,at,t,cam:O.rig(scene,t,d,shock(at,true))});
      });
      trace.taps = expose({t:time,taps,angle,track,shutter:plan.shutter},samples,paint,{
        frameIndex: n,
        grainAmount: finishCfg.grain,
        ditherAmount: finishCfg.dither,
        vignetteAmount: finishCfg.vignette,
        finishEnabled: finishCfg.enabled ? 1 : 0,
      });
      trace.world = trace.taps.find(tap=>tap.dt===0).world;
      window.frameTrace = trace;
      const peak = peakCuts.find(p=>Math.abs(time-p.at)<.3);
      const target = peak && trace.objects.find(o=>o.key===(peak.hero ?? active(peak.at).hero));
      return target?.center.map(v=>v/d);
    }
    const beatPlan = shots.map(({ start: t, kind }) => ({ t, kind }));
    // Local arrangement cues follow shot edits without changing visual beat lengths.
    const musicBeats = shots.flatMap(({ start, duration, music = [], accent }, i) => [
      accent ? { ...beatPlan[i], accent: start } : beatPlan[i],
      ...music.map(([at, kind]) => {
        if (!Number.isFinite(at) || at <= 0 || at >= duration || !["groove","hold","breath","burst"].includes(kind))
          throw Error("invalid music cue at " + start);
        return { t: start + at, kind };
      }),
    ]);
    const assetsReady = ready;
    Object.assign(window, {
      draw,
      auroraFinish: finishCfg,
      bridgePlan: { quantized: plan.quantized, bridges: plan.bridges },
      peakTimes: peakCuts.map(p => p.at),
      imagesReady: assetsReady,
      beatPlan,
      loop,
      assetsReady,
      lightAt: (t) =>
        active(t).tone === "light" ||
        (active(t).type === "flash" && t - active(t).start < active(t).length),
      scaleTrack: (t) => {
        const sh = active(t),
          cam = O.rig(sh, t - sh.start, min(w, h), shock(t,true));
        return cam.f / -cam.z;
      },
      duration: tl.duration,
      exportAudioPlan: () => ({ ...tl.exportAudioPlan(), timbre: "aurora", sfxEvents, seed, bgm, bpm, loop, beatPlan: musicBeats }),
      sheetTimes,
      auditTimeline: (rate) =>
        shots
          .filter((s) => s.length && s.length * rate <= 1)
          .map((s) => "short transition at " + s.start),
    });
    if (!manual && !query.has("render"))
      assetsReady.then(() => {
        const start = performance.now();
        requestAnimationFrame(function tick(now) {
          draw(((now - start) / 1000) % tl.duration);
          requestAnimationFrame(tick);
        });
      });
    return { ready: assetsReady, duration: tl.duration };
  };
})();
