const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const forbidden=/(^|\/)(Mobile Documents|CloudStorage|iCloud Drive|Screen Studio Archive|Volumes|[^/]*\.icloud)(\/|$)/i;
const flags=require("node:child_process").execFileSync;
const checked=new Map();
function checkPlaceholder(p,st){
 if(process.platform!=="darwin")return;
 const tag=[st.dev,st.ino,st.ctimeMs].join("/");
 if(checked.get(p)===tag)return;
 if(/dataless|offline/i.test(flags("/usr/bin/stat",["-f","%Sf",p],{encoding:"utf8"})))throw Error("Placeholder: "+p);
 checked.set(p,tag);
}
function local(base,file,kind='file'){
 const canonical=p=>process.platform==='darwin'?p.replace(/^\/(tmp|var)(?=\/|$)/,'/private/$1'):p;
 const root=canonical(path.resolve(base)),full=canonical(path.resolve(base,file)),rel=path.relative(root,full);
 if(forbidden.test(full)||rel==='..'||rel.startsWith('../'))throw Error('Outside local project');
 let p=path.parse(full).root,dev;
 for(const part of full.slice(p.length).split('/').filter(Boolean)){
  p=path.join(p,part);
  const st=fs.lstatSync(p,{throwIfNoEntry:false});
  if(!st&&kind==='mkdir'){
   fs.mkdirSync(p);
   continue;
  }
  if(!st&&p===full&&kind==='output')return full;
  if(!st)throw Error('missing');
  if(st.isSymbolicLink()||dev!==undefined&&st.dev!==dev||
    !(p===full&&kind!=='dir'&&kind!=='mkdir'?st.isFile():st.isDirectory()))throw Error('Unsafe local path');
  checkPlaceholder(p,st);dev=st.dev;
 }
 return full;
}
function hash(p){
 const h=crypto.createHash('sha256'),fd=fs.openSync(p,'r'),buf=Buffer.alloc(65536);
 try{for(let n;(n=fs.readSync(fd,buf));)h.update(buf.subarray(0,n));return h.digest('hex')}
 finally{fs.closeSync(fd)}
}
const library=()=>JSON.parse(fs.readFileSync(local(require('./paths.cjs'),'sound-library/catalog.json'))).items;
module.exports={local,hash,library,checkPlaceholder};
