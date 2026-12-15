// Positions are authored in portrait design space, including cursor hotspots.
const { timeline, mount, smoothstep, springStep, lerp } = OilVideo;
const tl = timeline(20);
const runBox = [167, 929, 360, 101];
const runPoint = OilVideo.buttonPoint(...runBox);
const copyPoint = OilVideo.buttonPoint(840, 526, 184, 78);
const focus = (t, x, y, zoom, roll, pitch, yaw) =>
  tl.focus(t, { x, y, zoom, roll, pitch, yaw });
const intro = 1.62,
  app = 2.55,
  flow = 5.2,
  debug = 8,
  coding = 10.8,
  promptStart = 14.2,
  wash = 17.4,
  revealed = 18.73;
const editor = coding + 0.82,
  grab = flow + 1.28,
  release = grab + 1.06,
  select = promptStart + 0.45,
  selected = select + 1.35;
const run = 3.35,
  fix = 9.35,
  copy = 16.35,
  finish = 19.43;
const ready = run + 1.01;
focus(0, 576, 768, 1.18, -6, 8, -10);
focus(0.22, 576, 768, 1, -2, 2, 2);
focus(1.35, 576, 768, 1.22, 5, -9, 14);
focus(app + 0.36, 430, 819, 1.27, -7, 12, -18);
focus(3.63, 576, 750, 1, 3, 3, 6);
focus(ready, 658, 784, 1.09, -7, 9, -14);
focus(flow + 0.23, 576, 747, 1, -3, -5, -7);
focus(grab - 0.02, 751, 819, 1.23, 8, -11, 17);
focus(release - 0.18, 789, 733, 1.26, -3, -4, 10);
focus(debug + 0.13, 576, 750, 1, -4, 7, -8);
focus(debug + 0.82, 484, 786, 1.13, 4, -5, 10);
focus(fix, 576, 744, 1.03, -1, 1, 2);
focus(fix + 0.65, 627, 804, 1.07, -8, 11, -15);
focus(coding + 0.18, 576, 768, 1.16, 4, 7, 10);
focus(editor + 0.2, 576, 743, 1, -3, 5, -8);
focus(12.44, 473, 660, 1.16, 3, -4, 7);
focus(13.06, 510, 860, 1.18, 5, -10, 12);
focus(promptStart + 0.18, 576, 751, 1, 3, 5, 6);
focus(select + 0.11, 435, 724, 1.18, -4, 8, -9);
focus(select + 0.83, 501, 825, 1.24, 2, 4, 6);
focus(16.26, 788, 690, 1.57, -5, 10, -12);
focus(wash + 0.17, 576, 768, 1, 0, 0, 0);
focus(revealed, 576, 768, 1, -4, 2, -4);
tl.scene(0, "title")
  .scene(app - 0.26, "application", { direction: "in" })
  .scene(flow - 0.26, "synthesis")
  .scene(debug - 0.26, "debugging", { direction: "up" })
  .scene(coding - 0.26, "code", { duration: 0.56, direction: "in" })
  .scene(promptStart - 0.26, "prompt", { direction: "up" })
  .scene(wash, "ending", { wash: true, duration: revealed - wash });
tl.hideCursor(coding - 0.23, select - 0.24)
  .hideCursor(wash - 0.06, revealed)
  .hideCursor(intro - 0.1, intro + 0.12)
  .selectText("prompt", { start: select, end: selected })
  .blur(ready, ready + 0.28)
  .blur(release, release + 0.28)
  .blur(fix, fix + 0.46);
const point = (t, x, y) => ({ t, x, y });
tl.cursor([
  point(0.25, 1010, 1270),
  point(1.03, 896, 849),
  point(1.48, 888, 845),
  point(2.1, 775, 800),
  point(2.57, 740, 842),
  { t: 3.18, ...runPoint },
  point(3.86, 482, 1007),
  point(4.92, 791, 866),
  point(5.56, 274, 712),
  point(6.21, 523, 859),
  point(7.89, 811, 832),
  point(8.41, 414, 683),
  point(9.16, 575, 819),
  point(10.33, 791, 686),
  point(10.79, 1240, 1285),
  point(select - 0.3, 213, 747),
  point(16.65, 992, 667),
  point(17.51, 777, 873),
  point(18.6, 950, 1164),
  point(19.26, 792, 905),
])
  .click(1.36, 896, 849)
  .click(2.05, 775, 800)
  .click(run, runPoint.x, runPoint.y)
  .drag("wave", {
    start: grab, end: release,
    from: { x: 646, y: 602 }, to: { x: 736, y: 501 },
    anchor: { x: 91, y: 272 },
  })
  .click(fix, 575, 819)
  .click(copy, copyPoint.x, copyPoint.y)
  .click(finish, 792, 905)
  .sound("key", 0.24, { count: 2, interval: 0.13 })
  .sound("tone", app + 0.1, { count: 3, interval: 0.11, rise: 3, gain: 0.42 })
  .sound("tone", flow + 0.28, { count: 3, interval: 1 / 3.6, rise: 2, gain: 0.48 })
  .sound("key", wash, { count: 12, interval: 0.052, gain: 0.38, rise: 1 })
  .sound("tone", ready + 0.18)
  .sound("tone", fix + 0.12, { freq: 940 })
  .sound("slide", select, {
    duration: selected - select,
    pan: -0.6,
    endPan: 0.55,
  })
  .sound("tone", copy + 0.14)
  .sound("tone", finish + 0.09, { freq: 620 });
const lines = [
  "const clip = await record()",
  "const bins = fft(clip)",
  "const wave = normalize(bins)",
  "for (const v of wave) {",
  '  drawBar(v, "#00C4FF")',
  "}",
  'save("voice.png")',
];
const typing = editor + 0.16,
  interval = 0.29;
tl.sound("key", typing, { count: lines.length * 4, interval: interval / 4, gain: 0.58 });
window.sheetTimes = [
  1.06, 2.14, 3.44, 4.78, 6.29, 7.25, 8.93, 10.18, 11.34, 12.77, 13.78, 15.57,
  16.54, 17.78, 18.53, 19.52,
];
mount({
  tl,
  draw(s, t, state, c) {
    const {
      ink: k,
      white: w,
      accent: a,
      box,
      text,
      line,
      guide,
      chrome,
      panel,
      arrow,
      check,
      badge,
    } = s;
    const pop = (time) => springStep(t - time, 18, 0.74);
    const ramp = (time, length) => smoothstep((t - time) / length);
    function logo(x, y, h, color = k) {
      [0.32, 0.68, 1, 0.52, 0.8, 0.39].forEach((v, i) =>
        box(
          x + i * h * 0.17,
          y - (h * v) / 2,
          h * 0.116,
          h * v,
          color,
          h * 0.05,
        ),
      );
    }
    function brand(y) {
      box(231, y - 71, 142, 142, a, 10);
      logo(250, y, 106);
      text("声纹工坊", 421, y + 3, 122, k, "left", 532, 900);
    }
    function number(label) {
      if (!label) text("0", 349, 768, 183, k, "center");
      if (label) {
        box(276, 655, 152, 210, a);
        text("0", 350, 768, 182, k, "center");
        text("行代码", 465, 767, 122);
      } else {
        arrow(439, 768, 235, a);
        box(731, 660, 160, 216, a);
        text("1", 811, 771, 180, k, "center");
      }
    }
    function card(x, y, bars = 1) {
      c.save();
      c.translate(x, y);
      box(0, 0, 312, 430, a, 15);
      logo(21, 38, 35);
      text("WAVE   /   01", 285, 39, 23, k, "right");
      for (let i = 0; i < 42 * bars; i++) {
        const h =
          (0.58 +
            0.28 * Math.sin(i * 0.33 + t * 3) +
            0.11 * Math.sin(i * 1.8)) *
          225 *
          Math.sin((Math.PI * i) / 42) ** 0.45;
        box(16 + i * 6.73, 204 - h / 2, 4.8, h, k, 2);
      }
      c.setLineDash([8, 7]);
      line(0, 339, 312, 339, k);
      c.setLineDash([]);
      text("声纹档案", 22, 384, 32);
      text("00:08", 290, 385, 26, k, "right");
      c.restore();
    }
    function frame(title, dark = true) {
      panel(92, 412, 968, 716, dark);
      chrome(92, 412, 968, title, dark);
      guide(92, 412, 968, 716);
    }
    function title() {
      const change = ramp(intro - 0.18, 0.25);
      const gap = 230 * (1 - pop(0));
      c.save();
      c.globalAlpha *= 1 - change;
      c.translate(0, -74 * change);
      c.save();
      c.beginPath();
      c.rect(200, 650, 190 + 620 * ramp(0.2, 0.39), 230);
      c.clip();
      brand(768);
      c.restore();
      guide(204 - gap, 672 - gap, 744 + 2 * gap, 192 + 2 * gap);
      c.restore();
      s.enter(t, intro - 0.06, () => number(false));
    }
    function application() {
      frame("声纹工坊   /   新建作品", false);
      s.enter(t, run + 0.35, () => {
        text("0", 458, 260, 106);
        arrow(536, 260, 116, a);
        box(695, 201, 86, 115, a);
        text("1", 738, 262, 99, k, "center");
      });
      box(128, 540, 443, 548, k + "09", 14);
      text("生成声纹卡", 169, 606, 51);
      ["导入录音", "提取频谱", "绘制波形"].forEach((str, i) => {
        const y = 712 + i * 78;
        s.enter(t, app + 0.08 + i * 0.11, () => {
          box(176, y - 19, 38, 38, a, 5);
          check(195, y);
          text(str, 222, y, 36);
        });
      });
      s.button(...runBox, t < run + 0.075 ? "运行应用" : t < ready ? "生成中…" : "✓ 已生成");
      const u = ramp(run, ready - run);
      if (t < ready + 0.09) {
        c.save();
        c.globalAlpha *= 1 - ramp(ready - 0.07, 0.16);
        s.progressGrid(643, 849, 338, u, 15, 3);
        logo(750, 688, 109, k + "36");
        text("等待预览", 810, 794, 31, k + "66", "center");
        c.restore();
      }
      s.enter(t, ready, () => card(649, 585), { x: 805, y: 800 });
    }
    function synthesis() {
      frame("音轨合成器");
      c.save();
      c.globalAlpha *= 1 - ramp(grab - 0.32, 0.18);
      badge("多轨合成", 92, 300);
      c.restore();
      // Fix the join to the left midpoint of the stationary back card.
      const layerAngle = (i) => ((i * 4 - 3) * Math.PI) / 180;
      const tilt = layerAngle(2);
      s.flowNodes(
        167,
        668,
        828 - 156 * Math.cos(tilt) - 167,
        ["人声", "环境音", "节拍器"],
        (t - 5.25) * 3.6,
        795 - 156 * Math.sin(tilt),
      );
      const u = ramp(grab, release - grab);
      for (let i = 2; i >= 1; i--) {
        c.save();
        c.translate(802 + i * 13, 817 - i * 11);
        c.rotate(layerAngle(i));
        box(-156, -215, 312, 430, i === 2 ? "#008fbb" : "#00aada", 15);
        c.restore();
      }
      s.draggable(state.drag("wave"), () => {
        card(0, 0, ramp(5.76, 0.67));
        box(0, 0, 312, 430, "rgba(18,20,22," + 0.67 * (1 - u) + ")", 15);
      });
      s.enter(t, grab, () => badge("拖动试听", 714, 1180, 48));
    }
    function debugging() {
      frame("交互调试");
      c.save();
      c.globalAlpha *= 1 - ramp(fix + 0.37, 0.18);
      badge(t < fix ? "连线错误" : "已修复", 92, 301);
      c.restore();
      const u = ramp(fix, 0.46);
      const arc = Math.sin(Math.PI * u);
      const fit = 1 - 0.38 * arc;
      const targets = [0, 1].map((i) => ({
        x: 751 + (i ? 1 : -1) * 107 * arc,
        y: lerp(952 - i * 266, 686 + i * 266, u),
      }));
      targets.forEach(({ x, y }, i) => {
        const startY = 686 + i * 266;
        c.strokeStyle = i || t >= fix ? a : w;
        c.lineWidth = 5;
        c.beginPath();
        c.moveTo(401, startY);
        c.bezierCurveTo(552, startY, x - 151, y, x, y);
        c.stroke();
      });
      targets.forEach(({ x, y }, i) => {
        function node(X, Y, label, color, scale = 1) {
          c.save();
          c.translate(X, Y);
          c.scale(scale, scale);
          box(0, -52, 252, 104, color, 14);
          text(label, 126, 0, 45, k, "center");
          box((X === 149 ? 252 : 0) - 9, -9, 18, 18, a, 9);
          c.restore();
        }
        node(149, 686 + i * 266, ["轻点", "长按"][i], w);
        node(x, y, ["播放", "录制"][i], t >= fix ? a : w, fit);
      });
      if (t < fix) box(559, 802, 34, 34, a, 17);
    }
    function code() {
      const change = ramp(editor - 0.24, 0.29);
      c.save();
      c.translate(576, 768 - 420 * change);
      c.scale(1 - change * 0.4, 1 - change * 0.4);
      c.translate(-576, -768);
      c.globalAlpha *= 1 - change;
      number(true);
      c.restore();
      s.enter(t, editor - 0.1, editorPanel);
    }
    function editorPanel() {
      box(286, 297, 132, 92, a);
      text("AI", 352, 347, 70, k, "center");
      text("写代码", 444, 348, 82);
      s.codeCard(74, 431, 1004, lines, (t - typing) / interval);
      guide(74, 431, 1004, 714);
    }
    function prompt() {
      badge("提示词", 92, 384);
      s.promptCard(
        92,
        500,
        968,
        [
          "把一段八秒的录音",
          "变成一张水湖蓝的声纹卡。",
          "轻点播放，长按录制。",
          "保留声音的起伏。",
        ],
        { title: "声纹卡描述", selection: state.selection("prompt"), copied: t >= copy },
      );
      guide(92, 500, 968, 594);
    }
    function ending() {
      brand(646);
      box(231, 834, 692, 133, t >= finish ? k : a);
      text(
        t >= finish ? "已创建" : "开始制作",
        278,
        902,
        57,
        t >= finish ? w : k,
      );
      arrow(736, 899, 131, t >= finish ? a : k);
    }
    s.scenes(state, {
      title, application, synthesis,
      debugging, code, prompt, ending,
    });
  },
});
