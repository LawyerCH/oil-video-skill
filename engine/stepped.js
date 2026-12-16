(() => {
  function onN(frameIndex, startFrame, step) {
    if (![frameIndex, startFrame, step].every(Number.isSafeInteger) || step < 1)
      throw RangeError("expected integer frames and positive step");
    return startFrame + Math.floor((frameIndex - startFrame) / step) * step;
  }

  function stepScale(t, baseScale, steps) {
    return steps.reduce((value, [at, scale]) => t >= at ? scale : value, baseScale);
  }
  Object.assign(globalThis.OilVideo ??= {}, { onN, stepScale });
})();
