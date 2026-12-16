import test from "node:test";
import assert from "node:assert/strict";
import "../engine/motion.js";
import "../engine/kinetic-type.js";
import "../engine/stage.js";

const theme = { background: "#faf8f1", ink: "#303c35", darkSurface: "#17201a" };
const moss = "#435a47";
const rgb = hex => hex.slice(1).match(/../g).map(pair => parseInt(pair, 16));
function contrast(a, b) {
  function level(channels) {
    const [r, g, b] = channels.map(n => n <= 10 ? n / 3294.6 : ((n / 255 + .055) / 1.055) ** 2.4);
    return .2126 * r + .7152 * g + .0722 * b + .05;
  }
  const ratio = level(a) / level(b);
  return Math.max(ratio, 1 / ratio);
}

function fixture(accent = moss, palette = theme) {
  const labels = [], fills = [], clips = [];
  const matrix = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0,
    inverse() { return this; }, multiply() { return this; } };
  const ctx = {
    globalAlpha: 1, getTransform: () => matrix,
    measureText: str => ({ width: str.length * 20 }),
    fillText(str, x, y) { labels.push({ str, x, y, color: this.fillStyle }); },
    fill() { fills.push(this.fillStyle); },
    rect(...args) { clips.push(args); },
    save() {}, restore() {}, translate() {}, scale() {}, clip() {}, beginPath() {},
    roundRect() {}, stroke() {}, moveTo() {}, lineTo() {},
  };
  const stage = OilVideo.stage(ctx, accent, null, 1152, 1536, [], null, undefined, palette);
  return { stage, labels, fills, clips };
}

test("codeCard keeps keywords readable on the dark surface and tinted active row", () => {
  for (const accent of [moss, "#100030", "#00C4FF"]) {
    const { stage, labels, fills } = fixture(accent);
    stage.codeCard(0, 0, 800, ["const demo"], 1);
    const keyword = labels.find(item => item.str === "const").color;
    assert.equal(keyword, stage.accentOnDark);
    assert.equal(stage.accent, accent);
    assert.ok(fills.includes(keyword + "1a"));
    assert.ok(fills.includes(keyword));
    const base = rgb(theme.darkSurface), tint = rgb(keyword);
    const row = base.map((n, i) => Math.round(n + (tint[i] - n) * 26 / 255));
    for (const surface of [base, row]) {
      assert.ok(contrast(tint, surface) >= 4.5);
      assert.ok(contrast(rgb(labels.find(item => item.str === " demo").color), surface) >= 4.5);
    }
    if (accent === "#00C4FF") assert.equal(keyword, accent);
  }
});

test("promptCard clips a partial highlight without changing the unselected glyphs", () => {
  const { stage, labels, fills, clips } = fixture();
  let edge;
  stage.promptCard(0, 0, 800, ["first", "second", "third"], { copied: true, selection: {
    progress: .5, rows: () => ({ fills: [100, 25, 0], row: 1, offset: 25 }),
    lock(x, y) { edge = [x, y]; },
  } });
  assert.deepEqual(clips, [[42, 150, 100, 60], [42, 236, 25, 60]]);
  assert.deepEqual(edge, [67, 266]);
  assert.equal(fills.filter(color => color === moss).length, 4);
  const colors = str => labels.filter(item => item.str === str).map(item => item.color);
  assert.deepEqual(colors("second"), [theme.ink, stage.onAccent]);
  assert.deepEqual(colors("third"), [theme.ink]);
  assert.deepEqual(colors("✓ 已复制"), [stage.onAccent]);
  assert.ok(contrast(rgb(theme.ink), rgb(theme.background)) >= 4.5);
  assert.ok(contrast(rgb(stage.onAccent), rgb(moss)) >= 4.5);
});

test("selectedText respects a custom onAccent and skips empty selections", () => {
  const { stage, labels, clips } = fixture(moss, { ...theme, onAccent: "#fffdee" });
  stage.selectedText("A", 5, 40, 0);
  stage.selectedText("B", 5, 40, 10);
  assert.deepEqual(labels.map(item => item.color), [theme.ink, theme.ink, "#fffdee"]);
  assert.deepEqual(clips, [[5, 10, 10, 60]]);
});
