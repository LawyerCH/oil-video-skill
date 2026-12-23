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
    // 真光线：全片共用一块画布，谁要画就借它画一张。
    let one=null;const drawn=new Map();  // 一模一样的东西只渲一次
const tracer=()=>one??=(()=>{
      const cv=document.createElement("canvas"),g=cv.getContext("webgl2",{alpha:true,premultipliedAlpha:true,antialias:false,preserveDrawingBuffer:true,powerPreference:"high-performance"});if(!g||!g.getExtension("EXT_color_buffer_float"))throw Error("S.solid 要用 WebGL2，这台机器的浏览器没有打开，改用照片");
      // 没有显卡的电脑靠处理器硬算，少算几遍，颗粒粗一点，但等得起
      const slow=/swiftshader|llvmpipe|software/i.test(g.getParameter(g.getExtension("WEBGL_debug_renderer_info")?.UNMASKED_RENDERER_WEBGL??g.RENDERER)||"");
      const MAX=200,COL=7,GR=64,MAT={clay:[.75,0,0],plastic:[.16,0,0],lacquer:[.05,0,0],wood:[.55,0,1],metal:[.34,1,0],iron:[.42,.55,2],chrome:[.05,1,0],gold:[.24,1,0],paper:[1,0,0],stone:[.9,0,2]},TINT={clay:"#e9e4db",plastic:"#ffffff",lacquer:"#1b1d22",wood:"#c78a4e",metal:"#c9ced6",iron:"#4a5361",chrome:"#eef1f5",gold:"#f0b63f",paper:"#ffffff",stone:"#b9b6b0"};
      const FS=`#version 300 es
precision highp float;uniform sampler2D O;uniform int N,F,S;uniform vec2 R;uniform vec3 E,U,Q,D;uniform float Z,C;out vec4 o;uint sd;
float r1(){sd=sd*747796405u+2891336453u;uint w=((sd>>((sd>>28)+4u))^sd)*277803737u;return float((w>>22)^w)/4294967296.;}
vec4 ob(int i,int k){return texelFetch(O,ivec2(k,i),0);}
vec3 qr(vec4 q,vec3 v){return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);}vec3 qi(vec4 q,vec3 v){return qr(vec4(-q.xyz,q.w),v);}
float h3(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float ns(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fb(vec3 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*ns(p);p=p*2.03+7.1;a*=.5;}return s;}
float sdf(int ty,vec3 p,vec3 s,float r){
 if(ty==1){vec3 q=abs(p)-s+r;return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-r;}
 if(ty==4){p.y-=clamp(p.y,-s.y,s.y);return length(p)-s.x;}
 if(ty==5){float h=s.y*2.-s.x-s.z;vec2 q=vec2(length(p.xz),p.y+s.y-s.x);float b=(s.x-s.z)/h,a=sqrt(1.-b*b),k=dot(q,vec2(-b,a));if(k<0.)return length(q)-s.x;if(k>a*h)return length(q-vec2(0,h))-s.z;return dot(q,vec2(a,b))-s.x;}
 if(ty==6){vec2 q=vec2(length(p.xz),p.y);float h=s.y-r,a=s.x-r,b=s.z-r;vec2 k1=vec2(b,h),k2=vec2(b-a,2.*h),ca=vec2(q.x-min(q.x,q.y<0.?a:b),abs(q.y)-h),cb=q-k1+k2*clamp(dot(k1-q,k2)/dot(k2,k2),0.,1.);return (cb.x<0.&&ca.y<0.?-1.:1.)*sqrt(min(dot(ca,ca),dot(cb,cb)))-r;}
 vec2 w=vec2(length(p.xz)-s.x,abs(p.y)-s.y)+r;return min(max(w.x,w.y),0.)+length(max(w,0.))-r;}
bool hit(vec3 ro,vec3 rd,out float t,out vec3 n,out int id,bool sh,float far){t=far;id=-2;
 if(rd.y<-1e-5){float a=-ro.y/rd.y;if(a>1e-3&&a<t){t=a;n=vec3(0,1,0);id=-1;}}
 // 零件按位置分组，光线先问这一组碰不碰得到，再问里面的
 vec3 ir=1./(rd+vec3(1e-7));for(int k=0;k<N;k++){vec4 b0=ob(200+k,0),b1=ob(200+k,1);vec3 u0=(b0.xyz-ro)*ir,u1=(b1.xyz-ro)*ir,ua=min(u0,u1),ub=max(u0,u1);float ta=max(ua.x,max(ua.y,ua.z)),tb=min(ub.x,min(ub.y,ub.z));if(ta>tb||tb<1e-3||ta>t)continue;int i0=int(b0.w),i1=i0+int(b1.w);
 for(int i=i0;i<i1;i++){vec4 A=ob(i,0),B=ob(i,2);vec3 oc=ro-A.xyz;float b=dot(oc,rd),c=dot(oc,oc)-B.w*B.w,h=b*b-c;if(h<0.)continue;h=sqrt(h);float a=-b-h,e=-b+h;if(e<1e-3||a>t)continue;int ty=int(A.w);
  if(ty==0){float q=a>1e-3?a:e;if(q<t){t=q;n=normalize(ro+rd*q-A.xyz);id=i;if(sh)return true;}continue;}
  vec4 q=ob(i,1);float r=ob(i,4).x;vec3 lo=qi(q,oc),ld=qi(q,rd);
  vec3 bx=ty==1?B.xyz:ty>4?vec3(max(B.x,B.z),B.y,max(B.x,B.z)):ty==4?B.xyz+vec3(0,B.x,0):B.xyz,iv=1./(ld+vec3(1e-7)),t0=(-bx-lo)*iv,t1=(bx-lo)*iv,mn=min(t0,t1),mx=max(t0,t1);a=max(mn.x,max(mn.y,mn.z));e=min(mx.x,min(mx.y,mx.z));if(a>e||e<1e-3||a>t)continue;
  float s=max(a,1e-3),m=min(e,t)+1e-4;
  for(int j=0;j<60;j++){float d=sdf(ty,lo+ld*s,B.xyz,r);if(d<4e-4){if(s<t){t=s;id=i;vec3 p=lo+ld*s;vec2 k=vec2(6e-4,0);n=qr(q,normalize(vec3(sdf(ty,p+k.xyy,B.xyz,r)-d,sdf(ty,p+k.yxy,B.xyz,r)-d,sdf(ty,p+k.yyx,B.xyz,r)-d)));if(sh)return true;}break;}s+=d;if(s>m)break;}}}
 return id>-2;}
vec3 cosd(vec3 n){float u=r1()*6.2831853,v=r1();vec3 a=normalize(abs(n.x)>.5?cross(n,vec3(0,1,0)):cross(n,vec3(1,0,0))),b=cross(n,a);float r=sqrt(v);return normalize(a*cos(u)*r+b*sin(u)*r+n*sqrt(1.-v));}
// 四面是亮的白棚，左上一块大柔光，中间留几道暗，金属才立得住
vec3 room(vec3 d){float az=atan(d.x,d.z);float s=mix(.42,1.02,smoothstep(-.3,.9,d.y));vec3 L=normalize(vec3(-.55,.72,.46));s+=3.4*smoothstep(.80,.93,dot(d,L));s+=1.3*smoothstep(.22,.10,abs(az-1.75))*smoothstep(-.1,.15,d.y)*smoothstep(.95,.6,d.y);s*=1.-.55*smoothstep(.20,.08,abs(abs(az-.35)-.62))*smoothstep(.75,.3,abs(d.y));return s*mix(vec3(1.,.985,.96),vec3(.95,.98,1.03),smoothstep(-.4,.6,d.x));}
void main(){vec2 px=gl_FragCoord.xy;vec4 acc=vec4(0);
 for(int s=0;s<S;s++){sd=uint(px.x)*1973u+uint(px.y)*9277u+uint(F*64+s)*26699u|1u;r1();vec2 uv=(px+vec2(r1(),r1())-.5-R*.5)/R.y*2.;vec3 rd=normalize(D+(U*uv.x+Q*uv.y)*Z),ro=E,th=vec3(1),L=vec3(0);bool on=false;
  for(int b=0;b<5;b++){float t;vec3 n;int id;
   if(!hit(ro,rd,t,n,id,false,80.)){if(b>0)L+=th*room(rd);break;}
   vec3 p=ro+rd*t;
   if(id<0){if(b==0){float t2;vec3 n2;int i2;if(hit(p+vec3(0,2e-3,0),cosd(n),t2,n2,i2,false,3.)&&i2>=0)acc.a+=C*exp(-t2*2.2);break;}L+=th*.80*mix(.75,1.,r1());break;}
   if(b==0)on=true;
   vec4 A=ob(id,3),M=ob(id,4),W=ob(id,5),H=ob(id,6);vec3 al=A.rgb,lp=qi(ob(id,1),p-ob(id,0).xyz);float ro2=A.a,me=M.y;
   if(M.z>.5&&M.z<1.5){vec3 g=lp;float sdv=float(id)*3.7;vec3 hs=ob(id,2).xyz;if(hs.y>hs.x&&hs.y>hs.z)g=g.yxz;float k=fb(vec3(g.x*1.3+sdv,g.y*22.+sdv,g.z*22.)),f=ns(vec3(g.x*7.,g.y*170.,g.z*170.)),rg=sin((length(g.yz*vec2(1.,1.6)+vec2(.3+fract(sdv)*.3,.1))+.06*fb(vec3(g.x*1.1+sdv,g.yz*3.)))*120.);al*=.70+.42*k+.10*rg*.6;al*=.90+.16*f;al=mix(al,al*vec3(1.08,.96,.84),k);}
   else if(M.z>1.5){float k=ns(p*70.),c=fb(p*9.);al*=.86+.22*c;ro2=clamp(ro2+.2*(k-.5),.05,1.);n=normalize(n+(vec3(ns(p*90.),ns(p*90.+9.),ns(p*90.+31.))-.5)*.10);}
   if(W.w>0.){float k=1.-smoothstep(W.w*.25,W.w,length(p-W.xyz));k*=H.a;al=mix(al,H.rgb,k);me=mix(me,0.,k);L+=th*H.rgb*k*.42;}
   if(dot(n,rd)>0.)n=-n;float co=max(0.,-dot(n,rd)),pw=pow(1.-co,5.)*(1.-ro2*.85);float fr=mix(.04+.96*pw,1.,me),pk=clamp(max(fr,.12),0.,1.);
   if(me>.99||r1()<pk){th*=me>.99?mix(al,vec3(1),pw*.6):mix(vec3(fr),mix(al,vec3(1),pw)*1.,me)/pk;vec3 r=reflect(rd,n),q=normalize(mix(r,cosd(r),ro2*ro2));if(dot(q,n)<=0.)q=r;rd=q;}
   else{th*=al*(1.-fr)/(1.-pk);rd=cosd(n);}
   ro=p+n*1.5e-3;if(b>1){float q=min(.95,max(.1,max(th.r,max(th.g,th.b))));if(r1()>q)break;th/=q;}}
  if(on)acc+=vec4(min(L,vec3(9)),1.);}
 o=acc;}`;
      const FT=`#version 300 es
precision highp float;uniform sampler2D A;uniform float P;out vec4 o;void main(){vec4 c=texelFetch(A,ivec2(gl_FragCoord.xy),0)/P;if(c.a<.002){o=vec4(0);return;}vec3 v=c.rgb/c.a;v=1.-exp(-1.22*v);v=pow(v,vec3(1./2.2));float l=dot(v,vec3(.3,.59,.11));v=clamp(mix(vec3(l),v,1.14),0.,1.);v=mix(v,v*v*(3.-2.*v),.28);o=vec4(v*c.a,c.a);}`;
      const VS=`#version 300 es
void main(){gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0,1);}`;
      const prog=f=>{const p=g.createProgram();for(const [k,s] of [[g.VERTEX_SHADER,VS],[g.FRAGMENT_SHADER,f]]){const h=g.createShader(k);g.shaderSource(h,s);g.compileShader(h);if(!g.getShaderParameter(h,g.COMPILE_STATUS))throw Error("solid "+g.getShaderInfoLog(h));g.attachShader(p,h)}g.linkProgram(p);return p},pt=prog(FS),tm=prog(FT),at=(p,n)=>g.getUniformLocation(p,n);g.bindVertexArray(g.createVertexArray());
      const tex=()=>{const x=g.createTexture();g.bindTexture(g.TEXTURE_2D,x);for(const k of [g.TEXTURE_MIN_FILTER,g.TEXTURE_MAG_FILTER])g.texParameteri(g.TEXTURE_2D,k,g.NEAREST);return x},list=tex();g.texStorage2D(g.TEXTURE_2D,1,g.RGBA32F,COL,MAX+GR);const fb=g.createFramebuffer();let sum=null,sw=0,sh=0;
      const lin=v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4,rgb=h=>{const m=/^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(h);if(!m)throw Error("颜色写成 #rrggbb，现在是 "+h);return m.slice(1).map(v=>lin(parseInt(v,16)/255))};
      const quat=([x,y,z])=>{const c=Math.cos,s=Math.sin,a=x/2,b=y/2,d=z/2;return [s(a)*c(b)*c(d)-c(a)*s(b)*s(d),c(a)*s(b)*c(d)+s(a)*c(b)*s(d),c(a)*c(b)*s(d)-s(a)*s(b)*c(d),c(a)*c(b)*c(d)+s(a)*s(b)*s(d)]};
      return {draw(items,eye,w,h,n,contact){
        if(items.length>MAX)throw Error("一件东西最多用 "+MAX+" 块拼，现在 "+items.length);const d=new Float32Array((MAX+GR)*COL*4),groups=[];
        const box=m=>{const [x,y,z,w]=m.q??quat(m.turn),s=m.half,h=m.kind===0?[s[0],s[0],s[0]]:m.kind===4?[s[0],s[1]+s[0],s[0]]:m.kind>4?[Math.max(s[0],s[2]),s[1],Math.max(s[0],s[2])]:s,R=[[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]],e=R.map(r=>Math.abs(r[0])*h[0]+Math.abs(r[1])*h[1]+Math.abs(r[2])*h[2]+1e-3);return {m,lo:m.at.map((v,i)=>v-e[i]),hi:m.at.map((v,i)=>v+e[i])}};
        const split=l=>{const lo=[0,1,2].map(i=>Math.min(...l.map(b=>b.lo[i]))),hi=[0,1,2].map(i=>Math.max(...l.map(b=>b.hi[i])));if(l.length<=5){groups.push({l,lo,hi});return}const c=b=>i=>b.lo[i]+b.hi[i],wide=[0,1,2].map(i=>Math.max(...l.map(b=>c(b)(i)))-Math.min(...l.map(b=>c(b)(i)))),a=wide.indexOf(Math.max(...wide));l.sort((p,q)=>c(p)(a)-c(q)(a));const n=l.length>>1;split(l.slice(0,n));split(l.slice(n))};
        if(items.length)split(items.map(box));let from=0;items=groups.flatMap((q,k)=>{d.set([...q.lo,from,...q.hi,q.l.length],(MAX+k)*COL*4);from+=q.l.length;return q.l.map(b=>b.m)});
        items.forEach((m,i)=>{const a=MAT[m.material];if(!a)throw Error("没有这种材质 "+m.material+"，有 "+Object.keys(MAT).join("、"));const s=m.half,k=m.warm,reach=m.kind===0?s[0]:m.kind===1?Math.hypot(...s):m.kind===4?s[1]+s[0]:Math.hypot(Math.max(s[0],s[2]),s[1]);
          d.set([...m.at,m.kind,...(m.q??quat(m.turn)),...s,reach,...rgb(m.color??TINT[m.material]),m.rough??a[0],m.round,a[1],a[2],0,...(k?[...k.at,k.r]:[0,0,0,0]),...rgb(k?.color??"#ff6a2b"),k?.k??1],i*COL*4)});
        if(cv.width!==w||cv.height!==h){cv.width=w;cv.height=h}if(sw!==w||sh!==h){if(sum)g.deleteTexture(sum);sum=tex();g.texStorage2D(g.TEXTURE_2D,1,g.RGBA16F,w,h);g.bindFramebuffer(g.FRAMEBUFFER,fb);g.framebufferTexture2D(g.FRAMEBUFFER,g.COLOR_ATTACHMENT0,g.TEXTURE_2D,sum,0);sw=w;sh=h}
        const nrm=a=>{const l=Math.hypot(...a);return a.map(v=>v/l)},crs=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],dir=nrm(eye.to.map((v,i)=>v-eye.from[i])),rt=nrm(crs(dir,[0,1,0])),up=crs(rt,dir);
        g.viewport(0,0,w,h);g.bindFramebuffer(g.FRAMEBUFFER,fb);g.clearColor(0,0,0,0);g.clear(g.COLOR_BUFFER_BIT);g.useProgram(pt);g.enable(g.BLEND);g.blendFunc(g.ONE,g.ONE);g.bindTexture(g.TEXTURE_2D,list);g.texSubImage2D(g.TEXTURE_2D,0,0,0,COL,MAX+GR,g.RGBA,g.FLOAT,d);
        g.uniform1i(at(pt,"O"),0);g.uniform1i(at(pt,"N"),groups.length);g.uniform2f(at(pt,"R"),w,h);g.uniform3f(at(pt,"E"),...eye.from);g.uniform3f(at(pt,"D"),...dir);g.uniform3f(at(pt,"U"),...rt);g.uniform3f(at(pt,"Q"),...up);g.uniform1f(at(pt,"Z"),Math.tan(eye.zoom*Math.PI/360));g.uniform1f(at(pt,"C"),contact);
        if(slow)n=Math.min(n,24);const each=4,pass=Math.ceil(n/each);g.uniform1i(at(pt,"S"),each);for(let i=0;i<pass;i++){g.uniform1i(at(pt,"F"),i);g.drawArrays(g.TRIANGLES,0,3);g.flush()}
        g.disable(g.BLEND);g.bindFramebuffer(g.FRAMEBUFFER,null);g.useProgram(tm);g.bindTexture(g.TEXTURE_2D,sum);g.uniform1i(at(tm,"A"),0);g.uniform1f(at(tm,"P"),pass*each);g.clear(g.COLOR_BUFFER_BIT);g.drawArrays(g.TRIANGLES,0,3);g.finish();return cv}};
    })();
    const hands=new Map(),smooth=k=>{k=clamp(k);return k*k*(3-2*k)};
    // 一个目标可以是元素、[x,y]，或者随时间走的函数。坐标都是屏幕像素。
    const spot=(s,t)=>{const o=typeof s.to==="function"?s.to(t):s.to;if(Array.isArray(o))return o;if(!o?.getBoundingClientRect)throw Error(`${s.t} 秒那一处没有写去哪，to 可以给元素、[x,y] 或 t=>[x,y]`);const b=o.getBoundingClientRect();return [b.x+b.width*(s.rx??.5),b.y+b.height*(s.ry??.5)]};
    return {tracer,drawn,K,clamp,lerp,seg,curves,tug,hands,smooth,spot};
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
    // 一件真材质的东西，透明底，直接摆在画布上。单位随意，y 向上，地面在 y=0。不动就只算一次，拖来拖去不花时间。
    // const D=S.solid(paper.el,{x,y,w,h}); D.add("block",{size:[宽,高,深],at:[x,y,z],color:"#c98a4b",material:"wood"}); D.camera({…}); D.render()
    solid({clamp,tracer,drawn},host,{x=0,y=0,w=800,h=600,samples=64,contact=.34,scale=1}={}){
      const el=document.createElement("canvas");el.width=Math.round(w*scale);el.height=Math.round(h*scale);Object.assign(el.style,{position:"absolute",left:x+"px",top:y+"px",width:w+"px",height:h+"px"});host.append(el);
      const items=[],kinds={ball:0,block:1,rod:3,stick:4,cone:5,taper:6},c2=el.getContext("2d");let eye={from:[3,2,6],to:[0,.5,0],zoom:24},seen="";
      const D={el,items,
        // ball 半径；block 宽高深；rod 半径和高；stick 从 from 到 to 的圆棍，r 是半径；taper 是上下粗细不同的筒，cone 一样但两头是圆的，都写 [下半径,高,上半径]
        add(shape,{at=[0,0,0],size=1,turn=[0,0,0],from,to,r=.03,round,material="clay",color,warm,...o}={}){
          let s=[].concat(size),q=null;if(shape==="ball")s=[s[0],s[0],s[0]];else if(shape==="block"){if(s.length<3)s=[s[0],s[0],s[0]];s=s.map(v=>v/2);round??=Math.min(...s)*.25}else if(shape==="rod"){s=[s[0],s[1]/2,s[0]];round??=Math.min(s[0],s[1])*.2}else if(shape==="cone"||shape==="taper"){s=[s[0],s[1]/2,s[2]];round??=.02}
          else if(shape==="stick"){const d=to.map((v,i)=>v-from[i]),L=Math.hypot(...d)||1e-6,n=d.map(v=>v/L);at=from.map((v,i)=>(v+to[i])/2);s=[r,L/2,r];const a=[n[2],0,-n[0]],m=Math.hypot(...a,1+n[1]);q=n[1]<-.9999?[1,0,0,0]:[a[0]/m,0,a[2]/m,(1+n[1])/m]}
          if(!(shape in kinds))throw Error("S.solid 没有这种形状 "+shape+"，有 "+Object.keys(kinds).join("、"));
          const m={kind:kinds[shape],at:[...at],turn:[...turn],q,half:s,round:round??0,material,color,warm,show:true,...o};items.push(m);return m},
        // 弯的管子：给几个点，连成顺的。椅子扶手、把手、电线都用它
        tube(points,o={}){const P=i=>points[clamp(i,0,points.length-1)],out=[],n=o.steps??6;for(let i=0;i<points.length-1;i++)for(let k=0;k<n;k++)out.push([0,1,2].map(a=>{const t=k/n,[p,q,r,s]=[P(i-1)[a],P(i)[a],P(i+1)[a],P(i+2)[a]];return .5*(2*q+(r-p)*t+(2*p-5*q+4*r-s)*t*t+(3*q-p-3*r+s)*t*t*t)}));out.push(points.at(-1));return out.slice(1).map((p,i)=>D.add("stick",{from:out[i],to:p,...o}))},
        camera(o){eye={...eye,...o};return D},
        render(n=samples){const key=JSON.stringify([items,eye,n]);if(key===seen)return D;seen=key;const same=key+el.width+'x'+el.height+contact,old=drawn.get(same);if(old){c2.clearRect(0,0,el.width,el.height);c2.drawImage(old,0,0);return D}const pic=tracer().draw(items.filter(m=>m.show),eye,el.width,el.height,window.__OIL_MEASURE_DOM__?4:n,contact);c2.clearRect(0,0,el.width,el.height);c2.drawImage(pic,0,0);if(drawn.size>60)drawn.delete(drawn.keys().next().value);drawn.set(same,el.cloneNode());drawn.get(same).getContext('2d').drawImage(el,0,0);return D}};
      return D;
    },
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
