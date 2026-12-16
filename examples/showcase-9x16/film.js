// A concept exhibition made from Oil UI's own art-landing and intro plates.
(() => {
  const { timeline, mount, studio, velocityCurve } = OilVideo;
  const facts = {
    brand: "Plein Air", title: "水边", subtitle: "By the Pond", enter: "进入画展",
    prompt: "做一个线上画展", source: "Oil UI", concept: "Oil UI · 概念演示",
    theme: "主题色", label: "画布", publish: "导出", saved: "已导出", count: "3 幅作品",
    works: ["池畔", "日光"], indices: ["02   /   03", "03   /   03"],
  };
  const load = src => Object.assign(new Image(), { src });
  const art = { logo: load("assets/oil-logo.png"), dusk: load("assets/vessel-dusk-oil.webp"),
    sunlight: load("assets/pond-sunlight-r2.webp"),
    aerial: load("assets/oil-aerial.webp") };
  const blue = "#2657FF", coral = "#FF5A36";
  // All edits, gestures and exposure windows share the same frame clock.
  const fps = 60, span = (a, b) => [a / fps, b / fps];
  const T = {
    duration: 14, enter: span(39, 63), guideIn: span(3, 17), guideOut: span(61, 78),
    prompt: 96 / fps, cards: span(96, 132), field: span(119, 133), send: 2.46, press: .18,
    type: 165 / fps, snap: .42, edit: 228 / fps, palette: span(228, 259),
    grab: 4.6, land: 6.1, release: span(366, 379), paint: span(366, 389), target: span(302, 316),
    isolate: span(276, 314), restore: span(366, 391), titleOut: span(273, 282), titleIn: span(385, 396),
    proof: 432 / fps, publishIn: span(432, 466), stagger: 5 / fps, publish: 8.15,
    device: 516 / fps, pull: span(519, 569), receipt: span(566, 586),
    exhibit: 630 / fps, caption: span(630, 654), nextOut: span(660, 671), next: span(666, 707),
    nextIn: span(700, 711), cover: 736 / fps, exit: span(736, 794),
    sheet: [0, .44, 1.42, 2.31, 3.24, 4.4, 5.35, 5.91, 6.65, 7.95, 8.84, 9.97,
      10.84, 11.97, 12.94, 13.6],
  };
  const tl = timeline(T.duration, 1080, 1920);
  tl.loop = true;
  tl.masterGain = .34;
  const { draw: paint, targets } = studio(tl, T, { art, facts, blue, coral });
  const { hit, swatch, pivot, publish } = targets;
  tl.beat(0, "breath");
  for (const [at, beat, fromAnchor, toAnchor, intent] of [
    [T.prompt, "burst", "cover", "sample/2", "从画展封面切到三幅原作"],
    [T.type, "hold", "prompt", "wordmark", "发送后停在纯白字标"],
    [T.edit, "burst", "wordmark", "canvas", "将视线交给主题色和画展入口"],
    [T.proof, "burst", "canvas", "toolbar", "换色完成，直接给出导出操作"],
    [T.device, "breath", "toolbar", "phone", "从画布进入设备预览"],
    [T.exhibit, "burst", "phone", "exhibition", "进入全幅作品"],
    [T.cover, "hold", "next", "cover", "将成品留在白棚中"],
  ]) {
    tl.beat(at, beat);
    tl.bridge({ id: "cut/" + toAnchor, kind: "cut", atFrame: Math.round(at * fps),
      fromAnchor, toAnchor, intent, shutterIsolation: true });
  }
  tl.beat(T.grab, "breath").beat(T.next[0], "burst");
  const grip = position => ({ x: position.x + swatch.anchor.x, y: position.y + swatch.anchor.y });
  const silent = { sound: false, bump: false, ring: false };
  tl.cursor([{ t: T.prompt, x: 732, y: 1110 }, { t: 2.15, x: 732, y: 1110 }])
    .click(T.send, hit.x, hit.y, silent)
    .cursor([{ t: 2.52, ...hit }, { t: 3.86, x: 572, y: 534 }, { t: 4.37, ...grip(swatch.from) }])
    .hideCursor(2.68, 3.86)
    .drag("coral", { ...swatch, start: T.grab, end: T.land, contacts: false, gain: .68, rotation: 0,
      curve: u => velocityCurve((u - .15) / .7), control: { x: 740, y: 895 } })
    .cursor([{ t: 6.39, ...grip(swatch.to) }, { t: 7.55, x: 542, y: 756 },
      { t: 7.69, x: 542, y: 756 }])
    .hideCursor(6.38, 7.55)
    .click(T.publish, publish.x, publish.y, silent)
    .hideCursor(8.56, T.duration);
  for (const [id, at, start, end, subject] of [
    ["aerial", 51 / fps, ...T.enter, () => ({ x: 712, y: 1363 })],
    ["coral", (T.grab + T.land) / 2, T.grab, T.land, t => {
      const d = tl.at(t).drag("coral");
      return { x: d.x + 48, y: d.y + 48 };
    }],
    ["speaker", 544 / fps, ...T.pull, () => ({ x: 540, y: 434.63 })],
  ]) {
    tl.trackCut({ at }, subject);
    tl.bridge(id, at, { key: id, peakKey: id, pre: (at - start) * fps, post: (end - at) * fps });
  }
  for (const span of [T.cards, T.field, T.palette, T.publishIn, T.caption, T.next, T.exit]) tl.blur(...span);
  tl.blur(T.type, T.type + T.snap)
    .sound("sheet", T.prompt, { freq: 360, gain: .55, duration: .32 })
    .cue("click-button-soft", "prompt/send", T.send, { point: hit, gainDb: -15, lowpass: 2350 })
    .cue("whoosh-fast-soft", "editor/in", T.edit, { meets: "move-peak", gainDb: -18, lowpass: 2200 })
    .cue("click-mouse-medium", "coral/grab", T.grab, { point: pivot, gainDb: -15, lowpass: 1100 })
    .cue("zip-out-soft", "coral/release", T.land, { meets: "release", point: swatch.to, gainDb: -16, lowpass: 2200 })
    .cue("click-button-soft", "coral/drop", T.land, { layerOf: "coral/release", point: swatch.to, gainDb: -21, lowpass: 2200 })
    .cue("click-mouse-medium", "export/press", T.publish, { point: publish, gainDb: -13, lowpass: 1100 })
    .cue("whoosh-fast-soft", "export/pull", tl.projectedPeak(T.pull, { x: 540, y: 434.63 }),
      { meets: "move-peak", gainDb: -17, lowpass: 2200 })
    .cue("shimmer-short-soft", "export/saved", T.receipt[0], { gainDb: -23, lowpass: 2400 })
    .sound("sheet", T.exhibit, { freq: 360, gain: .48, duration: .3 });
  window.sheetTimes = T.sheet;
  mount({ tl, ratio: "9:16", fps, accent: blue, assets: Object.values(art),
    bgm: { preset: "clean-pluck", bpm: 114, energy: .47, duck: true }, draw: paint });
  window.assetsReady.then(() => draw(0));
})();
