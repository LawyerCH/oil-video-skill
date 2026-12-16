import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseStoryboard } from "../scripts/storyboard.mjs";

test("storyboard preserves prose, image metadata and half-open master frames", () => {
  const board = parseStoryboard(`# 涟漪
2s · 9:16 · 60 fps · 中文
## 素材与关键帧
- A01 [标志](assets/brand/logo.png) | 用户提供 | 片尾
- R02 水面（待生成） | AI 生成 | 倒影
## 视觉风格
柔光
## 分镜与动效
### 01 | 0–0.126s | 落下（0.126s）
水滴掠过A01。

参考 R02，收声。
### 02 | 0.126-2s | 涟漪`);
  assert.deepEqual([board.title, board.duration, board.ratio, board.fps, board.style], ["涟漪", 2, "9:16", 60, "柔光"]);
  assert.deepEqual(board.warnings, []);
  assert.deepEqual(board.beats.map(b => [b.startFrame, b.endFrame]), [[0, 8], [8, 120]]);
  assert.equal(board.beats[0].body, "水滴掠过A01。\n\n参考 R02，收声。");
  assert.deepEqual(board.beats[0].refs, ["A01", "R02"]);
  const [logo, draft] = board.assets;
  assert.ok(logo.exists && logo.resolvedPath.endsWith(logo.src));
  assert.deepEqual([logo.name, logo.source, logo.usage], ["标志", "用户提供", "片尾"]);
  assert.equal(draft.status, "待生成");
  assert.equal(draft.kind, "reference");
  assert.equal(draft.exists, false);
});

test("minor heading errors and missing assets remain line-numbered advice", () => {
  const board = parseStoryboard(`# 测试
3s · 1:1 · 30 fps
## 素材
- A01 [缺图](assets/no.png)
###镜头1 0~1秒 起 (2s)
看 A02
### 02｜1.1s - 2s｜承
### 02 | 1.8–3s | 合
### 待定`);
  assert.deepEqual(board.beats.map(b => b.startFrame), [0, 33, 54]);
  for (const [line, word] of [[4,"文件"], [5,"括号"], [6,"A02"], [7,"缺口"], [8,"重复"], [8,"重叠"], [9,"有效"]])
    assert.ok(board.warnings.some(w => w.line === line && w.message.includes(word)), word);
  assert.equal(parseStoryboard("").beats.length, 0);
  assert.equal(parseStoryboard(readFileSync("templates/storyboard.md", "utf8")).beats.length, 3);
});
