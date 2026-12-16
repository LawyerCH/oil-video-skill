// Oil UI Pro · 暮色。镜头起点为 60 fps 帧号。
// 000 日出弧光 → 084 潮汐 → 132 穿入潮汐球 → 258 星盘
// 375 午夜青瓷 → 441 微光成焰 → 519 熔岩展台 → 630 热流
// 675 折光点列 → 717 折叠门 → 801 品牌与余晖，F827 起静止
const O=OilVideo, {ease}=O;
const white="#FBFAF7", teal="#50E9D7", amber="#FFBC70", coral="#FF5438";
const images={
  midnight:"assets/vessel-dusk-r2.webp", astrom:"assets/astrom.webp",
  ignis:"assets/ignis.webp", gate:"assets/folded-portal.png",
};
const name="Oil UI Pro";

// The glint rides the limb. The disk occludes both the flare and its atmosphere.
function sunrise(s,t) {
  const {ctx:c,w,h,d}=s, u=ease.snap(t/.52);
  const r=.96*w, x=.28*w, y=.525*h+r+.14*d*(1-u);
  const a=-Math.PI/2+.035+.26*u;
  const X=x+r*Math.cos(a), Y=y+r*Math.sin(a);
  s.glow(w*.31,y-r,w*.93,d*.48,"#5233EE",.79);
  s.glow(X,Y,w*.55,d*.41,coral,.95);
  s.glow(X,Y,d*.37,d*.24,amber,.97);
  const g=c.createRadialGradient(x,y,0,x,y,r*1.2);
  for (const [p,color] of [[0,"#000000"],[.74,"#000000"],[.807,"#080813"],
      [.825,"#38172C"],[.832,"#FF835B"],[1/1.2,"#FFF8DB"],[.836,"#FFAD7ABB"],
      [.85,"#FF622857"],[.932,"#7000FF00"],[1,"#00000000"]]) g.addColorStop(p,color);
  c.fillStyle=g; c.fillRect(0,0,w,h);
  s.record("limb","hero",x,y,r*2,r*2);
  s.glow(X,Y,d*.59,d*.005,amber,.66);
  s.glow(X,Y,d*.15,d*.038,white,.96);
  O.opticalBeat(s,{key:"brand",text:name,y:.315,size:.155,push:.22,travel:.089,
    spacing:-.025,color:white,seconds:.74});
}

// The shell never reverses or changes radius. Wound strands bend in depth
// and the moving focus travels with the front of the sphere.
const camera=[
  {t:0,z:-4.53,focus:3.74,aperture:.44},
  {t:.38,z:-3.54,focus:2.77},
  {t:1.34,z:-3.11,focus:2.37,aperture:.53},
  {t:2.10,z:-1.82,focus:1.19,aperture:.92},
];
// Keep the focus and the shell running through the title boundary.
function flow(s) {
  const age = s.at - 2.2;
  const reveal = ease.smooth((age+.42)/.62);
  s.layer({alpha:reveal,scale:.48+.52*reveal},()=>tide(s,Math.max(0,age)));
  const fade = ease.smooth((age+.18)/.32);
  s.layer({alpha:1-fade,y:-.065*s.d*fade},()=>{
    O.opticalBeat({...s,t:s.at-1.4},{key:"flow",text:"潮汐",y:s.w > s.h ? .31 : .246,travel:.136,beam:teal});
  });
}
function tide(s,t) {
  const {w,h,d}=s, u=t/2.1, radius=.383*d;
  const x=w*.5, y=h*.49, phase=.57*ease.smooth(u);
  const ca=Math.cos(-.44), sa=Math.sin(-.44);
  s.glow(x,y,.59*d,.6*d,"#00817A",.19);
  s.points({key:"shell",x,y,radius,bleed:true,count:11264,intensity:.78-.29*ease.smooth((u-.55)/.45),
    colors:["#ACFFF2",teal,"#127EA7"],shape(i) {
      const row=Math.floor(i/176), a=2*Math.PI*(i%176+.94*row)/176, b=((i+.5)/11264-.5)*3.07;
      const v=b+.165*Math.cos(b)**2*Math.sin(3*a+4*b+phase);
      const r=1+.033*Math.sin(5*b+2*a+phase)*Math.cos(b)**2;
      const z=r*Math.cos(v), q=a-.55*b+phase;
      const power=.49+.51*Math.cos(4*b-3*a);
      const xx=z*Math.cos(q), yy=r*Math.sin(v);
      return [xx*ca-yy*sa,xx*sa+yy*ca,z*Math.sin(q),(.34+1.36*power)*(.38+.62*Math.cos(b))];
    }});
}
// A low annular highlight connects dusk to the opening limb. Its glint
// travels along the circle and the dark inner edge masks the light.
function horizon(s,u,level,strength) {
  const {w,h,d,ctx:c}=s, r=w*1.45, x=.34*w, y=h*level+r;
  const a=-Math.PI/2+.032+.132*u, X=x+r*Math.cos(a), Y=y+r*Math.sin(a);
  s.glow(X,Y,d*.63,d*.18,amber,strength*.52);
  const g=c.createRadialGradient(x,y,0,x,y,r+8*d/100);
  const stop=(offset,alpha)=>g.addColorStop((r+d*offset)/(r+d*.08),alpha);
  stop(-.02,"#020205"); stop(-.002,"#100B09"); stop(0,"#FFBB6B");
  stop(.0017,"#CA623A88"); stop(.025,"#9A4E1B19"); stop(.08,"#9A4E1B00");
  c.save();
  c.globalAlpha*=strength;
  c.fillStyle=g;
  c.fillRect(0,0,w,h);
  c.restore();
  s.glow(X,Y,d*.105,d*.011,amber,strength*.92);
}
function dusk(s,t) {
  horizon(s,ease.snap(t/1.04),.872,.66);
  O.opticalBeat(s,{key:"evening",text:"微光成焰",size:s.w/s.h<.7 ? .167 : .172,weight:500,
    y:.696,spacing:s.w/s.h<.7 ? 0 : .08,travel:-.118,push:.09,color:"#FFEDCC",seconds:.94});
}
// Let the real page rotate into its reading plane under the moving rim.
function exhibit(src,frames,accent) {
  return (s,t,u) => {
    const k = ease.snap(t/.9), w = Math.min(s.w,1.1*s.h) * (.83 + .08*k + .035*u);
    const sky = src === "astrom";
    s.frame({src,key:src,w,h:w*.625,y:s.h*(s.w > s.h ? .57 : .49),yaw:-26+24*k,roll:-6+5*k,pitch:7-6*k,
      glass:.94,edgeLight:.92,ambient:accent,tint:.14,spill:.39,falloff:.32,exposure:.82,
      zoom:1+.62*(1-ease.smooth(u/.68)),panY:.87,
      scan:{at:.1,duration:frames/60*.75,gain:.12},focus:.45,aperture:.54-.44*k});
    const wide = s.w > s.h;
    const opacity = sky ? 1-ease.smooth((t-1.54)/.19) : 1-ease.smooth((t-1.36)/.19);
    s.layer({alpha:opacity},()=>s.kineticText({
      key:src+"/label",text:sky ? "Astrom" : "Ignis",x:s.w*.5,y:s.h*(wide ? .157 : .255),
      size:(wide ? .088 : .109)*s.d,color:white,weight:540,spacing:-.003*s.d,
    }));
  };
}

// Every filament retains its index as the chart bends into the portal.
function relay(s) {
  const t = s.at - 10.5, u = ease.smooth((t - .22)/.96);
  const span = O.lerp(.58,.366,u);
  const hue = (a,b) => O.continuity.color(a,b,u).slice(0,7);
  s.glow(s.w*.58,s.h*.45,s.d*.58,s.d*.34,hue(coral,teal),.26);
  s.points({key:"filaments",x:s.w*.5,y:s.h*.46,radius:s.d*span,count:6400,bleed:true,
    colors:[hue("#FF6B2D","#AEF9CB"),hue("#FFAC4F","#239D83"),hue("#FFD593","#73EBC0")],
    intensity:1.08,shape(i) {
      const v=(i%320)/320, layer=Math.floor(i/320)/19;
      const p=v*4, j=Math.floor(p), f=p-j;
      const X=j===0?2*f-1:j===1?1:j===2?1-2*f:-1;
      const Y=j===0?-1:j===1?2*f-1:j===2?1:1-2*f;
      const x=X*(1-.18*layer), y=Y*(1-.21*layer)+.32*x;
      const light=.79+.54*Math.cos(2*Math.PI*(2*v-.9*t+.11*layer));
      const a=2*v-1, crest=.28*Math.exp(-8*(a+.15*layer-.18)**2);
      const b=.075-crest-.13*a+.24*layer+.04*Math.sin(11*a+5*layer+t);
      return [O.lerp(a,x,u),O.lerp(b,y,u),.4*layer-.18*x*u,
        light*(j===3 && f<.89 && f>.64 ? 1-.96*u : 1),.21];
    }});
}
const ignis = exhibit("ignis",111,amber);
function extract(s,t,u) {
  const lift = ease.smooth((s.at-10.06)/.44);
  s.layer({alpha:1-lift,scale:1+.16*lift},()=>ignis(s,t,u));
  s.layer({alpha:lift,y:.1*s.d*(1-lift)},()=>relay(s));
}
function develop(s,t) {
  const fill = ease.smooth(t/.38);
  s.layer({alpha:fill},()=>portal(s));
  s.layer({alpha:1-fill,scale:1+.17*fill},()=>relay(s));
}
function portal(s) {
  const framed=s.w/s.h>.84;
  O.opticalStage(s,{key:"portal",src:"gate",duration:84/60,drift:.105,
    seconds:.94,push:.095,...(framed?{aspect:.86,panY:.1,fill:.98,lift:0,radius:0}:{})});
}
function signature(s,t) {
  if (s.ctx) horizon(s,ease.snap(t/.43),.866,.49);
  O.opticalBeat(s,{key:"wordmark",text:name,y:.445,size:.163,spacing:-.025,
    weight:700,push:.1,travel:.041,color:white,seconds:.354});
  s.kineticText({key:"address",text:"ui.oiloil.org",x:s.w/2,
    y:.445*s.h+s.d*(.16+.036*(1-ease.snap(t/.43))),
    size:.057*s.d,color:"#C5C5CA",weight:500,spacing:.001*s.d});
}
const beats=[
  {frames:84,kind:"burst",draw:sunrise,
    sounds:[[0,"pad",{duration:1.4,freq:138.59,gain:.64}]]},
  {accent:true,frames:48,key:"flow",intent:"弧光引向潮汐",
    join:"rack",wash:.24,camera,cameraOffset:-.8,draw:flow},
  {frames:126,key:"shell",intent:"冷白字换成同色粒子",join:"relay",camera,draw:flow,
    sounds:[[.07,"air",{duration:1.98,freq:305,gain:.68,pan:-.15,endPan:.18}]]},
  {accent:true,frames:117,key:"astrom",intent:"潮汐球引向天球仪",
    join:"dive",wash:.28,draw:exhibit("astrom",117,teal)},
  {frames:66,key:"silver",intent:"从星空落到静水",
    join:"pan",wash:.26,light:"#679BB3",
    sounds:[[0,"air",{duration:.34,pan:.45,endPan:-.45,gain:.36}]],
    plate:{src:"midnight",seconds:.63,push:.14,drift:.115,panX:.8,panY:1}},
  {accent:true,frames:78,key:"evening",join:"wave",wash:.32,light:amber,intent:"沉静水面映出余晖",draw:dusk,
    sounds:[[.14,"sheen",{duration:.94,gain:.34}]]},
  {accent:true,frames:111,key:"ignis",light:amber,intent:"琥珀弧线接熔岩裂谷",
    join:"slit",wash:.29,draw:extract},
  {frames:45,key:"ember",join:"relay",intent:"图表的峰形化为一束金丝",draw:relay,light:amber},
  {accent:true,frames:42,key:"filaments",intent:"金色丝线折起成框",draw:relay,relay:true},
  {accent:true,frames:84,key:"portal",intent:"线条合成折叠建筑",join:"relay",draw:develop},
  {accent:true,frames:99,kind:"hold",join:"iris",wash:.29,light:amber,intent:"退至品牌与日出余晖",draw:signature,
    sounds:[165,247,330].map((freq,i)=>[.08+.011*i,"tone",{freq,duration:1.24,gain:.49-i*.09}])},
];
O.mount({
  ...O.lightSequence(beats),images,ratio:"9:16",aurora:{strength:.34,speed:.83},dust:{density:86},
  background:"#020205",colors:[teal,amber,coral],bloom:{strength:.105,threshold:.63},
  shutter:{angle:126,taps:7},
  bgm:{preset:"aurora-pulse",bpm:96,energy:.54,duck:true},
  sfxEvents:[
    O.sfx("boom-hit-soft",{key:"sun",atFrame:6,gainDb:-12,lowpass:1750}),
    O.sfx("whoosh-medium-soft",{key:"break",atFrame:247,duration:.62,gainDb:-10,lowpass:2440}),
    O.sfx("reverse-whoosh-short-soft",{key:"ignition",atFrame:700,duration:.33,gainDb:-12,lowpass:2100}),
  ],
  sheetTimes:[0,60,114,138,216,257,312,414,498,550,606,664,709,744,792,880].map(n=>n/60),
});
