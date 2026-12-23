# 无边白板（`freeform-canvas`）

## 视觉意图

一块没有边的白画布，有人边讲边往上添：题目里的东西是一张贴上来的图，旁边挨着标题、便签、数字、曲线，用线连起来。添上的留着，手一拖，相关的当场跟着变。

先看 [steps.jpg](steps.jpg) 的四种摆法和 `signature.mp4` 的动作，学想法，别照抄。

## 画面怎么想出来

**先用一把尺子：盖住字，看得出在讲什么吗？** 讲咖啡就看得见杯子。题目里的东西一样都没有，只剩框和字，那是报表。

**东西是贴上来的图，不是一个场景。** 优先用真照片、真截图、真标志。找不到合适的，自己拼一个。图和卡片、便签、数字一起把事情讲清楚，谁也别独占画面。

**让道理长在东西身上。** 先问拖动哪一样，别的跟着变。把杯子从下午三点拖到上午九点，整条曲线跟着走，睡前还剩多少当场变小。

**画布感从这几样来：** 顶上一条小工具条；大小不同的几样东西散开摆着；有关系的连上线；总有一件正被拖着，要去的位置留个虚线空位；周围有空地。

**按这件事的样子来摆，每件事换一种。** 有先后，拉一条时间线；照片有讲头，圈出来引便签；要取舍，画两条轴往格子里拖；有来有回，绕一圈。左中右三列连线，一条片子最多一次。

## 画得好看

- 讲到一半时，一屏四到七样东西，大小要拉开。主要的字不小于 40。
- 容器是白底加浅边框（`#D0D8E0`，2 到 3 像素），圆角，不用阴影；物件脚下的淡影是自带的。
- 颜色来自照片、物件和便签。便签用浅色，图标和号码用饱满的黄、绿、紫、红。同一样东西从头到尾一个颜色。
- 蓝色 `#0A66FF` 给正在操作的和答案，粉色 `#FF3D7F` 给量出来的差额。
- 不画卡通和插画，不用整屏铺色。

## 自己拼一个物件

`S.solid` 用几块简单形状加真的材质和光拼出一样东西，透明底，摆法和图片一样，写法见下面的台灯。先想它由哪几块组成，认得出就停。

形状：`ball` 半径，`block` 宽高深，`rod` 半径和高，`taper` 上下粗细不同的筒，`cone` 同样但两头圆，`stick` 从 `from` 到 `to`，`D.tube(几个点, {r})` 是弯管，做把手和扶手。材质：`clay` `plastic` `lacquer` `wood` `metal` `iron` `chrome` `gold` `paper` `stone`。`turn` 转角度，`warm:{at,r}` 让一处发热。一件通常不到一秒，只算一次，挪位置用 CSS；没有显卡会自动降档，几秒到十几秒。

## 动作与节奏

每次变化都有来由：手拖的、点的，或者被旁边带动的。手只有一只，**新东西不许自己冒出来**。拿起先按一下，慢起快走，贴上一下到位；跟着变的慢半拍。画布每次拖多远、往哪边跟着内容走，别回回整一屏往左，拖到一半总留一样看得见。最后可以拉远看全。

难写对的几样带好了：

```html
<!doctype html><meta charset="utf-8"><style>*{margin:0}body{width:100vw;height:100vh;overflow:hidden;position:relative;font:600 48px "PingFang SC","Board Sans",sans-serif}b,i{position:absolute;font-style:normal;white-space:nowrap}</style><body>
<script src="/__kit__/oil-runtime.js"></script><script src="oil-style.js"></script><script>
const S = OilKit.styled, paper = S.sheet(document.body), me = S.hand(document.body)   // 没有边的画布，1920×1080 是一屏；整条片只有这一只手
const V = innerHeight > innerWidth, X = V ? 90 : 420, Y = V ? 760 : 400, flow = S.curve("flow")   // 还有 pop snap coast fall knock
const L = OilKit.rhythm({bpm:104}).line("远一倍", "~--o---!'----", {at:.4}), land = L.mids[0], from = land + .35
paper.el.innerHTML = `<b style="left:${X}px;top:${Y - 250}px;font-size:84px">灯远一倍，暗多少</b><svg style="position:absolute;overflow:visible"><path id="line" stroke="#0A66FF" stroke-width="6" stroke-linecap="round"/></svg>
<i style="left:${X}px;top:${Y}px;width:250px;height:330px;border:3px solid #D0D8E0;border-radius:24px;background:#fff;text-align:center;line-height:330px">这一页</i><i id="num" style="left:${X}px;top:${Y + 370}px;padding:10px 24px;border-radius:18px;background:#FFF0CF;font-size:72px"></i>`
const D = S.solid(paper.el, {x:X + 330, y:Y - 10, w:280, h:340}), $ = id => document.getElementById(id)
D.add("rod", {size:[.36, .06], at:[0, .03, 0], color:"#22262d", material:"plastic"}); D.add("stick", {from:[0, .05, 0], to:[0, .95, 0], r:.03, material:"metal"})
D.add("taper", {size:[.48, .56, .25], at:[0, 1.08, 0], color:"#ffb22e"}); D.camera({from:[1.6, 1.9, 4.6], to:[0, .68, 0], zoom:20})   // 灯罩：下半径、高、上半径
paper.put(D.el, {t:L.sweep, dur:land - L.sweep, by:me, from:"right"})
const far = t => 220 * flow(Math.max(0, Math.min(1, (t - from) / (L.hit - from))))   // 拖远一倍，数当场跟着变
me.path([{t:from, until:L.hit, to:t => paper.toScreen([X + 500 + far(t), Y + 120], t)}])
window.DURATION = 4.5
window.renderAt = t => {
  const d = far(t); paper.render(t); D.el.style.transform = `translateX(${d}px)`; D.render()
  $("line").setAttribute("d", t < land ? "" : `M${X + 253} ${Y + 165}H${X + 400 + d}`); $("num").textContent = "亮度 " + (t < land ? "?" : Math.round(100 * (220 / (220 + d)) ** 2) + "%"); me.render(t)
}
renderAt(0)
</script>
```

`me.path` 的 `to` 可以是元素、`[x,y]` 或跟着时间走的函数，`press:true` 是点一下。

**拖画布**：`paper.go([{t:4, x:1500, y:120, by:me}])`。抓着不打滑，松手顺着劲滑停，太远会自己再拖一把。手抓在空白处，`hold:[.89,.66]` 是从屏幕哪里抓起。不写 `by` 是镜头自己走，`z` 是远近。

**东西怎么上画布**：先在 `paper.el` 里摆在最后的位置，再说它怎么来，返回的 `land` 是落下那一秒。

- 拖进来：`paper.put(卡片, {t:1, by:me, from:"right"})`，写成 `[图, 名字]` 就一组一起拖，后面的慢半拍跟上。
- `from:旧卡片` 从它身上复制一份，`how:"draw"` 拉框画出来，`how:"type"` 打字打出来。

## 做完这样看

截任何一帧，像不像有人正在这块画布上干活？盖住字，认得出题目里的东西吗？几幕缩成小图，像不像同一张？太素就把东西请回来，太像三维场景就缩小它。

## 红线

1. 不画卡通和插画，东西用照片、截图或拼出来的物件。
2. 没有来由就不变。
3. 数字对，出自同一个来源。编的内容会让人当真时，在它旁边写明示意。
4. 外来的图和声音都登记、都署名。
