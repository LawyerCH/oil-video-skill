// Positions are authored in portrait design space, including cursor hotspots.
const { timeline, mount, clamp, smoothstep, springStep, lerp } = OilVideo;
const tl = timeline(20);
tl.masterGain = 0.27; // Leave room for narration after peak normalization.
const focus = (t, x, y, zoom, roll, pitch, yaw) =>
  tl.focus(t, { x, y, zoom, roll, pitch, yaw });
const app = 2.4,
  flow = 5.2,
  debug = 8,
  coding = 10.8,
  promptStart = 14.2,
  wash = 17.4,
  covered = 18.1,
  reveal = 18.34,
  revealed = 18.73;
const editor = coding + 0.82,
  grab = flow + 1.28,
  release = grab + 1.06,
  select = promptStart + 0.45,
  selected = select + 0.97;
const run = 3.35,
  fix = 9.35,
  copy = 16.22,
  finish = 19.43;
const ready = run + 1.01;
focus(0, 576, 768, 1.18, -6, 8, -10);
focus(0.22, 576, 768, 1, -2, 2, 2);
focus(1.35, 576, 768, 1.22, 5, -9, 14);
focus(app, 409, 825, 1.32, -7, 12, -18);
focus(3.63, 576, 750, 1, 3, 3, 6);
focus(flow, 576, 747, 1, -3, -5, -7);
focus(grab - 0.02, 751, 819, 1.23, 8, -11, 17);
focus(debug, 576, 750, 1, -4, 7, -8);
focus(fix, 576, 744, 1.03, -1, 1, 2);
focus(coding, 576, 768, 1.16, 4, 7, 10);
focus(editor, 576, 743, 1, -3, 5, -8);
focus(13.06, 510, 860, 1.18, 5, -10, 12);
focus(promptStart, 576, 751, 1, 3, 5, 6);
focus(15.74, 808, 690, 1.68, -5, 10, -12);
focus(wash, 576, 768, 1, 0, 0, 0);
focus(revealed, 576, 768, 1, -4, 2, -4);
const point = (t, x, y) => ({ t, x, y });
tl.cursor([
  point(0.25, 1010, 1270),
  point(1.03, 896, 849),
  point(1.48, 888, 845),
  point(2.1, 775, 800),
  point(2.57, 740, 842),
  point(3.18, 384, 985),
  point(3.86, 381, 986),
  point(4.92, 791, 866),
  point(5.56, 274, 712),
  point(6.21, 523, 859),
  point(7.89, 811, 832),
  point(8.41, 414, 683),
  point(9.16, 575, 819),
  point(10.33, 791, 686),
  point(10.79, 1240, 1285),
  point(14.25, 1130, 1260),
  point(select, 165, 659),
  point(selected, 810, 919),
  point(16.65, 992, 667),
  point(17.51, 777, 873),
  point(18.6, 950, 1164),
  point(19.26, 792, 905),
])
  .click(1.36, 896, 849)
  .click(2.05, 775, 800)
  .click(run, 384, 985)
  .drag(grab, release, { x: 737, y: 874 }, { x: 877, y: 743 })
  .click(fix, 575, 819)
  .click(copy, 986, 589)
  .wash(wash, covered)
  .click(finish, 792, 905)
  .sound("key", 0.24)
  .sound("key", 0.37)
  .sound("sheet", reveal)
  .sound("sheet", app)
  .sound("tone", ready + 0.18)
  .sound("sheet", flow)
  .sound("sheet", debug)
  .sound("tone", fix + 0.12, { freq: 940 })
  .sound("sheet", editor)
  .sound("sheet", promptStart)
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
lines.forEach((_, i) => {
  for (let j = 0; j < 3; j++)
    tl.sound("key", typing + i * interval + j * 0.078, {
      pan: i * 0.12 - 0.4,
      freq: 670 + ((i * 7 + j * 3) % 11) * 49,
      gain: 0.64,
    });
});
window.sheetTimes = [
  1.06, 2.14, 3.44, 4.96, 6.29, 7.25, 8.93, 10.18, 11.34, 12.77, 13.94, 15.57,
  16.54, 17.78, 18.32, 19.52,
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
    if (t < 1.47) {
      const gap = 230 * (1 - pop(0));
      c.save();
      c.beginPath();
      c.rect(200, 650, 190 + 620 * ramp(0.2, 0.39), 230);
      c.clip();
      brand(768);
      c.restore();
      guide(204 - gap, 672 - gap, 744 + 2 * gap, 192 + 2 * gap);
    } else if (t < app) number(false);
    else if (t < flow) {
      frame("声纹工坊   /   新建作品", false);
      if (t > run + 0.35) {
        text("0", 458, 260, 106);
        arrow(536, 260, 116, a);
        box(695, 201, 86, 115, a);
        text("1", 738, 262, 99, k, "center");
      }
      box(128, 540, 443, 548, k + "09", 14);
      text("生成声纹卡", 169, 606, 51);
      ["导入录音", "提取频谱", "绘制波形"].forEach((str, i) => {
        const y = 712 + i * 78;
        box(176, y - 19, 38, 38, a, 5);
        check(195, y);
        text(str, 222, y, 36);
      });
      box(167, 929, 360, 101, a, 15);
      text(
        t < run ? "运行应用" : t < ready ? "生成中…" : "✓ 已生成",
        347,
        982,
        43,
        k,
        "center",
      );
      const u = ramp(run, ready - run);
      if (t < ready) s.progressGrid(643, 849, 338, u, 15, 3);
      if (t < ready) {
        logo(750, 688, 109, k + "36");
        text("等待预览", 810, 794, 31, k + "66", "center");
      } else {
        c.save();
        c.translate(805, 800);
        c.scale(pop(ready), pop(ready));
        card(-156, -215);
        c.restore();
      }
    } else if (t < debug) {
      frame("音轨合成器");
      badge("多轨合成", 92, 300);
      s.flowNodes(
        167,
        668,
        484,
        ["人声", "环境音", "节拍器"],
        (t - 5.25) * 3.6,
      );
      const u = ramp(grab, release - grab);
      const grip = tl.at(Math.min(release, Math.max(grab, t))).cursor;
      const settle = 1 - pop(release);
      const lift = 6 * Math.sin(Math.PI * u);
      for (let i = 2; i >= 0; i--) {
        c.save();
        c.translate(
          802 + i * 13 + (i ? 0 : (grip.x - 737) * settle),
          817 - i * 11 + (i ? 0 : (grip.y - 874) * settle),
        );
        c.rotate(((i * 4 - 3 + (i ? 0 : lift)) * Math.PI) / 180);
        if (i) {
          box(-156, -215, 312, 430, i === 2 ? "#008fbb" : "#00aada", 15);
        } else {
          card(-156, -215, ramp(5.76, 0.67));
          box(
            -156,
            -215,
            312,
            430,
            "rgba(18,20,22," + 0.67 * (1 - u) + ")",
            15,
          );
        }
        c.restore();
      }
      if (t > grab) badge("拖动试听", 714, 1180, 48);
    } else if (t < coding) {
      frame("交互调试");
      badge(t < fix ? "连线错误" : "已修复", 92, 301);
      const u = pop(fix);
      for (let i = 0; i < 2; i++) {
        const y = 686 + i * 266,
          Y = lerp(1638 - y, y, u);
        c.strokeStyle = i || t >= fix ? a : w;
        c.lineWidth = 5;
        c.beginPath();
        c.moveTo(401, y);
        c.bezierCurveTo(552, y, 600, Y, 751, Y);
        c.stroke();
        for (const x of [149, 751]) {
          box(x, y - 52, 252, 104, x > 500 && t >= fix ? a : w, 14);
          text(
            (x < 500 ? ["轻点", "长按"] : ["播放", "录制"])[i],
            x + 126,
            y,
            45,
            k,
            "center",
          );
          box((x < 500 ? 401 : 751) - 9, y - 9, 18, 18, a, 9);
        }
      }
      if (t < fix) box(559, 802, 34, 34, a, 17);
    } else if (t < editor) number(true);
    else if (t < promptStart) {
      box(286, 297, 132, 92, a);
      text("AI", 352, 347, 70, k, "center");
      text("写代码", 444, 348, 82);
      s.codeCard(74, 431, 1004, lines, (t - typing) / interval);
      guide(74, 431, 1004, 714);
    } else if (t < covered) {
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
        4 * clamp((t - select) / (selected - select)),
        t >= copy,
      );
      guide(92, 500, 968, 594);
    } else if (t < reveal) {
      state.washes = [];
      box(-160, -160, 1472, 1856, a);
      logo(480, 768, 192 * pop(covered - 0.025));
    } else {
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
    if (t >= reveal && t < revealed) {
      const u = ramp(reveal, revealed - reveal);
      s.pixelWash(1 - u, 1152, 1536);
      if (u < 0.5) logo(480 + 96 * u * 2, 768, 192 * (1 - 2 * u));
    }
    if ((t > coding - 0.02 && t < promptStart) || (t >= wash && t < revealed))
      state.hideCursor = true;
  },
});
