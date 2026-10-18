// ai/storyFromCareplan.ts
import { loadCarePlan, type CareGoal } from "@data/careplan";
import { analyzeDrawing } from "./drawingBrain";

export type Path = "calm" | "active" | "creative";

export type StorySeedDraft = {
  path: Path;
  theme?: string;
  useCarePlan?: boolean;

  // drawing-aware bridge inputs
  drawingTitle?: string;
  drawingSubtitle?: string;
  drawingPrompt?: string;
  drawingDescription?: string;
  drawingLabels?: string[];
  subjectLabel?: string;
  subjectGuess?: string;
  rawType?: string;
  rawCategory?: string;
  hasImage?: boolean;
  strokesCount?: number;
};

export type ActiveGoalPick = {
  goal: CareGoal;
  pickedBy: "highestPriorityActive" | "mostRecentActive";
};

type DrawingBridge = {
  subject: string;
  displayName: string;
  suggestedSetting: string;
  meaningTags: string[];
  missionRelevance: "direct" | "indirect" | "symbolic" | "none";
  missionExplanation: string;
  openingIdea: string;
  lessonAngle: string;
  animationDirection: string;
};

function safeText(v: any) {
  return String(v ?? "").trim();
}

function uniqueStrings(values: Array<string | undefined | null>) {
  return Array.from(new Set(values.map((value) => safeText(value)).filter(Boolean)));
}

function humanize(value: string) {
  const text = safeText(value).toLowerCase();
  if (!text || text === "unknown") return "drawing";

  return text
    .split(/[\s_-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function lowerHumanize(value: string) {
  const text = humanize(value);
  if (!text) return "drawing";
  return text.charAt(0).toLowerCase() + text.slice(1);
}

function prettifySetting(setting: string) {
  const value = safeText(setting).toLowerCase();

  if (!value) return "a gentle place";
  if (value === "home") return "home";
  if (value === "bedroom") return "the bedroom";
  if (value === "bathroom") return "the bathroom";
  if (value === "classroom") return "the classroom";
  if (value === "kitchen") return "the kitchen";
  if (value === "park") return "the park";
  if (value === "playground") return "the playground";
  if (value === "bedtime_room") return "a bedtime room";
  if (value === "outdoor_sky") return "the open sky";
  if (value === "calm_space") return "a calm space";

  return value.replace(/_/g, " ");
}

function getGoalFocusLine(goal: CareGoal) {
  const title = safeText(goal.title) || "today's goal";
  const firstStep = safeText(goal.steps?.[0]?.text);

  if (firstStep) {
    return `Today we are working on ${title.toLowerCase()}, starting with ${firstStep.toLowerCase()}.`;
  }

  return `Today we are working on ${title.toLowerCase()}.`;
}

function getGoalStepLines(goal: CareGoal, path: Path) {
  const steps = (goal.steps ?? [])
    .map((step) => safeText(step.text))
    .filter(Boolean)
    .slice(0, 6);

  if (!steps.length) {
    if (path === "calm") {
      return [
        "We will go slowly, one little step at a time.",
        "Yimma will stay close and help the child feel safe.",
      ];
    }

    if (path === "active") {
      return [
        "We will move forward step by step with energy and focus.",
        "Yimma will keep the child encouraged the whole time.",
      ];
    }

    return [
      "We will imagine the next step and build it together.",
      "Yimma will help turn the goal into a story world.",
    ];
  }

  return steps.map((text, index) => {
    const n = index + 1;

    if (path === "calm") return `${n}. ${text} ... slow and steady.`;
    if (path === "active") return `${n}. ${text} — ready, set, go.`;
    return `${n}. ${text} — let’s imagine it together.`;
  });
}

function pickActiveGoal(goals: CareGoal[]): ActiveGoalPick | null {
  const active = goals.filter((goal) => !!goal.active);

  if (!active.length) return null;

  const sorted = [...active].sort((a, b) => {
    const pa = Number(a.priority ?? 3);
    const pb = Number(b.priority ?? 3);
    if (pa !== pb) return pa - pb;

    const ua = Number((a as any).updatedAt ?? (a as any).createdAt ?? 0);
    const ub = Number((b as any).updatedAt ?? (b as any).createdAt ?? 0);
    return ub - ua;
  });

  return { goal: sorted[0], pickedBy: "highestPriorityActive" };
}

function buildChorus(path: Path, title: string) {
  if (path === "calm") {
    return [
      `🎵 Slow and steady, ${title}, slow and steady…`,
      "Breathe in… breathe out… we are ready. 🎵",
    ].join("\n");
  }

  if (path === "active") {
    return [
      `🎵 Let’s go, let’s go — ${title}!`,
      "One, two, three — you’ve got this, you’re so strong! 🎵",
    ].join("\n");
  }

  return [
    `🎵 Imagine, imagine — ${title}!`,
    "Make it sparkle, make it shine, your ideas are bright! 🎵",
  ].join("\n");
}

function pathVoice(path: Path) {
  if (path === "calm") {
    return {
      opener: "It was a gentle moment — soft, safe, and quiet.",
      pacing: "slow",
      encouragement: "Tiny steps count. You’re doing great.",
      sound: "shhh…",
      bridgeMood: "soft and steady",
    };
  }

  if (path === "active") {
    return {
      opener: "It was a bright, busy moment — energy in the air!",
      pacing: "snappy",
      encouragement: "Strong body. Focus mind. You’ve got this!",
      sound: "pop-pop!",
      bridgeMood: "strong and ready",
    };
  }

  return {
    opener: "It was a curious, creative moment — like colors waking up.",
    pacing: "playful",
    encouragement: "Your imagination is powerful. Let’s create!",
    sound: "ding!",
    bridgeMood: "bright and imaginative",
  };
}

function buildStepsVerse(goal: CareGoal, path: Path) {
  const voice = pathVoice(path);
  const lines = getGoalStepLines(goal, path);

  const call =
    path === "calm"
      ? 'Yimma: "Ready?"  You: "Ready."'
      : path === "active"
      ? 'Yimma: "Power!"  You: "Power!"'
      : 'Yimma: "Create!" You: "Create!"';

  return [call, "", ...lines, "", `Yimma says: "${voice.encouragement}"`].join("\n");
}

function buildDrawingBridge(draft: StorySeedDraft, goal: CareGoal): DrawingBridge | null {
  const labels = Array.isArray(draft.drawingLabels) ? uniqueStrings(draft.drawingLabels) : undefined;

  const hasDrawingSignal =
    !!safeText(draft.drawingTitle) ||
    !!safeText(draft.drawingSubtitle) ||
    !!safeText(draft.drawingPrompt) ||
    !!safeText(draft.drawingDescription) ||
    !!safeText(draft.subjectLabel) ||
    !!safeText(draft.subjectGuess) ||
    !!safeText(draft.rawType) ||
    !!safeText(draft.rawCategory) ||
    !!(labels && labels.length) ||
    Boolean(draft.hasImage) ||
    typeof draft.strokesCount === "number";

  if (!hasDrawingSignal) return null;

  const analyzed = analyzeDrawing({
    title: safeText(draft.drawingTitle) || undefined,
    subtitle: safeText(draft.drawingSubtitle) || undefined,
    prompt: safeText(draft.drawingPrompt) || undefined,
    description: safeText(draft.drawingDescription) || undefined,
    labels,
    subjectLabel: safeText(draft.subjectLabel) || undefined,
    subjectGuess: safeText(draft.subjectGuess) || undefined,
    rawType: safeText(draft.rawType) || undefined,
    rawCategory: safeText(draft.rawCategory) || undefined,
    missionTitle: safeText(goal.title) || undefined,
    missionGoal: safeText(goal.steps?.[0]?.text) || safeText(goal.title) || undefined,
    hasImage: Boolean(draft.hasImage),
    strokesCount: typeof draft.strokesCount === "number" ? draft.strokesCount : undefined,
  });

  return {
    subject: safeText(analyzed.subject) || "unknown",
    displayName: safeText(analyzed.displayName) || humanize(safeText(analyzed.subject)),
    suggestedSetting: safeText(analyzed.suggestedSetting) || "calm_space",
    meaningTags: uniqueStrings(analyzed.meaningTags || []),
    missionRelevance: analyzed.missionBridge.relevance,
    missionExplanation:
      safeText(analyzed.missionBridge.explanation) ||
      "the drawing can gently connect to today's goal",
    openingIdea:
      safeText(analyzed.storySeed.openingIdea) ||
      "The drawing opens the story in a gentle way.",
    lessonAngle:
      safeText(analyzed.storySeed.lessonAngle) ||
      "The story can help the child understand the day through the drawing.",
    animationDirection:
      safeText(analyzed.storySeed.animationDirection) ||
      "Keep the drawing at the center and let the world grow around it.",
  };
}

function buildBridgeVerse(goal: CareGoal, bridge: DrawingBridge, path: Path) {
  const voice = pathVoice(path);
  const subject = lowerHumanize(bridge.displayName);
  const firstMeaning = bridge.meaningTags[0];
  const secondMeaning = bridge.meaningTags[1];
  const goalTitle = safeText(goal.title) || "today’s plan";
  const place = prettifySetting(bridge.suggestedSetting);

  const meaningLine = firstMeaning
    ? secondMeaning
      ? `The ${subject} carried ideas of ${firstMeaning} and ${secondMeaning}.`
      : `The ${subject} carried ideas of ${firstMeaning}.`
    : `The ${subject} had its own special meaning.`;

  const bridgeLine =
    bridge.missionRelevance === "direct"
      ? `It matched ${goalTitle} directly, so Yimma followed that path step by step.`
      : bridge.missionRelevance === "indirect"
      ? `It did not match ${goalTitle} exactly, but Yimma found a gentle connection.`
      : bridge.missionRelevance === "symbolic"
      ? `It did not look like ${goalTitle}, but Yimma understood the deeper meaning and built a symbolic bridge.`
      : `Even without a direct match, Yimma kept the story useful for ${goalTitle}.`;

  return [
    `Then the drawing began to speak through the story — ${voice.bridgeMood}.`,
    `The ${subject} appeared in ${place}.`,
    bridge.openingIdea,
    meaningLine,
    bridgeLine,
    `Yimma explained: "${bridge.missionExplanation}"`,
  ].join("\n");
}

function buildThemeLine(draft: StorySeedDraft) {
  const themeHint = safeText(draft.theme);
  if (themeHint) {
    return `Theme: ${themeHint} (but today’s story follows your Care Plan).`;
  }

  return "Today’s story follows your Care Plan.";
}

function buildDrawingIntroLine(bridge: DrawingBridge | null) {
  if (!bridge) return "";

  return `The drawing became ${lowerHumanize(bridge.displayName)} in ${prettifySetting(
    bridge.suggestedSetting
  )}.`;
}

function buildKidStoryFromGoal(goal: CareGoal, draft: StorySeedDraft) {
  const title = safeText(goal.title) || "My Plan";
  const voice = pathVoice(draft.path);
  const chorus = buildChorus(draft.path, title);
  const verse = buildStepsVerse(goal, draft.path);
  const bridge = buildDrawingBridge(draft, goal);

  return [
    voice.opener,
    buildThemeLine(draft),
    getGoalFocusLine(goal),
    buildDrawingIntroLine(bridge),
    bridge ? bridge.lessonAngle : "",
    "",
    chorus,
    "",
    `Yimma whispers: "${voice.sound}… we can start now."`,
    "",
    "—",
    "",
    bridge ? buildBridgeVerse(goal, bridge, draft.path) : "",
    bridge ? "" : "",
    verse,
    "",
    "—",
    "",
    chorus,
    "",
    bridge?.animationDirection ? `Yimma imagines: "${bridge.animationDirection}"` : "",
    bridge?.animationDirection ? "" : "",
    `Yimma: "${voice.encouragement}"`,
  ]
    .filter(Boolean)
    .join("\n");
}

export async function generateStoryFromCarePlan(draft: StorySeedDraft) {
  const plan = await loadCarePlan();
  const pick = pickActiveGoal(plan.goals ?? []);

  if (!pick) {
    return {
      ok: false as const,
      reason: "NO_ACTIVE_GOAL" as const,
      story:
        "No active Care Plan goal is set yet.\n\nAsk your caregiver to create a goal and tap “Send to Task” or mark it Active — then come back here!",
      meta: null as any,
    };
  }

  const bridge = buildDrawingBridge(draft, pick.goal);
  const story = buildKidStoryFromGoal(pick.goal, draft);

  return {
    ok: true as const,
    story,
    meta: {
      goalId: pick.goal.id,
      goalTitle: pick.goal.title,
      pickedBy: pick.pickedBy,
      drawingBridge: bridge
        ? {
            subject: bridge.subject,
            displayName: bridge.displayName,
            suggestedSetting: bridge.suggestedSetting,
            meaningTags: bridge.meaningTags,
            missionRelevance: bridge.missionRelevance,
            missionExplanation: bridge.missionExplanation,
          }
        : null,
    },
  };
}