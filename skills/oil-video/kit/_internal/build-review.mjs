#!/usr/bin/env node
// Oil Video — Human-AI Collaborative Review Page Generator (`review.html`)
// Clean engineering-dashed pure-white UI with 3 tabs: 简报与方向 / 分镜与转场 / 预览与慢放对照
// Usage: node kit/oil.mjs build-review <project-dir> --title "Kora Launch" --video out/final.mp4 [--slow out/slow-hero.mp4] [--cmp out/cmp-directions.png] [--out review.html]
import { readFile, writeFile, stat, mkdir } from "node:fs/promises";
import { resolve, relative, dirname, join } from "node:path";
import {spawnSync} from "node:child_process";
import {basename} from "node:path";
import { parseArgs } from "node:util";

const { values: opts, positionals: [dir] } = parseArgs({
  allowPositionals: true,
  options: {
    help: { type: "boolean", short: "h" },
    title: { type: "string", default: "项目审阅" },
    "compare-audio":{type:"string"},
    video: { type: "string", default: "out/final.mp4" },
    slow: { type: "string" },
    cmp: { type: "string" },
    look: { type: "string" },
    spec: { type: "string", default: "VIDEO_SPEC.md" },
    storyboard: { type: "string", default: "storyboard.md" },
    audit: { type: "string", default: "out/audit.json" },
    out: { type: "string", default: "review.html" },
  },
});

if (opts.help) {
  console.log(
    "Usage: node kit/oil.mjs build-review <project-dir> [options]\n\n" +
    "Options:\n" +
    "  --title <text>     Page title\n" +
    "  --compare-audio <a.wav,b.wav,...>   Level-matched [ / ] tracks (project-relative or absolute)\n" +
    "  S: out/sfx-stem.wav solo when present\n" +
    "  --video <path>     Main video path (default: out/final.mp4)\n" +
    "  --slow <path>      Optional slow-motion clip path\n" +
    "  --cmp <path>       Optional direction comparison image\n" +
    "  --look <dir>       Folder written by oil.mjs look\n" +
    "  --spec <path>      Spec markdown path (default: VIDEO_SPEC.md)\n" +
    "  --storyboard <p>   Storyboard markdown path (default: storyboard.md)\n" +
    "  --audit <path>     Audit JSON path (default: out/audit.json)\n" +
    "  --out <path>       Output HTML path (default: review.html)\n" +
    "  -h, --help         Show this help",
  );
  process.exit(0);
}

if (!dir) {
  console.error("Usage: node kit/oil.mjs build-review <project-dir> [--title ...] [--video out/final.mp4] [--slow ...] [--cmp ...] [--out review.html]");
  process.exit(1);
}

const root = resolve(dir);
const outPath = resolve(root, opts.out);
const outDir = dirname(outPath);

async function readOpt(rel) {
  if (!rel) return "";
  try {
    return await readFile(resolve(root, rel), "utf8");
  } catch {
    return "";
  }
}

async function existsRel(rel) {
  if (!rel) return "";
  try {
    await stat(resolve(root, rel));
    return relative(outDir, resolve(root, rel)).replace(/\\/g, "/");
  } catch {
    return "";
  }
}

function esc(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

const specText = await readOpt(opts.spec);
const sbText = await readOpt(opts.storyboard);
const auditRaw = await readOpt(opts.audit);
const videoRel = await existsRel(opts.video);
const slowRel = await existsRel(opts.slow);
const cmpRel = await existsRel(opts.cmp);
const seamsRel = await existsRel("out/cut-seams.jpg");
const looked=opts.look?await readFile(join(resolve(opts.look),"look.json"),"utf8").then(JSON.parse).catch(()=>null):null;
const moments=looked?[...looked.findings.map((f,i)=>({t:f.at,image:f.image,text:looked.lines[i]})),...looked.usual.map(u=>({t:u.at,image:u.image,text:u.at.toFixed(2)+" 秒 · 动得最快，照例看一眼"}))]:[];

let auditSummary = "未检测到 audit.json";
let domIssues = [], seamIssues = [];
let videoFps = 60;
if (auditRaw) {
  try {
    const a = JSON.parse(auditRaw);
    seamIssues=[...(a.cutSeams?.orphanGlitches||[]),...(a.cutSeams?.snaps||[])]
      .filter(i=>Number.isFinite(i.sec)&&Number.isInteger(i.frame)).sort((a,b)=>a.frame-b.frame);
    const domCount = a.domGeometry?.issues?.length ?? 0;
    domIssues = a.domGeometry?.issues || [];
    if (a.video?.fps) {
      const [num, den] = String(a.video.fps).split("/").map(Number);
      if (num > 0 && (!den || den > 0)) videoFps = den ? num / den : num;
    }
    auditSummary = `机检 ${a.ok ? "通过" : "有告警"} · ${a.video?.width}×${a.video?.height} @ ${a.video?.fps} · ${a.video?.durationSec}s · 响度 ${a.audio?.lufs ?? "--"} LUFS · 真峰值 ${a.audio?.truePeak ?? "--"} dBTP · 几何问题 ${domCount} · 告警 ${a.warnings?.length ?? 0}`;
  } catch {}
}

// Keep local file:// reviews usable without fetch/CORS or a local web server.
// WAVs are copied byte for byte. The main clip keeps its native playback clock.
const stem=await existsRel("out/sfx-stem.wav");
const alternatives=opts["compare-audio"]?.split(",").map(x=>x.trim())||[];
function measure(path){
  const run=spawnSync("ffmpeg",["-hide_banner","-nostats","-i",path,"-vn","-af","ebur128=framelog=verbose","-f","null","-"],{encoding:"utf8"});
  const value=Number(run.stderr?.match(/Integrated loudness:\s*I:\s*([-\d.]+)/)?.[1]);
  return Number.isFinite(value)&&value>-70?value:null;
}
const tracks=[{name:"全混音",lufs:videoRel?measure(resolve(root,opts.video)):null}];
// file:// media elements can play yet output silence to Web Audio under Chrome's origin policy.
// Remux the original AAC packets without encoding. Decode only on local audition.
if(videoRel){
  const copy=spawnSync("ffmpeg",["-v","error","-i",resolve(root,opts.video),"-map","0:a:0","-c:a","copy","-movflags","+frag_keyframe+empty_moov","-f","mp4","-"],{maxBuffer:128*1024**2});
  if(copy.status===0)tracks[0].bytes=copy.stdout.toString("base64");
}
for(const rel of [...alternatives,...(stem?["out/sfx-stem.wav"]:[])]){
  const path=resolve(root,rel);
  tracks.push({name:basename(path),lufs:measure(path),bytes:(await readFile(path)).toString("base64")});
}
function listeningRoom(video,tracks,hasStem){
  const byId=id=>document.getElementById(id);
  const local=location.protocol==="file:"&&!!tracks[0].bytes;
  const count=tracks.length-Number(hasStem),solo=byId("solo"),label=byId("track");
  const levels=tracks.slice(0,count).map(t=>t.lufs).filter(Number.isFinite);
  const target=Math.min(...levels);
  let ctx,bus,index=0,source,offset,started,rate,revision=0;
  function display(){
    const t=tracks[index];
    label.textContent=t.name+" · "+(t.lufs??"—")+" LUFS";
    solo?.classList.toggle("on",index===count);
  }
  function setup(){
    if(ctx){ctx.resume();return}
    ctx=new AudioContext();
    ctx.resume();
    bus=ctx.createGain();
    tracks[0].gain=ctx.createGain();
    ctx.createMediaElementSource(video).connect(tracks[0].gain).connect(bus);
    bus.connect(ctx.destination);
    for(const t of tracks.slice(local?0:1)){
      const data=Uint8Array.from(atob(t.bytes),c=>c.charCodeAt(0));
      t.bytes=null;
      t.ready=ctx.decodeAudioData(data.buffer).catch(()=>null);
      if(t===tracks[0])t.ready.then(buffer=>{
        t.buffer=buffer;
        if(!buffer)label.textContent="无法解码全混音";
        else if(index===0)sync();
      });
    }
  }
  function stop(){
    if(source){source.stop();source.disconnect();source=null}
  }
  function volume(){
    const t=tracks[index];
    const gain=index<count&&Number.isFinite(t.lufs)?10**((target-t.lufs)/20):1;
    tracks[0].gain.gain.value=index===0&&!local?gain:0;
    bus.gain.value=index===0&&!local?1:gain*(video.muted?0:video.volume);
  }
  function sync(){
    if(!ctx)return;
    stop();volume();
    const buffer=tracks[index].buffer;
    if(!buffer||video.paused||video.seeking||video.readyState<3||video.currentTime>=buffer.duration)return;
    source=ctx.createBufferSource();source.buffer=buffer;
    source.playbackRate.value=rate=video.playbackRate;
    source.connect(bus);started=ctx.currentTime;offset=video.currentTime;
    source.start(0,offset);
  }
  async function select(next){
    setup();
    const id=++revision,t=tracks[next];
    if(next||local){
      t.buffer=await t.ready;
      if(id!==revision)return;
      if(!t.buffer){label.textContent="无法解码 "+t.name;return}
    }
    index=next;sync();display();
  }
  if(solo)solo.onclick=()=>select(index===count?0:count);
  if(count>1)for(const [id,d] of [["prevTrack",-1],["nextTrack",1]])
    byId(id).onclick=()=>select(((index%count)+d+count)%count);
  document.addEventListener("keydown",e=>{
    if(e.altKey||e.ctrlKey||e.metaKey||e.repeat||e.target.isContentEditable||/INPUT|TEXTAREA|SELECT/.test(e.target.tagName))return;
    const button={s:solo,"[":byId("prevTrack"),"]":byId("nextTrack")}[e.key.toLowerCase()];
    if(button){e.preventDefault();button.click()}
  });
  for(const event of ["playing","seeked","ratechange","pause","seeking"])video.addEventListener(event,sync);
  video.addEventListener("waiting",stop);
  video.addEventListener("volumechange",()=>ctx&&volume());
  video.addEventListener("timeupdate",()=>{
    if(source&&Math.abs(video.currentTime-offset-(ctx.currentTime-started)*rate)>1/60)sync();
  });
  display();
}

const engineering=await readFile(new URL("../templates/engineering.css",import.meta.url),"utf8");
const logo=await readFile(new URL("../templates/brand.png",import.meta.url),"base64");
const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${esc(opts.title)} — Oil Video Review</title>
<style>
  ${engineering}
  .shell{max-width:1180px;padding-bottom:56px}
  .topbar,.identity,.tabs,.controls{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
  .topbar{padding:20px var(--gutter);justify-content:space-between}
  .identity{gap:20px;min-width:0}
  h1{padding:3px 0 3px 20px;border-left:var(--rule);font-size:17px;line-height:1.45;font-weight:600}
  .audit-bar{font:12px/1.6 var(--mono);color:var(--muted);font-variant-numeric:tabular-nums}
  .tabs{gap:28px;padding:0 var(--gutter);margin-bottom:24px}
  .tab{position:relative;padding:16px 1px;background:transparent;font-size:14px;color:var(--muted);border:0}
  .tab.active,.tab:hover{color:var(--ink)}
  .tab.active{font-weight:650}
  .tab.active::after,.tab:hover::after{content:"";position:absolute;inset:auto 0 -1px;height:2px;background:var(--accent)}
  .panel{display:none;padding-inline:var(--gutter)}
  .panel.active{display:block}
  .stage-wrap{border:var(--rule);padding:14px;position:relative;background:var(--stage)}
  .stage-wrap::before,.stage-wrap::after{content:"";position:absolute;width:5px;height:5px;background:var(--accent)}
  .stage-wrap::before{top:-3px;left:-3px}
  .stage-wrap::after{bottom:-3px;right:-3px}
  video{width:100%;max-height:clamp(250px,calc(100svh - 340px),72vh);background:var(--stage);display:block}
  .controls{gap:8px;margin-top:14px;padding-top:14px;border-top:var(--rule);font-variant-numeric:tabular-nums}
  .controls button{font-size:13px;min-height:34px}
  #btnPlay{min-width:82px}
  #timecode{margin-left:auto;font-weight:600;font-size:14px}
  .audio{color:var(--muted);font-size:12px}
  #track{margin-left:auto;color:var(--blue)}
  .jump-chip{white-space:normal;overflow-wrap:anywhere}
  .doc,.cmp-img{border:var(--rule)}
  .doc{white-space:pre-wrap;padding:24px;line-height:1.85}
  .cmp-img{width:100%;display:block;margin-top:16px}
  @media(max-width:690px){
    .topbar,.identity{gap:10px}
    h1{font-size:15px;padding-left:10px}
    .tabs{gap:14px;margin-bottom:16px;padding-inline:12px}
    .tab{font-size:12px;padding:12px 0}
    .stage-wrap{padding:8px}
    .controls{gap:5px;margin-top:9px;padding-top:9px}
    .controls button{padding:6px 8px;font-size:12px}
    #btnPlay{min-width:60px}
    #timecode,#track{flex-basis:100%;margin-top:4px}
    .panel{padding-inline:12px}
  }
</style>
</head>
<body>
<div class="shell rails">
  <div class="topbar junction">
    <div class="identity">
      <div class="brand"><img src="data:image/png;base64,${logo}" width="32" height="32" alt="">Oil Video</div>
      <h1>${esc(opts.title)}</h1>
    </div>
    <div class="audit-bar">${esc(auditSummary)}</div>
  </div>
  <div class="tabs junction">
    <button class="tab active" data-tab="preview">预览与慢放</button>
    <button class="tab" data-tab="storyboard">分镜与转场</button>
    <button class="tab" data-tab="direction">方向对照与规范</button>
  </div>

  <section id="tab-preview" class="panel active">
    <div class="stage-wrap">
      ${videoRel ? `<video id="mainVid" src="${esc(videoRel)}" controls playsinline></video>` : `<p>未找到主成片文件</p>`}
      <div class="controls">
        <button class="ctrl primary" id="btnPlay" title="空格键播放或暂停">▶ 播放</button>
        <button class="ctrl" id="btnLoop">循环</button>
        <button class="ctrl" id="btnSlow">0.25× 慢放</button>
        <button class="ctrl" id="btnStepBack">← 1 帧</button>
        <button class="ctrl" id="btnStepFwd">1 帧 →</button>
        <span class="numeral" id="timecode">00:00.00 / 00:00.00</span>
      </div>
      <div class="controls audio">
        <strong>音轨对比</strong>
        ${stem?'<button class="ctrl" id="solo">纯音效 S</button>':""}
        ${alternatives.length?'<button class="ctrl" id="prevTrack">上一轨 [</button><button class="ctrl" id="nextTrack">下一轨 ]</button>':""}
        <span class="numeral" id="track" aria-live="polite"></span>
      </div>
      ${domIssues.length ? `<div style="margin-top:12px;padding-top:12px;border-top:1px dashed var(--line)"><div style="font-size:12px;color:#b42318;margin-bottom:6px">DOM 几何检测项（点击跳转对应帧）：</div><div style="display:flex;gap:8px;flex-wrap:wrap">${domIssues.map((it) => `<button class="ctrl jump-chip" data-t="${Number(it.t || 0).toFixed(2)}">${esc(it.t)}s · ${esc(it.code)} (${esc(it.selector)})</button>`).join("")}</div></div>` : ""}
    </div>
    ${seamsRel ? `<section id="cut-seams"><h3>切点逐帧检视 · 前一帧 / 切点 / 后一帧</h3>
      <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:10px">${seamIssues.map(i=>`<button class="ctrl jump-chip" data-t="${i.sec}">${i.severity==="high"?"孤立闪跳":"疑似突跳"} · F${i.frame} · ${i.sec}s</button>`).join("")}</div>
      <a href="${esc(seamsRel)}"><img class="cmp-img" src="${esc(seamsRel)}" alt="切点三连帧，点击查看原图" /></a></section>` : ""}
    ${moments.length ? `<section id="look"><h3>值得看一眼的时刻 · 点时间跳到原片</h3>${moments.map(m=>`<div style="margin:16px 0"><button class="ctrl jump-chip" data-t="${m.t}">${esc(m.text)}</button><a href="${esc(relative(dirname(outPath),m.image))}"><img class="cmp-img" loading="lazy" src="${esc(relative(dirname(outPath),m.image))}" alt="${esc(m.text)}"></a></div>`).join("")}</section>` : ""}
    ${slowRel ? `<div class="stage-wrap" style="margin-top:20px"><div style="margin-bottom:8px;color:var(--muted);font-size:13px">关键转场 / 代表镜 4× 慢放</div><video src="${esc(slowRel)}" controls loop muted playsinline></video></div>` : ""}
  </section>

  <section id="tab-storyboard" class="panel">
    <div class="doc">${esc(sbText || "暂无 storyboard.md")}</div>
  </section>

  <section id="tab-direction" class="panel">
    ${cmpRel ? `<div style="margin-bottom:12px;color:var(--muted);font-size:13px">多方向关键静帧并排对照</div><img class="cmp-img" src="${esc(cmpRel)}" alt="Direction Compare" />` : ""}
    <div class="doc" style="margin-top:16px">${esc(specText || "暂无 VIDEO_SPEC.md")}</div>
  </section>
</div>
<script>
  document.querySelectorAll(".tab").forEach((btn) => {
    btn.onclick = () => {
      document.querySelectorAll(".tab, .panel").forEach((n) => n.classList.remove("active"));
      btn.classList.add("active");
      document.getElementById("tab-" + btn.dataset.tab).classList.add("active");
    };
  });
  const v = document.getElementById("mainVid");
  if (v) {
    (${listeningRoom})(v,${JSON.stringify(tracks).replaceAll("<","\\u003c")},${!!stem});
    const tc = document.getElementById("timecode");
    const stamp = t => {
      const n=Math.round((t||0)*100);
      return String(Math.floor(n/6000)).padStart(2,"0")+":"+(n%6000/100).toFixed(2).padStart(5,"0");
    };
    const fmt = () => { tc.textContent = stamp(v.currentTime)+" / "+stamp(v.duration); };
    const play=document.getElementById("btnPlay");
    play.onclick=async()=>{
      if(!v.paused){v.pause();return}
      try{await v.play()}
      catch(error){
        // A second transport key can legitimately cancel the pending play request.
        if(error.name!=="AbortError")tc.textContent="无法播放，请检查成片文件";
      }
    };
    v.addEventListener("play",()=>play.textContent="Ⅱ 暂停");
    v.addEventListener("pause",()=>play.textContent="▶ 播放");
    document.addEventListener("keydown",e=>{
      if(e.altKey||e.ctrlKey||e.metaKey||e.target.isContentEditable||/INPUT|TEXTAREA|SELECT/.test(e.target.tagName))return;
      const id={" ":"btnPlay",ArrowLeft:"btnStepBack",ArrowRight:"btnStepFwd"}[e.key]||(e.code==="Space"?"btnPlay":null);
      if(id){e.preventDefault();if(!e.repeat||id!=="btnPlay")document.getElementById(id).click()}
    });
    fmt();
    v.addEventListener("timeupdate", fmt);
    v.addEventListener("loadedmetadata", fmt);
    document.getElementById("btnLoop").onclick = (e) => { v.loop = !v.loop; e.target.classList.toggle("on", v.loop); };
    document.getElementById("btnSlow").onclick = (e) => { const s = v.playbackRate === 0.25; v.playbackRate = s ? 1 : 0.25; e.target.classList.toggle("on", !s); };
    const fps = ${Number(videoFps.toFixed(4))};
    document.getElementById("btnStepBack").onclick = () => { v.pause(); v.currentTime = Math.max(0, v.currentTime - 1 / fps); fmt(); };
    document.getElementById("btnStepFwd").onclick = () => { v.pause(); v.currentTime = Math.min(v.duration || 99, v.currentTime + 1 / fps); fmt(); };
    document.querySelectorAll(".jump-chip").forEach((chip) => {
      chip.onclick = () => { v.pause(); v.currentTime = Number(chip.dataset.t || 0); fmt(); };
    });
  }
</script>
</body>
</html>`;

await mkdir(outDir, { recursive: true });
await writeFile(outPath, html, "utf8");
console.log(JSON.stringify({ ok: true, out: outPath, hasVideo: !!videoRel, hasSlow: !!slowRel, hasCmp: !!cmpRel, hasLook: !!looked }));
