const duration = Math.ceil(Math.max(...cues.map(c => c.end)) * 60) / 60;
OilVideo.mount({
  ratio, manual:true, colors:[accent,"#457DFF","#9778FF"],
  aurora:{strength:.62,speed:.71}, dust:false,
  bgm:"aurora-pulse", bloom:{strength:.11,threshold:.64},
  scenes:[{
    duration, still:true, kind:"breath",
    sounds:cues.map(({start},i)=>[start,"tone",{freq:[220,330,440][i%3]}]),
    draw(s,t) {
      const index = cues.findIndex(c=>t>=c.start && t<c.end);
      const cue = cues[index];
      const progress = cue ? OilVideo.ease.snap((t-cue.start)/.36) : 0;
      if (cue) s.kineticText({key:"caption",text:cue.label,y:.29*s.h,
        size:.102*s.d,w:.84*s.w,progress,zoom:1.14});
      s.glassSlot({key:"preview",w:.82*s.d,h:.34*s.d,y:.593*s.h,
        yaw:-18+16*OilVideo.ease.snap(t/.7),focus:.5,aperture:.12,
        slot(ui,{w}) {
          const x = .07*w;
          ui.text("Aurora",{x,y:.098*w,size:ui.type.title});
          ui.pill({x:.69*w,y:.057*w,w:.24*w,h:.089*w,
            label:cue ? String(index+1)+" / "+cues.length : "…",active:!!cue});
          ui.input({x,y:w*.204,w:w*.86,h:w*.14,
            value:Array.from(cue?.label ?? "").slice(0,Math.floor(progress*12)).join("")});
        }});
    },
  }],
});
