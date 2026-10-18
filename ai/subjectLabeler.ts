// ai/subjectLabeler.ts
// ✅ FULL FILE — v4.0
// ✅ Stronger subject recognition for draw-to-animation
// ✅ Improves:
// - better confidence behavior
// - stronger unknown gating
// - better separation between sun vs star
// - better separation between flower / tree / balloon / house
// - more stable rainbow / heart / butterfly signals
// - keeps same public API used by current app

import type { MiniStroke } from "../components/ui/AnimPlayer";
const { analyzeDrawingSketch } = require("../shared/drawingBrainCore");

export type SubjectLabel =
  | "door"
  | "house"
  | "car"
  | "bird"
  | "plane"
  | "fish"
  | "rocket"
  | "abstract_magic"
  | "person"
  | "flower"
  | "tree"
  | "cloud"
  | "waves"
  | "balloon"
  | "star"
  | "sun"
  | "ball"
  | "dog"
  | "cat"
  | "moon"
  | "boat"
  | "heart"
  | "butterfly"
  | "rainbow"
  | "unknown";

export type Guess = {
  label: SubjectLabel;
  confidence: number;
  reasons: string[];
};

export type BBox = {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  w: number;
  h: number;
  cx: number;
  cy: number;
};

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));

function bboxOf(strokes: MiniStroke[]): BBox {
  let minX = 1;
  let minY = 1;
  let maxX = 0;
  let maxY = 0;
  let any = false;

  for (const s of strokes) {
    for (const [x0, y0] of s.path) {
      const x = clamp01(x0);
      const y = clamp01(y0);
      any = true;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }

  if (!any) {
    minX = 0.45;
    minY = 0.45;
    maxX = 0.55;
    maxY = 0.55;
  }

  const w = Math.max(0.001, maxX - minX);
  const h = Math.max(0.001, maxY - minY);
  return {
    minX,
    minY,
    maxX,
    maxY,
    w,
    h,
    cx: (minX + maxX) / 2,
    cy: (minY + maxY) / 2,
  };
}

function flattenPoints(strokes: MiniStroke[]) {
  const pts: Array<{ x: number; y: number }> = [];
  for (const s of strokes) {
    for (const [x0, y0] of s.path) {
      pts.push({ x: clamp01(x0), y: clamp01(y0) });
    }
  }
  return pts;
}

function directionChanges(pts: Array<{ x: number; y: number }>) {
  let changes = 0;
  for (let i = 2; i < pts.length; i++) {
    const a = pts[i - 2];
    const b = pts[i - 1];
    const c = pts[i];
    const dx1 = b.x - a.x;
    const dy1 = b.y - a.y;
    const dx2 = c.x - b.x;
    const dy2 = c.y - b.y;
    const dot = dx1 * dx2 + dy1 * dy2;
    if (dot < 0) changes++;
  }
  return changes;
}

function countPeaks(pts: Array<{ x: number; y: number }>) {
  let peaks = 0;
  for (let i = 2; i < pts.length; i++) {
    const y0 = pts[i - 2].y;
    const y1 = pts[i - 1].y;
    const y2 = pts[i].y;
    if ((y1 < y0 && y1 < y2) || (y1 > y0 && y1 > y2)) peaks++;
  }
  return peaks;
}

function countLoops(strokes: MiniStroke[], eps = 0.04) {
  let loops = 0;
  for (const s of strokes) {
    const p = s.path;
    if (!p || p.length < 6) continue;
    const a = p[0];
    const b = p[p.length - 1];
    const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
    if (d <= eps) loops++;
  }
  return loops;
}

function countLongVerticalSegments(strokes: MiniStroke[], minLen = 0.1) {
  let c = 0;
  for (const s of strokes) {
    const p = s.path;
    for (let i = 1; i < p.length; i++) {
      const dx = Math.abs(p[i][0] - p[i - 1][0]);
      const dy = Math.abs(p[i][1] - p[i - 1][1]);
      const len = Math.hypot(dx, dy);
      if (len >= minLen && dy > dx * 2.2) c++;
    }
  }
  return c;
}

function countLongHorizontalSegments(strokes: MiniStroke[], minLen = 0.1) {
  let c = 0;
  for (const s of strokes) {
    const p = s.path;
    for (let i = 1; i < p.length; i++) {
      const dx = Math.abs(p[i][0] - p[i - 1][0]);
      const dy = Math.abs(p[i][1] - p[i - 1][1]);
      const len = Math.hypot(dx, dy);
      if (len >= minLen && dx > dy * 2.2) c++;
    }
  }
  return c;
}

function countDiagonalSegments(strokes: MiniStroke[], minLen = 0.08) {
  let c = 0;
  for (const s of strokes) {
    const p = s.path;
    for (let i = 1; i < p.length; i++) {
      const dx = Math.abs(p[i][0] - p[i - 1][0]);
      const dy = Math.abs(p[i][1] - p[i - 1][1]);
      const len = Math.hypot(dx, dy);
      if (len < minLen) continue;
      const ratio = dx / Math.max(0.0001, dy);
      if (ratio > 0.5 && ratio < 1.8) c++;
    }
  }
  return c;
}

function centerDensity(strokes: MiniStroke[]) {
  const bb = bboxOf(strokes);
  const pts = flattenPoints(strokes);
  if (!pts.length) return 0;

  const minX = bb.cx - bb.w * 0.18;
  const maxX = bb.cx + bb.w * 0.18;
  const minY = bb.cy - bb.h * 0.18;
  const maxY = bb.cy + bb.h * 0.18;

  let hits = 0;
  for (const p of pts) {
    if (p.x >= minX && p.x <= maxX && p.y >= minY && p.y <= maxY) hits++;
  }
  return hits / pts.length;
}

function topBandDensity(strokes: MiniStroke[]) {
  const bb = bboxOf(strokes);
  const pts = flattenPoints(strokes);
  if (!pts.length) return 0;
  const topBandY = bb.minY + bb.h * 0.35;
  const hits = pts.filter((p) => p.y <= topBandY).length;
  return hits / pts.length;
}

function bottomBandDensity(strokes: MiniStroke[]) {
  const bb = bboxOf(strokes);
  const pts = flattenPoints(strokes);
  if (!pts.length) return 0;
  const lowBandY = bb.minY + bb.h * 0.65;
  const hits = pts.filter((p) => p.y >= lowBandY).length;
  return hits / pts.length;
}

function leftRightBalance(strokes: MiniStroke[]) {
  const bb = bboxOf(strokes);
  const pts = flattenPoints(strokes);
  if (!pts.length) return 0;
  const left = pts.filter((p) => p.x < bb.cx).length;
  const right = pts.filter((p) => p.x >= bb.cx).length;
  return 1 - Math.abs(left - right) / Math.max(1, pts.length);
}

// roof detector: sharp turns near top, not too many
function hasRoofLikePeak(strokes: MiniStroke[]) {
  const bb = bboxOf(strokes);
  const topBandY = bb.minY + bb.h * 0.4;
  let sharp = 0;

  for (const s of strokes) {
    const p = s.path;
    if (p.length < 10) continue;
    for (let i = 3; i < p.length - 3; i++) {
      const a = p[i - 3];
      const b = p[i];
      const c = p[i + 3];
      if (b[1] > topBandY) continue;

      const v1x = a[0] - b[0];
      const v1y = a[1] - b[1];
      const v2x = c[0] - b[0];
      const v2y = c[1] - b[1];

      const n1 = Math.hypot(v1x, v1y) + 1e-6;
      const n2 = Math.hypot(v2x, v2y) + 1e-6;
      const dot = (v1x * v2x + v1y * v2y) / (n1 * n2);

      if (dot < -0.6) sharp++;
    }
  }

  if (sharp > 14) return false;
  return sharp >= 4;
}

function hasManySpokes(strokes: MiniStroke[]) {
  const bb = bboxOf(strokes);
  const cx = bb.cx;
  const cy = bb.cy;
  let hits = 0;
  let total = 0;

  for (const s of strokes) {
    const p = s.path;
    for (let i = 1; i < p.length; i++) {
      const dx = p[i][0] - p[i - 1][0];
      const dy = p[i][1] - p[i - 1][1];
      const len = Math.hypot(dx, dy);
      if (len < 0.015) continue;
      total++;

      const vx = p[i][0] - cx;
      const vy = p[i][1] - cy;
      const vlen = Math.hypot(vx, vy) + 1e-6;
      const dot = (dx * vx + dy * vy) / ((len + 1e-6) * vlen);
      if (dot > 0.55) hits++;
    }
  }

  return total >= 10 && hits / total > 0.45;
}

function rainbowArcSignal(strokes: MiniStroke[]) {
  const bb = bboxOf(strokes);
  const pts = flattenPoints(strokes);
  if (pts.length < 16) return 0;

  const topBandY = bb.minY + bb.h * 0.45;
  const topPts = pts.filter((p) => p.y <= topBandY);
  if (topPts.length < 8) return 0;

  const ar = bb.w / Math.max(0.001, bb.h);
  const balance = leftRightBalance(strokes);
  let s = 0;
  if (ar > 1.6) s += 0.34;
  if (bb.cy < 0.52) s += 0.12;
  if (bb.h < 0.45) s += 0.1;
  if (strokes.length >= 3) s += 0.12;
  if (balance > 0.72) s += 0.12;
  return clamp01(s);
}

function heartSignal(strokes: MiniStroke[]) {
  const bb = bboxOf(strokes);
  const pts = flattenPoints(strokes);
  if (pts.length < 18) return 0;

  const aspect = bb.w / Math.max(0.001, bb.h);
  const changes = directionChanges(pts);
  const loops = countLoops(strokes);
  const balance = leftRightBalance(strokes);

  let s = 0;
  if (aspect > 0.7 && aspect < 1.5) s += 0.2;
  if (bb.cy > 0.42 && bb.cy < 0.62) s += 0.1;
  if (changes > 16) s += 0.2;
  if (loops >= 1) s += 0.12;
  if (balance > 0.72) s += 0.12;
  return clamp01(s);
}

function butterflySignal(strokes: MiniStroke[]) {
  const bb = bboxOf(strokes);
  const pts = flattenPoints(strokes);
  if (pts.length < 22) return 0;

  const aspect = bb.w / Math.max(0.001, bb.h);
  const loops = countLoops(strokes);
  const changes = directionChanges(pts);
  const balance = leftRightBalance(strokes);
  const center = centerDensity(strokes);
  const bottom = bottomBandDensity(strokes);
  const hSegs = countLongHorizontalSegments(strokes);
  const dSegs = countDiagonalSegments(strokes);

  let s = 0;
  if (aspect > 1.18 && aspect < 1.95) s += 0.1;
  if (bb.cy > 0.4 && bb.cy < 0.62) s += 0.1;
  if (loops >= 2) s += 0.18;
  else if (loops === 1) s += 0.06;
  if (changes > 22) s += 0.12;
  if (changes > 30) s += 0.04;
  if (strokes.length >= 3 && strokes.length <= 7) s += 0.06;
  if (balance > 0.8) s += 0.08;
  if (center < 0.28) s += 0.06;
  if (bottom > 0.42) s -= 0.1;
  if (hSegs >= 1 && dSegs < 2) s -= 0.08;
  if (aspect > 2.25) s -= 0.06;
  return clamp01(s);
}

function countSmallClosedMarks(strokes: MiniStroke[], maxSize = 0.08, eps = 0.035) {
  let loops = 0;
  for (const s of strokes) {
    const p = s.path;
    if (!p || p.length < 4) continue;
    let minX = 1;
    let minY = 1;
    let maxX = 0;
    let maxY = 0;
    for (const [x, y] of p) {
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
    const w = maxX - minX;
    const h = maxY - minY;
    if (w > maxSize || h > maxSize) continue;
    const first = p[0];
    const last = p[p.length - 1];
    const d = Math.hypot(first[0] - last[0], first[1] - last[1]);
    if (d <= eps) loops++;
  }
  return loops;
}

function normalizeScores(
  scored: Array<{ label: SubjectLabel; score: number; reasons: string[] }>
) {
  const clipped = scored.map((x) => ({ ...x, score: clamp01(x.score) }));
  const sum = clipped.reduce((a, b) => a + b.score, 0) || 1;

  return clipped
    .map((x) => ({
      label: x.label,
      confidence: clamp01(x.score / sum),
      reasons: x.reasons,
    }))
    .sort((a, b) => b.confidence - a.confidence);
}

function addSharedScoreBoosts(
  scored: Array<{ label: SubjectLabel; score: number; reasons: string[] }>,
  sharedGuesses: Guess[]
) {
  const byLabel = new Map(scored.map((item) => [item.label, item]));
  for (const guess of sharedGuesses) {
    if (!guess || guess.label === "unknown") continue;
    const target = byLabel.get(guess.label);
    if (!target) continue;
    const boostWeight =
      guess.label === "dog" ||
      guess.label === "person"
        ? 0.3
        : guess.label === "cat" ||
      guess.label === "boat" ||
      guess.label === "ball"
          ? 0.22
          : guess.label === "butterfly" ||
              guess.label === "waves" ||
              guess.label === "ball"
            ? 0.16
            : 0.3;
    const boost = clamp01(Number(guess.confidence || 0)) * boostWeight;
    target.score = clamp01(target.score + boost);
    if (boost > 0.04) {
      target.reasons.push(`shared:${guess.label}`);
    }
  }
}

export function guessSubject(strokes: MiniStroke[]): { guesses: Guess[]; bbox: BBox } {
  const bb = bboxOf(strokes);
  const shared = analyzeDrawingSketch({ strokes });
  const sharedGuesses: Guess[] = Array.isArray(shared?.candidates)
    ? shared.candidates
        .map((candidate: any, index: number) => {
          const type = String(candidate?.type || "").trim().toLowerCase();
          const label =
            type === "wave"
              ? "waves"
              : type === "car"
                ? "car"
                : type === "bird"
                  ? "bird"
                  : type === "plane"
                    ? "plane"
                    : type === "fish"
                      ? "fish"
                      : type === "rocket"
                        ? "rocket"
              : type === "abstract_magic"
                ? "abstract_magic"
                : type === "door" ||
                    type === "house" ||
                    type === "person" ||
                    type === "flower" ||
                    type === "tree" ||
                    type === "cloud" ||
                    type === "balloon" ||
                    type === "star" ||
                    type === "sun" ||
                    type === "ball" ||
                    type === "dog" ||
                    type === "cat" ||
                    type === "moon" ||
                    type === "boat" ||
                    type === "heart" ||
                    type === "butterfly" ||
                    type === "rainbow"
                  ? (type as SubjectLabel)
                  : "unknown";
          const confidence =
            index === 0 && label !== "unknown"
              ? Math.max(Number(candidate?.score || 0), Number(shared?.confidence || 0))
              : Number(candidate?.score || 0);
          return {
            label,
            confidence: clamp01(confidence),
            reasons: Array.isArray(candidate?.reasons) ? candidate.reasons : [],
          } as Guess;
        })
        .filter((item: Guess, index: number, arr: Guess[]) => {
          return arr.findIndex((candidate) => candidate.label === item.label) === index;
        })
    : [];
  const ar = bb.w / bb.h;
  const loops = countLoops(strokes);
  const vSegs = countLongVerticalSegments(strokes);
  const hSegs = countLongHorizontalSegments(strokes);
  const dSegs = countDiagonalSegments(strokes);
  const smallClosedMarks = countSmallClosedMarks(strokes);
  const roof = hasRoofLikePeak(strokes);
  const spokes = hasManySpokes(strokes);
  const count = strokes.length;

  const pts = flattenPoints(strokes);
  const peaks = countPeaks(pts);
  const changes = directionChanges(pts);
  const center = centerDensity(strokes);
  const topDensity = topBandDensity(strokes);
  const bottomDensity = bottomBandDensity(strokes);
  const balance = leftRightBalance(strokes);

  const scored: Array<{ label: SubjectLabel; score: number; reasons: string[] }> = [];

  // car
  {
    let s = 0;
    const r: string[] = [];
    if (ar > 1.15) {
      s += 0.18;
      r.push("wide body");
    }
    if (hSegs >= 1) {
      s += 0.22;
      r.push("road/base line");
    }
    if (loops >= 1) {
      s += 0.2;
      r.push("wheel loop");
    }
    if (bottomDensity > 0.34) {
      s += 0.12;
      r.push("grounded");
    }
    if (bb.cy > 0.4 && bb.cy < 0.72) {
      s += 0.08;
      r.push("mid-low placement");
    }
    if (count >= 2 && count <= 8) {
      s += 0.06;
      r.push("simple vehicle strokes");
    }
    if (vSegs >= 2 && loops === 0) s -= 0.12;
    scored.push({ label: "car", score: clamp01(s), reasons: r });
  }

  // waves
  {
    let s = 0;
    const r: string[] = [];
    if (ar > 1.6) {
      s += 0.18;
      r.push("wide");
    }
    if (bb.h < 0.25) {
      s += 0.14;
      r.push("short");
    }
    if (peaks > 10) {
      s += 0.16;
      r.push("many peaks");
    }
    if (count <= 2) {
      s += 0.08;
      r.push("few strokes");
    }
    if (bottomDensity > 0.45) {
      s += 0.06;
      r.push("low in frame");
    }
    if (loops >= 1) {
      s -= 0.22;
    }
    if (hSegs >= 1) {
      s -= 0.14;
    }
    if (dSegs >= 2) s -= 0.1;
    if (balance > 0.72) s -= 0.06;
    if (topDensity > 0.38) s -= 0.06;
    scored.push({ label: "waves", score: s, reasons: r });
  }

  // cloud
  {
    let s = 0;
    const r: string[] = [];
    if (ar > 1.2) {
      s += 0.16;
      r.push("wide-ish");
    }
    if (loops >= 1) {
      s += 0.22;
      r.push("loop-ish");
    }
    if (bb.h < 0.38) {
      s += 0.12;
      r.push("not tall");
    }
    if (bb.cy < 0.55) {
      s += 0.08;
      r.push("sky-ish");
    }
    if (topDensity > 0.35) {
      s += 0.08;
      r.push("top-heavy");
    }
    scored.push({ label: "cloud", score: s, reasons: r });
  }

  // balloon
  {
    let s = 0;
    const r: string[] = [];
    if (loops >= 1) {
      s += 0.14;
      r.push("loop");
    }
    if (vSegs >= 1) {
      s += 0.34;
      r.push("string-like vertical");
    }
    if (ar < 0.9 && bb.h > 0.3) {
      s += 0.12;
      r.push("taller than wide");
    }
    if (bb.cy < 0.52) {
      s += 0.08;
      r.push("floating position");
    }
    scored.push({ label: "balloon", score: s, reasons: r });
  }

  // flower
  {
    let s = 0;
    const r: string[] = [];
    if (vSegs >= 1) {
      s += 0.18;
      r.push("stem");
    }
    if (loops >= 1) {
      s += 0.16;
      r.push("petal loop");
    }
    if (count >= 4) {
      s += 0.12;
      r.push("many strokes");
    }
    if (bb.cy > 0.58) {
      s += 0.08;
      r.push("ground-ish");
    }
    if (topDensity > 0.28 && bottomDensity > 0.22) {
      s += 0.06;
      r.push("top and stem split");
    }
    scored.push({ label: "flower", score: s, reasons: r });
  }

  // tree
  {
    let s = 0;
    const r: string[] = [];
    if (vSegs >= 2) {
      s += 0.18;
      r.push("trunk-ish");
    }
    if (bb.h > 0.35 && ar < 1.2) {
      s += 0.16;
      r.push("tall-ish");
    }
    if (loops >= 1) {
      s += 0.1;
      r.push("leafy loops");
    }
    if (bb.cy > 0.58) {
      s += 0.08;
      r.push("ground-ish");
    }
    if (topDensity > 0.34 && bottomDensity > 0.18) {
      s += 0.08;
      r.push("canopy over trunk");
    }
    scored.push({ label: "tree", score: s, reasons: r });
  }

  // star
  {
    let s = 0;
    const r: string[] = [];
    if (spokes) {
      s += 0.34;
      r.push("spokes");
    }
    if (changes > 18) {
      s += 0.1;
      r.push("spiky turns");
    }
    if (count >= 3) {
      s += 0.08;
      r.push("several strokes");
    }
    if (balance > 0.68) {
      s += 0.06;
      r.push("balanced");
    }
    scored.push({ label: "star", score: s, reasons: r });
  }

  // sun
  {
    let s = 0;
    const r: string[] = [];
    if (spokes) {
      s += 0.28;
      r.push("spokes");
    }
    if (loops >= 1) {
      s += 0.18;
      r.push("round center");
    }
    if (bb.cy < 0.45) {
      s += 0.12;
      r.push("top-ish");
    }
    if (center > 0.12) {
      s += 0.08;
      r.push("core density");
    }
    scored.push({ label: "sun", score: s, reasons: r });
  }

  // ball
  {
    let s = 0;
    const r: string[] = [];
    if (loops >= 1) {
      s += 0.18;
      r.push("round loop");
    }
    if (balance > 0.68) {
      s += 0.08;
      r.push("balanced");
    }
    if (center > 0.1) {
      s += 0.06;
      r.push("centered");
    }
    if (bb.w > 0.08 && bb.w < 0.34 && bb.h > 0.08 && bb.h < 0.34) {
      s += 0.1;
      r.push("small round object");
    }
    if (bb.cy > 0.46 || bottomDensity > 0.3) {
      s += 0.06;
      r.push("ground play position");
    }
    if (count <= 2) {
      s += 0.04;
      r.push("simple toy shape");
    }
    if (topDensity > 0.44) {
      s -= 0.1;
    }
    if (vSegs >= 1) {
      s -= 0.2;
    }
    if (spokes) {
      s -= 0.22;
    }
    if (dSegs >= 3 && loops === 0) {
      s -= 0.12;
    }
    if (dSegs >= 2) s -= 0.08;
    if (ar < 0.74 || ar > 1.38) {
      s -= 0.08;
    }
    if (bb.cy < 0.42) s -= 0.08;
    if (count >= 4) s -= 0.06;
    scored.push({ label: "ball", score: clamp01(s), reasons: r });
  }

  // person
  {
    let s = 0;
    const r: string[] = [];
    if (loops >= 1 && bb.h > 0.24) {
      s += 0.18;
      r.push("head loop");
    }
    if (bb.h > 0.34 && ar < 1.15) {
      s += 0.16;
      r.push("body-ish");
    }
    if (count >= 3 && count <= 9) {
      s += 0.1;
      r.push("several strokes");
    }
    if (vSegs >= 1) {
      s += 0.12;
      r.push("vertical body");
    }
    if (dSegs >= 2) {
      s += 0.12;
      r.push("limb diagonals");
    }
    if (topDensity > 0.24 && bottomDensity > 0.2 && bottomDensity > topDensity - 0.04) {
      s += 0.1;
      r.push("head and body split");
    }
    if (bb.cy > 0.34 && bb.cy < 0.68) {
      s += 0.06;
      r.push("figure placement");
    }
    if (ar > 1.7) s -= 0.14;
    if (count <= 2) s -= 0.08;
    if (spokes) s -= 0.08;
    if (hSegs >= 2 && dSegs === 0 && vSegs === 0) s -= 0.12;
    scored.push({ label: "person", score: s, reasons: r });
  }

  // dog
  {
    let s = 0;
    const r: string[] = [];
    if (ar > 1.15 && ar < 2.8) {
      s += 0.16;
      r.push("wide body");
    }
    if (loops >= 1) {
      s += 0.16;
      r.push("head/body loop");
    }
    if (bb.cy > 0.46 || bottomDensity > 0.34) {
      s += 0.12;
      r.push("grounded");
    }
    if (dSegs >= 2) {
      s += 0.1;
      r.push("ear-tail diagonals");
    }
    if (hSegs >= 1) {
      s += 0.1;
      r.push("back or ground line");
    }
    if (count >= 3 && count <= 8) {
      s += 0.08;
      r.push("several strokes");
    }
    if (bottomDensity > topDensity + 0.08) {
      s += 0.08;
      r.push("lower body weight");
    }
    if (center < 0.26) {
      s += 0.06;
      r.push("open body shape");
    }
    if (roof) s -= 0.12;
    if (spokes) s -= 0.12;
    if (bb.cy < 0.42 && topDensity > bottomDensity) s -= 0.1;
    if (vSegs >= 3 && dSegs === 0) s -= 0.08;
    if (ar < 0.95) s -= 0.08;
    if (loops === 0 && dSegs < 2 && hSegs < 1) s -= 0.08;
    scored.push({ label: "dog", score: clamp01(s), reasons: r });
  }

  // cat
  {
    let s = 0;
    const r: string[] = [];
    if (loops >= 1) {
      s += 0.18;
      r.push("head loop");
    }
    if (dSegs >= 2) {
      s += 0.16;
      r.push("ear peaks");
    }
    if (bb.h > 0.18 && ar > 0.72 && ar < 1.55) {
      s += 0.1;
      r.push("upright shape");
    }
    if (bb.cy > 0.4 && bb.cy < 0.72) {
      s += 0.08;
      r.push("grounded");
    }
    if (count >= 2 && count <= 7) {
      s += 0.08;
      r.push("several strokes");
    }
    if (topDensity > 0.3 && center < 0.22) {
      s += 0.08;
      r.push("head over body");
    }
    if (ar > 1.9) s -= 0.12;
    if (hSegs >= 3 && dSegs < 2) s -= 0.08;
    if (spokes) s -= 0.12;
    if (roof) s -= 0.08;
    scored.push({ label: "cat", score: clamp01(s), reasons: r });
  }

  // moon
  {
    let s = 0;
    const r: string[] = [];
    if (bb.cy < 0.48) {
      s += 0.12;
      r.push("sky-ish");
    }
    if (loops >= 1) {
      s += 0.08;
      r.push("rounded body");
    }
    if (topDensity > 0.34) {
      s += 0.08;
      r.push("top heavy");
    }
    if (spokes) {
      s -= 0.16;
    }
    if (count <= 3) {
      s += 0.05;
      r.push("simple shape");
    }
    scored.push({ label: "moon", score: clamp01(s), reasons: r });
  }

  // boat
  {
    let s = 0;
    const r: string[] = [];
    if (ar > 1.28 && ar < 4.2) {
      s += 0.18;
      r.push("wide hull");
    }
    if (bb.cy > 0.5 || bottomDensity > 0.34) {
      s += 0.12;
      r.push("low on canvas");
    }
    if (hSegs >= 1) {
      s += 0.14;
      r.push("waterline/base");
    }
    if (dSegs >= 1 || vSegs >= 1) {
      s += 0.12;
      r.push("mast or sail");
    }
    if (peaks >= 2) {
      s += 0.04;
      r.push("wave/boat motion");
    }
    if (loops >= 1) s -= 0.14;
    if (spokes) s -= 0.18;
    if (topDensity > bottomDensity + 0.12) s -= 0.1;
    if (ar < 1.15) s -= 0.08;
    scored.push({ label: "boat", score: clamp01(s), reasons: r });
  }

  // house
  {
    let s = 0;
    const r: string[] = [];

    const boxish = ar > 0.75 && ar < 1.9;
    const groundish = bb.cy > 0.56;

    if (roof) {
      s += 0.26;
      r.push("roof peak");
    }
    if (boxish) {
      s += 0.1;
      r.push("box-ish");
    }
    if (groundish) {
      s += 0.1;
      r.push("ground-ish");
    }
    if (vSegs >= 1) {
      s += 0.14;
      r.push("vertical wall");
    }
    if (hSegs >= 1) {
      s += 0.14;
      r.push("horizontal base");
    }
    if (dSegs >= 2) {
      s += 0.06;
      r.push("roof diagonals");
    }

    if (changes > 28) s -= 0.22;
    if (roof && !boxish) s -= 0.16;
    if (roof && bb.cy < 0.48) s -= 0.22;
    if (count > 10) s -= 0.12;

    scored.push({ label: "house", score: clamp01(s), reasons: r });
  }

  // door
  {
    let s = 0;
    const r: string[] = [];
    const tallDoorShape = ar > 0.34 && ar < 0.95 && bb.h > 0.2;
    const centeredObject = bb.cx > 0.24 && bb.cx < 0.76 && bb.cy > 0.26 && bb.cy < 0.78;
    const boxFrame = vSegs >= 2 && hSegs >= 2;
    const knobLike =
      smallClosedMarks >= 1 ||
      (loops >= 1 && bb.w < 0.28 && bb.h > 0.18 && center < 0.18);

    if (tallDoorShape) {
      s += 0.24;
      r.push("tall vertical box");
    }
    if (boxFrame) {
      s += 0.26;
      r.push("two sides and edges");
    }
    if (centeredObject) {
      s += 0.08;
      r.push("centered object");
    }
    if (knobLike) {
      s += 0.16;
      r.push("knob mark");
    }
    if (bottomDensity > 0.26 && bottomDensity < 0.58) {
      s += 0.06;
      r.push("standing shape");
    }
    if (roof) s -= 0.22;
    if (ar > 1.12) s -= 0.2;
    if (topDensity > 0.42 && loops >= 1 && !boxFrame) s -= 0.16;
    if (balance > 0.84 && loops >= 1 && centeredObject && !knobLike) s -= 0.12;
    if (dSegs >= 3) s -= 0.1;
    scored.push({ label: "door", score: clamp01(s), reasons: r });
  }

  // rainbow / heart / butterfly
  scored.push({
    label: "rainbow",
    score: rainbowArcSignal(strokes),
    reasons: [],
  });
  scored.push({
    label: "heart",
    score: heartSignal(strokes),
    reasons: [],
  });
  scored.push({
    label: "butterfly",
    score: butterflySignal(strokes),
    reasons: [],
  });

  // unknown baseline
  scored.push({
    label: "unknown",
    score: 0.42,
    reasons: ["baseline"],
  });

  addSharedScoreBoosts(scored, sharedGuesses);

  let guesses = normalizeScores(scored);

  const getConfidence = (label: SubjectLabel) =>
    guesses.find((item) => item.label === label)?.confidence ?? 0;

  const dogStrong =
    getConfidence("dog") >= 0.17 &&
    bottomDensity > 0.32 &&
    ar > 1.05 &&
    (loops >= 1 || dSegs >= 2 || hSegs >= 1);
  const catStrong =
    getConfidence("cat") >= 0.18 &&
    dSegs >= 2 &&
    ar > 0.72 &&
    ar < 1.7 &&
    topDensity > 0.26;
  const boatStrong =
    getConfidence("boat") >= 0.18 &&
    ar > 1.25 &&
    bottomDensity > 0.28 &&
    hSegs >= 1 &&
    (dSegs >= 1 || vSegs >= 1);
  const ballStrong =
    getConfidence("ball") >= 0.18 &&
    loops >= 1 &&
    balance > 0.62 &&
    !spokes &&
    vSegs < 2;
  const personStrong =
    getConfidence("person") >= 0.18 &&
    bb.h > 0.28 &&
    (vSegs >= 1 || dSegs >= 2) &&
    (loops >= 1 || count >= 4);
  const doorStrong =
    getConfidence("door") >= 0.18 &&
    ar > 0.34 &&
    ar < 0.95 &&
    bb.h > 0.2 &&
    vSegs >= 2 &&
    hSegs >= 2 &&
    !roof;

  if (
    dogStrong &&
    getConfidence("dog") >= getConfidence("waves") - 0.03 &&
    getConfidence("dog") >= getConfidence("butterfly") - 0.04
  ) {
    guesses = [
      { label: "dog", confidence: Math.max(0.52, getConfidence("dog")), reasons: ["dog rescue"] },
      ...guesses.filter((g) => g.label !== "dog"),
    ];
  } else if (catStrong && getConfidence("cat") >= getConfidence("dog") - 0.02) {
    guesses = [
      { label: "cat", confidence: Math.max(0.5, getConfidence("cat")), reasons: ["cat rescue"] },
      ...guesses.filter((g) => g.label !== "cat"),
    ];
  } else if (boatStrong && getConfidence("boat") >= getConfidence("waves") - 0.02) {
    guesses = [
      { label: "boat", confidence: Math.max(0.5, getConfidence("boat")), reasons: ["boat rescue"] },
      ...guesses.filter((g) => g.label !== "boat"),
    ];
  } else if (ballStrong && getConfidence("ball") >= Math.max(getConfidence("sun"), getConfidence("star")) - 0.02) {
    guesses = [
      { label: "ball", confidence: Math.max(0.5, getConfidence("ball")), reasons: ["ball rescue"] },
      ...guesses.filter((g) => g.label !== "ball"),
    ];
  } else if (
    personStrong &&
    getConfidence("person") >= getConfidence("ball") - 0.02 &&
    getConfidence("person") >= getConfidence("butterfly") - 0.03
  ) {
    guesses = [
      { label: "person", confidence: Math.max(0.5, getConfidence("person")), reasons: ["person rescue"] },
      ...guesses.filter((g) => g.label !== "person"),
    ];
  } else if (
    doorStrong &&
    getConfidence("door") >= getConfidence("house") - 0.04 &&
    getConfidence("door") >= getConfidence("heart") - 0.02 &&
    getConfidence("door") >= getConfidence("cloud") - 0.04
  ) {
    guesses = [
      { label: "door", confidence: Math.max(0.5, getConfidence("door")), reasons: ["door rescue"] },
      ...guesses.filter((g) => g.label !== "door"),
    ];
  }

  const best = guesses[0];
  const second = guesses[1];

  const WEAK = 0.39;
  const GAP = 0.1;

  if (!best || best.confidence < WEAK) {
    guesses = [
      { label: "unknown", confidence: 1, reasons: ["low confidence"] },
      ...guesses.filter((g) => g.label !== "unknown"),
    ];
  } else if (
    best.label !== "unknown" &&
    second &&
    second.label !== "unknown" &&
    best.confidence - second.confidence < GAP
  ) {
    guesses = [
      { label: "unknown", confidence: 1, reasons: ["ambiguous drawing"] },
      ...guesses.filter((g) => g.label !== "unknown"),
    ];
  }

  if (guesses[0]?.label === "house" && guesses[0].confidence < 0.42) {
    guesses = [
      {
        label: "unknown",
        confidence: 1,
        reasons: ["house not confident enough"],
      },
      ...guesses.filter((g) => g.label !== "unknown"),
    ];
  }

  if (guesses[0]?.label === "sun" && loops < 1 && !spokes) {
    guesses = [
      { label: "unknown", confidence: 1, reasons: ["sun missing core structure"] },
      ...guesses.filter((g) => g.label !== "unknown"),
    ];
  }

  if (guesses[0]?.label === "balloon" && vSegs < 1) {
    guesses = [
      { label: "unknown", confidence: 1, reasons: ["balloon missing string signal"] },
      ...guesses.filter((g) => g.label !== "unknown"),
    ];
  }

  if (
    guesses[0]?.label === "butterfly" &&
    (loops < 2 || balance < 0.78 || bottomDensity > 0.42 || guesses[0].confidence < 0.48)
  ) {
    guesses = [
      { label: "unknown", confidence: 1, reasons: ["butterfly not confident enough"] },
      ...guesses.filter((g) => g.label !== "unknown"),
    ];
  }

  if (
    guesses[0]?.label === "waves" &&
    (peaks < 10 || loops >= 1 || guesses[0].confidence < 0.48)
  ) {
    guesses = [
      { label: "unknown", confidence: 1, reasons: ["waves not confident enough"] },
      ...guesses.filter((g) => g.label !== "unknown"),
    ];
  }

  if (
    guesses[0]?.label === "ball" &&
    (loops < 1 || dSegs >= 2 || (bb.cy < 0.42 && bottomDensity < 0.28) || guesses[0].confidence < 0.46)
  ) {
    guesses = [
      { label: "unknown", confidence: 1, reasons: ["ball not confident enough"] },
      ...guesses.filter((g) => g.label !== "unknown"),
    ];
  }

  if (
    guesses[0]?.label === "door" &&
    (vSegs < 2 || hSegs < 2 || ar <= 0.3 || ar >= 1.05 || roof || guesses[0].confidence < 0.44)
  ) {
    guesses = [
      {
        label: "unknown",
        confidence: 1,
        reasons: ["door not confident enough"],
      },
      ...guesses.filter((g) => g.label !== "unknown"),
    ];
  }

  return { guesses, bbox: bb };
}
