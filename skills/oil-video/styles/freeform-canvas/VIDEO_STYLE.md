# 无边白板（`freeform-canvas`）

## 视觉意图

一块没有边的白画布，有人边讲边往上添：题目里的东西各用各的样子贴上来，像用心挑过，和数字、曲线用线连着。添上的留着，手一拖，相关的当场跟着变。

先看 [steps.jpg](steps.jpg) 和 `signature.mp4`，学想法，别照抄。

## 画面怎么想出来

**先用一把尺子：盖住字，看得出在讲什么吗？** 只剩框和字，那是报表。

**先有一样摸得到的主角，再想旁边放什么。** 讲软件、讲 AI 也一样，想谁在用、手边摆着什么：要看的资料是一摞旧报纸，拍视频是一台相机，写代码是一把敲旧的键盘。先去搜它的照片，两行命令见底座 `SKILL.md`。换一道题就换材料，只图好看的不放。

**让道理长在东西身上。** 先问拖动哪一样，别的跟着变。相机往后拖一倍远，取景框里的东西当场小一半。

**画布感从这几样来：** 顶上一条小工具条，几样东西有大有小散开摆，有关系的连上线，总有一件正被拖着，周围有空地。

**按这件事的样子来摆，每件事换一种。** 有先后，拉一条时间线；照片有讲头，圈出来引便签；要取舍，画两条轴往格子里拖；有来有回，绕一圈。左中右三列连线，一条片子最多一次。

## 换话题，就拖到画布的另一块

**整条片子是一张画布，不是一页一页。** 观众一路跟着手走，记得刚才的东西还在那边，这是白板和幻灯片最大的不同。

- **动手前先安排地方**：列出几个话题，每个占一块。接着讲的挨着放，往下是深入，往旁边是并列，方向跟着内容变。
- **话题变了才拖。** 同一个话题就在原地接着添、接着改。
- **旧的留在原处**，不清空，也不淡掉。
- **每一块都有自己的主角，也是一样摸得到的东西。** 开工时把几块的主角一起挑好。讲到软件里的一步操作，挨着实物放一个 `S.button`：一个大按钮，一行正在变的字，点下去自己会走完。标题和主角先放着，画布一拖就露出来，像本来就在那儿，讲到哪样再由手添哪样。那边要是只有标题，刚到就放的第一样会自动跟着画布进来。
- **后面用得上前面，就拖回去看一眼。** 几块合起来才说明一件事，就退远一起看。
- 字幕和工具条放在画布外面，画布走，它们不动。

```js
const b = paper.board({t:12, by:me})      // 自己找块空地方，12 秒起手拖过去。要指定方向写 side:"down"
b.el.innerHTML = "<b>第二个话题</b>"        // 坐标从这一块的左上角算，正好一屏
S.sticker(b, {x, y, w, src:"主角.png"})    // b 当 paper 用。不写 t，就跟着画布一起进来
S.note(b, {x, y, w, text:"结论", t:b.land + .2, by:me})   // 讲到了再添。b.land 是手腾出来的那一秒
paper.go([{t:40, to:b, by:me}])           // 拖回去看。第一块是 paper
paper.go([{t:52, to:[paper, b]}])         // 退远，几块一起看
```

不用自己写翻页。每个话题一个容器、到点换掉，看着就是幻灯片。

## 画得好看

- 讲到一半时，一屏四到七样东西，大小要拉开：主角占画面三四成高，旁边两三样小的都跟它有关系，剩下是线和短句。主要的字不小于 40。
- **一屏只有一处衬线**：标题，或一句点睛的话，字体照下面的例子，英文自动是斜体。其余无衬线。
- **歪的只有贴上去的东西**，一两度，其余都是正的。
- 白底圆角框（边框 `#D0D8E0`）一屏最多一个，比主角小，里面只放一样正在变的东西。都不用阴影，立体靠撕边、翘角和压住一点。
- 颜色来自照片、物件和纸，同一样东西从头到尾一个颜色。便签只写结论。
- 蓝色 `#0A66FF` 给正在操作的和答案，粉色 `#FF3D7F` 给量出来的差额。不整屏铺色。

## 贴上来的东西

**照片、视频抠成透明底，产品用官网的 logo，都交给 `S.sticker`**（见底座 `references/media-sourcing.md`）。圈、连线、字都围着主角走。白纸上不用影子，实物想要贴纸感就留一圈白边，logo 写 `tilt:0` 摆正。没有合适的照片，再用 `S.solid` 拼一个。

别的难写对的也带好了，用得上才用。

```js
S.sticker(paper, {x, y, w, src:"assets/keyboard.png", t:1, by:me})  // 抠好的图、logo，或透明底视频 .webm
S.torn(paper, {x, y, w, text:"提示词 1200 字", t:3, by:me})  // 撕下来的纸条
S.tape(paper, {x, y, w, sec:4, t:4, by:me})  // 录音条
S.film(paper, {x, y, w, frames:[图1, 图2], t:6, by:me})  // 胶片
S.note(paper, {x, y, w, text:"先给三个例子", t:8, by:me})  // 便签
S.button(paper, {x, y, w, logo:"assets/logo.svg", says:["三份资料", "正在写对话", "播客好了"], text:"生成", t:10, by:me})  // 软件里的一步，t 是点下去那一秒，返回的 done 是做完那一秒
```

`x y w` 是贴好以后的位置，不写 `t` 就是已经贴着。可加 `h` `tilt` `color` `from:"right"`。返回 `el` 和贴牢那一秒 `land`。

## 动作与节奏

手只有一只，**新东西不许自己冒出来**，由手拖、点，或被旁边带动。拿起先按一下，慢起快走，贴上一下到位，跟着变的慢半拍。

**东西被碰到，要有反应。** 就是它，`paper.poke(卡片, {t, by:me})` 点一下，陷下去再弹回来，旁边的跟着晃。不要了，`paper.toss(纸条, {t, by:me})` 揪住甩开。要挪过去，`paper.tow(纸条, {t, by:me, to:[x,y]})` 咬住一头叼走，长条软软地跟着弯。一堆东西真的归进一样里，`paper.swallow([几样], 主角, {t})` 一样样吸进去，接下来的字赶在最后一样进去时出来。前面在讲主角、后面一堆太抢，`paper.focus(主角, {t, until})` 让后面的图虚掉，字不会虚。都是讲得通才用，一条片一两处，多数片子一处也用不上。

```html
<!doctype html><meta charset="utf-8"><style>*{margin:0}body{width:100vw;height:100vh;overflow:hidden;position:relative;font:600 48px "PingFang SC","Board Sans",sans-serif}b,i,#view{position:absolute;font-style:normal;white-space:nowrap}b{font:600 100px "Board Italic","Board Serif",serif}#view{width:460px;height:320px;border:2px solid #D0D8E0;border-radius:16px;background:#fff;overflow:hidden}#view img{position:absolute;left:80px;top:44px;width:300px}#bar{position:absolute;left:50%;top:24px;translate:-50%;display:flex;gap:26px;padding:12px 26px;border:2px solid #D0D8E0;border-radius:14px;background:#fff}</style><body>
<script src="/__kit__/oil-runtime.js"></script><script src="oil-style.js"></script><script>
const S = OilKit.styled, paper = S.sheet(document.body), me = S.hand(document.body)   // 1920×1080 是一屏，手只有这一只
const V = innerHeight > innerWidth, P = V ? {t:[80,240], mic:[60,1010], cam:[330,700], view:[90,1290], note:[600,1340]} : {t:[96,130], mic:[110,640], cam:[470,360], view:[1330,330], note:[1345,720]}
const L = OilKit.rhythm({bpm:104}).line("远一倍", "~--o-:..___!'----", {at:.4}), land = L.mids[0], flow = S.curve("flow"), $ = id => document.getElementById(id)
const at = ([x, y]) => `style="left:${x}px;top:${y}px"`
document.body.insertAdjacentHTML("beforeend", `<div id="bar">${["M4 2l16 8-7 2-3 7z", "M4 4h14v14H4z", "M4 4h16M12 4v16", "M4 20L20 4"].map(d => `<svg width="24" height="24" fill="none" stroke="#0F1215" stroke-width="2.4"><path d="${d}"/></svg>`).join("")}</div>`)   // 工具条在画布外面，不跟着走
paper.el.innerHTML = `<b ${at(P.t)}>退远一倍，拍到多大</b><svg style="position:absolute;overflow:visible"><path id="line" stroke="#0A66FF" stroke-width="6" stroke-linecap="round"/></svg><i id="far" style="color:#0A66FF"></i>
<div id="view" ${at(P.view)}><img id="shot" src="assets/mic.png"></div>`
S.sticker(paper, {x:P.mic[0], y:P.mic[1], w:240, tilt:0, src:"assets/mic.png"})   // 配角小，已经在那儿
const cam = paper.el.appendChild(document.createElement("div"))   // 主角大，占画面四成高，由手拖进来
cam.innerHTML = `<img src="assets/camera.png" style="display:block;width:340px;height:451px">`
cam.style.cssText = `position:absolute;left:${P.cam[0]}px;top:${P.cam[1]}px;width:340px;z-index:9`
paper.put(cam, {t:L.sweep, dur:land - L.sweep, by:me, from:"right"})
const from = land + .3, far = t => flow(Math.max(0, Math.min(1, (t - from) / (L.hush.at - from))))   // 拖它一样，线、数字、取景框都跟着变
me.path([{t:from, until:L.hush.at, to:t => paper.toScreen([P.cam[0] + 200 + 300 * far(t), P.cam[1] + 250], t)}])
S.note(paper, {x:P.note[0], y:P.note[1], w:430, h:170, size:64, text:"只剩一半", t:L.hit - .5, by:me})   // 全静一拍，答案才落下
const b = paper.board({t:L.hit + 1.7, by:me})   // 换话题，拖到旁边那块空地方，旧的留在那边
b.el.innerHTML = `<b ${at(P.t)}>录完了，停顿太多</b>`
S.sticker(b, {x:P.cam[0] - 260, y:P.cam[1] - 40, w:V ? 700 : 760, tilt:0, src:"assets/mic.png"})   // 主角先摆好，拖过去就露出来
const cut = S.button(b, {x:P.note[0] - 60, y:P.note[1] - 60, w:480, says:["12 处停顿", "都剪掉了"], text:"一键剪掉", t:b.land + .5, by:me})   // 软件里的一步，就是一个大按钮
window.DURATION = cut.done + 1.6
window.renderAt = t => {
  const k = far(t), x0 = P.mic[0] + 250, x1 = P.cam[0] + 30 + 300 * k, y = P.mic[1] + 90
  paper.render(t); cam.style.translate = 300 * k + "px"; $("shot").style.scale = 1 / (1 + k)
  $("line").setAttribute("d", t < land ? "" : `M${x0} ${y}H${x1}`); $("far").textContent = t < land ? "" : (1 + k).toFixed(1) + " 米"
  Object.assign($("far").style, {left:(x0 + x1) / 2 - 60 + "px", top:y + 20 + "px"}); me.render(t)
}
renderAt(0)
</script>
```

`me.path` 的 `to` 可以是元素、`[x,y]` 或随时间走的函数，`press:true` 是点一下，`mood:"unsure"` 会犹豫，`"stunned"` 会愣住，讲故事时才用，一幕一处。

**自己定去哪**：`paper.go([{t:4, x:1500, y:120, by:me}])`。抓着不打滑，松手顺着劲滑停，太远会自己再拖一把。手自己找空白处抓，想指定就写 `hold:[.89,.66]`，是从屏幕哪里抓起。不写 `by` 是镜头自己走，`z` 是远近。

例子里的 `assets/` 换成你搜来的照片。**东西怎么上画布**：先在 `paper.el` 里摆在最后的位置，再说它怎么来，返回的 `land` 是落下那一秒。

- 拖进来：`paper.put(卡片, {t:1, by:me, from:"right"})`，写成 `[图, 名字]` 就一组一起拖，后面的慢半拍跟上。
- 长条拖进来加 `soft:true`，会跟着弯。
- `from:旧卡片` 从它身上复制一份，`how:"draw"` 拉框画出来，`how:"type"` 打字打出来。

## 做完这样看

截任何一帧，像不像有人正在画布上干活？有没有一排一样的圆角框？缩成小图从头连着看，是一路走过一张画布，还是一页页翻？

## 红线

1. 不画卡通和插画，不拿胶带、邮票凑热闹。
2. 没有来由就不变。
3. 数字对，出自同一个来源。编的内容会让人当真时，在它旁边写明示意。
4. 外来的图和声音都登记、都署名。
