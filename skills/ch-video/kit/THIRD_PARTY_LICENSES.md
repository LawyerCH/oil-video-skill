# Phosphor Icons — hand-pointing, hand-open and hand-grab

Phosphor Icons Duotone (MIT License) — https://phosphoricons.com
https://github.com/phosphor-icons/core/blob/main/LICENSE
Copyright (c) 2023 Phosphor Icons

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## 精细抠图用到的模型（不在包里，第一次用到时下载）

- BEN2 Base，Prama LLC，MIT。用的是 [onnx-community/BEN2-ONNX](https://huggingface.co/onnx-community/BEN2-ONNX) 转好的 ONNX 文件。
- ONNX Runtime Web 1.31.1，Microsoft Corporation，MIT，https://github.com/microsoft/onnxruntime 。

## Audio

内置音频按各自目录记录来源和许可。详见 [21 条音效](sound-library/LICENSES.md) 和 [6 首配乐](music-library/LICENSES.md)。

## Wallpapers (kit/wallpapers/)

这 12 张壁纸为 Oil Video 项目原创程序化作品，版权归本项目贡献者，按[项目 MIT 许可](../LICENSE)提供。生成器 `kit/_internal/wallpapers.mjs` 仅使用解析曲线、渐变、固定种子微扰与本机 FFmpeg JPEG 编码，无外部图像输入。在底座执行 `node kit/_internal/wallpapers.mjs NEW_DIRECTORY` 可另存生成结果。不同编码器版本的字节可能不同。[壁纸索引](wallpapers/wallpapers.json) 记录脚本与发行文件 SHA-256。

- `silk-tahoe.jpg` · `784fc102892cb876159690dadfcfaab9d84864d31413d1a9de45dc0625adbfba`
- `waves-arctic.jpg` · `d0044708a17ba39b05685ff95eadb6feb3043eed30eb3c0cd924aa565566af40`
- `fold-tide.jpg` · `fae1bae2025b92a1b59ddf4527114ea2957ad9920704691a0d15160b6ed78fb5`
- `fold-lilac.jpg` · `7aef63dfe94ef84be6de513802aa4604ee57f5e7cb1fbd328b552ad185923944`
- `hills-haze.jpg` · `8b77a727874d8be6032b6deaea8a2944d1a8e4cdec00c8dd82f4217db17b7ba9`
- `arc-blue.jpg` · `ef1d3045d819cc867aa70db38ebbfbde48f7e7e4bb95d4d4a1089deec57b87e9`
- `arc-mint.jpg` · `a734ec5d962376b406b34127e575b9e63c2d1e1d9d905ef9a3708e54ac05912a`
- `petal-blush.jpg` · `d52811b4eec1f82ee623933824c3bbfa64113fa68da1a7d7e6ee73a3564c25a7`
- `silk-blueorange.jpg` · `5956a633c15d19f392750e0568bf49925f8490aab600b81df7a3540c3c661860`
- `waves-aurora.jpg` · `3a4a2d2c7f43ceceb10bcc6304569d0acb199a15786275c43ffb9806ebfbac07`
- `ribbon-graphite.jpg` · `4e1b6abb7caf9793fe0e19382461ba0ad7c1046ab3b3a8f64927551646db61cd`
- `hills-night.jpg` · `c55ba85cc784bb2d63e0084b296107616eed574e9c1a5d46775ea454b1f0f8d5`
