// ai/drawingSceneHeuristics.ts
// Heuristics-only "scene detector" + procedural animation overlay.
// Works even if everything is one color (#2563eb), but gets much better with real colors.

export type MiniStroke = { color: string; path: Array<[number, number]> };
export type InputStroke = { color: string; path: Array<[number, number]> };

type BBox = { minX: number; minY: number; maxX: number; maxY: number };
type Scene = {
  hasSky: boolean;
  hasGround: boolean;
  sunCenter?: [number, number];
  cloudCenters: Array<[number, number]>;
  houseCenter?: [number, number];
  chimneyTop?: [number, number];
  palette: {
    sky: string;
    sun: string;
    cloud: string;
    smoke: string;
    sparkle: string;
    ground: string;
  };
  primaryInk: string;
};

function clamp01(n: number) {
  return Math.max(0, Math.min(1, n));
}

function safeColor(c?: string) {
  return typeof c === "string" && c.trim().length ? c : "#2563eb";
}

function bboxOfPath(path: Array<[number, number]>): BBox {
  let minX = 1, minY = 1, maxX = 0, maxY = 0;
  for (const [x, y] of path) {
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  }
  return { minX, minY, maxX, maxY };
}

function centerOfBBox(b: BBox): [number, number] {
  return [(b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2];
}

function boxW(b: BBox) {
  return Math.max(0, b.maxX - b.minX);
}
function boxH(b: BBox) {
  return Math.max(0, b.maxY - b.minY);
}
function boxArea(b: BBox) {
  return boxW(b) * boxH(b);
}

function pathLength(path: Array<[number, number]>) {
  let L = 0;
  for (let i = 1; i < path.length; i++) {
    const [ax, ay] = path[i - 1];
    const [bx, by] = path[i];
    const dx = bx - ax;
    const dy = by - ay;
    L += Math.hypot(dx, dy);
  }
  return L;
}

function roughCircleScore(path: Array<[number, number]>) {
  // Returns 0..1 — higher means "more circle-ish"
  if (path.length < 8) return 0;
  const b = bboxOfPath(path);
  const w = boxW(b);
  const h = boxH(b);
  if (w < 0.08 || h < 0.08) return 0;

  const aspect = Math.min(w, h) / Math.max(w, h);
  // if aspect ~1 -> good
  let score = aspect;

  // bonus if path "loops" (start close to end)
  const [sx, sy] = path[0];
  const [ex, ey] = path[path.length - 1];
  const endDist = Math.hypot(ex - sx, ey - sy);
  score *= endDist < 0.08 ? 1 : 0.6;

  // ensure size reasonable
  const area = boxArea(b);
  if (area > 0.45) score *= 0.4; // too big, probably sky scribble
  return clamp01(score);
}

function isTopRegion(cy: number) {
  return cy < 0.45;
}
function isBottomRegion(cy: number) {
  return cy > 0.62;
}

function hash01(n: number) {
  // deterministic pseudo-random in [0,1)
  const x = Math.sin(n) * 10000;
  return x - Math.floor(x);
}

function pickPrimaryInk(strokes: InputStroke[]) {
  // choose most frequent/longest color
  const map = new Map<string, number>();
  for (const s of strokes) {
    const c = safeColor(s.color);
    map.set(c, (map.get(c) ?? 0) + pathLength(s.path));
  }
  let best = "#2563eb";
  let bestVal = -1;
  for (const [k, v] of map.entries()) {
    if (v > bestVal) {
      bestVal = v;
      best = k;
    }
  }
  return best;
}

export function analyzeDrawingToScene(strokes: InputStroke[], nowTs: number): Scene {
  const primaryInk = pickPrimaryInk(strokes);

  // default palette (works even with single-color drawings)
  const palette = {
    sky: "#60a5fa",      // light blue
    sun: "#fbbf24",      // amber
    cloud: "#e5e7eb",    // light gray
    smoke: "#cbd5e1",    // slate
    sparkle: "#a78bfa",  // purple
    ground: "#34d399",   // green
  };

  // Detect broad scribbles near top/bottom that cover width -> sky/ground.
  let hasSky = false;
  let hasGround = false;

  // Detect sun: circle-ish in top region
  let bestSunScore = 0;
  let sunCenter: [number, number] | undefined;

  // Detect clouds: blob-ish in top region (wide-ish + not too tall)
  const cloudCenters: Array<[number, number]> = [];

  // Detect house: mid/bottom region big-ish rectangle-ish
  let houseCenter: [number, number] | undefined;
  let bestHouseArea = 0;

  // Detect chimney: small-ish stroke near top of house
  let chimneyTop: [number, number] | undefined;

  const strokeInfos = strokes
    .filter((s) => Array.isArray(s.path) && s.path.length >= 2)
    .map((s) => {
      const b = bboxOfPath(s.path);
      const c = centerOfBBox(b);
      const w = boxW(b);
      const h = boxH(b);
      const L = pathLength(s.path);
      return { s, b, c, w, h, L };
    });

  for (const info of strokeInfos) {
    const { b, c, w, h, L } = info;
    const [cx, cy] = c;

    // sky scribble
    if (isTopRegion(cy) && w > 0.65 && h > 0.18) hasSky = true;

    // ground scribble
    if (isBottomRegion(cy) && w > 0.65 && h > 0.12) hasGround = true;

    // sun
    const circle = roughCircleScore(info.s.path);
    if (circle > bestSunScore && isTopRegion(cy)) {
      bestSunScore = circle;
      sunCenter = c;
    }

    // clouds
    // wide-ish, not too tall, and in top region
    if (isTopRegion(cy) && w > 0.12 && w < 0.65 && h > 0.05 && h < 0.25) {
      // ignore circle-ish (we want sun separate)
      if (circle < 0.55 && L > 0.18) {
        cloudCenters.push(c);
      }
    }

    // house
    // mid-lower region and larger area
    const area = boxArea(b);
    if (cy > 0.45 && cy < 0.85 && area > bestHouseArea && w > 0.18 && h > 0.12) {
      bestHouseArea = area;
      houseCenter = c;
    }
  }

  // chimney top guess: find a small stroke above the house center
  if (houseCenter) {
    const [hx, hy] = houseCenter;
    let best = 0;
    for (const info of strokeInfos) {
      const [cx, cy] = info.c;
      if (cy < hy && Math.abs(cx - hx) < 0.18) {
        const area = boxArea(info.b);
        // small-ish area
        if (area > 0.002 && area < 0.04) {
          const score = (0.05 - area) + (hy - cy);
          if (score > best) {
            best = score;
            chimneyTop = [cx, info.b.minY];
          }
        }
      }
    }
  }

  // if we got too many clouds, keep top 3-ish spaced
  const clouds = cloudCenters
    .slice(0, 5)
    .sort((a, b) => a[0] - b[0])
    .filter((c, i, arr) => {
      if (i === 0) return true;
      const prev = arr[i - 1];
      return Math.abs(c[0] - prev[0]) > 0.08;
    })
    .slice(0, 3);

  // If no clouds found but sky exists, sprinkle 1 cloud at random
  if (clouds.length === 0 && hasSky) {
    const r1 = hash01(nowTs);
    clouds.push([0.25 + r1 * 0.5, 0.18 + hash01(nowTs + 1) * 0.15]);
  }

  // If no sky/ground detected, still allow effects
  return {
    hasSky,
    hasGround,
    sunCenter,
    cloudCenters: clouds,
    houseCenter,
    chimneyTop,
    palette,
    primaryInk,
  };
}

function line(a: [number, number], b: [number, number]): Array<[number, number]> {
  return [a, b];
}

function circle(center: [number, number], r: number, steps = 18): Array<[number, number]> {
  const [cx, cy] = center;
  const pts: Array<[number, number]> = [];
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * Math.PI * 2;
    pts.push([clamp01(cx + Math.cos(t) * r), clamp01(cy + Math.sin(t) * r)]);
  }
  return pts;
}

function puff(center: [number, number], r: number): Array<[number, number]> {
  // small squishy circle
  return circle(center, r, 14);
}

export function buildMagicOverlayFrames(
  scene: Scene,
  frameCount: number,
  fps: number,
  nowTs: number
): MiniStroke[][] {
  const frames: MiniStroke[][] = [];
  const t0 = nowTs / 1000;

  const sparkleColor = scene.palette.sparkle;
  const sunColor = scene.palette.sun;
  const cloudColor = scene.palette.cloud;
  const smokeColor = scene.palette.smoke;

  // sparkles appear even when nothing detected
  const sparkleAnchor: [number, number] =
    scene.houseCenter ?? scene.sunCenter ?? [0.5, 0.55];

  for (let f = 0; f < frameCount; f++) {
    const t = t0 + f / Math.max(1, fps);
    const frame: MiniStroke[] = [];

    // --- Sun shimmer ---
    if (scene.sunCenter) {
      const [sx, sy] = scene.sunCenter;
      const pulse = 0.035 + 0.006 * Math.sin(t * 2.3);
      // ring
      frame.push({ color: sunColor, path: circle([sx, sy], pulse, 20) });

      // rays rotate
      const rays = 8;
      const rayLen = 0.09 + 0.02 * Math.sin(t * 1.7);
      const baseAng = t * 0.9;
      for (let i = 0; i < rays; i++) {
        const ang = baseAng + (i / rays) * Math.PI * 2;
        const ax: [number, number] = [sx + Math.cos(ang) * (pulse + 0.01), sy + Math.sin(ang) * (pulse + 0.01)];
        const bx: [number, number] = [sx + Math.cos(ang) * (pulse + rayLen), sy + Math.sin(ang) * (pulse + rayLen)];
        frame.push({ color: sunColor, path: line(ax, bx) });
      }
    }

    // --- Clouds drift ---
    if (scene.cloudCenters.length) {
      const drift = 0.015 * Math.sin(t * 0.35);
      for (let i = 0; i < scene.cloudCenters.length; i++) {
        const [cx, cy] = scene.cloudCenters[i];
        const wobbleY = 0.01 * Math.sin(t * 0.8 + i);
        const x = clamp01(cx + drift + i * 0.01);
        const y = clamp01(cy + wobbleY);

        // simple cloud: 3 puffs
        frame.push({ color: cloudColor, path: puff([x - 0.05, y + 0.01], 0.03) });
        frame.push({ color: cloudColor, path: puff([x, y], 0.04) });
        frame.push({ color: cloudColor, path: puff([x + 0.05, y + 0.012], 0.03) });
      }
    }

    // --- Chimney smoke ---
    const smokeOrigin: [number, number] | undefined =
      scene.chimneyTop ??
      (scene.houseCenter ? [scene.houseCenter[0] + 0.07, scene.houseCenter[1] - 0.10] : undefined);

    if (smokeOrigin) {
      const [ox, oy] = smokeOrigin;
      const puffs = 3;
      for (let i = 0; i < puffs; i++) {
        const rise = (f / frameCount) * (0.18 + i * 0.03);
        const sway = 0.02 * Math.sin(t * 0.9 + i * 1.4);
        const r = 0.018 + i * 0.006;
        const cx = clamp01(ox + sway);
        const cy = clamp01(oy - rise);
        frame.push({ color: smokeColor, path: puff([cx, cy], r) });
      }
    }

    // --- Sparkle trail (always) ---
    // A few sparkles orbit around anchor
    const sparkleCount = 4;
    for (let i = 0; i < sparkleCount; i++) {
      const ang = t * 1.8 + i * 1.3;
      const rad = 0.06 + 0.015 * Math.sin(t * 1.1 + i);
      const x = clamp01(sparkleAnchor[0] + Math.cos(ang) * rad);
      const y = clamp01(sparkleAnchor[1] + Math.sin(ang) * rad * 0.75);
      const s = 0.012;
      // tiny "plus" sparkle
      frame.push({ color: sparkleColor, path: line([x - s, y], [x + s, y]) });
      frame.push({ color: sparkleColor, path: line([x, y - s], [x, y + s]) });
    }

    frames.push(frame);
  }

  return frames;
}
