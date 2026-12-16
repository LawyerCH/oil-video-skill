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

# Three.js 3D 来源与复用范围

- [three 0.160.1](https://registry.npmjs.org/three/-/three-0.160.1.tgz)（r160）取官方 npm 压缩包中的 `package/build/three.min.js` 与 `package/LICENSE`，逐字节保存在 [engine](skills/oil-video-3d/engine/) 下的 `three.min.js` 与 [THREE-LICENSE.txt](skills/oil-video-3d/engine/THREE-LICENSE.txt)。版权归 Three.js 作者，按 MIT 许可随副本分发。采用该版的经典 UMD 文件，直接加载全局 THREE，适配仓内 IIFE 和离线脚手架。其旧构建提示属于上游输出。
- 压缩包 SHA-256 为 `d462f9bb4a53d0a75f5ebba49ec1c69847f166cd1bd6cbfdd98ce0b5b7988609`，脚本 SHA-256 为 `170c6789f43217c96b3170f4b42fafe135de7f7cd48497a4218f9757ee1d49fa`。升级时同步核验许可证、脚本与离线生成项目。
- IRIS 为原创概念镜头，几何、环境光贴图、光圈着色器和铭文均在本地构建。配乐为根仓 kinetic-beat，三条采样使用上文同一套 CC0 音效。贴屏测试复用仓内 `examples/oil-ui-cyan/assets/A02.png`（Orvo 三案），授权范围沿用原素材。
