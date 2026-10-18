"use strict";

function clamp01(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(1, n));
}

function safeArr(value) {
  return Array.isArray(value) ? value : [];
}

function normalizePoint(point) {
  if (Array.isArray(point) && point.length >= 2) {
    return [clamp01(point[0]), clamp01(point[1])];
  }
  if (point && typeof point === "object") {
    return [clamp01(point.x), clamp01(point.y)];
  }
  return null;
}

function normalizeStrokePath(stroke) {
  const rawPath = safeArr(stroke && (stroke.path || stroke.points));
  return rawPath.map(normalizePoint).filter(Boolean);
}

function collectGeometry(strokes) {
  const normalized = [];
  const allPoints = [];

  for (const stroke of safeArr(strokes)) {
    const path = normalizeStrokePath(stroke);
    if (!path.length) continue;

    const xs = path.map((point) => point[0]);
    const ys = path.map((point) => point[1]);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const width = Math.max(0.001, maxX - minX);
    const height = Math.max(0.001, maxY - minY);
    const first = path[0];
    const last = path[path.length - 1];
    const closeDistance = Math.hypot(last[0] - first[0], last[1] - first[1]);
    const loopLike =
      path.length >= 4 &&
      width >= 0.04 &&
      height >= 0.04 &&
      closeDistance <= Math.max(width, height) * 0.42;
    const smallLoopLike =
      path.length >= 4 &&
      width <= 0.08 &&
      height <= 0.08 &&
      closeDistance <= Math.max(width, height) * 0.38;
    const wideLike = width >= 0.16 && width >= Math.max(0.05, height * 1.8);
    const tallLike = height >= 0.14 && height >= Math.max(0.05, width * 1.35);

    let verticalSegments = 0;
    let horizontalSegments = 0;
    let diagonalSegments = 0;
    let roughTurns = 0;
    let peaks = 0;
    let totalLength = 0;

    for (let index = 1; index < path.length; index += 1) {
      const prev = path[index - 1];
      const current = path[index];
      const dx = current[0] - prev[0];
      const dy = current[1] - prev[1];
      const len = Math.hypot(dx, dy);
      totalLength += len;
      if (len >= 0.08 && Math.abs(dy) > Math.abs(dx) * 1.8) verticalSegments += 1;
      if (len >= 0.08 && Math.abs(dx) > Math.abs(dy) * 1.8) horizontalSegments += 1;
      if (len >= 0.06) {
        const ratio = Math.abs(dx) / Math.max(0.0001, Math.abs(dy));
        if (ratio > 0.45 && ratio < 1.95) diagonalSegments += 1;
      }
      if (index >= 2) {
        const older = path[index - 2];
        const dx1 = prev[0] - older[0];
        const dy1 = prev[1] - older[1];
        const dot = dx1 * dx + dy1 * dy;
        if (dot < 0) roughTurns += 1;
        if ((prev[1] < older[1] && prev[1] < current[1]) || (prev[1] > older[1] && prev[1] > current[1])) {
          peaks += 1;
        }
      }
    }

    const mid = path[Math.floor(path.length / 2)];
    const edgeAverageY = (first[1] + last[1]) / 2;
    const archLift = edgeAverageY - mid[1];
    const archLike =
      path.length >= 3 &&
      width > 0.12 &&
      height > 0.05 &&
      archLift > 0.03 &&
      Math.abs(first[1] - last[1]) < 0.22;

    normalized.push({
      path,
      minX,
      maxX,
      minY,
      maxY,
      width,
      height,
      loopLike,
      smallLoopLike,
      wideLike,
      tallLike,
      verticalSegments,
      horizontalSegments,
      diagonalSegments,
      roughTurns,
      peaks,
      totalLength,
      archLike,
    });
    allPoints.push(...path);
  }

  return { normalized, allPoints };
}

function bboxFromPoints(points) {
  if (!points.length) {
    return {
      minX: 0.45,
      minY: 0.45,
      maxX: 0.55,
      maxY: 0.55,
      width: 0.1,
      height: 0.1,
      cx: 0.5,
      cy: 0.5,
    };
  }
  const xs = points.map((point) => point[0]);
  const ys = points.map((point) => point[1]);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const width = Math.max(0.001, maxX - minX);
  const height = Math.max(0.001, maxY - minY);
  return {
    minX,
    minY,
    maxX,
    maxY,
    width,
    height,
    cx: (minX + maxX) / 2,
    cy: (minY + maxY) / 2,
  };
}

function extractDrawingTraits(input = {}) {
  const strokes = safeArr(input.strokes);
  const { normalized, allPoints } = collectGeometry(strokes);
  const bbox = bboxFromPoints(allPoints);
  const pointCount = allPoints.length;
  const strokeCount = normalized.length;
  const aspect = bbox.width / Math.max(0.001, bbox.height);

  const centerWidth = bbox.width * 0.18;
  const centerHeight = bbox.height * 0.18;
  const topBandY = bbox.minY + bbox.height * 0.35;
  const bottomBandY = bbox.minY + bbox.height * 0.65;

  let centerHits = 0;
  let leftHits = 0;
  let rightHits = 0;
  let topHits = 0;
  let bottomHits = 0;
  for (const point of allPoints) {
    if (
      point[0] >= bbox.cx - centerWidth &&
      point[0] <= bbox.cx + centerWidth &&
      point[1] >= bbox.cy - centerHeight &&
      point[1] <= bbox.cy + centerHeight
    ) {
      centerHits += 1;
    }
    if (point[0] < bbox.cx) leftHits += 1;
    else rightHits += 1;
    if (point[1] <= topBandY) topHits += 1;
    if (point[1] >= bottomBandY) bottomHits += 1;
  }

  const closedLoopCount = normalized.filter((stroke) => stroke.loopLike).length;
  const smallClosedLoopCount = normalized.filter((stroke) => stroke.smallLoopLike).length;
  const verticalCount = normalized.reduce((sum, stroke) => sum + stroke.verticalSegments, 0);
  const horizontalCount = normalized.reduce((sum, stroke) => sum + stroke.horizontalSegments, 0);
  const diagonalCount = normalized.reduce((sum, stroke) => sum + stroke.diagonalSegments, 0);
  const roughTurnCount = normalized.reduce((sum, stroke) => sum + stroke.roughTurns, 0);
  const peakCount = normalized.reduce((sum, stroke) => sum + stroke.peaks, 0);
  const wideStrokeCount = normalized.filter((stroke) => stroke.wideLike).length;
  const tallStrokeCount = normalized.filter((stroke) => stroke.tallLike).length;
  const archCount = normalized.filter((stroke) => stroke.archLike).length;

  const symmetry = pointCount
    ? clamp01(1 - Math.abs(leftHits - rightHits) / Math.max(1, pointCount))
    : 0;
  const centerDensity = pointCount ? centerHits / Math.max(1, pointCount) : 0;
  const topDensity = pointCount ? topHits / Math.max(1, pointCount) : 0;
  const bottomDensity = pointCount ? bottomHits / Math.max(1, pointCount) : 0;
  const coverage = clamp01(bbox.width * bbox.height);
  const verticalGroup = clamp01(verticalCount / 4);
  const horizontalBase = clamp01(
    normalized.filter(
      (stroke) =>
        stroke.width >= 0.1 && stroke.height <= Math.max(0.045, stroke.width * 0.38)
    ).length / 2
  );
  const roundShape = clamp01(
    (closedLoopCount > 0 ? 0.45 : 0) +
      (Math.abs(aspect - 1) <= 0.38 ? 0.22 : 0) +
      (symmetry >= 0.62 ? 0.18 : 0) +
      (centerDensity >= 0.08 ? 0.12 : 0)
  );
  const tallBox = clamp01(
    (aspect > 0.34 && aspect < 0.95 ? 0.34 : 0) +
      (bbox.height > 0.2 ? 0.18 : 0) +
      (verticalGroup >= 0.45 ? 0.24 : 0) +
      (horizontalCount >= 2 ? 0.18 : 0)
  );
  const wideLowBody = clamp01(
    (aspect > 1.18 ? 0.34 : 0) +
      (wideStrokeCount >= 1 ? 0.24 : 0) +
      (bottomDensity >= 0.26 ? 0.18 : 0) +
      (bbox.cy > 0.46 ? 0.12 : 0)
  );
  const limbEvidence = clamp01(
    (diagonalCount >= 2 ? 0.34 : 0) +
      Math.min(0.24, verticalCount * 0.08) +
      (strokeCount >= 3 ? 0.12 : 0)
  );
  const headBodyEvidence = clamp01(
    (closedLoopCount >= 1 ? 0.3 : 0) +
      (tallStrokeCount >= 1 ? 0.18 : 0) +
      (centerDensity < 0.24 ? 0.12 : 0) +
      (topDensity > 0.22 && bottomDensity > 0.18 ? 0.2 : 0)
  );
  const roofEvidence = clamp01(
    (diagonalCount >= 2 ? 0.22 : 0) +
      (verticalCount >= 1 ? 0.12 : 0) +
      (horizontalCount >= 1 ? 0.12 : 0) +
      (topDensity >= 0.24 ? 0.08 : 0) +
      (peakCount >= 2 ? 0.16 : 0)
  );
  const wheelEvidence = clamp01(
    (closedLoopCount >= 1 ? 0.28 : 0) +
      (closedLoopCount >= 2 ? 0.18 : 0) +
      (wideLowBody >= 0.44 ? 0.2 : 0) +
      (horizontalBase >= 0.4 ? 0.12 : 0)
  );
  const faceLikeEvidence = clamp01(
    (roundShape >= 0.44 ? 0.2 : 0) +
      (smallClosedLoopCount >= 1 ? 0.16 : 0) +
      (centerDensity >= 0.1 && centerDensity <= 0.34 ? 0.18 : 0) +
      (bbox.cy >= 0.26 && bbox.cy <= 0.62 ? 0.12 : 0)
  );
  const tailEarEvidence = clamp01(
    (diagonalCount >= 2 ? 0.18 : 0) +
      (symmetry < 0.72 ? 0.12 : 0) +
      (strokeCount >= 3 ? 0.12 : 0) +
      (wideLowBody >= 0.36 ? 0.08 : 0)
  );
  const wingEvidence = clamp01(
    (archCount >= 1 ? 0.22 : 0) +
      (symmetry >= 0.62 ? 0.18 : 0) +
      (wideLowBody >= 0.28 ? 0.14 : 0) +
      (topDensity >= 0.26 ? 0.12 : 0)
  );
  const waveEvidence = clamp01(
    (aspect > 1.55 ? 0.24 : 0) +
      (bottomDensity >= 0.34 ? 0.2 : 0) +
      (peakCount >= 4 ? 0.24 : 0) +
      (closedLoopCount === 0 ? 0.12 : 0)
  );
  const skyArcEvidence = clamp01(
    (archCount >= 1 ? 0.34 : 0) +
      (topDensity >= 0.3 ? 0.18 : 0) +
      (symmetry >= 0.58 ? 0.14 : 0) +
      (aspect > 1.2 ? 0.12 : 0)
  );
  const enclosedRectangle = clamp01(
    (verticalCount >= 2 ? 0.24 : 0) +
      (horizontalCount >= 2 ? 0.24 : 0) +
      (closedLoopCount >= 1 ? 0.14 : 0) +
      (tallBox >= 0.42 || (aspect > 0.5 && aspect < 1.7) ? 0.14 : 0)
  );
  const smallKnobEvidence = clamp01(
    (smallClosedLoopCount >= 1 ? 0.42 : 0) +
      (smallClosedLoopCount >= 2 ? 0.14 : 0) +
      (centerDensity <= 0.2 ? 0.08 : 0)
  );
  const roughness = clamp01(
    (roughTurnCount / Math.max(6, pointCount * 0.18)) * 0.7 +
      (peakCount / Math.max(6, pointCount * 0.2)) * 0.3
  );

  return {
    roundShape: Number(roundShape.toFixed(3)),
    tallBox: Number(tallBox.toFixed(3)),
    wideLowBody: Number(wideLowBody.toFixed(3)),
    closedLoopCount,
    symmetry: Number(symmetry.toFixed(3)),
    verticalGroup: Number(verticalGroup.toFixed(3)),
    horizontalBase: Number(horizontalBase.toFixed(3)),
    limbEvidence: Number(limbEvidence.toFixed(3)),
    headBodyEvidence: Number(headBodyEvidence.toFixed(3)),
    roofEvidence: Number(roofEvidence.toFixed(3)),
    wheelEvidence: Number(wheelEvidence.toFixed(3)),
    faceLikeEvidence: Number(faceLikeEvidence.toFixed(3)),
    tailEarEvidence: Number(tailEarEvidence.toFixed(3)),
    wingEvidence: Number(wingEvidence.toFixed(3)),
    waveEvidence: Number(waveEvidence.toFixed(3)),
    skyArcEvidence: Number(skyArcEvidence.toFixed(3)),
    enclosedRectangle: Number(enclosedRectangle.toFixed(3)),
    smallKnobEvidence: Number(smallKnobEvidence.toFixed(3)),
    canvasPosition: {
      x: Number(bbox.cx.toFixed(3)),
      y: Number(bbox.cy.toFixed(3)),
      topDensity: Number(topDensity.toFixed(3)),
      bottomDensity: Number(bottomDensity.toFixed(3)),
      centerDensity: Number(centerDensity.toFixed(3)),
    },
    sizeRatio: {
      aspect: Number(aspect.toFixed(3)),
      coverage: Number(coverage.toFixed(3)),
      width: Number(bbox.width.toFixed(3)),
      height: Number(bbox.height.toFixed(3)),
    },
    strokeCount,
    roughness: Number(roughness.toFixed(3)),
  };
}

module.exports = {
  extractDrawingTraits,
};
