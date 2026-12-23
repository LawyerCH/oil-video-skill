document.body.classList.add("packs");
// Each pack brings its own short caption, so the page lists exactly what is installed.
const order=["白板与手绘","桌面与系统","发布会与视觉","演示与文档"];
const cards=data.items.map((c,i)=>{
  const {group="演示与文档",name=c.name,phrase="自定义风格"}=c.gallery??{};
  const card=el(main,"article","card");
  card.dataset.group=group;
  const frame=el(card,"div","pack-preview");
  if(c.image){
    const img=el(frame,"img");
    img.alt=name+" 预览";img.src=c.image;
  }else{
    frame.style.background=c.palette[0]||"var(--stage)";
    el(frame,"strong","",name);
  }
  const body=el(card,"section","details");
  const copyBlock=el(body,"div","card-copy");
  const heading=el(copyBlock,"div","name");
  el(heading,"h2","",name);
  if(c.isDefault)el(heading,"small","","默认");
  el(copyBlock,"p","concept",phrase);
  const actions=el(body,"div","actions");
  const ref="「"+name+"」";
  button(actions,"选用",()=>copy("用"+ref+"风格做：")).title="复制选用「"+name+"」的口令";
  button(actions,"对比",()=>copy("用"+ref+"风格做三个方向对比："),"compare").title="复制三方向对比口令";
  return card;
});
const present=new Set(cards.map(card=>card.dataset.group));
for(const label of ["全部",...order.filter(g=>present.delete(g)),...present]){
  const b=button(controls,label,()=>{
    for(const item of controls.children)item.setAttribute("aria-pressed",String(item===b));
    cards.forEach(card=>card.hidden=label!=="全部"&&card.dataset.group!==label);
    const count=cards.filter(c=>!c.hidden).length;
    main.classList.toggle("single",count===1);
    $("footer small").textContent=count+" 款风格";
  });
}
controls.firstChild.click();
const commands=el($("footer"),"details","commands");
el(commands,"summary","","创建与导入");
for(const [label,cmd] of [["新建风格","node kit/oil.mjs style init --name my-style"],["从视频学习","node kit/oil.mjs style learn-video ref.mp4 --name study"]]){
  const line=el(commands,"div");
  el(line,"span","",label);el(line,"code","",cmd);
  button(line,"复制",()=>copy(cmd));
}
