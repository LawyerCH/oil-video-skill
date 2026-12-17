(() => {
  const O = (globalThis.OilVideo ??= {});

  const LOOKS = Object.freeze({
    neutral: Object.freeze({
      lift: [0, 0, 0],
      gamma: [1, 1, 1],
      gain: [1, 1, 1],
      saturation: 1,
      shoulder: 0,
      contrast: 1,
    }),
    cyan: Object.freeze({
      lift: [0, 0, 0],
      gamma: [1, 1, 1],
      gain: [1, 1, 1],
      saturation: 1.015,
      shoulder: 0.05,
      contrast: 1.015,
    }),
    aurora: Object.freeze({
      lift: [-0.004, -0.002, 0.004],
      gamma: [0.98, 1.0, 1.03],
      gain: [1.02, 1.01, 1.04],
      saturation: 1.08,
      shoulder: 0.16,
      contrast: 1.06,
    }),
    prism: Object.freeze({
      lift: [0.003, 0.001, -0.002],
      gamma: [1.01, 1.0, 0.985],
      gain: [1.015, 1.005, 0.99],
      saturation: 1.05,
      shoulder: 0.12,
      contrast: 1.03,
    }),
    "3d": Object.freeze({
      lift: [-0.002, -0.001, 0.001],
      gamma: [1, 1, 1.01],
      gain: [1.01, 1.01, 1.0],
      saturation: 1.04,
      shoulder: 0.18,
      contrast: 1.04,
    }),
    "warm-paper": Object.freeze({
      lift: [0.004, 0.002, -0.003],
      gamma: [1.015, 1.005, 0.98],
      gain: [1.01, 1.0, 0.985],
      saturation: 1.03,
      shoulder: 0.1,
      contrast: 1.02,
    }),
    noir: Object.freeze({
      lift: [-0.008, -0.008, -0.005],
      gamma: [0.96, 0.97, 0.99],
      gain: [1.04, 1.03, 1.02],
      saturation: 0.72,
      shoulder: 0.22,
      contrast: 1.12,
    }),
  });

  const STYLE_DEFAULTS = Object.freeze({
    cyan: Object.freeze({
      grain: 0.009,
      halation: 0.04,
      halationThreshold: 0.88,
      vignette: 0.004,
      aberration: 0.2,
      dither: 1,
      look: "cyan",
    }),
    aurora: Object.freeze({
      grain: 0.022,
      halation: 0.16,
      halationThreshold: 0.76,
      vignette: 0.08,
      aberration: 0.55,
      dither: 1,
      look: "aurora",
    }),
    prism: Object.freeze({
      grain: 0.02,
      halation: 0.11,
      halationThreshold: 0.82,
      vignette: 0.05,
      aberration: 0.45,
      dither: 1,
      look: "prism",
    }),
    "3d": Object.freeze({
      grain: 0.018,
      halation: 0.14,
      halationThreshold: 0.8,
      vignette: 0.06,
      aberration: 0.4,
      dither: 1,
      look: "3d",
    }),
  });

  const STYLE_ALIASES = Object.freeze({
    piko: "cyan",
    whitebox: "cyan",
  });

  function canonicalStyle(style = "cyan") {
    return STYLE_ALIASES[style] ?? style;
  }

  function clampNum(value, min, max, fallback) {
    return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
  }

  function resolveLook(look, fallbackName = "cyan") {
    const fb = canonicalStyle(fallbackName);
    if (typeof look === "string") {
      const key = canonicalStyle(look);
      if (!Object.hasOwn(LOOKS, key)) throw RangeError("unknown finish look: " + look);
      return { name: key, ...LOOKS[key] };
    }
    const base = LOOKS[fb] ?? LOOKS.neutral;
    if (!look || typeof look !== "object") return { name: fb, ...base };
    const vec3 = (v, fbVec) => (Array.isArray(v) && v.length === 3 && v.every(Number.isFinite) ? [...v] : [...fbVec]);
    return {
      name: typeof look.name === "string" ? look.name : "custom",
      lift: vec3(look.lift, base.lift),
      gamma: vec3(look.gamma, base.gamma).map(x => Math.max(0.2, Math.min(3, x))),
      gain: vec3(look.gain, base.gain).map(x => Math.max(0.2, Math.min(3, x))),
      saturation: clampNum(look.saturation, 0, 2.5, base.saturation),
      shoulder: clampNum(look.shoulder, 0, 1, base.shoulder),
      contrast: clampNum(look.contrast, 0.5, 2, base.contrast),
    };
  }

  function normalize(input, style = "cyan", forcedOff = false) {
    const canonical = canonicalStyle(style);
    const base = STYLE_DEFAULTS[canonical] ?? STYLE_DEFAULTS.cyan;
    if (forcedOff || input === false || input === "off" || input?.enabled === false) {
      return {
        enabled: false,
        style,
        grain: 0,
        halation: 0,
        halationThreshold: base.halationThreshold,
        vignette: 0,
        aberration: 0,
        dither: 0,
        look: resolveLook("neutral", "neutral"),
      };
    }
    const opts = input && typeof input === "object" ? input : {};
    const look = resolveLook(opts.look ?? base.look, base.look);
    return {
      enabled: true,
      style,
      grain: clampNum(opts.grain, 0, 0.15, base.grain),
      halation: clampNum(opts.halation, 0, 0.6, base.halation),
      halationThreshold: clampNum(opts.halationThreshold, 0.4, 0.99, base.halationThreshold),
      vignette: clampNum(opts.vignette, 0, 0.5, base.vignette),
      aberration: clampNum(opts.aberration, 0, 3, base.aberration),
      dither: clampNum(opts.dither, 0, 2, base.dither),
      look,
    };
  }

  function summary(config) {
    return {
      enabled: config.enabled,
      style: config.style,
      grain: config.grain,
      halation: config.halation,
      halationThreshold: config.halationThreshold,
      vignette: config.vignette,
      aberration: config.aberration,
      dither: config.dither,
      look: config.look.name,
    };
  }

  // Deterministic 32-bit PCG-style hash on (x, y, frameIndex) with zero mutable state.
  function hash3(x, y, z) {
    let a = (Math.imul(x >>> 0, 1664525) + 1013904223) >>> 0;
    let b = (Math.imul(y >>> 0, 1664525) + 1013904223) >>> 0;
    let c = (Math.imul(z >>> 0, 1664525) + 1013904223) >>> 0;
    a = (a + Math.imul(b, c)) >>> 0;
    b = (b + Math.imul(c, a)) >>> 0;
    c = (c + Math.imul(a, b)) >>> 0;
    a ^= a >>> 16;
    b ^= b >>> 16;
    c ^= c >>> 16;
    a = (a + Math.imul(b, c)) >>> 0;
    b = (b + Math.imul(c, a)) >>> 0;
    c = (c + Math.imul(a, b)) >>> 0;
    return c / 4294967296;
  }

  // Shared WebGL2 resolve shader: linear RGBA16F/RGBA8 buffer -> finished sRGB frame.
  const resolveGLSL = `#version 300 es
precision highp float;
uniform sampler2D sum;
uniform vec2 resolution;
uniform int frameIndex;
uniform float enabled, grain, halation, halationThreshold, vignette, aberration, dither;
uniform float saturation, shoulder, contrast, solidCover;
uniform vec3 lift, gamma, gain;
out vec4 pixel;

uint pcg3(uvec3 v) {
  v = v * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return v.z;
}

float rand01(uvec2 p, uint salt) {
  return float(pcg3(uvec3(p, salt))) * (1.0 / 4294967296.0);
}

vec3 fetchLinear(vec2 xy, ivec2 lim) {
  vec2 clamped = clamp(xy, vec2(0.0), vec2(lim));
  ivec2 i0 = ivec2(floor(clamped));
  ivec2 i1 = min(i0 + ivec2(1), lim);
  vec2 f = clamped - vec2(i0);
  vec3 c00 = texelFetch(sum, i0, 0).rgb;
  vec3 c10 = texelFetch(sum, ivec2(i1.x, i0.y), 0).rgb;
  vec3 c01 = texelFetch(sum, ivec2(i0.x, i1.y), 0).rgb;
  vec3 c11 = texelFetch(sum, i1, 0).rgb;
  return mix(mix(c00, c10, f.x), mix(c01, c11, f.x), f.y);
}

vec3 linearToSrgb(vec3 rgb) {
  vec3 c = max(rgb, vec3(0.0));
  return mix(12.92 * c, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c));
}

void main() {
  ivec2 lim = ivec2(resolution) - ivec2(1);
  vec2 coord = gl_FragCoord.xy - vec2(0.5);
  ivec2 ic = clamp(ivec2(floor(gl_FragCoord.xy)), ivec2(0), lim);
  vec3 rgb = texelFetch(sum, ic, 0).rgb;

  if (enabled < 0.5) {
    pixel = vec4(clamp(linearToSrgb(rgb), 0.0, 1.0), 1.0);
    return;
  }

  float effectMask = 1.0 - smoothstep(0.95, 1.0, solidCover);
  vec2 ndc = (gl_FragCoord.xy / resolution) * 2.0 - 1.0;
  float r2 = dot(ndc, ndc);

  // 1. Subtle radial chromatic aberration near frame edges.
  if (aberration * effectMask > 0.001 && r2 > 0.04) {
    vec2 shift = ndc * (aberration * effectMask * r2);
    rgb.r = fetchLinear(coord + shift, lim).r;
    rgb.b = fetchLinear(coord - shift, lim).b;
  }

  // 2. Optical highlight halation (small dual-ring scatter above threshold).
  if (halation * effectMask > 0.001) {
    vec3 halo = vec3(0.0);
    const vec2 ring[8] = vec2[8](
      vec2(1.0, 0.0), vec2(-1.0, 0.0), vec2(0.0, 1.0), vec2(0.0, -1.0),
      vec2(0.7071, 0.7071), vec2(-0.7071, 0.7071), vec2(0.7071, -0.7071), vec2(-0.7071, -0.7071)
    );
    float invSpan = 1.0 / max(0.001, 1.0 - halationThreshold);
    for (int i = 0; i < 8; i++) {
      vec3 s1 = texelFetch(sum, clamp(ic + ivec2(ring[i] * 3.0), ivec2(0), lim), 0).rgb;
      float l1 = dot(s1, vec3(0.2126, 0.7152, 0.0722));
      halo += s1 * clamp((l1 - halationThreshold) * invSpan, 0.0, 1.5) * 0.65;
      vec3 s2 = texelFetch(sum, clamp(ic + ivec2(ring[i] * 7.0), ivec2(0), lim), 0).rgb;
      float l2 = dot(s2, vec3(0.2126, 0.7152, 0.0722));
      halo += s2 * clamp((l2 - halationThreshold) * invSpan, 0.0, 1.5) * 0.35;
    }
    halo /= 8.0;
    float centerLuma = dot(rgb, vec3(0.2126, 0.7152, 0.0722));
    // Halation blooms from bright highlights into adjacent darker/midtone regions, never washing flat paper.
    float bloomGain = halation * effectMask * (1.0 - smoothstep(0.75, 0.90, centerLuma));
    rgb += halo * vec3(1.03, 0.99, 0.96) * bloomGain;
  }

  // 3. Look grading (lift / gamma / gain, contrast, saturation, normalized highlight shoulder).
  vec3 graded = max(vec3(0.0), (rgb + lift * effectMask) * mix(vec3(1.0), gain, effectMask));
  vec3 invGamma = mix(vec3(1.0), 1.0 / max(gamma, vec3(0.2)), effectMask);
  graded = pow(max(graded, vec3(0.0)), invGamma);
  float cAmt = mix(1.0, contrast, effectMask);
  graded = clamp((graded - 0.5) * cAmt + 0.5, 0.0, 4.0);
  float lumaG = dot(graded, vec3(0.2126, 0.7152, 0.0722));
  graded = mix(vec3(lumaG), graded, mix(1.0, saturation, effectMask));
  float sh = shoulder * effectMask;
  if (sh > 0.001) {
    vec3 hi = max(vec3(0.0), graded - 0.82);
    float norm = 1.0 + sh * 0.18;
    graded = (graded / (1.0 + sh * hi)) * norm;
  }
  rgb = max(vec3(0.0), graded);

  // 4. Restrained optical vignette.
  if (vignette * effectMask > 0.0001) {
    float vig = 1.0 - vignette * effectMask * smoothstep(0.65, 1.48, length(ndc));
    rgb *= vig;
  }

  // 5. Luminance-dependent film grain (peaks at midtones, converges to 0 at black & white).
  uvec2 up = uvec2(ic);
  uint fSalt = uint(max(0, frameIndex)) * 13u + 17u;
  if (grain * effectMask > 0.0001) {
    float l = clamp(dot(rgb, vec3(0.2126, 0.7152, 0.0722)), 0.0, 1.0);
    float midWeight = clamp(4.0 * l * (1.0 - l), 0.0, 1.0);
    float tpdf = rand01(up, fSalt + 1u) - rand01(up, fSalt + 3u);
    rgb += vec3(tpdf * grain * effectMask * midWeight);
  }

  // 6. sRGB encode + triangular-PDF 8-bit de-banding dither.
  vec3 srgb = clamp(linearToSrgb(rgb), 0.0, 1.0);
  if (dither > 0.0001) {
    float dNoise = (rand01(up, fSalt + 5u) - rand01(up, fSalt + 9u)) * (dither / 255.0);
    srgb = clamp(srgb + vec3(dNoise), 0.0, 1.0);
  }
  pixel = vec4(srgb, 1.0);
}`;

  function bindUniforms(gl, program) {
    const names = [
      "sum", "resolution", "frameIndex", "enabled", "grain", "halation",
      "halationThreshold", "vignette", "aberration", "dither", "saturation",
      "shoulder", "contrast", "solidCover", "lift", "gamma", "gain",
    ];
    return Object.fromEntries(names.map(n => [n, gl.getUniformLocation(program, n)]));
  }

  function applyUniforms(gl, u, config, { width, height, frameIndex = 0, solidCover = 0 }) {
    gl.uniform2f(u.resolution, width, height);
    gl.uniform1i(u.frameIndex, Math.max(0, Math.round(frameIndex)));
    gl.uniform1f(u.enabled, config.enabled ? 1 : 0);
    gl.uniform1f(u.grain, config.grain);
    gl.uniform1f(u.halation, config.halation);
    gl.uniform1f(u.halationThreshold, config.halationThreshold);
    gl.uniform1f(u.vignette, config.vignette);
    gl.uniform1f(u.aberration, config.aberration);
    gl.uniform1f(u.dither, config.dither);
    gl.uniform1f(u.saturation, config.look.saturation);
    gl.uniform1f(u.shoulder, config.look.shoulder);
    gl.uniform1f(u.contrast, config.look.contrast);
    gl.uniform1f(u.solidCover, solidCover);
    gl.uniform3fv(u.lift, config.look.lift);
    gl.uniform3fv(u.gamma, config.look.gamma);
    gl.uniform3fv(u.gain, config.look.gain);
  }

  const srgbDecode = Float32Array.from({ length: 256 }, (_, i) =>
    i < 11 ? i / 3294.6 : ((i / 255 + 0.055) / 1.055) ** 2.4);

  function linearToSrgbScalar(v) {
    const c = Math.max(0, v);
    return c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055;
  }

  // Deterministic CPU fallback matching the GLSL terminal finish pass.
  function apply2D(imageData, config, { frameIndex = 0, solidCover = 0 } = {}) {
    if (!config?.enabled) return imageData;
    const { width, height, data } = imageData;
    const src = new Float32Array(width * height * 3);
    for (let i = 0, p = 0; i < data.length; i += 4, p += 3) {
      src[p] = srgbDecode[data[i]];
      src[p + 1] = srgbDecode[data[i + 1]];
      src[p + 2] = srgbDecode[data[i + 2]];
    }
    const effectMask = 1 - O.smoothstep((solidCover - 0.95) / 0.05);
    const { grain, halation, halationThreshold, vignette, aberration, dither, look } = config;
    const fSalt = (Math.max(0, Math.round(frameIndex)) * 13 + 17) >>> 0;
    const invSpan = 1 / Math.max(0.001, 1 - halationThreshold);
    const sh = look.shoulder * effectMask;
    const shNorm = 1 + sh * 0.18;
    const cAmt = 1 + (look.contrast - 1) * effectMask;
    const sat = 1 + (look.saturation - 1) * effectMask;
    const sampleCh = (x, y, ch) => {
      const cx = Math.min(width - 1, Math.max(0, Math.round(x)));
      const cy = Math.min(height - 1, Math.max(0, Math.round(y)));
      return src[(cy * width + cx) * 3 + ch];
    };
    for (let y = 0; y < height; y++) {
      const ndcY = ((height - 1 - y + 0.5) / height) * 2 - 1;
      for (let x = 0; x < width; x++) {
        const ndcX = ((x + 0.5) / width) * 2 - 1;
        const r2 = ndcX * ndcX + ndcY * ndcY;
        const idx = (y * width + x) * 3;
        let r = src[idx], g = src[idx + 1], b = src[idx + 2];

        if (aberration * effectMask > 0.001 && r2 > 0.04) {
          const sx = ndcX * aberration * effectMask * r2;
          const sy = -ndcY * aberration * effectMask * r2;
          r = sampleCh(x + sx, y + sy, 0);
          b = sampleCh(x - sx, y - sy, 2);
        }

        if (halation * effectMask > 0.001) {
          const centerL = 0.2126 * r + 0.7152 * g + 0.0722 * b;
          const bloomGain = halation * effectMask * (1 - O.smoothstep((centerL - 0.75) / 0.15));
          if (bloomGain > 0.0005) {
            let hr = 0, hg = 0, hb = 0;
            const offsets = [[3, 0], [-3, 0], [0, 3], [0, -3], [5, 5], [-5, 5], [5, -5], [-5, -5]];
            for (const [ox, oy] of offsets) {
              const sx = Math.min(width - 1, Math.max(0, x + ox));
              const sy = Math.min(height - 1, Math.max(0, y + oy));
              const sIdx = (sy * width + sx) * 3;
              const sr = src[sIdx], sg = src[sIdx + 1], sb = src[sIdx + 2];
              const sl = 0.2126 * sr + 0.7152 * sg + 0.0722 * sb;
              const w = Math.min(1.5, Math.max(0, (sl - halationThreshold) * invSpan));
              hr += sr * w;
              hg += sg * w;
              hb += sb * w;
            }
            r += (hr / 8) * 1.03 * bloomGain;
            g += (hg / 8) * 0.99 * bloomGain;
            b += (hb / 8) * 0.96 * bloomGain;
          }
        }

        const ch = [r, g, b];
        for (let k = 0; k < 3; k++) {
          let v = Math.max(0, (ch[k] + look.lift[k] * effectMask) * (1 + (look.gain[k] - 1) * effectMask));
          const ig = 1 + (1 / look.gamma[k] - 1) * effectMask;
          v = v > 0 ? v ** ig : 0;
          v = Math.max(0, Math.min(4, (v - 0.5) * cAmt + 0.5));
          ch[k] = v;
        }
        const lg = 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
        for (let k = 0; k < 3; k++) {
          let v = lg + (ch[k] - lg) * sat;
          if (sh > 0.001) {
            const hi = Math.max(0, v - 0.82);
            v = (v / (1 + sh * hi)) * shNorm;
          }
          ch[k] = Math.max(0, v);
        }

        if (vignette * effectMask > 0.0001) {
          const vig = 1 - vignette * effectMask * O.smoothstep((Math.sqrt(r2) - 0.65) / 0.83);
          ch[0] *= vig;
          ch[1] *= vig;
          ch[2] *= vig;
        }

        const gy = height - 1 - y;
        if (grain * effectMask > 0.0001) {
          const l = Math.min(1, Math.max(0, 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2]));
          const midWeight = Math.min(1, Math.max(0, 4 * l * (1 - l)));
          const tpdf = hash3(x, gy, fSalt + 1) - hash3(x, gy, fSalt + 3);
          const delta = tpdf * grain * effectMask * midWeight;
          ch[0] += delta;
          ch[1] += delta;
          ch[2] += delta;
        }

        const dNoise = dither > 0.0001
          ? (hash3(x, gy, fSalt + 5) - hash3(x, gy, fSalt + 9)) * (dither / 255)
          : 0;
        const outIdx = (y * width + x) * 4;
        for (let k = 0; k < 3; k++) {
          const srgb = Math.min(1, Math.max(0, linearToSrgbScalar(ch[k]) + dNoise));
          data[outIdx + k] = Math.round(srgb * 255);
        }
      }
    }
    return imageData;
  }

  O.finish = Object.freeze({
    LOOKS,
    STYLE_DEFAULTS,
    STYLE_ALIASES,
    canonicalStyle,
    normalize,
    summary,
    hash3,
    resolveGLSL,
    bindUniforms,
    applyUniforms,
    apply2D,
  });
})();
