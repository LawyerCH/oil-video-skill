const { mount, rail, phase } = OilVideo.three;
const tau = 2 * Math.PI;
const ratio = new URLSearchParams(location.search).get("ratio") || "16:9";
const portrait = ratio === "9:16" || ratio === "3:4";
const fit = { "16:9": 1, "9:16": 1.16, "1:1": 1.36, "3:4": 1.47 }[ratio];
const side = portrait ? 74 : -19;
const track = rail([
  [0, 76, 13, 1.72, -24, .88, .25, .04],
  [1.5, 55, 22, 2.22, -10, .78, .32, .51],
  [2.65, 27, 12, 4.65, 12],
  [4.15, -68, 8, 7.1 * fit, side],
  [5.35, -80, -9, 7.4 * fit, side + 13],
  [6.1, -38, -18, 4.75, 18],
  [7.1, 0, 0, 2.12, 0, 0, 0, .68],
  [8, 0, 0, 2.36, 0, 0, 0, .68],
  [9.3, 30, 14, 6.55, -10, 0, .43, 0],
  [11, 35, 12, 6.7, -10, 0, .43, 0],
]);
mount({
  duration: 11, track, bgm: "kinetic-beat",
  beatPlan: ["groove", "breath", "burst", "burst", "hold", "breath"].map((kind, i) =>
    ({ t: [0, 1.5, 3, 6, 7, 8.5][i], kind })),
  events: [
    ...[.12, .31, .47, .6, .72, .83, .94, 1.07, 1.23, 1.45].map((t, i) =>
      ({ type: "key", t, freq: 710 + 35 * i, pan: .4 - .08 * i, gain: .64 })),
    { type: "slide", t: 1.71, duration: .63, pan: .5, endPan: -.35 },
    { type: "tone", t: 2.5, freq: 392 },
    { type: "grab", t: 3 },
    { type: "sheen", t: 4, freq: 784 },
    { type: "click", t: 6 },
    { type: "glide", t: 6.35, duration: .55 },
    { type: "grab", t: 7.08 }, { type: "click", t: 7.5 },
    { type: "release", t: 7.88 },
    { type: "tone", t: 9, freq: 523.25 }, { type: "sheen", t: 9.25, freq: 784 },
  ],
  sfxEvents: [
    OilVideo.sfx("whoosh-medium-soft", { key: "split", atFrame: 184, gainDb: -10, duration: .62 }),
    OilVideo.sfx("reverse-whoosh-short-soft", { key: "dock", atFrame: 335, gainDb: -11, duration: .33 }),
    OilVideo.sfx("boom-hit-soft", { key: "lock", atFrame: 360, gainDb: -11, lowpass: 2100 }),
  ],
  setup({ T, mesh, material, scene, camera, lights, paint, aspect }) {
    scene.background = paint(1024, 1024, c => {
      const g = c.createRadialGradient(270, 70, 50, 330, 40, 1050);
      g.addColorStop(0, "#526577");
      g.addColorStop(.55, "#202936");
      g.addColorStop(1, "#090b11");
      c.fillStyle = g;
      c.fillRect(0, 0, 1024, 1024);
    });
    const silver = material(0xc9cdd4, .89, .23);
    const graphite = material(0x34363b, .66, .38);
    const ink = material(0x131419, .35, .45);
    const copper = material(0xff5312, .48, .24);
    const orange = new T.MeshBasicMaterial({ color: 0xff6016 });
    const white = new T.MeshBasicMaterial({ color: 0xfff6ee });
    function group() {
      const part = new T.Group();
      scene.add(part);
      return part;
    }
    const back = group(), grip = group(), cells = [group(), group(), group()], front = group();
    // Closed radial section with two chamfers on each exposed rim.
    function barrel(parent, z, length, outer, inner, surface, bevel = .012) {
      const a = z - length / 2, b = z + length / 2, r = bevel;
      const profile = [[inner, a], [outer - r, a], [outer, a + r], [outer, b - r],
        [outer - r, b], [inner, b], [inner, a]];
      const lathe = new T.LatheGeometry(profile.map(p => new T.Vector2(...p)), 192);
      mesh(lathe, surface, parent).rotation.x = Math.PI / 2;
    }
    function marks(parent, n, radius, z, size, surface) {
      const ticks = new T.InstancedMesh(new T.BoxGeometry(...size), surface, n);
      const pen = new T.Object3D();
      for (let i = 0; i < n; i++) {
        const angle = i * tau / n;
        pen.rotation.z = angle;
        pen.position.set(-radius * Math.sin(angle), radius * Math.cos(angle), z);
        pen.updateMatrix();
        ticks.setMatrixAt(i, pen.matrix);
      }
      parent.add(ticks);
    }
    barrel(back, -.8, .16, .87, .53, silver);
    barrel(back, -.66, .12, .96, .56, ink);
    barrel(back, -.57, .055, .973, .56, copper);
    barrel(back, -.44, .2, .956, .56, silver);
    barrel(grip, -.088, .49, .98, .84, ink);
    marks(grip, 144, .988, -.093, [.026, .037, .43], graphite);
    barrel(front, .187, .042, .961, .84, orange, .005);
    barrel(front, .343, .26, 1, .84, silver);
    barrel(front, .49, .03, .994, .84, graphite, .004);
    barrel(front, .57, .12, .984, .84, graphite);
    marks(front, 180, .99, .57, [.017, .018, .09], silver);
    barrel(front, .716, .17, .965, .68, ink);
    barrel(front, .79, .04, .966, .93, silver, .006);
    barrel(front, .805, .012, .696, .678, copper, .003);
    marks(front, 120, .9, .803, [.008, .026, .005], white);
    marks(front, 12, .894, .804, [.012, .053, .006], orange);
    const scale = paint(4096, 192, c => {
      c.fillStyle = "#151618";
      c.font = "bold 70px Helvetica Neue, sans-serif";
      c.textAlign = "center";
      for (let i = 0; i < 16; i++) {
        c.fillText(["1.4", "2", "2.8", "4", "5.6", "8", "11", "16"][i % 8], i * 256 + 128, 155);
        for (let j = -2; j <= 2; j++)
          c.fillRect(i * 256 + 125 + j * 51.2, 0, 6, j ? 30 : 62);
      }
    });
    const dial = mesh(new T.CylinderGeometry(1.002, 1.002, .219, 192, 1, true),
      new T.MeshBasicMaterial({ map: scale, transparent: true }), front);
    dial.rotation.x = -Math.PI / 2;
    dial.position.z = .343;
    const lettering = paint(2048, 2048, c => {
      c.translate(1024, 1024);
      c.fillStyle = "#e7e7e3";
      c.font = "bold 71px Helvetica Neue, sans-serif";
      c.textAlign = "center";
      for (const [i, word] of ["I R I S", "50 mm", "1 : 1.4", "Nº 001"].entries()) {
        [...word].forEach((letter, j) => {
          c.save();
          c.rotate(i * tau / 4 + (j - (word.length - 1) / 2) * .071);
          c.fillText(letter, 0, -812);
          c.restore();
        });
      }
    });
    mesh(new T.RingGeometry(.7, .95, 192), new T.MeshBasicMaterial({
      map: lettering, transparent: true }), front).position.z = .806;
    cells.forEach((cell, i) => {
      const z = -.25 + .19 * i;
      barrel(cell, z, .098, .8, .53, i === 1 ? copper : silver);
      barrel(cell, z, .107, .59, .5, ink);
      const pane = mesh(new T.SphereGeometry(.51, 80, 40),
        new T.MeshStandardMaterial({ color: 0x306b8a, metalness: .84, roughness: .13 }), cell);
      pane.scale.z = .16;
      pane.position.z = z;
    });
    // Curved optical coating. The pupil and the reflected strip lights share lens space.
    const glass = new T.ShaderMaterial({
      uniforms: { pupil: { value: .2 } },
      vertexShader: `
        varying vec2 xy;
        varying vec3 view;
        void main(){
          xy=position.xy/.685;
          view=cameraPosition-(modelMatrix*vec4(position,1.)).xyz;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader: `
        varying vec2 xy;
        varying vec3 view;
        uniform float pupil;
        void main(){
          vec2 p=xy;
          float r=length(p), a=atan(p.y,p.x);
          float sector=6.2831853/9.;
          float angle=mod(a+pupil+sector*.5,sector)-sector*.5;
          float iris=smoothstep(pupil,pupil+.004,r*cos(angle));
          float blade=fract((a+1.8*r-pupil)/sector);
          vec3 col=vec3(.008,.016,.03)*iris*(.4+blade);
          col+=vec3(.004,.026,.036)*smoothstep(.48,.9,r);
          vec2 q=p-normalize(view).xy*.62;
          float flare=length((q-vec2(-.24,.39))*vec2(.74,1.));
          col+=vec3(.05,.23,.42)*exp(-6.*flare);
          col+=vec3(.16,.65,.85)*exp(-65.*abs(length(q+.06)-.7))*max(0.,q.y);
          col+=vec3(.28,.047,.18)*exp(-17.*abs(length(q-.08)-.81))*max(0.,-q.y);
          vec2 s=mat2(.83,-.55,.55,.83)*q;
          col+=vec3(.52,.85,.95)*(1.-smoothstep(.09,.12,abs(s.x+.13)))
            *(1.-smoothstep(.032,.047,abs(s.y-.5)));
          col+=vec3(.08,.49,.68)*exp(-280.*dot(q+.31,q+.31));
          col*=1.-smoothstep(.84,1.,r);
          gl_FragColor=vec4(col,1.);
          #include <colorspace_fragment>
        }`,
    });
    mesh(new T.CircleGeometry(.685, 192), glass, front).position.z = .756;
    const title = paint(1536, 308, c => {
      c.textAlign = "center";
      c.fillStyle = "#f7f6f2";
      c.font = "bold 182px Helvetica Neue, sans-serif";
      c.fillText("I R I S", 768, 166);
      c.fillStyle = "#ff8845";
      c.font = "bold 50px monospace";
      c.fillText("50 MM   /   F 1.4", 768, 272);
    });
    scene.add(camera);
    const signature = mesh(new T.PlaneGeometry(.55, .11),
      new T.MeshBasicMaterial({ map: title, transparent: true, depthTest: false }), camera);
    signature.renderOrder = 5;
    return t => {
      const open = phase(t, 3, 4.12) - phase(t, 5.37, 6);
      back.position.z = -1.55 * open;
      grip.position.z = -1.43 * open;
      cells.forEach((cell, i) => cell.position.z = (i - 1) * .69 * open);
      front.position.z = 1.52 * open;
      front.rotation.z = -.82 * (1 - phase(t, -.36, 1.93)) + .69 * open;
      grip.rotation.z = 1.5 * phase(t, .1, 2.7) - open;
      glass.uniforms.pupil.value = .52 - .41 * (phase(t, 7.08, 7.5) - phase(t, 7.54, 7.88));
      lights.key.position.x = -5 + 6 * Math.sin(t * .85);
      const reveal = phase(t, 8.85, 9.45);
      signature.material.opacity = reveal;
      signature.position.set(0, .201 / Math.min(1, aspect) - .027 * (1 - reveal), -1);
    };
  },
});
