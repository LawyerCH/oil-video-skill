#!/usr/bin/env node
// 脚本画布：素材摊在上面，分镜接在下面，人直接拖、改、写意见，再把改动交回来。写法见 references/board.md
// 读 <工程>/board.json 和 assets/ 里的全部素材，写出一个能双击打开的网页，不联网。
import {createHash} from "node:crypto";
import {existsSync,readFileSync,readdirSync,statSync,writeFileSync} from "node:fs";
import {basename,dirname,extname,join,relative,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {parseArgs} from "node:util";
import external from "./run.cjs";

const IMAGE=/\.(png|jpe?g|webp|gif|avif)$/i,VIDEO=/\.(mp4|mov|webm|m4v)$/i,SOUND=/\.(wav|mp3|m4a|aac|ogg|flac)$/i,LABEL={cut:"抠好的图",logo:"Logo",shot:"图片和截图",alpha:"透明视频",clip:"视频和录屏",sound:"声音"};
const run=(cmd,args)=>external.execFileSync(cmd,args,{maxBuffer:64*1024**2,stdio:["ignore","pipe","ignore"],timeout:60000});
const files=dir=>existsSync(dir)?readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:1).flatMap(e=>e.name.startsWith(".")?[]:e.isDirectory()?files(join(dir,e.name)):[join(dir,e.name)]):[];
const probe=file=>{const j=JSON.parse(run("ffprobe",["-v","error","-show_entries","stream=codec_type,codec_name,width,height,pix_fmt:stream_tags=alpha_mode:format=duration","-of","json",file])),v=j.streams.find(s=>s.codec_type==="video");return {w:v?.width,h:v?.height,sec:+j.format?.duration||0,codec:v?.codec_name,alpha:/^(rgba|bgra|argb|abgr|yuva|ya\d|gbrap|pal8)/.test(v?.pix_fmt??"")||v?.tags?.alpha_mode==="1"||v?.tags?.ALPHA_MODE==="1"}};

export function buildBoard(project,out="board.html"){
  const root=resolve(project),file=join(root,"board.json"),page=resolve(root,out);
  if(!existsSync(file))throw Error("缺少 "+file+"，写法见 references/board.md");
  let said;try{said=JSON.parse(readFileSync(file,"utf8"))}catch(e){throw Error("board.json 读不出来："+e.message)}
  if(!Array.isArray(said.scenes)||!said.scenes.length)throw Error("board.json 里要有 scenes，一幕一条");
  const listed=existsSync(join(root,"assets.manifest.json"))?JSON.parse(readFileSync(join(root,"assets.manifest.json"),"utf8")).items??[]:[],told=new Map(listed.map(i=>[resolve(root,i.localPath??""),i]));
  const seen=new Map(),items=[],unreadable=[];
  for(const file of [...files(join(root,"assets")),...listed.map(i=>resolve(root,i.localPath??"")).filter(f=>existsSync(f)&&statSync(f).isFile())]){
    const ext=extname(file).toLowerCase(),svg=ext===".svg";if(!svg&&!IMAGE.test(file)&&!VIDEO.test(file)&&!SOUND.test(file))continue;
    const bytes=readFileSync(file),sum=createHash("sha256").update(bytes).digest("hex");if(seen.has(sum))continue;seen.set(sum,1);
    let id=basename(file,extname(file));while(items.some(i=>i.id===id))id+="-2";
    const note=told.get(file),folder=relative(join(root,"assets"),dirname(file)),group=folder&&!folder.startsWith("..")?folder.split("/")[0]:"",item={id,name:said.names?.[id]??(note?.title&&note.title.length<=14?note.title:id),file:relative(root,file).split("\\").join("/")};
    try{
    if(SOUND.test(file)){const p=probe(file);Object.assign(item,{kind:"sound",sec:p.sec})}
    else if(svg){const t=bytes.toString("utf8"),box=t.match(/viewBox=["']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)/),w=+(box?.[1]??t.match(/\bwidth=["']([\d.]+)/)?.[1]??100),h=+(box?.[2]??t.match(/\bheight=["']([\d.]+)/)?.[1]??100);Object.assign(item,{kind:"logo",w,h,src:"data:image/svg+xml;base64,"+bytes.toString("base64")})}
    else{
      const p=probe(file),clip=VIDEO.test(file),big=Math.max(p.w,p.h),size=clip||!p.alpha?720:420,decode=clip&&p.codec==="vp9"?["-c:v","libvpx-vp9"]:[];
      const thumb=run("ffmpeg",["-v","error",...decode,...(clip?["-ss",String(Math.min(1,p.sec*.3))]:[]),"-i",file,"-frames:v","1","-vf",`scale=${p.w>=p.h?`'min(${size},iw)':-2`:`-2:'min(${size},ih)'`}:flags=lanczos`,"-c:v","libwebp","-quality","82","-f","webp","pipe:1"]);
      Object.assign(item,{kind:clip?(p.alpha?"alpha":"clip"):p.alpha?"cut":"shot",w:p.w,h:p.h,...(clip?{sec:p.sec}:{}),src:"data:image/webp;base64,"+thumb.toString("base64")});
    }
    }catch{unreadable.push(item.file);continue}
    if(note?.role==="logo")item.kind="logo";item.group=group||LABEL[item.kind];items.push(item);
  }
  const ids=new Set(items.map(i=>i.id)),lost=[];
  const scenes=said.scenes.map((s,n)=>{
    if(!s.title)throw Error(`第 ${n+1} 幕没有写 title`);
    const use=(s.use??[]).map(u=>typeof u==="string"?{id:u}:u).filter(u=>ids.has(u.id)||(lost.push(`第 ${n+1} 幕的 ${u.id}`),false));
    return {id:"s"+(n+1),title:s.title,say:s.say??"",text:[s.text??[]].flat().join("\n"),see:s.see??"",move:s.move??"",use,need:s.need??[],note:s.note??"",at:s.at??null};
  });
  const [rw,rh]=String(said.ratio??"16:9").split(":").map(Number);
  const data={title:said.title??basename(root),ratio:[rw,rh],items,all:(said.all??[]).filter(id=>ids.has(id)),scenes,project:basename(root)};data.key=createHash("sha256").update(JSON.stringify([data.title,scenes])).digest("hex").slice(0,16);
  const here=f=>readFileSync(new URL("../templates/"+f,import.meta.url)),safe=s=>s.replaceAll("<","\\u003c").replaceAll("\u2028","\\u2028");
  const html=here("board.html").toString("utf8").replace("/*ENGINEERING*/",()=>here("engineering.css").toString("utf8")).replaceAll("__LOGO__",()=>here("brand.png").toString("base64")).replace("__TITLE__",()=>data.title.replace(/[&<>]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;"})[c])).replace("/*DATA*/null",()=>safe(JSON.stringify(data)));
  writeFileSync(page,html);
  const used=new Set([...data.all,...scenes.flatMap(s=>s.use.map(u=>u.id))]);
  return {ok:true,page,bytes:Buffer.byteLength(html),scenes:scenes.length,items:items.length,unused:items.filter(i=>!used.has(i.id)).map(i=>i.id),missing:scenes.flatMap((s,n)=>s.need.map(x=>`第 ${n+1} 幕：${x}`)),notFound:lost,unreadable};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  try{
    const {values:v,positionals:[project,...rest]}=parseArgs({allowPositionals:true,options:{out:{type:"string",default:"board.html"},help:{type:"boolean",short:"h"}}});
    if(v.help)console.log("node kit/oil.mjs board <PROJ> [--out board.html]\n读 <PROJ>/board.json 和 assets/，写出素材和分镜在一起的网页。写法见 references/board.md");
    else{if(!project||rest.length)throw Error("用法：node kit/oil.mjs board <PROJ> [--out board.html]");console.log(JSON.stringify(buildBoard(project,v.out),null,2))}
  }catch(e){console.log(JSON.stringify({ok:false,error:e.message}));process.exitCode=1}
}
