# 外部素材采备、多态网页抓拍与光学边界（media-sourcing.md）

> 上级入口：[SKILL.md](../SKILL.md)。本文件只管外部实拍、网页高清抓拍、`OilKit.optics` 安全用法与商用合规（叙事脚本、清晰度铁律与选曲规则统一见 [craft-and-flow.md](craft-and-flow.md)，口播项目核验见 [talking-head.md](talking-head.md)）。

---

## 一、四层可插拔素材渠道（按需取用，不绑单一厂商）

1. **用户自有真实素材（最高真实度）**：真实录屏、真人口播、自有实拍与品牌配乐。经 `node kit/oil.mjs assets add` 登记本地副本与 SHA-256；真实画面标 `layer: "product"` 绝不被风格包改色。
2. **浏览器导航 + 2×/4× 高清多态抓拍（真实界面首选）**：
   - 展示真实官网、文档、后台或公开免版权页面时，用 `node kit/oil.mjs capture-asset`（满幅 `--scale 2`，**需 2–3× 局部推近必须用 `--scale 3|4` 或 `--selector` 4× 局部裁图**；多步交互用 `--steps steps.json --proj <PROJ>` 一键完成 `goto/hide/fill/scroll/hover/click/shot` 并自动以 `layer: "product"` 入账）或在需要登录时通过已获授权的本地浏览器抓取。
   - 仅限自有产品、开源项目、公开演示或 CC0/免版权页面，严禁截取第三方收费图库绕开授权。
   - 真实物理微运动（手指按键、街景车流等）仍配少量真实视频片段，不拿静态图硬充动态实拍。
3. **免 Key 开源素材库（`node kit/oil.mjs stock`）**：
   - 免 Key 支持 Wikimedia / NASA / Internet Archive / Freesound CC0，配置 `PEXELS_API_KEY` / `PIXABAY_API_KEY` 自动增强；`node kit/oil.mjs stock fetch --normalize-video` 自动转为帧精确 H.264（`-g 15 -bf 0`）并入账。
   - **实拍严格服从产品本身**：只补 2–3 处有明确物理尺度或动作支点的镜头，严禁拿无关风景/火箭当全片壁纸；配乐优先走 [craft-and-flow.md](craft-and-flow.md) 的精选已实听乐库，严禁盲下未听的野曲。
4. **自己拼的、本机软件渲的、生成的画面和配音**：杯子、台灯、电池这类物件可以在页面里直接拼，见[自己拼一个真材质的物件](effects.md)。Blender 等软件出成视频，或出序列帧再合成（`ffmpeg -framerate 30 -i 帧/%04d.png -c:v libx264 -pix_fmt yuv420p assets/镜头.mp4`），放进 `<PROJ>/assets/`，用 `assets add … --license 自制 --verify private` 登记。页面里放 `<video src="assets/镜头.mp4" muted>`，`renderAt` 里写 `OilKit.media.syncVideo(v, 片中秒数)`，画面就跟着时间走，慢放、定格、几个镜头接着切都行。动作的重音先定在谱上，再按这些秒数去软件里打关键帧，声音自然对得上。

### 把照片里的东西抠出来

`node kit/oil.mjs cutout` 抠成带一圈白边的透明贴纸，不联网，不用装别的，一张一两秒。

```sh
node kit/oil.mjs cutout 碗.jpg --grid 格子.jpg                      # 先印一张带百分格的，打开看
node kit/oil.mjs cutout 碗.jpg --out 贴纸.png --points "6,40 9,28 18,20 …"   # 沿轮廓报二三十个点，线会自己往边上靠
```

点大概准就行，拐弯和尖角处多点几个。底色干净的产品图用 `--plain`，圆的用 `--oval 圆心x,圆心y,半径x,半径y`，中间有洞再加 `--hole "x,y …"`，不要白边写 `--rim 0`。抠完一定打开看一眼，没贴好就补几个点。原图先按上面的办法登记，署名跟着原图走。

抠不好时按顺序退，别留着半截没抠干净的边：

1. 毛发散、透明、和背景一个颜色：加 `--loose`，点得离主体远一点，连背景松松剪一块。
2. 剪一块也看不清主体，或者背景本身有用：不抠，做成带白边的相片。
3. 照片太小太糊：换一张；找不到就用 `OilKit.solid` 拼一个。

---

## 二、安全使用 `OilKit.optics`（绝不把文字糊成一团）

在项目入口加载一次 `<script src="/__kit__/oil-runtime.js"></script>`（默认全参为 `0`）：

- **`OilKit.optics.applyCameraLens`**：
  - 展示可读文字或真实软件截图时，**保持 `dofPx: 0, halation: 0`**（开模糊会触发 `blur-over-readable-ui` 建议，需人工确认可读性）；平面展示保持 `rx/ry/rz = 0`（底层自动跳过 3D `perspective()` 避免 Chromium 纹理变软）；
  - 确需 3D 轻微斜拍微距时，使用[底层导出命令](troubleshooting.md)并显式传 `--dsf 2`（2× 超采 Lanczos 锐利下采样）并在 1:1 裁图确认字边锐利；
  - `dofPx`、`halation` 仅允许用于无字纯氛围背景层（且容器须标 `data-blur-ok="backdrop"`）。
- **`OilKit.optics.drawPhotoWall`**：配合 `node kit/oil.mjs stock batch` 做出从单张锐利主图拉远为高密度摄影墙的尺度反差。
- **`OilKit.optics.speedRamp` & `slowMoBeat`**：解析积分变速与端点零漂移的不跑拍局部慢放，完全兼容乱序帧回采。

---

## 三、合规与发布前核验

- `node kit/oil.mjs stock` 的 `verified` 表示解码与 SHA-256 及元数据许可过滤通过；**对外公开发布商业广告前，仍须人工复核原链接页的人物肖像权、商标权与第三方条款**。
- 外部素材先登记，私有原声用 `--verify private`。deliver 和 export 共用守卫，按路径和摘要对照渲染请求、外部拟音、配乐和口播，外部路径导入的原声按副本摘要比对。未使用的预加载也会计入请求，先移除多余引用。无清单时查看 `assetCoverage.uncovered`，须另行核对授权。内置实录和配乐在混音时按目录摘要校验。正式导出后逐项核对 `out/audio-used.json`（有用音记录时）和 `CREDITS.md`，空署名不能证明已获授权。

导出页只加载本地、内嵌和当前页面生成的资源。CSS 背景、视频、音频和绘制到画布的外部文件应先导入项目。浏览器实际请求的本地媒体也包括预加载项，有清单时请一并登记。清单与摘要只证明文件和声明一致，发行授权由发布者核对。
