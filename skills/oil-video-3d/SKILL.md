---
name: oil-video-3d
description: 用本地 Three.js 影棚管线（ACES/AgX、PMREM 柔光箱、软阴影地面、商业 PBR 材质库、物理镜头与确定性后处理）制作工业产品拆解、实体机械雕塑、光学材质特写与空间排版短片。主角必须是有体积的实物，支持 16:9 与 9:16 竖屏构图及 60fps 带声导出。
---

# Oil Video · Three.js 3D 影棚导演指南

## ① 这套风格是什么感觉

这是商业产品影棚片：真实柔光箱与黑旗（负补光）在拉丝金属、喷砂阳极铝和光学玻璃上刻出硬朗的明暗分界；物体落在无缝背景纸或微反射台面上，带着软阴影与紧贴底部的接触 AO；长焦微距贴脸压浅景深，随后拉远拆解、合拢落位。

**它不是什么**：3D 风格的主角必须是**有体积、有材质、能受光的实物或机械雕塑**。绝不把三块平面后台屏悬在蓝色虚空里假装 3D 片——纯界面展示请改选水湖蓝、Aurora 或 Prism。若软件或抽象概念要拍 3D，必须把核心机制实体化（例如把调度队列做成可啮合的精密转子，把吞吐做成有厚度的金属/玻璃雕塑，或以真实硬件机身为主角）。

---

## ② 导演流程（写任何代码前必须先回答）

从仓库根目录使用 [Oil Video](../../SKILL.md) 工具链初始化空目录：

```sh
node scripts/init.mjs /tmp/piece --style 3d --ratio 16:9 --accent '#FF7226'
```

在动 `film.js` 之前，必须在 `storyboard.md` 开头逐条回答以下 **6 个导演问题**：

1. **一句话**：看完这支片，观众记住的一句话是什么？（不是功能列表。）
2. **一个画面**：如果只留一帧当海报，是哪一帧？画面里有什么？（如果答案是「一块仪表盘屏」，推倒重想。）
3. **钩子**：前 1.5 秒发生什么让人不划走？（不能是 Logo 淡入，不能是静态标题卡。）
4. **英雄拍**：全片最重的一拍在第几秒？画面动作、相机、灯光和声音各自做什么？
5. **隐喻**：核心价值用一个**非界面的物理实体**怎么表达？
6. **收尾**：最后一个画面是哪一个物理动作的结果？（不是居中品牌字干站 2 秒。）

### 镜头清单 8 条原则

- **一镜一焦点**：每镜只突出一个登记为 `registerHero(hero)` 的主体，其余元素虚掉、退暗或出画。
- **景别必跳**：相邻两镜的主体屏幕占比至少差 2 倍；全片最大与最小占比至少差 4 倍；全片必有定场、中景、特写与贴脸微距。
- **物体必须落地**：用 `ground(...)` 承托主物（无缝背景纸、抛光台面或阴影捕捉面 + 接触 AO），拒绝悬在纯色虚空里。
- **字要么很大，要么没有**：场景内文字只写三到八字展示级短句或真实硬件丝印；禁止为解释概念堆小字标签或工程眉标。
- **永不静止**：启用 `drift` 低频微动或慢推，非落版处不得出现超过 0.8 秒的静止画面。
- **转场来自内容**：用近景遮挡、过轴、跟焦移焦或动作承接剪辑，同一种转场全片不超过两次。
- **强调色稀缺**：大面积强调色或强实用光只留给英雄拍，其余镜头保持金属与影棚中性色克制。
- **声画同构**：英雄拍同时是音乐 `drop` 落点与重低频咬合帧，落点前留 0.3–0.6 秒抽空（`breath`）。

---

## ③ 影棚布光、色彩管线与承托地面

`mount(...)` 默认开启 `ACESFilmicToneMapping`（可传 `toneMapping: "agx"` 切换 AgX）+ `SRGBColorSpace` + `PCFSoftShadowMap` 软阴影，并自动在离屏场景用真实渐变柔光箱、条形轮廓灯、反光板与负补光黑旗通过 `THREE.PMREMGenerator` 烘焙高动态影棚环境贴图。

| preset | 影棚调性与布光结构 | 适用材质与题材 |
| --- | --- | --- |
| `obsidian-studio`（默认） | 炭黑影棚，左上暖白大柔光箱 + 右后冷白条形轮廓 + 三面黑旗切出高反差金属暗带 | 镜头、精密机械、钛/铝硬件、深色雕塑 |
| `gallery-light` | 浅灰无影棚，右上大面柔光 + 宽反射白板 + 暗黑旗勾边，确保浅色物体不发灰 | 陶瓷、浅色工业品、光学玻璃、建筑构件 |
| `cobalt-lab` | 深蓝暗棚，冷白主光 + 高能青蓝条形逆光 + 可控实用点光 | 光学器件、精密仪器、发光实体结构 |
| `warm-atelier` | 暖琥珀工坊，金暖主光 + 橙铜轮廓光，高光肩部温和 | 黄铜、木/皮/织物组合、消费硬件、品牌雕塑 |

### 灯光动态与地面原语

- `lights` 提供 `key`（投射 2048² 软阴影）、`fill`、`rim`、`practical`（点光源，默认 0，可在英雄拍点亮）、`hemi`，以及 `lights.setShadowBounds(size)`。灯光位置、色温与强度应在 `pose(t)` 里随 `t` 演化——**光本身就是动作**。
- 可在 `mount({ exposure, lighting: { key, rim, fill, practical, shadowSize }, env: { intensity, rotation } })` 覆盖影棚曝光与环境。
- `ground({ type, y, size, color, opacity, contactAO })`：
  - `"cyclorama"`（默认）：无缝弧形背景纸（水平地面平滑过渡到后墙），自带细腻纸面微粗糙度。
  - `"polished"`：微反射抛光台面，让底部金属和倒角映出柔和倒影。
  - `"shadowCatcher"`：透明阴影捕捉面，仅承接主光软阴影，保留场景渐变底。
  - `contactAO` 默认开启，返回对象带 `stage.setContact(x, z, scaleX, scaleZ, opacity)`，可在物体抬升拆解时同步放大并柔化接触影。

---

## ④ 商业级 PBR 材质库与高精几何

微距贴脸绝不能穿帮：**禁止用高频反照率条纹画拉丝或刻度（必然产生放射摩尔纹）**，统一使用带各向异性过滤与频带限制法线/粗糙度贴图的 `materials` 库，并配合高分段几何体 `geo`。

### PBR 材质库（`materials.*` 或 `material.*`）

| 材质 | 关键参数 | 典型用途 |
| --- | --- | --- |
| `materials.brushedMetal` | `{ color, roughness, anisotropy, direction: "linear" \| "radial", scale }` | 拉丝钛/铝筒身、车削刻度盘（径向自带中心平滑衰减，零摩尔纹） |
| `materials.anodizedAluminum` | `{ color, roughness, metalness, grain, clearcoat }` | 喷砂阳极氧化机身、CNC 底座 |
| `materials.polishedChrome` | `{ color, roughness, clearcoat }` | 镜面倒角、亮环、高反差接柔光箱与黑旗 |
| `materials.mattePolymer` | `{ color, roughness, sheen }` | 细腻磨砂工程塑料外壳 |
| `materials.softRubber` | `{ color, roughness, sheen }` | 滚花握环、软触防滑垫 |
| `materials.opticalGlass` | `{ tint, transmission, thickness, ior, clearcoat, iridescence }` | 透镜、玻璃瓶、棱镜（真实折射 + 厚度 + 镀膜虹彩） |
| `materials.ceramic` | `{ color, roughness, clearcoat }` | 釉面陶瓷壳体、浅色雕塑 |
| `materials.fabric` | `{ color, roughness, sheen, weave }` | 声学网布、编织带 |

### 高精几何辅助（`geo.*`）

- `geo.bevelBox(w, h, d, { radius, bevel, bevelSegments: 8, curveSegments: 24 })`：高分段倒角方体，倒角平滑接住柔光箱高光。
- `geo.chamferCylinder(rTop, rBottom, height, { bevel, radialSegments: 144 })`：上下圆角/倒角精密圆柱，微距无折面。
- `geo.ring({ outer, inner, depth, bevel, segments: 160 })`：CNC 倒角圆环。
- `geo.lathe(profile, { segments: 160 })`、`geo.capsule(...)`、`geo.torus(...)`：高分段车削与曲面。

---

## ⑤ 物理镜头、景别、成片层与手法选择

### 物理轨道 `rail(keys, opts)` 与一行微距 `macro(...)`

`rail` 同时支持旧数组写法和更清晰的对象关键帧，新增物理光学参数与速度连续性：

- `focalLength`（mm，默认 `37.5`；`28–35` 广角张力、`50` 标准、`85–120` 长焦压缩透视）
- `focusDistance`（世界单位，默认跟焦 `distance`；显式指定可做前后景移焦 Rack Focus）
- `aperture`（光圈 f 值，如 `1.8` 极浅散景、`4.0` 中等、`0` 关闭景深）
- `through: true`（该关键帧不减速停稳，按 Hermite 切线平滑穿行）
- `drift: 0.45`（`rail` 或 `mount` 选项，纯 `t` 确定性低频微动，消除 PPT 停滞感）
- `macro(target, { t, yaw, pitch, distance, focalLength: 105, aperture: 1.8 })`：一行写出带长焦压缩和浅景深散景的贴脸微距关键帧。

### 确定性后处理成片层（`finish`）

`mount({ finish })` 默认开启零依赖 WebGL2 HDR 终端管线：4× MSAA HDR 渲染 → 物理深度 24-tap Vogel 散景景深 → 四分之一分辨率高光自然 Bloom → ACES/AgX 色调映射 + sRGB → 克制暗角 + 微色差 + 亮度加权确定性胶片颗粒 + 三角抖动去 8bit 色带。URL 附加 `?finish=off`（或 `finish: false`）可关闭后处理核对几何。全部通道按绝对时间 `t` 哈希，乱序采样逐字节一致。

### 镜头意图 → 可选手法（禁止套固定模板）

| 镜头意图 | 可选手法（每支片自由组合，不复用固定顺序） |
| --- | --- |
| 建立材质与体量 | ① 低机位 `35mm` 定场配无缝背景纸软阴影；② 暗场先亮一盏条形轮廓灯再推开主光；③ 抛光台面带倒影缓慢侧摇 |
| 展示工艺细节 | ① 一行 `macro(...)` `105mm f/1.8` 沿倒角掠过；② 固定长焦微距，只旋转物体或扫过主光；③ 前景构件虚化遮挡，移焦到后方核心 |
| 揭示内部结构 | ① 沿轴线错峰拆解并同步柔化 `stage.setContact`；② 透明 `opticalGlass` 外壳切入透视内部金属件；③ 绕柱状或环形剖面穿行（`through: true`） |
| 英雄拍爆发 | ① 拆件高速咬合落位 + `lights.practical` 点亮 + 音乐 `drop`；② 相机过轴由背光切入正面受光；③ 移焦瞬间把核心材料拉锐 |
| 自然收尾 | ① 部件归位后相机缓拉留负空间，唤醒 `spaceType` 空间大字；② 主光缓收只留轮廓光与地面 `surfaceText` 铭文；③ 微距定格在最终物理状态（静止 ≤ 1.2s） |

---

## ⑥ 竖屏 9:16 专用构图

竖屏绝不是把横屏拉近裁掉两边。短边决定取景范围时，若把横排物体直接放进 9:16，上下会出现大片死空底。

- 在 `setup` 中读取 `isPortrait`（`aspect < 0.85` 时为 `true`）：
  - 多组件拆解或队列使用 `portraitLayout(items, { mode: "diagonal" | "vertical" | "depthStack", spanY, spanX, spanZ })`，自动在竖屏沿纵轴或对角线配合 Z 轴纵深堆叠，让主物充实占据竖屏高度（建议 `heroCoverage` 纵向占比 50%–75%）。
  - 单一横长物体在竖屏适当抬高纵倾角或切入垂直主轴，并适度提高焦距或缩短 `distance`。
  - 始终调用 `registerHero(hero)`，并在调试时检查 `window.heroCoverage(t)`（返回 `{ widthFrac, heightFrac, areaFrac, visible }`）。

---

## ⑦ 场景内 3D 文字与零遮挡标注

3D 片默认**不用**贴在屏幕角落的 `hud` 工程标签，优先使用与空间融为一体的三种原语：

- **`surfaceText(text, opts)`**：丝印、蚀刻、地面或背景墙文字。真实受影棚光与色调映射影响，可贴在 `ground()` 地面或产品壳体表面。
- **`spaceType(text, { sub, ... })`**：悬浮在 3D 空间中的展示级大字，拥有真实深度、受光与景深虚化；通过 `title.setReveal(u)` 做字距收拢与上升入场。
- **`callout({ label, sub, anchor, targetObject, localOffset, side: "auto" })`**：从 3D 锚点拉出精密细线与圆点，**自动读取 `registerHero` 的投影包围盒并把文字推到主体外侧空区**，杜绝遮挡主体。若因强制坐标或画面过满导致文字压住主体，引擎会在 `draw(t, issues)` 主动写入告警（`3d callout overlaps hero`），并可通过 `window.auditCallouts()` 核查。

---

## ⑧ 声音弧线、骨架与验收

[starter.js](starter.js) 是 6 秒 4 景别纯实物骨架（定场 → `macro` 贴脸微距 → 英雄拆解扫光 → 落点空间大字），无任何平面屏控件。

- `events` 与 `sfxEvents` 必须贴合物理动作帧（滑音跟机位速度峰、金属咬合帧落低频冲击、高光掠过配 `sheen`）。
- `beatPlan` 用 `groove / breath / burst / hold` 排情绪弧线（英雄拍用 `burst` 与低频咬合落点重合，落点前留 0.3–0.6 秒 `breath` 抽空）。
- 每次修改后必跑接触表（16:9 与 9:16）及 60fps 导出，并用原图直看金属柔光箱反射、高光肩部、地面阴影与微距细节：

```sh
P=/tmp/piece
node scripts/render.mjs "$P" --sheet --strict --out /tmp/proof/wide/grid.jpg
node scripts/render.mjs "$P" --ratio 9:16 --sheet --strict --out /tmp/proof/tall/grid.jpg
node scripts/render.mjs "$P" --export --fps 60 --strict --out /tmp/proof/main/final.mp4
```

验收须同时过工程底线（60fps、`check.json ok: true`、响度达标、乱序逐字节复现）与 `STUDIO_GRADE_PASS` 六维标尺（D1 海报帧、D2 景别节奏、D3 材质影棚光、D4 运动相机、D5 声音弧线、D6 原创性）。

---

## ⑨ 禁用清单（默认禁止，除非分镜给出充分理由）

- **3D 主体是悬浮平面屏 / 后台仪表盘**（Red Line #9，一票否决）。
- **HUD 或任何屏幕空间文字遮挡主物**（Red Line #9，一票否决）。
- 用高频反照率黑白条纹模拟拉丝/振膜导致微距摩尔纹或低分段折面。
- 物体悬在纯色虚空里没有任何地面、台面或接触阴影。
- 章节编号眉标（如 `01 / 轴向架构`）、小字说明墙（焦内小于短边 2% 字高超过 60 字）。
- 「点击按钮变色打勾」超过一次、进度条/加载网格当主体、居中品牌字干站超过 1.2 秒。
- 复用内置示例 [IRIS](examples/iris/film.js) 或 [FLUX](examples/flux/film.js) 的镜头顺序与构图骨架。

---

## ⑩ 陌生题材演练（开工前自测）

接到新题材时，先不要套示例。拿下面三个完全不同的题材练手——先写 6 个导演问题答案和镜头清单，对照禁用清单自查，再写代码：

1. **一款冷杉玻璃瓶香水（`gallery-light` 或 `warm-atelier`）**：主角是厚壁 `opticalGlass` 瓶身 + `brushedMetal` 喷头 + 内部琥珀液柱。不要做商品详情卡。思考：前 1.5 秒用 `105mm f/1.8` 微距从玻璃棱角折射光斑切入，英雄拍用喷头下压释放细雾粒子并同步改变背光色温。
2. **一个分布式存储引擎（`obsidian-studio`）**：不要画三块监控屏。把分片副本实体化为落在深色抛光台面上的六枚精密阳极铝磁芯模块；英雄拍一枚模块失电熄灭，其余五枚沿导轨重新啮合并点亮青色实用光。
3. **一座木构声学音乐厅（`warm-atelier`）**：主角是车削与层叠的声学反射木肋雕塑。开场低机位仰拍层叠曲面，微距掠过木纹与黄铜接件，英雄拍声波涟漪以实体圆环掠过肋板，收尾落到地面铭文。

---

## 附录：降级原语（默认不用，仅用于承载真实硬件屏或局部素材）

以下原语保留以兼容已有工程，**严禁将其作为 3D 片的主角容器**：

- `canvasScreen({ width, pxW, pxH, edge, depth, glass, draw, palette })`：返回带阳极氧化工业背板与自发光色调映射校准屏面的硬件框（正面已接入 ACES/AgX 曝光校准，高光不过曝、暗部不发灰；`visible = false` 自动跳过重绘）。仅在硬件设备确实带有实体屏幕时作为机身局部构件使用。
- `screen(map, width, edge, depth)`：贴真实本地 PNG 截图的硬件屏面（仅局部微距出镜或短定场）。
- `hud(draw)`：正交屏幕层。默认禁用；若因特殊合规标注必须使用，须确保远离 `heroCoverage` 区域且不压主体。
- `glassCard` / `pillarGroup` / `ringLayout` / `pedestal`：辅助几何排布原语；优先使用 `geo.*` + `materials.*` + `ground()` 构建原创工业实体。
