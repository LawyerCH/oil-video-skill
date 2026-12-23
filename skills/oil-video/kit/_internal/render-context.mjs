// Serialized into both Chrome contexts. Keep media waits on a real clock.
function install(width,height,fps){
  Object.assign(window,{__OIL_EXPORT_MODE__:true,__OIL_W__:width,__OIL_H__:height,__OIL_FPS__:fps,
    __OIL_T__:0,__OIL_ORIG_NOW__:Date.now.bind(Date),__OIL_ORIG_PERF__:performance.now.bind(performance)});
  Date.now=()=>Math.round(window.__OIL_T__*1000);
  performance.now=()=>window.__OIL_T__*1000;
  const decoded=new WeakMap();
  // Keep resource failures separate from script errors. A missing candidate
  // can recover via onerror, but a visible replacement still has to decode.
  window.__oilMediaFailures=new Set();
  window.addEventListener("error",e=>{
    const el=e.target;
    if(el instanceof HTMLImageElement||el instanceof HTMLVideoElement){
      window.__oilMediaFailures.add(el.currentSrc||el.src);
      decoded.delete(el);
    }
  },true);
  const visible=el=>{
    if(el.dataset.oilPlaceholder==="true"||!el.checkVisibility({opacityProperty:true,visibilityProperty:true}))return false;
    const r=el.getBoundingClientRect();
    return r.right>0&&r.bottom>0&&r.x<innerWidth&&r.y<innerHeight&&r.width>0&&r.height>0;
  };
  window.__oilMedia=async frame=>{
    await Promise.all([...document.querySelectorAll("img,video")].filter(visible).map(async el=>{
      const image=el.tagName==="IMG",start=window.__OIL_ORIG_PERF__();
      const src=()=>el.currentSrc||el.src||el.querySelector("source")?.src||"";
      function fail(why){
        const url=new URL(src()||".",location.href);
        const path=url.origin===location.origin?decodeURIComponent(url.pathname.slice(1)):url.protocol;
        const selector=el.id?"#"+el.id:el.localName+":nth-child("+([...el.parentElement.children].indexOf(el)+1)+")";
        throw Error("media-decode "+path+" "+selector+" frame="+frame+" "+why);
      }
      const wait=()=>new Promise(r=>setTimeout(r,15));
      if(image){
        if(decoded.get(el)===src()&&el.complete&&el.naturalWidth>0)return;
        for(let i=0;i<3;i++){
          const before=src();
          let timer,ok=false;
          try{await Promise.race([el.decode(),new Promise((_,reject)=>timer=setTimeout(reject,4000))]);ok=true}
          catch{await wait()}finally{clearTimeout(timer)}
          if(!visible(el))return;
          if(before!==src())continue;
          if(!ok||!el.complete||!el.naturalWidth)fail("image unavailable");
          decoded.set(el,src());break;
        }
        if(decoded.get(el)!==src())fail("unstable source");
      }else{
        el.muted=true;el.preload="auto";
        const target=Number(el.dataset.oilTime);
        let sought=false;
        while(true){
          if(el.error||window.__OIL_ORIG_PERF__()-start>4500)fail("video unavailable at "+el.dataset.oilTime);
          const seek=Number.isFinite(target)&&Math.abs(el.currentTime-target)>.008;
          if(seek&&el.readyState>=1&&!sought){el.currentTime=target;sought=true}
          if(!seek&&!el.seeking&&el.readyState>=2&&el.videoWidth>0)break;
          await wait();
        }
      }
      const url=new URL(src(),location.href);
      if(url.origin!==location.origin&&!["data:","blob:"].includes(url.protocol))fail("external media must be imported");
    }));
  };
  window.__oilFrame=async(t,meta)=>{
    window.__OIL_T__=t;
    try{await window.renderAt(t,meta)}catch(e){throw Error("renderAt t="+t+" "+e.stack)}
    for(const tl of Object.values(window.__timelines||{}))tl?.time?.(t,false);
    await window.__oilMedia(meta.frameIndex);
  };
}
export async function configure(browser,width,height,dsf,fps){
  await browser.call("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:dsf,mobile:false});
  await browser.call("Page.addScriptToEvaluateOnNewDocument",{source:"("+install.toString()+")("+[width,height,fps].join(",")+")"});
}
export const ready='(async()=>{await document.fonts?.ready;await window.__OIL_READY__?.();await window.__oilMedia(0)})()';
export function cadence(rate){
  if(!/^\d+(?:[./]\d+)?$/.test(rate))throw Error("Invalid --fps");
  const [num,den="1"]=String(rate).split("/");
  const scale=10**(num.split(".")[1]?.length??0);
  const a=Math.round(Number(num)*scale),b=Number(den)*scale;
  if(![a,b].every(n=>Number.isSafeInteger(n)&&n>0))throw Error("Invalid --fps");
  const gcd=(x,y)=>y?gcd(y,x%y):x,d=gcd(a,b);
  return {fpsNum:a/d,fpsDen:b/d,fps:a/b};
}
