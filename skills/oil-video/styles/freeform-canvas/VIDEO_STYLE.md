# 无边白板（`freeform-canvas`）

## 视觉意图

一块没有边的白画布，有人边讲边往上添：题目里的东西各用各的样子贴上来，像用心挑过，和数字、曲线用线连着。添上的留着，手一拖，相关的当场跟着变。

先看 [steps.jpg](steps.jpg) 和 `signature.mp4`，学想法，别照抄。

## 画面怎么想出来

**先用一把尺子：盖住字，看得出在讲什么吗？** 只剩框和字，那是报表。

**每样东西用它本来的样子，别都装进圆角框。** 先问它在生活里长什么样：几点买的咖啡写在小票上，寄信的两头是信封，外婆的叮嘱是一条录音。换一道题就换材料，只图好看的不放。

**让道理长在东西身上。** 先问拖动哪一样，别的跟着变。咖啡从下午三点拖到上午九点，睡前还剩多少当场变小。

**画布感从这几样来：** 顶上一条小工具条，几样东西有大有小散开摆，有关系的连上线，总有一件正被拖着，周围有空地。

**按这件事的样子来摆，每件事换一种。** 有先后，拉一条时间线；照片有讲头，圈出来引便签；要取舍，画两条轴往格子里拖；有来有回，绕一圈。左中右三列连线，一条片子最多一次。

## 画得好看

- 讲到一半时，一屏四到七样东西，大小要拉开。主要的字不小于 40。
- **一屏只有一处衬线**：标题，或一句点睛的话，字体照下面的例子，英文自动是斜体。其余无衬线。
- **歪的只有贴上去的东西**，一两度，其余都是正的。
- 白底圆角框（边框 `#D0D8E0`）只给界面和数据面板。都不用阴影，立体靠撕边、翘角和压住一点。
- 颜色来自照片、物件和纸，同一样东西从头到尾一个颜色。便签只写结论。
- 蓝色 `#0A66FF` 给正在操作的和答案，粉色 `#FF3D7F` 给量出来的差额。不整屏铺色。

## 贴上来的东西

难写对的带好了五样，用得上才用，别的照同样的道理自己写。

```js
S.torn(paper, {x, y, w, text:"面粉 500 克", t:1, by:me})  // 撕下来的纸条
S.sticker(paper, {x, y, w, src:"assets/碗.png", t:3, by:me})  // 抠好的图
S.tape(paper, {x, y, w, sec:4, t:4, by:me})  // 录音条
S.film(paper, {x, y, w, frames:[图1, 图2], t:6, by:me})  // 胶片
S.note(paper, {x, y, w, text:"等它胀到两倍", t:8, by:me})  // 便签
```

`x y w` 是贴好以后的位置，不写 `t` 就是已经贴着。可加 `h` `tilt` `color` `from:"right"`。返回 `el` 和贴牢那一秒 `land`。

优先用真照片，抠成贴纸（`node kit/oil.mjs cutout`，见 `references/media-sourcing.md`），或做成白边相片。没有照片，用 `S.solid` 拼一个，见下面的台灯和 `references/effects.md`，认得出就停。

## 动作与节奏

手只有一只，**新东西不许自己冒出来**，由手拖、点，或被旁边带动。拿起先按一下，慢起快走，贴上一下到位，跟着变的慢半拍。画布拖多远、往哪边跟着内容走，别回回整一屏往左，拖到一半总留一样看得见。

**东西被碰到，要有反应。** 就是它，`paper.poke(卡片, {t, by:me})` 点一下，陷下去再弹回来，旁边的跟着晃。不要了，`paper.toss(纸条, {t, by:me})` 揪住甩开。要挪过去，`paper.tow(纸条, {t, by:me, to:[x,y]})` 咬住一头叼走，长条软软地跟着弯。一条片用一两处，用在答案或转折上。

```html
<!doctype html><meta charset="utf-8"><style>*{margin:0}body{width:100vw;height:100vh;overflow:hidden;position:relative;font:600 48px "PingFang SC","Board Sans",sans-serif}b,i{position:absolute;font-style:normal;white-space:nowrap}</style><body>
<script src="/__kit__/oil-runtime.js"></script><script src="oil-style.js"></script><script>
const S = OilKit.styled, paper = S.sheet(document.body), me = S.hand(document.body)   // 1920×1080 是一屏，手只有这一只
const V = innerHeight > innerWidth, X = V ? 90 : 420, Y = V ? 760 : 400, flow = S.curve("flow")   // 还有 pop snap coast fall
const L = OilKit.rhythm({bpm:104}).line("远一倍", "~--o---!'----", {at:.4}), land = L.mids[0], from = land + .35
paper.el.innerHTML = `<b style="left:${X}px;top:${Y - 260}px;font:600 100px 'Board Italic','Board Serif',serif">灯远一倍，暗多少</b><svg style="position:absolute;overflow:visible"><path id="line" stroke="#0A66FF" stroke-width="6" stroke-linecap="round"/></svg>
<i style="left:${X}px;top:${Y}px;width:250px;height:330px;border:2px solid #D9D3C4;background:#FCFAF4;rotate:-1.5deg;text-align:center;line-height:330px">这一页</i>`
const tip = S.note(paper, {x:X, y:Y + 380, w:430, h:170, size:64, text:'亮度 <span id="num"></span>'})
const D = S.solid(paper.el, {x:X + 330, y:Y - 10, w:280, h:340}), $ = id => document.getElementById(id)
D.add("rod", {size:[.36, .06], at:[0, .03, 0], color:"#22262d", material:"plastic"}); D.add("stick", {from:[0, .05, 0], to:[0, .95, 0], r:.03, material:"metal"})
D.add("taper", {size:[.48, .56, .25], at:[0, 1.08, 0], color:"#ffb22e"}); D.camera({from:[1.6, 1.9, 4.6], to:[0, .68, 0], zoom:20})
paper.put(D.el, {t:L.sweep, dur:land - L.sweep, by:me, from:"right"})
const far = t => 220 * flow(Math.max(0, Math.min(1, (t - from) / (L.hit - from))))
me.path([{t:from, until:L.hit, to:t => paper.toScreen([X + 500 + far(t), Y + 120], t)}])
paper.poke(tip.el, {t:L.hit + .7, by:me, rx:.8, ry:.7})   // 就是这个数，点一下
window.DURATION = 5
window.renderAt = t => {
  const d = far(t); paper.render(t); D.el.style.transform = `translateX(${d}px)`; D.render()
  $("line").setAttribute("d", t < land ? "" : `M${X + 253} ${Y + 165}H${X + 400 + d}`); $("num").textContent = (t < land ? "?" : Math.round(100 * (220 / (220 + d)) ** 2) + "%"); me.render(t)
}
renderAt(0)
</script>
```

`me.path` 的 `to` 可以是元素、`[x,y]` 或随时间走的函数，`press:true` 是点一下，`mood:"unsure"` 会犹豫，`"stunned"` 会愣住，讲故事时才用，一幕一处。

**拖画布**：`paper.go([{t:4, x:1500, y:120, by:me}])`。抓着不打滑，松手顺着劲滑停，太远会自己再拖一把。手抓在空白处，`hold:[.89,.66]` 是从屏幕哪里抓起。不写 `by` 是镜头自己走，`z` 是远近。

**东西怎么上画布**：先在 `paper.el` 里摆在最后的位置，再说它怎么来，返回的 `land` 是落下那一秒。

- 拖进来：`paper.put(卡片, {t:1, by:me, from:"right"})`，写成 `[图, 名字]` 就一组一起拖，后面的慢半拍跟上。
- 长条拖进来加 `soft:true`，会跟着弯。
- `from:旧卡片` 从它身上复制一份，`how:"draw"` 拉框画出来，`how:"type"` 打字打出来。

## 做完这样看

截任何一帧，像不像有人正在画布上干活？有没有一排一样的圆角框？几幕缩成小图，像不像同一张？

## 红线

1. 不画卡通和插画，不拿胶带、邮票凑热闹。
2. 没有来由就不变。
3. 数字对，出自同一个来源。编的内容会让人当真时，在它旁边写明示意。
4. 外来的图和声音都登记、都署名。
