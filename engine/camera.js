(() => {
  // Plane in design pixels, optical axis through p.x, p.y. Angles in degrees.
  const vertex = `#version 300 es
uniform mat4 projection;
uniform vec3 angle;
uniform vec2 focus;
uniform vec2 size;
uniform float zoom;
out vec2 uv;
out float depth;
void main(){
 uv=vec2(gl_VertexID&1,gl_VertexID>>1);
 vec2 a=(uv*size-focus)*zoom;
 vec3 c=cos(angle),s=sin(angle);
 vec3 b=vec3(c.x*a.x,a.y,-s.x*a.x);
 vec3 v=vec3(b.x,c.y*b.y-s.y*b.z,s.y*b.y+c.y*b.z);
 v.xy=mat2(c.z,s.z,-s.z,c.z)*v.xy;
 depth=v.z;
 gl_Position=projection*vec4(v,1.);
}`;
  const fragment = `#version 300 es
precision highp float;
uniform sampler2D plate;
uniform vec2 size;
uniform float weight;
uniform vec2 travel;
in float depth;
in vec2 uv;
out vec4 pixel;
void main(){
 vec3 rgb=texture(plate,uv).rgb;
 float radius=min(3.8,abs(depth)*.009);
 if(radius>.35 || length(travel)>.5){
 for(int i=0;i<8;i++){
 float a=float(i)*2.4;
 // Fill gaps between temporal samples along the slide, in plate pixels.
 vec2 offset=vec2(cos(a),sin(a))*sqrt(float(i+1)/8.)*radius;
 float position=float(i/2+1)*(i%2==0 ? 1. : -1.)/9.;
 rgb+=texture(plate,uv+(offset+position*travel)/size).rgb;
 }
 rgb/=9.;
 }
 pixel=vec4(rgb,1.)*weight;
}`;
  function pipeline(g, W, H) {
    const program = g.createProgram();
    for (const [type, src] of [
      [g.VERTEX_SHADER, vertex],
      [g.FRAGMENT_SHADER, fragment],
    ]) {
      const shader = g.createShader(type);
      g.shaderSource(shader, src);
      g.compileShader(shader);
      if (!g.getShaderParameter(shader, g.COMPILE_STATUS))
        throw Error(g.getShaderInfoLog(shader));
      g.attachShader(program, shader);
    }
    g.linkProgram(program);
    if (!g.getProgramParameter(program, g.LINK_STATUS))
      throw Error(g.getProgramInfoLog(program));
    g.useProgram(program);
    const u = Object.fromEntries(
      ["projection", "angle", "focus", "zoom", "size", "weight", "travel"].map((k) => [
        k,
        g.getUniformLocation(program, k),
      ]),
    );
    const aspect = W / H,
      f = 1.38 * Math.max(W, H);
    g.uniformMatrix4fv(u.projection, false, [
      2 / (H * aspect),
      0,
      0,
      0,
      0,
      -2 / H,
      0,
      0,
      0,
      0,
      0,
      1 / f,
      0,
      0,
      0,
      1,
    ]);
    g.bindTexture(g.TEXTURE_2D, g.createTexture());
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR);
    for (const wrap of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T])
      g.texParameteri(g.TEXTURE_2D, wrap, g.CLAMP_TO_EDGE);
    g.enable(g.BLEND);
    return (src, p, i, travel) => {
      if (!i) {
        g.clearColor(1, 1, 1, 1);
        g.clear(g.COLOR_BUFFER_BIT);
      }
      g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA);
      g.uniform1f(u.weight, 1 / (1 + i));
      g.uniform2f(u.travel, travel.x, travel.y);
      g.uniform2f(u.size, src.width, src.height);
      g.uniform2f(u.focus, p.x, p.y);
      g.uniform3f(
        u.angle,
        ...[p.yaw, p.pitch, p.roll].map((x) => (x * Math.PI) / 180),
      );
      g.uniform1f(u.zoom, 1);
      g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, src);
      g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
    };
  }
  function shutter(t, sample, fps, active = false, slideSpeed = 0) {
    const p = sample(t),
      q = sample(t + 1 / fps);
    const speed = Math.hypot(
      (q.x - p.x) * p.zoom,
      (q.y - p.y) * p.zoom,
      650 * Math.log(q.zoom / p.zoom),
      10 * (q.roll - p.roll),
      4 * (q.yaw - p.yaw),
      4 * (q.pitch - p.pitch),
    );
    // Five taps centred on the frame. Shorten exposure on extreme pans.
    if (!active && speed <= 5) return [0];
    const step = Math.min(0.12, 1.6 / speed, 5 / slideSpeed) / fps;
    return [-2 * step, -step, 0, step, 2 * step];
  }
  function camera(canvas, W, H, force2D = false) {
    const plate = document.createElement("canvas");
    const pad = 160;
    plate.width = W + 2 * pad;
    plate.height = H + 2 * pad;
    const ctx = plate.getContext("2d", { alpha: false, willReadFrequently: true });
    const background = ctx.createRadialGradient(pad, pad, 0, pad, pad, W);
    background.addColorStop(0, "#FFFFFF");
    background.addColorStop(1, "#FCFCFD");
    const gl =
      !force2D &&
      canvas.getContext("webgl2", {
        preserveDrawingBuffer: true,
        alpha: false,
      });
    const output = gl ? pipeline(gl, W, H) : null;
    const flat = gl ? null : canvas.getContext("2d");
    canvas.dataset.renderer = gl ? "webgl2" : "2d";
    return (t, tl, paint, fps = 60) => {
      const motion = tl.slideVelocity?.(t) ?? { x: 0, y: 0 };
      const speed = Math.hypot(motion.x, motion.y) * tl.camera(t).zoom / fps;
      const sameShot = (dt) => !tl.peakCuts?.some(({ cut }) => (t < cut.at) !== (t + dt < cut.at));
      const offsets = shutter(t, tl.camera, fps, tl.blurring?.(t), gl ? speed : speed * 3)
        .map(dt => sameShot(dt) ? dt : 0);
      const step = offsets[3] ?? 0;

      offsets.forEach((dt, i) => {
        const time = Math.max(0, Math.min(tl.duration, t + dt)),
          p = tl.camera(time);
        ctx.save();
        ctx.fillStyle = background;
        ctx.fillRect(0, 0, plate.width, plate.height);
        // Centre the optical axis on the overscanned plate even for off-axis closeups.
        ctx.translate(plate.width / 2, plate.height / 2);
        ctx.scale(p.zoom, p.zoom);
        ctx.translate(-p.x, -p.y);
        paint(ctx, time, tl.at(time));
        ctx.restore();
        const travel = { x: motion.x * step * p.zoom, y: motion.y * step * p.zoom };
        p.x = plate.width / 2;
        p.y = plate.height / 2;
        if (gl) output(plate, p, i, travel);
        else {
          flat.save();
          flat.scale(canvas.width / W, canvas.height / H);
          if (!i) {
            flat.fillStyle = "white";
            flat.fillRect(0, 0, W, H);
          }
          flat.globalAlpha = 1 / (i + 1);
          flat.translate(W / 2, H / 2);
          flat.rotate((p.roll * Math.PI) / 180);
          flat.drawImage(plate, -p.x, -p.y);
          flat.restore();
        }
      });
    };
  }
  Object.assign(OilVideo, { camera, shutter });
})();
