# Aurora 来源与复用范围

本地只读来源为 `/Users/linzhihuang/Desktop/project/oil-video-aurora`，提交 `043508085c5ec6aee0c397c6b0be3640551580f7`（0435080）。目标为 [skills/oil-video-aurora](skills/oil-video-aurora/)，基于 oil-video-v2 的 4d9f9d4。

| 来源 | 归仓处理 |
| --- | --- |
| engine/{camera,stage,space,timeline,cursors,choreography}.js | 迁入子目录的 WebGL2 镜头、空间和舞台实现。移除分栏审美拦截与豁免逻辑，接入根仓预览、帧追踪与声音计划 |
| engine/motion.js | 仅将独有插值、指针和包络提取为 curves.js。基础运动与 peakCut 使用根仓版本 |
| scripts/sound.mjs | 仅将 Aurora 音色参数与三模态发声函数提取为 timbre.mjs，滤波、声像、混合及响度由根仓处理 |
| examples/optical-gallery | 迁入 film.js、index.html 和下列四张原图，改为共享脚本地址与拍内重音。新增 storyboard.md、子 Skill 和 starter.js |
| engine/{motion,continuity,kinetic-type,sfx-events}.js | 复用根仓。样片从 /engine/ 读取共享模块，从 /aurora/ 读取专属模块 |
| scripts/、tests/、assets/sfx-kit/ | 不迁入旧管线、旧审美检查、代码锁、测试或采样库。根仓复用 Chrome、审阅、渲染、慢放、aurora-pulse 乐谱及响度分流，另写集成测试 |
| 其他示例 | 未迁入 data-pulse、design-studio、dev-platform、flagship、showcase-9x16 及其素材 |

## 素材与许可

- 来源 README 将 astrom.webp、vessel-dusk-r2.webp、ignis.webp、folded-portal.png 标为 Oil UI Gallery 作品。按本次授权保留作本地样片展示，图片字节未改。源仓未附代码与作品的独立开放许可，外部分发或另作商用前需向权利人核实。
- boom-hit-soft、whoosh-medium-soft、reverse-whoosh-short-soft 来自根仓 Wyzowl CC0 1.0 采样清单，见 [许可](assets/sfx-kit/LICENSE) 和 [索引](assets/sfx-kit/index.lock.json)。音频只读外部缓存。程序拟音与配乐在本地生成。
