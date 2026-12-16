(() => {
  const O = OilVideo,
    { sin, cos, PI, abs, min, max, exp } = Math,
    rad = PI / 180;
  const hash = (i) => {
    const a = sin(i * 77.123) * 43758.5453;
    return a - Math.floor(a);
  };
  const surface = (width, height) => Object.assign(document.createElement("canvas"), { width, height });
  const scratchPool = new Map();
  function acquireSurface(width, height, readback = false) {
    const k = width + "x" + height + (readback ? ":r" : "");
    const list = scratchPool.get(k);
    const entry = list?.pop();
    if (entry) {
      entry.ctx.reset();
      return entry;
    }
    const canvas = surface(width, height);
    const ctx = canvas.getContext("2d", readback ? { willReadFrequently: true } : undefined);
    return { canvas, ctx, key: k };
  }
  function releaseSurface(entry) {
    let list = scratchPool.get(entry.key);
    if (!list) {
      if (scratchPool.size >= 16) scratchPool.clear();
      scratchPool.set(entry.key, list = []);
    }
    if (list.length < 8) list.push(entry);
  }
  const slotPool = new Map();
  function getSlotEntry(cacheKey, width, height, readback = false) {
    const id = cacheKey + ":" + width + "x" + height + (readback ? ":r" : "");
    let entry = slotPool.get(id);
    if (!entry) {
      if (slotPool.size >= 32) slotPool.clear();
      const img = surface(width, height);
      const ctx = img.getContext("2d", readback ? { willReadFrequently: true } : undefined);
      const levelCache = [img, null, null];
      const levelDirty = [false, true, true];
      img.levels = [img];
      for (const i of [1, 2]) {
        Object.defineProperty(img.levels, i, {
          get() {
            if (levelDirty[i] || !levelCache[i]) {
              const lw = Math.max(1, Math.ceil(entry.logicalW / 3));
              const lh = Math.max(1, Math.ceil(entry.logicalH / 3));
              if (!levelCache[i] || levelCache[i].width !== lw || levelCache[i].height !== lh) {
                levelCache[i] = surface(lw, lh);
              }
              const c = levelCache[i].getContext("2d", readback ? { willReadFrequently: true } : undefined);
              c.reset();
              c.filter = "blur(" + ((i === 1 ? 6 : 14) * levelCache[i].height) / 1080 + "px)";
              c.drawImage(img, 0, 0, levelCache[i].width, levelCache[i].height);
              levelDirty[i] = false;
            }
            return levelCache[i];
          },
        });
      }
      entry = { img, ctx, levelDirty, logicalW: 0, logicalH: 0 };
      slotPool.set(id, entry);
    } else {
      entry.ctx.reset();
      entry.levelDirty[1] = true;
      entry.levelDirty[2] = true;
    }
    return entry;
  }
  const disks = new Map();
  function sprites(color) {
    if (disks.has(color)) return disks.get(color);
    const set = Array.from({ length: 8 }, (_, i) => {
      const size = 8 * (i + 1),
        c = surface(size, size),
        ctx = c.getContext("2d", { willReadFrequently: true }),
        r = size / 2;
      const g = ctx.createRadialGradient(r, r, 0, r, r, r);
      g.addColorStop(0, color + "dd");
      g.addColorStop(0.8, color + "ff");
      g.addColorStop(1, color + "00");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);
      return c;
    });
    disks.set(color, set);
    return set;
  }
  O.prewarm = (colors) => colors.forEach(sprites);
  O.rig = (scene, t, d, hit = {}) => {
    const keys = scene.camera ?? [];
    t += scene.cameraOffset ?? 0;
    const read = (field, base) => {
      const values = keys.filter((k) => k[field] != null).flatMap((k) => [k.t, k[field]]);
      return values.length ? O.track(t, values) : base;
    };
    const z = read("z", scene.still ? -3 : min(-0.3, -3 + 0.12 * t)) + (hit.z ?? 0),
      f = 1.35 * d,
      focus = read("focus", -z),
      aperture = read("aperture", 0.65),
      yaw = read("yaw", 0) * rad,
      pitch = read("pitch", 0) * rad,
      roll = (read("roll", 0) + (hit.roll ?? 0)) * rad;
    const c = cos(yaw),
      s = sin(yaw),
      a = cos(pitch),
      b = sin(pitch),
      r = cos(roll),
      q = sin(roll);
    // Orbit about the target. Camera position in world space is R^-1 (0,0,z).
    function project([x, y, v], normal, cx = this.cx, cy = this.cy) {
      const X = x * c + v * s,
        D = v * c - x * s,
        Y = y * a - D * b,
        Z = D * a + y * b - z;
      if (Z <= 0.05) return null;
      const k = f / Z;
      return {
        sx: cx + (X * r - Y * q) * k,
        sy: cy + (X * q + Y * r) * k,
        Z,
        k,
        coc: aperture * f * abs(1 / Z - 1 / focus) * 0.012,
        fog: exp(-0.42 * max(0, Z - focus)),
        rim: normal?.length ? 0.35 + 0.65 * max(0, -normal[0] * 0.8 - normal[1] * 0.6) : 1,
      };
    }
    return { project, z, f, focus, aperture, yaw, pitch, roll };
  };
  // One orbit-independent image plane for the screen, its focus and its seeds.
  O.screenPlane = ({x,y,w,h,yaw=0,roll=0,pitch=0,f}) => {
    const a=yaw*rad, b=pitch*rad, r=roll*rad;
    const edge = u => {
      const m=(u-.5)*w, k=1/(1-m*sin(a)/(f*1.45));
      return [m*cos(a)*k,h*k*cos(b),m*sin(b)*.45];
    };
    const project = (u,v) => {
      const [X,H,Y]=edge(u), V=Y+H*(v-.5);
      return [x+X*cos(r)-V*sin(r),y+X*sin(r)+V*cos(r)];
    };
    return {edge,project,corners:[[0,0],[1,0],[1,1],[0,1]].map(p=>project(...p))};
  };
  // Measure a projected cloud, not its world origin. The edge taper prevents
  // a single particle crossing the viewport from moving the entire centroid.
  function cloud(s,key,role) {
    let X=0,Y=0,A=0,B=0,M=0,U=0,V=0,L=0;
    const sample=[];
    function add(i,x,y,weight,luma=1) {
      const q=weight*(role==="material" ? 1 : O.smoothstep(min(x,y,s.w-x,s.h-y)/(.09*s.d)));
      X+=x*q; Y+=y*q; A+=x*x*q; B+=y*y*q; M+=q;
      U+=x*q*luma; V+=y*q*luma; L+=q*luma;
      if (!(i%509)) sample.push([i,x,y,q]);
    }
    function finish(alpha=1) {
      if (!(M>0)) return;
      const x=X/M,y=Y/M;
      s.record(key,role,x,y,4*Math.sqrt(max(1,A/M-x*x)),4*Math.sqrt(max(1,B/M-y*y)),
        {alpha,sample,flux:L,lightCenter:L>0?[U/L,V/L]:[x,y]});
    }
    return {add,finish};
  }
  const screenSamples = new WeakMap();
  O.prepareImage = (img) => {
    const ctx = surface(1, 1).getContext("2d", { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, 1, 1);
    img.average =
      "#" +
      Array.from(ctx.getImageData(0, 0, 1, 1).data.slice(0, 3), (v) => v.toString(16).padStart(2, "0")).join(
        "",
      );
    img.levels = [
      img,
      ...[6, 14].map((px) => {
        const c = surface(img.width, img.height),
          g = c.getContext("2d", { willReadFrequently: true });
        g.filter = "blur(" + (px * img.height) / 1080 + "px)";
        g.drawImage(img, 0, 0);
        return c;
      }),
    ];
  };
  // Each exposure owns its local texture. The callback sees logical pixels,
  // independent of backing resolution, shutter order and the parent camera.
  function slotTexture(s, asset, slot, w, h, accent, key, customPalette, issues) {
    if (typeof slot !== "function" || !(w > 0 && h > 0)) throw Error("invalid glass slot");
    const scale = min(2, 4096 / max(w,h));
    const pw = Math.ceil(w * scale), ph = Math.ceil(h * scale);
    const readback = !!s.ctx?.getContextAttributes?.().willReadFrequently;
    const entry = getSlotEntry(key ?? "__anon__", pw, ph, readback);
    entry.logicalW = w;
    entry.logicalH = h;
    const { img, ctx } = entry;
    ctx.scale(img.width / w, img.height / h);
    const palette = {
      white: "#F6F9FF", muted: "#B6C1D5", accent, ink: "#080E1B",
      surface: "#0b1021cb", inputBg: "#02071588", inputBorder: "#ffffff44",
      pillBg: "#ffffff13", pillBorder: "#ffffff2b",
      rowBg: "#ffffff09", rowBorder: "#ffffff15",
      ...customPalette,
    };
    const slotAccent = palette.accent;
    const type = { title:w*.069, body:w*.052, small:w*.039 };
    const box = (x,y,w,h,r,fill,line) => {
      ctx.beginPath();
      ctx.roundRect(x,y,w,h,r);
      if (fill) {
        ctx.fillStyle = fill;
        ctx.fill();
      }
      if (line) {
        ctx.strokeStyle = line;
        ctx.lineWidth = type.body*.038;
        ctx.stroke();
      }
    };
    function text(value,{x,y,size=type.body,color=palette.white,weight=500,align="left",width}={}) {
      const pad = w * 0.04;
      const maxWidth = width ?? (
        align === "right" ? max(1, x - pad)
          : align === "center" ? max(1, 2 * min(x, w - x) - pad)
            : max(1, w - x - pad)
      );
      const str = String(value);
      ctx.font = s.font(size,weight);
      ctx.textAlign = align;
      ctx.textBaseline = "middle";
      ctx.fillStyle = color;
      const natural = ctx.measureText(str).width;
      if (natural > maxWidth / 0.88) issues?.add("compressed text: " + str.slice(0, 36));
      ctx.fillText(str,x,y,maxWidth);
      return min(maxWidth,natural);
    }
    const ui = {
      ctx, palette, type, text, t:s.t, at:s.at ?? s.t,
      pill({x,y,w,h,label,active=false}) {
        box(x,y,w,h,h/2,active ? slotAccent : palette.pillBg, palette.pillBorder);
        text(label,{x:x+w/2,y:y+h/2,size:min(type.small,h*.52),align:"center",
          width:w*.86,color:active ? palette.ink : palette.white,weight:600});
      },
      input({x,y,w,h,value,caret=true,size=type.body}) {
        box(x,y,w,h,h*.23,palette.inputBg,palette.inputBorder);
        const length = text(value,{x:x+h*.28,y:y+h/2,width:w-h*.56,size});
        if (caret) box(x+h*.31+length,y+(h-size)/2,size*.06,size,1,slotAccent);
      },
      row({x,y,w,h,label,detail="",active=0}) {
        const a = O.clamp(Number(active));
        box(x,y,w,h,h*.23,palette.rowBg,palette.rowBorder);
        ctx.save();
        ctx.globalAlpha *= a;
        box(x,y,w,h,h*.23,slotAccent+"22",slotAccent+"cc");
        box(x+h*.25,y+h*.42,h*.16,h*.16,h,slotAccent);
        ctx.restore();
        text(label,{x:x+h*.56,y:y+h*.5,width:w*(detail ? .43 : .76)});
        if (detail) text(detail,{x:x+w-h*.23,y:y+h*.5,size:type.small,
          width:w*.36,align:"right",color:a>.5 ? slotAccent : palette.muted});
      },
      eqBars({x,y,w,h,values,color=slotAccent}) {
        const step = w/values.length;
        values.forEach((v,i)=>{
          const height = max(step*.42,h*O.clamp(v));
          box(x+(i+.29)*step,y+(h-height)/2,step*.42,height,step,color);
        });
      },
      sparkline({x,y,w,h,values,color=slotAccent}) {
        ctx.save();
        ctx.beginPath();
        values.forEach((v,i)=>ctx.lineTo(x+i*w/max(1,values.length-1),y+h*(1-O.clamp(v))));
        ctx.lineJoin = ctx.lineCap = "round";
        ctx.strokeStyle = color;
        ctx.lineWidth = type.body*.09;
        ctx.stroke();
        ctx.restore();
      },
      media({src,x=0,y=0,w:a=w,h:b=h,zoom=1,panX=.5,panY=.5,dim=.18,feather=.08,radius=0}) {
        const photo = asset(src);
        const k = max(a/photo.width,b/photo.height)*max(1,zoom);
        ctx.save();
        box(x,y,a,b,radius);
        ctx.clip();
        ctx.drawImage(photo,(photo.width-a/k)*O.clamp(panX),(photo.height-b/k)*O.clamp(panY),a/k,b/k,x,y,a,b);
        ctx.save();
        ctx.globalAlpha *= O.clamp(dim);
        ctx.fillStyle = palette.ink;
        ctx.fillRect(x,y,a,b);
        ctx.restore();
        if (feather>0) for (const [dx,dy] of [[a,0],[0,b]]) {
          const g = ctx.createLinearGradient(x,y,x+dx,y+dy);
          for (const p of [0,min(.5,feather),1-min(.5,feather),1])
            g.addColorStop(p,p===0 || p===1 ? palette.ink : palette.ink+"00");
          ctx.fillStyle = g;
          ctx.fillRect(x,y,a,b);
        }
        ctx.restore();
      },
    };
    const frost = ctx.createLinearGradient(0,0,w,h);
    frost.addColorStop(0,slotAccent+"32");
    frost.addColorStop(.56,"#dfeaff07");
    frost.addColorStop(1,s.colors.at(-1)+"21");
    ctx.fillStyle = palette.surface;
    ctx.fillRect(0,0,w,h);
    ctx.fillStyle = frost;
    ctx.fillRect(0,0,w,h);
    slot(ui,{x:0,y:0,w,h});
    img.average = slotAccent;
    return img;
  }
  O.volume = (s, { asset, glow, own, glyphMask, bounds, checkColors, issues }) => {
    const { w, h, d, colors, t, cam } = s,
      cx = w / 2,
      cy = h / 2,
      { clamp, lerp } = O;
    cam.cx = cx;
    cam.cy = cy;
    let queue;
    function paint(list) {
      const c = s.ctx,
        alpha = c.globalAlpha;
      c.save();
      c.globalCompositeOperation = s.light ? "multiply" : "lighter";
      for (const { sx, sy, Z, r, k, color, coc, a, fog, rim } of list) {
        const size = r * k,
          R = size + coc,
          opacity = a * fog * rim * (size / R) ** 2;
        if (opacity < 0.002 || sx + R < 0 || sx - R > w || sy + R < 0 || sy - R > h) continue;
        c.globalAlpha = alpha * clamp(opacity);
        if (coc < 1.5) {
          c.fillStyle = color;
          c.beginPath();
          c.arc(sx, sy, R, 0, 2 * PI);
          c.fill();
        } else c.drawImage(sprites(color)[min(7, Math.floor(R / 4))], sx - R, sy - R, 2 * R, 2 * R);
      }
      c.restore();
    }
    s.space = (spec, far, mid, near) => {
      if (queue) throw Error("nested space");
      const split = spec.split;
      const list = (queue = []);
      try {
        if (typeof spec === "function") spec(s);
        else {
          far?.(s);
          near?.(s);
        }
      } finally {
        queue = null;
      }
      if (!split) return paint(list);
      list.sort((a, b) => b.Z - a.Z);
      const plane = (split[0] + split[1]) / 2,
        idx = list.findIndex((p) => p.Z < plane);
      paint(idx < 0 ? list : list.slice(0, idx));
      mid?.(s);
      if (idx >= 0) paint(list.slice(idx));
    };
    function batch(fn) {
      if (queue) fn();
      else s.space(fn);
    }
    function put(p, r, color, a) {
      if (!p || queue.length >= 12000) return;
      p.r = r;
      p.color = color;
      p.a = a;
      queue.push(p);
    }
    s.dust = (time = t, { density = 110, color = "#f5f7ff", intensity = 1 } = {}) => {
      if (!Number.isInteger(density) || density < 0 || density > 10000) throw RangeError("dust density");
      checkColors([color]);
      batch(() => {
        for (let i = 1; i <= density; i++) {
          const Z = [0.6, 1.8, 4][i % 3],
            k = cam.f / Z;
          const sx = w * ((hash(i) + (0.03 * time + cam.z * 0.08 + cam.yaw * 0.12) / Z + 10) % 1),
            sy = h * ((hash(i + 21) - (0.01 * time + cam.pitch * 0.08) / Z + 10) % 1);
          put(
            { Z, k, sx, sy, coc: Z === 0.6 ? 6 + 8 * hash(i + 9) : 0.4, rim: 1, fog: 1 },
            Z === 0.6 ? 0.0015 : 0.0025,
            color,
            (0.16 + 0.32 * hash(i + 3)) * (Z === 0.6 ? intensity : 1),
          );
        }
      });
    };
    // Local, immutable image coordinates. Select bright source pixels only
    // once, then use the very same crop and projection as the frame painter.
    s.sampleScreen = ({src,region=[0,0,1,1],threshold=140}) => {
      const img=asset(src), key=JSON.stringify([region,threshold]);
      if (!screenSamples.has(img)) screenSamples.set(img,new Map());
      const cache=screenSamples.get(img);
      if (!cache.has(key)) {
        const W=img.width,H=img.height, ctx=surface(W,H).getContext("2d",{willReadFrequently:true});
        ctx.drawImage(img,0,0);
        const data=ctx.getImageData(0,0,W,H).data, points=[];
        for(let j=Math.ceil(H*region[1]);j<H*region[3];j+=2)
          for(let i=Math.ceil(W*region[0]);i<W*region[2];i+=2) {
            const k=(j*W+i)*4, l=.2126*data[k]+.7152*data[k+1]+.0722*data[k+2];
            if(l>=threshold) points.push([i,j,l/255]);
          }
        if(!points.length) throw Error("empty screen sample");
        cache.set(key,points);
      }
      return cache.get(key);
    };
    s.points = ({
      key, pool=false, intensity=1, fixedPalette=false,
      shape = "sphere",
      morph,
      progress = 0,
      text,
      src,
      targetText,
      glyphStyle,
      colors: stops = colors,
      x = cx,
      y = cy,
      radius = 0.31 * d,
      density = 40,
      count,
      energy = 0.38,
      yaw = 0,
      open = 0.4,
      bleed = false,
      spread = 0,
      wave,
      ridges = 0,
      phase = t,
      depth = 1,
    } = {}) => {
      checkColors(stops);

      if (!bleed) bounds("points", x, y, 2 * radius, 2 * radius);
      if (
        !Number.isInteger(density) ||
        density < 6 ||
        density > 160 ||
        ![energy, yaw, open, progress].every(Number.isFinite)
      )
        throw Error("invalid points parameters");
      const p = morph ? clamp(progress) : 0;
      if (p === 1 && !pool) {
        shape = morph;
        morph = null;
        if (targetText) {
          src = null;
          text = targetText;
        }
      }
      const terrain = shape === "terrain" || morph === "terrain",
        n = min(12000, count ?? (terrain ? 6144 : Math.round(1.1 * density * density))),
        scale = radius / (0.45 * d);
      const cols = Math.round(Math.sqrt(n)),
        rows = Math.ceil(n / cols);
      function sampler(kind, target) {
        if (typeof kind === "function") return (i) => kind(i, n, t);
        if (kind === "glyph") {
          const mask = glyphMask(
            target && targetText ? null : src ? asset(src) : null,
            (target && targetText) || text, glyphStyle,
          );
          return (i) => [
            ...mask[Math.floor(((i * 0.61803398875) % 1) * mask.length)],
            0.12 * (hash(i) - 0.5),
            1,
          ];
        }
        if (kind === "rings")
          return (i) => {
            const j = i % 3,
              a = (i / n) * PI * 2,
              tilt = (j - 1) * 38 * rad,
              v = phase * (0.25 + j * 0.14) + j * 0.7,
              r = 1 + 0.03 * (hash(i) - 0.5),
              X = r * cos(a),
              Y = r * sin(a);
            return [X * cos(v) + Y * sin(tilt) * sin(v), Y * cos(tilt), Y * sin(tilt) * cos(v) - X * sin(v)];
          };
        if (kind === "terrain")
          return (i) => {
            const a = ((i % 96) / 95 - 0.5) * 5.8,
              z = (Math.floor(i / 96) / 63) * 4.8 - 1.05;
            const height = (u) => {
              const crest = ridges && exp(-((u * 1.1) ** 2)) * (.23 + .25 * cos(8.9*u + z*.48));
              return ridges * crest + (1 - ridges*.85) * (0.18 * sin(3.4 * u + z * 3 - phase * 1.9) +
              0.093 * cos(6.4 * u - z * 4 + phase) +
              0.045 * sin(z * 9 + u * 2));
            };
            const b = height(a),
              ridge = (height(a - 0.06) - b) * (height(a + 0.06) - b) > 0;
            const signal = wave == null ? 0 : exp(-(((z - wave) / 0.104) ** 2));
            return [
              a,
              0.13 - b - 0.13 * signal,
              z,
              (ridge ? 1.6 : 1) * (0.76 + 0.2 * cos(z * 5)) + signal * 4,
              signal,
            ];
          };
        if (kind === "ribbon")
          return (i) => {
            const u = (2 * (i % cols)) / (cols - 1) - 1,
              v = Math.floor(i / cols) / (rows - 1) - 0.5,
              a = u * 4 - phase * 1.8;
            return [u, 0.35 * sin(a) + v * 0.68 * cos(a * 0.83), v * 1.8 * sin(a * 0.83)];
          };
        if (kind !== "sphere") throw Error("unknown point shape " + kind);
        return (i) => {
          const a = (2 * PI * (i % cols)) / cols + phase * 0.25 + yaw,
            b = (Math.floor(i / cols) / (rows - 1) - 0.5) * 3.09,
            r =
              1 + (0.025 + 0.05 * energy) * sin(6 * b + phase * 3 + 2 * a) + 0.025 * sin(11 * b - phase * 4),
            v = b + open * 0.09 * sin(a * 3 + phase);
          return [
            r * cos(b) * cos(a),
            r * sin(v),
            r * cos(b) * sin(a),
            0.68 + 0.32 * cos(9 * b + 3 * a - phase * 2),
          ];
        };
      }
      const from = sampler(shape),
        to = morph ? sampler(morph, true) : null;
      const ring = shape === "rings" ? 1 - p : 0;
      const meter = s.trace && cloud(s,key,"particles");
      if (pool && terrain && n<6144) throw Error("terrain pool needs 6144 points");
      glow(x, y, radius * lerp(1.65,.7,ring), radius * lerp(1.65,.7,ring), stops[0], (0.11 + ring * 0.52)*intensity);
      batch(() => {
        for (let i = 0; i < n; i++) {
          // Keep the sphere topology. Exactly one index per terrain cell
          // survives, and surplus indices recede with their original depth.
          const j=pool && terrain ? Math.floor(i*6144/n) : i;
          const extra=pool && terrain && i>0 && j===Math.floor((i-1)*6144/n);
          if (extra && p===1) continue;
          const a = from(i), b = to ? to(j) : a;
          const X = lerp(a[0], b[0], p),
            Y = lerp(a[1], b[1], p),
            Z = lerp(a[2], b[2], p);
          if (!Number.isFinite(X + Y + Z)) throw Error("shape must return [x,y,z]");
          const pt = cam.project(
            [
              X * scale + spread * (hash(i) - 0.5),
              Y * scale + spread * (hash(i + 7) - 0.5),
              Z * scale * depth - spread * hash(i + 19),
            ],
            [X, Y, Z],
            x,
            y,
          );
          if (!pt) continue;
          const signal = lerp(a[4] ?? 0, b[4] ?? 0, p),
            lit = lerp(a[3] ?? 1, b[3] ?? 1, p);
          const index = fixedPalette ? Math.floor(hash(i+57)*stops.length) : Math.floor(
            clamp(0.49 + 0.27 * X + 0.32 * Y + 0.1 * Z + 0.09 * sin(i * 7)) * (stops.length - 0.001),
          );
          pt.rim = 0.55 + 0.45 * min(1, pt.rim);
          const r=scale*(terrain ? pool ? lerp(.0055,.0078,p) : .0078 : .0055)
            *(1+signal*.62+hash(i)*.44);
          const color=(!fixedPalette && signal>.25) || hash(i+43)>.95 ? "#F4FBFF" : stops[index];
          const opacity=lit*1.22*intensity*(extra ? 1-O.smoothstep(p*(1+.35*hash(i+19))) : 1);
          meter?.add(i,pt.sx,pt.sy,extra ? 1-p : 1,opacity*pt.fog*pt.rim*(r*pt.k)**2);
          put(pt,r,color,opacity);
        }
      });
      meter?.finish();
    };
    // A raised glass selector. Project the entire printed face, including its
    // type, so the foreshortening relaxes as the selected tab turns forward.
    s.tabs = ({ key, items, x = cx, y = cy, w: width = .68*d, h: height = .158*d,
                angle = 32, depth = .28, active = 0, progress = 1, axis = "y" }) => {
      if (!Array.isArray(items) || items.length < 3 || items.length > 5 ||
          !Number.isInteger(active) || !items[active] || !["x","y"].includes(axis) ||
          ![x,y,width,height,angle,depth,progress].every(Number.isFinite) ||
          width <= 0 || height <= 0 || depth < 0 || abs(angle) > 60)
        throw RangeError("invalid tabs");
      const c = s.ctx, n = items.length, select = O.velocityCurve(progress);
      const tabs = items.map((item,i) => {
        const index = i - (n-1)/2, k = i === active ? select : 0;
        const z = depth * (.26 + abs(index)*.18 + .16*select - .82*k);
        // World coordinates in a view-aligned rig, before the local Y rotation.
        const a = (1-k) * angle * rad;
        const X = x + index * (axis === "y" ? .09 * d : width * 1.03);
        const Y = y + index * (axis === "y" ? height * 1.26 : .05 * d);
        const edge = u => {
          const dx = (u - .5) * width;
          const r = cam.f / (cam.f + z*d - dx*sin(a));
          return [X + dx*cos(a)*r, height*r];
        };
        return { item, k, z, edge, Y, i };
      }).sort((a,b) => b.z-a.z);
      for (const { item, k, edge, Y, i } of tabs) {
        checkColors(item.swatches);
        const W = Math.ceil(width*1.5), H = Math.ceil(height*1.5);
        const face = surface(W,H), g = face.getContext("2d", { willReadFrequently:true });
        const tint = colors[i % colors.length], glass = g.createLinearGradient(0,0,W,H);
        glass.addColorStop(0, tint+"62");
        glass.addColorStop(.53, "#10132B");
        glass.addColorStop(1, "#12152A");
        g.beginPath();
        g.roundRect(3,3,W-6,H-6,H*.29);
        g.fillStyle = "#080C1B";
        g.fill();
        g.fillStyle = glass;
        g.fill();
        const rim = g.createLinearGradient(0,H,W,0);
        rim.addColorStop(0,"#FFFFFFAA");
        rim.addColorStop(.45,tint+"64");
        rim.addColorStop(1,tint);
        g.strokeStyle = rim;
        g.lineWidth = 2 + 2*k;
        g.stroke();
        g.font = "600 "+ H*.435 +'px "PingFang SC",sans-serif';
        if (!item.label || g.measureText(item.label).width > W*.54) throw Error("tab title too long");
        g.fillStyle = "#F4FBFF";
        g.textBaseline = "middle";
        g.fillText(item.label,W*.085,H*.5);
        item.swatches.forEach((color,j) => {
          g.fillStyle = color;
          g.beginPath();
          g.arc(W*.9 - (item.swatches.length-j-1)*H*.34,H*.5,H*.14,0,2*PI);
          g.fill();
        });
        const [left, lh] = edge(0), [right,rh] = edge(1);
        s.record((key ?? s.sceneId+"/tab")+"/"+i,"card",(left+right)/2,Y,right-left,max(lh,rh),
          {contentKey:item.label,corners:[[left,Y-lh/2],[right,Y-rh/2],[right,Y+rh/2],[left,Y+lh/2]]});
        bounds("tab", (left+right)/2, Y, right-left, max(lh,rh));
        const l=Math.floor(left)-3,t=Math.floor(Y-max(lh,rh)/2)-3;
        const layer = surface(Math.ceil(right-left)+8,Math.ceil(max(lh,rh))+8), p = layer.getContext("2d", { willReadFrequently:true });
        p.translate(-l,-t);
        for (let j = 0; j < 64; j++) {
          const [u,b] = edge(j/64), [v,a] = edge((j+1)/64);
          p.drawImage(face,j*W/64,0,W/64,H,u,Y-(a+b)/4,v-u+.65,(a+b)/2);
        }
        glow((left+right)/2,Y,width*.87,height*1.55,tint,.11+.22*k);
        own(() => {
          if (k < .99) c.filter = "blur("+ (1-k)*d*.00038 +"px)";
          c.drawImage(layer,l,t);
        });
      }
    };
    s.volumePulse = ({
      layout: kind,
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
      yaw = -32,
      depth = 1,
    }) => {
      const value = (i, u, time = t) =>
        height
          ? height(i, u, time)
          : 0.55 + 0.42 * sin(time * 2.5 - (i % count) * 0.69 - Math.floor(i / count) * 0.63);
      const A = a / (0.45 * d),
        B = b / (0.45 * d),
        c = s.ctx;
      const project = (X, Y, Z) => cam.project([X, Y, Z], null, x, y);
      if (kind === "tiles") {
        const angle = yaw * rad,
          dx = A / count,
          dy = B / rows;
        const bricks = [];
        for (let i = 0; i < count * rows; i++) {
          const v = clamp(value(i, (i + 0.5) / (count * rows))),
            u = i % count,
            X = (u + 0.5 - count / 2) * dx,
            Y = (Math.floor(i / count) + 0.5 - rows / 2) * dy;
          const corner = (l, m, k) => {
            const r = X + l * dx * 0.45,
              z = -k * (0.065 + v * 0.35) * depth;
            return project(
              r * cos(angle) + z * sin(angle),
              Y + m * dy * 0.44,
              z * cos(angle) - r * sin(angle),
            );
          };
          const pts = [
            corner(-1, -1, 1),
            corner(1, -1, 1),
            corner(1, 1, 1),
            corner(-1, 1, 1),
            corner(-1, -1, 0),
            corner(1, -1, 0),
            corner(1, 1, 0),
            corner(-1, 1, 0),
          ];
          if (pts.every(Boolean))
            bricks.push({ pts, u, v, color: stops[Math.floor((u / count) * stops.length)], p: pts[0] });
        }
        bricks.sort((a, b) => b.p.Z - a.p.Z);
        // Stable depth slices. Keep the same tile on the same plane as
        // the focus moves, interpolating its circle of confusion instead.
        for (const side of [1,-1]) {
          const set = bricks.filter(({u}) => (u >= count/2 ? 1 : -1) === side);
          if (!set.length) continue;
          const layer = surface(w, h),
            g = layer.getContext("2d", { willReadFrequently: true });
          for (const { pts, p, v, color } of set) {
            const face = (indices, fill, alpha) => {
              g.beginPath();
              for (const i of indices) g.lineTo(pts[i].sx, pts[i].sy);
              g.closePath();
              g.fillStyle = fill;
              g.globalAlpha = alpha * p.fog;
              g.fill();
            };
            const hot = g.createLinearGradient(p.sx, p.sy, pts[2].sx, pts[2].sy);
            hot.addColorStop(0,O.continuity.color(color,"#F4FBFF",O.smoothstep((v-.67)/.30)));
            hot.addColorStop(0.35, color);
            hot.addColorStop(1, color + "55");
            const a = 0.2 + 0.8 * v;
            face([0, 4, 7, 3], color, 0.45 * a);
            face([0, 1, 5, 4], color, 0.45 * a);
            face([0, 1, 2, 3], hot, a);
            g.beginPath();
            g.moveTo(pts[3].sx, pts[3].sy);
            g.lineTo(p.sx, p.sy);
            g.lineTo(pts[1].sx, pts[1].sy);
            g.strokeStyle = "#FFFFFF55";
            g.stroke();
          }
          const halo=surface(w/4,h/4), soft=halo.getContext("2d",{willReadFrequently:true});
          soft.filter="blur("+d*.005+"px)";
          soft.drawImage(layer,0,0,w/4,h/4);
          own(() => {
            c.translate(x, y);
            c.scale(1.25, 1.25);
            c.globalCompositeOperation = "lighter";
            c.drawImage(halo,-x,-y,w,h);
          }, 0.26);
          own(() => {
            c.filter = "blur(" + min(32,set.reduce((a,b)=>a+b.p.coc,0)/set.length) + "px)";
            c.drawImage(layer, 0, 0);
          });
          const floor = y + b * 0.55;
          g.globalCompositeOperation = "destination-in";
          g.globalAlpha = 1;
          const mask = g.createLinearGradient(0, floor - b * 0.45, 0, floor);
          mask.addColorStop(0, "transparent");
          mask.addColorStop(1, "white");
          g.fillStyle = mask;
          g.fillRect(0, 0, w, h);
          own(() => {
            c.translate(0, 2 * floor);
            c.scale(1, -1);
            c.drawImage(layer, 0, 0);
          }, 0.18);
        }
        return;
      }
      batch(() => {
        for (let i = 0; i < count; i++) {
          const u = (i + 0.5) / count,
            v = clamp(value(i, u)),
            color = i === focus ? "#F4FBFF" : stops[Math.floor(u * stops.length)];
          if (!Number.isFinite(v)) throw Error("invalid pulse value");
          if (kind === "columns") {
            for (let j = rows - 1; j >= 0; j--) {
              const height = B * (j ? v * (0.26 + 0.74 * hash(j * count + i)) : v),
                z = j * 0.48 * depth;
              for (let m = 0; m <= height * 32; m++)
                put(project((u - 0.5) * A, B * 0.5 - m / 32, z), 0.011, color, 1);
              if (i === focus && !j) {
                const p = project((u - 0.5) * A, B * 0.5 - height, z);
                if (p) glow(p.sx, p.sy - b * 0.26, d * 0.028, b * 0.65, color, 0.88);
              }
            }
          } else {
            const X = (u - 0.5) * A * 0.46,
              Y = (i % 2 ? 0.15 : -0.12) * B;
            const head = (1 - v) * 6 * depth + cam.z + 0.08;
            for (let j = 0; j < 48; j++) put(project(X, Y, cam.z + 0.3 + j * 0.19), 0.006, color, 0.68);
            const p = project(X, Y, head),
              q = project(X, Y, head + 2.4);
            if (!p || !q) continue;
            own(() => {
              c.globalCompositeOperation = "lighter";
              const g = c.createLinearGradient(p.sx, p.sy, q.sx, q.sy);
              g.addColorStop(0, color);
              g.addColorStop(1, color + "00");
              const angle = Math.atan2(p.sy - q.sy, p.sx - q.sx),
                r = (trailWidth ?? .024) * p.k;
              if (trailWidth != null) {
                // Composite the projected streak in layers, from halo to hot core.
                c.lineCap = "round";
                c.beginPath();
                c.moveTo(q.sx,q.sy);
                c.lineTo(p.sx,p.sy);
                const alpha = c.globalAlpha;
                for (const [width, weight] of [[3,.10],[1.6,.22],[.75,.55],[.18,.94]]) {
                  c.globalAlpha = alpha * weight;
                  c.lineWidth = r*width;
                  c.strokeStyle = g;
                  c.stroke();
                }
                return;
              }
              c.beginPath();
              c.moveTo(q.sx, q.sy);
              c.lineTo(p.sx - r * sin(angle), p.sy + r * cos(angle));
              c.lineTo(p.sx + r * sin(angle), p.sy - r * cos(angle));
              c.fillStyle = g;
              c.fill();
            });
            glow(p.sx, p.sy, 0.11 * p.k, 0.11 * p.k, color, 0.9);
            put(p, 0.019, "#F4FBFF", 5);
            for (let j = 0; j < 64; j++) {
              const a = hash(j + 29);
              put(
                project(X + 0.08 * a * (hash(j) - 0.5), Y + 0.08 * a * (hash(j + 7) - 0.5), head + a * 1.6),
                0.006,
                color,
                2 * (1 - a),
              );
            }
          }
        }
      });
    };
    s.glassSlot = (options = {}) => {
      const defaultW = min(0.84 * w, 1.35 * d);
      const slotW = options.w ?? defaultW;
      const defaultH = min(0.72 * h, slotW * 0.625);
      return s.frame({
        w: slotW, h: defaultH,
        glass:.92, edgeLight:.77, spill:.19, scan:{at:.08,duration:1.1,gain:.08},
        focus:.5, aperture:.14, exposure:1, falloff:.15, yaw:-9, pitch:3, roll:-1,
        ...options,
      });
    };
    s.frame = ({
      src, slot, key, reveal=1, sampleOnly=false, palette: slotPalette,
      x = cx,
      y = cy,
      w: a = w * 0.84,
      h: b = min(h * 0.78, a * 0.625),
      pad = 0,
      radius = d * 0.035,
      yaw = -24,
      pitch = 6,
      roll = -2,
      zoom = 1,
      panX = 0.5,
      panY = 0.5,
      macro = {},
      exposure = 0.72,
      tint = 0.08,
      falloff = 0.55,
      focus = 0.3,
      aperture = 1,
      scan,
      spill = 0.22,
      feather = 0,
      edgeLight = 0, glass = 0, ambient = colors[0],
      bleed = false,
    }) => {

      if (!bleed) bounds("frame", x, y, a, b);
      if (!(glass >= 0 && glass <= 1 && spill >= 0 && tint >= 0 && tint <= 1 && reveal >= 0 && reveal <= 1 && pad >= 0 && radius >= 0 && zoom >= 1 && feather >= 0 && feather <= .45 && edgeLight >= 0 && edgeLight <= 1)) throw Error("invalid frame");
      a -= 2 * pad;
      b -= 2 * pad;
      if (slot != null && src != null) throw Error("use ui.media for a screenshot inside a slot");
      const readback = !!s.ctx?.getContextAttributes?.().willReadFrequently;
      const img = slot != null ? slotTexture(s, asset, slot, a, b, ambient, key, slotPalette, issues) : asset(src),
        dest = s.ctx,
        scratch = feather || reveal < 1 ? acquireSurface(w, h, readback) : null,
        c = scratch ? scratch.ctx : dest,
        angle = yaw * rad;
      const k = max(a / img.width, b / img.height) * (macro.zoom ?? zoom);
      const left = clamp(macro.x ?? panX) * (img.width - a / k),
        top = clamp(macro.y ?? panY) * (img.height - b / k);
      const plane=O.screenPlane({x,y,w:a,h:b,yaw,roll,pitch,f:cam.f});
      // Screen maps consume local slot pixels or native image pixels.
      const map=([u,v])=>plane.project(
        ((slot ? u*img.width/a : u)-left)*k/a,
        ((slot ? v*img.height/b : v)-top)*k/b);
      if (sampleOnly) {
        if (scratch) releaseSurface(scratch);
        return map;
      }
      try {
      s.record(key,"screen",x,y,a,b,{corners:plane.corners,contentKey:src ?? key ?? "slot",coverage:reveal,
        uv:[left,top,a/k,b/k],focus:plane.project(focus,.5)});
      if (glass) glow(x - .32*a, y - .28*b, a, b, ambient, spill * glass);
      glow(x, y + b * 0.52, a * 0.85, b * 0.48, img.average, spill);
      glow(x + a * 0.25, y, a, b, img.average, 0.15 * spill);
      own(() => {
        c.translate(x, y);
        c.rotate(roll * rad);
        const {edge} = plane;
        const [L, H, U] = edge(0),
          [R, J, V] = edge(1);
        c.beginPath();
        if (slot) {
          const r = min(radius,H/2,J/2,(R-L)/2);
          c.moveTo(L,U);
          c.arcTo(L,U-H/2,R,V-J/2,r);
          c.arcTo(R,V-J/2,R,V+J/2,r);
          c.arcTo(R,V+J/2,L,U+H/2,r);
          c.arcTo(L,U+H/2,L,U,r);
        } else {
          c.moveTo(L, U - H / 2);
          c.lineTo(R, V - J / 2);
          c.lineTo(R, V + J / 2);
          c.lineTo(L, U + H / 2);
        }
        c.closePath();
        if (glass || edgeLight) {
          c.save();
          c.lineJoin = "round";
          if (glass) {
            c.lineWidth = .036*d;
            c.strokeStyle = "#091123bc";
            c.globalAlpha *= glass;
            c.stroke();
            c.lineWidth = .03*d;
            c.strokeStyle = "#d3edff1c";
            c.stroke();
          }
          const rim = c.createLinearGradient(L, U-H/2, R, V+J/2);
          rim.addColorStop(0, ambient);
          rim.addColorStop(.38, "#ffffff66");
          rim.addColorStop(.61, "#ffffff15");
          rim.addColorStop(1, colors.at(-1));
          c.strokeStyle = rim;
          c.globalAlpha *= edgeLight;
          c.shadowColor = ambient;
          c.shadowBlur = .012*d;
          c.lineWidth = .005*d;
          c.stroke();
          c.restore();
        }
        c.clip();
        c.beginPath();
        c.roundRect(L, -b * 0.75, R - L, b * 1.5, radius);
        c.clip();
        for (let j = 0; j < 48; j++) {
          const u = j / 48,
            [X, B, Y] = edge(u),
            [X1, B1, Y1] = edge(u + 1 / 48);
          const dist = min(2, abs(u + 0.5 / 48 - focus) * aperture * 3),
            index = min(1, Math.floor(dist));
          const paint = (i) => {
            const level = img.levels[i], sx = level.width/img.width, sy = level.height/img.height;
            c.drawImage(
              level,
              (left + (u * a) / k)*sx,
              top*sy,
              a / k / 48*sx,
              b / k*sy,
              X,
              Y - B / 2 - 1,
              X1 - X + 0.55,
              B + abs(B1 - B) + 2,
            );
          };
          c.save();
          c.transform(
            1,
            (Y1 - Y - (B1 - B) / 2) / (X1 - X),
            0,
            1,
            0,
            (-X * (Y1 - Y - (B1 - B) / 2)) / (X1 - X),
          );
          paint(index);
          c.globalAlpha *= dist - index;
          if (dist > index) paint(index + 1);
          c.restore();
        }
        const overlay = (fill, mode, alpha) => {
          c.save();
          c.globalAlpha *= clamp(alpha);
          c.globalCompositeOperation = mode;
          c.fillStyle = fill;
          c.fillRect(L, -b, R - L, 2 * b);
          c.restore();
        };
        overlay("#000000", "multiply", 1 - exposure);
        overlay(ambient, "soft-light", tint);
        if (glass) {
          const f = L + focus * (R - L);
          const shade = c.createRadialGradient(f, 0, 0, f, 0, a * .74);
          shade.addColorStop(0, "#09112600");
          shade.addColorStop(1, "#03071b");
          overlay(shade, "source-over", glass * falloff);
        }
        const far = angle < 0 ? R : L;
        for (const g of [
          c.createLinearGradient(far, 0, lerp(far, angle < 0 ? L : R, 0.38), 0),
          c.createLinearGradient(0, b * 0.5, 0, b * 0.3),
        ]) {
          g.addColorStop(0, s.background);
          g.addColorStop(1, s.background + "00");
          overlay(g, "source-over", falloff);
        }
        if (scan) {
          const { at = 0.6, duration = 1.1, angle = -24, width = 0.14, gain = 0.22 } = scan;
          const u = O.ease.smooth((t - at) / duration),
            m = (u - 0.5) * a * 1.6,
            v = width * a;
          if (u > 0 && u < 1) {
            c.save();
            c.transform(1, 0, Math.tan(angle * rad), 1, 0, 0);
            const g = c.createLinearGradient(m - v, 0, m + v, 0);
            g.addColorStop(0, "#ffffff00");
            g.addColorStop(0.5, "white");
            g.addColorStop(1, "#ffffff00");
            overlay(g, "lighter", gain);
            c.restore();
          }
        }
        if (c !== dest) {
          // Fade inward, normal to each of the four projected edges. This keeps
          // the scene's colored light visible through the boundary of a macro.
          const corners = [[L,U-H/2],[R,V-J/2],[R,V+J/2],[L,U+H/2]];
          if (feather) corners.forEach(([x,y], i) => {
            const [ex,ey] = corners[(i+1)%4], dx = ex-x, dy = ey-y;
            const q = feather * min(a,b) / Math.hypot(dx,dy);
            const g = c.createLinearGradient(x,y,x-dy*q,y+dx*q);
            g.addColorStop(0,"transparent");
            g.addColorStop(1,"white");
            overlay(g,"destination-in",1);
          });
          if (reveal<1) {
            const front=lerp(-.64,.64,reveal)*b;
            const cover=c.createLinearGradient(0,front-.125*b,0,front+.125*b);
            cover.addColorStop(0,"white");
            cover.addColorStop(1,"transparent");
            overlay(cover,"destination-in",1);
            s.trace?.maskStats.push({key:key+"/reveal",front,perPixel:true});
          }
          dest.drawImage(c.canvas,0,0);
          return;
        }
        const rim = c.createLinearGradient(L, 0, R, 0);
        rim.addColorStop(0, "#FFFFFF40");
        rim.addColorStop(1, "#FFFFFF00");
        c.strokeStyle = rim;
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(L, U - H / 2);
        c.lineTo(R, V - J / 2);
        c.stroke();
      });
      } finally {
        if (scratch) releaseSurface(scratch);
      }
      return map;
    };
    s.cloud = (key,role="particles")=>s.trace && cloud(s,key,role);
  };
})();
