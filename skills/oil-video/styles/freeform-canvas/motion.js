// 无边白板 · 只有三样难写对的工具：一只手、一张能拖的纸、几条手感曲线。
// 画面本身请为题目现写。这里的东西可以抄走改，也可以不用。
OilStyle.define({
  id:"freeform-canvas",
  signature:"curve",
  // 字体随风格一起走，写进 oil-style.js，别的电脑上也是同一个样子。授权在 fonts/ 里。
  fonts:[{file:"fonts/hei.woff2",family:"Board Sans",weight:"500"},{file:"fonts/mono.woff2",family:"Board Mono",weight:"400"}],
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
    return {K,clamp,lerp,seg,curves,tug,hands,smooth,spot};
  },
  parts:{
    // 一只手。同一个名字永远只有这一只，去下一处是走过去的，来不及走会报错。
    // me.path([{t:1.2,to:按钮,press:true},{t:2,to:卡片,until:3.1}])，until 之前一直贴着那样东西，grab:true 是握拳
    hand({K,clamp,lerp,seg,curves,hands,smooth,spot},host,{name="",color="#0F1215",size=46}={}){
      if(hands.has(name))return hands.get(name);
      const u=Math.min(innerWidth/1920,innerHeight/1080)*(innerHeight>innerWidth?1.7:1),el=document.createElement("div");Object.assign(el.style,{position:"absolute",left:0,top:0,zIndex:90,pointerEvents:"none"});el.dataset.oilCursor="1";
      el.innerHTML=`<svg width="${size*u}" height="${size*u}" viewBox="0 0 28 28" style="position:absolute;overflow:visible"><path d="M0 0L28 12.500L15.500 16.500L9.500 28Z" fill="${color}" stroke="#fff" stroke-width="3" stroke-linejoin="round" paint-order="stroke"/></svg>`+(name?`<span style="position:absolute;left:${34*u}px;top:${44*u}px;padding:${8*u}px ${16*u}px;border-radius:${7*u}px;background:${color};color:#fff;font:600 ${30*u}px/1.2 -apple-system,'SF Pro Display','PingFang SC','Board Sans',sans-serif;white-space:nowrap">${name}</span>`:"");
      host.append(el);const fist=K.canvas.createOSCursor(host,{variant:"macos",size:size*1.6*u,zIndex:90});fist.el.style.display="none";let stops=[];
      const end=s=>s.until??s.t+(s.press?.16:.06),
        // 松手以后手不会当场钉住，顺着劲再带一点
        left=(a,t)=>{const p=spot(a,a.to instanceof Function?end(a):t),e=.05*(1-Math.exp(-(t-end(a))/.05));return a.drift?[p[0]+a.drift[0]*e,p[1]+a.drift[1]*e]:p},api={el,
        path(list){stops=[...stops,...list].sort((a,b)=>a.t-b.t);stops.forEach((s,i)=>{const p=stops[i-1];if(p&&s.t-end(p)<.16)throw Error(`${name||"光标"}在 ${end(p).toFixed(2)} 秒才离开上一处，${s.t.toFixed(2)} 秒就要到下一处，走不过去。至少留 0.3 秒，或者交给另一位同事`)});return api},
        at(t){
          if(!stops.length)return null;let i=-1;while(i+1<stops.length&&stops[i+1].t<=t)i++;const a=stops[i],b=stops[i+1];
          if(a&&t<=end(a))return {p:spot(a,t),s:a};
          if(!b)return {p:left(a,t),s:a,idle:true};
          const q=spot(b,b.t),p=a?left(a,t):[q[0]+innerWidth*.12,q[1]+innerHeight*.2],far=Math.hypot(q[0]-p[0],q[1]-p[1]),room=a?b.t-end(a):.55,T=Math.min(room,Math.max(.3,Math.min(.8,.26+far/(2700*u)))),k=curves.flow(seg(t,b.t-T,T));
          return {p:[lerp(p[0],q[0],k),lerp(p[1],q[1],k)-Math.sin(k*Math.PI)*Math.min(30*u,far*.07)],s:k>.5?b:a??b,near:t>b.t-.1&&b.grab||a?.grab&&t<end(a)+.12,away:!a&&t<b.t-T};
        },
        render(t){
          const n=api.at(t);if(!n||n.away){el.style.display=fist.el.style.display="none";return}
          const held=n.s?.grab&&t>=n.s.t&&t<=end(n.s),grip=held||n.near,dip=Math.max(0,...stops.filter(s=>s.press).map(s=>Math.sin(Math.PI*seg(t,s.t-.07,.22))));
          const tag=el.querySelector("span");if(tag){tag.style.top=(n.p[1]>innerHeight-112*u?-62:44)*u+"px";tag.style.left=(n.p[0]>innerWidth-46*u-tag.offsetWidth?-tag.offsetWidth-6*u:34*u)+"px"}el.style.display=grip?"none":"";fist.el.style.display=grip?"":"none";el.style.transform=`translate(${n.p[0].toFixed(1)}px,${n.p[1].toFixed(1)}px) scale(${(1-.16*dip).toFixed(3)})`;
          if(grip){fist.setMode(held?"hand-grab":"hand-open");fist.setPosition(n.p[0],n.p[1])}
        }};
      hands.set(name,api);return api;
    },
    // 一件真材质的东西，透明底，直接摆在画布上。做法在公共工具里，见 OilKit.solid
    solid({K},...args){if(!K.solid)throw Error("S.solid 要新一点的 Oil Video，先更新 oil-video-v2");return K.solid(...args)},
    // 一张没有边的纸。往 paper.el 里放东西，坐标是纸上的像素，1920×1080 正好一屏（竖屏 1080×1920）。
    sheet({clamp,lerp,seg,curves,tug,smooth},host,{dots=true}={}){
      const V=innerHeight>innerWidth,W=V?1080:1920,H=V?1920:1080,f=innerWidth/W,el=document.createElement("div"),back=document.createElement("div"),moves=[],acts=[];
      Object.assign(back.style,{position:"absolute",inset:0,background:"#fff"});Object.assign(el.style,{position:"absolute",left:0,top:0,width:W+"px",height:H+"px",transformOrigin:"0 0"});host.append(back,el);
      const view=t=>{let c={x:0,y:0,z:1};for(const m of moves){if(t<=m.t)break;const k=m.pull?m.pull.at(t-m.t)/m.d:curves.flow(seg(t,m.t,m.dur)),u=m.pull?seg(t,m.t,m.pull.off):0,b=m.bow?m.bow*16*u*u*(1-u)*(1-u):0;
        c={x:lerp(c.x,m.x,k)+b*(m.dir?.[1]??0),y:lerp(c.y,m.y,k)-b*(m.dir?.[0]??0),z:Math.exp(lerp(Math.log(c.z),Math.log(m.z),k))}}return c};
      const toScreen=([x,y],t)=>{const c=view(t);return [((x-c.x-W/2)*c.z+W/2)*f,((y-c.y-H/2)*c.z+H/2)*f]},toPaper=([x,y],t)=>{const c=view(t);return [(x/f-W/2)/c.z+W/2+c.x,(y/f-H/2)/c.z+H/2+c.y]};
      const api={el,view,toScreen,toPaper,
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
        put(what,{t,by,how="drag",from="right",dur}){
          const list=[].concat(what),e=list[0],S=i=>{const q=list[i];return {x:q.offsetLeft,y:q.offsetTop,w:q.offsetWidth,h:q.offsetHeight}},show=(q,on)=>q.style.visibility=on?"":"hidden",a=S(0);if(!by)throw Error("put 要写 by，是哪只手放上来的");
          if(how==="type"){const all=[...e.textContent],step=dur?dur/all.length:.07,T=all.length*step,bar=document.createElement("i");Object.assign(bar.style,{display:"inline-block",width:"3px",height:"1.05em",marginLeft:"4px",marginRight:"-7px",verticalAlign:"-.15em",background:"#0A66FF"});
            by.path([{t:t-.12,press:true,to:q=>toScreen([a.x+8,a.y+a.h*.6],q)}]);acts.push(q=>{const n=Math.ceil(clamp((q-t)/step,0,all.length));show(e,q>=t-.1);e.textContent=all.slice(0,n).join("");if(q<t+T+.25)e.append(bar)});return {land:t+T}}
          if(how==="draw"){const T=dur??.32+Math.hypot(a.w,a.h)/2600,box=document.createElement("div"),k=q=>smooth(seg(q,t,T));Object.assign(box.style,{position:"absolute",left:a.x+"px",top:a.y+"px",border:"3px solid #0A66FF",background:"rgba(10,102,255,.05)",boxSizing:"border-box",zIndex:80});el.append(box);
            by.path([{t,until:t+T,to:q=>toScreen([a.x+a.w*k(q),a.y+a.h*k(q)],q)}]);acts.push(q=>{const on=q>=t&&q<t+T;show(box,on);box.style.width=Math.max(3,a.w*k(q))+"px";box.style.height=Math.max(3,a.h*k(q))+"px";list.forEach(i=>show(i,q>=t+T))});return {land:t+T}}
          if(how!=="drag")throw Error("how 只有 drag、draw、type");
          const c=view(t),u=list.map((_,i)=>S(i)),x0=Math.min(...u.map(b=>b.x)),x1=Math.max(...u.map(b=>b.x+b.w)),y0=Math.min(...u.map(b=>b.y)),y1=Math.max(...u.map(b=>b.y+b.h)),g=[W/2/c.z,H/2/c.z],mid=[W/2+c.x,H/2+c.y];
          const o=from?.nodeType?[from.offsetLeft-a.x,from.offsetTop-a.y]:({left:[mid[0]-g[0]-x1-20,0],right:[mid[0]+g[0]-x0+20,0],top:[0,mid[1]-g[1]-y1-20],bottom:[0,mid[1]+g[1]-y0+20]})[from];if(!o)throw Error("from 写 left、right、top、bottom 或者一个元素");
          const T=dur??Math.min(1,.4+Math.hypot(...o)/2800),k=(q,i=0)=>{const v=smooth(smooth(seg(q,t,T)));if(!i)return v;const w=seg(q,t+.05*i,T);return smooth(smooth(w))+(w>=1?.012*curves.knock(seg(q,t+T+.05*i,.35)):0)},hold=[a.x+a.w*.6,a.y+Math.min(a.h*.55,a.h-10)];
          by.path([{t,until:t+T,to:q=>toScreen([hold[0]+o[0]*(1-k(q)),hold[1]+o[1]*(1-k(q))],q)}]);
          acts.push(q=>list.forEach((b,i)=>{const v=1-k(q,i);show(b,q>=t);b.style.translate=v?`${(o[0]*v).toFixed(2)}px ${(o[1]*v).toFixed(2)}px`:""}));return {land:t+T}},
        render(t){for(const run of acts)run(t);const c=view(t),x=(W/2-(c.x+W/2)*c.z)*f,y=(H/2-(c.y+H/2)*c.z)*f,g=40*c.z*f;el.style.transform=`translate(${x.toFixed(2)}px,${y.toFixed(2)}px) scale(${(c.z*f).toFixed(5)})`;const on=moves.some(m=>t>m.t&&t<m.t+m.dur);for(const [n,v] of [["data-check","crop-ok"],["data-clip-ok","1"]])on?el.setAttribute(n,v):el.removeAttribute(n);
          // 走快了，40 像素一格的点会看成没动。拖的时候每五格浮出一个大点，眼睛才跟得上
          if(dots){const a=Math.max(0,...moves.map(m=>m.pull?Math.min(seg(t,m.t,.12),1-seg(t,m.t+m.dur-.25,.4)):0)),dot=(c1,r)=>`radial-gradient(${c1} ${r*f*c.z}px,transparent ${(r+.4)*f*c.z}px)`;
            back.style.backgroundImage=(a?dot(`rgba(148,163,180,${a.toFixed(3)})`,4)+",":"")+dot("#D9DEE5",1.2);back.style.backgroundSize=(a?`${5*g}px ${5*g}px,`:"")+`${g}px ${g}px`;back.style.backgroundPosition=(a?`${x%(5*g)}px ${y%(5*g)}px,`:"")+`${x%g}px ${y%g}px`}}};
      return api;
    }
  },
  moves:{
    // 手感曲线，给 0 到 1，还 0 到 1：S.curve("snap")((t-开始)/时长)
    curve({curves},name){if(!curves[name])throw Error("没有这条曲线，有 "+Object.keys(curves).join("、"));return curves[name]}
  }
});
