// ai/sceneRouter.ts
// ✅ FULL deterministic scene router for Draw → Magic (v3.2)
// ✅ Stronger scene intelligence for draw-to-animation
// ✅ Keeps CURRENT payload shape expected by drawing.tsx
// ✅ Stronger bedtime / calm / playful routing
// ✅ Better subject hinting + vibe routing
// ✅ More intentional actor picks
// ✅ Still deterministic from drawing signature + kidName + optional profile boost
// ✅ NEW: drawingBrain-aware routing overrides
// ✅ NEW: stronger subject -> world -> actor consistency
// ✅ NEW: less random mismatch for tree / sun / moon / book / abstract-style drawings
// ✅ FIX: stronger abstract routing for centered symbolic drawings
// ✅ FIX: stronger meaning-tag routing from drawingBrain
// ✅ FIX: cleaner preferred actor consistency
// ✅ FIX: safer theme weighting + actor support filtering
// ✅ FIX: more stable server-safe theme routing

import { analyzeDrawing } from "./drawingBrain";

export type SceneMode = "calm" | "playful" | "brave" | "curious";
export type SceneVibe = "soft" | "bright" | "mystery" | "silly" | "hero";

export type ActorId =
  | "butterfly"
  | "ladybug"
  | "hearts"
  | "sparkles"
  | "balloon"
  | "rainbow"
  | "sun"
  | "cloud"
  | "waves"
  | "stars";

export type SceneRoute = {
  sceneId: string;

  mode: SceneMode;
  theme: string;
  vibe: SceneVibe;
  actors: ActorId[];
  storySeed: string;

  serverMode: "calm" | "focus" | "dream" | "mystery" | "happy" | "bounce" | "sparkle";
  actorsSupported: ActorId[];

  sketch: {
    subjectHint: "scene" | "object" | "symbol";
    coverage: number;
    loopRate: number;
    strokeCount: number;
    bbox: { cx: number; cy: number; w: number; h: number };
  };

  meta: {
    strokeCount: number;
    totalPoints: number;
    coverage: number;
    aspect: number;
    complexity: "simple" | "medium" | "complex";
    palette: string[];
    dominantColor: string;
    primaryColorName: string;
    tags: string[];
  };
};

export type MiniStrokeIn = { color: string; path: Array<[number, number]> };

export type ProfileBoost = {
  topSubjects?: Array<{ k: string; v: number }>;
  topVibes?: Array<{ k: string; v: number }>;
  topActors?: Array<{ k: string; v: number }>;
};

type AnalysisResult = {
  strokeCount: number;
  totalPoints: number;
  coverage: number;
  aspect: number;
  complexity: "simple" | "medium" | "complex";
  palette: string[];
  dominantColor: string;
  tags: string[];
  bbox: { minX: number; minY: number; maxX: number; maxY: number; w: number; h: number; cx: number; cy: number };
  loopRate: number;
  subjectHint: "scene" | "object" | "symbol";
  has: (c: string) => boolean;
};

const SERVER_SAFE_THEMES = [
  "kindness",
  "bravery",
  "calm",
  "confidence",
  "curiosity",
  "friendship",
] as const;

type ServerSafeTheme = (typeof SERVER_SAFE_THEMES)[number];

type BrainOverride = {
  mode: SceneMode;
  vibe: SceneVibe;
  theme: ServerSafeTheme;
  preferredActors: ActorId[];
  inferredSubject: string;
  settingHint: string;
  meaningTags: string[];
};

/* ============================
   Utils
   ============================ */

function clamp01(v: number) {
  return Math.max(0, Math.min(1, v));
}

function safeNum(v: unknown, fallback = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function hashString(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function seededRand(seed: number) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function uniq<T>(arr: T[]) {
  return Array.from(new Set(arr));
}

function weightedPickDeterministic<T extends string>(
  rnd: () => number,
  entries: Array<{ key: T; weight: number }>
): T {
  const safe = entries
    .map((e) => ({
      key: e.key,
      weight: Math.max(0.0001, Number.isFinite(e.weight) ? e.weight : 0.0001),
    }))
    .filter((e) => Boolean(e.key));

  if (!safe.length) {
    throw new Error("weightedPickDeterministic requires at least one entry");
  }

  const total = safe.reduce((sum, e) => sum + e.weight, 0);
  const target = rnd() * total;
  let acc = 0;

  for (const entry of safe) {
    acc += entry.weight;
    if (target <= acc) return entry.key;
  }

  return safe[safe.length - 1].key;
}

function scoreBoost(list: Array<{ k: string; v: number }> | undefined, key: string) {
  if (!Array.isArray(list) || !list.length) return 0;
  const found = list.find((x) => String(x?.k || "").toLowerCase() === key.toLowerCase());
  return found ? safeNum(found.v, 0) : 0;
}

function cleanText(v: unknown, max = 120) {
  return String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
}

function uniqueStrings(values: Array<string | undefined | null>) {
  return Array.from(
    new Set(
      values
        .map((value) => cleanText(value))
        .filter(Boolean)
    )
  );
}

function includesAny(values: string[], candidates: string[]) {
  return candidates.some((candidate) => values.includes(candidate));
}

/* ============================
   Color naming
   ============================ */

function colorName(hex: string) {
  const h = String(hex || "").toLowerCase();

  const map: Record<string, string> = {
    "#111827": "ink",
    "#000000": "ink",
    "#1f2937": "ink",

    "#2563eb": "sky",
    "#3b82f6": "sky",
    "#60a5fa": "sky",

    "#f59e0b": "sun",
    "#fbbf24": "sun",
    "#fcd34d": "sun",

    "#10b981": "grass",
    "#22c55e": "grass",
    "#16a34a": "grass",

    "#ec4899": "pink",
    "#f472b6": "pink",
    "#fb7185": "pink",

    "#8b5cf6": "dream",
    "#a78bfa": "dream",

    "#ef4444": "warm",
    "#f87171": "warm",

    "#e5e7eb": "cloud",
    "#d1d5db": "cloud",
    "#f3f4f6": "cloud",
  };

  return map[h] ?? "other";
}

/* ============================
   Geometry analysis
   ============================ */

function bboxOf(strokes: MiniStrokeIn[]) {
  let minX = 1;
  let minY = 1;
  let maxX = 0;
  let maxY = 0;
  let any = false;

  for (const s of strokes) {
    const path = Array.isArray(s?.path) ? s.path : [];
    for (const pt of path) {
      const x = clamp01(safeNum(pt?.[0], 0));
      const y = clamp01(safeNum(pt?.[1], 0));
      any = true;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }

  if (!any) {
    return {
      minX: 0.4,
      minY: 0.4,
      maxX: 0.6,
      maxY: 0.6,
      w: 0.2,
      h: 0.2,
      cx: 0.5,
      cy: 0.5,
    };
  }

  const w = Math.max(0.001, maxX - minX);
  const h = Math.max(0.001, maxY - minY);
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;

  return { minX, minY, maxX, maxY, w, h, cx, cy };
}

function estimateLoopRate(strokes: MiniStrokeIn[]) {
  const safe = Array.isArray(strokes) ? strokes : [];
  if (!safe.length) return 0;

  let closed = 0;
  let total = 0;

  for (const s of safe) {
    const path = Array.isArray(s?.path) ? s.path : [];
    if (path.length < 8) continue;
    total++;
    const a = path[0];
    const b = path[path.length - 1];
    const dx = safeNum(a?.[0], 0) - safeNum(b?.[0], 0);
    const dy = safeNum(a?.[1], 0) - safeNum(b?.[1], 0);
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d < 0.06) closed++;
  }

  if (total <= 0) return 0;
  return clamp01(closed / total);
}

function analyze(strokes: MiniStrokeIn[]): AnalysisResult {
  const safe = Array.isArray(strokes) ? strokes : [];

  let totalPoints = 0;
  const colors = new Map<string, number>();

  for (const s of safe) {
    if (!s) continue;
    const c = s.color ?? "#111827";
    colors.set(c, (colors.get(c) ?? 0) + 1);

    const path = Array.isArray(s.path) ? s.path : [];
    totalPoints += path.length;
  }

  const bb = bboxOf(safe);
  const coverage = clamp01(bb.w * bb.h);
  const aspect = bb.w / Math.max(0.001, bb.h);

  const palette = Array.from(colors.keys()).map(colorName);
  const paletteUniq = Array.from(new Set(palette));

  const dominantColor = (() => {
    let best = "#111827";
    let bestN = -1;
    for (const [c, n] of colors.entries()) {
      if (n > bestN) {
        bestN = n;
        best = c;
      }
    }
    return colorName(best);
  })();

  const complexity: AnalysisResult["complexity"] =
    totalPoints < 60 ? "simple" : totalPoints < 220 ? "medium" : "complex";

  const tags: string[] = [];

  if (coverage < 0.1) tags.push("tiny");
  if (coverage > 0.35) tags.push("big");
  if (aspect > 1.35) tags.push("wide");
  if (aspect < 0.75) tags.push("tall");
  if (Math.abs(bb.cx - 0.5) < 0.08 && Math.abs(bb.cy - 0.5) < 0.1) tags.push("centered");
  if (bb.cy < 0.45) tags.push("top");
  if (bb.cy > 0.55) tags.push("bottom");
  if (bb.cx < 0.42) tags.push("left");
  if (bb.cx > 0.58) tags.push("right");

  if (tags.includes("wide") && coverage > 0.2) tags.push("horizon");
  if (tags.includes("tall") && coverage > 0.2) tags.push("tower");
  if (coverage < 0.12 && safe.length <= 2) tags.push("symbol");
  if (paletteUniq.length >= 3) tags.push("colorful");
  if (paletteUniq.length === 1 && paletteUniq[0] === "ink") tags.push("mono");
  if (totalPoints > 180) tags.push("detailed");
  if (safe.length <= 2) tags.push("minimal");
  if (estimateLoopRate(safe) > 0.55) tags.push("rounded");
  if (bb.cy < 0.35) tags.push("floating");
  if (bb.cy > 0.62) tags.push("grounded");

  if (dominantColor === "sun") tags.push("warm");
  if (dominantColor === "sky") tags.push("airy");
  if (dominantColor === "grass") tags.push("nature");
  if (dominantColor === "pink") tags.push("sweet");
  if (dominantColor === "dream") tags.push("dreamy");
  if (dominantColor === "cloud") tags.push("soft");
  if (dominantColor === "ink") tags.push("bold_outline");

  const has = (c: string) => paletteUniq.includes(c);

  const loopRate = estimateLoopRate(safe);

  const subjectHint: "scene" | "object" | "symbol" =
    tags.includes("symbol")
      ? "symbol"
      : coverage > 0.26 && safe.length >= 6
      ? "scene"
      : "object";

  return {
    strokeCount: safe.length,
    totalPoints,
    coverage,
    aspect,
    complexity,
    palette: paletteUniq,
    dominantColor,
    tags: uniq(tags),
    bbox: bb,
    loopRate,
    subjectHint,
    has,
  };
}

/* ============================
   Actors + themes
   ============================ */

const SUPPORTED_ACTORS: ActorId[] = [
  "butterfly",
  "sparkles",
  "ladybug",
  "hearts",
  "cloud",
  "stars",
  "rainbow",
];

function mapThemeCandidateToServerSafe(candidate: string): ServerSafeTheme {
  const c = String(candidate || "").toLowerCase();

  if ((SERVER_SAFE_THEMES as readonly string[]).includes(c)) {
    return c as ServerSafeTheme;
  }

  if (c.includes("self") || c.includes("care")) return "calm";
  if (c.includes("joy") || c.includes("happy")) return "friendship";
  if (c.includes("share")) return "friendship";
  if (c.includes("try") || c.includes("again") || c.includes("resilien")) return "bravery";
  if (c.includes("discover") || c.includes("imagin") || c.includes("mystery")) return "curiosity";
  if (c.includes("dream") || c.includes("rest") || c.includes("bed")) return "calm";

  return "kindness";
}

/* ============================
   Scene intelligence helpers
   ============================ */

function inferSubjectGuessFromAnalysis(a: AnalysisResult): string {
  if (a.tags.includes("nature") && a.tags.includes("tall") && a.tags.includes("grounded")) {
    return "tree";
  }

  if (
    a.dominantColor === "sun" &&
    (a.tags.includes("top") || a.tags.includes("floating"))
  ) {
    return "sun";
  }

  if (
    a.dominantColor === "cloud" &&
    a.tags.includes("wide") &&
    (a.tags.includes("top") || a.tags.includes("floating"))
  ) {
    return "cloud";
  }

  if (
    a.tags.includes("wide") &&
    a.tags.includes("horizon") &&
    a.tags.includes("bottom")
  ) {
    return "wave";
  }

  if (
    a.tags.includes("tall") &&
    a.tags.includes("big") &&
    a.tags.includes("grounded")
  ) {
    return "mountain";
  }

  if (
    a.tags.includes("dreamy") &&
    a.tags.includes("top") &&
    a.tags.includes("symbol")
  ) {
    return "star";
  }

  if (
    a.tags.includes("soft") &&
    a.tags.includes("symbol") &&
    a.tags.includes("centered")
  ) {
    return "heart";
  }

  if (
    a.tags.includes("rounded") &&
    a.tags.includes("centered") &&
    a.tags.includes("symbol")
  ) {
    return "heart";
  }

  return "unknown";
}

function buildBrainOverride(
  a: AnalysisResult,
  baseMode: SceneMode,
  baseVibe: SceneVibe,
  baseTheme: ServerSafeTheme
): BrainOverride {
  const brain = analyzeDrawing({
    labels: uniqueStrings([...a.tags, ...a.palette]),
    subjectGuess: inferSubjectGuessFromAnalysis(a),
    rawCategory: a.subjectHint,
    description: `${a.dominantColor} ${a.tags.join(" ")}`,
  });

  let mode = baseMode;
  let vibe = baseVibe;
  let theme = baseTheme;
  let preferredActors: ActorId[] = [];
  const inferredSubject =
    brain.subject && brain.subject !== "unknown"
      ? String(brain.subject)
      : inferSubjectGuessFromAnalysis(a);

  const settingHint = String(brain.suggestedSetting || "");
  const meaningTags = Array.isArray(brain.meaningTags) ? brain.meaningTags : [];

  if (brain.subject === "tree" || brain.subject === "flower" || brain.subject === "butterfly") {
    mode = "calm";
    vibe = "soft";
    theme = "kindness";
    preferredActors = ["butterfly", "ladybug", "sparkles"];
  } else if (brain.subject === "sun" || brain.subject === "rainbow") {
    mode = "playful";
    vibe = "bright";
    theme = "confidence";
    preferredActors = ["sun", "rainbow", "sparkles"];
  } else if (brain.subject === "moon" || brain.subject === "star") {
    mode = "calm";
    vibe = "mystery";
    theme = "calm";
    preferredActors = ["stars", "cloud", "sparkles"];
  } else if (brain.subject === "book") {
    mode = "curious";
    vibe = "bright";
    theme = "curiosity";
    preferredActors = ["sparkles", "stars", "cloud"];
  } else if (brain.subject === "wave" || brain.subject === "fish") {
    mode = "calm";
    vibe = "soft";
    theme = "calm";
    preferredActors = ["waves", "cloud", "sparkles"];
  } else if (brain.subject === "mountain") {
    mode = "brave";
    vibe = "hero";
    theme = "bravery";
    preferredActors = ["sun", "sparkles", "stars"];
  } else if (brain.subject === "heart") {
    mode = "calm";
    vibe = "soft";
    theme = "friendship";
    preferredActors = ["hearts", "sparkles", "cloud"];
  } else if (brain.subject === "person") {
    mode = "curious";
    vibe = "soft";
    theme = "kindness";
    preferredActors = ["hearts", "sparkles", "cloud"];
  } else if (brain.subject === "unknown" && brain.category === "abstract") {
    mode = "calm";
    vibe = a.tags.includes("colorful") ? "bright" : "soft";
    theme = a.tags.includes("dreamy") ? "calm" : "curiosity";
    preferredActors = a.tags.includes("dreamy")
      ? ["stars", "cloud", "sparkles"]
      : ["sparkles", "cloud", "hearts"];
  }

  if (meaningTags.includes("growth")) {
    mode = "calm";
    vibe = "soft";
    if (theme !== "curiosity") theme = "kindness";
    preferredActors = uniq([...preferredActors, "butterfly", "sparkles"]);
  }

  if (meaningTags.includes("hope") || meaningTags.includes("joy")) {
    if (vibe !== "hero") vibe = "bright";
    if (theme === "calm") theme = "confidence";
    preferredActors = uniq([...preferredActors, "rainbow", "sun", "sparkles"]);
  }

  if (meaningTags.includes("dreams") || meaningTags.includes("night")) {
    mode = "calm";
    vibe = "mystery";
    theme = "calm";
    preferredActors = uniq([...preferredActors, "stars", "cloud"]);
  }

  if (meaningTags.includes("calm") || meaningTags.includes("rest")) {
    mode = "calm";
    if (vibe === "hero") vibe = "soft";
    theme = "calm";
    preferredActors = uniq([...preferredActors, "cloud", "hearts"]);
  }

  if (brain.missionBridge.relevance === "direct") {
    if (theme !== "curiosity") theme = "confidence";
    preferredActors = uniq([...preferredActors, "sparkles"]);
  } else if (brain.missionBridge.relevance === "symbolic" && brain.subject === "unknown") {
    theme = "curiosity";
  }

  return {
    mode,
    vibe,
    theme,
    preferredActors,
    inferredSubject: inferredSubject || "unknown",
    settingHint,
    meaningTags,
  };
}

function chooseVibe(
  rnd: () => number,
  a: AnalysisResult,
  profileBoost?: ProfileBoost
): SceneVibe {
  const entries: Array<{ key: SceneVibe; weight: number }> = [
    {
      key: "bright",
      weight:
        (a.has("sun") ? 2.5 : 0) +
        (a.has("sky") ? 2.2 : 0) +
        (a.tags.includes("colorful") ? 1.2 : 0) +
        (a.tags.includes("warm") ? 0.8 : 0) +
        scoreBoost(profileBoost?.topVibes, "bright"),
    },
    {
      key: "soft",
      weight:
        (a.has("grass") ? 2.1 : 0) +
        (a.tags.includes("centered") ? 0.7 : 0) +
        (a.complexity === "simple" ? 0.8 : 0.2) +
        (a.tags.includes("soft") ? 1.1 : 0) +
        (a.tags.includes("dreamy") ? 1.0 : 0) +
        scoreBoost(profileBoost?.topVibes, "soft"),
    },
    {
      key: "mystery",
      weight:
        (a.tags.includes("mono") ? 2.2 : 0.3) +
        (a.tags.includes("top") ? 0.5 : 0) +
        (a.subjectHint === "symbol" ? 0.7 : 0.2) +
        (a.tags.includes("floating") ? 0.8 : 0) +
        scoreBoost(profileBoost?.topVibes, "mystery"),
    },
    {
      key: "silly",
      weight:
        (a.has("pink") ? 2.0 : 0) +
        (a.tags.includes("tiny") ? 0.6 : 0.2) +
        (a.tags.includes("minimal") ? 0.7 : 0.2) +
        (a.tags.includes("rounded") ? 0.8 : 0) +
        scoreBoost(profileBoost?.topVibes, "silly"),
    },
    {
      key: "hero",
      weight:
        (a.tags.includes("tower") ? 1.2 : 0.2) +
        (a.complexity === "complex" ? 1.4 : 0.3) +
        (a.tags.includes("big") ? 0.8 : 0.2) +
        (a.tags.includes("bold_outline") ? 0.7 : 0) +
        scoreBoost(profileBoost?.topVibes, "hero"),
    },
  ];

  const bumped = entries.map((e) => ({
    ...e,
    weight: e.weight + rnd() * 0.05,
  }));

  return weightedPickDeterministic(rnd, bumped);
}

function chooseMode(vibe: SceneVibe, a: AnalysisResult): SceneMode {
  if (vibe === "soft") return "calm";
  if (vibe === "mystery") return "curious";
  if (vibe === "silly") return "playful";
  if (vibe === "bright") return a.tags.includes("big") ? "playful" : "curious";
  return "brave";
}

function chooseServerMode(
  mode: SceneMode,
  vibe: SceneVibe,
  a: AnalysisResult
): SceneRoute["serverMode"] {
  if (mode === "calm") {
    if (a.tags.includes("dreamy") || a.tags.includes("top")) return "dream";
    return a.complexity === "complex" ? "focus" : "calm";
  }

  if (mode === "curious") {
    return vibe === "mystery" ? "mystery" : "dream";
  }

  if (mode === "playful") {
    if (vibe === "bright") return "sparkle";
    return "bounce";
  }

  return "happy";
}

function chooseTheme(
  rnd: () => number,
  mode: SceneMode,
  vibe: SceneVibe,
  a: AnalysisResult,
  profileBoost?: ProfileBoost
): ServerSafeTheme {
  const candidatesByMode: Record<SceneMode, string[]> = {
    calm: ["calm", "kindness", "selfcare", "focus", "rest"],
    playful: ["friendship", "confidence", "joy", "sharing"],
    brave: ["bravery", "confidence", "trying-again", "kindness"],
    curious: ["curiosity", "discovery", "imagination", "mystery"],
  };

  const base = candidatesByMode[mode] ?? candidatesByMode.calm;

  const weightedMap = new Map<ServerSafeTheme, number>();

  for (const key of base) {
    let weight = 1;

    if (key === "calm" && (a.tags.includes("centered") || vibe === "soft")) weight += 1.5;
    if (key === "kindness" && a.has("pink")) weight += 0.8;
    if (key === "confidence" && a.tags.includes("big")) weight += 1.0;
    if (key === "bravery" && vibe === "hero") weight += 1.5;
    if (key === "curiosity" && vibe === "mystery") weight += 1.2;
    if (key === "imagination" && a.tags.includes("colorful")) weight += 1.1;
    if (key === "friendship" && a.has("pink")) weight += 0.7;
    if (key === "rest" && (a.tags.includes("dreamy") || a.tags.includes("soft"))) weight += 1.4;

    const mapped = mapThemeCandidateToServerSafe(key);
    const current = weightedMap.get(mapped) ?? 0;
    weightedMap.set(mapped, current + weight);
  }

  const weighted = Array.from(weightedMap.entries()).map(([key, weight]) => ({
    key,
    weight: weight + scoreBoost(profileBoost?.topSubjects, key) + rnd() * 0.05,
  }));

  return weightedPickDeterministic(rnd, weighted);
}

function chooseActors(
  rnd: () => number,
  mode: SceneMode,
  vibe: SceneVibe,
  a: AnalysisResult,
  profileBoost?: ProfileBoost,
  preferredActors?: ActorId[],
  inferredSubject?: string,
  meaningTags?: string[],
  settingHint?: string
) {
  const base: ActorId[] =
    mode === "calm"
      ? ["hearts", "sparkles", "cloud"]
      : mode === "curious"
      ? ["stars", "sparkles", "cloud"]
      : mode === "brave"
      ? ["sparkles", "butterfly", "sun"]
      : ["butterfly", "sparkles", "rainbow"];

  const pool: ActorId[] = [
    "ladybug",
    "hearts",
    "rainbow",
    "cloud",
    "stars",
    "balloon",
    "sun",
    "waves",
    "sparkles",
    "butterfly",
  ];

  const weightedPool = pool.map((actor) => {
    let weight = 1;

    if (actor === "waves" && (a.tags.includes("horizon") || a.tags.includes("wide"))) weight += 2.0;
    if (actor === "balloon" && (a.tags.includes("tall") || a.tags.includes("floating"))) weight += 1.7;
    if (actor === "stars" && (a.tags.includes("top") || vibe === "mystery" || a.tags.includes("dreamy"))) weight += 1.8;
    if (actor === "sun" && (a.has("sun") || vibe === "bright" || a.tags.includes("warm"))) weight += 1.8;
    if (actor === "cloud" && (a.has("sky") || mode === "calm" || a.tags.includes("soft"))) weight += 1.3;
    if (actor === "rainbow" && a.tags.includes("colorful")) weight += 1.6;
    if (actor === "hearts" && (a.has("pink") || a.tags.includes("sweet"))) weight += 1.4;
    if (actor === "butterfly" && (mode === "playful" || a.has("grass") || a.tags.includes("nature"))) weight += 1.2;
    if (actor === "sparkles" && (vibe === "bright" || vibe === "hero" || a.tags.includes("colorful"))) weight += 1.3;
    if (actor === "ladybug" && (a.has("grass") || a.tags.includes("nature"))) weight += 1.1;

    if (inferredSubject === "tree" || inferredSubject === "flower" || inferredSubject === "butterfly") {
      if (actor === "butterfly" || actor === "ladybug") weight += 1.8;
    }

    if (inferredSubject === "sun" || inferredSubject === "rainbow") {
      if (actor === "sun" || actor === "rainbow" || actor === "sparkles") weight += 1.8;
    }

    if (inferredSubject === "moon" || inferredSubject === "star") {
      if (actor === "stars" || actor === "cloud") weight += 1.8;
    }

    if (inferredSubject === "wave" || inferredSubject === "fish") {
      if (actor === "waves" || actor === "cloud") weight += 1.6;
    }

    if (inferredSubject === "heart" || inferredSubject === "person") {
      if (actor === "hearts" || actor === "sparkles") weight += 1.6;
    }

    if (settingHint === "park" || settingHint === "outdoor_sky") {
      if (actor === "butterfly" || actor === "sun" || actor === "cloud" || actor === "rainbow") {
        weight += 0.9;
      }
    }

    if (settingHint === "bedtime_room" || settingHint === "calm_space") {
      if (actor === "stars" || actor === "cloud" || actor === "hearts") {
        weight += 0.9;
      }
    }

    if (includesAny(meaningTags || [], ["growth", "nature"])) {
      if (actor === "butterfly" || actor === "ladybug") weight += 0.8;
    }

    if (includesAny(meaningTags || [], ["hope", "joy", "wonder"])) {
      if (actor === "rainbow" || actor === "sun" || actor === "sparkles") weight += 0.8;
    }

    if (includesAny(meaningTags || [], ["calm", "rest", "dreams", "night"])) {
      if (actor === "cloud" || actor === "stars" || actor === "hearts") weight += 0.8;
    }

    if (Array.isArray(preferredActors) && preferredActors.includes(actor)) {
      weight += 2.2;
    }

    weight += scoreBoost(profileBoost?.topActors, actor);

    return { actor, weight: weight + rnd() * 0.05 };
  });

  const extrasCount =
    a.complexity === "simple" ? 1 : a.complexity === "medium" ? 2 : 3;

  const extras: ActorId[] = [];
  const available = weightedPool.slice();

  while (available.length && extras.length < extrasCount) {
    const picked = weightedPickDeterministic(
      rnd,
      available.map((x) => ({ key: x.actor, weight: x.weight }))
    );
    extras.push(picked);
    const idx = available.findIndex((x) => x.actor === picked);
    if (idx >= 0) available.splice(idx, 1);
  }

  const bias: ActorId[] = [];
  if (a.tags.includes("wide")) bias.push("rainbow", "waves");
  if (a.tags.includes("tall")) bias.push("balloon", "stars");
  if (a.tags.includes("top")) bias.push("stars", "sun", "cloud");
  if (a.tags.includes("bottom")) bias.push("waves");
  if (a.tags.includes("colorful")) bias.push("sparkles", "rainbow");
  if (a.tags.includes("mono")) bias.push("stars");
  if (a.tags.includes("dreamy")) bias.push("cloud", "stars");
  if (a.tags.includes("soft")) bias.push("hearts", "cloud");

  const actors = uniq([...(preferredActors || []), ...base, ...extras, ...bias]).slice(0, 6);
  const actorsSupported = actors.filter((x) => SUPPORTED_ACTORS.includes(x));
  const actorsSupportedSafe: ActorId[] = actorsSupported.length
    ? actorsSupported
    : ["butterfly", "sparkles"];

  return { actors, actorsSupportedSafe };
}

function buildStorySeed(
  mode: SceneMode,
  vibe: SceneVibe,
  a: AnalysisResult,
  theme: ServerSafeTheme,
  seed: number,
  inferredSubject?: string
) {
  const shapePart =
    a.subjectHint === "scene"
      ? "scene"
      : a.subjectHint === "symbol"
      ? "symbol"
      : "object";

  const sizePart =
    a.tags.includes("big")
      ? "big"
      : a.tags.includes("tiny")
      ? "tiny"
      : "mid";

  const moodPart =
    vibe === "soft"
      ? "gentle"
      : vibe === "bright"
      ? "light"
      : vibe === "mystery"
      ? "wonder"
      : vibe === "silly"
      ? "play"
      : "courage";

  const colorPart = a.dominantColor || "ink";
  const detailPart = a.complexity;
  const placePart = a.tags.includes("top")
    ? "sky"
    : a.tags.includes("bottom")
    ? "ground"
    : a.tags.includes("centered")
    ? "center"
    : "free";

  const subjectPart = cleanText(inferredSubject || "unknown", 24).toLowerCase() || "unknown";

  return `v5:${mode}:${vibe}:${theme}:${subjectPart}:${shapePart}:${sizePart}:${moodPart}:${colorPart}:${detailPart}:${placePart}:${String(
    seed % 100000
  ).padStart(5, "0")}`;
}

/* ============================
   Router
   ============================ */

export function routeScene(
  strokes: MiniStrokeIn[],
  kidName = "friend",
  profileBoost?: ProfileBoost
): SceneRoute {
  const a = analyze(strokes);
  const safe = Array.isArray(strokes) ? strokes : [];

  const headSig = safe
    .slice(0, 8)
    .map((s) => {
      const c = s?.color ?? "#111827";
      const head = (Array.isArray(s?.path) ? s.path : [])
        .slice(0, 10)
        .map((p) => `${(p?.[0] ?? 0).toFixed(3)},${(p?.[1] ?? 0).toFixed(3)}`)
        .join("|");
      return `${c}:${head}`;
    })
    .join("~");

  const profSig = profileBoost
    ? [
        (profileBoost.topVibes || [])
          .slice(0, 2)
          .map((x) => `${x.k}:${x.v}`)
          .join(","),
        (profileBoost.topActors || [])
          .slice(0, 3)
          .map((x) => `${x.k}:${x.v}`)
          .join(","),
        (profileBoost.topSubjects || [])
          .slice(0, 2)
          .map((x) => `${x.k}:${x.v}`)
          .join(","),
      ].join("|")
    : "";

  const sig =
    `${headSig}` +
    `|sc=${a.strokeCount}|tp=${a.totalPoints}|cov=${a.coverage.toFixed(3)}|asp=${a.aspect.toFixed(3)}` +
    `|cx=${a.bbox.cx.toFixed(3)}|cy=${a.bbox.cy.toFixed(3)}|w=${a.bbox.w.toFixed(3)}|h=${a.bbox.h.toFixed(3)}` +
    `|pal=${a.palette.join(",")}|dom=${a.dominantColor}|tags=${a.tags.join(",")}` +
    `|kid=${kidName}|prof=${profSig}`;

  const seed = hashString(sig);
  const rnd = seededRand(seed);

  let vibe = chooseVibe(rnd, a, profileBoost);
  let mode = chooseMode(vibe, a);
  let theme = chooseTheme(rnd, mode, vibe, a, profileBoost);

  const brainOverride = buildBrainOverride(a, mode, vibe, theme);
  mode = brainOverride.mode;
  vibe = brainOverride.vibe;
  theme = brainOverride.theme;

  const serverMode = chooseServerMode(mode, vibe, a);
  const { actors, actorsSupportedSafe } = chooseActors(
    rnd,
    mode,
    vibe,
    a,
    profileBoost,
    brainOverride.preferredActors,
    brainOverride.inferredSubject,
    brainOverride.meaningTags,
    brainOverride.settingHint
  );

  const subjectSeedPart = cleanText(brainOverride.inferredSubject || "unknown", 24).toLowerCase() || "unknown";
  const sceneId = `scene_${mode}_${vibe}_${subjectSeedPart}_${seed % 997}`;
  const storySeed = buildStorySeed(mode, vibe, a, theme, seed, brainOverride.inferredSubject);

  return {
    sceneId,
    mode,
    serverMode,
    theme,
    vibe,
    actors,
    actorsSupported: actorsSupportedSafe,
    storySeed,

    sketch: {
      subjectHint: a.subjectHint,
      coverage: a.coverage,
      loopRate: a.loopRate,
      strokeCount: a.strokeCount,
      bbox: { cx: a.bbox.cx, cy: a.bbox.cy, w: a.bbox.w, h: a.bbox.h },
    },

    meta: {
      strokeCount: a.strokeCount,
      totalPoints: a.totalPoints,
      coverage: a.coverage,
      aspect: a.aspect,
      complexity: a.complexity,
      palette: a.palette,
      dominantColor: a.dominantColor,
      primaryColorName: a.dominantColor,
      tags: a.tags,
    },
  };
}