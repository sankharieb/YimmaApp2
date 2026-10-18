// domain/drawingSimplify.ts
import type { DrawingPayload, Point, Stroke } from "./drawingTypes";

export type ShapeHint =
  | { kind: "line"; a: Point; b: Point; confidence: number }
  | { kind: "circle"; cx: number; cy: number; r: number; confidence: number }
  | { kind: "rect"; x: number; y: number; w: number; h: number; confidence: number }
  | { kind: "unknown"; confidence: number };

function dist(a: { x: number; y: number }, b: { x: number; y: number }) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.sqrt(dx * dx + dy * dy);
}

function bbox(points: Point[]) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return { minX, minY, maxX, maxY, w: maxX - minX, h: maxY - minY };
}

function simplifyPoints(points: Point[], tolerance = 4): Point[] {
  // lightweight simplification: drop points that are too close to the previous kept point
  if (points.length <= 2) return points;
  const out: Point[] = [points[0]];
  let last = points[0];
  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i];
    if (dist(p, last) >= tolerance) {
      out.push(p);
      last = p;
    }
  }
  out.push(points[points.length - 1]);
  return out;
}

function isClosed(points: Point[], threshold = 18) {
  if (points.length < 6) return false;
  const a = points[0];
  const b = points[points.length - 1];
  return dist(a, b) <= threshold;
}

function fitCircle(points: Point[]) {
  // quick circle estimate: center = average point, radius = average distance to center
  let cx = 0, cy = 0;
  for (const p of points) { cx += p.x; cy += p.y; }
  cx /= points.length;
  cy /= points.length;

  let r = 0;
  for (const p of points) r += dist(p, { x: cx, y: cy });
  r /= points.length;

  // score: how consistent the radius is
  let variance = 0;
  for (const p of points) {
    const d = dist(p, { x: cx, y: cy });
    variance += (d - r) * (d - r);
  }
  variance /= points.length;
  const std = Math.sqrt(variance);

  // map to confidence (smaller std => higher confidence)
  const confidence = Math.max(0, Math.min(1, 1 - std / 20));
  return { cx, cy, r, confidence };
}

function lineConfidence(points: Point[]) {
  if (points.length < 2) return 0;

  const a = points[0];
  const b = points[points.length - 1];
  const ab = dist(a, b);
  if (ab < 25) return 0;

  // compute max perpendicular deviation from line (a->b)
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const denom = Math.sqrt(dx * dx + dy * dy) || 1;

  let maxDev = 0;
  for (const p of points) {
    const dev = Math.abs(dy * p.x - dx * p.y + b.x * a.y - b.y * a.x) / denom;
    if (dev > maxDev) maxDev = dev;
  }

  // tighter => better
  const confidence = Math.max(0, Math.min(1, 1 - maxDev / 14));
  return confidence;
}

function rectConfidence(points: Point[]) {
  // if closed + bounding box is “boxy” + points spend time near edges => higher confidence
  const b = bbox(points);
  if (b.w < 30 || b.h < 30) return 0;

  const aspect = b.w / b.h;
  const aspectScore = 1 - Math.min(1, Math.abs(Math.log(aspect)) / 1.2); // best around 1

  // edge proximity score
  let nearEdges = 0;
  for (const p of points) {
    const dLeft = Math.abs(p.x - b.minX);
    const dRight = Math.abs(p.x - b.maxX);
    const dTop = Math.abs(p.y - b.minY);
    const dBottom = Math.abs(p.y - b.maxY);
    const near = Math.min(dLeft, dRight, dTop, dBottom);
    if (near < 10) nearEdges++;
  }
  const edgeScore = nearEdges / points.length;

  return Math.max(0, Math.min(1, 0.55 * aspectScore + 0.45 * edgeScore));
}

export function detectShapeFromStroke(stroke: Stroke): ShapeHint {
  const pts = simplifyPoints(stroke.points);
  if (pts.length < 2) return { kind: "unknown", confidence: 0 };

  const closed = isClosed(pts);

  const lineConf = closed ? 0 : lineConfidence(pts);

  let circleConf = 0;
  let circle: { cx: number; cy: number; r: number; confidence: number } | null = null;
  if (closed) {
    circle = fitCircle(pts);
    circleConf = circle.confidence;
  }

  const rectConf = closed ? rectConfidence(pts) : 0;

  // pick best
  const best = Math.max(lineConf, circleConf, rectConf);

  if (best === 0) return { kind: "unknown", confidence: 0 };

  if (best === lineConf) {
    return { kind: "line", a: pts[0], b: pts[pts.length - 1], confidence: lineConf };
    }
  if (best === circleConf && circle) {
    return { kind: "circle", cx: circle.cx, cy: circle.cy, r: circle.r, confidence: circleConf };
  }
  // rect
  const b = bbox(pts);
  return { kind: "rect", x: b.minX, y: b.minY, w: b.w, h: b.h, confidence: rectConf };
}

export function detectShapes(payload: DrawingPayload): ShapeHint[] {
  return payload.strokes.map(detectShapeFromStroke);
}
