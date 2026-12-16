const O = OilVideo;
const { smooth, snap } = O.ease;
const mint = "#57F5CF", violet = "#9778FF", blue = "#457DFF", ember = "#FFA574";
const images = { astrom:"assets/astrom.webp", ignis:"assets/ignis.webp" };

function title(s,text,y,size=.1,key="title") {
  s.kineticText({key,text,y:y*s.h,size:size*s.d,weight:530,spacing:-.003*s.d});
}

function listen(s,t) {
  const rise = snap(t/.76);
  const exit = smooth((t-1.66)/.28);
  const {w,h,d} = s;
  O.fade(s, 1 - exit, () => {
    title(s,"说出你的设计",s.portrait ? .215 : .19,.102);
  });
  const y = h*(s.portrait ? .595 : .59)+d*.1*(1-rise);
  s.glow(w*.5,y,d*.47,d*.43,"#1256FF",.24);
  s.points({key:"voice",x:w*.5,y,radius:d*(.21+.058*rise+.11*smooth((t-1.55)/.6)),
    count:4896,bleed:true,colors:[mint,"#41BFFF",violet],intensity:1.06,
    shape(i,n) {
      const lat = (Math.floor(i/96)-25)*Math.PI/54;
      const az = 2*Math.PI*(i%96)/96 + t*.65 + .68*lat;
      const r = Math.cos(lat);
      const depth = r*Math.sin(az);
      const glow = Math.max(0,Math.cos(az*2-lat*3-t*3));
      return [r*Math.cos(az),Math.sin(lat),depth,(.38+.86*glow)*(.66-.52*depth),.23];
    }});
}

// Discrete syllable envelopes in the order of the prompt.
const levels = [.05,.18,.34,.85,.6,.32,.13,.48,.96,.72,.46,.23,.17,.37,.67,.42,.21,.1,.22,.63,.97,.43,.53,.2,.29,.48,.71,.4,.12,.22,.35,.19,.1,.05];
function dictate(s,t) {
  const phrase = "做一个深色数据看板";
  const u = snap(t/.78), d = s.d, wide = !s.portrait;
  const progress = O.clamp((t-.22)/1.34);
  const cardW = wide ? Math.min(.78*s.w, 1.18*d) : .85*d;
  const cardH = wide ? cardW*.54 : .47*d;
  title(s,"描述需求",wide ? .155 : .28);
  s.glassSlot({key:"prompt",w:cardW,h:cardH,y:s.h*(wide ? .57 : .56),
    yaw:21-24*u,roll:4-5*u,aperture:.62-.55*u,focus:.32+.24*u,
    slot(ui,{w}) {
      ui.eqBars({x:w*.075,y:w*.064,w:w*.85,h:w*.133,
        values:levels.map((v,i)=>v*(.18+.82*Math.max(0,1-Math.abs(progress-i/levels.length)*2.7)))});
      ui.input({x:w*.055,y:w*.24,w:w*.89,h:w*.136,
        value:phrase.slice(0,Math.floor(progress*phrase.length)),size:w*.061});
      ui.pill({x:w*.695,y:w*.414,w:w*.25,h:w*.087,label:"生成  ↑",active:progress===1});
      ui.text("语音输入",{x:w*.075,y:w*.46,size:ui.type.small,color:ui.palette.muted});
    }});
}

function choose(s,t) {
  const u = smooth((t-.72)/.39), d = s.d, wide = !s.portrait;
  const cardW = wide ? Math.min(.72*s.w, 1.04*d) : .84*d;
  const cardH = wide ? cardW*.65 : .596*d;
  title(s,"选择风格",wide ? .13 : .26);
  s.glassSlot({key:"choice",w:cardW,h:cardH,y:s.h*(wide ? .565 : .56),
    yaw:-14+18*snap(t/1.3),roll:-2+3*u,focus:.38+.25*u,
    slot(ui,{w}) {
      ui.text("配色方案",{x:w*.08,y:w*.095,size:ui.type.small,color:ui.palette.muted});
      ["单色","极光","暖调"].forEach((label,i)=>ui.row({
        x:w*.06,y:w*(.155+i*.16),w:w*.88,h:w*.135,label,
        active:[1-u,u,0][i],detail:["Mono","Aurora","Solar"][i],
      }));
    }});
}

function preview(src,number,color) {
  return (s,t,u)=>{
    const k = snap(t/1.24), wide = !s.portrait;
    const w = wide ? Math.min(.76*s.w, 1.15*s.d) : s.d*.866;
    const zoom = src==="astrom" ? 1+1.42*(1-smooth((t-.3)/1.2)) : 1+1.36*smooth((u-.29)/.69);
    title(s,src==="astrom" ? "Astrom" : "Ignis",wide ? .115 : .257,.104);
    s.glassSlot({key:src,w,h:w*.60,y:s.h*(wide ? .53 : .505),ambient:color,
      yaw:(src==="astrom" ? -1 : 1)*(20-17*k),pitch:6-5*k,roll:-3+3*k,
      aperture:.49-.425*k,spill:.23,focus:.47,scan:{at:.22,gain:.065,duration:1.22},
      slot(ui) {
        ui.media({src,panY:.73,panX:.46,zoom,dim:.16+.16*(zoom-1),feather:.049});
      }});
    title(s,number,wide ? .915 : .735,.037,"index");
  };
}

function publish(s,t) {
  const d = s.d, k = smooth((t-.48)/.32), wide = !s.portrait;
  const cardW = wide ? Math.min(.78*s.w, 1.22*d) : .8*d;
  const cardH = wide ? cardW*.52 : .43*d;
  title(s,"一键发布",wide ? .155 : .28);
  s.glassSlot({key:"live",w:cardW,h:cardH,y:s.h*(wide ? .565 : .55),yaw:8-8*snap(t/.7),
    roll:0,pitch:0,ambient:ember,scan:{at:.37,gain:.11,duration:.72},
    slot(ui,{w}) {
      ui.media({src:"ignis",x:w*.055,y:w*.065,w:w*.33,h:w*.39,radius:w*.025,panY:0,dim:.12});
      ui.text("Ignis",{x:w*.44,y:w*.17,size:w*.082,weight:600});
      ui.pill({x:w*.44,y:w*.3,w:w*.38,h:w*.115,label:k>.5 ? "✓   已发布" : "发布网站",active:k>.5});
    }});
}

function sign(s,t) {
  O.opticalBeat(s,{key:"brand",text:"Aurora Studio",size:.118,weight:600,
    spacing:-.022,y:.475,seconds:.55,travel:.044,push:.08,color:"#FAFBFF"});
  title(s,"用声音，创作界面",.475+.135*s.d/s.h,.044,"line");
}

const beats = [
  {frames:126,draw:listen,sounds:[[0,"pad",{duration:2.08,freq:164.81,gain:.58}]]},
  {frames:144,join:"dive",draw:dictate,wash:.26,
    sounds:[[1.62,"click",{gain:.49}]]},
  {frames:120,join:"pan",draw:choose,wash:.25,light:blue,
    sounds:[[.93,"click",{gain:.67}]]},
  {frames:138,join:"wave",draw:preview("astrom","01   /   02     ·     预测分析",mint),
    wash:.15,accent:true,sounds:[[.15,"sheen",{duration:.86,gain:.36}]]},
  {frames:144,join:"slit",draw:preview("ignis","02   /   02     ·     算力监控",ember),
    wash:.27,light:ember},
  {frames:102,join:"rack",draw:publish,wash:.23,light:ember,
    sounds:[[.64,"click",{gain:.7}],[.69,"tone",{freq:493.88,gain:.5}]]},
  {frames:126,join:"iris",draw:sign,wash:.28,accent:true,kind:"hold",
    sounds:[220,330,440].map((freq,i)=>[.12+i*.045,"tone",{freq,duration:1.41,gain:.42-i*.065}])},
];
// Keep the reflected light moving through edits, including the empty shutter peak.
const sequence = O.lightSequence(beats.map(b=>({kind:"breath",...b})));
for (const scene of sequence.scenes) {
  const paint = scene.draw;
  scene.draw = (s,t,u)=>{
    const phase = s.at*.94;
    const warm = smooth((s.at-8.35)/.8)*(1-smooth((s.at-12.48)/.76));
    s.glow(s.w*(.52+.42*Math.cos(phase)),0,s.w*.74,s.d*.54,blue,.4);
    s.glow(s.w*(.52-.46*Math.cos(phase)),s.h,s.w*.82,s.d*.63,mint,.39*(1-warm));
    if (warm) s.glow(s.w*.98,s.h*.62,s.w*.55,s.h*.83,"#FF612F",.59*warm);
    paint(s,t,u);
  };
}
O.mount({
  ...sequence,images,ratio:"9:16",
  dust:false,background:"#02050C",colors:[mint,blue,violet],aurora:{strength:.73,speed:.71},
  bloom:{strength:.105,threshold:.66},shutter:{angle:42,taps:3},
  bgm:{preset:"aurora-pulse",bpm:96,energy:.47,duck:true},
  sfxEvents:[
    O.sfx("whoosh-medium-soft",{key:"listen",atFrame:112,duration:.56,gainDb:-13,lowpass:2580}),
    O.sfx("reverse-whoosh-short-soft",{key:"generate",atFrame:373,duration:.32,gainDb:-13,lowpass:2600}),
    O.sfx("boom-hit-soft",{key:"brand",atFrame:781,gainDb:-15,lowpass:1660}),
  ],
  sheetTimes:[0,70,117,152,208,241,298,346,374,424,493,553,610,651,727,855].map(f=>f/60),
});
