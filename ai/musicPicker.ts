// ai/musicPicker.ts
// ✅ FULL corrected for YOUR current AnimPlayer + serverMode routing
// ✅ Backward compatible: pickMusicTrack("magic"|"reveal", strokes)
// ✅ Also accepts serverMode: "calm"|"focus"|"dream"|"mystery"|"happy"|"bounce"|"sparkle"
// ✅ Deterministic: same drawing => same track choice
// ✅ Returns ids AnimPlayer can resolve via TRACK_ALIASES

export type MusicKind = "magic" | "reveal";

// From your server/router:
export type ServerMode = "calm" | "focus" | "dream" | "mystery" | "happy" | "bounce" | "sparkle";

export type MusicInput = MusicKind | ServerMode;

export type MiniStrokeIn = { color: string; path: Array<[number, number]> };

function hashString(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function seededRand(seed: number) {
  // Mulberry32
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp01(v: number) {
  const n = Number(v);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(1, n));
}

function colorName(hex: string) {
  const h = String(hex || "").toLowerCase();
  const map: Record<string, string> = {
    "#111827": "ink",
    "#2563eb": "sky",
    "#f59e0b": "sun",
    "#10b981": "grass",
    "#ec4899": "pink",
  };
  return map[h] ?? "other";
}

function analyze(strokes: MiniStrokeIn[]) {
  let totalPoints = 0;
  const colors = new Map<string, number>();

  let minX = 1,
    minY = 1,
    maxX = 0,
    maxY = 0;

  const safe = Array.isArray(strokes) ? strokes : [];

  for (const s of safe) {
    if (!s) continue;
    const c = s.color ?? "#111827";
    colors.set(c, (colors.get(c) ?? 0) + 1);

    const path = Array.isArray(s.path) ? s.path : [];
    for (const pt of path) {
      const x = clamp01((pt as any)?.[0] ?? 0);
      const y = clamp01((pt as any)?.[1] ?? 0);
      totalPoints++;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }

  const w = clamp01(maxX - minX);
  const h = clamp01(maxY - minY);
  const coverage = clamp01(w * h);

  const palette = Array.from(colors.keys()).map(colorName);
  const hasPink = palette.includes("pink");
  const hasSunSky = palette.includes("sun") && palette.includes("sky");
  const hasInk = palette.includes("ink");

  const mood = hasSunSky ? "bright" : hasPink ? "playful" : hasInk ? "mysterious" : "calm";
  const complexity = totalPoints < 40 ? "simple" : totalPoints < 140 ? "detailed" : "super";

  return { mood, complexity, coverage, totalPoints };
}

/**
 * ✅ IMPORTANT: Must match what AnimPlayer can resolve via TRACK_ALIASES:
 *
 * reveal:  calm | dream | mystery | soft
 * magic:   happy | bounce | sparkle
 */
type RevealTrack = "calm" | "dream" | "mystery" | "soft";
type MagicTrack = "happy" | "bounce" | "sparkle";

const REVEAL_POOL_BY_MOOD: Record<string, RevealTrack[]> = {
  bright: ["dream", "calm", "soft"],
  playful: ["soft", "calm", "dream"],
  mysterious: ["mystery", "dream", "soft"],
  calm: ["calm", "soft", "dream"],
};

const MAGIC_POOL_BY_MOOD: Record<string, MagicTrack[]> = {
  bright: ["sparkle", "happy", "bounce"],
  playful: ["bounce", "happy", "sparkle"],
  mysterious: ["sparkle", "happy"],
  calm: ["happy", "sparkle"],
};

// ---- Input normalization ----

// Map serverMode -> (kind, preferredTrackIfAny)
function normalizeMusicInput(input: MusicInput): { kind: MusicKind; preferred?: string } {
  if (input === "magic" || input === "reveal") return { kind: input };

  // serverMode handling:
  switch (input) {
    case "happy":
    case "bounce":
    case "sparkle":
      return { kind: "magic", preferred: input };
    case "mystery":
      return { kind: "reveal", preferred: "mystery" };
    case "dream":
      return { kind: "reveal", preferred: "dream" };
    case "focus":
      // focus is a reveal-style loop, but less sleepy than dream
      return { kind: "reveal", preferred: "calm" };
    case "calm":
    default:
      return { kind: "reveal", preferred: "calm" };
  }
}

/**
 * ✅ Main picker
 * - input: "magic"|"reveal" OR serverMode ("sparkle", "focus", etc.)
 * - returns a track id AnimPlayer can play
 */
export function pickMusicTrack(input: MusicInput, strokes: MiniStrokeIn[]): string {
  const a = analyze(strokes);
  const safe = Array.isArray(strokes) ? strokes : [];

  const norm = normalizeMusicInput(input);

  // Deterministic signature
  const sig =
    safe
      .slice(0, 6)
      .map((s) => {
        const c = s?.color ?? "#111827";
        const path = Array.isArray(s?.path) ? s.path : [];
        const head = path
          .slice(0, 6)
          .map((p) => `${clamp01((p as any)?.[0] ?? 0).toFixed(2)},${clamp01((p as any)?.[1] ?? 0).toFixed(2)}`)
          .join("|");
        return `${c}:${head}`;
      })
      .join("~") +
    `|${a.totalPoints}|${a.coverage.toFixed(2)}|${a.mood}|${a.complexity}|${String(input)}|${norm.kind}|${norm.preferred ?? ""}`;

  const rnd = seededRand(hashString(sig));

  if (norm.kind === "magic") {
    const pool = MAGIC_POOL_BY_MOOD[a.mood] ?? MAGIC_POOL_BY_MOOD.calm;
    // If preferred is in pool, bias toward it
    if (norm.preferred && pool.includes(norm.preferred as MagicTrack)) {
      // 70% preferred, 30% pool random (still deterministic)
      return rnd() < 0.7 ? (norm.preferred as string) : pool[Math.floor(rnd() * pool.length)];
    }
    return pool[Math.floor(rnd() * pool.length)];
  } else {
    const pool = REVEAL_POOL_BY_MOOD[a.mood] ?? REVEAL_POOL_BY_MOOD.calm;
    if (norm.preferred && pool.includes(norm.preferred as RevealTrack)) {
      return rnd() < 0.7 ? (norm.preferred as string) : pool[Math.floor(rnd() * pool.length)];
    }
    return pool[Math.floor(rnd() * pool.length)];
  }
}
