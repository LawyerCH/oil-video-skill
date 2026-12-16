(() => {
  // Source-space crop for an undistorted image covering a destination box.
  // Anchors run from the left/top (0) to the right/bottom (1).
  function coverCrop(asset, width, height, anchorX = .5, anchorY = .5) {
    const { naturalWidth: w, naturalHeight: h } = asset;
    if (![w, h, width, height].every(v => Number.isFinite(v) && v > 0) ||
      ![anchorX, anchorY].every(v => v >= 0 && v <= 1 && Number.isFinite(v)))
      throw RangeError("invalid cover crop");
    const scale = Math.max(width / w, height / h);
    const cw = width / scale, ch = height / scale;
    return [(w - cw) * anchorX, (h - ch) * anchorY, cw, ch];
  }
  OilVideo.coverCrop = coverCrop;
})();
