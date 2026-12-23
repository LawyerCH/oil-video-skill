#!/usr/bin/env node
import {parseArgs} from "node:util";
import {execFileSync} from "node:child_process";
import {existsSync,readFileSync,mkdirSync,writeFileSync} from "node:fs";
import {dirname,relative,resolve,join} from "node:path";
import {fileURLToPath} from "node:url";
import kit from "./manifest.cjs";
const {values:v,positionals:[mode,project]}=parseArgs({allowPositionals:true,options:{
  help:{type:"boolean",short:"h"},settle:{type:"boolean"},
  ...Object.fromEntries("out times count selector camera range fps ratio width height entry tail window compare-out from to at".split(" ").map(k=>[k,{type:"string"}]))
}});
if(v.help){
  console.log(`Usage: node kit/oil.mjs preview <stills|animatic|trajectory|handoff|pace|script> <projectDir> [--out file]
  stills      [--times 0.3,1,2 | --count 3] peak contact sheet (.jpg/.png)
  animatic    hard-cut timing and causal checks (.json), no transitions
  trajectory  [--selector CSS] [--camera CSS] [--range a..b] [--settle]
              track screen centers, camera and relative deltas every frame (.json)
              default event.selector or event.subject as CSS or __OIL_ANCHORS__ key
  handoff     <projectDir> --from CSS-or-anchor --to CSS-or-anchor --at seconds [--fps 60]
  pace        <video.mp4> [--tail 1.2] [--window 2.0] [--out pace.json] [--compare-out file.mp4]
  script      <projectDir> [--out out/script-rehearsal.html] (Space / click, arrows seek)
  Common      [--fps 60] [--ratio 16:9|9:16|3:4|1:1] [--width W --height H]
              [--entry index.html] default out/<mode>.json or out/stills.jpg
  Exit 0 success including advisories, 1 invalid input or render failure.`);
  process.exit(0);
}
if(project && mode==="pace"){ pace();process.exit(0); }
if(project && mode==="script"){ rehearsal();process.exit(0); }
if(!project || !["stills","animatic","trajectory","handoff"].includes(mode)) throw Error("See node kit/oil.mjs preview --help");
const out=resolve(v.out||join(project,"out",mode+(mode==="stills"?".jpg":".json")));
const args=["fps","ratio","width","height","entry"].flatMap(k=>v[k]?["--"+k,v[k]]:[]);
const result=JSON.parse(execFileSync(process.execPath,[fileURLToPath(new URL("./dom-render.mjs",import.meta.url)),project,...args,
  "--inspect",JSON.stringify({...v,mode,out})],{encoding:"utf8",maxBuffer:128*1024*1024}));
if(mode!=="stills") kit.save(out,result);
console.log(JSON.stringify(mode==="handoff"?result:{out,mode,clusters:result.clusters,times:result.times}));

function pace(){
  const file=resolve(project),tail=Number(v.tail??1.2),window=Number(v.window??2);
  if(![window,tail].every(Number.isFinite)||window<=0||tail<0)throw Error("Invalid window/tail");
  const fps=10,w=192;
  const dims=JSON.parse(execFileSync("ffprobe",["-v","error","-select_streams","v:0","-show_entries","stream=width,height","-of","json",file])).streams[0];
  const h=Math.max(1,Math.round(dims.height*w/dims.width));
  const raw=execFileSync("ffmpeg",["-v","error","-i",file,"-vf","fps=10,scale=192:"+h,"-pix_fmt","gray","-f","rawvideo","-"],{maxBuffer:512*1024**2});
  const count=Math.floor(raw.length/(w*h)),end=Math.max(0,Math.floor(count-tail*fps+1e-8));
  const scores=[],sum=[0],size=w*h;
  for(let f=2;f<end;f++){
    let changes=0;
    for(let i=f*size;i<(f+1)*size;i++) if(Math.abs(raw[i]-raw[i-2*size])>16)changes++;
    scores.push(changes/size);sum.push(sum.at(-1)+changes);
  }
  const span=Math.min(end,Math.max(3,Math.round(window*fps))),windows=[];
  for(let i=0;span>=3&&i+span<=end;i++) windows.push({
    startFrame:i,endFrame:i+span,startSec:i/fps,endSec:(i+span)/fps,
    meanArea:(sum[i+span-2]-sum[i])/((span-2)*size)
  });
  windows.sort((a,b)=>a.meanArea-b.meanArea);
  scores.sort((a,b)=>a-b);
  const percentile=q=>scores[Math.round((scores.length-1)*q)]??null;
  const weak=windows[0],second=windows.find(e=>Math.abs(e.startFrame-weak.startFrame)>=span);
  const report={fps,tail,window,analyzedSec:end/fps,p10:percentile(.1),median:percentile(.5),p90:percentile(.9),
    weakest:[weak,second||windows[1]].filter(Boolean),strongest:windows.slice(-1)};
  const output=resolve(v.out||join(dirname(file),"pace.json"));
  kit.save(output,report);
  if(v["compare-out"]&&weak){
    const dest=resolve(v["compare-out"]);
    mkdirSync(dirname(dest),{recursive:true});
    const label=(e,name)=>"scale=640:-2,setsar=1,setpts=PTS-STARTPTS,drawtext=text='"+name+"  "+e.startSec.toFixed(1)+" - "+e.endSec.toFixed(1)+" s':x=12:y=12:fontsize=20:fontcolor=white:box=1:boxcolor=black@0.65:boxborderw=6";
    const input=e=>["-ss",String(e.startSec),"-t",String(span/fps),"-i",file];
    const strong=report.strongest[0];
    execFileSync("ffmpeg",["-v","error","-y",...input(weak),...input(strong),"-filter_complex",
      "[0:v]"+label(weak,"weak")+"[a];[1:v]"+label(strong,"strong")+"[b];[a][b]hstack=shortest=1[v]",
      "-map","[v]","-pix_fmt","yuv420p","-c:v","libx264",dest]);
  }
  console.log(JSON.stringify(report));
}
function rehearsal(){
  const output=resolve(v.out||join(project,"out/script-rehearsal.html"));
  let cues=[],source,duration=0;
  for(const name of ["timing.json","subtitles.srt","events.json","out/events.json"]){
    const path=join(project,name);
    if(!existsSync(path))continue;
    const raw=readFileSync(path,"utf8").replace(/^\uFEFF/,"");
    let rows;
    if(name.endsWith(".srt")){
      const time=s=>s.replace(",",".").split(":").reduce((a,b)=>60*a+Number(b),0);
      rows=raw.replace(/\r/g,"").split(/\n\s*\n/).flatMap(block=>{
        const m=block.match(/([\d:.,]+)\s*-->\s*([\d:.,]+)[^\n]*\n([\s\S]+)/);
        return m?[{start:time(m[1]),end:time(m[2]),text:m[3]}]:[];
      });
    }else{
      const data=JSON.parse(raw);
      duration=Number(data.duration)||0;
      rows=Array.isArray(data)?data:data.cues??data.events??data.segments?.flatMap(s=>s.cues??[s])??[];
    }
    cues=rows.map(c=>({start:c.start??c.tStart,end:c.end??c.tEnd,text:String(c.text??c.copy??c.label??c.subject??"").trim()}))
      .filter(c=>Number.isFinite(c.start)&&Number.isFinite(c.end)&&c.end>c.start&&c.text);
    if(cues.length){source=name;break;}
  }
  if(!source)throw Error("No usable script cues");
  duration=Math.max(duration,...cues.map(c=>c.end));
  const audio=["voice.wav","out/mix.wav"].map(x=>join(project,x)).find(existsSync);
  const url=audio?relative(dirname(output),audio).split("/").map(encodeURIComponent).join("/"):null;
  mkdirSync(dirname(output),{recursive:true});
  const engineering=readFileSync(new URL("../templates/engineering.css",import.meta.url),"utf8");
  const logo=readFileSync(new URL("../templates/brand.png",import.meta.url),"base64");
  writeFileSync(output,`<!doctype html><html lang="zh-CN"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Oil Video · 文案节拍预演</title>
<style>
${engineering}
.rails{display:flex;flex-direction:column;min-height:100svh}
header,footer,.transport,.controls,.caption{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
header,footer,.transport{padding:20px var(--gutter);justify-content:space-between}
header h1{margin-right:auto;font-size:17px;font-weight:600;border-left:var(--rule);padding-left:18px;margin-left:6px}
header small,.caption,footer{font:12px/1.5 var(--mono);color:var(--muted);letter-spacing:.06em}
.controls{gap:8px}
#play{min-width:86px}
#timecode{font-size:16px;font-weight:600}
#timecode span{color:var(--muted);font-weight:400}
.sheet{position:relative;display:flex;flex:1;flex-direction:column;padding:var(--gutter);cursor:pointer}
.frame{flex:1;display:flex;flex-direction:column;background:var(--stage);border:var(--rule);min-height:45svh}
.caption{padding:15px 18px;justify-content:space-between}
#number{color:var(--blue);font-weight:650}
main{display:grid;place-items:center;text-align:center;white-space:pre-line;overflow-wrap:anywhere;flex:1;padding:5vmin;line-height:1.45;letter-spacing:-.025em;font-size:clamp(28px,5.2vw,74px);font-weight:680;text-wrap:balance}
.ruler{height:16px;background:repeating-linear-gradient(90deg,#A7B3C5 0 1px,transparent 1px 10%) left bottom/100% 100%,repeating-linear-gradient(90deg,#CBD4E0 0 1px,transparent 1px 2%) left bottom/100% 45% no-repeat}
#progress{display:block;position:relative;width:100%;height:4px;background:var(--line);cursor:pointer;outline-offset:5px}
#fill{display:block;height:100%;background:var(--accent);width:0}
#progress::before{content:"";position:absolute;inset:-12px 0}
#progress::after{content:"";position:absolute;top:-3px;left:var(--p,0%);width:4px;height:10px;transform:translateX(-50%);background:var(--blue)}
@media(max-width:690px){
  header small{display:none}
  header h1{padding-left:10px;margin:0;font-size:15px}
  header,.transport,footer{padding-block:14px}
  .caption,footer{font-size:11px}
  .caption{padding:12px}
  #timecode{font-size:14px}
}
</style>
<body><div class="rails">
<header class="junction"><div class="brand"><img src="data:image/png;base64,${logo}" alt="" width="32" height="32">Oil Video</div><h1>文案节拍预演</h1><small>SCRIPT REHEARSAL</small></header>
<div class="transport junction">
  <div class="controls"><button id="play" class="primary">▶ 播放</button><button id="back">← 1 秒</button><button id="next">1 秒 →</button></div>
  <div id="timecode" class="numeral"><b></b> <span></span></div>
</div>
<div class="sheet junction">
  <div class="frame junction">
    <div class="caption junction"><span id="number"></span><span id="range"></span></div>
    <main></main>
    <div class="ruler"></div><div id="progress" role="slider" aria-label="播放位置" tabindex="0" aria-valuemin="0"><i id="fill"></i></div>
  </div>
</div>
<footer><span><kbd>Space</kbd> 或点击画面 播放 / 暂停</span><span><kbd>←</kbd> <kbd>→</kbd> 步进 1 秒</span></footer>
</div><script>
const cues=${JSON.stringify(cues).replaceAll("<","\\u003c")},duration=${duration},src=${JSON.stringify(url).replaceAll("<","\\u003c")};
const a=src?new Audio(src):null,main=document.querySelector('main'),by=id=>document.getElementById(id);
let t=0,last=performance.now(),playing=!a;
if(a)a.onerror=()=>{playing=true};
const end=()=>Math.max(duration,a?.duration||0);
const pad=x=>String(x).padStart(2,"0");
const stamp=x=>{const n=Math.round(x*100);return pad(Math.floor(n/6000))+":"+pad(Math.floor(n/100)%60)+"."+pad(n%100)};
const set=(el,text)=>{if(el.textContent!==text)el.textContent=text};
function paint(){
  const active=cues.filter(c=>c.start<=t&&t<c.end),cue=active[0];
  set(main,active.map(c=>c.text).join('\\n'));
  set(by('number'),cue?"节拍  "+pad(cues.indexOf(cue)+1)+" / "+pad(cues.length):t>=end()?"预演结束":"停顿");
  set(by('range'),cue?stamp(cue.start)+" — "+stamp(cue.end):"");
  set(by('play'),playing?"Ⅱ 暂停":"▶ 播放");
  set(by('timecode').firstElementChild,stamp(t));
  set(by('timecode').lastElementChild," / "+stamp(end()));
  const pct=Math.min(100,100*t/end())+"%";
  by('fill').style.width=pct;
  by('progress').style.setProperty('--p',pct);
  by('progress').setAttribute('aria-valuemax',end());
  by('progress').setAttribute('aria-valuenow',t);
}
function tick(now){
  if(playing){
    if(a&&!a.error&&!a.ended)t=a.currentTime;
    else t+=Math.max(0,now-last)/1000;
    if(t>=end()){t=end();playing=false}
    paint();
  }
  last=now;requestAnimationFrame(tick);
}
function seek(x){
  t=Math.max(0,Math.min(x,end()));
  if(a&&!a.error){
    a.currentTime=t;
    if(playing&&a.paused&&t<(a.duration||Infinity))a.play().catch(()=>{playing=false;paint()});
  }
  paint();
}
function toggle(){
  if(t>=end())seek(0);
  playing=!playing;
  if(a&&!a.error)playing&&t<(a.duration||Infinity)?a.play().catch(()=>{playing=false;paint()}):a.pause();
  paint();
}
if(a)a.onloadedmetadata=paint;
onclick=e=>{
  if(e.target.closest('#back'))seek(t-1);
  else if(e.target.closest('#next'))seek(t+1);
  else if(e.target.closest('#progress')){
    const r=by('progress').getBoundingClientRect();
    seek(end()*(e.clientX-r.left)/r.width);
  }else toggle();
};
onkeydown=e=>{
  if(e.altKey||e.ctrlKey||e.metaKey)return;
  if(e.code==='Space'||e.key===' '){e.preventDefault();if(!e.repeat)toggle()}
  else if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();seek(t+(e.key==='ArrowLeft'?-1:1))}
};
paint();requestAnimationFrame(tick);
</script></body></html>`);
  console.log(JSON.stringify({out:output,source,duration,cues:cues.length,audio:url}));
}
