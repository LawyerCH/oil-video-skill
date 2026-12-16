(() => {
  // Inverse of project(), expressed as a column-major homography on screen offsets.
  // Rotate back, recover plane depth, then undo zoom and translate to world space.
  function inversePlane(p, W, H) {
    const [yaw, pitch, roll] = [p.yaw, p.pitch, p.roll].map(a => a * Math.PI / 180);
    const f = 1.38 * Math.max(W, H);
    function column(x, y) {
      const a = (x * Math.cos(roll) + y * Math.sin(roll)) / Math.cos(yaw);
      const b = (y * Math.cos(roll) - x * Math.sin(roll) - a * Math.sin(yaw) * Math.sin(pitch)) / Math.cos(pitch);
      const w = (a * Math.sin(yaw) * Math.cos(pitch) - b * Math.sin(pitch)) / f;
      return [a / p.zoom + p.x * w, b / p.zoom + p.y * w, w];
    }
    return [...column(1, 0), ...column(0, 1), p.x, p.y, 1];
  }
  function pivotPose(a, b, u, pivot, W, H) {
    const p = {};
    for (const k of Object.keys(a)) p[k] = (k === "zoom" ? OilVideo.lnLerp : OilVideo.lerp)(a[k], b[k], u);
    if (!pivot) return p;
    const start = OilVideo.project(pivot, a, W, H), end = OilVideo.project(pivot, b, W, H);
    const x = OilVideo.lerp(start.x, end.x, u) - W / 2, y = OilVideo.lerp(start.y, end.y, u) - H / 2;
    const m = inversePlane({ ...p, x: 0, y: 0 }, W, H);
    const w = x * m[2] + y * m[5] + 1;
    p.x = pivot.x - (x * m[0] + y * m[3]) / w;
    p.y = pivot.y - (x * m[1] + y * m[4]) / w;
    return p;
  }
  // A single side of the working plane. Lock precision gestures to the
  // front view, then reveal the same side once, without spring or drift.
  function studioTilt({ enter, exit, yaw = 0, pitch = 0, roll = 0, timing = "symmetric" }) {
    const valid = pair => Array.isArray(pair) && pair.length === 2 &&
      pair.every(Number.isFinite) && pair[0] < pair[1];
    if ((!enter && !exit) || (enter !== undefined && !valid(enter)) ||
      (exit !== undefined && !valid(exit)) || (enter && exit && enter[1] > exit[0]) ||
      ![yaw, pitch, roll].every(v => Number.isFinite(v) && Math.abs(v) < 90) ||
      !["symmetric", "snap", "settle"].includes(timing))
      throw RangeError("invalid studio tilt");
    const curve = timing === "symmetric" ? OilVideo.velocityCurve : OilVideo.ease[timing];
    const progress = (time, [a, b]) => curve((time - a) / (b - a));
    return time => {
      let weight;
      if (enter && time < enter[1]) weight = 1 - progress(time, enter);
      else if (exit && time > exit[0]) weight = progress(time, exit);
      else return { yaw: 0, pitch: 0, roll: 0 };
      return { yaw: yaw * weight, pitch: pitch * weight, roll: roll * weight };
    };
  }
  const vertex = `#version 300 es
void main(){
 vec2 uv=vec2(gl_VertexID&1,gl_VertexID>>1);
 gl_Position=vec4(uv*2.-1.,0.,1.);
}`;
  const fragment = `#version 300 es
precision highp float;
uniform sampler2D plate, maskGrid;
uniform vec2 screen, focus, slide;
uniform float zoom, fraction, cell, weight, depthBlur;
uniform mat3 current, before, after;
out vec4 pixel;
vec2 world(mat3 m, vec3 r){
 vec3 p=m*r;
 return p.xy/p.z;
}
void main(){
 vec2 screenXY=vec2(gl_FragCoord.x,screen.y-gl_FragCoord.y);
 vec3 ray=vec3(screenXY-screen*.5,1.);
 vec2 size=vec2(textureSize(plate,0));
 vec2 uv=(world(current,ray)-focus)*zoom/size+.5;
 // Inverse flow includes the radial zoom, local tangential roll and perspective.
 vec2 v=(world(before,ray)-world(after,ray)+slide)*zoom*fraction;
 int halfN=min(8,int(floor(length(v)/3.+.5)));
 vec3 rgb=texture(plate,uv).rgb;
 int count=1;
 for(int i=1;i<=halfN;i++){
   vec2 d=v*float(i)/float(2*halfN+1)/size;
   for(int j=-1;j<=1;j+=2){
     vec2 q=uv+float(j)*d;
     if(all(greaterThanEqual(q,vec2(0))) && all(lessThanEqual(q,vec2(1)))){
       rgb+=texture(plate,q).rgb;
       count++;
     }
   }
 }
 rgb/=float(count);
 // Homogeneous inverse depth equals one at the optical center.
 float radius=depthBlur*smoothstep(.025,.118,abs((current*ray).z-1.));
 if(radius>.01){
   vec2 a=radius*vec2(.89,.46)/size;
   vec2 b=radius*vec2(-.46,.89)/size;
   rgb=.36*rgb+.16*(texture(plate,uv+a).rgb+texture(plate,uv-a).rgb+
                    texture(plate,uv+b).rgb+texture(plate,uv-b).rgb);
 }
 if(cell>0.){
   vec4 m=texelFetch(maskGrid,ivec2(screenXY/cell),0);
   rgb=mix(rgb,m.rgb,m.a);
 }
 pixel=vec4(rgb,1.)*weight;
}`;
  const resolve = `#version 300 es
precision highp float;
uniform sampler2D sum;
out vec4 pixel;
void main(){
 vec3 rgb=texelFetch(sum,ivec2(gl_FragCoord.xy),0).rgb;
 pixel=vec4(mix(12.92*rgb,1.055*pow(rgb,vec3(1./2.4))-.055,step(vec3(.0031308),rgb)),1.);
}`;
  function pipeline(g, W, H) {
    function program(src) {
      const p = g.createProgram();
      for (const [type, code] of [[g.VERTEX_SHADER, vertex], [g.FRAGMENT_SHADER, src]]) {
        const shader = g.createShader(type);
        g.shaderSource(shader, code);
        g.compileShader(shader);
        if (!g.getShaderParameter(shader, g.COMPILE_STATUS)) throw Error(g.getShaderInfoLog(shader));
        g.attachShader(p, shader);
      }
      g.linkProgram(p);
      if (!g.getProgramParameter(p, g.LINK_STATUS)) throw Error(g.getProgramInfoLog(p));
      return p;
    }
    function texture(slot, filter) {
      const tex = g.createTexture();
      g.activeTexture(g.TEXTURE0 + slot);
      g.bindTexture(g.TEXTURE_2D, tex);
      for (const k of [g.TEXTURE_MIN_FILTER, g.TEXTURE_MAG_FILTER]) g.texParameteri(g.TEXTURE_2D, k, filter);
      for (const k of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T]) g.texParameteri(g.TEXTURE_2D, k, g.CLAMP_TO_EDGE);
      return tex;
    }
    const pass = program(fragment), display = program(resolve);
    const u = Object.fromEntries("plate maskGrid screen focus slide zoom fraction cell weight depthBlur current before after"
      .split(" ").map(k => [k, g.getUniformLocation(pass, k)]));
    const buffer = g.createFramebuffer();
    g.bindFramebuffer(g.FRAMEBUFFER, buffer);
    const sum = texture(2, g.NEAREST);
    const float = g.getExtension("EXT_color_buffer_float");
    g.texStorage2D(g.TEXTURE_2D, 1, float ? g.RGBA16F : g.RGBA8, W, H);
    g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, sum, 0);
    if (g.checkFramebufferStatus(g.FRAMEBUFFER) !== g.FRAMEBUFFER_COMPLETE) throw Error("incomplete camera buffer");
    g.useProgram(display);
    g.uniform1i(g.getUniformLocation(display, "sum"), 2);
    g.useProgram(pass);
    g.uniform2f(u.screen, W, H);
    g.uniform1i(u.maskGrid, 1);
    texture(1, g.NEAREST);
    g.texStorage2D(g.TEXTURE_2D, 1, g.SRGB8_ALPHA8, 1, 1);
    let grid = null;
    texture(0, g.LINEAR);
    return (src, p, i, taps, left, right, slide, fraction, mask, depthBlur) => {
      if (!i) {
        g.useProgram(pass);
        g.bindFramebuffer(g.FRAMEBUFFER, buffer);
        g.clearColor(0, 0, 0, 0);
        g.clear(g.COLOR_BUFFER_BIT);
        g.enable(g.BLEND);
        g.blendFunc(g.ONE, g.ONE);
      }
      g.uniform1f(u.depthBlur, depthBlur);
      g.uniform1f(u.weight, taps[i].weight);
      g.uniform1f(u.cell, mask?.overlay ? 1 : mask?.d ?? 0);
      if (mask) {
        if (!grid) grid = texture(1, g.NEAREST);
        g.activeTexture(g.TEXTURE1);
        if (mask.overlay) g.texImage2D(g.TEXTURE_2D, 0, g.SRGB8_ALPHA8, g.RGBA, g.UNSIGNED_BYTE, mask.overlay);
        else g.texImage2D(g.TEXTURE_2D, 0, g.SRGB8_ALPHA8, mask.cols, mask.rows, 0, g.RGBA, g.UNSIGNED_BYTE, mask.rgba);
        g.activeTexture(g.TEXTURE0);
      }
      g.uniform2f(u.focus, p.x, p.y);
      g.uniform1f(u.zoom, p.zoom);
      g.uniform1f(u.fraction, fraction);
      g.uniform2f(u.slide, slide.x, slide.y);
      for (const [key, pose] of [["current", p], ["before", left], ["after", right]])
        g.uniformMatrix3fv(u[key], false, inversePlane(pose, W, H));
      g.texImage2D(g.TEXTURE_2D, 0, g.SRGB8_ALPHA8, g.RGBA, g.UNSIGNED_BYTE, src);
      g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
      if (i + 1 === taps.length) {
        g.disable(g.BLEND);
        g.bindFramebuffer(g.FRAMEBUFFER, null);
        g.useProgram(display);
        g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
      }
    };
  }
  function flatPipeline(canvas, W, H) {
    const flat = canvas.getContext("2d", { willReadFrequently: true });
    const sum = new Float32Array(W * H * 4);
    const decode = Float32Array.from({ length: 256 }, (_, i) =>
      i < 11 ? i / 3294.6 : ((i / 255 + .055) / 1.055) ** 2.4);
    const encode = Uint8ClampedArray.from({ length: 65536 }, (_, i) =>
      255 * (i < 206 ? 12.92 * i / 65535 : 1.055 * (i / 65535) ** (1 / 2.4) - .055));
    return (src, p, index, taps, left, right, slide, fraction, mask) => {
      flat.save();
      flat.translate(W / 2, H / 2);
      flat.rotate(p.roll * Math.PI / 180);
      flat.drawImage(src, -src.width / 2, -src.height / 2);
      flat.restore();
      if (mask?.overlay) flat.drawImage(mask.overlay, 0, 0);
      else if (mask) OilVideo.fillGrid(flat, mask);
      if (taps.length === 1) return;
      const frame = flat.getImageData(0, 0, W, H), bytes = frame.data;
      const last = index + 1 === taps.length;
      for (let j = 0; j < bytes.length; j++) {
        sum[j] = (index ? sum[j] : 0) + decode[bytes[j]] * taps[index].weight;
        if (last) bytes[j] = encode[Math.min(65535, Math.round(sum[j] * 65535))];
      }
      if (last) flat.putImageData(frame, 0, 0);
    };
  }
  function shutter(t, sample, fps, active = false, slideSpeed = 0) {
    const a = sample(t - .5 / fps), b = sample(t + .5 / fps);
    const speed = Math.hypot((b.x - a.x) * a.zoom, (b.y - a.y) * a.zoom,
      900 * Math.log(b.zoom / a.zoom), 16 * (b.roll - a.roll), 6 * (b.yaw - a.yaw), 6 * (b.pitch - a.pitch));
    const count = active || speed > 5 || slideSpeed > 5 ? 5 : speed > 1 ? 3 : 1;
    return Array.from({ length: count }, (_, i) => (i - (count - 1) / 2) / (2 * count * fps));
  }
  function camera(canvas, W, H, force2D = false, paper) {
    const plate = document.createElement("canvas"), pad = 160;
    plate.width = W + 2 * pad;
    plate.height = H + 2 * pad;
    const ctx = plate.getContext("2d", { alpha: false, willReadFrequently: true });
    const background = ctx.createRadialGradient(pad, pad, 0, pad, pad, W);
    background.addColorStop(0, paper ?? "#FFFFFF");
    background.addColorStop(1, paper ?? "#FCFCFD");
    const gl = !force2D && canvas.getContext("webgl2", { preserveDrawingBuffer: true, alpha: false });
    const output = gl ? pipeline(gl, W, H) : flatPipeline(canvas, W, H);
    canvas.dataset.renderer = gl ? "webgl2" : "2d";
    return (t, tl, paint, fps = 60) => {
      const { duration, loop } = tl;
      const plan = tl.plan ?? OilVideo.continuity.compile({ fps, loop, frames: Math.round(duration * fps), bridges: tl.bridges });
      const pose = time => tl.camera(loop ? ((time % duration) + duration) % duration : Math.min(duration, Math.max(0, time)));
      const motion = tl.slideVelocity(t);
      const active = plan.activeAt(t).length || tl.blurring(t);
      const count = shutter(t, pose, fps, active, Math.hypot(motion.x, motion.y) / fps).length;
      const sliding = count > 1 && Boolean(motion.x || motion.y);
      const taps = plan.shutter({ t, taps: count, angle: sliding ? 96 : 180 });
      // Keep the shader's flow estimates on the same side as each exposure.
      const cuts = plan.bridges.filter(b => b.kind === "cut" || b.kind === "worldCut");
      for (const [i, tap] of taps.entries()) {
        const time = tap.t, p = tl.camera(time), state = tl.at(time);
        const neighbor = offset => {
          const other = time + offset;
          const crosses = edge => Math.min(time, other) < edge && Math.max(time, other) >= edge;
          return cuts.some(b => crosses(b.atFrame / fps) || (loop && !b.atFrame && crosses(duration)))
            ? p : pose(other);
        };
        ctx.save();
        ctx.fillStyle = background;
        ctx.fillRect(0, 0, plate.width, plate.height);
        ctx.translate(plate.width / 2, plate.height / 2);
        ctx.scale(p.zoom, p.zoom);
        ctx.translate(-p.x, -p.y);
        const mask = paint(ctx, time, state, tap.dt === 0, tap, p);
        ctx.restore();
        tap.evaluated = state.time;
        if (mask) tap.mask = { key: mask.key, coverage: mask.coverage, minimum: Math.min(...mask.blocks) };
        // Temporal taps already integrate slide motion. Do not smear the plate twice.
        const v = sliding ? { x: 0, y: 0 } : tl.slideVelocity(time);
        output(plate, p, i, taps, neighbor(-.5 / fps), neighbor(.5 / fps),
          { x: v.x / fps, y: v.y / fps }, sliding ? 0 : .5 / count, mask, sliding ? 0 : tl.depthBlur ?? 0);
      }
      return taps;
    };
  }
  Object.assign(OilVideo, { camera, shutter, pivotPose, inversePlane, studioTilt });
})();
