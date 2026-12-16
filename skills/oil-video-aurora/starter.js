const duration = Math.ceil(Math.max(...cues.map(c => c.end)) * 60) / 60;
OilVideo.mount({
  ratio, manual: true, colors: [accent, "#806CFE", "#FFAC63"],
  bgm: "aurora-pulse", bloom: { strength: .13, threshold: .58 },
  scenes: [{
    duration, still: true,
    sounds: cues.map(({ start }, i) => [start, "tone", { freq: [220, 330, 440][i % 3] }]),
    draw(s, t) {
      s.points({ shape: "ribbon", x: s.w / 2, y: .62 * s.h,
        phase: .47 * t, radius: .35 * s.d, density: 42, bleed: true });
      const cue = cues.find(c => t >= c.start && t < c.end);
      if (cue) s.kineticText({ key: "caption", text: cue.label, y: .33 * s.h,
        size: .115 * s.d, w: .84 * s.w, progress: OilVideo.ease.snap((t - cue.start) / .36) });
    },
  }],
});
