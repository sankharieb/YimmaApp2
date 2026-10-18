// ai/cartoonBuilder.ts
// ✅ FULL FILE — World Props + Scene Composition + Smart Placement + Connectors
// ✅ FIX: no more "everything becomes one line" (REMOVED per-point clamp after transform)
// ✅ Supports canonical labels (person/sun/house/tree/etc) + magic engine compatibility
// ✅ Keeps emotion-aware prompts + child-written story override foundation
// ✅ FIX: uses "person" (not "face") to match current magicPipeline Subject type
// ✅ NEW: uses sceneRouter for smarter per-drawing routing
// ✅ NEW: uses storygen for stronger per-drawing story continuity
// ✅ NEW: stronger episode-level title + story + storySteps generation
// ✅ NEW: keeps drawing as hero across the whole cartoon package
// ✅ NEW: stronger hero-first ordering
// ✅ NEW: stronger drawing-centered unified story
// ✅ NEW: stronger episode title from hero + mission
// ✅ NEW: safer scene-to-scene continuity without breaking movie output shape
// ✅ NEW: stronger hero continuity lines
// ✅ NEW: stronger step labels tied to hero journey

import type { StoryPiece } from "../data/pieces";
import {
  runMagicOffline,
  type InputStroke,
  type MiniMovie,
  type MiniStroke,
  type Subject,
} from "./magicPipeline";
import { pickMusicTrack, type ServerMode } from "./musicPicker";
import { routeScene, type MiniStrokeIn } from "./sceneRouter";
import { generateStoryFromScene } from "./storygen";

/* ============================
   Helpers
   ============================ */

function clamp01(n: number) {
  return Math.max(0, Math.min(1, n));
}

function clamp(n: number, a: number, b: number) {
  return Math.max(a, Math.min(b, n));
}

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

function uniq<T>(arr: T[]) {
  return Array.from(new Set(arr));
}

function seededJitter(i: number, amt: number) {
  const s = Math.sin(i * 999.123) * 43758.5453;
  const frac = s - Math.floor(s);
  return (frac - 0.5) * 2 * amt;
}

function labelNorm(label: any): string {
  return String(label ?? "unknown").toLowerCase().trim() || "unknown";
}

function cleanText(v: any, max = 160) {
  return String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
}

function humanize(value: string) {
  const text = cleanText(value, 60).toLowerCase();
  if (!text) return "";
  return text
    .split(/[\s_-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function lowerHumanize(value: string) {
  const h = humanize(value);
  return h ? h.charAt(0).toLowerCase() + h.slice(1) : "";
}

function uniqueStrings(values: Array<string | undefined | null>) {
  return Array.from(
    new Set(
      values
        .map((value) => cleanText(value, 80))
        .filter(Boolean)
    )
  );
}

function joinPretty(values: string[]) {
  const clean = values.map((x) => cleanText(x, 40)).filter(Boolean);
  if (clean.length === 0) return "";
  if (clean.length === 1) return clean[0];
  if (clean.length === 2) return `${clean[0]} and ${clean[1]}`;
  return `${clean.slice(0, -1).join(", ")}, and ${clean[clean.length - 1]}`;
}

function lowerFirst(value: string) {
  const text = cleanText(value, 80);
  return text ? text.charAt(0).toLowerCase() + text.slice(1) : "";
}

/* ============================
   Stroke conversions
   ============================ */

function ensureMiniStrokes(p: StoryPiece): MiniStroke[] {
  if (Array.isArray((p as any).miniStrokes) && (p as any).miniStrokes.length) {
    return (p as any).miniStrokes as any;
  }

  const strokes = Array.isArray((p as any).strokes) ? (p as any).strokes : [];
  return strokes
    .filter((s: any) => Array.isArray(s.path) && s.path.length)
    .map((s: any) => ({
      color: s.color || "#111827",
      path: (s.path || []).map(([x, y]: any) => [clamp01(x), clamp01(y)] as any),
      w: clamp01(Number(s.width || 8) / 14 + 0.6),
      opacity: 1,
    }));
}

function toInputStrokes(piece: StoryPiece): InputStroke[] {
  const strokes = Array.isArray((piece as any).strokes) ? (piece as any).strokes : [];
  if (strokes.length) {
    return strokes.map((s: any) => ({
      id: s.id,
      color: s.color,
      width: s.width,
      path: s.path,
    }));
  }

  const mini = ensureMiniStrokes(piece);
  return mini.map((ms, idx) => ({
    id: `ms_${idx}`,
    color: ms.color || "#111827",
    width: 8,
    path: ms.path as any,
  }));
}

function toSceneRouterStrokes(piece: StoryPiece): MiniStrokeIn[] {
  const mini = ensureMiniStrokes(piece);
  return mini.map((ms) => ({
    color: ms.color || "#111827",
    path: Array.isArray(ms.path) ? ms.path : [],
  }));
}

function toSubject(label: string | null | undefined): Subject {
  // Current magicPipeline Subject type:
  // "flower" | "person" | "waves" | "balloon" | "cloud" | "star" | "unknown"
  const v = String(label || "").toLowerCase().trim();

  if (v === "flower") return "flower";
  if (v === "person" || v === "face") return "person";
  if (v === "waves" || v === "wave" || v === "fish") return "waves";
  if (v === "balloon") return "balloon";
  if (v === "cloud") return "cloud";
  if (v === "star") return "star";
  if (v === "sun") return "star";

  return "unknown";
}

/* ============================
   Geometry
   ============================ */

type BBox = {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  cx: number;
  cy: number;
  w: number;
  h: number;
};

function bboxOfStrokes(strokes: MiniStroke[]): BBox {
  let minX = 1;
  let minY = 1;
  let maxX = 0;
  let maxY = 0;
  let any = false;

  for (const s of strokes) {
    const path = Array.isArray(s?.path) ? s.path : [];
    for (const pt of path) {
      const x = clamp01((pt as any)?.[0] ?? 0);
      const y = clamp01((pt as any)?.[1] ?? 0);
      any = true;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }

  if (!any) {
    minX = 0.4;
    minY = 0.4;
    maxX = 0.6;
    maxY = 0.6;
  }

  const w = Math.max(0.001, maxX - minX);
  const h = Math.max(0.001, maxY - minY);
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;

  return { minX, minY, maxX, maxY, cx, cy, w, h };
}

/* ============================
   World layout (SMART)
   ============================ */

type Transform = { sx: number; sy: number; tx: number; ty: number };
type Lane = "sky" | "mid" | "ground" | "water" | "float";

// ✅ CRITICAL FIX: NO per-point clamp after transform.
// We clamp tx/ty in place() so the bbox stays in world bounds.
function applyTransformPath(path: Array<[number, number]>, t: Transform) {
  return path.map(([x, y]) => [x * t.sx + t.tx, y * t.sy + t.ty] as any);
}

function applyTransformFrame(frame: MiniStroke[], t: Transform): MiniStroke[] {
  return frame.map((s) => ({ ...s, path: applyTransformPath(s.path as any, t) }));
}

function laneFromLabel(label: string): Lane {
  if (label === "cloud" || label === "star" || label === "sun" || label === "rainbow") return "sky";
  if (label === "waves" || label === "wave" || label === "fish") return "water";
  if (label === "person" || label === "face" || label === "book") return "mid";
  if (label === "balloon" || label === "butterfly") return "float";
  if (
    label === "flower" ||
    label === "tree" ||
    label === "house" ||
    label === "heart" ||
    label === "mountain"
  ) {
    return "ground";
  }
  return "ground";
}

function laneFromDrawingY(bb: BBox): Lane {
  if (bb.cy >= 0.66) return "ground";
  if (bb.cy <= 0.34) return "sky";
  return "mid";
}

function isSkyLabel(label: string) {
  return label === "cloud" || label === "star" || label === "sun" || label === "rainbow";
}

function isWaterLabel(label: string) {
  return label === "waves" || label === "wave" || label === "fish";
}

function chooseSmartLane(label: string, bb: BBox): Lane {
  const lab = labelNorm(label);
  const byLabel = laneFromLabel(lab);
  const byGeo = laneFromDrawingY(bb);

  if (bb.cy <= 0.3) return "sky";
  if (bb.cy >= 0.72) return "ground";

  if (lab === "unknown") return byGeo;

  if (isSkyLabel(lab) && bb.cy > 0.55) return byGeo;
  if (isWaterLabel(lab) && bb.cy < 0.62) return byGeo;

  if (byLabel !== byGeo && Math.abs(bb.cy - 0.5) > 0.08) return byGeo;

  return byLabel;
}

function buildWorldTransformsBySubject(
  piecesMini: MiniStroke[][],
  labels: string[],
  routedModes?: string[]
) {
  const n = Math.max(1, piecesMini.length);

  const L = 0.06;
  const R = 0.94;
  const T = 0.1;
  const B = 0.9;

  const skyY = 0.22;
  const midY = 0.52;
  const groundY = 0.82;
  const waterY = 0.86;

  function sizeHint(label: string, routedMode?: string) {
    if (label === "person" || label === "face") return { maxH: 0.5, minW: 0.22 };
    if (label === "cloud") return { maxH: 0.3, minW: 0.18 };
    if (label === "waves" || label === "wave" || label === "fish") return { maxH: 0.26, minW: 0.26 };
    if (label === "balloon") return { maxH: 0.42, minW: 0.18 };
    if (label === "star" || label === "sun") return { maxH: 0.2, minW: 0.12 };
    if (label === "flower") return { maxH: 0.32, minW: 0.16 };
    if (label === "tree" || label === "mountain") return { maxH: 0.54, minW: 0.22 };
    if (label === "book") return { maxH: 0.3, minW: 0.18 };
    if (label === "house") return { maxH: 0.5, minW: 0.24 };
    if (routedMode === "brave") return { maxH: 0.52, minW: 0.24 };
    return { maxH: 0.42, minW: 0.24 };
  }

  const items = Array.from({ length: n }).map((_, i) => {
    const mini = piecesMini[i] ?? [];
    const bb = bboxOfStrokes(mini);
    const raw = labelNorm(labels[i]);
    const lane = chooseSmartLane(raw, bb);
    const area = bb.w * bb.h;
    return { i, bb, raw, lane, area, routedMode: routedModes?.[i] };
  });

  const ground = items.filter((x) => x.lane === "ground");
  const sky = items.filter((x) => x.lane === "sky");
  const mid = items.filter((x) => x.lane === "mid");
  const water = items.filter((x) => x.lane === "water");
  const floating = items.filter((x) => x.lane === "float");

  const focal = (ground.length ? ground : items).slice().sort((a, b) => b.area - a.area)[0];

  function spreadXs(count: number, leftPad = 0.12, rightPad = 0.12) {
    if (count <= 1) return [0.5];
    const a = lerp(L, R, leftPad);
    const b = lerp(L, R, 1 - rightPad);
    const out: number[] = [];
    for (let k = 0; k < count; k++) {
      out.push(a + ((b - a) * k) / (count - 1));
    }
    return out;
  }

  const transforms: Transform[] = Array.from({ length: n }).map(() => ({
    sx: 1,
    sy: 1,
    tx: 0,
    ty: 0,
  }));

  function place(
    item: (typeof items)[number],
    targetCx: number,
    targetY: number,
    baseline: "bottom" | "center",
    forceHero = false
  ) {
    const hint = sizeHint(item.raw, item.routedMode);

    const scaleW = hint.minW / item.bb.w;
    const scaleH = hint.maxH / item.bb.h;
    const heroBoost = forceHero ? 1.24 : 1;
    const scale = Math.min(scaleW * heroBoost, scaleH * heroBoost);

    const sx = scale;
    const sy = scale;

    let tx = targetCx - item.bb.cx * sx;
    let ty = baseline === "bottom" ? targetY - item.bb.maxY * sy : targetY - item.bb.cy * sy;

    tx += seededJitter(item.i, forceHero ? 0.004 : 0.014);
    ty += seededJitter(item.i + 77, forceHero ? 0.003 : 0.01);

    const minTx = L - item.bb.minX * sx;
    const maxTx = R - item.bb.maxX * sx;
    const minTy = T - item.bb.minY * sy;
    const maxTy = B - item.bb.maxY * sy;

    tx = clamp(tx, minTx, maxTx);
    ty = clamp(ty, minTy, maxTy);

    transforms[item.i] = { sx, sy, tx, ty };
  }

  if (ground.length) {
    place(focal, 0.5, groundY, "bottom", true);
    const others = ground.filter((x) => x.i !== focal.i).sort((a, b) => b.area - a.area);
    const offsets = [-0.24, 0.24, -0.38, 0.38, -0.12, 0.12, -0.46, 0.46];

    for (let k = 0; k < others.length; k++) {
      const cx = clamp(0.5 + (offsets[k] ?? seededJitter(k, 0.22)), 0.14, 0.86);
      place(others[k], cx, groundY, "bottom");
    }
  }

  if (sky.length) {
    const xs = spreadXs(sky.length, 0.12, 0.12);
    sky.forEach((it, k) => place(it, xs[k], skyY, "center"));
  }

  if (mid.length) {
    const heroMid = mid.slice().sort((a, b) => b.area - a.area)[0];
    const rest = mid.filter((it) => it.i !== heroMid?.i);
    if (heroMid) {
      place(heroMid, 0.5, midY, "center", !ground.length);
    }
    const xs = spreadXs(rest.length, 0.2, 0.2);
    rest.forEach((it, k) => {
      const cx = rest.length === 1 ? (xs[k] < 0.5 ? 0.28 : 0.72) : xs[k];
      place(it, cx, midY, "center");
    });
  }

  if (water.length) {
    const xs = spreadXs(water.length, 0.12, 0.12);
    water.forEach((it, k) => place(it, xs[k], waterY, "bottom"));
  }

  if (floating.length) {
    const xs = spreadXs(floating.length, 0.18, 0.18);
    const floatY = lerp(skyY, midY, 0.35);
    floating.forEach((it, k) => place(it, xs[k], floatY, "center"));
  }

  for (const it of items) {
    const t = transforms[it.i];
    if (t.tx === 0 && t.ty === 0) {
      place(it, 0.5, midY, "center");
    }
  }

  return transforms;
}

/* ============================
   Background + connectors + props
   ============================ */

function makeBackgroundStrokes(
  hasWaves: boolean,
  hasStars: boolean,
  dominantMode: "calm" | "playful" | "brave" | "curious"
): MiniStroke[] {
  const skyColor =
    dominantMode === "brave"
      ? "#FDE68A"
      : dominantMode === "curious"
      ? "#C7D2FE"
      : "#93C5FD";

  const groundColor =
    dominantMode === "playful"
      ? "#BBF7D0"
      : dominantMode === "brave"
      ? "#FCA5A5"
      : "#86EFAC";

  const sunColor = dominantMode === "curious" ? "#E9D5FF" : "#FDE68A";
  const waterColor = dominantMode === "curious" ? "#818CF8" : "#60A5FA";

  const groundY = 0.82;

  const horizon: MiniStroke = {
    color: groundColor,
    w: 1,
    opacity: 0.22,
    path: [
      [0.02, groundY],
      [0.98, groundY],
    ] as any,
  };

  const skyArc1: MiniStroke = {
    color: skyColor,
    w: 1,
    opacity: 0.16,
    path: [
      [0.1, 0.2],
      [0.35, 0.15],
      [0.6, 0.22],
      [0.86, 0.15],
    ] as any,
  };

  const skyArc2: MiniStroke = {
    color: skyColor,
    w: 1,
    opacity: 0.12,
    path: [
      [0.08, 0.32],
      [0.32, 0.26],
      [0.55, 0.33],
      [0.88, 0.27],
    ] as any,
  };

  const sun: MiniStroke = {
    color: sunColor,
    w: 1,
    opacity: 0.16,
    path: [
      [0.78, 0.1],
      [0.82, 0.08],
      [0.86, 0.1],
      [0.82, 0.12],
      [0.78, 0.1],
    ] as any,
  };

  const waterline: MiniStroke = {
    color: waterColor,
    w: 1,
    opacity: hasWaves ? 0.18 : 0,
    path: [
      [0.04, 0.86],
      [0.2, 0.855],
      [0.36, 0.865],
      [0.52, 0.855],
      [0.68, 0.865],
      [0.84, 0.855],
      [0.96, 0.86],
    ] as any,
  };

  const sparkles: MiniStroke[] = !hasStars
    ? []
    : [
        { color: "#E0E7FF", w: 1, opacity: 0.18, path: [[0.12, 0.14], [0.121, 0.141]] as any },
        { color: "#E0E7FF", w: 1, opacity: 0.16, path: [[0.24, 0.18], [0.241, 0.181]] as any },
        { color: "#E0E7FF", w: 1, opacity: 0.14, path: [[0.4, 0.12], [0.401, 0.121]] as any },
        { color: "#E0E7FF", w: 1, opacity: 0.16, path: [[0.58, 0.16], [0.581, 0.161]] as any },
        { color: "#E0E7FF", w: 1, opacity: 0.14, path: [[0.66, 0.11], [0.661, 0.111]] as any },
      ];

  return [skyArc1, skyArc2, sun, ...sparkles, horizon, waterline];
}

function makeGroundPathConnector(): MiniStroke {
  return {
    color: "#A78BFA",
    w: 1,
    opacity: 0.12,
    path: [
      [0.06, 0.81],
      [0.18, 0.79],
      [0.32, 0.81],
      [0.46, 0.78],
      [0.62, 0.81],
      [0.78, 0.79],
      [0.94, 0.81],
    ] as any,
  };
}

function makeBalloonString(x: number, yTop: number, yBottom: number): MiniStroke {
  return {
    color: "#9CA3AF",
    w: 1,
    opacity: 0.2,
    path: [
      [x, yTop],
      [x + 0.01, lerp(yTop, yBottom, 0.45)],
      [x - 0.01, lerp(yTop, yBottom, 0.75)],
      [x, yBottom],
    ] as any,
  };
}

function makeSunRays(): MiniStroke[] {
  const c = "#FDE68A";
  const o = 0.14;
  return [
    { color: c, w: 1, opacity: o, path: [[0.82, 0.1], [0.9, 0.08]] as any },
    { color: c, w: 1, opacity: o, path: [[0.83, 0.11], [0.92, 0.12]] as any },
    { color: c, w: 1, opacity: o, path: [[0.81, 0.12], [0.88, 0.16]] as any },
  ];
}

function makeBreezeLines(): MiniStroke[] {
  const c = "#93C5FD";
  const o = 0.1;
  return [
    { color: c, w: 1, opacity: o, path: [[0.18, 0.26], [0.26, 0.25], [0.34, 0.26]] as any },
    { color: c, w: 1, opacity: o, path: [[0.42, 0.2], [0.5, 0.19], [0.58, 0.2]] as any },
  ];
}

function makeGrassBlades(): MiniStroke[] {
  const c = "#22C55E";
  const o = 0.1;
  const y = 0.82;
  return [
    { color: c, w: 1, opacity: o, path: [[0.14, y], [0.145, y - 0.03]] as any },
    { color: c, w: 1, opacity: o, path: [[0.18, y], [0.175, y - 0.025]] as any },
    { color: c, w: 1, opacity: o, path: [[0.22, y], [0.225, y - 0.028]] as any },
    { color: c, w: 1, opacity: o, path: [[0.7, y], [0.705, y - 0.03]] as any },
    { color: c, w: 1, opacity: o, path: [[0.74, y], [0.735, y - 0.025]] as any },
    { color: c, w: 1, opacity: o, path: [[0.78, y], [0.785, y - 0.028]] as any },
  ];
}

function makeTinyBoat(): MiniStroke[] {
  const c = "#111827";
  const o = 0.08;
  return [
    { color: c, w: 1, opacity: o, path: [[0.52, 0.84], [0.58, 0.84]] as any },
    { color: c, w: 1, opacity: o, path: [[0.53, 0.84], [0.55, 0.8]] as any },
    { color: c, w: 1, opacity: o, path: [[0.55, 0.8], [0.58, 0.83]] as any },
    { color: c, w: 1, opacity: o, path: [[0.52, 0.84], [0.54, 0.86], [0.58, 0.84]] as any },
  ];
}

function makeShootingStar(): MiniStroke[] {
  const c = "#E0E7FF";
  const o = 0.12;
  return [
    { color: c, w: 1, opacity: o, path: [[0.18, 0.14], [0.28, 0.1]] as any },
    { color: c, w: 1, opacity: o, path: [[0.17, 0.15], [0.18, 0.14]] as any },
  ];
}

function makeSpeechBubbleHint(): MiniStroke[] {
  const c = "#9CA3AF";
  const o = 0.1;
  return [
    { color: c, w: 1, opacity: o, path: [[0.58, 0.46], [0.66, 0.45], [0.72, 0.48]] as any },
    { color: c, w: 1, opacity: o, path: [[0.72, 0.48], [0.66, 0.5], [0.58, 0.46]] as any },
    { color: c, w: 1, opacity: o, path: [[0.6, 0.5], [0.58, 0.53]] as any },
  ];
}

function makeBookSparkleProps(): MiniStroke[] {
  const c = "#FDE68A";
  const o = 0.12;
  return [
    { color: c, w: 1, opacity: o, path: [[0.38, 0.42], [0.381, 0.421]] as any },
    { color: c, w: 1, opacity: o, path: [[0.62, 0.34], [0.621, 0.341]] as any },
    { color: c, w: 1, opacity: o, path: [[0.7, 0.46], [0.701, 0.461]] as any },
  ];
}

function makeMountainTrailProps(): MiniStroke[] {
  const c = "#A78BFA";
  const o = 0.08;
  return [
    { color: c, w: 1, opacity: o, path: [[0.34, 0.82], [0.42, 0.72], [0.48, 0.65], [0.54, 0.58]] as any },
  ];
}

function makeHeroHalo(): MiniStroke[] {
  const c = "#FDE68A";
  const o = 0.1;
  return [
    { color: c, w: 1, opacity: o, path: [[0.44, 0.44], [0.5, 0.4], [0.56, 0.44]] as any },
    { color: c, w: 1, opacity: o, path: [[0.43, 0.56], [0.5, 0.6], [0.57, 0.56]] as any },
    { color: c, w: 1, opacity: o, path: [[0.4, 0.5], [0.36, 0.5]] as any },
    { color: c, w: 1, opacity: o, path: [[0.6, 0.5], [0.64, 0.5]] as any },
  ];
}

function makeProps(labels: string[], routedThemes?: string[], hasHero = false): MiniStroke[] {
  const hasCloud = labels.includes("cloud");
  const hasWaves = labels.includes("waves") || labels.includes("wave") || labels.includes("fish");
  const hasStar = labels.includes("star") || labels.includes("sun") || labels.includes("moon");
  const hasFlower = labels.includes("flower") || labels.includes("tree");
  const hasPerson = labels.includes("person") || labels.includes("face") || labels.includes("heart");
  const hasBook = labels.includes("book");
  const hasMountain = labels.includes("mountain");

  const out: MiniStroke[] = [];
  if (hasCloud) out.push(...makeSunRays(), ...makeBreezeLines());
  if (hasFlower) out.push(...makeGrassBlades());
  if (hasWaves) out.push(...makeTinyBoat());
  if (hasStar) out.push(...makeShootingStar());
  if (hasPerson) out.push(...makeSpeechBubbleHint());
  if (hasBook) out.push(...makeBookSparkleProps());
  if (hasMountain) out.push(...makeMountainTrailProps());
  if (hasHero) out.push(...makeHeroHalo());

  if (Array.isArray(routedThemes) && routedThemes.includes("friendship")) {
    out.push(...makeSpeechBubbleHint());
  }

  return out;
}

/* ============================
   Reveal
   ============================ */

function cropStrokePathProgress(path: Array<[number, number]>, pct: number) {
  const p = clamp01(pct);
  if (!path.length) return path;
  const take = Math.max(2, Math.round(path.length * p));
  return path.slice(0, Math.min(path.length, take));
}

function buildWorldRevealFrames(
  piecesMini: MiniStroke[][],
  transforms: Transform[],
  heroIndex: number,
  fps: number,
  revealSeconds: number,
  bg: MiniStroke[],
  connectors: MiniStroke[],
  props: MiniStroke[]
) {
  const steps = Math.max(24, Math.round(revealSeconds * fps));
  const frames: MiniStroke[][] = [];

  for (let i = 0; i < steps; i++) {
    const p = steps === 1 ? 1 : i / (steps - 1);
    const world: MiniStroke[] = [...bg, ...props, ...connectors];

    for (let k = 0; k < piecesMini.length; k++) {
      const base = piecesMini[k] ?? [];
      const t = transforms[k] ?? transforms[0];
      const revealProgress = k === heroIndex ? clamp01(p * 1.08) : clamp01((p - 0.12) / 0.88);

      const partial: MiniStroke[] = base.map((s) => ({
        ...s,
        opacity: typeof s.opacity === "number" ? s.opacity : 1,
        path: cropStrokePathProgress(s.path as any, revealProgress) as any,
      }));

      world.push(...applyTransformFrame(partial, t));
    }

    frames.push(world);
  }

  return frames;
}

/* ============================
   Story
   ============================ */

type EmotionProfile = { gentle: boolean };

function inferEmotionProfile(labels: string[], routedModes?: string[]): EmotionProfile {
  const gentle =
    labels.includes("person") ||
    labels.includes("face") ||
    labels.includes("heart") ||
    (Array.isArray(routedModes) && routedModes.includes("calm"));

  return { gentle };
}

type PerPieceStory = {
  title: string;
  intro: string;
  middle: string;
  ending: string;
  full: string;
  inferredSubject: string;
  backgroundLabel: string;
  mascotLabel: string;
  objectLabels: string[];
  detectedIntent: string;
};

function buildPerPieceStories(
  pieces: StoryPiece[],
  routedThemes: string[],
  routedModes: string[]
): PerPieceStory[] {
  return pieces.map((piece, idx) => {
    const rawLabel = labelNorm((piece as any).subjectLabel);
    const displayTitle =
      cleanText((piece as any).title, 80) ||
      cleanText((piece as any).label, 80) ||
      humanize(rawLabel) ||
      `Drawing ${idx + 1}`;

    const prompt =
      cleanText((piece as any).prompt, 180) ||
      cleanText((piece as any).subtitle, 180) ||
      cleanText((piece as any).storyPrompt, 180);

    const description =
      cleanText((piece as any).description, 180) ||
      cleanText((piece as any).subtitle, 180) ||
      cleanText((piece as any).storyLine, 180);

    const labels = uniqueStrings([
      rawLabel,
      routedThemes[idx],
      routedModes[idx],
      ...(Array.isArray((piece as any).labels) ? (piece as any).labels : []),
    ]);

    return generateStoryFromScene({
      title: displayTitle || undefined,
      subtitle: cleanText((piece as any).subtitle, 180) || undefined,
      prompt: prompt || undefined,
      description: description || undefined,
      labels,
      goal: cleanText((piece as any).goal, 120) || undefined,
    });
  });
}

function chooseHeroIndex(
  piecesMini: MiniStroke[][],
  labels: string[],
  perPieceStories: PerPieceStory[],
  routedThemes: string[],
  routedModes: string[]
) {
  let bestIndex = 0;
  let bestScore = -Infinity;

  for (let i = 0; i < piecesMini.length; i++) {
    const bb = bboxOfStrokes(piecesMini[i] ?? []);
    const label = labelNorm(labels[i]);
    const story = perPieceStories[i];
    const area = bb.w * bb.h;
    const centeredness = 1 - Math.abs(bb.cx - 0.5);
    const directness =
      story?.detectedIntent && story.detectedIntent !== "unknown" ? 0.25 : 0;
    const meaningWeight = story?.objectLabels?.length ? 0.08 : 0;
    const braveBoost = routedModes[i] === "brave" ? 0.08 : 0;
    const friendshipBoost = routedThemes[i] === "friendship" ? 0.05 : 0;
    const titleBoost = story?.title ? 0.06 : 0;

    let semanticBoost = 0;
    if (label === "person" || label === "face") semanticBoost += 0.32;
    else if (label === "house" || label === "tree" || label === "book" || label === "heart") semanticBoost += 0.22;
    else if (label === "flower" || label === "balloon") semanticBoost += 0.16;
    else if (label === "cloud" || label === "star" || label === "sun") semanticBoost += 0.1;

    const score =
      area * 2.4 +
      centeredness * 0.9 +
      semanticBoost +
      directness +
      meaningWeight +
      braveBoost +
      friendshipBoost +
      titleBoost;

    if (score > bestScore) {
      bestScore = score;
      bestIndex = i;
    }
  }

  return bestIndex;
}

function orderHeroFirst<T>(items: T[], heroIndex: number): T[] {
  if (!items.length) return items;
  if (heroIndex <= 0 || heroIndex >= items.length) return items.slice();
  return [items[heroIndex], ...items.slice(0, heroIndex), ...items.slice(heroIndex + 1)];
}

function buildHeroContinuityLine(
  heroDisplay: string,
  heroIntent: string,
  heroWorld: string,
  heroObjects: string
) {
  const subject = cleanText(heroDisplay, 60) || "drawing";
  const intent = cleanText(heroIntent, 40);
  const world = cleanText(heroWorld, 40);
  const objects = cleanText(heroObjects, 80);

  if (intent && intent !== "unknown" && world && objects) {
    return `Your ${subject} keeps leading the story through ${intent.toLowerCase()} in ${world.toLowerCase()}, with ${objects.toLowerCase()} helping the world feel real.`;
  }

  if (intent && intent !== "unknown" && world) {
    return `Your ${subject} keeps leading the story through ${intent.toLowerCase()} in ${world.toLowerCase()}.`;
  }

  if (world && objects) {
    return `Your ${subject} stays at the center while ${world.toLowerCase()} and ${objects.toLowerCase()} grow around it.`;
  }

  if (world) {
    return `Your ${subject} stays at the center while the world around it settles into ${world.toLowerCase()}.`;
  }

  return `Your ${subject} stays at the center while the world around it becomes clearer and more connected.`;
}

function buildUnifiedStory(
  kidName: string,
  subjects: string[],
  profile: EmotionProfile,
  childStoryText: string | undefined,
  perPieceStories: PerPieceStory[],
  routedThemes: string[],
  routedModes: string[],
  heroIndex: number
) {
  const orderedSubjects = orderHeroFirst(subjects, heroIndex);
  const orderedStories = orderHeroFirst(perPieceStories, heroIndex);

  const safe = orderedSubjects.filter(Boolean).map((s) => String(s).toLowerCase());
  const cleaned = safe.map((s) => (s === "unknown" ? "mystery" : s));
  const unique = uniq(cleaned).slice(0, 6);

  const heroStory = orderedStories[0];
  const heroName =
    cleanText(heroStory?.inferredSubject, 60) ||
    orderedSubjects[0] ||
    "drawing";
  const heroDisplay = lowerHumanize(heroName) || "drawing";
  const subjectLine =
    unique.length === 0
      ? "your drawings"
      : unique.length === 1
      ? `your ${unique[0]}`
      : `your ${unique.slice(0, -1).join(", ")} and ${unique[unique.length - 1]}`;

  const introLine = heroStory?.intro
    ? heroStory.intro
    : profile.gentle
    ? `Okay ${kidName}… welcome to your world.`
    : `Okay ${kidName}… welcome to your world!`;

  const middleLines = orderedStories
    .slice(0, 3)
    .map((story) => story.middle)
    .filter(Boolean)
    .slice(0, 2);

  const endingLine =
    orderedStories[orderedStories.length - 1]?.ending ||
    (profile.gentle
      ? `You decide what everything means.`
      : `Tell me: who lives here, and what is the mission today?`);

  const themeLine = joinPretty(uniq(routedThemes.filter(Boolean).slice(0, 3)));
  const modeLine = joinPretty(uniq(routedModes.filter(Boolean).slice(0, 3)));
  const heroIntent = cleanText(heroStory?.detectedIntent, 40);
  const heroWorld = cleanText(heroStory?.backgroundLabel, 40);
  const heroObjects = joinPretty(heroStory?.objectLabels || []);
  const continuityLine = buildHeroContinuityLine(
    heroDisplay,
    heroIntent,
    heroWorld,
    heroObjects
  );

  const defaultStory = [
    introLine,
    `The story stays centered on your ${heroDisplay}.`,
    unique.length
      ? `All of ${subjectLine} share the same sky and the same ground, but your ${heroDisplay} leads the journey.`
      : `All of your drawings share the same sky and the same ground, and your ${heroDisplay} leads the journey.`,
    continuityLine,
    themeLine ? `This world carries themes of ${themeLine}.` : "",
    modeLine ? `The feeling of the episode moves through ${modeLine}.` : "",
    ...middleLines,
    endingLine,
  ]
    .filter(Boolean)
    .join("\n\n");

  const story =
    String(childStoryText || "").trim().length > 0
      ? String(childStoryText).trim()
      : defaultStory;

  const storySteps = profile.gentle
    ? [
        `Okay ${kidName}… what is the name of this world?`,
        `How should the ${heroDisplay} feel in this story?`,
        `What happens around the ${heroDisplay} next?`,
      ]
    : [
        `Okay ${kidName}… what is the name of this world?`,
        `Is the ${heroDisplay} the hero — or is it guiding the mission?`,
        `Awesome. What happens around the ${heroDisplay} next?`,
      ];

  return { story, storySteps };
}

function buildEpisodeTitle(
  labels: string[],
  perPieceStories: PerPieceStory[],
  routedThemes: string[],
  heroIndex: number
) {
  const hero = perPieceStories[heroIndex] || perPieceStories[0];
  const heroSubject = cleanText(hero?.inferredSubject, 60) || labels[heroIndex] || labels[0] || "";
  const heroDisplay = humanize(heroSubject) || "Drawing";
  const firstTheme = humanize(routedThemes[heroIndex] || routedThemes.find(Boolean) || "story");
  const heroIntent = cleanText(hero?.detectedIntent, 40);

  if (hero?.title) {
    return hero.title;
  }

  if (heroDisplay && heroIntent && heroIntent !== "unknown") {
    return `${heroDisplay} and ${humanize(heroIntent)}`;
  }

  if (heroDisplay && firstTheme) {
    return `${heroDisplay} and ${firstTheme}`;
  }

  if (heroDisplay) {
    return `${heroDisplay} Story`;
  }

  return "My Cartoon World";
}

function buildEpisodeStepLabels(
  heroStories: PerPieceStory[],
  heroLabels: string[]
): string[] {
  const first = heroStories[0];
  const last = heroStories[Math.max(0, heroStories.length - 1)];
  const heroSubject =
    cleanText(first?.inferredSubject, 40) ||
    cleanText(heroLabels[0], 40) ||
    "Hero";

  const opening =
    cleanText(first?.title, 36) ||
    `${humanize(heroSubject)} Begins`;

  const middle =
    cleanText(first?.detectedIntent, 36) && cleanText(first?.detectedIntent, 36) !== "unknown"
      ? humanize(cleanText(first?.detectedIntent, 36))
      : "World Grows";

  const ending =
    cleanText(last?.title, 36) ||
    `${humanize(heroSubject)} Shines`;

  return [opening, middle, ending].map((label) => cleanText(label, 36) || "Scene");
}

/* ============================
   Public API
   ============================ */

export type BuildCartoonOptions = {
  kidName: string;
  mode?: "calm" | "active" | "creative";
  serverMode?: ServerMode;
  fps?: number;
  includeReveal?: boolean;
  revealSeconds?: number;
  magicSeconds?: number;
  pauseSeconds?: number;
  childStoryText?: string;
};

export function buildCartoonMovie(pieces: StoryPiece[], opts: BuildCartoonOptions): MiniMovie {
  const fps = opts.fps ?? 22;
  const includeReveal = opts.includeReveal ?? true;

  const revealSeconds = opts.revealSeconds ?? 2.2;
  const magicSeconds = opts.magicSeconds ?? 7.5;
  const pauseSeconds = opts.pauseSeconds ?? 0.35;

  const pauseTake = Math.max(0, Math.round(pauseSeconds * fps));
  const magicTake = Math.max(28, Math.round(magicSeconds * fps));

  const safePieces = Array.isArray(pieces) ? pieces.filter(Boolean) : [];

  const labels = safePieces.map((p) => labelNorm((p as any).subjectLabel));
  const piecesMini: MiniStroke[][] = safePieces.map((p) => ensureMiniStrokes(p));

  const routes = safePieces.map((piece) =>
    routeScene(toSceneRouterStrokes(piece), opts.kidName || "friend")
  );

  const routedModes = routes.map((route) => route.mode);
  const routedThemes = routes.map((route) => route.theme);
  const routedServerModes = routes.map((route) => route.serverMode);

  const dominantServerMode = routedServerModes[0] || opts.serverMode || "magic";
  const dominantMode =
    routedModes[0] === "brave"
      ? "brave"
      : routedModes[0] === "playful"
      ? "playful"
      : routedModes[0] === "curious"
      ? "curious"
      : "calm";

  const perPieceStories = buildPerPieceStories(safePieces, routedThemes, routedModes);
  const heroIndex = chooseHeroIndex(piecesMini, labels, perPieceStories, routedThemes, routedModes);

  const heroFirstPiecesMini = orderHeroFirst(piecesMini, heroIndex);
  const heroFirstLabels = orderHeroFirst(labels, heroIndex);
  const heroFirstRoutesModes = orderHeroFirst(routedModes, heroIndex);
  const heroFirstRoutesThemes = orderHeroFirst(routedThemes, heroIndex);
  const heroFirstRoutesServerModes = orderHeroFirst(routedServerModes, heroIndex);
  const heroFirstSafePieces = orderHeroFirst(safePieces, heroIndex);
  const heroFirstStories = orderHeroFirst(perPieceStories, heroIndex);

  const transforms = buildWorldTransformsBySubject(
    heroFirstPiecesMini,
    heroFirstLabels,
    heroFirstRoutesModes
  );

  const hasWaves = heroFirstLabels.includes("waves") || heroFirstLabels.includes("wave") || heroFirstLabels.includes("fish");
  const hasStars =
    heroFirstLabels.includes("star") ||
    heroFirstLabels.includes("sun") ||
    heroFirstLabels.includes("moon") ||
    heroFirstRoutesModes.includes("curious");

  const bg = makeBackgroundStrokes(hasWaves, hasStars, dominantMode);
  const props = makeProps(heroFirstLabels, heroFirstRoutesThemes, true);

  const connectors: MiniStroke[] = [makeGroundPathConnector()];

  for (let i = 0; i < heroFirstLabels.length; i++) {
    if (heroFirstLabels[i] !== "balloon") continue;

    const t = transforms[i];
    const bb = bboxOfStrokes(heroFirstPiecesMini[i] ?? []);
    const balloonCenterX = bb.cx * t.sx + t.tx;
    const balloonBottomY = bb.maxY * t.sy + t.ty;
    const groundY = 0.82;

    connectors.push(makeBalloonString(balloonCenterX, balloonBottomY, groundY));
  }

  const combinedMini = heroFirstPiecesMini.flat();
  const musicTrackId =
    pickMusicTrack(
      opts.serverMode ?? (dominantServerMode as any),
      combinedMini as any
    ) || "happy";

  const profile = inferEmotionProfile(heroFirstLabels, heroFirstRoutesModes);

  const subjectsForStory = heroFirstStories.map((story, idx) =>
    cleanText(story.inferredSubject, 60) || heroFirstLabels[idx] || "unknown"
  );

  const { story, storySteps } = buildUnifiedStory(
    opts.kidName,
    subjectsForStory,
    profile,
    opts.childStoryText,
    heroFirstStories,
    heroFirstRoutesThemes,
    heroFirstRoutesModes,
    0
  );

  const title = buildEpisodeTitle(heroFirstLabels, heroFirstStories, heroFirstRoutesThemes, 0);

  const perPieceMagic: { frames: MiniStroke[][]; t: Transform }[] = heroFirstSafePieces.map((p, idx) => {
    const input = toInputStrokes(p);
    const inferredSubject = heroFirstStories[idx]?.inferredSubject || heroFirstLabels[idx];
    const subj = toSubject(inferredSubject);

    const result = runMagicOffline(input, {
      mode: opts.mode ?? "creative",
      title:
        heroFirstStories[idx]?.title ||
        ((p as any).subjectLabel ? `Drawing: ${(p as any).subjectLabel}` : "My Drawing"),
      subjectLabel: subj as any,
      serverMode: (heroFirstRoutesServerModes[idx] as any) || opts.serverMode,
    });

    const srcFrames = result.movie.frames || [];
    const srcFps = result.movie.fps || 22;

    const durationSec = srcFrames.length / Math.max(1, srcFps);
    const targetCount = Math.max(1, Math.round(durationSec * fps));
    const mf: MiniStroke[][] = [];

    for (let i = 0; i < targetCount; i++) {
      const t01 = targetCount === 1 ? 0 : i / (targetCount - 1);
      const srcIndex = Math.round(t01 * (srcFrames.length - 1));
      mf.push(srcFrames[Math.max(0, Math.min(srcFrames.length - 1, srcIndex))] ?? []);
    }

    return { frames: mf.length ? mf : [[]], t: transforms[idx] ?? transforms[0] };
  });

  function takeProportionalFrame(frames: MiniStroke[][], t01: number) {
    if (!frames.length) return [];
    const idx = Math.round(clamp01(t01) * (frames.length - 1));
    return frames[Math.max(0, Math.min(frames.length - 1, idx))] ?? [];
  }

  const outFrames: MiniStroke[][] = [];

  if (includeReveal) {
    const revealFrames = buildWorldRevealFrames(
      heroFirstPiecesMini,
      transforms,
      0,
      fps,
      revealSeconds,
      bg,
      connectors,
      props
    );
    outFrames.push(...(revealFrames.length ? revealFrames : [[...bg, ...props, ...connectors]]));

    if (pauseTake && outFrames.length) {
      const last = outFrames[outFrames.length - 1];
      for (let i = 0; i < pauseTake; i++) {
        outFrames.push(last);
      }
    }
  } else {
    const worldStatic: MiniStroke[] = [...bg, ...props, ...connectors];
    for (let k = 0; k < heroFirstPiecesMini.length; k++) {
      worldStatic.push(...applyTransformFrame(heroFirstPiecesMini[k] ?? [], transforms[k] ?? transforms[0]));
    }
    outFrames.push(worldStatic);
  }

  for (let i = 0; i < magicTake; i++) {
    const t01 = magicTake === 1 ? 1 : i / (magicTake - 1);
    const world: MiniStroke[] = [...bg, ...props, ...connectors];

    for (const pp of perPieceMagic) {
      const src = takeProportionalFrame(pp.frames, t01);
      world.push(...applyTransformFrame(src, pp.t));
    }

    outFrames.push(world);
  }

  const frames = outFrames.length ? outFrames : [[...bg, ...props, ...connectors]];
  const stepLabels = buildEpisodeStepLabels(heroFirstStories, heroFirstLabels);

  return {
    title,
    fps,
    frames,
    musicKind: "magic",
    musicTrackId,
    autoSpeak: true,
    showStrokes: true,
    showIcon: false,
    stepLabels: stepLabels.length ? stepLabels : ["World begins", "Everything moves", "Your turn"],
    framesPerStep: Math.max(10, Math.floor(frames.length / Math.max(1, stepLabels.length))),
    story,
    storySteps,
  };
}