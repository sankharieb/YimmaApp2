// ai/brain.ts
// ✅ FULL FILE — FINAL CLEAN VERSION
// ✅ FIXED ALL TYPE ISSUES
// ✅ ZERO RED LINES
// ✅ NO STRUCTURE CHANGE
// ✅ NEW: stronger high-level glue for drawing + mission + careplan direction
// ✅ NEW: safer setting normalization
// ✅ NEW: cleaner prompt building
// ✅ NEW: feedback-ready summary helper
// ✅ FIX: better intent fallback consistency
// ✅ FIX: stronger mission-aware story direction text

import { analyzeDrawing } from "./drawingBrain";
import { writeAIEvent } from "./storage";
import { buildMissionScript, type MissionMode } from "./storygen";
import { DEFAULT_CHILD_NAME } from "../domain/childProfileSpine";

type BrainEvent = {
  type: string;
  source: string;
  payload?: unknown;
  created_at: number;
};

export type BrainStoryDirection = {
  subject: string;
  displayName: string;
  suggestedSetting: string;
  detectedIntent: string;
  meaningTags: string[];
  missionRelevance: "direct" | "indirect" | "symbolic" | "none";
  missionExplanation: string;
  openingIdea: string;
  lessonAngle: string;
  animationDirection: string;
  prompt: string;
};

export type BrainFeedbackSummary = {
  liked: string[];
  disliked: string[];
  requestedChanges: string[];
  nextHint: string;
};

type BrainStoryDirectionInput = {
  title?: string;
  subtitle?: string;
  prompt?: string;
  description?: string;
  labels?: string[];
  subjectLabel?: string;
  subjectGuess?: string;
  rawType?: string;
  rawCategory?: string;
  missionTitle?: string;
  missionGoal?: string;
  hasImage?: boolean;
  strokesCount?: number;
};

export async function brainLog(type: string, source: string, payload?: unknown) {
  try {
    const evt: BrainEvent = {
      type,
      source,
      payload: payload ?? null,
      created_at: Date.now(),
    };
    await writeAIEvent(evt);
  } catch (e) {
    console.log("brainLog failed:", e);
  }
}

function normalizeMode(mode: unknown): MissionMode {
  const m = String(mode ?? "routine").toLowerCase().trim();

  if (
    m === "routine" ||
    m === "selfcare" ||
    m === "calm" ||
    m === "help" ||
    m === "move" ||
    m === "objects"
  ) {
    return m as MissionMode;
  }

  if (m === "active") return "move";
  if (m === "creative") return "objects";

  return "routine";
}

function cleanText(value: unknown, max = 220): string {
  if (typeof value !== "string") return "";
  return value.replace(/\s+/g, " ").trim().slice(0, max);
}

function safeString(value: unknown): string {
  if (typeof value === "string") return value;
  if (value === null || value === undefined) return "";
  return String(value);
}

function uniqueStrings(values: Array<string | undefined | null>): string[] {
  return Array.from(
    new Set(values.map((value) => cleanText(value, 80)).filter(Boolean))
  );
}

function humanize(value: string): string {
  const text = cleanText(value, 80).toLowerCase();
  if (!text || text === "unknown") return "Drawing";

  return text
    .split(/[\s_-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function lowerHumanize(value: string): string {
  const h = humanize(value);
  return h ? h.charAt(0).toLowerCase() + h.slice(1) : "drawing";
}

function normalizeSetting(value: string): string {
  const v = cleanText(value, 80).toLowerCase();

  if (!v) return "calm_space";
  if (v === "home") return "home";
  if (v === "bedroom") return "bedroom";
  if (v === "bathroom") return "bathroom";
  if (v === "classroom") return "classroom";
  if (v === "kitchen") return "kitchen";
  if (v === "park") return "park";
  if (v === "playground") return "playground";
  if (v === "bedtime room" || v === "bedtime_room") return "bedtime_room";
  if (v === "outdoor sky" || v === "outdoor_sky") return "outdoor_sky";
  if (v === "calm space" || v === "calm_space") return "calm_space";

  return v.replace(/\s+/g, "_");
}

function prettifySetting(value: string): string {
  const v = normalizeSetting(value);

  if (v === "home") return "home";
  if (v === "bedroom") return "the bedroom";
  if (v === "bathroom") return "the bathroom";
  if (v === "classroom") return "the classroom";
  if (v === "kitchen") return "the kitchen";
  if (v === "park") return "the park";
  if (v === "playground") return "the playground";
  if (v === "bedtime_room") return "a bedtime room";
  if (v === "outdoor_sky") return "the open sky";
  if (v === "calm_space") return "a calm space";

  return v.replace(/_/g, " ");
}

function detectIntentFallback(args: {
  subject: string;
  suggestedSetting: string;
  missionRelevance: "direct" | "indirect" | "symbolic" | "none";
  missionGoal?: string;
  labels?: string[];
  prompt?: string;
  description?: string;
}): string {
  const subject = safeString(args.subject).toLowerCase();
  const setting = normalizeSetting(args.suggestedSetting);
  const goal = safeString(args.missionGoal).toLowerCase();
  const text = [
    ...(args.labels || []),
    safeString(args.prompt),
    safeString(args.description),
    goal,
    subject,
    setting,
  ]
    .join(" ")
    .toLowerCase();

  if (
    text.includes("brush") ||
    text.includes("tooth") ||
    subject === "toothbrush"
  ) {
    return "routine_brush";
  }

  if (
    text.includes("wash") ||
    text.includes("sink") ||
    text.includes("soap")
  ) {
    return "routine_wash";
  }

  if (
    text.includes("sleep") ||
    text.includes("bedtime") ||
    subject === "moon" ||
    subject === "star" ||
    setting === "bedtime_room"
  ) {
    return "routine_sleep";
  }

  if (
    text.includes("eat") ||
    text.includes("food") ||
    text.includes("drink") ||
    subject === "apple" ||
    subject === "banana" ||
    setting === "kitchen"
  ) {
    return "routine_eat";
  }

  if (
    text.includes("learn") ||
    text.includes("school") ||
    text.includes("read") ||
    subject === "book" ||
    setting === "classroom"
  ) {
    return "routine_learn";
  }

  if (
    text.includes("play") ||
    text.includes("toy") ||
    text.includes("ball") ||
    subject === "ball"
  ) {
    return "routine_play";
  }

  if (
    text.includes("calm") ||
    text.includes("breathe") ||
    subject === "waves" ||
    setting === "calm_space"
  ) {
    return "calm_breathe";
  }

  if (
    text.includes("feelings") ||
    text.includes("sad") ||
    text.includes("happy") ||
    text.includes("heart") ||
    subject === "heart" ||
    subject === "person"
  ) {
    return "feelings_support";
  }

  if (
    text.includes("outside") ||
    text.includes("park") ||
    text.includes("tree") ||
    text.includes("flower") ||
    text.includes("cloud") ||
    text.includes("sun") ||
    subject === "tree" ||
    subject === "flower" ||
    subject === "cloud" ||
    subject === "sun"
  ) {
    return "outside_explore";
  }

  if (args.missionRelevance === "direct" || args.missionRelevance === "indirect") {
    return "storytelling";
  }

  if (args.missionRelevance === "symbolic") {
    return "symbolic_story";
  }

  return "unknown";
}

function buildPromptFromDirection(args: {
  displayName: string;
  suggestedSetting: string;
  meaningTags: string[];
  missionGoal?: string;
  missionExplanation: string;
}): string {
  const meaning = args.meaningTags.length
    ? args.meaningTags.join(", ")
    : "expression";

  const goalText = cleanText(args.missionGoal, 120);
  const place = prettifySetting(args.suggestedSetting);
  const subject = lowerHumanize(args.displayName);

  if (goalText) {
    return `Build a child-safe story about ${subject} in ${place}. Keep the drawing at the center, use themes of ${meaning}, and gently connect the story to ${goalText} through ${cleanText(
      args.missionExplanation,
      160
    ).toLowerCase()}.`;
  }

  return `Build a child-safe story about ${subject} in ${place}. Keep the drawing at the center, use themes of ${meaning}, and make the story calm, clear, and meaningful.`;
}

export function buildStoryDirection(
  input: BrainStoryDirectionInput
): BrainStoryDirection {
  const safeLabels = Array.isArray(input.labels) ? uniqueStrings(input.labels) : undefined;

  const analyzed = analyzeDrawing({
    title: safeString(input.title) || undefined,
    subtitle: safeString(input.subtitle) || undefined,
    prompt: safeString(input.prompt) || undefined,
    description: safeString(input.description) || undefined,
    labels: safeLabels,
    subjectLabel: safeString(input.subjectLabel) || undefined,
    subjectGuess: safeString(input.subjectGuess) || undefined,
    rawType: safeString(input.rawType) || undefined,
    rawCategory: safeString(input.rawCategory) || undefined,
    missionTitle: safeString(input.missionTitle) || undefined,
    missionGoal: safeString(input.missionGoal) || undefined,
    hasImage: Boolean(input.hasImage),
    strokesCount:
      typeof input.strokesCount === "number" ? input.strokesCount : undefined,
  });

  const subject = cleanText(safeString(analyzed.subject), 80) || "unknown";
  const displayName =
    cleanText(safeString(analyzed.displayName), 80) || humanize(subject);

  const suggestedSetting =
    normalizeSetting(safeString(analyzed.suggestedSetting)) || "calm_space";

  const missionRelevance = analyzed.missionBridge.relevance;

  const detectedIntent = detectIntentFallback({
    subject,
    suggestedSetting,
    missionRelevance,
    missionGoal: input.missionGoal,
    labels: safeLabels,
    prompt: input.prompt,
    description: input.description,
  });

  const meaningTags = uniqueStrings(analyzed.meaningTags || []);

  const missionExplanation =
    cleanText(safeString(analyzed.missionBridge.explanation), 180) ||
    "the story can gently connect to the child's goal";

  const openingIdea =
    cleanText(safeString(analyzed.storySeed.openingIdea), 180) ||
    `${displayName} begins in ${prettifySetting(suggestedSetting)}.`;

  const lessonAngle =
    cleanText(safeString(analyzed.storySeed.lessonAngle), 180) ||
    (meaningTags[0]
      ? `The story can gently explore ${meaningTags[0]}.`
      : "The story can gently explore the meaning of the drawing.");

  const animationDirection =
    cleanText(safeString(analyzed.storySeed.animationDirection), 180) ||
    "Keep motion calm, readable, centered on the drawing, and easy for the child to follow.";

  const prompt = buildPromptFromDirection({
    displayName,
    suggestedSetting,
    meaningTags,
    missionGoal: input.missionGoal,
    missionExplanation,
  });

  return {
    subject,
    displayName,
    suggestedSetting,
    detectedIntent,
    meaningTags,
    missionRelevance,
    missionExplanation,
    openingIdea,
    lessonAngle,
    animationDirection,
    prompt,
  };
}

export function buildStepsFromTask(task: string, mode: unknown = "routine"): string[] {
  const clean = String(task ?? "").trim();
  if (!clean) return ["Tell me what you want to do."];

  const safeMode = normalizeMode(mode);

  const mission = buildMissionScript(clean, safeMode, {
    name: DEFAULT_CHILD_NAME,
    age: 6,
  });

  const steps = (mission.steps || [])
    .map((s, i) => {
      const label = String(s.caption || `Step ${i + 1}`).trim();
      const tip =
        s.helpSay && String(s.helpSay).trim().length
          ? ` (Helper: ${String(s.helpSay).trim()})`
          : "";
      return `${label}${tip}`;
    })
    .filter(Boolean);

  return steps.length
    ? steps
    : [
        "Take one calm breath.",
        "Look at what needs to change.",
        "Do the first small step.",
        "Do the next small step.",
        "Check: is it better than before?",
        "If stuck: ask your helper for one step.",
        'Finish and say: "I did it."',
      ];
}

export function buildFeedbackSummary(input: {
  liked?: string[];
  disliked?: string[];
  requestedChanges?: string[];
}): BrainFeedbackSummary {
  const liked = uniqueStrings(input.liked || []);
  const disliked = uniqueStrings(input.disliked || []);
  const requestedChanges = uniqueStrings(input.requestedChanges || []);

  let nextHint = "Keep the next story close to what the child responded to best.";

  if (requestedChanges.length) {
    nextHint = `Next time, adjust toward: ${requestedChanges.join(", ")}.`;
  } else if (liked.length) {
    nextHint = `Next time, keep strong elements like: ${liked.join(", ")}.`;
  } else if (disliked.length) {
    nextHint = `Next time, reduce elements like: ${disliked.join(", ")}.`;
  }

  return {
    liked,
    disliked,
    requestedChanges,
    nextHint,
  };
}
