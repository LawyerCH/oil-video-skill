(() => {
  const O = (globalThis.OilVideo ??= {});
  O.sfx = (id, opts = {}) => {
    const e = { source: "kit", x: 0.5, gainDb: 0, ...opts, id };
    const position = (x) => Number.isFinite(x) && x >= 0 && x <= 1;
    if (
      !/^[a-z0-9-]+$/.test(id) ||
      typeof e.key !== "string" ||
      !e.key.trim() ||
      (e.at == null) === (e.atFrame == null) ||
      !Number.isFinite(e.at ?? e.atFrame) ||
      (e.atFrame != null && !Number.isInteger(e.atFrame)) ||
      !position(e.x) ||
      !Number.isFinite(e.gainDb) ||
      (e.duration != null &&
        !(Number.isFinite(e.duration) && e.duration > 0)) ||
      !["kit", "synth", "auto"].includes(e.source) ||
      (e.source === "auto" && !e.fallback) ||
      e.xTrack?.some(
        ([t, x], i, a) =>
          !position(x) || !Number.isFinite(t) || (i && t <= a[i - 1][0]),
      )
    )
      throw Error("invalid sfx event " + id);
    return Object.freeze(e);
  };
})();
