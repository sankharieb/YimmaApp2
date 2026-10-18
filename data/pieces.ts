// data/pieces.ts
// ✅ FULL FILE — v3.2
// ✅ Stronger saved piece metadata for draw → animation → story
// ✅ Fixes:
// - palette typed safely as string[]
// - preserves cleaner story asset identity
// - keeps subject / guess / confidence consistent
// - prevents weak labels from sticking when not locked
// - prevents generic old titles like "Drawing: unknown" from sticking forever
// - stores richer normalized metadata without breaking current screens

import AsyncStorage from "@react-native-async-storage/async-storage";
import { guessSubject, type SubjectLabel } from "../ai/subjectLabeler";

export type NPoint = [number, number];

export type PieceStroke = {
  id: string;
  color: string;
  width: number;
  path: NPoint[];
};

export type MiniStroke = {
  color: string;
  path: NPoint[];
  w?: number;
  opacity?: number;
};

export type StoryPiece = {
  id: string;
  kidName: string;
  createdAt: number;
  signature: string;

  subjectLabel: SubjectLabel;
  subjectLocked?: boolean;

  subjectGuess?: SubjectLabel;
  subjectConfidence?: number;

  strokes?: PieceStroke[];
  miniStrokes?: MiniStroke[];

  title?: string;
  strokeCount?: number;
  source?: "drawing";

  // richer metadata for story flow
  storyReady?: boolean;
  storyAssetType?: "scene" | "object" | "symbol";
  bbox?: {
    cx: number;
    cy: number;
    w: number;
    h: number;
  };
  palette?: string[];
};

export type CommunicationInsight = {
  label: string;
  count: number;
};

export type CommunicationMemorySummary = {
  totalDrawings: number;
  repeatedSubjects: CommunicationInsight[];
  repeatedMeaningTags: CommunicationInsight[];
  recentSubjects: string[];
  strongestMode: "scene" | "object" | "symbol" | "mixed";
};

function normKid(kidName: string) {
  return (kidName || "kid").trim().toLowerCase().slice(0, 24);
}

export function piecesKey(kidName: string) {
  return `yimma:draw:pieces:${normKid(kidName)}`;
}

function clamp01(n: number) {
  return Math.max(0, Math.min(1, n));
}

function safeColor(c: any): string {
  const v = String(c || "").trim();
  return v || "#111827";
}

function uniqueStringArray(values: any[]): string[] {
  return Array.from(
    new Set(
      values
        .map((x) => safeColor(x))
        .filter((x): x is string => typeof x === "string" && x.length > 0)
    )
  );
}

const ALLOWED_LABELS = new Set<SubjectLabel>([
  "unknown",
  "house",
  "person",
  "flower",
  "tree",
  "sun",
  "cloud",
  "star",
  "waves",
  "balloon",
  "butterfly",
  "heart",
  "rainbow",
]);

function normalizeLabel(raw: any): SubjectLabel {
  const v = String(raw || "").toLowerCase().trim();
  if (!v) return "unknown";
  if (v === "human" || v === "man" || v === "woman" || v === "kid" || v === "people")
    return "person";
  if (v === "face") return "person";
  if (v === "home") return "house";
  if (v === "wave") return "waves";
  return ALLOWED_LABELS.has(v as SubjectLabel) ? (v as SubjectLabel) : "unknown";
}

function uniqueColorsFromMini(miniStrokes: MiniStroke[]): string[] {
  return uniqueStringArray(miniStrokes.map((s) => s.color));
}

function computeAssetType(
  bbox: { w: number; h: number; cx: number; cy: number },
  strokeCount: number
): "scene" | "object" | "symbol" {
  const coverage = bbox.w * bbox.h;
  if (coverage < 0.12 && strokeCount <= 2) return "symbol";
  if (coverage > 0.26 && strokeCount >= 6) return "scene";
  return "object";
}

function isGenericGeneratedTitle(value: string) {
  const t = value.trim().toLowerCase();
  return (
    t === "drawing" ||
    t === "drawing: unknown" ||
    t === "drawing: object" ||
    t === "drawing: symbol" ||
    t === "drawing: scene"
  );
}

function buildPieceTitle(
  finalLabel: SubjectLabel,
  subjectGuess: SubjectLabel,
  subjectConfidence: number,
  rawTitle: any
) {
  const incoming = String(rawTitle || "").trim();

  if (incoming && !isGenericGeneratedTitle(incoming)) {
    return incoming;
  }

  if (finalLabel !== "unknown") {
    return `Drawing: ${finalLabel}`;
  }

  if (subjectGuess !== "unknown" && subjectConfidence >= 0.45) {
    return `Drawing: ${subjectGuess}`;
  }

  return "Drawing";
}

function bestPieceSubject(piece: StoryPiece): string {
  const label = String(piece.subjectLabel || "").trim().toLowerCase();
  if (label && label !== "unknown") return label;

  const guess = String(piece.subjectGuess || "").trim().toLowerCase();
  if (guess && guess !== "unknown") return guess;

  return "";
}

function meaningTagsForPiece(piece: StoryPiece): string[] {
  const subject = bestPieceSubject(piece);
  const tags: string[] = [];

  if (subject === "heart") tags.push("feelings");
  if (subject === "person") tags.push("self expression");
  if (subject === "house") tags.push("home");
  if (subject === "sun" || subject === "star" || subject === "rainbow") tags.push("hope");
  if (subject === "cloud" || subject === "waves") tags.push("calm");
  if (subject === "flower" || subject === "tree" || subject === "butterfly") tags.push("nature");

  if (piece.storyAssetType === "scene") tags.push("big idea");
  if (piece.storyAssetType === "symbol") tags.push("small clue");

  return Array.from(new Set(tags));
}

function topInsights(counter: Map<string, number>, limit = 3): CommunicationInsight[] {
  return Array.from(counter.entries())
    .filter(([label]) => !!label)
    .sort((a, b) => {
      if (b[1] !== a[1]) return b[1] - a[1];
      return a[0].localeCompare(b[0]);
    })
    .slice(0, limit)
    .map(([label, count]) => ({ label, count }));
}

export function summarizeCommunicationMemory(
  pieces: StoryPiece[]
): CommunicationMemorySummary {
  const subjectCounts = new Map<string, number>();
  const meaningCounts = new Map<string, number>();
  const modeCounts = new Map<"scene" | "object" | "symbol", number>();
  const recentSubjects: string[] = [];

  for (const piece of Array.isArray(pieces) ? pieces : []) {
    const subject = bestPieceSubject(piece);
    if (subject) {
      subjectCounts.set(subject, (subjectCounts.get(subject) || 0) + 1);
      if (recentSubjects.length < 4 && !recentSubjects.includes(subject)) {
        recentSubjects.push(subject);
      }
    }

    for (const tag of meaningTagsForPiece(piece)) {
      meaningCounts.set(tag, (meaningCounts.get(tag) || 0) + 1);
    }

    if (
      piece.storyAssetType === "scene" ||
      piece.storyAssetType === "object" ||
      piece.storyAssetType === "symbol"
    ) {
      modeCounts.set(
        piece.storyAssetType,
        (modeCounts.get(piece.storyAssetType) || 0) + 1
      );
    }
  }

  let strongestMode: "scene" | "object" | "symbol" | "mixed" = "mixed";
  let strongestCount = 0;
  for (const mode of ["scene", "object", "symbol"] as const) {
    const count = modeCounts.get(mode) || 0;
    if (count > strongestCount) {
      strongestMode = mode;
      strongestCount = count;
    }
  }

  if (modeCounts.size > 1) {
    const sorted = Array.from(modeCounts.values()).sort((a, b) => b - a);
    if ((sorted[0] || 0) - (sorted[1] || 0) <= 1) {
      strongestMode = "mixed";
    }
  }

  return {
    totalDrawings: Array.isArray(pieces) ? pieces.length : 0,
    repeatedSubjects: topInsights(subjectCounts),
    repeatedMeaningTags: topInsights(meaningCounts),
    recentSubjects,
    strongestMode,
  };
}

export function normalizePiece(raw: any): StoryPiece | null {
  if (!raw || typeof raw !== "object") return null;

  const id = String(raw.id || "").trim();
  if (!id) return null;

  const kidName = String(raw.kidName || "kid");
  const createdAt = Number(raw.createdAt || 0) || Date.now();
  const signature = String(raw.signature || "");
  const subjectLocked = raw.subjectLocked === true;

  let strokes: PieceStroke[] = [];
  if (Array.isArray(raw.strokes)) {
    strokes = raw.strokes
      .filter((s: any) => s && Array.isArray(s.path) && s.path.length)
      .map((s: any, idx: number) => ({
        id: String(s.id || `s_${idx}`),
        color: safeColor(s.color),
        width: Number(s.width || 8) || 8,
        path: (s.path as any[]).map(
          (p) => [clamp01(Number(p?.[0] ?? 0)), clamp01(Number(p?.[1] ?? 0))] as NPoint
        ),
      }));
  }

  let miniStrokes: MiniStroke[] = [];
  if (Array.isArray(raw.miniStrokes)) {
    miniStrokes = raw.miniStrokes
      .filter((s: any) => s && Array.isArray(s.path) && s.path.length)
      .map((s: any) => ({
        color: safeColor(s.color),
        path: (s.path as any[]).map(
          (p) => [clamp01(Number(p?.[0] ?? 0)), clamp01(Number(p?.[1] ?? 0))] as NPoint
        ),
        w: typeof s.w === "number" ? s.w : undefined,
        opacity: typeof s.opacity === "number" ? s.opacity : undefined,
      }));
  }

  if (!strokes.length && miniStrokes.length) {
    strokes = miniStrokes.map((ms, idx) => ({
      id: `ms_${idx}`,
      color: safeColor(ms.color),
      width: 8,
      path: ms.path as NPoint[],
    }));
  }

  if (!miniStrokes.length && strokes.length) {
    miniStrokes = strokes.map((s) => ({
      color: safeColor(s.color),
      path: s.path as NPoint[],
      w: clamp01(Number(s.width || 8) / 14 + 0.6),
      opacity: 1,
    }));
  }

  const incomingLabel = normalizeLabel(raw.subjectLabel || "unknown");

  let subjectGuess: SubjectLabel =
    raw.subjectGuess ? normalizeLabel(raw.subjectGuess) : "unknown";
  let subjectConfidence =
    typeof raw.subjectConfidence === "number" ? clamp01(raw.subjectConfidence) : 0;

  let guessedBBox:
    | {
        cx: number;
        cy: number;
        w: number;
        h: number;
      }
    | undefined;

  if (miniStrokes.length) {
    const guessed = guessSubject(miniStrokes as any);
    guessedBBox = {
      cx: guessed.bbox.cx,
      cy: guessed.bbox.cy,
      w: guessed.bbox.w,
      h: guessed.bbox.h,
    };

    if (!subjectLocked) {
      const g = guessed.guesses[0];
      if (g?.label) {
        subjectGuess = normalizeLabel(g.label);
        subjectConfidence = clamp01(g.confidence);
      }
    }
  }

  let finalLabel: SubjectLabel = "unknown";
  if (subjectLocked) {
    finalLabel = incomingLabel;
  } else {
    if (subjectGuess !== "unknown" && subjectConfidence >= 0.45) {
      finalLabel = subjectGuess;
    } else {
      finalLabel = "unknown";
    }
  }

  const strokeCount = Number(raw.strokeCount || strokes.length) || strokes.length;

  const bbox =
    raw?.bbox &&
    typeof raw.bbox === "object" &&
    typeof raw.bbox.cx === "number" &&
    typeof raw.bbox.cy === "number" &&
    typeof raw.bbox.w === "number" &&
    typeof raw.bbox.h === "number"
      ? {
          cx: clamp01(raw.bbox.cx),
          cy: clamp01(raw.bbox.cy),
          w: clamp01(raw.bbox.w),
          h: clamp01(raw.bbox.h),
        }
      : guessedBBox;

  const palette: string[] = Array.isArray(raw.palette)
    ? uniqueStringArray(raw.palette)
    : uniqueColorsFromMini(miniStrokes);

  const storyAssetType =
    raw.storyAssetType === "scene" ||
    raw.storyAssetType === "object" ||
    raw.storyAssetType === "symbol"
      ? raw.storyAssetType
      : bbox
      ? computeAssetType(bbox, strokeCount)
      : "object";

  const storyReady =
    typeof raw.storyReady === "boolean"
      ? raw.storyReady
      : finalLabel !== "unknown" || subjectGuess !== "unknown";

  const title = buildPieceTitle(finalLabel, subjectGuess, subjectConfidence, raw.title);

  return {
    id,
    kidName,
    createdAt,
    signature,

    subjectLabel: finalLabel,
    subjectLocked,

    subjectGuess: subjectGuess !== "unknown" ? subjectGuess : undefined,
    subjectConfidence: subjectConfidence ? subjectConfidence : undefined,

    strokes,
    miniStrokes,
    title,
    strokeCount,
    source: raw.source === "drawing" ? "drawing" : undefined,

    storyReady,
    storyAssetType,
    bbox,
    palette,
  };
}

export async function listPieces(kidName: string): Promise<StoryPiece[]> {
  try {
    const raw = await AsyncStorage.getItem(piecesKey(kidName));
    const arr = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(arr)) return [];
    return arr
      .map(normalizePiece)
      .filter(Boolean)
      .sort((a: StoryPiece, b: StoryPiece) => b.createdAt - a.createdAt) as StoryPiece[];
  } catch {
    return [];
  }
}

export async function upsertPiece(
  kidName: string,
  piece: any
): Promise<StoryPiece | null> {
  const normalized = normalizePiece(piece);
  if (!normalized) return null;

  const all = await listPieces(kidName);
  const idx = all.findIndex((p) => p.id === normalized.id);
  const next =
    idx >= 0
      ? [...all.slice(0, idx), normalized, ...all.slice(idx + 1)]
      : [normalized, ...all];

  await AsyncStorage.setItem(piecesKey(kidName), JSON.stringify(next));
  return normalized;
}

export async function savePiece(piece: any): Promise<StoryPiece | null> {
  const kidName = String(piece?.kidName || "kid");
  return upsertPiece(kidName, piece);
}

export async function deletePiece(kidName: string, id: string): Promise<void> {
  const all = await listPieces(kidName);
  const next = all.filter((p) => p.id !== id);
  await AsyncStorage.setItem(piecesKey(kidName), JSON.stringify(next));
}

export async function clearPieces(kidName: string): Promise<void> {
  await AsyncStorage.removeItem(piecesKey(kidName));
}
