// 暗黑纵深。一条走不完的廊道：每扇亮窗里是下一个房间，镜头只往里走。近的飞快掠过，远的慢慢移。
OilStyle.define({
  id:"obsidian-depth",
  signature:"dive",
  defaults:{"titles.create":{mode:"lines"}},
  shared(K){
    const {clamp,lerp}=K,css=(el,s)=>Object.assign(el.style,s);
    const make=(p,s,tag="div")=>{const el=document.createElement(tag);css(el,{boxSizing:"border-box",position:"absolute",...s});p?.append(el);return el};
    const noise=n=>{const x=Math.sin(n*127.1+11.7)*43758.5453;return x-Math.floor(x)};
    const swift=t=>1-(1-clamp(t))**4;
    const push=t=>{const u=clamp(t);return u*u*u*(u*(6*u-15)+10)};
    // Leans in, rushes, then arrives softly.
    const plunge=t=>{const u=clamp(t);let a=0,b=1;for(let i=0;i<22;i++){const m=(a+b)/2,x=3*m*(1-m)**2*.60+3*m*m*(1-m)*.20+m**3;x<u?a=m:b=m}const m=(a+b)/2;return 3*m*m*(1-m)+m**3};
    return {clamp,lerp,css,make,noise,swift,push,plunge,YELLOW:"#FACC15",
      TONES:{dark:{base:"#07090B",wall:"#0E1216",side:"#12171C",floor:"#171D23",line:"255,255,255",ink:"#F7F9FA",frame:"#F4F7F8",glow:"226,238,255"},light:{base:"#FFFFFF",wall:"#EEF1F3",side:"#E9EDF0",floor:"#F6F8F9",line:"20,28,36",ink:"#0B0E11",frame:"#FACC15",glow:"255,255,255"}}};
  },
  parts:{
    // 一个有远近的空间，里面放什么都行。add 时按开场镜头里看到的位置和大小摆，z 是离镜头多远；
    // 镜头一动，近的快、远的慢，没对上焦的自己虚掉。
    space({K,css,make,clamp,lerp},host=document.body,{lens=1,background="#07090B"}={}){
      const W=innerWidth,H=innerHeight,V=H>W,u=V?W/1080:Math.min(W/1920,H/1080),el=make(host,{inset:0,overflow:"hidden",background}),items=[];let keys=[{t:0}];el.dataset.allowHClip="true";el.dataset.clipReason="这一层就是画面边缘，出画的字另有检查";
      el.style.setProperty("--u",u+"px");
      const D={el,W,H,V,u,items,
        // x、y 是中心，按画面比例。w、h 用像素或 css 写法。pose(t) 可以再改 x、y、z、opacity。
        add(what,{x=.5,y=.5,z=4,w,h,pose,flat=false,front=false,...style}={}){
          const box=make(el,{left:0,top:0,transformOrigin:"0 0",...(w!==undefined?{width:typeof w==="number"?w*u+"px":w}:{}),...(h!==undefined?{height:typeof h==="number"?h*u+"px":h}:{}),...style});
          if(typeof what==="string")box.innerHTML=what;else if(what)box.append(what);
          // front: a layer that is meant to stand in the way, half out of frame. Everything else must stay readable.
          if(front){box.dataset.check="crop-ok overlap-ok";box.dataset.revealClip="true";box.dataset.clipOk="1";box.dataset.allowOverlap="true"}
          const m={el:box,x,y,z,pose,flat};items.push(m);return m},
        // 镜头走到哪、对着多远的地方对焦。[{t, x, y, z, focus}]，没写的沿用上一个，都从 0 起步。
        shoot(list){const full=[];let last={x:0,y:0,z:0,focus:null,...list[0]};for(const k of list){last={...last,ease:undefined,...k};full.push(last)}keys=full;
          // A real move of the lens is heard once, at its fastest.
          full.forEach((b,i)=>{const a=full[i-1];if(!a||Math.hypot(b.x-a.x,b.y-a.y)+Math.abs(b.z-a.z)<.35)return;K.events?.register({id:"space-"+b.t.toFixed(2),kind:"style-move",subject:"space",layer:"authored",tStart:a.t,tEnd:b.t,attributes:{sounds:[{at:(a.t+b.t)/2,type:"silk-shift",db:-19}]}})});
          return D},
        eye(t){
          const i=keys.findLastIndex(k=>k.t<=t),a=keys[Math.max(0,i)],b=keys[i+1]??a,v=clamp((t-a.t)/Math.max(1e-6,b.t-a.t)),k=b===a?0:(b.ease??(q=>q*q*q*(q*(6*q-15)+10)))(v),g=n=>lerp(a[n]??0,b[n]??0,k);
          // Focus travels in the reciprocal of distance, the way a real pull does.
          const z=g("z"),near=(c)=>c.focus==null?null:1/Math.max(.05,c.focus-(c.z??0)),fa=near(a),fb=near(b);return {x:g("x"),y:g("y"),z,f:fa==null||fb==null?fb??fa:lerp(fa,fb,k)}},
        render(t){const c=D.eye(t);
          for(const m of items){const p={x:m.x,y:m.y,z:m.z,opacity:1,...m.pose?.(t)},d=p.z-c.z;
            if(d<.06||p.opacity<=0){m.el.style.display="none";continue}
            m.el.style.display="";const s=p.z/d,X=W/2+((p.x-.5)*p.z-c.x)*W/d,Y=H/2+((p.y-.5)*p.z-c.y)*H/d,off=c.f==null||m.flat?0:Math.abs(1/d-c.f)*26*lens*u;
            css(m.el,{zIndex:Math.round(5000-d*100),opacity:p.opacity,transform:`translate(${X}px,${Y}px) scale(${s}) translate(-50%,-50%)`,filter:off/s>.25?`blur(${Math.min(off,60*u)/s}px)`:"none"})}}};
      return D;
    },
    // 房间按走进去的顺序建。window 写亮窗的左上角（占画面比例），deep 是窗比画面小几倍。
    stage({css,make,clamp,lerp,noise,TONES},host=document.body,opt={}){
      const W=innerWidth,H=innerHeight,V=H>W,u=V?W/1080:Math.min(W/1920,H/1080);
      const el=make(host,{inset:0,overflow:"hidden",background:"#07090B",fontFamily:'"SF Pro Display","PingFang SC","Noto Sans SC",sans-serif'}),cv=make(el,{left:0,top:0,width:"100%",height:"100%"},"canvas");cv.width=W;cv.height=H;const c=cv.getContext("2d");
      const D={el,W,H,V,u,rooms:[],trips:[],frames:[],
        room({tone="dark",light="white",window:win=V?[.31,.55]:[.565,.30],deep=V?2.9:2.8}={}){
          const [hx,hy]=[win?win[0]*W:W*.36,win?win[1]*H:H*.33],k=win?deep:3.4,r={i:D.rooms.length,tone,T:light==="yellow"&&tone==="dark"?{...TONES.dark,frame:"#FACC15",glow:"255,196,40",wash:"226,238,255",warm:true}:TONES[tone],K:k,open:!!win,cx:hx/(1-1/k),cy:hy/(1-1/k),items:[],run:()=>0,left:()=>0,el:make(el,{inset:0,zIndex:50-D.rooms.length,pointerEvents:"none"})};
          D.rooms.push(r);return r;
        },
        trip(at,start,end,to,ease){const last=D.trips.at(-1);if(last&&start<last.end)throw new Error(`${start.toFixed(2)} 秒出发时，上一程还没走到（${last.end.toFixed(2)} 秒到）`);D.trips.push({at,start,end,to,ease})},
        // Where the camera is, in rooms. It never quite stops: a slow creep keeps near and far apart.
        place(t){const creep=(i,t0)=>i+.045*(1-Math.exp(-Math.max(0,t-t0)/3.2));let p=creep(0,0);
          for(const x of D.trips){if(t<=x.start)break;const k=x.ease((t-x.start)/(x.end-x.start));p=lerp(p,creep(x.to,x.end),k)}return p},
        render(t){
          const p=Math.min(D.place(t),D.rooms.length-.001),i=Math.max(0,Math.floor(p)),f=p-i;for(const r of D.rooms)r.el.style.display="none";
          for(const fn of D.frames)fn(t);
          c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,W,H);
          const walk=(n,z0,sx,sy,clip,level)=>{const r=D.rooms[n];if(!r)return;
            const at=(x,y,s)=>[r.cx+(x-r.cx)*s+sx,r.cy+(y-r.cy)*s+sy],wall=r.K+r.left(t),q=1/(wall-z0),[wx,wy]=at(0,0,q),ww=W*q,wh=H*q;
            if(clip.w<3||clip.x>W||clip.y>H||clip.x+clip.w<0||clip.y+clip.h<0)return;
            c.save();c.beginPath();c.roundRect(clip.x,clip.y,clip.w,clip.h,clip.r);c.clip();
            corridor(r,z0,at,t,wall);c.restore();
            const next=D.rooms[n+1];
            if(r.open&&next){const rad=Math.min(ww*.035,26*u*q*2.6)*(1-clamp((q-.55)/.45)),b=Math.max(1.2,ww*.017);
              c.save();c.beginPath();c.roundRect(clip.x,clip.y,clip.w,clip.h,clip.r);c.clip();
              c.shadowColor=`rgba(${r.T.glow},.62)`;c.shadowBlur=ww*(r.T.warm?.075:.16);c.fillStyle=r.T.frame;c.beginPath();c.roundRect(wx-b,wy-b,ww+b*2,wh+b*2,rad+b);c.fill();c.shadowBlur=0;c.restore();
              const x0=Math.max(clip.x,wx),y0=Math.max(clip.y,wy),hole={x:wx,y:wy,w:ww,h:wh,r:rad};
              if(level<3){const nz=z0-wall+1,nq=1/(1-nz);walk(n+1,nz,wx-next.cx*(1-nq),wy-next.cy*(1-nq),hole,level+1)}else{c.fillStyle=next.T.base;c.fillRect(wx,wy,ww,wh)}
            }
            css(r.el,{display:"block",clipPath:level?`inset(${clip.y}px ${W-clip.x-clip.w}px ${H-clip.y-clip.h}px ${clip.x}px round ${clip.r}px)`:"none"});
            for(const m of r.items){
              const s=m.pose?.(t)??{},far=s.far??0,z=(s.z??m.z)+far,gap=z-z0-(s.near??0),ox=s.x??m.x,oy=s.y??m.y;
              if(s.hide||gap<.13){m.el.style.display="none";continue}
              const real=(s.z??m.z)/gap,q0=1/(1-z0),d=z0<0&&!s.deep?(far?real*q0:Math.pow(q0,1-.035*m.z)):real,k=d*(s.scale??1),[x,y]=at(ox,oy,d);
              if(k<.012||k>14){m.el.style.display="none";continue}
              const seen=m.text?clamp((q0-.24)/.09):1;if(z0<0&&seen<=0){m.el.style.display="none";continue}
              const lens=Math.max(0,d-1.45)*5.5*u/k;
              css(m.el,{display:"block",opacity:(z0<0?seen:1)*clamp((gap-.13)/.24),zIndex:m.top?5000:Math.round(2000-gap*100),transform:`translate(${x}px,${y}px) scale(${k})${m.turn?` perspective(${1400*u}px) rotateY(${m.turn}deg)`:""}`,filter:lens>.15?`blur(${Math.min(lens,16*u)}px)`:"none"});
            }
          };
          walk(i,D.rooms[i].K*(1-D.rooms[i].K**-f),0,0,{x:0,y:0,w:W,h:H,r:0},0);
        }};
      // Floor, walls and ceiling in true perspective, lit by the window at the far end.
      const corridor=(r,z0,at,t,wall)=>{
        const T=r.T,near=Math.max(1e-3,.22),end=r.open?wall:14,ring=z=>{const s=1/Math.max(near,z-z0),[x,y]=at(0,0,s);return [x,y,x+W*s,y+H*s]},A=ring(z0+near),B=ring(end);
        const quad=(a,b,cc,d,fill)=>{c.fillStyle=fill;c.beginPath();c.moveTo(...a);c.lineTo(...b);c.lineTo(...cc);c.lineTo(...d);c.closePath();c.fill()};
        quad([A[0],A[1]],[A[2],A[1]],[B[2],B[1]],[B[0],B[1]],T.base);quad([A[0],A[1]],[B[0],B[1]],[B[0],B[3]],[A[0],A[3]],T.wall);quad([A[2],A[1]],[B[2],B[1]],[B[2],B[3]],[A[2],A[3]],T.side);quad([A[0],A[3]],[B[0],B[3]],[B[2],B[3]],[A[2],A[3]],T.floor);
        if(!r.open){c.fillStyle=T.base;c.fillRect(B[0],B[1],B[2]-B[0],B[3]-B[1])}
        // Seams across the corridor slide by; seams along it stay put.
        const run=r.run(t),step=.5;c.lineWidth=Math.max(1,1.5*u);
        for(let j=Math.floor((z0+near+run)/step)+1;j*step-run<end;j++){const z=j*step-run,g=ring(z),fade=clamp((z-z0)/.6)*clamp((end+2-z)/(end*.8));c.strokeStyle=`rgba(${T.line},${(j%4?.16:.5)*fade})`;c.strokeRect(g[0],g[1],g[2]-g[0],g[3]-g[1])}
        c.strokeStyle=`rgba(${T.line},.10)`;c.beginPath();for(let j=0;j<=6;j++){const k=j/6;c.moveTo(lerp(A[0],A[2],k),A[3]);c.lineTo(lerp(B[0],B[2],k),B[3]);if(j===0||j===6){c.moveTo(lerp(A[0],A[2],k),A[1]);c.lineTo(lerp(B[0],B[2],k),B[1])}}c.stroke();
        // Two strips of light where the walls meet the floor. They carry the eye inward.
        for(const [a,b] of [[0,0],[2,2]]){const g=c.createLinearGradient(A[a],A[3],B[b],B[3]);g.addColorStop(0,`rgba(${T.glow},${r.tone==="dark"?.10:.0})`);g.addColorStop(1,`rgba(${T.glow},.95)`);if(r.tone==="dark"){c.fillStyle=g;const w=34*u,q=w*(B[2]-B[0])/(A[2]-A[0]);c.beginPath();c.moveTo(A[a]-(a?w:0),A[3]);c.lineTo(A[a]+(a?0:w),A[3]);c.lineTo(B[b]+(b?0:q),B[3]);c.lineTo(B[b]-(b?q:0),B[3]);c.closePath();c.fill()}}
        const mx=(B[0]+B[2])/2,my=(B[1]+B[3])/2,bw=B[2]-B[0];
        if(r.open){ // light falls out of the window onto everything around it
          const lit=T.wash??T.glow,m=T.warm?.42:1,g=c.createRadialGradient(mx,my,bw*.3,mx,my,bw*1.75);g.addColorStop(0,`rgba(${lit},${r.tone==="dark"?.34*m:.9})`);g.addColorStop(.35,`rgba(${lit},${r.tone==="dark"?.13*m:.4})`);g.addColorStop(1,`rgba(${lit},0)`);c.fillStyle=g;c.fillRect(0,0,W,H);
          const L=ring(Math.max(z0+near,z0+(wall-z0)*.30)),h=c.createLinearGradient(0,B[3],0,L[3]);if(T.warm){ // dim yellow turns olive on a dark floor, so it cools through amber as it fades
            h.addColorStop(0,"rgba(255,206,40,.88)");h.addColorStop(.25,"rgba(255,184,40,.44)");h.addColorStop(.5,"rgba(255,176,60,.12)");h.addColorStop(.75,"rgba(255,190,110,.02)");h.addColorStop(1,"rgba(255,200,140,0)")}else{h.addColorStop(0,`rgba(${T.glow},${r.tone==="dark"?.42:.9})`);h.addColorStop(1,`rgba(${T.glow},0)`)};quad([B[0],B[3]],[B[2],B[3]],[lerp(L[0],L[2],.86),L[3]],[lerp(L[0],L[2],.14),L[3]],h);
        }else if(r.tone==="dark"){const g=c.createRadialGradient(mx,my,0,mx,my,Math.max(W,H)*.24);g.addColorStop(0,`rgba(${T.glow},.42)`);g.addColorStop(.3,`rgba(${T.glow},.13)`);g.addColorStop(1,`rgba(${T.glow},0)`);c.fillStyle=g;c.fillRect(0,0,W,H)}
        // Dust: the nearest specks tell you how fast you are going.
        const span=end-.2;for(let j=0;j<46;j++){const z=((noise(j*3+r.i*50)*span-run)%span+span)%span+.25;if(z-z0<.16)continue;const s=1/(z-z0),[x,y]=at(noise(j*7+1)*W*1.1-W*.05,noise(j*11+5)*H,s),R=Math.min(5*u,1.5*u*s);if(x<0||y<0||x>W||y>H)continue;c.fillStyle=`rgba(${T.line},${.34*clamp(s*1.2)*clamp((z-z0-.16)/.3)})`;c.beginPath();c.arc(x,y,R,0,7);c.fill()}
      };
      return D;
    },
    // 字。z 越小越近，走过去时越先掠过。<b> 是黄。给 at 就从远处走到跟前，不给就一直在那个房间里。
    words({K,css,make,swift,YELLOW},D,html,{room=D.rooms[0],x=.07,y=.5,size,width=D.V?.86:.46,z=1.7,weight=800,at,out,align="left"}={}){
      const {W,H,u}=D,L=K.language,letters=L.latin(html),set={font:'-apple-system,BlinkMacSystemFont,"SF Pro Display",sans-serif',weight,spacing:-.025};
      if(letters&&size===undefined&&!/<br>/.test(html))html=L.fit(html,{...set,width:width*W/u,height:Math.min(.5,1.5*Math.min(y,1-y))*H/u,leading:1.18,rows:4,max:D.V?300:260}).html;
      const lines=html.split(/<br>/),long=letters?Math.max(...lines.map(l=>L.em(l,set)))+.2*/<b>/.test(html):Math.max(...lines.map(l=>[...l.replace(/<[^>]+>/g,"")].reduce((a,c)=>a+(c.charCodeAt(0)<256?.60:1),0))),fit=width*W/u/long/1.01;size=size?Math.min(size,fit):Math.min(fit,D.V?300:260);
      const el=make(room.el,{left:0,top:0,width:width*W+"px",transformOrigin:"0 0",textAlign:align,color:room.T.ink,fontSize:size*u+"px",fontWeight:weight,...(letters?{fontFamily:set.font}:{}),lineHeight:1.18,letterSpacing:"-.025em",whiteSpace:"nowrap",fontVariantNumeric:"tabular-nums"});
      el.innerHTML=lines.map(l=>`<div>${l}</div>`).join("");for(const b of el.querySelectorAll("b"))css(b,{fontWeight:"inherit",...(room.tone==="light"?{background:YELLOW,padding:"0 .1em",margin:"0 -.02em",borderRadius:".1em"}:{color:YELLOW})});
      const m={el,room,z,x:x*W,y:y*H-size*u*1.18*lines.length/2,size,text:true,w:width*W,h:size*u*1.18*lines.length};
      m.pose=t=>{const k=at===undefined?1:swift((t-at)/.75),o=out===undefined?0:Math.max(0,(t-out)/.45)**2;return {hide:at!==undefined&&t<at||o>1,far:(1-k)*26,near:o*z*.95}};
      room.items.push(m);return m;
    },
    // 图、界面或一段 SVG，像一块板立在房间里。turn 是朝里偏多少度。
    card({css,make,swift},D,src,{room=D.rooms[0],x=.5,y=.5,w=.3,h,z=1.4,turn=0,at,out,round=.035,focus="50% 50%"}={}){
      const {W,H,u}=D,pw=w*W,ph=h?h*H:pw*.64,el=make(room.el,{left:0,top:0,width:pw+"px",height:ph+"px",transformOrigin:"0 0",borderRadius:round*pw+"px",overflow:"hidden",background:"#151B21",boxShadow:`0 0 0 ${Math.max(1,1.5*u)}px rgba(255,255,255,.20)`});
      const img=make(el,{inset:0,width:"100%",height:"100%",objectFit:"cover",objectPosition:focus},typeof src==="string"?"img":"div");if(typeof src==="string")img.src=src;else{img.append(src);css(src,{width:"100%",height:"100%",display:"block"})}
      const m={el,img,room,z,turn,x:x*W-pw/2,y:y*H-ph/2,w:pw,h:ph};
      m.pose=t=>{const k=at===undefined?1:swift((t-at)/.8),o=out===undefined?0:Math.max(0,(t-out)/.45)**2;return {hide:at!==undefined&&t<at||o>1,far:(1-k)*26,near:o*z*.95}};
      room.items.push(m);return m;
    }
  },
  moves:{
    // 招牌：钻进亮窗，窗里就是下一个房间。近处的字和图先从耳边掠过去。
    dive({plunge},D,{to,at,dur=1.15}){
      const n=D.rooms.indexOf(to),from=D.trips.at(-1)?.to??0;
      if(n!==from+1)throw new Error(`dive 一次只走进下一个房间。现在在第 ${from+1} 间，要去第 ${n+1} 间。往回走用 retreat`);
      if(!D.rooms[from].open)throw new Error(`第 ${from+1} 间没有窗（window:null），走不进去`);
      const start=at-dur*.42;D.trip(at,start,start+dur,n,plunge);
      return {clock:{start,peak:at,settle:start+dur},sounds:[{at:at-.02,type:"silk-shift",db:-13},{at:start+dur*.72,sample:"bass-impact",db:-25}]};
    },
    // 倒着退出来：刚才走过的房间一层层缩回窗里，最后看见它们套在一起。
    retreat({push},D,{to,at,dur=1.7}){
      const n=D.rooms.indexOf(to),from=D.trips.at(-1)?.to??0;if(n>=from)throw new Error("retreat 只能退回前面走过的房间");
      const start=at-dur/2;D.trip(at,start,start+dur,n,push);
      return {clock:{start,peak:at,settle:start+dur},sounds:Array.from({length:from-n},(_,i)=>({at:start+dur*(.36+.28*(i+.5)/(from-n)),type:"silk-shift",db:-16-i}))};
    },
    // 一路经过：几个站点从远处迎面过来，从两边掠过，数字跟着走，最后一站停在面前。
    pass({K,css,make,clamp,lerp,push,YELLOW},D,marks,{room=D.rooms[0],at,dur=4.2,unit="",from=0,size,number=D.V?[.07,.07]:[.07,.14]}){
      const {W,H,V,u}=D,gap=3.4,total=gap*marks.length,open=room.open;
      // Stops go by beside the lens or under it, never into it.
      // One smooth curve for the ride: gather speed, cruise, brake into the last stop.
      const travel=t=>{const k=clamp((t-at)/dur),a=.14,b=.34,v=1/(1-a/2-b/2);return total*(k<a?v*k*k/(2*a):k<1-b?v*(k-a/2):1-v*(1-k)**2/(2*b))};
      room.run=travel;room.left=t=>total-travel(t);const stop=1.9,big=size??(V?170:150);
      const items=marks.map(([name,value,src],j)=>{const last=j===marks.length-1,el=make(room.el,{left:0,top:0,transformOrigin:"0 0",color:last?YELLOW:room.T.ink,whiteSpace:"nowrap",fontWeight:800,letterSpacing:"-.02em"});
        const pw=(last&&!open?(V?.86:.42):V?.60:last?.33:.36)*W,ph=pw*.68;
        if(src){const box=make(el,{position:"relative",width:pw+"px",height:ph+"px",borderRadius:pw*.035+"px",overflow:"hidden",boxShadow:`0 0 0 ${1.5*u}px rgba(255,255,255,.22)`,background:"#151B21"});const im=make(box,{inset:0,width:"100%",height:"100%",objectFit:"cover"},typeof src==="string"?"img":"div");if(typeof src==="string")im.src=src;else{im.append(src);css(src,{width:"100%",height:"100%",display:"block"})}}
        const tx=make(el,{position:"relative",fontSize:big*(src?.62:1)*u+"px",lineHeight:1.2,marginTop:src?18*u+"px":0});tx.textContent=name;el.dataset.allowOverlap="true"; // stops ahead shrink into one point
        if(K.language.latin(name)){tx.style.fontFamily='-apple-system,BlinkMacSystemFont,"SF Pro Display",sans-serif';K.language.snug(tx,(last?(open?.40:V?.88:.50):V?.80:.36)*W)}const low=!last&&(V||j%2===0);if(low&&src)el.prepend(tx); // these leave under the lens, clear of the number, so the name rides on top
        const wide=src?pw:K.language.latin(name)?tx.offsetWidth:[...name].length*big*u,tall=(src?ph+18*u:0)+big*(src?.62:1)*1.2*u,side=j%2?1:-1;
        const x=last?(open?W*.07:(V?W*.5:W*.66)-wide/2):(V?(side<0?W*.04:W*.96-wide):side<0?Math.min(W*.10,room.cx-W*.05-wide):Math.max(W*.90-wide,room.cx+W*.05)),y=last?H*(open&&V?.30:open?.62:V?.52:.56)-tall/2:low?room.cy+H*(V?.04:.01):H*.54-tall/2,z0=stop+gap*(j+1);
        const m={el,room,z:stop,x,y};m.pose=t=>{const z=z0-travel(t);return {hide:z<.13,far:Math.abs(z-stop)>1e-4?z-stop:0,near:0,deep:Math.abs(z-stop)>1e-4}};room.items.push(m);return {...m,value,z0}});
      const num=make(room.el,{left:0,top:0,transformOrigin:"0 0",color:room.T.ink,fontWeight:800,fontSize:Math.min((V?190:200)*u,W*(V?.86:.60)/(Math.max(...marks.map(m=>m[1].toLocaleString("en-US").length))*.6+(K.language.latin(unit)?K.language.em(unit,{weight:800})*.42+.2:[...unit].length*.5)))+"px",lineHeight:1,letterSpacing:"-.035em",whiteSpace:"nowrap",fontVariantNumeric:"tabular-nums"}),val=make(num,{position:"static"},"span"),un=make(num,{position:"static",fontSize:".42em",marginLeft:".18em",letterSpacing:0},"span");un.textContent=unit;if(K.language.latin(unit))num.style.fontFamily='-apple-system,BlinkMacSystemFont,"SF Pro Display",sans-serif';
      room.items.push({el:num,room,z:1.5,x:number[0]*W,y:number[1]*H,top:true,pose:t=>({hide:t<at-.35})});
      const stops=[0,...items.map((m,j)=>gap*(j+1))],vals=[from,...marks.map(m=>m[1])];
      D.frames.push(t=>{const d=travel(t);let j=stops.findLastIndex(s=>s<=d);const v=j>=stops.length-1?vals.at(-1):lerp(vals[j],vals[j+1],(d-stops[j])/gap);val.textContent=Math.round(v).toLocaleString("en-US");css(num,{clipPath:`inset(-5% ${100-100*push((t-at+.35)/.35)}% -10% 0)`})});
      const when=d=>{let a=at,b=at+dur;for(let i=0;i<30;i++){const m=(a+b)/2;travel(m)<d?a=m:b=m}return a};
      return {items,clock:{start:at,peak:at+dur*.4,settle:at+dur},sounds:[...items.slice(0,-1).map((m,j)=>({at:when(m.z0-.5),type:"silk-shift",db:-17})),{at:at+dur-.12,sample:"bass-impact",db:-22}]};
    },
    // 挑一个：选中的那块迎面走到跟前，其余的从镜头两边掠过去。
    pick({push,clamp},D,cards,index,{at,x=.5,y=.5,grow=1.6,dur=.8}){
      cards.forEach((m,i)=>{const was=m.pose,mine=i===index;m.pose=t=>{const s=was(t),k=push((t-at)/dur);if(k<=0)return s;return mine?{...s,x:m.x+(x*D.W-m.w*grow/2-m.x)*k,y:m.y+(y*D.H-m.h*grow/2-m.y)*k,scale:1+(grow-1)*k}:{...s,near:(s.near??0)+Math.pow(clamp((t-at)/(dur*.8)),2)*m.z,hide:s.hide||t>=at+dur*.8}}});
      return {clock:{start:at,peak:at+dur*.5,settle:at+dur},sounds:[{at:at+dur*.45,type:"silk-shift",db:-16}]};
    }
  }
});
