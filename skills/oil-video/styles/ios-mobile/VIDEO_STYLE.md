# iOS 风格（`ios-mobile`）

## 视觉意图

整个画面就是一块屏幕，没有外壳，没有鼠标，只有手指。手指拽住一样东西，画面黏着指头走，拉到一半停住。松手之前，两种结局都算数；松手那一下，才知道他舍不舍得。

动手前先看 [scenes.jpg](scenes.jpg)，六件事六种拽法。学怎么想，别照抄内容。

## 画面怎么想出来

**先用一把尺子：把手指拿掉，直接切到结果，会不会少了点什么？** 少了，那点东西就是这条片子。不少，手指只是在翻页，换一套风格。

**先找舍不得的那一刻。** 人不会对着设置页犹豫。会犹豫的是：这张要不要删，这句要不要发，这个电话要不要接，周日要不要过完。先想清楚他在两样什么东西中间，再想手怎么动。

**让两边同时看得见。** 拽到一半最好看，因为去和留在同一个画面里。照片斜着，底下已经露出“松手就删掉了”；聊天退到一半，后面那行已经写着草稿。后面那层没东西可看，就别拽。

**手势自己会说话。** 停住是犹豫，来回拽是反悔，一下划走是不在乎，反复下拉是着急，拉到头拉不动了，也是一个答案。同一件事换一种拽法，意思就变了。

**一次只讲一件事。** 一幕里只留他正拽着的那一样，和松手后的另一种结局，别的都收掉。空着的地方不用补，空是留给这只手的。讲完一件，再换一屏讲下一件。

**放大要有发现。** 两根手指凑近，是因为那儿有一样只有他认得的东西。放大了还是一样，就别放大。

## 每件事换一种摆法

一条消息往上推到虚线边；一张卡片往左拽，底下露出另一种结局；一条通知往下拉，原话一句句露出来；一条竖缝把屏幕分成去和留；一个来电名字，一根滑杆，别的都没有。横屏就当凑近看屏幕的一部分，不必把整页塞进来，也别每次都是左图右字。照片可以满屏，满屏时上面最多一句话。

## 画得好看

- 内容像他手机里真有的：照片、聊天、来电、快递、日历。名字、时间、草稿写得具体，比什么都像真的。
- 主角是一张真照片，或者一件真界面里的东西：一条消息、一张卡片、一根滑杆。它有多要紧就多大，四周至少空出三分之一。列表最多露三四行，不要的行删掉，不是缩小。
- 卡通角色一放上去，立刻变成动画片。
- 写结论的字不小于 44。照片上的字压在干净的地方，手指不按在字上。
- 底色用纯白、纯黑或照片本身，不蒙灰。

## 动作与节奏

手先到，东西才动；手按住哪一点，那一点就一直贴着手指。使劲时慢，越拉越沉，停住时有一点点抖。这一停给足零点三秒以上，是全片最要紧的一拍。弹回来要干脆，收走要顺势。先弹回一次，再真的松手，舍不得就出来了。声音只在松手那一下。

最难写对的是这只手，带好了，拽什么、拽出什么由你写：

```html
<!doctype html><meta charset="utf-8"><body>
<script src="/__kit__/oil-runtime.js"></script><script src="oil-style.js"></script><script>
const S = OilKit.styled, D = S.device(document.body, {time:"7:00", tone:"dark"}), {W, H, u} = D   // 一整块屏幕，状态栏和手指都有了
const add = html => (D.el.insertAdjacentHTML("beforeend", html), D.el.lastElementChild)
const big = add(`<div style="position:absolute;left:0;right:0;top:26%;text-align:center;font-size:${230 * u}px;font-weight:760;letter-spacing:-.05em">7:00</div>`)
const x0 = W * .14, x1 = W * .86, y = H * .74, r = 78 * u
add(`<div style="position:absolute;left:${x0 - r}px;width:${x1 - x0 + 2 * r}px;top:${y - r}px;height:${2 * r}px;border-radius:${r}px;background:#ffffff26;text-align:center;line-height:${2 * r}px;font-size:${50 * u}px">关掉闹钟</div>`)
const knob = add(`<div style="position:absolute;left:${x0 - r}px;top:${y - r}px;width:${2 * r}px;height:${2 * r}px;border-radius:50%;background:#fff"></div>`)
const slide = k => knob.style.transform = `translateX(${k * (x1 - x0)}px)`
S.tug(D, {at:.7, from:[x0, y], to:[x1, y], far:.62, hold:.5, release:"back", apply:slide})   // 拽到六成，停半秒，弹回去
S.tug(D, {at:2.7, from:[x0, y], to:[x1, y], far:.7, hold:.25, release:"go", apply:(k, t) => { if (t > 2.7) slide(k); big.textContent = t > 3.75 ? "7:09" : "7:00" }})   // 这次真的关了，已经过去九分钟
window.DURATION = 5
window.renderAt = t => D.render(t)
renderAt(0)
</script>
```

`S.tug` 的 `release` 写 `back` 弹回，写 `go` 顺势成事。`D.touch(起, 止, t => [x,y])` 单独放一根手指。

还有一套现成的，用得上就用，不用也能做出好片子：`S.page` 自己排一页，`S.pull` 从边上拽住整页，`S.album` 和 `S.openPage` 是相册和点开，`S.pinch` 双指放大，`S.feed` 和 `S.flick` 是往上翻，`S.sheet`、`S.dragSheet`、`S.swipeRow` 是底下拉上来的纸，`S.notice` 掉下一条通知。赶时间时能直接填，填完要问一句像不像真手机。

## 做完这样看

静音看一遍，看得出他在犹豫什么吗？停在拽到一半那一帧，去和留是不是都在画面里？松手的结果，有没有一点意外，或者一点心疼？六个画面缩成小图排在一起，像不像同一张？哪条不成立，回去换那只手的动作，不加字。

## 红线

1. 画面不自己走，每次移动都看得见手指。
2. 不画外壳、刘海和鼠标，不用真实应用的图标、名字和界面。
3. 照片和数字登记来源，不放认得出的陌生人。编的内容会让人当真时写明示意。
