import {existsSync,readFileSync,writeFileSync} from "node:fs";
import {join} from "node:path";
import {createHash} from "node:crypto";
import assets from "./local-assets.cjs";
import {dependency} from "./static.mjs";
import {execFileSync} from "./run.cjs";

// A time assertion is about the difference from the last successful export,
// never about two neighboring frames. All rendered frames are still captured.
export function changedRanges(text,duration){
  if(text==null)return [];
  return text.split(",").map(pair=>{
    const m=pair.match(/^(\d+(?:\.\d+)?)\.\.(\d+(?:\.\d+)?)$/);
    if(!m||!(+m[1]<+m[2]&&+m[2]<=duration+1e-8))throw Error("Invalid --changed range, expected 2..4 within the full project");
    return [+m[1],+m[2]];
  });
}
export function splitFrames(total,rate,ranges){
  const size=Math.max(1,Math.round(rate*2)),parts=[];
  for(let start=0;start<total;start+=size){
    const end=Math.min(total,start+size);
    parts.push({start,end,dirty:ranges.some(([a,b])=>a*rate<end&&b*rate>start)});
  }
  return parts;
}
export function planParts(root,inputs,settings,changed){
  const ranges=changedRanges(changed,settings.duration);
  const parts=splitFrames(settings.totalFrames,settings.fps,ranges);
  const dir=assets.local(root,"out/.oil-render-cache","mkdir");
  const index=assets.local(dir,"index.json","output");
  const hash=createHash("sha256").update(JSON.stringify(settings));
  for(const name of ["dom-render.mjs","render-context.mjs","render-parts.mjs","render-host.mjs","../oil-runtime.js"])
    hash.update(assets.hash(join(import.meta.dirname,name)));
  hash.update(execFileSync("ffmpeg",["-version"]));
  if(settings.edges)hash.update(assets.hash(join(import.meta.dirname,"look-seams.mjs")));
  const key=hash.digest("hex");
  let previous,reason;
  try{
    if(!existsSync(index))throw Error("没有上次的分段记录");
    const old=JSON.parse(readFileSync(index,"utf8"));
    if(old.key!==key||old.parts.length!==parts.length)throw Error("渲染参数、工具或媒体发生变化");
    const checked=new Map();
    for(const d of old.dependencies){
      if(typeof d.name!=="string"||!d.name||typeof d.sha256!=="string")throw Error("分段记录不完整");
      const sha=assets.hash(dependency(root,d.name));
      // Only the entry may differ, and only when the author explicitly
      // identifies the full affected range. New resources invalidate all.
      if(d.sha256!==sha&&!(ranges.length&&d.name===settings.entry))throw Error("依赖发生变化 "+d.name);
      checked.set(d.name,sha);
    }
    if(!checked.has(settings.entry)||[...inputs].some(name=>!checked.has(name)))throw Error("工程新增了依赖");
    previous=old;
  }catch(e){reason=e.message}
  for(const [i,p] of parts.entries()){
    p.target=assets.local(dir,i+".mp4","output");
    if(!previous||p.dirty)continue;
    const old=previous.parts[i];
    if(!old||old.start!==p.start||old.end!==p.end||!existsSync(p.target))continue;
    if(assets.hash(p.target)===old.sha256){p.path=p.target;p.sha256=old.sha256}
  }
  const reused=parts.filter(p=>p.path);
  if(reused.length){
    // A dependency may be needed exclusively in a reused interval. Keep it
    // in the output manifest and the final consistency check.
    for(const d of previous.dependencies)if(!inputs.has(d.name)){
      inputs.add(d.name);inputs.digests.set(d.name,d.sha256);
      if(d.media){inputs.media??=new Set();inputs.media.add(d.name)}
    }
  }
  const edges=Object.fromEntries(Object.entries(previous?.edges??{}).filter(([i])=>
    /^\d+$/.test(i)&&reused.some(p=>i>=p.start&&i<p.end)));
  return {parts,edges,summary:{parts:parts.length,reused:reused.length,reusedFrames:reused.reduce((n,p)=>n+p.end-p.start,0),
      rendered:parts.filter(p=>!p.path).map(p=>[p.start,p.end]),reason},
    stage(tx,dependencies,edges){
      const records=parts.map(p=>{
        const sha256=p.sha256??assets.hash(p.path);
        if(!p.sha256)tx.publish(p.path,p.target);
        return {start:p.start,end:p.end,sha256};
      });
      const tmp=tx.temp(index);
      writeFileSync(tmp,JSON.stringify({key,dependencies,parts:records,edges}));
      tx.publish(tmp,index);
    }};
}
