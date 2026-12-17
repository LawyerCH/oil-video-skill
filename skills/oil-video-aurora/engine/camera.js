// Render bright-pass to a separate pyramid. Focus acts on the source image
// with an aperture bokeh kernel (highlight-preserving + micro chromatic shift),
// while the terminal pass adds deterministic film micro-grain, triangular
// anti-banding dither, and restrained cinema vignette.
OilVideo.lens = (canvas) => {
  const gl = canvas.getContext("webgl2", {
    alpha: false,
    preserveDrawingBuffer: true,
  });
  if (!gl) throw Error("WebGL2 unavailable");
  canvas.dataset.renderer = "WebGL2";
  const W = canvas.width,
    H = canvas.height;
  const vertex = `#version 300 es
  out vec2 uv;
  void main(){
    vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
    uv=p; gl_Position=vec4(2.*p-1.,0.,1.);
  }`;
  function program(body) {
    const p = gl.createProgram();
    for (const [type, src] of [
      [gl.VERTEX_SHADER, vertex],
      [
        gl.FRAGMENT_SHADER,
        `#version 300 es
    precision highp float;
    in vec2 uv;
    uniform sampler2D src, bright;
    uniform vec2 light;
    uniform float rays, aberration, invert;
    uniform float blur, bokeh, gain, peripheral, vertical, threshold;
    uniform float frameIndex, grainAmount, ditherAmount, vignetteAmount, finishEnabled;
    uniform vec2 resolution;
    out vec4 color;
    ` + body,
      ],
    ]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, src);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
        throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(p, shader);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS))
      throw Error(gl.getProgramInfoLog(p));
    return p;
  }
  const extract = program(`void main(){
    vec3 c=textureLod(src,uv,1.).rgb;
    color=vec4(c*smoothstep(threshold,min(1.,threshold+.56),max(c.r,max(c.g,c.b))),1.);
  }`);
  const compose = program(`
  float hash12(vec2 p, float seed){
    vec3 p3 = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973) + seed * .06180339);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }
  vec3 disk(sampler2D tex,vec2 p,float radius,float level){
    vec3 sum=textureLod(tex,p,level).rgb;
    vec2 v=vec2(radius,0.);
    for(int i=0;i<8;i++){
      sum+=textureLod(tex,p+v/resolution,level).rgb;
      v=mat2(.7071,.7071,-.7071,.7071)*v;
    }
    return sum/9.;
  }
  // Highlight-preserving circular/aperture bokeh disc with subtle RGB chromatic dispersion.
  vec3 apertureBokeh(sampler2D tex, vec2 p, float radius, float chroma){
    float lod = clamp(log2(max(1., radius * .28)), 0., 4.);
    vec3 acc = vec3(0.);
    vec3 wSum = vec3(0.);
    const float GOLDEN = 2.39996323;
    for(int i=0; i<24; i++){
      float fi = float(i) + .5;
      float rad = sqrt(fi / 24.);
      float ang = fi * GOLDEN;
      vec2 dir = vec2(cos(ang), sin(ang)) * rad;
      vec2 offR = dir * radius * (1. + chroma) / resolution;
      vec2 offG = dir * radius / resolution;
      vec2 offB = dir * radius * (1. - chroma) / resolution;
      float sr = textureLod(tex, clamp(p + offR, vec2(.001), vec2(.999)), lod).r;
      float sg = textureLod(tex, clamp(p + offG, vec2(.001), vec2(.999)), lod).g;
      float sb = textureLod(tex, clamp(p + offB, vec2(.001), vec2(.999)), lod).b;
      // Preserve luminous bokeh shapes: highlights keep stronger disc weight
      vec3 s = vec3(sr, sg, sb);
      vec3 w = vec3(1.) + 3.4 * pow(s, vec3(2.2));
      acc += s * w;
      wSum += w;
    }
    return acc / max(wSum, vec3(.0001));
  }
  void main(){
    vec2 p=vec2(uv.x,1.-uv.y);
    float unit=min(resolution.x,resolution.y)/1080.;
    float edge=resolution.x<resolution.y?abs(p.y-.5):abs(p.x-.5);
    float r=blur+unit*(peripheral*smoothstep(.44,.5,edge)+vertical*smoothstep(.94,1.,p.y));
    vec3 c;
    if(bokeh>.001 && r>.25){
      float bRad = max(r * 1.15, bokeh * 26. * unit);
      vec3 bk = apertureBokeh(src, p, bRad, .085 * bokeh);
      vec3 sharp = textureLod(src, p, 0.).rgb;
      c = mix(sharp, bk, clamp(bokeh * 1.15, 0., 1.));
    } else {
      c = r<.1 ? textureLod(src,p,0.).rgb : disk(src,p,.72*r,max(0.,log2(r)));
    }
    vec3 h=disk(bright,p,8.*unit+r,2.+log2(unit+r/8.))+.7*disk(bright,p,36.*unit,4.3+log2(unit));
    if(aberration>.001){
      vec2 delta=(p-.5)*2.*aberration/resolution;
      float lod = max(0., log2(max(1., r)));
      c.r=mix(c.r, textureLod(src,clamp(p+delta,vec2(.001),vec2(.999)),lod).r, .85);
      c.b=mix(c.b, textureLod(src,clamp(p-delta,vec2(.001),vec2(.999)),lod).b, .85);
    }
    if(rays>.001){
      float decay=1.;
      for(int i=1;i<=12;++i){
        c+=rays*.1*decay*textureLod(bright,mix(p,light,float(i)/13.),2.).rgb;
        decay*=.92;
      }
    }
    c=clamp(c+gain*h*(1.-c),0.,1.);
    if(finishEnabled>.5){
      // Restrained cinema edge vignette preserving true-black corners
      vec2 vp = (p - .5) * vec2(resolution.x / max(resolution.x, resolution.y), resolution.y / max(resolution.x, resolution.y)) * 2.;
      float vig = 1. - vignetteAmount * smoothstep(.42, 1.35, dot(vp, vp));
      c *= clamp(vig, .65, 1.);
      // Deterministic frame-indexed triangular PDF noise (zero bias)
      float fMod = mod(frameIndex, 4096.);
      float h1 = hash12(gl_FragCoord.xy, fMod * 1.37 + 11.3);
      float h2 = hash12(gl_FragCoord.xy + vec2(37.1, 17.9), fMod * 2.13 + 73.7);
      float tri = h1 - h2;
      // Luminance-weighted film micro-grain: peaks in midtones, vanishes in pure black/white
      float luma = dot(c, vec3(.2126, .7152, .0722));
      float midMask = 4. * luma * (1. - luma);
      c += grainAmount * midMask * tri;
      // Exact 1-LSB triangular anti-banding dither for smooth dark gradients
      c += ditherAmount * (tri / 255.);
      c = clamp(c, 0., 1.);
    }
    color=vec4(mix(c,1.-c,invert),1.);
  }`);
  function texture(unit) {
    gl.activeTexture(gl.TEXTURE0 + unit);
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
      gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    gl.texParameteri(
      gl.TEXTURE_2D,
      gl.TEXTURE_MIN_FILTER,
      gl.LINEAR_MIPMAP_LINEAR,
    );
    return t;
  }
  const source = texture(0);
  const glow = texture(1);
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RGBA,
    W / 2,
    H / 2,
    0,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    null,
  );
  const fb = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  gl.framebufferTexture2D(
    gl.FRAMEBUFFER,
    gl.COLOR_ATTACHMENT0,
    gl.TEXTURE_2D,
    glow,
    0,
  );
  // Upload one fully composed view at a time. The HDR target is never fed
  // back into the next frame. A single transfer precedes the bright pass.
  const hdr = gl.getExtension("EXT_color_buffer_float");
  const linear = program(`uniform float weight;
    void main(){
      vec3 c = texelFetch(src,ivec2(gl_FragCoord.xy),0).rgb;
      color = vec4(weight*mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c)),weight);
    }`);
  const transfer = program(`void main(){
    vec3 c=texelFetch(src,ivec2(gl_FragCoord.xy),0).rgb;
    color=vec4(mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c)),1.);
  }`);
  const buffer = gl.createFramebuffer(), sum = texture(0);
  if (hdr) {
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA16F,W,H,0,gl.RGBA,gl.HALF_FLOAT,null);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
  }
  function renderInto(dst, shader) {
    gl.bindFramebuffer(gl.FRAMEBUFFER,buffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,dst,0);
    gl.viewport(0,0,W,H);
    gl.useProgram(shader);
  }
  function upload(image) {
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D,source);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
  }
  function integrate(image,weight,first) {
    upload(image);
    renderInto(sum,linear);
    if (first) gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE,gl.ONE);
    gl.uniform1f(gl.getUniformLocation(linear,"weight"),weight);
    gl.drawArrays(gl.TRIANGLES,0,3);
    gl.disable(gl.BLEND);
  }
  const lens = (
    image,
    {
      lightX = 0.5,
      lightY = 0.5,
      rays = 0,
      invert = 0,
      aberration = 0,
      blur = 0,
      bokeh = 0,
      gain = 0.07,
      peripheral = 0,
      vertical = 0,
      threshold = 0.38,
      frameIndex = 0,
      grainAmount = 0.018,
      ditherAmount = 1.0,
      vignetteAmount = 0.14,
      finishEnabled = 1.0,
    },
  ) => {
    if (image) upload(image);
    else {
      gl.bindTexture(gl.TEXTURE_2D,sum);
      renderInto(source,transfer);
      gl.drawArrays(gl.TRIANGLES,0,3);
      gl.bindTexture(gl.TEXTURE_2D,source);
    }
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.useProgram(extract);
    gl.uniform1f(gl.getUniformLocation(extract, "threshold"), threshold);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.viewport(0, 0, W / 2, H / 2);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.activeTexture(gl.TEXTURE1);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.useProgram(compose);
    gl.uniform2f(gl.getUniformLocation(compose, "resolution"), W, H);
    gl.uniform1i(gl.getUniformLocation(compose, "bright"), 1);
    gl.uniform2f(gl.getUniformLocation(compose, "light"), lightX, lightY);
    for (const [key, n] of Object.entries({
      rays,
      invert,
      aberration,
      blur,
      bokeh,
      gain,
      peripheral,
      vertical,
      frameIndex,
      grainAmount,
      ditherAmount,
      vignetteAmount,
      finishEnabled,
    }))
      gl.uniform1f(gl.getUniformLocation(compose, key), n);
    gl.viewport(0, 0, W, H);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (gl.isContextLost() || gl.getError()) throw Error("lens failure");
  };
  if (hdr) lens.integrate = integrate;
  return lens;
};

// Measure the fastest corresponding corner, including offscreen endpoints.
// Recheck the actual midpoint grid after refinement to catch acceleration.
OilVideo.exposureTaps = ({track, shutter = OilVideo.continuity.shutter, ...clock}) => {
  let taps = shutter(clock);
  if (!track) return taps;
  const spacing = 1.1; // Leave headroom below 1.5 px for subpixel strokes.
  for (;;) {
    let previous, gap = 0;
    for (const {t} of taps) {
      const points = track(t);
      if (previous && points.length === previous.length) {
        for (let i=0;i<points.length;i++) {
          const [x,y] = points[i], [u,v] = previous[i];
          gap = Math.max(gap,Math.hypot(x-u,y-v));
        }
      }
      previous = points;
    }
    if (gap <= spacing) return taps;
    const count = Math.ceil(clock.taps*gap/spacing);
    if (!Number.isFinite(count) || count > 511) throw Error("discontinuous exposure track");
    clock.taps = count + (count % 2 === 0 ? 1 : 0);
    taps = shutter(clock);
  }
};

// Opaque scene views include their own masks. Spatial blends share one
// time sample and the same linear-light accumulator as temporal samples.
OilVideo.shutter = (source, lens, fps) => {
  const ctx = source.getContext("2d"), {width:w, height:h} = source;
  let sum, pixels;
  const decode = Float32Array.from({length:256}, (_,i) =>
    i <= 10 ? i/3294.6 : ((i/255+.055)/1.055)**2.4);
  const encode = Uint8ClampedArray.from({length:65536}, (_,i) =>
    255*(i <= 205 ? 12.92*i/65535 : 1.055*(i/65535)**(1/2.4)-.055));
  function accumulate(image,weight,first) {
    sum ??= new Float32Array(w*h*4);
    if (first) sum.fill(0);
    pixels = ctx.getImageData(0,0,w,h);
    const data = pixels.data;
    for (let i=0;i<data.length;i++) sum[i] += weight*decode[data[i]];
  }
  return (clock, shots, sample, finishUniforms = {}) => {
    const settings = {rays:0,lightX:0,lightY:0,invert:0,aberration:0,blur:0,bokeh:0,
      peripheral:0,vertical:0,gain:0,threshold:0};
    const taps = OilVideo.exposureTaps({...clock, fps});
    let first = true;
    for (const tap of taps) {
      tap.visibleContent = Object.create(null);
      for (const [pose,opacity] of shots(tap.t)) {
        if (!(opacity > 0)) continue;
        const weight = tap.weight * opacity;
        const fx = sample(pose, tap.dt === 0, opacity, tap);
        tap.evaluated = pose.at;
        (lens.integrate ?? accumulate)(source,weight,first);
        first = false;
        for (const k of Object.keys(settings)) settings[k] += weight*(fx[k] ?? 0);
      }
      tap.visibleKeys = Object.keys(tap.visibleContent);
    }
    if (sum) {
      for (let i=0;i<sum.length;i++)
        pixels.data[i] = encode[Math.min(65535,Math.round(65535*sum[i]))];
      ctx.putImageData(pixels,0,0);
    }
    lens(sum ? source : null, { ...settings, ...finishUniforms });
    return taps;
  };
};
