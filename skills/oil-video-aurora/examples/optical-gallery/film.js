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
// For mobile, cut the actual 1120 × 700 landing pages on whitespace.
// No type or chart is redrawn. Wider displays retain the original layout.
const page={
  astrom:[[0,0,251,296],[242,40,636,276]],
  ignis:[[58,0,336,52],[316,46,488,217],[151,263,818,437]],
};
function exhibit(src,frames,accent) {
  const strips=page[src].map(([x,y,w,h])=>[x/1120,y/700,w/1120,h/700]);
  return s=>{
    const vertical=s.h>s.w, sky=src==="astrom";
    O.opticalStage(s,{key:src,src,...(vertical?{strips}:{aspect:"source"}),
      fill:vertical ? (sky ? .803 : .962) : .792,y:vertical && sky ? .451 : .428,
      duration:frames/60,push:.164,lift:vertical && !sky ? .037 : .048,seconds:.935,drift:sky ? .108 : .084,
      radius:vertical ? 0 : .006,accent,reflection:{alpha:.55,gap:.004,fade:.34,compression:.54,blur:.0017,rim:.19}});
  };
}
// A long-exposure trace follows the rising profile of the Ignis utilization chart.
function ember(s,t,u) {
  const r=.56+.14*ease.snap(t/.44)+.08*u;
  s.glow(s.w*.58,s.h*.45,s.d*.58,s.d*.34,coral,.26);
  s.points({key:"ember",x:s.w/2,y:s.h*.5,radius:r*s.d,count:6600,bleed:true,
    colors:["#FF6B2D","#FFAC4F","#FFD593"],intensity:.86,shape(i){
      const x=(i%220)/109.5-1, z=Math.floor(i/220)/29;
      const v=x+.15*z, crest=.28*Math.exp(-8*(v-.18)**2);
      const y=.16-crest-.13*x+.24*z+.04*Math.sin(11*x+5*z);
      return [x,y-.085,.36*z-.3,(.4+.44*Math.cos(z*7))**2+.19];
    }});
}
// The amber filaments turn mint and fold into a frame. The open corner
// and oblique side of the folded print are already present in the geometry.
function fold(s,t,u) {
  const span=.255+.065*ease.snap(t/.4)+.045*u;
  s.points({key:"filaments",x:s.w*.5,y:s.h*.46,radius:s.d*span,count:6400,
    colors:["#AEF9CB","#239D83","#73EBC0"],intensity:1.18,shape(i) {
      const v=(i%320)/320, layer=Math.floor(i/320)/19;
      const p=Math.min(3.999,v*4), j=Math.floor(p), f=p-j;
      const X=j===0?2*f-1:j===1?1:j===2?1-2*f:-1;
      const Y=j===0?-1:j===1?2*f-1:j===2?1:1-2*f;
      const x=X*(1-.18*layer), y=Y*(1-.21*layer)+.32*x;
      const light=.79+.54*Math.cos(2*Math.PI*(2*v-.9*u+.11*layer));
      return [x,y,.4*layer-.18*x, (j===3 && f>.64 && f<.89) ? .04 : light,.21];
    }});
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
  {world:"eclipse",frames:84,kind:"burst",draw:sunrise,
    sounds:[[0,"pad",{duration:1.4,freq:138.59,gain:.64}]]},
  {world:"current",accent:true,frames:48,key:"flow",intent:"弧光切到潮汐",
    title:{text:"潮汐",y:.246,travel:.136,beam:teal}},
  {world:"tide",frames:126,key:"shell",edit:"cut",intent:"冷白字换成同色粒子",camera,draw:tide,
    sounds:[[.07,"air",{duration:1.98,freq:305,gain:.68,pan:-.15,endPan:.18}]]},
  {world:"orbit",accent:true,frames:117,key:"astrom",edit:"cut",intent:"潮汐球切到天球仪",
    draw:exhibit("astrom",117,teal)},
  {world:"moonlight",frames:66,key:"silver",intent:"从星空落到静水",
    plate:{src:"midnight",seconds:.63,push:.14,drift:.115,panX:.8}},
  {world:"gold",accent:true,frames:78,key:"evening",intent:"沉静水面映出余晖",draw:dusk,
    sounds:[[.14,"sheen",{duration:.94,gain:.34}]]},
  {world:"lava",accent:true,frames:111,key:"ignis",edit:"cut",intent:"琥珀弧线接熔岩裂谷",
    draw:exhibit("ignis",111,amber)},
  {world:"energy",frames:45,key:"ember",intent:"图表的峰形化为一束金丝",draw:ember},
  {world:"structure",accent:true,frames:42,key:"filaments",intent:"金色丝线折起成框",draw:fold},
  {world:"architecture",accent:true,frames:84,key:"portal",edit:"cut",intent:"线条合成折叠建筑",draw:portal},
  {world:"identity",accent:true,frames:99,kind:"hold",intent:"退至品牌与日出余晖",draw:signature,
    sounds:[165,247,330].map((freq,i)=>[.08+.011*i,"tone",{freq,duration:1.24,gain:.49-i*.09}])},
];
O.mount({
  ...O.opticalSequence(beats),images,ratio:"9:16",aurora:false,dust:false,
  background:"#020205",colors:[teal,amber,coral],bloom:{strength:.105,threshold:.63},
  shutter:{angle:126,taps:7},
  bgm:{preset:"aurora-pulse",bpm:96,energy:.54,duck:true},
  sfxEvents:[
    O.sfx("boom-hit-soft",{key:"sun",atFrame:6,gainDb:-12,lowpass:1750}),
    O.sfx("whoosh-medium-soft",{key:"break",atFrame:258,duration:.62,gainDb:-10,lowpass:2440}),
    O.sfx("reverse-whoosh-short-soft",{key:"ignition",atFrame:717,duration:.33,gainDb:-12,lowpass:2100}),
  ],
  sheetTimes:[0,60,114,138,216,257,312,414,498,550,606,664,709,744,792,880].map(n=>n/60),
});
