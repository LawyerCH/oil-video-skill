// An illustrative mobile redesign of the gallery's TerraBrew subscription page.
(() => {
  const { timeline, mount, studio } = OilVideo;
  const facts = {
    headline: ["好咖啡，", "按周送达"], prompt: "重做这个页面", brand: "TerraBrew",
    source: "Oil UI", context: "概念演示", result: "一句话，重做界面",
    apply: "应用规范", drag: "拖动换色", action: "开启订阅", publish: "导出", saved: "已导出",
    pain: [{ text: "重点在哪？", weight: 1.16, color: "#0A0C10" },
      { text: "看着像模板", weight: .92, color: "#8A9099" }],
  };
  const sources = { logo: "assets/oil-logo.png", desktop: "assets/terrabrew.webp",
    hero: [0, 0, 1600, 900], detail: [768, 144, 832, 468], right: 1600, top: 112 };
  // All event times in seconds. Negative offsets belong to the end of the previous cycle.
  const T = {
    duration: 14, fps: 60, send: .34, rebuild: .9, trayBeat: 3.8, pickup: 4.2, grab: 4.55,
    dragBeat: 4.7, land: 6.3, exportBeat: 7.6, output: 7.95, publish: 8.14, finish: 8.6,
    exit: 10.35, wash: 10.45, accent: 10.65, lockup: 11.05, reset: 12.5, return: 13.1,
    bubbles: { pop: -.29, hold: .39, drop: .33 }, press: .09, advance: .13, blend: .30,
    rebuildBridge: [38 / 60, 78 / 60], pickupBridge: [232 / 60, 272 / 60],
    exportBridge: [456 / 60, 493 / 60], bezel: [507 / 60, 534 / 60], accessories: [520 / 60, 538 / 60],
    brandOut: [740 / 60, 12.5], handles: [-25 / 60, -15 / 60], enabled: [62 / 60, 73 / 60],
    swapHint: [142 / 60, 154 / 60], dropHint: [5.02, 5.18], returnHint: [7.06, 7.18],
    bubbleExit: [30 / 60, 42 / 60], glide: .34, move: .16, sent: .57, trayReady: 3.94,
    clear: [.65, 3.92], afterDrop: 6.64, aim: 7.56, hide: [8.53, 12.99], resume: 13.04,
    select: [789 / 60, 818 / 60], home: 13.91, slide: .5, sheen: [1.01, 1.32], receive: 9.41,
    approach: [.16, .48], widen: [1.3, 2.9], frameButton: [6.15, 6.68], overview: [7.01, 7.49],
    followEnd: 7.5, pullBack: [8.61, 9.54], returnPose: [13.08, 13.84],
    phone: [8.61, 9.55], reveal: [1.03, 2.28], paintEnd: 6.92, trayIn: [2.35, 2.8],
    trayOut: [5.22, 5.48], swatchFade: .18, titleOut: [5.44, 5.61], titleIn: [7.3, 7.46],
    expand: [5.61, 5.95], shrink: [7.05, 7.3], typeIn: [-1, -.86],
    typeOut: [10.29, 10.44], oldOut: [.91, 1.12], clearEditor: [8.46, 8.63],
    firstHeader: [.12, .21], headerOut: [5.17, 5.36], headerIn: [7.18, 7.36],
    grow: [.73, 1.16], raise: [.72, 1.04], exportOut: [2.18, 2.36], exportIn: [7.18, 7.34],
    desktopOut: [10.43, 10.61], ctaOut: [4, 4.23], ctaIn: [4.99, 5.17],
    actionIn: [1.43, 1.61], headlineIn: [1.59, 1.91], menuOut: [5.22, 5.32],
    menuExit: [7.60, 7.76], promptOut: [.48, .61], inkOut: [-.34, -.17], receipt: 9.31,
    sheet: [0, .39, 1.57, 2.95, 4.4, 5.11, 5.89, 6.55, 7.41, 8.21, 9.02, 10,
      10.74, 11.92, 12.81, 13.45],
  };
  const load = src => Object.assign(new Image(), { src });
  const logo = load(sources.logo), site = load(sources.desktop);
  const blue = "#2447FF", coral = "#FF5A36";
  const tl = timeline(T.duration, 1080, 1920);
  tl.loop = true;
  tl.masterGain = .34;
  const beats = [[0, "burst"], [T.rebuild, "breath"], [T.trayBeat, "burst"], [T.dragBeat, "breath"],
    [T.exportBeat, "burst"], [T.finish, "breath"], [T.exit, "burst", T.accent], [T.lockup, "hold"],
    [T.reset, "burst"], [T.return, "breath"]];
  for (const [at, kind, accent] of beats) tl.beat(at, kind, accent);
  const { draw: paint, targets } = studio(tl, T, { logo, site, sources, facts, blue, coral });
  const { home, hit, swatch, field, publish, pivot, page } = targets;
  tl.cursor([{ t: 0, ...home }, { t: T.move, ...home }])
    .click(T.send, hit.x, hit.y, { sound: false, bump: false })
    .cursor([{ t: T.sent, ...hit }, { t: T.trayReady, x: 776, y: 211 }])
    .hideCursor(...T.clear)
    .drag("coral", { start: T.grab, end: T.land, ...swatch, contacts: false, rotation: -.12, inertia: true,
      control: { x: 934, y: 423 }, curve: OilVideo.bezier(.39, .01, .57, .94) })
    .cursor([{ t: T.afterDrop, x: swatch.to.x + swatch.anchor.x, y: swatch.to.y + swatch.anchor.y },
      { t: T.aim, x: 615, y: 708 }])
    .click(T.publish, publish.x, publish.y, { sound: false, ring: false, bump: false })
    .hideCursor(...T.hide)
    .cursor([{ t: T.resume, x: 254 + field.dx, y: 1307 + field.dy },
      { t: T.home, ...home }, { t: T.duration, ...home }])
    .selectText("prompt", { start: T.select[0], end: T.select[1], ease: .86 })
    .sound("slide", T.select[0], { duration: T.slide, pan: -.17, endPan: .1, gain: .6 })
    .sound("sheen", T.sheen[0], { duration: T.sheen[1], pan: -.21, endPan: .21, gain: .65 })
    .sound("sheen", T.land, { duration: T.paintEnd - T.land, pan: -.15, endPan: .19, gain: .6 })
    .wash(T.wash, T.lockup, { color: blue, sound: "sheet", swap: true, voice: { freq: 360, gain: .68 } })
    .wash(T.reset, T.return, { color: blue, reverse: true, sound: "sheet", swap: true, voice: { freq: 360, gain: .68 } });
  for (const [id, at, span, point] of [
    ["page", T.rebuild, T.rebuildBridge, page], ["coral", T.pickup, T.pickupBridge, pivot],
    ["export", T.output, T.exportBridge, publish],
  ]) {
    tl.trackCut({ at }, () => point);
    tl.bridge(id, at, { key: id, peakKey: id, pre: (at - span[0]) * T.fps, post: (span[1] - at) * T.fps });
    if (id !== "export") tl.sound("glide", at - T.glide / 2, { duration: T.glide, gain: .58, point });
  }
  const pushPeak = tl.projectedPeak(T.exportBridge, publish, T.fps);
  tl.bridge("phone", T.phone[0], { key: "page", pre: 10, post: 18 })
    .bridge("blue", T.accent, { kind: "whip", pre: 12, post: 24 })
    .bridge("return", T.reset, { kind: "whip", pre: 10, post: 36 })
    .bridge("select", T.select[1], { key: "prompt", pre: 28, post: 8 })
    .cue("click-button-soft", "prompt/send", T.send, { point: hit, gainDb: -15, lowpass: 2350 })
    .cue("click-mouse-medium", "coral/grab", T.grab, { point: pivot, gainDb: -16, lowpass: 1100 })
    .cue("zip-out-soft", "coral/release", T.land, { meets: "release", point: swatch.to, gainDb: -16, lowpass: 2200 })
    .cue("click-button-soft", "coral/drop", T.land, { layerOf: "coral/release", point: swatch.to, gainDb: -21, lowpass: 2200 })
    .cue("whoosh-fast-soft", "export/push", pushPeak, { meets: "move-peak", point: publish, gainDb: -15, lowpass: 2300 })
    .cue("click-mouse-medium", "export/press", T.publish, { point: publish, gainDb: -14, lowpass: 1100 })
    .cue("shimmer-short-soft", "export/saved", T.receive, { gainDb: -23, lowpass: 2400 });
  window.sheetTimes = T.sheet;
  mount({ tl, ratio: "9:16", fps: T.fps, accent: blue, assets: [logo, site],
    bgm: { preset: "clean-pluck", bpm: 114, energy: .47, duck: true },
    draw: paint,
  });
  window.assetsReady.then(() => draw(0));
})();
