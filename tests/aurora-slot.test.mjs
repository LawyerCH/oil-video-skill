import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { launch } from "../scripts/chrome.mjs";
import { aurora, repo, shared, optics } from "../scripts/engines.mjs";
import { readStoryboard } from "../scripts/storyboard.mjs";

test("Aurora Studio keeps the six joins distinct and accents only results and signature", () => {
  const root = join(aurora,"examples/aurora-studio");
  const board = readStoryboard(root);
  assert.deepEqual(board.warnings,[]);
  const film = readFileSync(join(root,"film.js"),"utf8");
  const O = {
    ease:{}, sfx:()=>null, mount:()=>{},
    lightSequence:scenes=>({scenes}),
  };
  const beats = Function("OilVideo",film+"\nreturn beats")(O);
  assert.deepEqual(beats.slice(1).map(b=>b.join),["dive","pan","wave","slit","rack","iris"]);
  assert.deepEqual(board.beats.map(b=>b.endFrame-b.startFrame),beats.map(b=>b.frames));
  assert.deepEqual(board.beats.filter((b,i)=>beats[i].accent).map(b=>b.startFrame),[390,774]);
});

test("Aurora glass slot projects a 2x texture and reproduces shuffled WebGL pixels through 300s", async t => {
  const errors = [], browser = await launch(errors);
  t.after(browser.close);
  for (const [root,keys] of [[repo,shared],[aurora,optics]]) {
    for (const key of keys)
      await browser.evaluate(readFileSync(join(root,"engine",key+".js"),"utf8")+"\ntrue");
  }
  const data = await browser.evaluate(`(async()=>{
    const O = OilVideo, canvas = document.body.appendChild(document.createElement("canvas"));
    O.ratios.test = [320,216];
    let geometry, enabled = true, yaw = 27, aperture = .6, times = [];
    const joins = ["relay","rack","dive","pan","wave","slit","iris","relay"];
    const beats = joins.map((join,i)=>({
      frames:i ? 60 : 293*60, join,
      draw(s) {
        s.glassSlot({key:"widget",w:220,h:120,yaw,aperture,scan:false,
          slot(ui,r) {
            if (ui.ctx.canvas === canvas) throw Error("not offscreen");
            geometry = [r.w,r.h,ui.ctx.canvas.width,ui.ctx.canvas.height];
            times.push(ui.at);
            if (!enabled) return;
            ui.row({x:10,y:8,w:200,h:34,label:"Active",active:1});
            ui.input({x:10,y:50,w:110,h:29,value:ui.at.toFixed(2)});
            ui.eqBars({x:130,y:50,w:80,h:29,values:[.3,.8,1,.4]});
            ui.sparkline({x:15,y:88,w:125,h:26,values:[0,.3,.7,.6,1]});
            ui.pill({x:150,y:87,w:60,h:22,label:"OK"});
          }});
      },
    }));
    O.mount({...O.lightSequence(beats),manual:true,ratio:"test",dust:false});
    await assetsReady;
    const gl = canvas.getContext("webgl2");
    function pixels(at) {
      times = [];
      draw(at);
      const bytes = new Uint8Array(canvas.width*canvas.height*4);
      gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
      if (!times.some(v=>Math.abs(v-at)<1e-6)) throw Error("absolute time lost "+at);
      return bytes;
    }
    const sample = [0,293.18,294.13,295.24,296.2,297.11,298.22,299,300-1/60];
    const refs = sample.map(pixels);
    const equal = (a,b)=>a.every((v,i)=>v===b[i]);
    for (const i of [8,1,5,3,7,6,4,0,2])
      if (!equal(refs[i],pixels(sample[i]))) throw Error("seek mismatch "+sample[i]);
    const different = ()=>!equal(refs[7],pixels(299));
    enabled = false;
    const content = different();
    enabled = true;
    aperture = 0;
    const focus = different();
    aperture = .6;
    yaw = 0;
    return [duration,geometry,content,focus,different(),canvas.dataset.renderer];
  })()`);
  assert.deepEqual(errors,[]);
  assert.deepEqual(data,[300,[220,120,440,240],true,true,true,"WebGL2"]);
});

test("Aurora frame accepts static sources and crops the same asset inside a mapped slot", async t => {
  const errors = [], browser = await launch(errors);
  t.after(browser.close);
  for (const path of ["engine/motion.js",aurora+"/engine/space.js",aurora+"/engine/stage.js"])
    await browser.evaluate(readFileSync(path,"utf8")+"\ntrue");
  const result = await browser.evaluate(`(()=>{
    const picture = new OffscreenCanvas(200,100), paint = picture.getContext("2d");
    paint.fillStyle = "red";
    paint.fillRect(0,0,100,100);
    paint.fillStyle = "blue";
    paint.fillRect(100,0,100,100);
    const ctx = new OffscreenCanvas(300,200).getContext("2d",{willReadFrequently:true});
    picture.naturalWidth = picture.width;
    OilVideo.prepareImage(picture);
    const s = OilVideo.stage(ctx,{images:{page:picture}});
    const options = {w:100,h:100,pitch:0,roll:0,yaw:0,exposure:1,tint:0,spill:0,
      falloff:0,aperture:0,scan:false};
    const pixel = x=>Array.from(ctx.getImageData(x,100,1,1).data);
    const staticMap = s.frame({...options,src:"page",panX:1});
    const blue = pixel(150);
    const slotMap = s.frame({...options,slot(ui) {
      ui.media({src:"page",dim:.25,feather:.24,panX:0});
    }});
    return [staticMap([150,50]),slotMap([50,50]),blue,pixel(150),pixel(104)];
  })()`);
  const [imageCenter,slotCenter,blue,red,edge] = result;
  assert.deepEqual(errors,[]);
  assert.deepEqual(imageCenter,[150,100]);
  assert.deepEqual(slotCenter,imageCenter);
  assert.ok(blue[2]>240 && blue[0]<5);
  assert.ok(red[0]>170 && red[0]<210 && red[2]<20);
  assert.ok(edge[0]<red[0]/2);
});
