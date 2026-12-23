// 无边白板 · 难写对的工具：一只手、一张能拖的纸、几条手感曲线，和几样贴上来的材料。
// 画面本身请为题目现写。这里的东西可以抄走改，也可以不用。
OilStyle.define({
  id:"freeform-canvas",
  signature:"curve",
  // 字体随风格一起走，写进 oil-style.js，别的电脑上也是同一个样子。授权在 fonts/ 里。
  fonts:[{file:"fonts/hei.woff2",family:"Board Sans",weight:"500"},{file:"fonts/mono.woff2",family:"Board Mono",weight:"400"},{file:"fonts/serif.woff2",family:"Board Serif",weight:"600"},{file:"fonts/italic.woff2",family:"Board Italic",weight:"400"}],
  defaults:{"titles.create":{mode:"quiet"}},
  shared(K){
    const {clamp,lerp}=K,seg=(t,a,d)=>clamp((t-a)/Math.max(1e-6,d));
    const curves={
      // 一下到位，马上停住：贴上、弹出、打开
      snap:k=>1-(1-clamp(k))**4,
      // 冲过头约一成，马上回来停稳：落下、冒出来、站起来
      pop:k=>k<=0?0:k>=1?1:1-Math.exp(-6.5*k)*Math.cos(k*8.5)*(1-k**3),
      // 慢起快走再收稳：拿过来、变形、镜头
      flow:k=>{k=clamp(k);return k<.5?8*k**4:1-(-2*k+2)**4/2},
      // 甩出去，越滑越慢，自己停
      coast:k=>1-(1-clamp(k))**4,
      // 越来越快，撞停
      fall:k=>clamp(k)**2.3,
      // 被碰了一下：过去、回来、停住。返回偏多少，乘上像素或角度用
      knock:k=>k>0&&k<1?Math.sin(k*Math.PI*3)*(1-k)**2:0
    };
    // 拖一把画布，走 d 像素用 dur 秒。前半段手抓着，手走多少画布走多少；松手那一刻多快，画布就从多快开始往下慢，自己停。
    // 手一把最多够 reach 那么远，剩下的靠滑。近的稳稳放到，远的才甩
    const tug=(d,dur,reach)=>{const held=Math.min(d*.8,reach),glide=d-held,r=lerp(.9,1.9,clamp((glide/d-.15)/.33)),v=(r*held+4*glide)/dur,off=r*held/v,rest=dur-off;
      return {off,v,held,at:s=>{if(s<=0)return 0;if(s<off){const u=s/off;return held*u**3*(4-r+(r-3)*u)}return held+glide*(1-(1-clamp((s-off)/rest))**4)}}};
    const hands=new Map(),smooth=k=>{k=clamp(k);return k*k*(3-2*k)};
    // 一个目标可以是元素、[x,y]，或者随时间走的函数。坐标都是屏幕像素。
    const spot=(s,t)=>{const o=typeof s.to==="function"?s.to(t):s.to;if(Array.isArray(o))return o;if(!o?.getBoundingClientRect)throw Error(`${s.t} 秒那一处没有写去哪，to 可以给元素、[x,y] 或 t=>[x,y]`);const b=o.getBoundingClientRect();return [b.x+b.width*(s.rx??.5),b.y+b.height*(s.ry??.5)]};
    // 拿过来的快慢，和松手后晃几下停住：幅度、快慢、多久停
    const carry=k=>smooth(smooth(k)),wob=(s,a,f=26,d=7)=>s<=0?0:a*Math.exp(-d*s)*Math.sin(f*s),show=(e,on)=>e.style.visibility=on?"inherit":"hidden",dice=s=>()=>(s=(s*16807)%2147483647)/2147483647;
    const NS="http://www.w3.org/2000/svg",draw=(e,html,z=0)=>{const s=document.createElementNS(NS,"svg");s.setAttribute("style",`position:absolute;left:0;top:0;width:1px;height:1px;overflow:visible;z-index:${z}`);s.innerHTML=html;e.append(s);return s};
    // 贴上来的东西都从这里起：一个摆在最后位置的框。t 和 by 不写就是已经贴好的
    const lay=(paper,o,name)=>{if(!paper?.act)throw Error(`S.${name} 的第一个参数是 S.sheet 给的画布`);for(const k of ["x","y","w"])if(!Number.isFinite(o[k]))throw Error(`S.${name} 要写 ${k}`);if(o.t!==undefined&&!o.by)throw Error(`S.${name} 写了 t 就要写 by，是哪只手放上来的`);
      const el=document.createElement("div");Object.assign(el.style,{position:"absolute",left:o.x+"px",top:o.y+"px",width:o.w+"px",height:o.h?o.h+"px":"",zIndex:o.z??5});paper.el.append(el);
      const go=o.t!==undefined,side=o.from??"left",far=(w=o.w)=>{const [l]=paper.toPaper([0,0],o.t),[r]=paper.toPaper([innerWidth,0],o.t);const m=40+.2*Math.max(o.h??0,Math.min(o.w,600));return side==="right"?r-o.x+m:l-o.x-w-m};if(!["left","right"].includes(side))throw Error(`S.${name} 的 from 写 left 或 right`);
      const text=(html,css)=>{const e=document.createElement("div");Object.assign(e.style,{position:"absolute",fontWeight:600,...css});if(html?.nodeType)e.append(html);else e.innerHTML=html??"";el.append(e);return e};
      return {el,go,side,far,text,hold:(t,until,f,more)=>o.by.path([{t,until,to:q=>paper.toScreen(f(q),q),...more}]),run:f=>{paper.act(f);f(go?-9:1e6)},at:q=>go?q:1e6}};
    return {K,clamp,lerp,seg,curves,tug,hands,smooth,spot,carry,wob,show,dice,draw,lay};
  },
  parts:{
    // 一只手。同一个名字永远只有这一只，去下一处是走过去的，来不及走会报错。
    // me.path([{t:1.2,to:按钮,press:true},{t:2,to:卡片,until:3.1}])，until 之前一直贴着那样东西，grab:true 是握拳
    hand({K,clamp,lerp,seg,curves,hands,smooth,spot},host,{name="",color="#0F1215",size=46,act}={}){
      if(hands.has(name))return hands.get(name);
      const u=Math.min(innerWidth/1920,innerHeight/1080)*(innerHeight>innerWidth?1.7:1),el=document.createElement("div");Object.assign(el.style,{position:"absolute",left:0,top:0,zIndex:90,pointerEvents:"none"});el.dataset.oilCursor="1";
      el.innerHTML=`<svg width="${size*u}" height="${size*u}" viewBox="0 0 28 28" style="position:absolute;overflow:visible"><path d="M0 0L28 12.500L15.500 16.500L9.500 28Z" fill="${color}" stroke="#fff" stroke-width="3" stroke-linejoin="round" paint-order="stroke"/></svg>`+(name?`<span style="position:absolute;left:${34*u}px;top:${44*u}px;padding:${8*u}px ${16*u}px;border-radius:${7*u}px;background:${color};color:#fff;font:600 ${30*u}px/1.2 -apple-system,'SF Pro Display','PingFang SC','Board Sans',sans-serif;white-space:nowrap">${name}</span>`:"");
      host.append(el);const fist=K.canvas.createOSCursor(host,{variant:"macos",size:size*1.6*u,zIndex:90});fist.el.style.display="none";let stops=[];
      const end=s=>s.until??s.t+(s.press?.16:.06),
        // 松手以后手不会当场钉住，顺着劲再带一点
        left=(a,t)=>{const p=spot(a,a.to instanceof Function?end(a):t),e=.05*(1-Math.exp(-(t-end(a))/.05));return a.drift?[p[0]+a.drift[0]*e,p[1]+a.drift[1]*e]:p},api={el,
        path(list){list.forEach(s=>K.acting?.check(s,name));stops=[...stops,...list].sort((a,b)=>a.t-b.t);stops.forEach((s,i)=>{const p=stops[i-1];if(p&&s.t-end(p)<.16)throw Error(`${name||"光标"}在 ${end(p).toFixed(2)} 秒才离开上一处，${s.t.toFixed(2)} 秒就要到下一处，走不过去。至少留 0.3 秒，或者交给另一位同事`)});return api},
        at(t){
          if(!stops.length)return null;let i=-1;while(i+1<stops.length&&stops[i+1].t<=t)i++;const a=stops[i],b=stops[i+1];
          if(a&&t<=end(a))return {p:spot(a,t),s:a};
          if(!b)return {p:left(a,t),s:a,idle:true};
          const q=spot(b,b.t),p=a?left(a,t):[q[0]+innerWidth*.12,q[1]+innerHeight*.2],far=Math.hypot(q[0]-p[0],q[1]-p[1]),room=a?b.t-end(a):.55,T=Math.min(room,Math.max(.3,Math.min(.8,.26+far/(2700*u)))),k=curves.flow(seg(t,b.t-T,T));
          return {p:[lerp(p[0],q[0],k),lerp(p[1],q[1],k)-Math.sin(k*Math.PI)*Math.min(30*u,far*.07)],s:k>.5?b:a??b,near:t>b.t-.1&&b.grab||a?.grab&&t<end(a)+.12,away:!a&&t<b.t-T};
        },
        // 看得见的位置，绕路也算
        seen(q){const p=api.at(q);return p&&!p.away?K.acting.route(q=>api.at(q)?.p??p.p,stops.map(s=>K.acting.beat(s,end)),u).travel(q):null},
        render(t){
          const n=api.at(t);
          // 只有写了 act、mood 或扫过头这类动作才会演。没到第一站之前路还没开始，不算
          const body=n&&!n.away&&(act||act!==false&&K.acting?.wants(stops))?K.acting.pose(q=>api.at(q)?.p??n.p,stops.map(s=>K.acting.beat(s,end)),t,{play:act==="story"?"story":"calm",unit:u*size/46,flex:{lean:26,stretch:.8}}):null;
          if(!n||n.away){el.style.display=fist.el.style.display="none";return}
          const held=n.s?.grab&&t>=n.s.t&&t<=end(n.s),grip=held||n.near,dip=Math.max(0,...stops.filter(s=>s.press).map(s=>Math.sin(Math.PI*seg(t,s.t-.07,.22))));
          const tag=el.querySelector("span");if(tag){tag.style.top=(n.p[1]>innerHeight-112*u?-62:44)*u+"px";tag.style.left=(n.p[0]>innerWidth-46*u-tag.offsetWidth?-tag.offsetWidth-6*u:34*u)+"px";if(body)tag.style.transform=`translate(${body.tag[0].toFixed(1)}px,${body.tag[1].toFixed(1)}px) rotate(${body.tag[2].toFixed(2)}deg)`}
          if(body){n.p=[body.x,body.y];const art=el.firstChild;art.style.transformOrigin="0 0";art.style.transform=K.acting.matrix(body)}el.style.display=grip?"none":"";fist.el.style.display=grip?"":"none";el.style.transform=`translate(${n.p[0].toFixed(1)}px,${n.p[1].toFixed(1)}px) scale(${(1-.16*dip).toFixed(3)})`;
          if(grip){fist.setMode(held?"hand-grab":"hand-open");fist.setPosition(n.p[0],n.p[1])}
        }};
      hands.set(name,api);return api;
    },
    // 一件真材质的东西，透明底，直接摆在画布上。做法在公共工具里，见 OilKit.solid
    solid({K},...args){if(!K.solid)throw Error("S.solid 要新一点的 Oil Video，先更新 oil-video-v2");return K.solid(...args)},
    // 一张没有边的纸。往 paper.el 里放东西，坐标是纸上的像素，1920×1080 正好一屏（竖屏 1080×1920）。
    sheet({K,clamp,lerp,seg,curves,tug,smooth},host,{dots=true}={}){
      const V=innerHeight>innerWidth,W=V?1080:1920,H=V?1920:1080,f=innerWidth/W,el=document.createElement("div"),back=document.createElement("div"),moves=[],acts=[],within=K.acting?.within(el);
      Object.assign(back.style,{position:"absolute",inset:0,background:"#fff"});Object.assign(el.style,{position:"absolute",left:0,top:0,width:W+"px",height:H+"px",transformOrigin:"0 0"});host.append(back,el);
      const view=t=>{let c={x:0,y:0,z:1};for(const m of moves){if(t<=m.t)break;const k=m.pull?m.pull.at(t-m.t)/m.d:curves.flow(seg(t,m.t,m.dur)),u=m.pull?seg(t,m.t,m.pull.off):0,b=m.bow?m.bow*16*u*u*(1-u)*(1-u):0;
        c={x:lerp(c.x,m.x,k)+b*(m.dir?.[1]??0),y:lerp(c.y,m.y,k)-b*(m.dir?.[0]??0),z:Math.exp(lerp(Math.log(c.z),Math.log(m.z),k))}}return c};
      const toScreen=([x,y],t)=>{const c=view(t);return [((x-c.x-W/2)*c.z+W/2)*f,((y-c.y-H/2)*c.z+H/2)*f]},toPaper=([x,y],t)=>{const c=view(t);return [(x/f-W/2)/c.z+W/2+c.x,(y/f-H/2)/c.z+H/2+c.y]};
      const api={el,view,toScreen,toPaper,act:f=>acts.push(f),
        // 看哪里：paper.go([{t:3,x:1920,by:me}])。写 by 是那只手拖过去，不写是镜头自己走，z 是远近。
        // 多久由距离定，也能写 dur。很远会自己分两把拖，pulls 可以指定几把，hold:[.7,.6] 是从屏幕哪里抓起
        go(list){for(const m of list){const c=view(m.t+99),x=m.x??c.x,y=m.y??c.y,z=m.z??1;if(!m.by){moves.push({...m,x,y,z,dur:m.dur??1});moves.sort((a,b)=>a.t-b.t);continue}
          const dx=(x-c.x)*c.z*f,dy=(y-c.y)*c.z*f,d=Math.hypot(dx,dy);if(d<1)throw Error(`${m.t} 秒这一把画布没有动，写上要去的 x 或 y`);
          const dir=[dx/d,dy/d],reach=.5*Math.min(innerWidth/Math.max(.01,Math.abs(dir[0])),innerHeight/Math.max(.01,Math.abs(dir[1]))),n=m.pulls??(d>2.3*reach?Math.ceil(d/(1.7*reach)):1),share=Array.from({length:n},(_,i)=>1+.12*(n-1-i)),sum=share.reduce((a,b)=>a+b),long=n*.5+.7*d/Math.hypot(innerWidth*Math.abs(dir[0]),innerHeight*Math.abs(dir[1]));
          let at=m.t,done=0;share.forEach((q,i)=>{const from=at,part=d*q/sum,dur=(m.dur??long)*q/sum,pull=tug(part,dur,reach),odd=Math.sin(m.t*7.3+i*2.1);done+=part;const k=done/d;
            const mid=[innerWidth*(.5+.05*odd),innerHeight*(.58+.07*odd)],s=(m.hold&&!i?[innerWidth*m.hold[0],innerHeight*m.hold[1]]:mid.map((v,j)=>v+dir[j]*pull.held/2)),grip=toPaper(s,at);
            moves.push({t:at,dur,d:part,pull,dir,bow:Math.min(20*f,part*.02)/f*Math.sign(odd||1),x:lerp(c.x,x,k),y:lerp(c.y,y,k),z:Math.exp(lerp(Math.log(c.z),Math.log(z),k))});moves.sort((a,b)=>a.t-b.t);
            m.by.path([{t:at-.07,until:at+pull.off,grab:true,drift:[-dir[0]*pull.v,-dir[1]*pull.v],to:t=>toScreen(grip,Math.max(from,t))}]);at+=dur})}return api},
        // 把东西放上来：paper.put(元素, {t:1.2, by:me})。先在 paper.el 里把它摆在最后的位置，这里只管它怎么来。
        // how："drag" 手从画面外拖进来，from 写 left right top bottom，或写另一个元素，就是从它身上复制一份拖出来；"draw" 从左上角拉框，松手才有内容；"type" 点一下，一个字一个字打。
        // 给一组元素就一次拖进来，第一个贴着手，其余慢半拍跟着。返回 {land}，是它落下的那一秒
        put(what,{t,by,how="drag",from="right",dur,soft}){
          const list=[].concat(what),e=list[0],S=i=>{const q=list[i];return {x:q.offsetLeft,y:q.offsetTop,w:q.offsetWidth,h:q.offsetHeight}},show=(q,on)=>q.style.visibility=on?"":"hidden",a=S(0);if(!by)throw Error("put 要写 by，是哪只手放上来的");
          if(how==="type"){const all=[...e.textContent],step=dur?dur/all.length:.07,T=all.length*step,bar=document.createElement("i");Object.assign(bar.style,{display:"inline-block",width:"3px",height:"1.05em",marginLeft:"4px",marginRight:"-7px",verticalAlign:"-.15em",background:"#0A66FF"});
            by.path([{t:t-.12,press:true,to:q=>toScreen([a.x+8,a.y+a.h*.6],q)}]);acts.push(q=>{const n=Math.ceil(clamp((q-t)/step,0,all.length));show(e,q>=t-.1);e.textContent=all.slice(0,n).join("");if(q<t+T+.25)e.append(bar)});return {land:t+T}}
          if(how==="draw"){const T=dur??.32+Math.hypot(a.w,a.h)/2600,box=document.createElement("div"),k=q=>smooth(seg(q,t,T));Object.assign(box.style,{position:"absolute",left:a.x+"px",top:a.y+"px",border:"3px solid #0A66FF",background:"rgba(10,102,255,.05)",boxSizing:"border-box",zIndex:80});el.append(box);
            by.path([{t,until:t+T,to:q=>toScreen([a.x+a.w*k(q),a.y+a.h*k(q)],q)}]);acts.push(q=>{const on=q>=t&&q<t+T;show(box,on);box.style.width=Math.max(3,a.w*k(q))+"px";box.style.height=Math.max(3,a.h*k(q))+"px";list.forEach(i=>show(i,q>=t+T))});return {land:t+T}}
          if(how!=="drag")throw Error("how 只有 drag、draw、type");
          const c=view(t),u=list.map((_,i)=>S(i)),x0=Math.min(...u.map(b=>b.x)),x1=Math.max(...u.map(b=>b.x+b.w)),y0=Math.min(...u.map(b=>b.y)),y1=Math.max(...u.map(b=>b.y+b.h)),g=[W/2/c.z,H/2/c.z],mid=[W/2+c.x,H/2+c.y];
          const o=from?.nodeType?[from.offsetLeft-a.x,from.offsetTop-a.y]:({left:[mid[0]-g[0]-x1-20,0],right:[mid[0]+g[0]-x0+20,0],top:[0,mid[1]-g[1]-y1-20],bottom:[0,mid[1]+g[1]-y0+20]})[from];if(!o)throw Error("from 写 left、right、top、bottom 或者一个元素");
          if(soft){const h=within(e);return api.tow(e,{t,dur,by,from:[h.x+o[0],h.y+o[1]]})}
          const T=dur??Math.min(1,.4+Math.hypot(...o)/2800),k=(q,i=0)=>{const v=smooth(smooth(seg(q,t,T)));if(!i)return v;const w=seg(q,t+.05*i,T);return smooth(smooth(w))+(w>=1?.012*curves.knock(seg(q,t+T+.05*i,.35)):0)},hold=[a.x+a.w*.6,a.y+Math.min(a.h*.55,a.h-10)];
          by.path([{t,until:t+T,to:q=>toScreen([hold[0]+o[0]*(1-k(q)),hold[1]+o[1]*(1-k(q))],q)}]);
          acts.push(q=>list.forEach((b,i)=>{const v=1-k(q,i);show(b,q>=t);b.style.translate=v?`${(o[0]*v).toFixed(2)}px ${(o[1]*v).toFixed(2)}px`:""}));return {land:t+T}},
        render(t){for(const run of acts)run(t);const c=view(t),x=(W/2-(c.x+W/2)*c.z)*f,y=(H/2-(c.y+H/2)*c.z)*f,g=40*c.z*f;el.style.transform=`translate(${x.toFixed(2)}px,${y.toFixed(2)}px) scale(${(c.z*f).toFixed(5)})`;const on=moves.some(m=>t>m.t&&t<m.t+m.dur);for(const [n,v] of [["data-check","crop-ok"],["data-clip-ok","1"]])on?el.setAttribute(n,v):el.removeAttribute(n);
          // 走快了，40 像素一格的点会看成没动。拖的时候每五格浮出一个大点，眼睛才跟得上
          if(dots){const a=Math.max(0,...moves.map(m=>m.pull?Math.min(seg(t,m.t,.12),1-seg(t,m.t+m.dur-.25,.4)):0)),dot=(c1,r)=>`radial-gradient(${c1} ${r*f*c.z}px,transparent ${(r+.4)*f*c.z}px)`;
            back.style.backgroundImage=(a?dot(`rgba(148,163,180,${a.toFixed(3)})`,4)+",":"")+dot("#D9DEE5",1.2);back.style.backgroundSize=(a?`${5*g}px ${5*g}px,`:"")+`${g}px ${g}px`;back.style.backgroundPosition=(a?`${x%(5*g)}px ${y%(5*g)}px,`:"")+`${x%g}px ${y%g}px`}}};
      // 叼走、甩开、点一下、扫过：paper.tow(元素,{t,by,to})、paper.toss、paper.poke、paper.graze。坐标是纸上的像素，by 是哪只手
      if(K.acting){const who=by=>by??fail(),fail=()=>{throw Error("要写 by，是哪只手做的")};Object.assign(api,K.acting.verbs({layer:el,box:within,hand:toScreen,u:1,at:(q,by)=>who(by).seen(q),say:(b,by)=>who(by).path([b]),each:f=>acts.push(f)}))}
      return api;
    },
    // 撕下来的一条纸：从画面边上抽出来，绷一下，往下一扯，沿锯齿撕开，再贴正。S.torn(paper,{x,y,w,text,t,by})
    torn({lerp,seg,curves,carry,wob,show,dice,draw,lay},paper,{h=140,text="",size,lines=true,tilt=-1.6,color="#FCFAF4",...o}={}){
      const {x,y,w,t=0}=o,p=lay(paper,{...o,h},"torn"),u=h/96,m=p.side==="right"?-1:1,T=[.62,.09,.26,.42],a=t+T[0]+T[1],b=a+T[2],land=b+T[3],r=dice(Math.round(x*7+y*3+w)+1),n=Math.round(h/(9*u)),ed=Array.from({length:n+1},(_,i)=>[(r()-.5)*13*u,i*h/n]),edge=ed.map(q=>`${(m>0?q[0]:w+q[0]).toFixed(1)} ${q[1].toFixed(1)}`),rest=document.createElement("div"),S=2*u;
      const look=(d,rule)=>`<path d="${d}" fill="${color}" stroke="#D9D3C4" stroke-width="${S*.8}" stroke-linejoin="round"/>${lines?rule:""}`,ln=(x0,x1)=>`<path d="M${x0} ${h*.86}H${x1}" stroke="#C9DAF5" stroke-width="${S}"/>`,red=m>0?26*u:w-26*u;
      draw(p.el,look(m>0?`M${edge.join("L")}H${w}V0Z`:`M${edge.join("L")}H0V0Z`,ln(8*u,w-8*u)+`<path d="M${red} 1V${h-1}" stroke="#F3B3A6" stroke-width="${S}"/>`));const L=6000,ex=ed.map(q=>`${((m>0?L:0)+q[0]).toFixed(1)} ${q[1].toFixed(1)}`);
      Object.assign(rest.style,{position:"absolute",left:0,top:0,zIndex:4});draw(rest,look(`M${ex.join("L")}H${m>0?0:L}V0Z`,ln(0,L)));if(p.go)paper.el.append(rest);
      p.text(text,{left:(m>0?42:20)*u+"px",right:(m>0?20:42)*u+"px",top:0,height:h*(lines?.92:1)+"px",display:"flex",alignItems:"center",fontSize:(size??h*.46)+"px",lineHeight:1.2,whiteSpace:"nowrap"});p.el.style.transformOrigin=m>0?"0 100%":"100% 100%";
      const X0=x-m*46*u,Y0=y+16*u,off=p.go?p.far():0,pose=q=>{const k=carry(seg(q,t,T[0])),st=5*u*carry(seg(q,a-.1,.1))*(1-seg(q,a,.06)),c=seg(q,a,T[2]),f=curves.flow(seg(q,b,T[3])),x0=lerp(X0+off,X0,k)+m*(st+3*u*c);
        return {k,x:lerp(x0,x,f)-x,y:lerp(Y0,y,f)-26*u*Math.sin(Math.PI*f)-y,a:lerp(m*8*c*c,tilt,f)+wob(q-land,1.1,24,8),s:1+.05*Math.sin(Math.PI*f)-.035*Math.sin(Math.PI*seg(q,land-.02,.18))}};
      p.run(z=>{const q=p.at(z),v=pose(q),k=curves.coast(seg(q,b,.32));show(p.el,q>=t);p.el.style.transform=`translate(${v.x}px,${v.y}px) rotate(${v.a}deg) scale(${v.s})`;show(rest,q>=t&&k<1);rest.style.transform=`translate(${lerp(X0+off,X0,v.k)+(m>0?-L:w)-m*k*Math.abs(off+m*w)}px,${Y0+wob(q-b,5*u,40,9)}px)`});
      if(p.go)p.hold(t,land+.06,q=>{const v=pose(q),A=v.a*Math.PI/180,g=m*(w-46*u),d=-38*u;return [x+v.x+(m>0?0:w)+g*Math.cos(A)-d*Math.sin(A),y+v.y+h+g*Math.sin(A)+d*Math.cos(A)]});return {el:p.el,rip:a,land};
    },
    // 贴纸：拎着时大一圈、有点歪，放下按一下，压扁再弹回来，反一道光。src 是抠好的透明图，也可以给一个元素
    sticker({lerp,seg,carry,wob,show,lay},paper,{src,tilt=-3,...o}={}){
      const {t=0}=o,p=lay(paper,{...o,z:o.z??6},"sticker"),D=.5,a=t+D+.06,node=src?.nodeType?src:Object.assign(document.createElement("img"),{src}),sh=document.createElement("div");if(!src)throw Error("S.sticker 要写 src");
      Object.assign(node.style,{display:"block",width:"100%",position:src.nodeType?node.style.position:"static"});p.el.append(node);p.el.style.transformOrigin="50% 55%";if(!src.nodeType){const g=`url("${src}") 0 0/100% 100% no-repeat`;Object.assign(sh.style,{position:"absolute",inset:0,mask:g,webkitMask:g});p.el.append(sh)}
      const off=p.go?p.far():0,k=q=>carry(seg(q,t,D)),m=Math.sign(off);
      p.run(z=>{const q=p.at(z),v=k(q),on=seg(q,a-.05,.07),press=Math.sin(Math.PI*seg(q,a-.05,.16)),b=wob(q-a-.1,.045,30,8),s=1.09-.09*on,g=seg(q,a+.02,.42);show(p.el,q>=t);
        p.el.style.transform=`translate(${(1-v)*off}px,${-(1-v)*60-10*(1-on)}px) rotate(${tilt+m*((1-v)*6-(k(q+.02)-k(q-.02))*42)}deg) scale(${s-.05*press+b},${s-.075*press-b*.8})`;sh.style.background=`linear-gradient(115deg,transparent ${g*150-34}%,rgba(255,255,255,.62) ${g*150-16}%,transparent ${g*150}%)`;show(sh,g>0&&g<1)});
      const hand=q=>[o.x+o.w*.58+(1-k(q))*off,o.y+p.el.offsetHeight*.56-(1-k(q))*60];if(p.go){p.hold(t,t+D,hand);p.hold(a+.12,undefined,hand,{press:true})}return {el:p.el,land:a};
    },
    // 录音条：捏住毛边往右拉，拉多长就有多长，波形和秒数跟着出来，松手缩回一点。levels 给真录音每一段的响度，0 到 1
    tape({lerp,seg,clamp,carry,wob,show,dice,draw,lay},paper,{h=100,sec=3,levels,tilt=0,color="#7C5CF0",tint="#F1EDFF",...o}={}){
      const {x,y,w,t=0}=o,p=lay(paper,{...o,h},"tape"),u=h/82,H0=112*u,A=t+.38,D=.52,land=A+D,r=dice(Math.round(x+y*5+w)+7),n=Math.max(8,Math.round((w-H0-50*u)/(9.4*u))),v=levels?Array.from({length:n},(_,i)=>levels[Math.floor(i*levels.length/n)]):Array.from({length:n},(_,i)=>.16+.8*Math.abs(Math.sin(i*.55)*Math.sin(i*.17+1))*(.55+.45*r())),id="tape"+Math.round(x)+"-"+Math.round(y)+"-"+Math.round(t*100),N=Math.round(h/(12*u)),clock=s=>Math.floor(s/60)+":"+String(Math.floor(s%60)).padStart(2,"0");
      const s=draw(p.el,`<clipPath id="${id}"><path/></clipPath><path class="b" fill="${tint}" stroke="${color}" stroke-opacity=".35" stroke-width="${1.6*u}"/><g clip-path="url(#${id})">${v.map((k,i)=>`<rect x="${H0+22*u+i*9.4*u}" y="${h/2-k*h*.33}" width="${4.7*u}" height="${k*h*.66}" rx="${2.3*u}" fill="${color}"/>`).join("")}</g><rect width="${H0}" height="${h}" fill="${color}"/><circle cx="${24*u}" cy="${h/2}" r="${8*u}" fill="#fff"/><text x="${40*u}" y="${h/2+8*u}" font-size="${23*u}" fill="#fff" font-family="Board Mono,monospace"></text>`),q$=k=>s.querySelector(k),e0=p.go?Math.min(150*u,w):w,off=p.go?p.far():0;
      const len=q=>lerp(e0,w,carry(seg(q,A,D)))+wob(q-land,-15*u,30,9),ox=q=>off*(1-carry(seg(q,t,.34)));
      p.run(z=>{const q=p.at(z),l=len(q);let d=`M0 0H${l}`;for(let i=0;i<N;i++)d+=`L${l-(i%2?0:7*u)} ${(i+.5)*h/N}`;d+=`L${l} ${h}H0Z`;q$(".b").setAttribute("d",d);q$("clipPath path").setAttribute("d",d);show(p.el,q>=t);p.el.style.transform=`translate(${ox(q)}px,0) rotate(${tilt}deg)`;q$("text").textContent=clock(q>=land-.05?sec:clamp((l-e0)/(w-e0||1))*sec*.98);q$("circle").setAttribute("opacity",q>A&&q<land&&Math.floor(q*8)%2?.35:1)});
      if(p.go)p.hold(t,land,q=>[x+ox(q)+len(q)-12*u,y+h*.58]);return {el:p.el,land};
    },
    // 一段胶片：一卷放下，推一把就松手，自己滚开，越滚越细，最后一截躺平。frames 是图片地址，或 {src,at:"50% 30%"}
    film({lerp,seg,clamp,carry,wob,show,draw,lay},paper,{h=180,frames=[],tilt=-1.4,...o}={}){
      const {x,y,w,t=0}=o,p=lay(paper,{...o,h},"film"),u=h/138,A=t+.38,push=.3,D=.86,land=A+D,strip=p.text("",{left:0,top:0,width:w+"px",height:h+"px",overflow:"hidden",background:"#16181B",borderRadius:5*u+"px"}),g=10*u,m=22*u,fw=(w-g*(frames.length+1))/frames.length;if(!frames.length)throw Error("S.film 要写 frames");
      frames.forEach((f,i)=>{const im=Object.assign(document.createElement("img"),{src:f.src??f});Object.assign(im.style,{position:"absolute",left:g+i*(fw+g)+"px",top:m+"px",width:fw+"px",height:h-2*m+"px",objectFit:"cover",objectPosition:f.at??"50% 50%",borderRadius:3*u+"px"});strip.append(im)});
      let holes="";for(let i=8*u;i<w-12*u;i+=22*u)for(const q of [6*u,h-16*u])holes+=`<rect x="${i}" y="${q}" width="${12*u}" height="${10*u}" rx="${2.5*u}" fill="#fff"/>`;draw(strip,holes);
      const id="roll"+Math.round(x)+"-"+Math.round(y)+"-"+Math.round(t*100),s=draw(p.el,`<defs><linearGradient id="${id}"><stop offset="0" stop-color="#050607"/><stop offset=".3" stop-color="#4A5058"/><stop offset=".46" stop-color="#7B838C"/><stop offset=".6" stop-color="#2B2F34"/><stop offset="1" stop-color="#050607"/></linearGradient></defs><rect class="r" y="${-3*u}" height="${h+6*u}" rx="${5*u}" fill="url(#${id})"/>${Array.from({length:14},()=>`<g fill="#fff"><rect y="${5*u}" height="${10*u}" rx="${2*u}"/><rect y="${h-15*u}" height="${10*u}" rx="${2*u}"/></g>`).join("")}`,2),body=s.querySelector(".r"),teeth=[...s.querySelectorAll("g")],off=p.go?p.far(140*u):0;
      const prog=q=>{const k=q-A;return k<=0?0:k<push?.42*(k/push)**2:.42+.58*(1-(1-clamp((k-push)/(D-push)))**2.6)},R=l=>u*Math.sqrt(169+(1-l)*4187),ix=q=>off*(1-carry(seg(q,t,.36))),run=w-16*u;
      p.run(z=>{const q=p.at(z),l=prog(q),r=R(l),a=l*run,end=seg(q,land-.02,.1),W=2*r*(1-end*.7);show(p.el,q>=t);p.el.style.transform=`translate(${ix(q)}px,0) rotate(${tilt+wob(q-land,.7,28,8)}deg)`;strip.style.clipPath=end<1?`inset(-9px ${w-a-r}px -9px -9px)`:"none";s.style.display=end<1?"":"none";body.setAttribute("x",a);body.setAttribute("width",W);
        // 齿孔绕着卷走，转多少按滚过的路算
        teeth.forEach((c,i)=>{const k=((i/14*Math.PI*2+a/r)%(Math.PI*2)+Math.PI*2)%(Math.PI*2),on=k<Math.PI,ww=Math.max(1,12*u*Math.sin(k));c.style.display=on?"":"none";if(on)for(const e of c.children){e.setAttribute("x",a+W/2-Math.cos(k)*W/2-ww/2);e.setAttribute("width",ww)}})});
      if(p.go)p.hold(t,A+push,q=>{const l=prog(Math.min(q,A+push));return [x+ix(q)+l*run+R(l),y+h*.54]});return {el:p.el,land};
    },
    // 便签：捏着上边拖来，按住一贴，下角抖几下，只剩一个小角翘着。没有阴影，立体全靠这一角
    note({lerp,seg,carry,wob,show,draw,lay},paper,{h,text="",size=44,color="#FFE27A",back=color==="#FFE27A"?"#F3C94A":"",tilt=2,...o}={}){
      o={from:"right",...o};const {x,y,w,t=0}=o,p=lay(paper,{...o,h:h??w,z:o.z??7},"note"),D=.5,a=t+D+.04,u=w/310,s0=draw(p.el,`<path fill="${color}"/>`),pad=30*u,words=p.text(text,{left:pad+"px",right:pad+"px",top:pad+"px",fontSize:size+"px",lineHeight:1.4}),s1=draw(p.el,`<path fill="${back||color}" ${back?"":'style="filter:brightness(.94) saturate(1.7)"'}/>`,2),off=p.go?p.far():0,k=q=>carry(seg(q,t,D));p.el.style.transformOrigin="50% 0";
      const fold=c=>{const H=Math.max(h??w,words.offsetHeight+pad*1.9);p.el.style.height=H+"px";s0.firstChild.setAttribute("d",`M0 0H${w}V${H-c}Q${w-c*.15} ${H-c*.26} ${w-c} ${H}H0Z`);s1.firstChild.setAttribute("d",`M${w} ${H-c}Q${w-c*.37} ${H-c*.85} ${w-c*.89} ${H-c*.93}Q${w-c*.85} ${H-c*.37} ${w-c} ${H}Q${w-c*.19} ${H-c*.3} ${w} ${H-c}Z`)};
      p.run(z=>{const q=p.at(z),v=k(q),s=q-a;show(p.el,q>=t);fold(u*(s<0?lerp(118,92,v):54+44*Math.exp(-5.5*s)*Math.cos(19*s)));p.el.style.transform=`translate(${(1-v)*off}px,${(v-1)*40}px) rotate(${lerp(tilt+7*Math.sign(off),tilt,v)+wob(s,1.4,19,5.5)}deg) scaleY(${1-.02*Math.sin(Math.PI*seg(q,a-.04,.18))})`});
      const hand=q=>[x+w*.76+(1-k(q))*off,y+20*u-(1-k(q))*40];if(p.go){p.hold(t,t+D,hand);p.hold(a+.13,undefined,hand,{press:true})}return {el:p.el,land:a};
    }
  },
  moves:{
    // 手感曲线，给 0 到 1，还 0 到 1：S.curve("snap")((t-开始)/时长)
    curve({curves},name){if(!curves[name])throw Error("没有这条曲线，有 "+Object.keys(curves).join("、"));return curves[name]}
  }
});
