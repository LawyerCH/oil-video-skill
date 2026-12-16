---
name: oil-video-3d
description: 用本地 Three.js 制作产品结构拆解、真实界面贴屏和概念展示片。按绝对时间编排镜组、材质反光和音画节点，支持多画幅、逐段慢放与 60 fps 带声导出。
---

# Oil Video · Three.js 3D

从仓库根目录使用 [Oil Video](../../SKILL.md) 的 Node 22、Chrome WebGL2 和 FFmpeg 工具链。[IRIS](examples/iris/film.js) 用一个连续镜头完成滚花微距、拆解、合拢和光圈特写。

## ① 采集素材，确定比例

确认主画幅、时长、产品尺寸和需要读清的界面区域。给获准使用的原图编 A01、A02，放到项目 assets/，注明来源、裁切和用途。缺少实测尺寸就标明概念演绎。先做灰模核对轮廓和轴向，再做细节。

```sh
node scripts/init.mjs /tmp/lens --style 3d --ratio 16:9 --accent '#FF7226'
```

可追加 `--srt`。空目录会得到带 Three.js r160 和 MIT 许可的独立项目。贴屏通过本地 HTTP 加载，Chrome 直开文件可能拦截纹理。使用实录拟音时按根 README 预备离线缓存。

## ② 写分镜，打开白蓝审阅页

参照 [分镜](examples/iris/storyboard.md)，每镜写清主物、视角、相对尺寸、光源方向、声音帧和交接动作。真实图写成 `A01 [产品页](assets/A01.png) | 来源 | 用途`。先在离线页核对内容，再用服务检查舞台。

```sh
node scripts/review.mjs /tmp/lens --out /tmp/proof/review.html
node scripts/serve.mjs /tmp/lens --watch
```

让相邻镜使用不同的空间关系。先沿边掠过再过轴拉开，沿光轴拆层后以近景遮挡接特写，最后给标题留出负空间。横屏将拆件斜排，竖屏改滚转角和距离，短边决定取景范围。

## ③ 搭台，慢放，带声导出

动作和声音都在 film.js。下例用真实截图替换脚手架字屏，示范由倾斜到正读。将图片放到上一步约定的位置。

```js
const { mount, rail, phase } = OilVideo.three;
mount({
  ratio: "16:9", duration: 4, images: { ui: "assets/A01.png" },
  track: rail([[0, -38, 14, 9, -9], [1.5, 0, 0, 6], [4, 0, 0, 5.8]]),
  events: [{ type: "slide", t: .65 }, { type: "click", t: 1.5 }],
  setup({ screen, maps, aspect }) {
    const image = maps.ui.image;
    const w = 3.1 * Math.min(aspect, image.width / image.height) / Math.min(1, aspect);
    const panel = screen(maps.ui, w);
    return t => {
      panel.position.y = -.35 * (1 - phase(t, 0, 1.5));
    };
  },
});
```

- `setup` 在字体和贴图就绪后运行一次。用 `mesh(geometry, material(color, metalness, roughness), parent)` 搭建层级，parent 默认 scene。环境灯箱提供反射，`lights.key` 打出主体亮边，`lights.rim` 勾轮廓。银边可从 .89、.23 起调，消光握柄提高粗糙度。用少量倒角接住高光。
- `screen(map, width, edge, depth)` 保留原比例和 sRGB，发光面与金属边框分材质。先调边框反射与倾角，让阅读段正对相机。小字可推近到局部，避免拉伸或重绘原图。
- `rail` 每行依次是秒、方位角、仰角、距离、滚转角、目标 x/y/z，后三个目标值及滚转默认零，角度用度。距离按比例变化，关键位减速。持续运动时减少中间停点。正面为 +Z，Y 向上。
- 返回的函数每次按 t 赋绝对值。`phase(t, a, b)` 平滑地从 0 到 1。令 `u = phase(t, 1, 2) - phase(t, 3, 3.6)`，各件按 `part.position.z = home + gap * u` 展开、停留、合拢。用同一个 u 带动反光，给各层保留厚度。逐帧累加会造成倒拖差异。
- `events` 用秒，`sfxEvents` 可用 `OilVideo.sfx` 的 atFrame。让滑音跟随位移，咬合声贴合落位帧。用 `beatPlan` 和 `bgm` 安排配乐呼吸。四倍慢放为静音检查片，回到原速听接点。

```sh
P=skills/oil-video-3d/examples/iris
node scripts/render.mjs "$P" --sheet --strict --out /tmp/proof/wide/grid.jpg
node scripts/render.mjs "$P" --ratio 9:16 --sheet --strict --out /tmp/proof/tall/grid.jpg
node scripts/render.mjs "$P" --range 5.25..7.95 --slow 4 --export --out /tmp/proof/detail/slow.mp4
node scripts/render.mjs "$P" --export --fps 60 --strict --out /tmp/proof/main/final.mp4
```

换成自己的项目时同步修改区间。检查每份 check.json、接触表、慢放中的遮挡和刻度闪烁，再用 ffprobe 核对帧率、音轨与时长。结束后关闭本次服务。
