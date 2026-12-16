---
name: oil-video-3d
description: 用本地 Three.js 制作动态软件界面、产品拆解、数据地形、空间拓扑和品牌雕塑短片。按绝对时间编排镜组、材质反光和音画节点，支持多画幅、逐段慢放与 60 fps 带声导出。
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

让相邻镜使用不同的空间关系。先沿边掠过再过轴拉开，沿光轴拆层后以近景遮挡接特写，最后给标题留出负空间。横屏将拆件斜排，竖屏（9:16）短边决定取景范围，宜适当拉近机位距离（通常比同构图横屏近 15%–25%）或提高主物纵向占比，避免画面上下出现大面积空底。收尾落版静止停留控制在 `≤ 1.2s`，多支同风格作品交替采用主物定格 + 铭牌、大字结论、全景状态回扣或品牌落版，避免落版雷同。

## ③ 选影棚和空间动作

把 `preset` 写在 `mount` 顶层，每次建场选一套。它同时决定背景、全景反射灯箱、半球光、主光和轮廓光。用同一件拉丝银模型轮换试光，先看边缘能否从背景分离，再调 `lighting: { key: 2, rim: 3, fill: .55 }` 中需要覆盖的强度。

| preset | 光色和适用场景 |
| --- | --- |
| `obsidian-studio`（默认） | 炭黑底，左上暖白主光，右后冷白轮廓，适合镜组和精密金属 |
| `gallery-light` | 浅灰渐变，右上大面积柔光，深色反射条勾出浅色模型，适合卡片与空间架构 |
| `cobalt-lab` | 深蓝底，左前冷白光，青色侧逆光，适合仪表盘与发光曲线 |
| `warm-atelier` | 琥珀渐变，右上金色主光，左后橙光，适合雕塑和片名 |

按叙事选择空间关系。下列机位用度，具体距离取决于主物尺寸。

| 主题 | 构件与镜头 | 声音落点 |
| --- | --- | --- |
| 软件界面 | 65° 掠过屏边，转回 0° 读动态代码，把光标和选区一起画进屏幕 | 侧移配 slide，正读时 click |
| 硬件拆解 | [IRIS](examples/iris/film.js) 用近距离斜切刻度，过轴后沿 Z 展开子件，再推到中心孔 | 展开配 whoosh，合拢帧落低频 |
| 数据地形 | [FLUX](examples/flux/film.js) 让曲线和柱群共用样本，末段升到 24° 拉远。多行地形可升到 60° 读分布 | 用稀疏短音标记采样，峰值配 tone |
| 工作流拓扑 | `ringLayout` 环排玻璃节点，另用 TubeGeometry 连线。同步移动相机目标 Z 和节点高亮，穿过圆心后回望全局 | 流入和流出给相反声像 |
| 品牌雕塑 | 底座托起自建曲面，低机位从侧后绕到正前，抬高目标 Y 给下方片名腾位置，HUD 淡入 | 轮廓亮起配 sheen，片名落稳留尾音 |

## ④ 组合 3D 构件和动态内容

[脚手架](starter.js) 根据字幕时段更新同一块屏幕。Component 负责尺寸、厚度和空间变换，Slot 是接收绝对秒数的同步绘制函数。在 `setup` 里一次性建模，返回值每次按 t 重算姿态。随后引擎清空各画布的像素和绘图状态、运行各自的 draw、上传 sRGB 纹理、渲染场景，最后合成 HUD。下面的 film.js 可以直接运行。

```js
const { mount, rail, phase } = OilVideo.three;
mount({
  duration: 5, preset: "gallery-light", accent: "#2563EB",
  track: rail([[0, 53, 13, 6, -7], [1.6, 0, 0, 5], [5, 0, 0, 4.8]]),
  events: [{ type: "slide", t: .45 }, { type: "click", t: 1.6 }],
  setup({ canvasScreen, hud }) {
    const panel = canvasScreen({
      width: 2.75, height: 1.375, pxW: 1440, pxH: 720,
      edge: .055, depth: .12, glass: true,
      draw({ text, rect, palette: p }, w, h, t) {
        const u = phase(t, 1.6, 4);
        rect(0, 0, w, h, p.base);
        text("导入素材", 100, 144, 60, { color: p.muted });
        text(Math.round(100 * u) + "%", 90, 346, 156);
        rect(100, 530, w - 200, 28, p.line, 14);
        rect(100, 530, (w - 200) * u, 28, p.accent, 14);
      },
    });
    hud(({ ctx, text, rect, palette }, w, h, t) => {
      ctx.globalAlpha = .92 * phase(t, 4, 4.4);
      rect(w / 2 - 110, h - 100, 220, 64, palette.panel, 32);
      text("已完成", w / 2, h - 68, 32, { align: "center" });
    });
    return t => {
      panel.position.y = -.18 * (1 - phase(t, 0, 1.6));
    };
  },
});
```

- `canvasScreen` 返回金属框 Mesh，局部 +Z 为正面；背面自带与当前影棚 `palette.base`、`palette.accent` 协调的深色阳极氧化工业背板、强调光带与定位刻线，在 `ringLayout` 环形全景或环绕镜头转至背面时也能自然呈现精密硬件质感。默认宽 3，像素 1440 × 810，省略 height 时按像素比例推算。显式宽高与像素比例保持一致。玻璃是低透明度清漆反射层，`glass: false` 便于核对原色。屏幕越斜，正读段越需要给足时间。**长片性能约定**：每帧渲染会自动跳过 `visible = false`（或其祖先不可见）的 `canvasScreen` 与 `hud`，不出镜的屏直接设 `visible = false` 即可省去重绘与纹理上传。
- `ui.ctx` 是原生 2D 上下文。屏面色板 `ui.palette`（`base / panel / ink / muted / accent / line`）默认随 `preset` 影棚自动协调配色，可在 `mount({ accent, palette })` 全局覆盖，或在单个 `canvasScreen({ palette })` 局部覆盖。`text(value,x,y,size,{ color,weight,align,family,maxWidth })` 以中线定位，默认使用 Geist / Helvetica Neue / HarmonyOS Sans SC / PingFang SC 字体栈，代码可设 monospace。`rect(x,y,w,h,color,radius)` 画实心圆角矩形。按最终投影检查最小字号。用 t 求出可见字符数、选区和图表进度，所有依赖素材提前载入。逐帧追加内容、异步回调或读取上一次姿态都会破坏倒拖一致性。
- `hud(draw)` 沿用相同签名，w、h 为输出像素。它在镜头外按正交投影覆盖全画面，适合短标题和单位。用 globalAlpha 软入软出，正文跟随场景时放到屏幕上。
- `glassCard({ width, height, depth, radius, color, opacity })` 返回带倒角的透明 Mesh。`ringLayout(items, radius, angle)` 按弧度重排同一父级的物体，保留 Y，正面朝外，从 +Z 向 +X 环绕。每帧可传 `t * .3` 计算公转。
- `pillarGroup({ heights: [.3,.8,.5,1], columns: 2, size: .25, gap: .06, color: 0x87bafc })` 按行排布，默认单行，底部 Y=0。用 `group.children[i].scale.y = heights[i] * phase(t, a, b)` 锚定底部生长。柱子共用材质，突出单柱时单独换材质。
- `pedestal({ radius: 2, height: .18, color: 0x344360 })` 返回顶面位于 Y=0 的圆台，反射来自影棚环境。接触阴影可参照 FLUX 的径向渐变。屏幕、玻璃卡、柱群和底座都接受可选 parent，默认加入 scene。

## ⑤ 贴真实截图，慢放，带声导出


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
- `rail(keys, { smooth, continuous })` 每行依次是秒、方位角、仰角、距离、滚转角、目标 x/y/z，后三个目标值及滚转默认零，角度用度。距离按比例变化，默认在关键位减速停稳；长片或穿越式连续运镜传 `{ smooth: "catmull" }` 或 `{ continuous: true }` 启用 Catmull-Rom 连续样条避免中间停顿。正面为 +Z，Y 向上。
- 返回的函数每次按 t 赋绝对值。`phase(t, a, b)` 平滑地从 0 到 1。令 `u = phase(t, 1, 2) - phase(t, 3, 3.6)`，各件按 `part.position.z = home + gap * u` 展开、停留、合拢。用同一个 u 带动反光，给各层保留厚度。逐帧累加会造成倒拖差异。
- `events` 用秒，`sfxEvents` 可用 `OilVideo.sfx` 的 atFrame。让滑音跟随位移，咬合声贴合落位帧。用 `beatPlan` 和 `bgm` 安排配乐呼吸。拟音增益对齐根仓默认约定：纯拟音 `masterGain = .30`、带配乐或旁白 `mixedGain = .85`，显式传 `masterGain` 可固定两种模式。四倍慢放为静音检查片，回到原速听接点。

```sh
node scripts/render.mjs skills/oil-video-3d/examples/flux --sheet --strict --out /tmp/proof/flux/grid.jpg
P=skills/oil-video-3d/examples/iris
node scripts/render.mjs "$P" --sheet --strict --out /tmp/proof/wide/grid.jpg
node scripts/render.mjs "$P" --ratio 9:16 --sheet --strict --out /tmp/proof/tall/grid.jpg
node scripts/render.mjs "$P" --range 5.25..7.95 --slow 4 --export --out /tmp/proof/detail/slow.mp4
node scripts/render.mjs "$P" --export --fps 60 --strict --out /tmp/proof/main/final.mp4
```

换成自己的项目时同步修改区间。检查每份 check.json、接触表、慢放中的遮挡和刻度闪烁，再用 ffprobe 核对帧率、音轨与时长。结束后关闭本次服务。
