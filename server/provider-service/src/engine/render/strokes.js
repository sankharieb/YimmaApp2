const { safeArr, toStr } = require("../../helpers");
const { clamp, lerp } = require("./math");

function normalizeStrokePoints(pathPoints) {
  return safeArr(pathPoints)
    .map((pair) =>
      Array.isArray(pair) && pair.length >= 2
        ? [Number(pair[0] || 0), Number(pair[1] || 0)]
        : null
    )
    .filter(Boolean);
}

function getBounds(points) {
  const list = safeArr(points);
  if (!list.length) {
    return { minX: 0.08, minY: 0.08, maxX: 0.92, maxY: 0.92 };
  }
  const xs = list.map((p) => p[0]);
  const ys = list.map((p) => p[1]);
  return {
    minX: Math.min(...xs),
    minY: Math.min(...ys),
    maxX: Math.max(...xs),
    maxY: Math.max(...ys),
  };
}

function buildSvgPath(points) {
  const list = safeArr(points);
  if (list.length < 2) return "";
  return list
    .map((point, index) => `${index === 0 ? "M" : "L"} ${point[0].toFixed(2)} ${point[1].toFixed(2)}`)
    .join(" ");
}

function buildChildStrokeVisuals(strokes) {
  return safeArr(strokes)
    .map((stroke) => {
      const normalized = normalizeStrokePoints(stroke && (stroke.path || stroke.points));
      if (normalized.length < 2) return null;
      return {
        color: toStr(stroke && stroke.color, "#2563eb") || "#2563eb",
        width: clamp(Number(stroke && stroke.width) || 6, 4, 18),
        points: normalized,
      };
    })
    .filter(Boolean);
}

function strokeSpan(points) {
  const bounds = getBounds(points);
  return {
    width: Math.max(0, bounds.maxX - bounds.minX),
    height: Math.max(0, bounds.maxY - bounds.minY),
    bounds,
  };
}

function trimStrokeToRainbowArch(points) {
  const list = safeArr(points);
  if (list.length < 3) return list;
  const { width, height } = strokeSpan(list);
  if (height <= 0.01 || width <= 0.04) return list;
  const minY = Math.min(...list.map((point) => point[1]));
  const archDrop = Math.min(height * 0.22, Math.max(width * 0.11, 0.04));
  const threshold = minY + archDrop;
  const peakIndex = list.findIndex((point) => point[1] === minY);
  if (peakIndex <= 0 || peakIndex >= list.length - 1) return list;

  let start = peakIndex;
  while (start > 0 && list[start - 1][1] <= threshold) start -= 1;
  let end = peakIndex;
  while (end < list.length - 1 && list[end + 1][1] <= threshold) end += 1;

  const withCrossing = [];
  if (start > 0) {
    const from = list[start - 1];
    const to = list[start];
    const dy = to[1] - from[1];
    const t = Math.abs(dy) > 0.0001 ? clamp((threshold - from[1]) / dy, 0, 1) : 1;
    withCrossing.push([lerp(from[0], to[0], t), threshold]);
  }
  withCrossing.push(...list.slice(start, end + 1));
  if (end < list.length - 1) {
    const from = list[end];
    const to = list[end + 1];
    const dy = to[1] - from[1];
    const t = Math.abs(dy) > 0.0001 ? clamp((threshold - from[1]) / dy, 0, 1) : 0;
    withCrossing.push([lerp(from[0], to[0], t), threshold]);
  }
  const trimmed = withCrossing;
  const trimmedSpan = strokeSpan(trimmed);
  if (trimmed.length >= 3 && trimmedSpan.width >= width * 0.38) {
    return trimmed;
  }
  return list;
}

function isLikelyRainbowArch(points) {
  const list = safeArr(points);
  if (list.length < 3) return false;
  const { width, height } = strokeSpan(list);
  if (width < 0.08) return false;
  if (height < 0.04) return false;
  if (width < height * 0.9) return false;
  const ys = list.map((point) => point[1]);
  const minY = Math.min(...ys);
  const peakIndex = ys.indexOf(minY);
  const left = list.slice(0, peakIndex + 1);
  const right = list.slice(peakIndex);
  if (peakIndex <= 0 || peakIndex >= list.length - 1) return false;
  const leftDescending = left.every((point, index) => index === 0 || point[1] <= left[index - 1][1] + 0.03);
  const rightAscending = right.every((point, index) => index === 0 || point[1] >= right[index - 1][1] - 0.03);
  return leftDescending && rightAscending;
}

function buildVisibleHeroStrokeVisuals(strokeVisuals, options = {}) {
  const trimMode = options.trimMode || "none";
  return safeArr(strokeVisuals)
    .map((stroke) => {
      const trimmedPoints = trimMode === "arch" ? trimStrokeToRainbowArch(stroke.points) : stroke.points;
      const trimmedSpan = strokeSpan(trimmedPoints);
      return {
        ...stroke,
        points:
          trimMode === "arch" && trimmedPoints.length >= 3 && trimmedSpan.width >= 0.1
            ? trimmedPoints
            : stroke.points,
      };
    })
    .filter((stroke) => safeArr(stroke.points).length >= 2);
}

function selectGuideStrokes(strokeVisuals, options = {}) {
  const trimMode = options.trimMode || "arch";
  const normalized = strokeVisuals
    .map((stroke) => {
      const trimmedPoints = trimMode === "arch" ? trimStrokeToRainbowArch(stroke.points) : stroke.points;
      const trimmedSpan = strokeSpan(trimmedPoints);
      return {
        ...stroke,
        points: trimmedPoints,
        _spanWidth: trimmedSpan.width,
        _archLike: trimMode === "arch" ? isLikelyRainbowArch(trimmedPoints) : false,
      };
    })
    .filter((stroke) => stroke.points.length >= 2);

  const candidates =
    trimMode === "arch"
      ? normalized.filter((stroke) => stroke._archLike || stroke._spanWidth >= 0.12)
      : normalized;

  const chosen = (candidates.length ? candidates : normalized)
    .slice(0, Math.min(6, candidates.length ? candidates.length : normalized.length))
    .map(({ _spanWidth, _archLike, ...stroke }) => stroke);

  return chosen.length ? chosen : strokeVisuals;
}

function defaultAnchorYRatio(anchorMode, heroRegion) {
  if (typeof heroRegion.anchorY === "number") {
    return heroRegion.anchorY;
  }
  switch (anchorMode) {
    case "ground":
      return 0.72;
    case "homeyard":
      return 0.74;
    case "social":
      return 0.68;
    case "road":
      return 0.78;
    case "air":
      return 0.28;
    default:
      return null;
  }
}

function resolveDesiredTop({
  anchorMode,
  heroRegion,
  guideBounds,
  height,
  topPad,
  bottomPad,
  desiredHeight,
}) {
  const verticalShiftPx = height * (heroRegion.verticalShift || 0);
  const groundedModes = new Set(["ground", "homeyard", "social", "road"]);
  if (groundedModes.has(anchorMode)) {
    const anchorYRatio = clamp(
      Number(defaultAnchorYRatio(anchorMode, heroRegion) || (bottomPad / height)),
      0.05,
      0.95
    );
    const desiredBottom = clamp(
      height * anchorYRatio + verticalShiftPx,
      topPad + desiredHeight,
      bottomPad
    );
    return desiredBottom - desiredHeight;
  }
  if (anchorMode === "air") {
    const anchorYRatio = clamp(
      Number(defaultAnchorYRatio(anchorMode, heroRegion) || ((topPad + bottomPad) / 2 / height)),
      0.05,
      0.95
    );
    const desiredCenter = clamp(
      height * anchorYRatio + verticalShiftPx,
      topPad + desiredHeight / 2,
      bottomPad - desiredHeight / 2
    );
    return desiredCenter - desiredHeight / 2;
  }
  return clamp(
    guideBounds.minY * height + height * (heroRegion.verticalShift || 0.02),
    topPad,
    bottomPad - desiredHeight
  );
}

function buildHeroGeometry(heroStrokeVisuals, guideStrokeVisuals, width, height, options = {}) {
  const heroPoints = heroStrokeVisuals.flatMap((stroke) => stroke.points);
  const guidePoints = (guideStrokeVisuals.length ? guideStrokeVisuals : heroStrokeVisuals).flatMap(
    (stroke) => stroke.points
  );
  const heroBounds = getBounds(heroPoints);
  const guideBounds = getBounds(guidePoints);
  const sourceWidthPx = Math.max(1, (guideBounds.maxX - guideBounds.minX) * width);
  const sourceHeightPx = Math.max(1, (guideBounds.maxY - guideBounds.minY) * height);
  const sourceCenterXPx = (guideBounds.minX + guideBounds.maxX) * 0.5 * width;
  const heroRegion = options.heroRegion || {};
  const leftPad = width * (heroRegion.left ?? 0.08);
  const rightPad = width * (heroRegion.right ?? 0.92);
  const topPad = height * (heroRegion.top ?? 0.08);
  const bottomPad = height * (heroRegion.bottom ?? 0.44);
  const anchorMode = String(heroRegion.anchorMode || options.heroAnchorMode || "sky").trim().toLowerCase();
  const targetBoxWidth = Math.max(1, rightPad - leftPad);
  const targetBoxHeight = Math.max(1, bottomPad - topPad);
  const desiredWidth = clamp(sourceWidthPx * (heroRegion.scaleX || 0.98), targetBoxWidth * 0.45, targetBoxWidth);
  const desiredHeight = clamp(sourceHeightPx * (heroRegion.scaleY || 1.02), targetBoxHeight * 0.35, targetBoxHeight);
  const desiredLeft = clamp(sourceCenterXPx - desiredWidth / 2, leftPad, rightPad - desiredWidth);
  const desiredTop = resolveDesiredTop({
    anchorMode,
    heroRegion,
    guideBounds,
    height,
    topPad,
    bottomPad,
    desiredHeight,
  });
  const scale = Math.min(desiredWidth / sourceWidthPx, desiredHeight / sourceHeightPx);
  const translateX = desiredLeft + (desiredWidth - sourceWidthPx * scale) / 2 - guideBounds.minX * width * scale;
  const translateY = desiredTop + (desiredHeight - sourceHeightPx * scale) / 2 - guideBounds.minY * height * scale;
  const leftPx = heroBounds.minX * width * scale + translateX;
  const topPx = heroBounds.minY * height * scale + translateY;
  const rightPx = heroBounds.maxX * width * scale + translateX;
  const bottomPx = heroBounds.maxY * height * scale + translateY;
  const scaledWidth = Math.max(1, rightPx - leftPx);
  const scaledHeight = Math.max(1, bottomPx - topPx);
  return {
    bounds: heroBounds,
    scale,
    translateX,
    translateY,
    leftPx,
    topPx,
    rightPx,
    bottomPx,
    centerX: leftPx + scaledWidth / 2,
    centerY: topPx + scaledHeight / 2,
    widthPx: scaledWidth,
    heightPx: scaledHeight,
  };
}

function transformHeroPoint(point, geometry, width, height, rise = 0, sway = 0) {
  return [
    point[0] * width * geometry.scale + geometry.translateX + sway,
    point[1] * height * geometry.scale + geometry.translateY - rise,
  ];
}

module.exports = {
  buildChildStrokeVisuals,
  buildHeroGeometry,
  buildSvgPath,
  buildVisibleHeroStrokeVisuals,
  getBounds,
  selectGuideStrokes,
  strokeSpan,
  transformHeroPoint,
};
