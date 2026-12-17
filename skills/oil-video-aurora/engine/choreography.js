// Recipes for the existing capsule, particle, pulse and screen painters.
// Cue times are relative seconds. Fractional shutter times are never snapped.
(() => {
  const O=OilVideo, {lerp,clamp,velocityCurve:curve,ease}=O;
  const {min,max,sin,cos,PI}=Math;
  const mix=(a,b,t)=>O.continuity.color(a,b,t).slice(0,7);
  const blend=(a,b,t)=>a.map((v,i)=>lerp(v,b[i],t));
  const hash=i=>{const v=sin(77.123*i)*43758.5453;return v-Math.floor(v)};
  const range=(t,a,b)=>ease.smooth((t-a)/(b-a));
  const fade=O.fade=(s,alpha,fn)=>{
    if (!(alpha>0)) return;
    s.ctx.save();
    s.ctx.globalAlpha*=clamp(alpha);
    try {fn()} finally {s.ctx.restore()}
  };
  O.opticalCenter=s=>s.w/2-.032*s.d;
  O.shade=(s,y,r,amount)=>{
    const c=s.ctx, g=c.createLinearGradient(0,y-r,0,y+r);
    for (const [at,tint] of [[0,"00"],[.35,"CD"],[.65,"CD"],[1,"00"]])
      g.addColorStop(at,s.background+tint);
    fade(s,amount,()=>{ c.fillStyle=g; c.fillRect(0,y-r,s.w,2*r) });
  };
  O.macroRig=(duration=1)=>[
    {t:0,z:-1.1,yaw:14,pitch:-4,focus:.9,aperture:1.6},{t:duration,z:-.9},
  ];

  O.fieldRig=()=>[
    ...O.macroRig(.7),
    {t:.85,z:-3.5,yaw:4,pitch:0,focus:3.5,aperture:.58},
    {t:1.6,z:-3.26,yaw:23,pitch:7,focus:2.55},
    {t:2.02,z:-3.05,yaw:28,pitch:7,focus:2.38},
    {t:3.03,z:-3.05,yaw:28,pitch:7,focus:2.38},
    {t:3.57,z:-1.97,yaw:17,pitch:4,focus:1.12},
    {t:3.68,z:-1.97,yaw:17,pitch:4,focus:1.12},
    {t:4.02,z:-2.79,yaw:8,pitch:4,focus:2.15},
    {t:4.2,z:-2.79,yaw:4,pitch:6,focus:2.38,aperture:.79},
    {t:4.67,z:-2.55,yaw:-8,pitch:31,roll:-4,focus:3.4},
    {t:5.1,z:-1.8,yaw:-8,pitch:16,roll:0,focus:4.5,aperture:1.25},
    {t:5.61,z:-1.8,yaw:-8,pitch:16,roll:0,focus:4.5,aperture:1.25},
    {t:6.52,z:-1.47,yaw:0,pitch:15,focus:1.84},
    {t:7.17,z:-1.24,yaw:10,pitch:11,focus:1.2},
    {t:8.27,z:-1.24,yaw:10,pitch:11,focus:1.2},
    {t:9,z:-2.23,focus:2.23,yaw:0,pitch:0},
    {t:10.67,z:-2.7,focus:2.7},
    {t:11.28,z:-2.7,focus:2.7},
    {t:12.4,z:-2.15,focus:2.15},
    {t:13.4,z:-1.8,focus:1.8},
    {t:15,z:-1.1,yaw:14,pitch:-4,focus:.9,aperture:1.6},
  ];

  // The hotspot is the fixed point of the capsule-to-ring contraction.
  O.launch=(s,{time:t,hit,fold,title,sub,label,ink,ice,steel,key})=>{
    const {ctx:c,w,h,d,colors:[cyan,violet,rose]}=s;
    const x=O.opticalCenter(s), y=.515*h, hot=[x+.277*d,y+.016*d];
    const f=(t-fold)*60, curl=curve((f+10)/21), press=O.press(t-hit);
    const X0=.065*d+(w*1.14+d*.06*ease.smooth(t))/2;
    const rect=O.continuity.morphRect({x:X0,y,w:2*(X0-.065*d),h:.36*d,angle:-.13},
      {x:hot[0],y:hot[1],w:.24*d,h:.24*d,angle:0},{u:(f+10)/21});
    const strength=1-range(f,-9,9), front=range(t,hit-.094,hit+.075);
    // Keep pale ink until the beam reaches the glyph, then reverse the contrast.
    const inkAt=u=>mix(ice,ink,range(front,u+.068,u+.156));
    fade(s,strength,()=>{
      s.glow(.14*w,y+.12*d,w,.62*h,cyan,.16);
      s.glow(.84*w,y-.08*d,w,.54*h,violet,.31);
      s.glow(.51*w,y+.16*d,.74*d,.095*d,violet,.7);
      s.glow(...hot,.8*w,.74*h,ice,.32*Math.exp(-((t-hit-.08)**2)/.013));
      c.save();
      c.translate(rect.x,rect.y);
      c.rotate(rect.angle);
      c.translate(-rect.x,-rect.y);
      s.pillButton({key,x:rect.x,y:rect.y,w:rect.w,h:rect.h,hit:s.t+hit-t,
        compression:.06,bleed:true,colors:[cyan,violet],bevel:{accent:rose},
        sparkle:{x:lerp(x-.155*d,rect.x,curl),size:.062*d*(1-curl),color:inkAt(.39)}});
      c.translate(rect.x,rect.y);
      c.scale(1-.05*press,1-.06*press);
      c.translate(-rect.x,-rect.y);
      const beam=x+d*(front-.55)*1.25;
      fade(s,.38*sin(PI*front)**2,()=>{
        c.beginPath();
        c.roundRect(rect.x-rect.w/2,rect.y-rect.h/2,rect.w,rect.h,rect.h/2);
        c.clip();
        const g=c.createLinearGradient(beam-.14*d,y,beam+.14*d,y-.05*d);
        g.addColorStop(0,cyan+"00"); g.addColorStop(.5,ice); g.addColorStop(1,cyan+"00");
        c.fillStyle=g;
        c.fillRect(0,y-d,w,2*d);
      });
      fade(s,1-range(f,-10,0),()=>s.kineticText({key:key+"/label",text:label,y,
        size:.128*d,x:x+.078*d,color:inkAt(.405),weight:700,spacing:.006*d}));
      c.restore();
      const line=y-min(.475*d,.363*h);
      fade(s,1-range(f,-9,4),()=>{
        s.kineticText({key:key+"/name",text:title,x,y:line,size:.101*d,weight:700,color:ice,spacing:-.003*d});
        s.kineticText({key:key+"/sub",text:sub,x,y:line+.099*d,size:.045*d,color:steel,weight:500,spacing:.008*d});
      });
      fade(s,1-range(f,-5,6),()=>{
        const path=[[-1,x+.255*d,y+.267*d],[.18,x+.255*d,y+.267*d],[.25,x+.27*d,y+.276*d],
          [hit,...hot,x+.355*d,y+.035*d]];
        const [px,py]=O.pointer(t,path);
        s.record(key+"/pointer","pointer",px,py,.139*d,.139*d,{host:key});
        O.drawCursor(c,{colors:[cyan,violet],t,hit,size:.139*d,path});
      });
      for (const [u,v,r,color] of [[.075,.788,.06,cyan],[.94,.14,.043,violet],[.87,.815,.021,rose]])
        fade(s,.23,()=>{
          c.filter="blur("+d*.015+"px)";
          c.fillStyle=color;
          c.beginPath();
          c.arc((u+.018*t)*w,v*h,r*d,0,2*PI);
          c.fill();
        });
    });
    fade(s,range(f,-8,3)*(1-range(f,6,19)),()=>{
      c.save();
      c.translate(rect.x,rect.y);
      c.rotate(rect.angle);
      c.strokeStyle=cyan;
      c.lineWidth=.009*d;
      c.shadowBlur=.024*d; c.shadowColor=cyan;
      c.beginPath();
      c.roundRect(-rect.w/2,-rect.h/2,rect.w,rect.h,rect.h/2);
      c.stroke();
      c.restore();
    });
    return hot;
  };

  // 'phase' flows through both morphs. Terrain uses a fixed 96×64 subset.
  O.field=(s,{key,hot,age,ridge,phase,energy=1})=>{
    const {w,h,d}=s;
    const expand=range(age,0,.52), open=range(age,.17,.93);
    const approach=curve((ridge+.21)/.42);
    const p=curve((ridge+.24)/.68);
    const drift=range(age,.27,.64)*(1-range(age,.64,1.24));
    const x=lerp(lerp(hot[0],O.opticalCenter(s),expand),w*.5,p)+.265*w*drift;
    const y=lerp(lerp(hot[1],h*.455,expand),h*.545,approach)-.22*h*drift
      +.183*h*range(ridge,.22,.78)*(1-range(ridge,1.45,2.09));
    // Allow the contracting silhouette to clear both edges of shorter frames.
    const inset=.21+.08*range(d/max(w,h),.75,1);
    const fit=1-inset*range(d/h,.57,.75)*range(ridge,-1.25,-.73)*(1-range(ridge,.52,1.28));
    const q=ridge-1.43;
    const shape=open<1 ? "rings":"sphere";
    s.points({key,pool:true,count:9000,shape,morph:open<1?"sphere":"terrain",progress:open<1?open:p,
      bleed:true,phase,x,y,radius:d*fit*lerp(.09,.45,expand)*(1-.4*range(ridge,-.55,-.19)*(1-range(ridge,.09,.53))),fixedPalette:true,intensity:energy,
      wave:3.6-3.15*range(q,0,1.8),ridges:range(q,0,1.6)});
  };

  // The selected tab faces the viewer. Its printed swatches are projected
  // with the same depth convention as tabs(), before extending into a grid.
  O.tabOrigins=(s,{x,y,w=.68*s.d,h=.158*s.d,depth=.38,count=3})=>{
    const k=s.cam.f/(s.cam.f-.4*depth*s.d);
    return Array.from({length:count},(_,j)=>[x+(.4*w-(count-j-1)*h*.34)*k,y]);
  };
  // The shutter probe and painter share the exact same indexed projections.
  O.relayMesh=(s,{time,origins,screen})=>{
    const {w,h,d}=s, f=time*60, cols=7, rows=6, y=.565*h;
    const stretch=curve((f+10)/19), gather=curve((f-5)/18), open=curve((f-20)/18);
    const plane=O.screenPlane({...screen,f:s.cam.f});
    return Array.from({length:rows*cols},(_,i)=>{
      const j=i%cols,k=Math.floor(i/cols), group=Math.floor(i/14);
      const u=(j+.5)/cols,v=(k+.5)/rows, phase=sin(i*.63+.074*f);
      const source=origins[group], mid=(i-20.5)/42;
      const X=w*.5+mid*d*1.14, Y=y+d*(.29-.07*group);
      const height=d*(.2+.29*(.5+.5*phase)+.18*hash(i+288));
      const dx=(u-.5)*1.48*d, dy=(.18*sin(j*4.1)+(j%2?.12:-.12))*d;
      const along=.16+v*(.78+.18*range(f,11,24));
      const point=(a,b)=>{
        const bar=[X+a*.0105*d,Y-height*(.5-.5*b)];
        const lane=[w*.5+dx*(along-b*.115)+a*.021*d,y+dy*(along-b*.115)+b*.014*d];
        const wall=plane.project(u+a*.457/cols,v+b*.447/rows);
        const seed=[source[0]+a*.017*d,source[1]+b*.017*d];
        return blend(blend(blend(seed,bar,stretch),lane,gather),wall,open);
      };
      const corners=[point(-1,-1),point(1,-1),point(1,1),point(-1,1)];
      return {corners,head:point(0,-1),tail:point(0,1),stretch,group,power:.72+.22*phase,
        alpha:range(f,-8,0)*(1-range(f,35+2*k,47+2*k))};
    });
  };
  O.relay=(s,opts)=>{
    const {ctx:c,w,h,d,colors}=s, {key,time,swatches,ice}=opts, f=time*60;
    const meter=s.cloud(key,"material"), envelope=range(f,-8,11)*(1-range(f,33,58));
    s.glow(.26*w,.565*h,w,h*.64,colors[0],envelope*.59);
    s.glow(.78*w,.565*h,w,h*.64,colors[1],envelope*.67);
    for (const [i,tile] of O.relayMesh(s,opts).entries()) {
      const {corners,head:[x0,y0],tail:[x1,y1],stretch,group,power,alpha}=tile;
      const color=mix(swatches[group],colors[group],stretch);
      if (meter) corners.forEach(([x,y],j)=>meter.add(4*i+j,x,y,1,power*alpha));
      fade(s,alpha,()=>{
        const g=c.createLinearGradient(x0,y0,x1,y1);
        g.addColorStop(0,mix(color,ice,.68*power));
        g.addColorStop(.36,color);
        g.addColorStop(1,color+"46");
        c.beginPath();
        for(const pt of corners) c.lineTo(...pt);
        c.closePath();
        c.fillStyle=g; c.fill();
        c.strokeStyle=ice+"6B"; c.lineWidth=.0012*d; c.stroke();
        const light=sin(PI*clamp((f-4)/31))**2;
        fade(s,light*power,()=>{
          c.globalCompositeOperation="lighter";
          c.strokeStyle=color; c.lineCap="round";
          c.beginPath();c.moveTo(x0,y0);c.lineTo(x1,y1);
          for (const [r,gain] of [[.067,.12],[.032,.32],[.008,.84]])
            fade(s,gain,()=>{c.lineWidth=d*r;c.stroke()});
        });
      });
    }
    meter?.finish(range(f,-8,0)*(1-range(f,35,57)));
  };
})();

// Sample the actual ink, including bearings and letter spacing. Its raster
// is also the final plate, so the hand-off cannot shift either baseline.
(() => {
  const O=OilVideo, masks=new Map();
  function plate(s,lines,size,spacing,weight,color) {
    const id=JSON.stringify([s.w,s.h,lines,size,spacing,weight,color]);
    if (masks.has(id)) return masks.get(id);
    const canvas=Object.assign(document.createElement("canvas"),{width:s.w,height:s.h});
    const c=canvas.getContext("2d",{willReadFrequently:true});
    c.font=s.font(size,weight);
    c.letterSpacing=spacing+"px";
    c.textAlign="center";
    c.textBaseline="middle";
    c.fillStyle=color;
    const points=[], boxes=[];
    for (const [label,x,y] of lines) {
      c.fillText(label,x,y);
      const m=c.measureText(label);
      boxes.push([label,x,y,m.width,size]);
    }
    const ink=c.getImageData(0,0,s.w,s.h).data;
    const step=Math.max(3,Math.round(s.d/200));
    for(let j=0;j<s.h;j+=step) for(let i=0;i<s.w;i+=step)
      if(ink[4*(j*s.w+i)+3]>100) points.push([i,j]);
    if (!points.length) throw Error("empty type mask");
    const result={canvas,points,boxes,step};
    if (masks.size>=6) masks.clear();
    masks.set(id,result);
    return result;
  }
  O.imprint=(s,{key,time,lines,size,spacing,weight=700,color,accent,src,region,map,
    solid,scatter,alpha})=>{
    const {ctx:c,d,colors}=s;
    const {points,boxes,step,canvas}=plate(s,lines,size,spacing,weight,color);
    const seeds=s.sampleScreen({src,region});
    const meter=s.cloud(key), f=time*60;
    const motion=O.velocityCurve((f-2)/37);
    const spread=Math.sin(Math.PI*motion)**2;
    const particles=alpha*(1-solid);
    const palette=colors.map(tint=>O.continuity.color(
      O.continuity.color(accent,tint,O.smoothstep((f+10)/20)),color,O.smoothstep((f-13)/25)));
    if (particles>0) O.fade(s,particles,()=>{
      const r=step*(.31+.23*motion);
      c.globalAlpha*=.66+.34*motion;
      for (let i=0;i<points.length;i++) {
        const [u,v]=points[i];
        const [a,b,power]=seeds[Math.floor((i*.61803398875%1)*seeds.length)];
        const [x0,y0]=map([a,b]);
        const phase=i*1.71;
        const x=O.lerp(x0,u,motion)+d*(spread*.12+scatter*.77)*Math.sin(phase);
        const y=O.lerp(y0,v,motion)+d*((spread*.08+scatter*.64)*Math.cos(phase)-spread*.052);
        meter?.add(i,x,y,1,power);
        c.fillStyle=palette[i%palette.length];
        c.beginPath();
        c.arc(x,y,r*(1-.42*scatter),0,2*Math.PI);
        c.fill();
      }
    });
    meter?.finish(particles);
    O.fade(s,alpha*solid,()=>{
      for(const [text,x,y,w,h] of boxes) {
        s.record(key+"/"+text,"title",x,y,w,h,{contentKey:text});
      }
      c.drawImage(canvas,0,0);
    });
  };
})();

// A fixed lens for type and flat artwork. The subject travels toward the
// viewer, including on the first exposure. No anticipatory reverse or overshoot.
(() => {
  const O=OilVideo, named=v=>typeof v==="string" && v.trim().length>0;
  const unit=v=>Number.isFinite(v) && v>=0 && v<=1;
  function arrival(t,seconds) {
    if (!Number.isFinite(t) || !(Number.isFinite(seconds) && seconds>0))
      throw RangeError("invalid optical arrival");
    const u=O.clamp(t/seconds);
    return O.lerp(O.ease.snap(u),1-(1-u)**2,.24);
  }
  O.opticalBeat=(s,{key,text,size=.29,x:cx=.5,y=.46,weight=650,spacing=-.025,
    color="#FAFAFA",beam,travel=.085,push=.22,seconds=.68})=>{
    if (!named(key) || !named(text) || !unit(cx) || !unit(y) || !unit(push) || push===1 ||
        ![size,travel,spacing,weight].every(Number.isFinite) || size<=0)
      throw RangeError("invalid optical title");
    const {d,h,w}=s, x=w*cx, v=1-arrival(s.t,seconds);
    const em=d*size;
    const margin = Math.max(h * 0.06, em * 0.6);
    const baseline = Math.min(h - margin, Math.max(margin, h*y+d*travel*v));
    if (beam) {
      // A grazing highlight outside the ink, independently braked after the word.
      const u=arrival(s.t,seconds+.08), a=x+d*(.44*u-.25);
      const b=baseline+(y>.5 ? -.72 : .72)*em;
      s.glow(a,b,.64*w,.099*d,beam,.22);
      s.glow(a,b,.46*d,.004*d,beam,.74);
      s.glow(a,b,.11*d,.002*d,color,.85);
    }
    s.layer({scale:1-push*v,x:(x-w/2)*push*v,y:(baseline-h/2)*push*v},()=>{
      s.kineticText({key,text,x,y:baseline,size:em,spacing:spacing*em,w:.78*d,color,weight});
    });
  };

  // Drift is total additional magnification across the shot, evaluated from
  // absolute local time. A print's fill is its final (largest) aperture.
  O.opticalStage=(s,{key,src,aspect,panX=.5,panY=.5,accent,fill=.82,y=.5,
    push=.14,lift=.055,seconds=1,radius=.008,drift=0,duration,reflection,strips})=>{
    // Recompose wide landing pages from undistorted, normalized source regions.
    // All slices, including the mirrored copy, share a single camera transform.
    let slices;
    if (strips!==undefined) {
      if (aspect!=null || !Array.isArray(strips) || !strips.length)
        throw RangeError("invalid optical strips");
      let total=0;
      const ratio=s.imageAspect(src);
      slices=strips.map(box=>{
        if (!Array.isArray(box) || box.length!==4 || !box.every(unit))
          throw RangeError("invalid optical region");
        const [x,y,w,h]=box;
        if (!w || !h || x+w>1 || y+h>1) throw RangeError("invalid optical region");
        const height=h/(w*ratio), center=total+height/2;
        total+=height;
        return {center,height,zoom:1/Math.max(w,h),panX:w===1 ? 0 : O.clamp(x/(1-w)),panY:h===1 ? 0 : O.clamp(y/(1-h))};
      });
      aspect=1/total;
    }
    if (aspect==="source") aspect=s.imageAspect(src);
    const mounted=aspect!=null;
    if (!named(key) || !named(src) || ![panX,panY,push,radius,y,drift].every(unit) ||
        push>=1 || !Number.isFinite(lift) || !(fill>0 && unit(fill)) ||
        (drift>0 && !(Number.isFinite(duration) && duration>0)) ||
        (mounted && !(Number.isFinite(aspect) && aspect>0)) ||
        (accent!==undefined && (!mounted || !/^#[0-9a-f]{6}$/i.test(accent))) ||
        (reflection!==undefined && (!accent || !reflection || typeof reflection!=="object" ||
            Array.isArray(reflection))))
      throw RangeError("invalid optical plate");
    const {w,h,d}=s, u=arrival(s.t,seconds), advance=drift ? drift*O.clamp(s.t/duration) : 0;
    const a=mounted ? fill*Math.min(w,h*aspect)/(1+drift) : w, b=mounted ? a/aspect : h;
    const offset=(y-.5)*h;
    // Bound both travel endpoints at maximum drift, including off-axis mounts.
    if (mounted && (2*Math.abs(offset+lift*d)+b*(1-push+drift)>h+1e-6 ||
        2*Math.abs(offset)+b*(1+drift)>h+1e-6))
      throw RangeError("optical plate outside stage");
    const k=(mounted ? 1-push*(1-u) : 1+push*u)+advance;
    const dy=mounted ? offset+lift*d*(1-u) : 0;
    const image={key,src,w:a,h:b,panX,panY,radius:mounted ? d*radius : 0};
    const paint=id=>{
      if (!slices) return s.image({...image,key:id});
      slices.forEach(({center,height,...crop},i)=>s.image({src,key:i ? id+"/"+i : id,
        ...crop,w:a,h:a*height,y:(h-b)/2+a*center}));
    };
    if (accent) {
      const {alpha=.46,gap=.005,fade=.32,compression=.72,blur=.002,rim=.18}=reflection ?? {};
      if (![alpha,gap,fade,compression,blur,rim].every(unit) || !fade || !compression)
        throw RangeError("invalid optical reflection");
      const c=s.ctx, base=(h+k*b)/2+dy, floor=base+gap*d;
      const depth=Math.min(fade*d,b*k*compression);
      c.save();
      try {
        c.translate(w/2,floor);
        c.scale(k,-compression*k);
        c.translate(-w/2,-(h+b)/2);
        c.globalAlpha*=alpha;
        if (blur) c.filter="blur("+blur*d+"px)";
        paint(key+"/reflection");
      } finally {c.restore()}
      const g=c.createLinearGradient(0,floor,0,floor+depth);
      g.addColorStop(0,s.background+"00");
      g.addColorStop(.5,s.background+"68");
      g.addColorStop(1,s.background);
      c.save();
      c.fillStyle=g;
      c.fillRect(0,floor,w,h);
      c.restore();
      s.glow(w/2,base,a*k*.78,d*.12,accent,.16);
      if (rim) s.glow(w/2,base,a*k*.59,d*.006,accent,rim);
    }
    s.layer({scale:k,y:dy},()=>paint(key));
  };

  // Each join owns the tail of the preceding shot and the head of this
  // one. Only the current painter runs, even at fractional shutter times.
  const {min,sin,cos,PI} = Math;
  const hash = i => { const v = sin(77.123*i)*43758.5453; return v-Math.floor(v); };
  const joins = {
    wave(s, paint, before, phase, power, color) {
      s.layer({ alpha: 1 - power ** 3, y: (before ? 1 : -1) * power * .118 * s.d,
        scale: 1 + (before ? -.09 : .12) * power }, paint);
      const x = s.w * (1.65 * phase - .325);
      s.glow(x, s.h * (.78 - .56 * phase), s.w * 1.16, s.h * .83, color, .64 * power);
      s.glow(x + .48*s.d, s.h * .34, s.w * .82, s.h * .7, s.colors.at(-1), .52 * power);
      s.ctx.save();
      s.ctx.translate(x, s.h * (.91 - .82 * phase));
      s.ctx.rotate(-.38);
      s.glow(0, 0, s.w * 1.21, s.d * .24, color, .59 * power);
      s.glow(.23*s.d, 0, s.w * .8, s.d * .068, "#DBFFF9", .21 * power);
      s.ctx.restore();
    },
    rack(s, paint, before, phase, power, color) {
      // Optical aperture bokeh defocus: drive WebGL2 highlight-preserving bokeh
      // & subtle chromatic aberration when the lens pipeline is active.
      if (s.fx) {
        s.fx.bokeh = Math.max(s.fx.bokeh ?? 0, power);
        s.fx.blur = Math.max(s.fx.blur ?? 0, .026 * s.d * power);
        s.fx.aberration = Math.max(s.fx.aberration ?? 0, 5.2 * power);
      }
      s.layer({
        alpha: 1 - power,
        blur: (s.fx ? .007 : .034) * s.d * power,
        scale: 1 + .12 * power,
      }, paint);
      // Specular bokeh light discs blossoming symmetrically across the focus rack
      s.glow(.5 * s.w, s.h * (.68 - .48 * phase), s.w * .75, .28 * s.d, color, .22 * power);
      const discR = .09 * s.d * (0.45 + 0.85 * power);
      s.glow(.36 * s.w, s.h * (.56 - .24 * phase), discR, discR, color, .24 * power);
      s.glow(.64 * s.w, s.h * (.44 + .24 * phase), discR * .78, discR * .78, s.colors.at(-1), .20 * power);
    },
    pan(s, paint, before, phase, power, color) {
      // A close vertical mullion crosses faster than the recessed print.
      const x = (1.3 - 1.6*phase)*s.w;
      s.layer({ alpha: 1-power**6, x: (before ? 1 : -1)*s.w*power, blur: .008*s.d*power }, paint);
      s.glow(x, .5*s.h, .14*s.d, s.h, color, .25*power);
      s.glow(x, .5*s.h, .004*s.d, .68*s.h, color, .74*power);
    },
    slit(s, paint, before, phase, power, color) {
      const h = s.h*(1-power);
      if (h > 0) s.layer({clip:{x:s.w/2,y:s.h/2,w:s.w,h}}, paint);
      for (const y of [(s.h-h)/2, (s.h+h)/2]) {
        s.glow(.5*s.w, y, .63*s.w, .05*s.d, color, .2*power);
        s.glow(.5*s.w, y, .44*s.w, .003*s.d, color, .52*power);
      }
    },
    iris(s, paint, before, phase, power, color) {
      const {ctx:c,w,h,d} = s;
      const r = .5*Math.hypot(w,h)*(1-power);
      c.save();
      try {
        c.beginPath();
        c.arc(w/2,h/2,r,0,2*PI);
        c.clip();
        if (r > 0) paint();
      } finally { c.restore(); }
      c.save();
      c.strokeStyle = color;
      c.globalAlpha *= .72*power;
      c.lineWidth = .002*d;
      c.beginPath();
      c.arc(w/2,h/2,r,0,2*PI);
      c.stroke();
      c.restore();
      s.glow(w/2,h/2,.22*d,.22*d,color,.55*power**4);
    },
    dive(s, paint, before, phase, power, color) {
      s.layer({ scale: 1 + (before ? -.46 : .72)*power, alpha: 1-power**3 }, paint);
      const {ctx:c,w,h,d} = s;
      c.save();
      c.translate(w/2,h/2);
      c.strokeStyle = color;
      c.lineWidth = .0016*d;
      for (let i=0; i<96; i++) {
        const a = 2*PI*hash(i+1), r = d*(.04+hash(i+101))*(.25+phase**2*1.8);
        c.globalAlpha = power*(.15+.62*hash(i+201));
        c.beginPath();
        c.moveTo(r*cos(a),r*sin(a));
        c.lineTo(r*(1+.5*power)*cos(a),r*(1+.5*power)*sin(a));
        c.stroke();
      }
      c.restore();
      s.glow(w/2,h/2,.52*d,.52*d,color,.31*power);
    },
  };

  O.lightSequence = (beats, fps = 60) => {
    if (!Array.isArray(beats) || !beats.length || !Number.isSafeInteger(fps) || fps < 1) throw RangeError("invalid light sequence");
    const links = beats.map(({ join, relay, wash, light, frames }, i) => {
      const kind = join ?? (relay ? "relay" : "wave");
      if (typeof kind !== "string" || (kind !== "relay" && !Object.hasOwn(joins,kind)) ||
          (relay && kind !== "relay") || (light != null && !/^#[a-f0-9]{6}$/i.test(light)))
        throw RangeError("invalid light join " + i);
      if (!i || kind === "relay") return null;
      return { apply: joins[kind], light,
        span: min(wash ?? .32, frames/(2*fps), beats[i-1].frames/(2*fps)) };
    });
    return { scenes: beats.map(({ frames, key, title, plate, draw, ...shot }, i) => {
      const duration = frames / fps;
      if (!Number.isSafeInteger(frames) || frames < 1 || [title, plate, draw].filter(Boolean).length !== 1 ||
          (draw && typeof draw !== "function") || (!draw && !named(key)) ||
          (shot.wash != null && (!Number.isFinite(shot.wash) || shot.wash <= 0)))
        throw RangeError("invalid light beat " + i);
      const paint = draw ?? (s => (title ? O.opticalBeat : O.opticalStage)(s, {
        ...(title ?? plate), key, duration,
      }));
      const enter = links[i], exit = links[i+1];
      return { ...shot, duration, transition: "continuous", world: "aurora", still: shot.still ?? !shot.camera,
        draw(s, t, u) {
          const before = !!enter && t < enter.span;
          if (!before && (!exit || duration-t >= exit.span)) return paint(s,t,u);
          const link = before ? enter : exit;
          const phase = O.clamp(.5 + .5*(before ? t : t-duration)/link.span);
          link.apply(s, () => paint(s,t,u), before, phase, sin(PI*phase)**2, link.light ?? s.colors[0]);
        } };
    }) };
  };

  // Declare edits from the very same shot list that paints them. The key
  // for an anchor cut must be present on the adjacent painted frames.
  O.opticalSequence=(beats,fps=60)=>{
    if (!Array.isArray(beats) || !beats.length || !Number.isInteger(fps) || fps<1)
      throw RangeError("invalid optical sequence");
    let atFrame=0;
    const bridges=[];
    const scenes=beats.map(({frames,key,world,intent,edit="worldCut",title,plate,draw,...rest},i)=>{
      if (!Number.isSafeInteger(frames) || frames<=0 || !named(world) ||
          [title,plate,draw].filter(Boolean).length!==1 || (draw && typeof draw!=="function") ||
          (!draw && !named(key)) || (i && (!named(intent) || !["cut","worldCut"].includes(edit))))
        throw RangeError("invalid optical shot "+i);
      if (i) {
        const prev=beats[i-1];
        const ends=edit==="cut" ? {fromAnchor:prev.key,toAnchor:key} :
          {fromWorld:prev.world,toWorld:world};
        if (!Object.values(ends).every(named) || (edit==="worldCut" && world===prev.world))
          throw RangeError("invalid optical edit "+i);
        bridges.push({id:"edit/"+i,atFrame,intent,kind:edit,shutterIsolation:true,...ends});
      }
      atFrame+=frames;
      const paint=title ? O.opticalBeat : O.opticalStage;
      return {...rest,world,duration:frames/fps,transition:"cut",
        still:rest.still ?? !rest.camera,draw:draw ?? (s=>paint(s,{...(title ?? plate),key,duration:frames/fps}))};
    });
    return {scenes,bridges};
  };
})();
