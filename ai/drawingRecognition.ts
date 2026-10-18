import { analyzeDrawing as analyzeDrawingBrain } from "./drawingBrain";
import { guessSubject, type SubjectLabel } from "./subjectLabeler";
const { extractDrawingTraits } = require("../shared/drawingTraitExtractor");

type StrokeInput = {
  color?: string;
  width?: number;
  path?: Array<[number, number]>;
};

type DrawingRecognitionImage = {
  uri?: string;
  mimeType?: string;
  width?: number;
  height?: number;
} | null | undefined;

export type DrawingRecognitionAlternate = {
  label: SubjectLabel;
  confidence: number;
  reasons?: string[];
};

export type DrawingRecognitionResult = {
  primaryLabel: SubjectLabel;
  confidence: number;
  alternateLabels: DrawingRecognitionAlternate[];
  recognizedSubjects: SubjectLabel[];
  renderFamily?: string;
  worldFamily?: string;
  worldVariant?: string;
  family?: string;
  anchorMode?: string;
  source: "local_heuristic" | "shared_brain" | "merged";
  subjectLocked: boolean;
  image?: DrawingRecognitionImage;
  debug?: {
    localTop?: string;
    brainSubject?: string;
    brainRenderFamily?: string;
    brainConfidence?: number;
    doorScore?: number;
    homeCozyScore?: number;
    doorLostReason?: string;
    traitDebug?: {
      roundShape: number;
      tallBox: number;
      wideLowBody: number;
      closedLoopCount: number;
      symmetry: number;
      verticalGroup: number;
      horizontalBase: number;
      limbEvidence: number;
      headBodyEvidence: number;
      roofEvidence: number;
      wheelEvidence: number;
      faceLikeEvidence: number;
      tailEarEvidence: number;
      wingEvidence: number;
      waveEvidence: number;
      skyArcEvidence: number;
      enclosedRectangle: number;
      smallKnobEvidence: number;
      canvasPosition: {
        x: number;
        y: number;
        topDensity: number;
        bottomDensity: number;
        centerDensity: number;
      };
      sizeRatio: {
        aspect: number;
        coverage: number;
        width: number;
        height: number;
      };
      strokeCount: number;
      roughness: number;
    };
  };
};

type RecognizeDrawingSubjectArgs = {
  strokes: StrokeInput[];
  image?: DrawingRecognitionImage;
  subjectGuess?: string;
  subjectConfidence?: number;
  subjectLocked?: boolean;
  recognizedSubjects?: string[];
};

function clamp01(value: number) {
  return Math.max(0, Math.min(1, value));
}

function normalizeSubjectLabel(raw: unknown): SubjectLabel {
  const value = String(raw || "").trim().toLowerCase();
  if (value === "wave" || value === "waves") return "waves";
  if (value === "face" || value === "person") return "person";
  if (value === "magic" || value === "abstract" || value === "abstract_magic") {
    return "abstract_magic";
  }
  if (
    value === "door" ||
    value === "house" ||
    value === "car" ||
    value === "bird" ||
    value === "plane" ||
    value === "fish" ||
    value === "rocket" ||
    value === "flower" ||
    value === "tree" ||
    value === "cloud" ||
    value === "balloon" ||
    value === "star" ||
    value === "sun" ||
    value === "ball" ||
    value === "dog" ||
    value === "cat" ||
    value === "moon" ||
    value === "boat" ||
    value === "heart" ||
    value === "butterfly" ||
    value === "rainbow" ||
    value === "unknown"
  ) {
    return value;
  }
  return "unknown";
}

function uniqSubjectLabels(values: unknown[]) {
  const out: SubjectLabel[] = [];
  const seen = new Set<string>();
  for (const value of values) {
    const label = normalizeSubjectLabel(value);
    if (!label || label === "unknown" || seen.has(label)) continue;
    seen.add(label);
    out.push(label);
  }
  return out;
}

export function recognizeDrawingSubject(
  args: RecognizeDrawingSubjectArgs
): DrawingRecognitionResult {
  const strokes = Array.isArray(args?.strokes) ? args.strokes : [];
  const traitDebug = extractDrawingTraits({ strokes });
  const local = guessSubject(
    strokes.map((stroke) => ({
      color: String(stroke?.color || "#111111"),
      path: Array.isArray(stroke?.path) ? stroke.path : [],
    }))
  ).guesses.slice(0, 6);

  const brain = analyzeDrawingBrain({
    strokes,
    subjectGuess: args?.subjectGuess,
    recognizedSubjects: args?.recognizedSubjects,
    subjectConfidence: args?.subjectConfidence,
    subjectLocked: args?.subjectLocked,
  });

  const localTop = local[0];
  const localPrimary = normalizeSubjectLabel(localTop?.label);
  const brainPrimary = normalizeSubjectLabel(brain?.renderFamily || brain?.subject);
  const lockedPrimary =
    args?.subjectLocked === true ? normalizeSubjectLabel(args?.subjectGuess) : "unknown";

  let primaryLabel: SubjectLabel =
    lockedPrimary !== "unknown"
      ? lockedPrimary
      : localPrimary !== "unknown"
        ? localPrimary
        : brainPrimary;

  if (primaryLabel === "unknown" && local.length) {
    primaryLabel = normalizeSubjectLabel(local[0]?.label);
  }

  const localPrimaryConfidence =
    local.find((item) => normalizeSubjectLabel(item.label) === primaryLabel)?.confidence ?? 0;
  const doorScore =
    local.find((item) => normalizeSubjectLabel(item.label) === "door")?.confidence ?? 0;
  const houseScore =
    local.find((item) => normalizeSubjectLabel(item.label) === "house")?.confidence ?? 0;
  const homeCozyScore = Math.max(doorScore, houseScore);
  const brainConfidence = Number(brain?.confidenceScore ?? 0);
  const confidence = clamp01(
    primaryLabel === lockedPrimary && lockedPrimary !== "unknown"
      ? Math.max(Number(args?.subjectConfidence ?? 0.72), localPrimaryConfidence, brainPrimary === primaryLabel ? brainConfidence : 0)
      : primaryLabel === localPrimary && localPrimary !== "unknown"
        ? Math.max(localPrimaryConfidence, brainPrimary === primaryLabel ? brainConfidence : 0)
        : brainPrimary === primaryLabel
          ? brainConfidence
          : 0
  );

  const alternateLabels = [
    ...local.map((item) => ({
      label: normalizeSubjectLabel(item.label),
      confidence: clamp01(Number(item.confidence || 0)),
      reasons: Array.isArray(item.reasons) ? item.reasons : [],
    })),
    ...(Array.isArray(brain?.alternateSubjects) ? brain.alternateSubjects : []).map((label: string) => ({
      label: normalizeSubjectLabel(label),
      confidence: clamp01(Math.max(brainConfidence - 0.08, 0.2)),
      reasons: ["brain alternate"],
    })),
  ]
    .filter((item) => item.label !== "unknown" && item.label !== primaryLabel)
    .filter(
      (item, index, arr) =>
        arr.findIndex((candidate) => candidate.label === item.label) === index
    )
    .sort((a, b) => b.confidence - a.confidence);

  const recognizedSubjects = uniqSubjectLabels([
    primaryLabel,
    ...alternateLabels.map((item) => item.label),
    ...(Array.isArray(args?.recognizedSubjects) ? args.recognizedSubjects : []),
    brain?.subject,
    brain?.renderFamily,
  ]);

  const source =
    brainPrimary !== "unknown" && localPrimary !== "unknown" && brainPrimary === localPrimary
      ? "merged"
      : primaryLabel === brainPrimary && brainPrimary !== "unknown"
        ? "shared_brain"
        : "local_heuristic";
  let doorLostReason = "";
  if (doorScore > 0 && primaryLabel !== "door") {
    if (primaryLabel === "house") doorLostReason = "house_scored_higher_than_door";
    else if (primaryLabel === "unknown") doorLostReason = "door_not_confident_enough";
    else doorLostReason = `door_lost_to_${primaryLabel}`;
  } else if (doorScore <= 0 && primaryLabel !== "door") {
    doorLostReason = "door_not_detected";
  }

  return {
    primaryLabel,
    confidence,
    alternateLabels,
    recognizedSubjects,
    renderFamily: String(brain?.renderFamily || "").trim() || undefined,
    worldFamily: String(brain?.worldFamily || "").trim() || undefined,
    worldVariant: String(brain?.worldVariant || "").trim() || undefined,
    family: String(brain?.family || "").trim() || undefined,
    anchorMode: String(brain?.anchorMode || "").trim() || undefined,
    source,
    subjectLocked: args?.subjectLocked === true,
    image: args?.image,
    debug: {
      localTop: localPrimary !== "unknown" ? localPrimary : undefined,
      brainSubject: normalizeSubjectLabel(brain?.subject),
      brainRenderFamily: normalizeSubjectLabel(brain?.renderFamily),
      brainConfidence,
      doorScore: Number(doorScore.toFixed(3)),
      homeCozyScore: Number(homeCozyScore.toFixed(3)),
      doorLostReason: doorLostReason || undefined,
      traitDebug,
    },
  };
}
