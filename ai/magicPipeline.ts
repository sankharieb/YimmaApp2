// ai/magicPipeline.ts
// ✅ FULL FILE — Offline-first "Magic" pipeline (v4.3 - canonical subjectLabel support + guaranteed musicTrackId + serverMode-aware)
//
// v4.3 adds vs v4.2:
// ✅ Accepts canonical subject labels (person/house/sun/heart/rainbow/etc.) from Subject Engine / server
// ✅ Maps canonical labels -> internal render subjects without breaking existing cartoons/reveal
// ✅ Keeps guaranteed musicTrackId via pickMusicTrack()
// ✅ Keeps deterministic twinkles per-frame (no teleport/jitter)
// ✅ Keeps subject-locked cartoons + improved anchors
//
// ✅ Required:
// - ai/musicPicker.ts must be your current corrected version (it is)

import { pickMusicTrack, type ServerMode } from "./musicPicker";

export type NPoint = [number, number];

export type InputStroke = {
  id: string;
  color: string;
  width: number; // px hint
  path: NPoint[]; // normalized [0..1]
};

export type MiniStroke = {
  color: string;
  path: NPoint[];
  // AnimPlayer-compatible optional rendering hints
  w?: number; // width hint (0..~2). AnimPlayer maps to px.
  opacity?: number; // 0..1
};

export type MiniMovie = {
  title: string;
  fps: number;
  frames: MiniStroke[][];

  // Music (AnimPlayer supports)
  musicKind?: "reveal" | "magic";
  musicTrackId?: string;

  // Narration (AnimPlayer supports)
  story?: string;
  storySteps?: string[];
  autoSpeak?: boolean;

  // Rendering (AnimPlayer supports)
  showStrokes?: boolean;
  showIcon?: boolean;

  // Optional step info (AnimPlayer supports)
  stepLabels?: string[];
  framesPerStep?: number;
};

export type MagicResult = {
  movie: MiniMovie;
  revealFrames: MiniMovie;
  storyText: string;
  beats: [string, string, string];
  plan?: AnimPlan;
};

type RNG = () => number;

function clamp01(n: number) {
  return Math.max(0, Math.min(1, n));
}
function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

function hashStr(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function makeRng(seed: number): RNG {
  // mulberry32
  return function () {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function dist(a: NPoint, b: NPoint) {
  const dx = a[0] - b[0];
  const dy = a[1] - b[1];
  return Math.sqrt(dx * dx + dy * dy);
}

function toMiniStrokes(strokes: InputStroke[]): MiniStroke[] {
  return strokes
    .filter((s) => s.path && s.path.length >= 2)
    .map((s) => ({
      color: s.color || "#111827",
      path: s.path.map(([x, y]) => [clamp01(x), clamp01(y)]),
      w: clamp01((s.width || 8) / 14) + 0.6,
      opacity: 1,
    }));
}

function bbox(strokes: MiniStroke[]) {
  let minX = 1,
    minY = 1,
    maxX = 0,
    maxY = 0;
  let any = false;

  for (const s of strokes) {
    for (const [x, y] of s.path) {
      any = true;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }

  if (!any) {
    return { cx: 0.5, cy: 0.5, w: 0.25, h: 0.25, minX: 0.4, minY: 0.4, maxX: 0.6, maxY: 0.6 };
  }
  const w = Math.max(0.001, maxX - minX);
  const h = Math.max(0.001, maxY - minY);
  return { cx: (minX + maxX) / 2, cy: (minY + maxY) / 2, w, h, minX, minY, maxX, maxY };
}

function estimateLoopRate(strokes: InputStroke[]) {
  let closed = 0;
  let total = 0;

  for (const s of strokes) {
    const p = s?.path ?? [];
    if (p.length < 8) continue;
    total++;
    const a = p[0];
    const b = p[p.length - 1];
    if (!a || !b) continue;
    if (dist(a, b) < 0.06) closed++;
  }

  if (total <= 0) return 0;
  return clamp01(closed / total);
}

function translate(path: NPoint[], dx: number, dy: number): NPoint[] {
  return path.map(([x, y]) => [clamp01(x + dx), clamp01(y + dy)]);
}

function scale(path: NPoint[], cx: number, cy: number, sx: number, sy: number): NPoint[] {
  return path.map(([x, y]) => [clamp01(cx + (x - cx) * sx), clamp01(cy + (y - cy) * sy)]);
}

function rotate(path: NPoint[], cx: number, cy: number, rad: number): NPoint[] {
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return path.map(([x, y]) => {
    const dx = x - cx;
    const dy = y - cy;
    return [clamp01(cx + dx * c - dy * s), clamp01(cy + dx * s + dy * c)];
  });
}

function transformStrokes(
  strokes: MiniStroke[],
  t: { dx?: number; dy?: number; sx?: number; sy?: number; rot?: number }
) {
  const bb = bbox(strokes);
  const cx = bb.cx;
  const cy = bb.cy;

  const dx = t.dx ?? 0;
  const dy = t.dy ?? 0;
  const sx = t.sx ?? 1;
  const sy = t.sy ?? 1;
  const rot = t.rot ?? 0;

  return strokes.map((st) => {
    let p = st.path;
    if (sx !== 1 || sy !== 1) p = scale(p, cx, cy, sx, sy);
    if (rot !== 0) p = rotate(p, cx, cy, rot);
    if (dx !== 0 || dy !== 0) p = translate(p, dx, dy);
    return { ...st, path: p };
  });
}

/* ============================
   Shapes / Actors
   ============================ */

function strokeLine(a: NPoint, b: NPoint, color: string, w = 0.9, opacity = 1): MiniStroke {
  return { color, path: [a, b], w, opacity };
}

function polyline(points: NPoint[], color: string, w = 0.9, opacity = 1): MiniStroke {
  return { color, path: points.map(([x, y]) => [clamp01(x), clamp01(y)]), w, opacity };
}

function circle(
  cx: number,
  cy: number,
  r: number,
  color: string,
  w = 0.8,
  opacity = 1,
  segments = 14
): MiniStroke {
  const path: NPoint[] = [];
  for (let i = 0; i <= segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    path.push([clamp01(cx + Math.cos(a) * r), clamp01(cy + Math.sin(a) * r)]);
  }
  return { color, path, w, opacity };
}

function star(cx: number, cy: number, r: number, color: string, w = 0.9, opacity = 1): MiniStroke {
  const pts: NPoint[] = [];
  const spikes = 5;
  const inner = r * 0.45;
  for (let i = 0; i < spikes * 2; i++) {
    const ang = (i / (spikes * 2)) * Math.PI * 2 - Math.PI / 2;
    const rad = i % 2 === 0 ? r : inner;
    pts.push([clamp01(cx + Math.cos(ang) * rad), clamp01(cy + Math.sin(ang) * rad)]);
  }
  pts.push(pts[0]);
  return { color, path: pts, w, opacity };
}

function heart(cx: number, cy: number, size: number, color: string, w = 0.9, opacity = 1): MiniStroke {
  const path: NPoint[] = [];
  const steps = 20;
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * Math.PI * 2;
    const x = 16 * Math.pow(Math.sin(t), 3);
    const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
    const nx = cx + (x / 34) * size;
    const ny = cy - (y / 34) * size;
    path.push([clamp01(nx), clamp01(ny)]);
  }
  return { color, path, w, opacity };
}

function wavesBand(x0: number, x1: number, y: number, amp: number, phase: number, color = "#3B82F6"): MiniStroke {
  const pts: NPoint[] = [];
  const steps = 26;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = lerp(x0, x1, t);
    const yy = y + Math.sin(t * Math.PI * 2 * 2 + phase) * amp;
    pts.push([x, yy]);
  }
  return polyline(pts, color, 0.9, 0.9);
}

/* ============================
   ✅ Cartoon character layer
   ============================ */

/**
 * blinkOpen: 0..1
 *  - 1 = eyes open
 *  - 0 = eyes closed line
 */
function faceEyesMouth(cx: number, cy: number, size: number, blinkOpen: number): MiniStroke[] {
  const eyeY = cy - size * 0.15;
  const eyeDx = size * 0.18;
  const eyeR = size * 0.06;

  const open = blinkOpen > 0.35;

  const leftEye = open
    ? circle(cx - eyeDx, eyeY, eyeR, "#111827", 0.9, 1, 10)
    : strokeLine([cx - eyeDx - eyeR, eyeY], [cx - eyeDx + eyeR, eyeY], "#111827", 0.9, 1);

  const rightEye = open
    ? circle(cx + eyeDx, eyeY, eyeR, "#111827", 0.9, 1, 10)
    : strokeLine([cx + eyeDx - eyeR, eyeY], [cx + eyeDx + eyeR, eyeY], "#111827", 0.9, 1);

  const mouthY = cy + size * 0.14;
  const mW = size * 0.28;
  const mouth = polyline(
    [
      [cx - mW, mouthY],
      [cx, mouthY + size * 0.07],
      [cx + mW, mouthY],
    ],
    "#111827",
    0.9,
    1
  );

  return [leftEye, rightEye, mouth];
}

function flowerCartoon(cx: number, cy: number, size: number, phase: number, bloom: number): MiniStroke[] {
  const petals: MiniStroke[] = [];
  const petalCount = 6;

  const petalR = size * (0.23 + 0.08 * bloom);
  const ringR = size * (0.26 + 0.06 * bloom);

  for (let i = 0; i < petalCount; i++) {
    const a = (i / petalCount) * Math.PI * 2 + Math.sin(phase) * 0.08;
    const px = cx + Math.cos(a) * ringR;
    const py = cy + Math.sin(a) * ringR;
    petals.push(circle(px, py, petalR, "#EC4899", 0.85, 0.95, 12));
  }

  const center = circle(cx, cy, size * 0.18, "#F59E0B", 0.95, 1, 14);

  const stemTop: NPoint = [cx, cy + size * 0.22];
  const stemBot: NPoint = [cx, cy + size * 0.62];
  const stem = strokeLine(stemTop, stemBot, "#10B981", 0.95, 1);

  const leafL = polyline(
    [
      [cx - size * 0.02, cy + size * 0.42],
      [cx - size * 0.20, cy + size * 0.50],
      [cx - size * 0.04, cy + size * 0.54],
    ],
    "#10B981",
    0.9,
    0.95
  );

  const leafR = polyline(
    [
      [cx + size * 0.02, cy + size * 0.45],
      [cx + size * 0.22, cy + size * 0.55],
      [cx + size * 0.05, cy + size * 0.58],
    ],
    "#10B981",
    0.9,
    0.95
  );

  const blinkOpen = 0.5 + 0.5 * Math.sin(phase * 2.8);
  const face = faceEyesMouth(cx, cy + size * 0.01, size * 0.75, blinkOpen);

  return [...petals, center, stem, leafL, leafR, ...face];
}

function balloonCartoon(cx: number, cy: number, size: number, phase: number): MiniStroke[] {
  const body = circle(cx, cy, size * 0.30, "#EC4899", 0.9, 0.95, 18);
  const knot = polyline(
    [
      [cx - size * 0.06, cy + size * 0.30],
      [cx, cy + size * 0.36],
      [cx + size * 0.06, cy + size * 0.30],
    ],
    "#EC4899",
    0.9,
    0.95
  );

  const wig = Math.sin(phase * 1.6) * size * 0.04;
  const string = polyline(
    [
      [cx, cy + size * 0.36],
      [cx - wig * 0.3, cy + size * 0.55],
      [cx + wig * 0.3, cy + size * 0.75],
    ],
    "#111827",
    0.8,
    0.9
  );

  const blinkOpen = 0.5 + 0.5 * Math.sin(phase * 2.2);
  const face = faceEyesMouth(cx, cy, size * 0.8, blinkOpen);

  return [body, knot, string, ...face];
}

function cloudCartoon(cx: number, cy: number, size: number, phase: number): MiniStroke[] {
  const c1 = circle(cx - size * 0.40, cy, size * 0.28, "#E5E7EB", 0.8, 0.95, 12);
  const c2 = circle(cx, cy - size * 0.12, size * 0.36, "#F3F4F6", 0.8, 0.95, 12);
  const c3 = circle(cx + size * 0.40, cy, size * 0.28, "#E5E7EB", 0.8, 0.95, 12);
  const base = strokeLine([cx - size * 0.75, cy + size * 0.18], [cx + size * 0.75, cy + size * 0.18], "#D1D5DB", 0.85, 0.9);

  const blinkOpen = 0.5 + 0.5 * Math.sin(phase * 2.4);
  const face = faceEyesMouth(cx, cy + size * 0.02, size * 0.85, blinkOpen);

  return [c1, c2, c3, base, ...face];
}

function starCartoon(cx: number, cy: number, size: number, phase: number): MiniStroke[] {
  const s = star(cx, cy, size * 0.30, "#F59E0B", 0.95, 0.95);
  const blinkOpen = 0.5 + 0.5 * Math.sin(phase * 2.0);
  const face = faceEyesMouth(cx, cy + size * 0.03, size * 0.8, blinkOpen);
  return [s, ...face];
}

function waveCritter(cx: number, cy: number, size: number, phase: number): MiniStroke[] {
  const bandY = cy + size * 0.20;
  const amp = size * 0.06 + size * 0.03 * (0.5 + 0.5 * Math.sin(phase * 1.5));
  const waves1 = wavesBand(cx - size * 0.9, cx + size * 0.9, bandY, amp, phase * 1.2, "#3B82F6");
  const waves2 = wavesBand(cx - size * 0.9, cx + size * 0.9, bandY - size * 0.12, amp * 0.7, phase * 1.2 + 1.1, "#93C5FD");

  const pop = 0.5 + 0.5 * Math.sin(phase * 2.2);
  const fy = cy + size * (0.10 - pop * 0.18);

  const blinkOpen = 0.5 + 0.5 * Math.sin(phase * 2.8);
  const face = faceEyesMouth(cx, fy, size * 0.6, blinkOpen);

  return [waves1, waves2, ...face];
}

/* ============================
   ✅ Subjects
   ============================ */

// ✅ Canonical labels the server/Subject Engine may send
export type SubjectLabel =
  | "house"
  | "person"
  | "flower"
  | "tree"
  | "cloud"
  | "car"
  | "bird"
  | "plane"
  | "fish"
  | "rocket"
  | "abstract_magic"
  | "waves"
  | "balloon"
  | "star"
  | "sun"
  | "heart"
  | "butterfly"
  | "rainbow"
  | "unknown";

// ✅ Internal render subjects we actually have cartoons for
export type Subject = "flower" | "person" | "waves" | "balloon" | "cloud" | "star" | "unknown";

/** Maps canonical subject labels -> internal render subject */
function toPlanSubject(label?: SubjectLabel): Subject | undefined {
  if (!label) return undefined;
  if (label === "person") return "person";
  if (label === "flower") return "flower";
  if (label === "waves") return "waves";
  if (label === "balloon") return "balloon";
  if (label === "cloud") return "cloud";
  if (label === "star" || label === "sun") return "star";
  return "unknown";
}

/* ============================
   ✅ AnimPlan (deterministic “AI”)
   ============================ */

type AnimPlan = {
  subject: Subject;
  mode: "calm" | "active" | "creative";
  music: string;

  baseMotion: {
    floatAmp: number;
    rotAmp: number;
    pulseAmp: number;
    camAmp: number;
  };

  transforms: {
    bloom?: boolean;
    blink?: boolean;
    waveFlow?: boolean;
    balloonFloat?: boolean;
    cloudDrift?: boolean;
  };

  actors: {
    sparkleTrail?: boolean;
    hearts?: boolean;
    twinkles?: boolean;
  };

  story: {
    opener: string;
    middle: string;
    ending: string;
    beats: [string, string, string];
  };
};

function inferSubject(strokes: InputStroke[]) {
  const mini = toMiniStrokes(strokes);
  const bb = bbox(mini);
  const coverage = clamp01(bb.w * bb.h);
  const aspect = bb.w / Math.max(0.001, bb.h);
  const loopRate = estimateLoopRate(strokes);
  const strokeCount = strokes.length;

  if (aspect > 1.35 && bb.cy > 0.52 && coverage > 0.10) return "waves" as const;
  if (aspect < 0.78 && bb.cy < 0.50 && coverage > 0.10) return "balloon" as const;
  if (loopRate > 0.34 && strokeCount >= 5 && coverage > 0.10) return "flower" as const;
  if (loopRate > 0.26 && coverage > 0.08 && coverage < 0.26) return "star" as const;
  if (coverage > 0.22 && bb.cy < 0.52 && strokeCount >= 6) return "cloud" as const;

  if (
    coverage > 0.10 &&
    coverage < 0.34 &&
    Math.abs(bb.cx - 0.5) < 0.12 &&
    Math.abs(bb.cy - 0.52) < 0.14 &&
    loopRate > 0.16
  ) {
    return "person" as const;
  }

  return "unknown" as const;
}

function makePlannedStory(subject: Subject, mode: "calm" | "active" | "creative"): AnimPlan["story"] {
  const opener =
    subject === "flower"
      ? `Yimma says: “A flower is waking up!”`
      : subject === "waves"
      ? `Yimma whispers: “Let’s make ocean waves.”`
      : subject === "balloon"
      ? `Yimma smiles: “A balloon wants to float.”`
      : subject === "person"
      ? `Yimma says: “I see a character!”`
      : subject === "cloud"
      ? `Yimma whispers: “A cloud is drifting by.”`
      : subject === "star"
      ? `Yimma says: “A star is shining!”`
      : `Yimma says: “Let’s see what your drawing becomes.”`;

  const middleByMode =
    mode === "calm"
      ? "We go slow and safe. One tiny motion at a time."
      : mode === "active"
      ? "Ready—set—go! Watch it dance and pop!"
      : "Your lines are ideas. Your picture is becoming a little world.";

  const middle =
    subject === "flower"
      ? `${middleByMode}\n\nIt’s blooming… blinking… and smiling at you.`
      : subject === "waves"
      ? `${middleByMode}\n\nThe water is moving… and something is popping up to say hi.`
      : subject === "balloon"
      ? `${middleByMode}\n\nIt floats up… wiggles… and smiles.`
      : subject === "person"
      ? `${middleByMode}\n\nYour character blinks… smiles… and comes to life.`
      : subject === "cloud"
      ? `${middleByMode}\n\nIt drifts… blinks… and looks extra cozy.`
      : subject === "star"
      ? `${middleByMode}\n\nIt twinkles… spins… and smiles bright.`
      : `${middleByMode}\n\nIt wiggles… floats… and shines.`;

  const ending = `“You did it,” Yimma says. “Now tell me what happens next.”`;

  const beats: [string, string, string] =
    subject === "flower"
      ? [
          "Your flower is waking up! What should we name it?",
          "Is your flower happy, brave, or silly today? Why?",
          "Magic ending! What should happen next in your flower story?",
        ]
      : subject === "waves"
      ? [
          "These waves are moving! Is it a lake, ocean, or river?",
          "Do the waves feel gentle… or powerful today? Why?",
          "Magic ending! What happens next on the water?",
        ]
      : subject === "balloon"
      ? [
          "Your balloon is floating! What color is it in your mind?",
          "Should it float slow… or zoom up fast? Why?",
          "Magic ending! Where does the balloon go next?",
        ]
      : subject === "person"
      ? [
          "Your character is here! What’s their name?",
          "Is your character happy, curious, or sleepy? Why?",
          "Magic ending! What happens next for your character?",
        ]
      : subject === "cloud"
      ? [
          "A cloud is here! What shape is it (puppy, castle, something else)?",
          "Is the cloud calm… or silly today? Why?",
          "Magic ending! What happens next in the sky?",
        ]
      : subject === "star"
      ? [
          "A star is shining! What should we name this star?",
          "Should it glow bright… or twinkle tiny today? Why?",
          "Magic ending! What happens next in space?",
        ]
      : [
          "Your drawing is waking up! What is it? Give it a name.",
          "Is it happy, brave, or silly today? Tell me why.",
          "Magic ending! What should happen next in your story?",
        ];

  return { opener, middle, ending, beats };
}

function buildPlan(strokes: InputStroke[], mode: "calm" | "active" | "creative", subjectOverride?: Subject): AnimPlan {
  const subject = subjectOverride ?? inferSubject(strokes);

  const baseMotion =
    mode === "calm"
      ? { floatAmp: 0.012, rotAmp: 0.07, pulseAmp: 0.05, camAmp: 0.010 }
      : mode === "active"
      ? { floatAmp: 0.020, rotAmp: 0.12, pulseAmp: 0.08, camAmp: 0.014 }
      : { floatAmp: 0.016, rotAmp: 0.10, pulseAmp: 0.065, camAmp: 0.012 };

  const transforms: AnimPlan["transforms"] = {};
  const actors: AnimPlan["actors"] = { sparkleTrail: true, twinkles: true };

  // NOTE: This is just a “plan hint”.
  // The *actual* musicTrackId is set via pickMusicTrack() below (guaranteed resolvable).
  let music = mode === "calm" ? "dream" : mode === "active" ? "bounce" : "happy";

  if (subject === "flower") {
    transforms.bloom = true;
    transforms.blink = true;
    actors.hearts = true;
    music = "happy";
  } else if (subject === "waves") {
    transforms.waveFlow = true;
    music = "dream";
  } else if (subject === "balloon") {
    transforms.balloonFloat = true;
    transforms.blink = true;
    actors.hearts = true;
    music = "sparkle";
  } else if (subject === "person") {
    transforms.blink = true;
    music = "happy";
  } else if (subject === "cloud") {
    transforms.cloudDrift = true;
    transforms.blink = true;
    music = "dream";
  } else if (subject === "star") {
    transforms.blink = true;
    music = "sparkle";
  }

  const story = makePlannedStory(subject, mode);
  return { subject, mode, music, baseMotion, transforms, actors, story };
}

/* ============================
   Main function
   ============================ */

export function runMagicOffline(
  strokes: InputStroke[],
  opts?: {
    mode?: "calm" | "active" | "creative";
    title?: string;
    seed?: number;

    // ✅ canonical label from app/server/SubjectEngine
    subjectLabel?: SubjectLabel;

    // ✅ NEW: router-provided serverMode (calm|focus|dream|mystery|happy|bounce|sparkle|magic|reveal)
    // Used to guarantee an AnimPlayer-resolvable musicTrackId.
    serverMode?: ServerMode;
  }
): MagicResult {
  const mode = opts?.mode ?? "creative";
  const title = opts?.title ?? "My Drawing";

  const base = toMiniStrokes(strokes);

  const seed =
    opts?.seed ??
    hashStr(
      JSON.stringify(
        strokes.map((s) => ({
          c: s.color,
          w: s.width,
          n: s.path?.length ?? 0,
          p0: s.path?.[0] ?? [0, 0],
          pm: s.path?.[Math.floor((s.path?.length ?? 1) / 2)] ?? [0, 0],
          pe: s.path?.[Math.max(0, (s.path?.length ?? 1) - 1)] ?? [0, 0],
        }))
      )
    );

  const rng = makeRng(seed);
  const bb = bbox(base);

  // ✅ subject-locked plan (canonical label mapped to internal subject)
  const plan = buildPlan(strokes, mode, toPlanSubject(opts?.subjectLabel));

  const fps = mode === "calm" ? 18 : mode === "active" ? 24 : 22;
  const durationSec = mode === "calm" ? 14 : mode === "active" ? 12 : 14;
  const framesCount = Math.max(24, Math.round(fps * durationSec));

  const floatAmp = plan.baseMotion.floatAmp;
  const rotAmp = plan.baseMotion.rotAmp;
  const pulseAmp = plan.baseMotion.pulseAmp;
  const camAmp = plan.baseMotion.camAmp;

  // ✅ Cartoon anchor: upper-middle so the face is visible (not buried in scribbles)
  const charCx = bb.cx;
  const charCy = clamp01(bb.minY + bb.h * 0.35);
  const charSize = Math.max(0.10, Math.min(0.26, 0.12 + (bb.w + bb.h) * 0.22));

  // Waves anchor: lower-ish
  const wavesCy = clamp01(Math.min(0.78, bb.maxY - 0.05));

  const movieFrames: MiniStroke[][] = [];

  for (let f = 0; f < framesCount; f++) {
    const t = f / Math.max(1, framesCount - 1);
    const phase = t * Math.PI * 2;

    // alive motion
    const floatDy = Math.sin(phase) * floatAmp;
    const swayDx = Math.sin(phase * 0.7) * (floatAmp * 0.6);
    const rot = Math.sin(phase) * rotAmp;

    const squash = 1 + Math.sin(phase * 2) * pulseAmp;
    const stretch = 1 - Math.sin(phase * 2) * (pulseAmp * 0.7);

    // camera drift
    const camDx = Math.sin(phase * 0.45) * camAmp;
    const camDy = Math.cos(phase * 0.35) * camAmp;

    let extraDx = 0;
    let extraDy = 0;
    let extraRot = 0;
    let extraSx = 1;
    let extraSy = 1;

    if (plan.transforms.balloonFloat) {
      extraDy += -0.012 * t;
      extraDx += Math.sin(phase * 1.3) * 0.006;
      extraRot += Math.sin(phase * 0.9) * 0.03;
    }

    if (plan.transforms.cloudDrift) {
      extraDx += lerp(-0.010, 0.010, t);
      extraRot += Math.sin(phase) * 0.02;
    }

    if (plan.transforms.waveFlow) {
      extraDx += Math.sin(phase * 1.1) * 0.010;
      extraDy += Math.cos(phase * 1.4) * 0.004;
    }

    if (plan.transforms.bloom) {
      const bloomK = 1 + Math.sin(Math.min(1, t * 1.6) * Math.PI) * 0.10;
      extraSx *= bloomK;
      extraSy *= bloomK;
    }

    const movedDrawing = transformStrokes(base, {
      dx: swayDx + camDx + extraDx,
      dy: floatDy + camDy + extraDy,
      rot: rot + extraRot,
      sx: squash * extraSx,
      sy: stretch * extraSy,
    });

    const frame: MiniStroke[] = [...movedDrawing];

    // ✅ CARTOON layer
    const blinkOpen = Math.abs(Math.sin(phase * 2.6)) < 0.12 ? 0.0 : 1.0;
    const bloom = 0.6 + 0.4 * Math.sin(Math.min(1, t * 1.4) * Math.PI);

    if (plan.subject === "flower") frame.push(...flowerCartoon(charCx, charCy, charSize, phase, bloom));
    else if (plan.subject === "balloon") frame.push(...balloonCartoon(charCx, charCy, charSize, phase));
    else if (plan.subject === "cloud") frame.push(...cloudCartoon(charCx, charCy, charSize, phase));
    else if (plan.subject === "star") frame.push(...starCartoon(charCx, charCy, charSize, phase));
    else if (plan.subject === "waves") frame.push(...waveCritter(charCx, wavesCy, charSize, phase));
    else if (plan.subject === "person") frame.push(...faceEyesMouth(charCx, charCy, charSize, blinkOpen));

    // Sparkle trail
    if (plan.actors.sparkleTrail) {
      const leftX = 0.12;
      const rightX = 0.88;
      const topY = Math.max(0.12, bb.minY - 0.10);

      const sparkCount = mode === "calm" ? 6 : 10;
      for (let i = 0; i < sparkCount; i++) {
        const backT = clamp01(t - i * 0.03);
        const px = lerp(leftX, rightX, backT);
        const py = topY + Math.sin(backT * Math.PI * 2 + i) * 0.03;
        const alpha = clamp01(0.85 - i * 0.06);
        const col = i % 2 === 0 ? "#93C5FD" : "#FDE68A";
        frame.push(
          strokeLine([px - 0.012, py], [px + 0.012, py], col, 0.8, alpha),
          strokeLine([px, py - 0.012], [px, py + 0.012], col, 0.8, alpha)
        );
      }
    }

    // Hearts
    if (plan.actors.hearts) {
      const heartCount = mode === "calm" ? 2 : 3;
      for (let h = 0; h < heartCount; h++) {
        const ht = (t + h * 0.22) % 1;
        const hx = Math.min(0.92, bb.maxX + 0.08 - h * 0.03);
        const hop = Math.abs(Math.sin((ht + h) * Math.PI * 6)) * 0.05;
        const hy = clamp01(bb.maxY + 0.02 - ht * 0.45 - hop);
        frame.push(heart(hx, hy, 0.060 - h * 0.010, "#EC4899", 0.9, 0.85));
      }
    }

    // ✅ Twinkles — stable per frame (no teleport)
    if (plan.actors.twinkles) {
      const frameRng = makeRng((seed + (f + 1) * 9973) >>> 0);
      const tw = mode === "calm" ? 2 : 3;
      for (let k = 0; k < tw; k++) {
        const rx = 0.15 + frameRng() * 0.70;
        const ry = 0.15 + frameRng() * 0.65;
        const a = 0.25 + 0.35 * (0.5 + 0.5 * Math.sin(phase * 4 + k));
        frame.push(star(rx, ry, 0.010, "#A7F3D0", 0.7, a));
      }
    }

    movieFrames.push(frame);
  }

  const storyText = `${plan.story.opener}\n\n${plan.story.middle}\n\n${plan.story.ending}`;
  const beats = plan.story.beats;

  // ✅ GUARANTEED MUSIC:
  // If serverMode provided, pick from serverMode (best).
  // Else, fallback to magic + deterministic based on strokes.
  const magicTrackId = pickMusicTrack((opts?.serverMode ?? "magic") as any, base);

  const movie: MiniMovie = {
    title,
    fps,
    frames: movieFrames,
    musicKind: "magic",
    musicTrackId: magicTrackId || "happy", // last-resort safety
    autoSpeak: true,
    showStrokes: true,
    showIcon: false,
    stepLabels: ["Wake up", "Look! It’s alive", "Your turn"],
    framesPerStep: Math.max(10, Math.floor(movieFrames.length / 3)),
    story: storyText,
    storySteps: beats,
  };

  // Reveal movie
  const revealFrames: MiniStroke[][] = [];
  const revealSteps = 44;
  const revealFps = 22;

  for (let i = 0; i < revealSteps; i++) {
    const p = i / Math.max(1, revealSteps - 1);
    const ph = p * Math.PI * 2;
    const stage = p < 0.28 ? 1 : p < 0.60 ? 2 : p < 0.80 ? 3 : 4;

    if (stage === 1) {
      revealFrames.push(base);
      continue;
    }

    const floatDy = Math.sin(ph) * (floatAmp * 0.55);
    const rot = Math.sin(ph) * (rotAmp * 0.55);
    const pul = 1 + Math.sin(ph * 2) * (pulseAmp * 0.45);

    const moved = transformStrokes(base, { dy: floatDy, rot, sx: pul, sy: pul });

    if (stage === 2) {
      revealFrames.push(moved);
      continue;
    }

    if (stage === 3) {
      revealFrames.push([
        ...moved,
        star(bb.cx + Math.cos(ph) * 0.10, bb.cy + Math.sin(ph) * 0.08, 0.018, "#F59E0B", 0.9, 0.9),
      ]);
      continue;
    }

    const idx = Math.floor(((p - 0.80) / 0.20) * Math.min(movieFrames.length - 1, 24));
    revealFrames.push(movieFrames[Math.max(0, Math.min(movieFrames.length - 1, idx))]);
  }

  // ✅ GUARANTEED REVEAL MUSIC:
  const revealTrackId = pickMusicTrack("reveal", base);

  const revealMovie: MiniMovie = {
    title: "Reveal",
    fps: revealFps,
    frames: revealFrames,
    musicKind: "reveal",
    musicTrackId: revealTrackId || "calm",
    autoSpeak: true,
    showStrokes: true,
    showIcon: false,
    stepLabels: ["A secret shape...", "It’s forming...", "Now it’s alive!"],
    framesPerStep: Math.max(10, Math.floor(revealFrames.length / 3)),
    storySteps: [
      "Shhh… your picture is waking up. What shape do you notice first?",
      "It’s getting clearer. What do you think it might become?",
      "Now it’s here. If it had a name, what would you call it?",
    ],
  };

  return { movie, revealFrames: revealMovie, storyText, beats, plan };
}
