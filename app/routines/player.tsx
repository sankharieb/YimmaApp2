// app/routines/player.tsx
// âœ… FULL FILE â€” Routine Player (v4.0)
// âœ… FIX: writes mission progress back to Kids Daily storage
// âœ… FIX: step completion now updates daily mission status automatically
// âœ… FIX: final step completion marks the mission complete in storage
// âœ… FIX: next step becomes active after current step is completed
// âœ… Keeps strong micro-action instruction flow
// âœ… Keeps object-by-object guidance
// âœ… Keeps one-page ScrollView flow
// âœ… Stabilizes speech timing / cleanup
// âœ… Uses ai/routinesStore as source of truth
// âœ… Uses ai/audioBus for speech
// âœ… Passes stepTip + stepNarration into RoutineScene

import AsyncStorage from "@react-native-async-storage/async-storage";
import { useFocusEffect, useIsFocused } from "@react-navigation/native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useVideoPlayer, VideoView } from "expo-video";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  Animated,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";

import { speak as busSpeak, initAudioOnce, stopMusic, stopSpeech, fadeMusicTo, playEffectAsset } from "../../ai/audioBus";
import {
  buildRoutineCoachingCues,
  getMicroActionCoachingLine,
} from "../../ai/routineCoaching";
import { buildRoutineMicroActions } from "../../ai/routineMicroActions";
import { buildCompanionSupportPlan } from "../../ai/companionBrain";
import { getYimmaVoiceLine } from "../../ai/yimmaVoice";
import { getObjectsForStep, OBJECTS, type ObjectAsset } from "../../ai/objectRegistry";
import {
  loadRoutines,
  type Routine,
  type RoutineStep,
} from "../../ai/routinesStore";
import { inferRoutineVisualPlan } from "../../ai/routineVisuals";
import { buildStructuredCompanionPlan } from "../../ai/companionPlanner";
import { grantAppAccessWindow } from "../../domain/appAccess";
import {
  loadSharedChildProfile,
  saveSharedChildProfile,
} from "../../domain/childProfileSpine";
import {
  loadCompanionMemory,
  recordCompanionSignals,
  type CompanionMemorySnapshot,
} from "../../domain/companionSpine";
import {
  buildRememberedSkillShelf,
  buildStepIndependencePlan,
  type RememberedSkillShelfItem,
  type StepIndependencePlan,
} from "../../domain/independenceSpine";
import {
  clearStepSupportOverride,
  loadStepSupportOverride,
  type StepSupportOverride,
} from "../../domain/independenceOverrides";
import {
  parseDailyMissionStore,
  saveDailyMissionShape,
} from "../../domain/routineSpine";
import type { MascotPose } from "../../components/ui/mascotPoses";
import type {
  YimmaChildProfile,
  YimmaCommunicationMode,
  YimmaInstructionStyle,
  YimmaPromptLevel,
  YimmaRoutinePace,
  YimmaRoutineDomain,
  YimmaSensoryMode,
} from "../../domain/coreSpine";
import RoutineScene, {
  type RoutineSceneActiveMicroAction,
} from "../../components/ui/RoutineScene";
import YimmaMascot from "../../components/ui/YimmaMascot";
import { addLog } from "../../data/sessionLogs";

const DAILY_MISSIONS_KEY = "yimma.dailyMissions.v1";
const MISSION_STARTUP_LANGUAGE = "en-US" as const;
const MIN_SPEECH_GAP_MS = 1400;
const START_NARRATION_DELAY_MS = 1200;
const PRAISE_SPEECH_DELAY_MS = 420;
const TEACH_STEP_QUIET_GAP_MS = 900;
const SHOW_ME_SOFT_CUE = require("../../assets/audio/reveal/soft_01.mp3");
const SHOW_ME_TAP_CUE = require("../../assets/sfx/tap.mp3");
const SHOW_ME_BOUNCE_CUE = require("../../assets/audio/magic/bounce_01.mp3");
const HOMEWORK_OBJECT_KEYS = ["school_desk", "notebook", "pencil", "backpack"] as const;
const MASTERY_VOICE_MEMORY_KEY = "yimma.masteryVoice.v1";
const WEEKLY_GENERALIZATION_MEMORY_KEY = "yimma.generalizationWeekVoice.v1";
const GENERALIZATION_PLACE_MEMORY_KEY = "yimma.generalizationPlaceVoice.v1";
const GENERALIZATION_MILESTONE_MEMORY_KEY = "yimma.generalizationMilestone.v1";
const GENERALIZATION_SUPPORT_MEMORY_KEY = "yimma.generalizationSupportPlace.v1";

type StoredMissionStatus = "todo" | "active" | "done";

type StoredDailyMission = {
  id: string;
  text: string;
  mode: string;
  status: StoredMissionStatus;
  createdAt: number;
  startedAt?: number;
  completedAt?: number;
  routineId?: string;
  routineName?: string;
  stepId?: string;
  stepIndex?: number;
  minutes?: number;
  tip?: string;
  narration?: string;
  mediaKind?: "image" | "video" | null;
  scheduleId?: string;
  scheduledTime?: string;
  unlockAppKeys?: string[];
  unlockMinutes?: number;
};

type TeachingPhase = "learn" | "do" | "done";

const SUPPORT_LEVEL_OPTIONS: Array<{ value: YimmaPromptLevel }> = [
  { value: "independent" },
  { value: "visual" },
  { value: "verbal" },
  { value: "gesture" },
  { value: "full_physical" },
];

const SUPPORT_NOTE_OPTIONS = [
  { value: "visual_cue" },
  { value: "extra_time" },
  { value: "break_needed" },
  { value: "modeled_first" },
  { value: "transition_hard" },
  { value: "calming_helped" },
] as const;

function clamp(n: number, a: number, b: number) {
  return Math.max(a, Math.min(b, n));
}

function pad2(n: number) {
  return String(n).padStart(2, "0");
}

function formatMMSS(totalSec: number) {
  const s = Math.max(0, Math.floor(totalSec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${pad2(r)}`;
}

function toSafeNumber(value: unknown): number | null {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function normalizeStartIndex(raw: unknown, total: number) {
  const n = toSafeNumber(raw);
  if (n === null) return null;
  return clamp(Math.floor(n), 0, Math.max(0, total - 1));
}

function resolveInitialStepIndex(
  steps: RoutineStep[],
  startStepId?: string,
  startStepIndex?: unknown
) {
  if (!steps.length) return 0;

  const wantedStepId = String(startStepId ?? "").trim();
  if (wantedStepId) {
    const byId = steps.findIndex((s) => s.id === wantedStepId);
    if (byId >= 0) return byId;
  }

  const byIndex = normalizeStartIndex(startStepIndex, steps.length);
  if (byIndex !== null) return byIndex;

  return 0;
}

function buildStrongerNarration(
  step: RoutineStep,
  voiceLanguage: "en-US" | "fi-FI" = "en-US",
  startupLanguage: "en-US" | "fi-FI" = MISSION_STARTUP_LANGUAGE
) {
  const startLine = getYimmaVoiceLine(startupLanguage, "lets_start");
  const title = String(step.title || "").trim();
  const tip = String(step.tip || "").trim();

  if (step.narration && step.narration.trim()) return step.narration.trim();

  if (voiceLanguage === "fi-FI") {
    if (tip) {
      return `${startLine} Vaihe: ${title}. ${tip}`;
    }

    return `${startLine} Vaihe: ${title}. Kun olet valmis, paina Valmis.`;
  }

  if (tip) {
    return `${startLine} Step: ${title}. ${tip}`;
  }

  return `${startLine} Step: ${title}. When you are done, tap Done.`;
}

function formatSupportTag(tag: string) {
  switch (tag) {
    case "visual_cue":
      return "Look at the picture or object first.";
    case "extra_time":
      return "Take extra time. Slow is okay.";
    case "break_needed":
      return "Pause and breathe if your body needs a break.";
    case "modeled_first":
      return "Watch once, then try it.";
    case "transition_hard":
      return "This change can feel big. We can do it one small part at a time.";
    case "calming_helped":
      return "Use a calm body first, then try the step.";
    default:
      return "";
  }
}

function buildAdaptiveStepSupport(
  step: RoutineStep | null,
  voiceLanguage: "en-US" | "fi-FI" = "en-US"
) {
  const slowLine = getYimmaVoiceLine(voiceLanguage, "take_your_time");
  if (!step) {
    return {
      helperTitle: "",
      helperBody: "",
      helperTone: "neutral" as const,
      timerMultiplier: 1,
      promptDefault: "independent" as YimmaPromptLevel,
    };
  }

  const supportTags = Array.isArray(step.supportTags) ? step.supportTags : [];
  const supportLines = supportTags.map(formatSupportTag).filter(Boolean);
  const hasExtraTime = supportTags.includes("extra_time");
  const hasVisualCue = supportTags.includes("visual_cue");
  const hasModeledFirst = supportTags.includes("modeled_first");
  const hasCalming = supportTags.includes("calming_helped");
  const isHard = step.difficulty === "too_hard";
  const isEasy = step.difficulty === "too_easy";

  let helperTitle = "You can do this";
  let helperTone: "neutral" | "gentle" | "celebrate" = "neutral";
  let timerMultiplier = 1;
  let promptDefault: YimmaPromptLevel = "independent";

  if (isHard) {
    helperTitle = slowLine;
    helperTone = "gentle";
    timerMultiplier = 1.5;
    promptDefault = hasVisualCue ? "visual" : hasModeledFirst ? "verbal" : "gesture";
  } else if (isEasy) {
    helperTitle = "You know this step";
    helperTone = "celebrate";
    timerMultiplier = 0.85;
  }

  if (hasExtraTime) {
    timerMultiplier = Math.max(timerMultiplier, 1.5);
  }

  const helperPieces = [
    step.caregiverNote ? String(step.caregiverNote).trim() : "",
    ...supportLines,
  ].filter(Boolean);

  const helperBody = helperPieces.join(" ");

  if (!helperBody && isHard) {
    return {
      helperTitle,
      helperBody: `${slowLine} Small steps are okay. We can take our time together.`,
      helperTone,
      timerMultiplier,
      promptDefault,
    };
  }

  if (!helperBody && hasCalming) {
    return {
      helperTitle,
      helperBody: "First calm your body, then try the step.",
      helperTone,
      timerMultiplier,
      promptDefault,
    };
  }

  return {
    helperTitle,
    helperBody,
    helperTone,
    timerMultiplier,
    promptDefault,
  };
}

function normalizeTextList(values: unknown): string[] {
  if (!Array.isArray(values)) return [];
  return values
    .map((value) => String(value || "").trim())
    .filter(Boolean);
}

function resolveProfilePromptDefault(
  profile: YimmaChildProfile | null,
  adaptiveDefault: YimmaPromptLevel
): YimmaPromptLevel {
  if (!profile) return adaptiveDefault;
  if (adaptiveDefault !== "independent") return adaptiveDefault;

  const modes = new Set<YimmaCommunicationMode>(
    Array.isArray(profile.communicationPreferences?.primaryModes)
      ? profile.communicationPreferences.primaryModes
      : []
  );

  if (profile.communicationPreferences?.usesVisualSupports) return "visual";
  if (profile.communicationPreferences?.usesSpeechSupport) return "verbal";
  if (modes.has("gesture")) return "gesture";
  if (modes.has("choice_board")) return "visual";
  return adaptiveDefault;
}

function buildProfileRoutineGuidance(
  profile: YimmaChildProfile | null,
  step: RoutineStep | null
) {
  if (!profile || !step) {
    return {
      title: "",
      body: "",
    };
  }

  const calmingSupports = normalizeTextList(profile.regulationProfile?.calmingSupports);
  const preferredTransitions = normalizeTextList(profile.regulationProfile?.preferredTransitions);
  const primaryModes = normalizeTextList(profile.communicationPreferences?.primaryModes);
  const strengths = normalizeTextList(profile.learningProfile?.strengths);

  const combined = `${String(step.title || "").toLowerCase()} ${String(step.tip || "").toLowerCase()}`;
  const transitionRelated =
    combined.includes("transition") ||
    combined.includes("change") ||
    combined.includes("leave") ||
    combined.includes("move") ||
    combined.includes("next");

  const guidanceBits: string[] = [];

  if (transitionRelated && preferredTransitions[0]) {
    guidanceBits.push(`Transition cue: ${preferredTransitions[0]}.`);
  }
  if (
    (step.difficulty === "too_hard" || step.supportTags?.includes("calming_helped")) &&
    calmingSupports[0]
  ) {
    guidanceBits.push(`Calm first with ${calmingSupports[0]}.`);
  }
  if (profile.communicationPreferences?.usesVisualSupports) {
    guidanceBits.push("Show the picture or object before asking.");
  } else if (profile.communicationPreferences?.usesSpeechSupport) {
    guidanceBits.push("Use short spoken directions, one at a time.");
  } else if (primaryModes.includes("gesture")) {
    guidanceBits.push("A small gesture cue may help this step start.");
  }
  if (strengths[0]) {
    guidanceBits.push(`Lead with strength: ${strengths[0]}.`);
  }

  return {
    title: `${profile.displayName || "This child"} support plan`,
    body: guidanceBits.join(" "),
  };
}

function listWords(values: string[]) {
  if (!values.length) return "";
  if (values.length === 1) return values[0];
  if (values.length === 2) return `${values[0]} and ${values[1]}`;
  return `${values.slice(0, -1).join(", ")}, and ${values[values.length - 1]}`;
}

function categoryLabel(category: ObjectAsset["category"]) {
  switch (category) {
    case "bathroom":
      return "Bathroom";
    case "bedroom":
      return "Bedroom";
    case "calm":
      return "Calm Tools";
    case "cleaning":
      return "Cleaning";
    case "toys":
      return "Toys";
    case "clothing":
      return "Clothing";
    case "kitchen":
      return "Kitchen";
    case "school":
      return "School";
    default:
      return String(category || "")
        .replace(/_/g, " ")
        .replace(/\b\w/g, (char) => char.toUpperCase());
  }
}

function routineUiText(
  voiceLanguage: "en-US" | "fi-FI",
  key:
    | "my_routine"
    | "routine_not_found"
    | "go_back"
    | "no_steps_yet"
    | "ask_caregiver"
    | "from_kids_daily"
    | "from_my_routine"
    | "assigned_exact_step"
    | "things_needed"
    | "helper"
    | "how_much_help"
    | "what_helped"
    | "now"
    | "back"
    | "next"
    | "start"
    | "start_gently"
    | "pause"
    | "restart_step"
    | "voice_on"
    | "voice_off"
    | "done"
    | "steps"
    | "continue"
    | "finish_routine"
    | "loading"
    | "praise_hint"
    | "routine_complete_title"
    | "routine_complete_hint"
    | "reward_trail"
    | "trail_goal"
    | "celebration_ready"
) {
  if (voiceLanguage === "fi-FI") {
    const fi = {
      my_routine: "Minun rutiini",
      routine_not_found: "Rutiinia ei loytynyt.",
      go_back: "Takaisin",
      no_steps_yet: "Ei vaiheita viela",
      ask_caregiver: "PyydÃ¤ hoitajaa lisaamaan vaiheita Rutiinin Rakentajassa.",
      from_kids_daily: "Kids Dailysta",
      from_my_routine: "Minun rutiinista",
      assigned_exact_step: "Annettu tehtava avattiin juuri oikeasta hoitajan vaiheesta.",
      things_needed: "Tarvitset tassa vaiheessa",
      helper: "Vinkki",
      how_much_help: "Kuinka paljon apua tassa vaiheessa tarvittiin?",
      what_helped: "Mika auttoi tai tuntui vaikealta?",
      now: "Nyt",
      back: "Takaisin",
      next: "Seuraava",
      start: "Aloita",
      start_gently: "Aloita rauhassa",
      pause: "Tauko",
      restart_step: "Aloita vaihe uudelleen",
      voice_on: "Aani: PAALE",
      voice_off: "Aani: POIS",
      done: "Valmis",
      steps: "Vaiheet",
      continue: "Jatka",
      finish_routine: "Lopeta rutiini",
      loading: "Ladataan...",
      praise_hint: "Teit yhden vaiheen. Silla on valia.",
      routine_complete_title: "Rutiini valmis",
      routine_complete_hint: "Rakensit koko polun loppuun asti.",
      reward_trail: "Palkintopolku",
      trail_goal: "valmiina",
      celebration_ready: "Juhla valmis",
    } as const;
    return fi[key];
  }

  const en = {
    my_routine: "My Routine",
    routine_not_found: "Routine not found.",
    go_back: "Go Back",
    no_steps_yet: "No steps yet",
    ask_caregiver: "Ask your caregiver to add steps in the Routine Builder.",
    from_kids_daily: "From Kids Daily",
    from_my_routine: "From My Routine",
    assigned_exact_step: "Assigned mission opened on the exact caregiver step.",
    things_needed: "Things you need for this step",
    helper: "Helper",
    how_much_help: "How much help did this step need?",
    what_helped: "What helped or felt hard?",
    now: "Now",
    back: "Back",
    next: "Next",
    start: "Start",
    start_gently: "Start Gently",
    pause: "Pause",
    restart_step: "Restart Step",
    voice_on: "Voice: ON",
    voice_off: "Voice: OFF",
    done: "Done",
    steps: "Steps",
    continue: "Continue",
    finish_routine: "Finish Routine",
    loading: "Loading...",
    praise_hint: "You did one step. That matters.",
    routine_complete_title: "Routine complete",
    routine_complete_hint: "You built the whole trail all the way to the end.",
    reward_trail: "Reward trail",
    trail_goal: "ready",
    celebration_ready: "Celebration ready",
  } as const;
  return en[key];
}

function supportLevelLabel(
  voiceLanguage: "en-US" | "fi-FI",
  value: YimmaPromptLevel
) {
  if (voiceLanguage === "fi-FI") {
    switch (value) {
      case "independent":
        return "Itse";
      case "visual":
        return "Kuva";
      case "verbal":
        return "Sanallinen";
      case "gesture":
        return "Ele";
      case "full_physical":
        return "Auttavat kadet";
      default:
        return "";
    }
  }

  switch (value) {
    case "independent":
      return "Myself";
    case "visual":
      return "Visual";
    case "verbal":
      return "Prompt";
    case "gesture":
      return "Gesture";
    case "full_physical":
      return "Helping Hands";
    default:
      return "";
  }
}

function supportNoteLabel(
  voiceLanguage: "en-US" | "fi-FI",
  value: (typeof SUPPORT_NOTE_OPTIONS)[number]["value"]
) {
  if (voiceLanguage === "fi-FI") {
    switch (value) {
      case "visual_cue":
        return "Kuvavihje";
      case "extra_time":
        return "Lisaa aikaa";
      case "break_needed":
        return "Tauko tarvittiin";
      case "modeled_first":
        return "Naytettiin ensin";
      case "transition_hard":
        return "Siirtyma vaikea";
      case "calming_helped":
        return "Rauhoittuminen auttoi";
      default:
        return "";
    }
  }

  switch (value) {
    case "visual_cue":
      return "Visual cue";
    case "extra_time":
      return "Extra time";
    case "break_needed":
      return "Break needed";
    case "modeled_first":
      return "Modeled first";
    case "transition_hard":
      return "Transition hard";
    case "calming_helped":
      return "Calming helped";
    default:
      return "";
  }
}

function resolveRoutinePace(profile: YimmaChildProfile | null): YimmaRoutinePace {
  const pace = profile?.communicationPreferences?.routinePace;
  if (pace === "extra_gentle" || pace === "standard") return pace;
  return "steady";
}

function resolveSensoryMode(profile: YimmaChildProfile | null): YimmaSensoryMode {
  return profile?.regulationProfile?.sensoryMode === "low_stimulation"
    ? "low_stimulation"
    : "balanced";
}

function resolveInstructionStyle(profile: YimmaChildProfile | null): YimmaInstructionStyle {
  return profile?.communicationPreferences?.instructionStyle === "visual_first"
    ? "visual_first"
    : "balanced";
}

function paceTimerMultiplier(pace: YimmaRoutinePace) {
  switch (pace) {
    case "extra_gentle":
      return 1.35;
    case "steady":
      return 1.12;
    default:
      return 1;
  }
}

function paceSpeechRate(pace: YimmaRoutinePace, preferredRate?: number) {
  const base = typeof preferredRate === "number" && Number.isFinite(preferredRate) ? preferredRate : 0.84;
  switch (pace) {
    case "extra_gentle":
      return Math.min(1, base * 0.88);
    case "steady":
      return Math.min(1, base * 0.95);
    default:
      return base;
  }
}

function paceSpeechGapMs(pace: YimmaRoutinePace) {
  switch (pace) {
    case "extra_gentle":
      return 2100;
    case "steady":
      return 1700;
    default:
      return MIN_SPEECH_GAP_MS;
  }
}

function paceStartDelayMs(pace: YimmaRoutinePace) {
  switch (pace) {
    case "extra_gentle":
      return 1700;
    case "steady":
      return 1400;
    default:
      return START_NARRATION_DELAY_MS;
  }
}

function pacePraiseDelayMs(pace: YimmaRoutinePace) {
  switch (pace) {
    case "extra_gentle":
      return 700;
    case "steady":
      return 520;
    default:
      return PRAISE_SPEECH_DELAY_MS;
  }
}

function paceMicroPromptDelayMs(pace: YimmaRoutinePace) {
  switch (pace) {
    case "extra_gentle":
      return 900;
    case "steady":
      return 650;
    default:
      return 420;
  }
}

function paceTeachingActionDelayMs(pace: YimmaRoutinePace) {
  switch (pace) {
    case "extra_gentle":
      return 2200;
    case "steady":
      return 1700;
    default:
      return 1300;
  }
}

function buildPauseSupportLine(
  voiceLanguage: "en-US" | "fi-FI",
  pace: YimmaRoutinePace,
  sensoryMode: YimmaSensoryMode
) {
  const slowLine = getYimmaVoiceLine(voiceLanguage, "take_your_time");
  if (voiceLanguage === "fi-FI") {
    if (sensoryMode === "low_stimulation") {
      return `${slowLine} Voimme pysahtya tahan hetkeksi ja jatkaa sitten.`;
    }
    if (pace === "extra_gentle") {
      return `${slowLine} Jatketaan vasta kun keho tuntuu valmiilta.`;
    }
    return `${slowLine} Voit jatkaa, kun olet valmis.`;
  }

  if (sensoryMode === "low_stimulation") {
    return `${slowLine} We can stay here for a moment and keep things calm.`;
  }
  if (pace === "extra_gentle") {
    return `${slowLine} We can wait until your body feels ready to continue.`;
  }
  return `${slowLine} Start again when you feel ready.`;
}

function buildChildAgencyLine(args: {
  kind: "help_start" | "wait";
  voiceLanguage: "en-US" | "fi-FI";
  activeMicroAction: RoutineSceneActiveMicroAction | null;
  currentStep: RoutineStep | null;
  doBody?: string;
}) {
  const pattern = buildPatternDrivenVoiceParts(
    args.voiceLanguage,
    args.activeMicroAction,
    args.currentStep,
    args.currentStep?.actionId
  );
  const actionLabel = String(
    pattern.teachLine ||
      pattern.bodyCue ||
      args.activeMicroAction?.label ||
      args.activeMicroAction?.say ||
      args.currentStep?.title ||
      "this step"
  )
    .trim()
    .replace(/[.!?]+$/, "");

  if (args.voiceLanguage === "fi-FI") {
    if (args.kind === "help_start") {
      return actionLabel
        ? [`Aloitetaan yhdesta pienesta osasta.`, actionLabel, pattern.doneLine, pattern.helpLine]
            .filter(Boolean)
            .join(" ")
        : "Aloitetaan yhdesta pienesta osasta.";
    }
    return ["Voimme odottaa tassa. Jatketaan, kun olet valmis.", pattern.helpLine]
      .filter(Boolean)
      .join(" ");
  }

  if (args.kind === "help_start") {
    return actionLabel
      ? [`Let's start with one small part.`, actionLabel, pattern.doneLine, pattern.helpLine]
          .filter(Boolean)
          .join(" ")
      : "Let's start with one small part.";
  }
  return ["We can wait here. We will keep going when you feel ready.", pattern.helpLine]
    .filter(Boolean)
    .join(" ");
}

function buildWaitReassuranceLine(
  voiceLanguage: "en-US" | "fi-FI",
  sensoryMode: YimmaSensoryMode
) {
  if (voiceLanguage === "fi-FI") {
    if (sensoryMode === "low_stimulation") {
      return "Yksi pieni osa riittaa.";
    }
    return "Voit tehda vain taman yhden pienen osan.";
  }
  if (sensoryMode === "low_stimulation") {
    return "One small part is enough.";
  }
  return "You can do this one part.";
}

function pickShowMeCue(args: {
  actionId?: string;
  objectKey?: string;
}) {
  const actionId = String(args.actionId || "").toLowerCase();
  const objectKey = String(args.objectKey || "").toLowerCase();

  if (
    actionId.includes("homework") ||
    actionId.includes("school") ||
    objectKey.includes("pencil") ||
    objectKey.includes("notebook")
  ) {
    return SHOW_ME_TAP_CUE;
  }

  if (
    actionId.includes("get_dressed") ||
    actionId.includes("shoes") ||
    objectKey.includes("shirt") ||
    objectKey.includes("pants") ||
    objectKey.includes("shoes") ||
    objectKey.includes("socks")
  ) {
    return SHOW_ME_BOUNCE_CUE;
  }

  return SHOW_ME_SOFT_CUE;
}

function isTeachingRoutine(routine: Routine | null, step: RoutineStep | null) {
  const combined = `${String(routine?.name || "").toLowerCase()} ${String(step?.title || "").toLowerCase()} ${String(step?.tip || "").toLowerCase()}`;
  return (
    combined.includes("school") ||
    combined.includes("get ready") ||
    combined.includes("wash") ||
    combined.includes("hand") ||
    combined.includes("bathroom") ||
    combined.includes("toilet") ||
    combined.includes("brush") ||
    combined.includes("teeth") ||
    combined.includes("soap") ||
    combined.includes("sink") ||
    combined.includes("shirt") ||
    combined.includes("pants") ||
    combined.includes("shoes") ||
    combined.includes("backpack") ||
    combined.includes("socks")
  );
}

function teachingPhaseLabel(
  voiceLanguage: "en-US" | "fi-FI",
  phase: TeachingPhase
) {
  if (voiceLanguage === "fi-FI") {
    if (phase === "learn") return "Opi";
    if (phase === "do") return "Tee";
    return "Valmis";
  }
  if (phase === "learn") return "Learn";
  if (phase === "do") return "Do";
  return "Done";
}

function buildPatternDrivenVoiceParts(
  voiceLanguage: "en-US" | "fi-FI",
  activeMicroAction: RoutineSceneActiveMicroAction | null,
  currentStep?: RoutineStep | null,
  actionId?: string,
  profile?: YimmaChildProfile | null,
  sensoryMode?: YimmaSensoryMode,
  instructionStyle?: YimmaInstructionStyle
) {
  const basePlan = currentStep?.companionTeachingPlan;
  const generatedCompanionToolPlan = buildStructuredCompanionPlan({
    stepTitle: currentStep?.title,
    stepTip: currentStep?.tip,
    actionId: actionId || currentStep?.actionId,
    microLabel: activeMicroAction?.label,
    microSay: activeMicroAction?.say,
    objectLabel: activeMicroAction?.objectLabel,
    voiceLanguage,
    profile,
    sensoryMode,
    instructionStyle,
  });
  const companionToolPlan = {
    ...generatedCompanionToolPlan,
    ...basePlan,
    teachLine: activeMicroAction?.teach || basePlan?.teachLine || generatedCompanionToolPlan.teachLine,
    bodyCue: activeMicroAction?.bodyCue || basePlan?.bodyCue || generatedCompanionToolPlan.bodyCue,
    completionCue:
      activeMicroAction?.completionCue ||
      basePlan?.completionCue ||
      generatedCompanionToolPlan.completionCue,
    whyLine: activeMicroAction?.why || basePlan?.whyLine || generatedCompanionToolPlan.whyLine,
    fallbackCue:
      activeMicroAction?.fallbackCue ||
      basePlan?.fallbackCue ||
      generatedCompanionToolPlan.fallbackCue,
  };
  const teachLine = String(activeMicroAction?.teach || companionToolPlan.teachLine || "").trim();
  const bodyCue = String(activeMicroAction?.bodyCue || companionToolPlan.bodyCue || "").trim();
  const completionCue = String(activeMicroAction?.completionCue || companionToolPlan.completionCue || "").trim();
  const whyLine = String(activeMicroAction?.why || companionToolPlan.whyLine || "").trim();
  const fallbackCue = String(activeMicroAction?.fallbackCue || companionToolPlan.fallbackCue || "").trim();
  const actionLine = String(activeMicroAction?.say || companionToolPlan.teachLine || "").trim();
  const patternType = String(activeMicroAction?.teachingPatternType || companionToolPlan.primaryPattern || "").trim();
  const objectLabel = String(activeMicroAction?.objectLabel || "").trim();

  const doneLine = completionCue
    ? voiceLanguage === "fi-FI"
      ? `Valmis kun ${completionCue}.`
      : `You are done when ${completionCue}.`
    : "";

  const helpLine =
    fallbackCue && (patternType === "help_request" || patternType === "social_signal" || patternType === "wait_regulation")
      ? voiceLanguage === "fi-FI"
        ? `Jos tama tuntuu vaikealta, ${fallbackCue}.`
        : `If this feels hard, ${fallbackCue}.`
      : "";

  const visualLine =
    objectLabel && !teachLine && !bodyCue
      ? voiceLanguage === "fi-FI"
        ? `Katso ${objectLabel.toLowerCase()}.`
        : `Look at the ${objectLabel.toLowerCase()}.`
      : "";

  return {
    patternType,
    actionLine,
    teachLine,
    bodyCue,
    doneLine,
    whyLine,
    helpLine,
    visualLine,
    companionToolPlan,
  };
}

function buildTeachingLearnLine(
  step: RoutineStep | null,
  voiceLanguage: "en-US" | "fi-FI",
  instructionStyle: YimmaInstructionStyle,
  activeMicroAction: RoutineSceneActiveMicroAction | null,
  doBody?: string,
  whyBody?: string,
  actionId?: string,
  profile?: YimmaChildProfile | null,
  sensoryMode?: YimmaSensoryMode
) {
  if (!step) return "";
  const pattern = buildPatternDrivenVoiceParts(
    voiceLanguage,
    activeMicroAction,
    step,
    actionId,
    profile,
    sensoryMode,
    instructionStyle
  );
  const actionLine = pattern.actionLine;
  const doLine = String(doBody || "").trim();
  const whyLine = String(whyBody || "").trim();
  if (voiceLanguage === "fi-FI") {
    if (instructionStyle === "visual_first") {
      return activeMicroAction?.objectLabel
        ? pattern.visualLine || `Katso ${activeMicroAction.objectLabel.toLowerCase()}.`
        : "Katso tata vaihetta.";
    }
    const parts = [
      "Aloitetaan.",
      pattern.teachLine
        ? pattern.teachLine
        : actionLine
          ? `Ensin ${actionLine}`
          : `Ensin ${String(step.title || "").toLowerCase()}.`,
      pattern.bodyCue,
      doLine,
      pattern.doneLine,
      pattern.helpLine,
      whyLine,
    ].filter(Boolean);
    return parts.join(" ");
  }

  if (instructionStyle === "visual_first") {
    return activeMicroAction?.objectLabel
      ? pattern.visualLine || `Look at the ${activeMicroAction.objectLabel.toLowerCase()}.`
      : "Look at this step.";
  }

  const parts = [
    "Let's learn this step.",
    pattern.teachLine
      ? pattern.teachLine
      : actionLine
        ? `First, ${actionLine}`
        : `First, ${String(step.title || "").toLowerCase()}.`,
    pattern.bodyCue,
    doLine,
    pattern.doneLine,
    pattern.helpLine,
    whyLine,
  ].filter(Boolean);
  return parts.join(" ");
}

function buildTeachingDoLine(args: {
  voiceLanguage: "en-US" | "fi-FI";
  instructionStyle: YimmaInstructionStyle;
  activeMicroAction: RoutineSceneActiveMicroAction | null;
  currentStep?: RoutineStep | null;
  actionId?: string;
  profile?: YimmaChildProfile | null;
  sensoryMode?: YimmaSensoryMode;
}) {
  const pattern = buildPatternDrivenVoiceParts(
    args.voiceLanguage,
    args.activeMicroAction,
    args.currentStep,
    args.actionId,
    args.profile,
    args.sensoryMode,
    args.instructionStyle
  );
  const actionLine = pattern.actionLine;
  const objectLabel = String(args.activeMicroAction?.objectLabel || "").trim();
  const followLine = getYimmaVoiceLine(args.voiceLanguage, "follow_me");
  const slowLine = getYimmaVoiceLine(args.voiceLanguage, "take_your_time");
  const richTeaching =
    Boolean(pattern.patternType) ||
    Boolean(pattern.teachLine) ||
    Boolean(pattern.bodyCue) ||
    Boolean(pattern.doneLine) ||
    Boolean(pattern.helpLine);

  if (!actionLine) {
    return args.voiceLanguage === "fi-FI"
      ? `${followLine} Yksi pieni vaihe kerrallaan.`
      : `${followLine} One small step at a time.`;
  }

  if (args.instructionStyle === "visual_first") {
    if (richTeaching) {
      const fallbackVisual = objectLabel
        ? args.voiceLanguage === "fi-FI"
          ? `Katso ${objectLabel.toLowerCase()}.`
          : `Look at the ${objectLabel.toLowerCase()}.`
        : "";
      return [pattern.visualLine || fallbackVisual, pattern.teachLine || actionLine, pattern.bodyCue, pattern.doneLine]
        .filter(Boolean)
        .join(" ");
    }
    return args.voiceLanguage === "fi-FI"
      ? `${followLine} ${objectLabel}. ${actionLine}`
      : `${followLine} ${objectLabel}. ${actionLine}`;
  }

  if (richTeaching) {
    const parts = [pattern.teachLine || actionLine, pattern.bodyCue, pattern.doneLine, pattern.helpLine];
    return parts.filter(Boolean).join(" ");
  }

  return args.voiceLanguage === "fi-FI"
    ? `${followLine} ${actionLine} ${slowLine}`
    : `${followLine} ${actionLine} ${slowLine}`;
}

function buildTeachingReminderLine(args: {
  voiceLanguage: "en-US" | "fi-FI";
  activeMicroAction: RoutineSceneActiveMicroAction | null;
  currentStep: RoutineStep | null;
  actionId?: string;
  profile?: YimmaChildProfile | null;
  sensoryMode?: YimmaSensoryMode;
  instructionStyle?: YimmaInstructionStyle;
}) {
  const followLine = getYimmaVoiceLine(args.voiceLanguage, "follow_me");
  const slowLine = getYimmaVoiceLine(args.voiceLanguage, "take_your_time");
  const pattern = buildPatternDrivenVoiceParts(
    args.voiceLanguage,
    args.activeMicroAction,
    args.currentStep,
    args.actionId,
    args.profile,
    args.sensoryMode,
    args.instructionStyle
  );
  const richTeaching =
    Boolean(pattern.patternType) ||
    Boolean(pattern.teachLine) ||
    Boolean(pattern.bodyCue) ||
    Boolean(pattern.doneLine) ||
    Boolean(pattern.helpLine);
  const actionLine = String(
    pattern.teachLine ||
      pattern.bodyCue ||
      pattern.actionLine ||
      args.currentStep?.title ||
      ""
  ).trim();

  if (!actionLine) {
    return args.voiceLanguage === "fi-FI"
      ? `${followLine} Yksi pieni vaihe kerrallaan.`
      : `${followLine} One small step at a time.`;
  }

  if (richTeaching) {
    return [actionLine, pattern.bodyCue && pattern.bodyCue !== actionLine ? pattern.bodyCue : "", pattern.doneLine || slowLine, pattern.helpLine]
      .filter(Boolean)
      .join(" ");
  }

  return [followLine, actionLine, pattern.doneLine || slowLine].filter(Boolean).join(" ");
}

function buildTeachingReasonLine(args: {
  voiceLanguage: "en-US" | "fi-FI";
  actionId?: string;
  activeMicroAction: RoutineSceneActiveMicroAction | null;
  whyBody?: string;
  currentStep: RoutineStep | null;
}) {
  const microId = String(args.activeMicroAction?.id || "").toLowerCase();
  const objectLabel = String(args.activeMicroAction?.objectLabel || "").toLowerCase();
  const genericWhy = String(args.activeMicroAction?.why || "").trim();

  if (genericWhy) {
    return genericWhy;
  }

  if (args.actionId === "bathroom_toilet" && microId) {
    if (microId.includes("go_to_toilet")) {
      return args.voiceLanguage === "fi-FI"
        ? "Tama auttaa nain. Kun menet vessaan asti, kehosi tietaa mita tapahtuu seuraavaksi."
        : "This helps because going all the way to the bathroom helps your body know what happens next.";
    }
    if (microId.includes("use_toilet")) {
      return args.voiceLanguage === "fi-FI"
        ? "Tama auttaa nain. Rauhallinen vessahetki auttaa kehoa valmistumaan ja rentoutumaan."
        : "This helps because quiet toilet time helps your body relax and finish this step.";
    }
    if (microId.includes("toilet_paper")) {
      return args.voiceLanguage === "fi-FI"
        ? "Tama auttaa nain. Vessapaperi auttaa pitamaan kehon puhtaana ja mukavana."
        : "This helps because toilet paper helps your body stay clean and comfortable.";
    }
    if (microId.includes("flush")) {
      return args.voiceLanguage === "fi-FI"
        ? "Tama auttaa nain. Huuhtelu pitaa vessan puhtaana seuraavaa kayttajaa varten."
        : "This helps because flushing keeps the toilet clean and ready for the next person.";
    }
    if (microId.includes("go_to_sink")) {
      return args.voiceLanguage === "fi-FI"
        ? "Tama auttaa nain. Altaalle meneminen siirtaa sinut vessavaiheesta kasienpesuun."
        : "This helps because walking to the sink moves your body from toilet steps into handwashing steps.";
    }
    if (microId.includes("turn_on_faucet")) {
      return args.voiceLanguage === "fi-FI"
        ? "Tama auttaa nain. Juokseva vesi valmistelee kadet saippuaa varten."
        : "This helps because running water gets your hands ready for soap.";
    }
    if (microId.includes("get_soap")) {
      return args.voiceLanguage === "fi-FI"
        ? "Tama auttaa nain. Saippua auttaa irrottamaan likaa ja pienia pöpöjä iholta."
        : "This helps because soap helps lift dirt and germs from your hands.";
    }
    if (microId.includes("rub_hands")) {
      return args.voiceLanguage === "fi-FI"
        ? "Tama auttaa nain. Käsien hierominen levittaa saippuan ympari kättä."
        : "This helps because rubbing spreads the soap all around your hands.";
    }
    if (microId.includes("rinse_hands")) {
      return args.voiceLanguage === "fi-FI"
        ? "Tama auttaa nain. Huuhtelu vie saippuan, lian ja pöpöt pois käsistä."
        : "This helps because rinsing washes the soap, dirt, and germs away from your hands.";
    }
    if (microId.includes("turn_off_faucet")) {
      return args.voiceLanguage === "fi-FI"
        ? "Tama auttaa nain. Hanan sulkeminen kertoo, etta pesu on melkein valmis."
        : "This helps because turning the faucet off means the washing part is nearly finished.";
    }
    if (microId.includes("dry_hands")) {
      return args.voiceLanguage === "fi-FI"
        ? "Tama auttaa nain. Kuivat kädet pysyvat puhtaampina kuin märät kädet."
        : "This helps because dry hands stay cleaner than wet hands.";
    }
  }

  if (args.actionId === "wash_hands" && microId) {
    if (microId.includes("go_to_sink")) {
      return args.voiceLanguage === "fi-FI"
        ? "Tama auttaa nain. Altaalle meneminen kertoo keholle, etta käsienpesu alkaa nyt."
        : "This helps because going to the sink tells your body handwashing starts here.";
    }
    if (microId.includes("turn_on_faucet")) {
      return args.voiceLanguage === "fi-FI"
        ? "Tama auttaa nain. Vesi auttaa valmistelemaan kädet saippuaa varten."
        : "This helps because water helps get your hands ready for soap.";
    }
    if (microId.includes("wet_hands")) {
      return args.voiceLanguage === "fi-FI"
        ? "Tama auttaa nain. Märät kädet auttavat saippuaa leviamaan paremmin."
        : "This helps because wet hands help the soap spread more easily.";
    }
    if (microId.includes("get_soap")) {
      return args.voiceLanguage === "fi-FI"
        ? "Tama auttaa nain. Saippua auttaa nostamaan likaa ja pöpöjä pois iholta."
        : "This helps because soap helps lift dirt and germs off your skin.";
    }
    if (microId.includes("rub_palms")) {
      return args.voiceLanguage === "fi-FI"
        ? "Tama auttaa nain. Kämmenet koskettavat monta asiaa päivän aikana."
        : "This helps because your palms touch many things during the day.";
    }
    if (microId.includes("rub_backs")) {
      return args.voiceLanguage === "fi-FI"
        ? "Tama auttaa nain. Myos käsien paalliset tarvitsevat saippuaa."
        : "This helps because the backs of your hands need soap too.";
    }
    if (microId.includes("rub_fingers")) {
      return args.voiceLanguage === "fi-FI"
        ? "Tama auttaa nain. Sormien valiin voi piiloutua pöpöjä."
        : "This helps because germs can hide between your fingers.";
    }
    if (microId.includes("rub_thumbs")) {
      return args.voiceLanguage === "fi-FI"
        ? "Tama auttaa nain. Peukalot tekevat paljon töitä ja ne unohtuvat helposti."
        : "This helps because thumbs do a lot of work and are easy to miss.";
    }
    if (microId.includes("rub_wrists")) {
      return args.voiceLanguage === "fi-FI"
        ? "Tama auttaa nain. Ranteiden pesu tekee käsienpesusta perusteellisemman."
        : "This helps because washing your wrists helps finish the edges of handwashing.";
    }
    if (microId.includes("rinse")) {
      return args.voiceLanguage === "fi-FI"
        ? "Tama auttaa nain. Huuhtelu vie saippuan ja lian pois käsistä."
        : "This helps because rinsing carries the soap and dirt away.";
    }
    if (microId.includes("turn_off_faucet")) {
      return args.voiceLanguage === "fi-FI"
        ? "Tama auttaa nain. Hanan sulkeminen kertoo, etta pesu on valmis."
        : "This helps because turning off the faucet means the washing is finished.";
    }
    if (microId.includes("dry")) {
      return args.voiceLanguage === "fi-FI"
        ? `Tama auttaa nain. Kuiva ${objectLabel || "pyyhe"} auttaa pitamaan kädet puhtaina.`
        : `This helps because drying with the ${objectLabel || "towel"} helps your hands stay clean.`;
    }
  }

  if (args.actionId === "brush_teeth" && microId) {
    if (microId.includes("pick_toothbrush")) {
      return args.voiceLanguage === "fi-FI"
        ? "Tama auttaa nain. Hammasharja on tyokalu, joka auttaa puhdistamaan hampaat."
        : "This helps because the toothbrush is the tool that cleans your teeth.";
    }
    if (microId.includes("pick_toothpaste")) {
      return args.voiceLanguage === "fi-FI"
        ? "Tama auttaa nain. Hammastahna auttaa harjaa puhdistamaan hampaita paremmin."
        : "This helps because toothpaste helps your brush clean your teeth better.";
    }
    if (microId.includes("add_toothpaste")) {
      return args.voiceLanguage === "fi-FI"
        ? "Tama auttaa nain. Pieni maara tahnaa riittaa auttamaan puhdistuksessa."
        : "This helps because a small amount of toothpaste is enough to help clean your teeth.";
    }
    if (microId.includes("top_teeth")) {
      return args.voiceLanguage === "fi-FI"
        ? "Tama auttaa nain. Ylahampaisiin voi jaada ruokaa ja sokeria."
        : "This helps because food and sugar can stay on your top teeth.";
    }
    if (microId.includes("bottom_teeth")) {
      return args.voiceLanguage === "fi-FI"
        ? "Tama auttaa nain. Myos alahampaat tarvitsevat harjausta pysyakseen puhtaina."
        : "This helps because your bottom teeth need brushing too to stay clean.";
    }
    if (microId.includes("front_teeth")) {
      return args.voiceLanguage === "fi-FI"
        ? "Tama auttaa nain. Etuhampaiden puhdistus auttaa pitamaan hymyn raikkaana."
        : "This helps because cleaning the front teeth helps keep your smile fresh.";
    }
    if (microId.includes("spit")) {
      return args.voiceLanguage === "fi-FI"
        ? "Tama auttaa nain. Sylkeminen vie ylimaaraisen tahnan pois suusta."
        : "This helps because spitting removes the extra toothpaste from your mouth.";
    }
    if (microId.includes("rinse_mouth")) {
      return args.voiceLanguage === "fi-FI"
        ? "Tama auttaa nain. Suun huuhtelu auttaa suuta tuntumaan puhtaalta ja raikkaalta."
        : "This helps because rinsing your mouth helps it feel clean and fresh.";
    }
    if (microId.includes("rinse_brush")) {
      return args.voiceLanguage === "fi-FI"
        ? "Tama auttaa nain. Harjan huuhtelu puhdistaa sen seuraavaa kertaa varten."
        : "This helps because rinsing the toothbrush gets it ready for next time.";
    }
    if (microId.includes("put_away")) {
      return args.voiceLanguage === "fi-FI"
        ? "Tama auttaa nain. Harjan laittaminen takaisin pitaa kylpyhuoneen jarjestyksessa."
        : "This helps because putting the toothbrush away keeps the bathroom organized.";
    }
  }

  if (args.actionId === "homework_focus" && microId) {
    if (microId.includes("go_to_workspace")) {
      return args.voiceLanguage === "fi-FI"
        ? "Tama auttaa nain. Rauhallinen tyopaikka auttaa aivoja huomaamaan, etta nyt on oppimisen aika."
        : "This helps because going to a quiet homework spot helps your brain notice it is learning time.";
    }
    if (microId.includes("get_backpack")) {
      return args.voiceLanguage === "fi-FI"
        ? "Tama auttaa nain. Reppu pitaa koulutarvikkeet yhdessa paikassa, jotta loydat ne helpommin."
        : "This helps because your backpack keeps your school things together so you can find them more easily.";
    }
    if (microId.includes("take_out_notebook")) {
      return args.voiceLanguage === "fi-FI"
        ? "Tama auttaa nain. Vihko nayttaa, missa tehtava odottaa sinua."
        : "This helps because your notebook shows where the homework is waiting for you.";
    }
    if (microId.includes("open_notebook")) {
      return args.voiceLanguage === "fi-FI"
        ? "Tama auttaa nain. Oikean sivun avaaminen auttaa aloittamaan yhdesta selkeasta kohdasta."
        : "This helps because opening to the right page helps you start from one clear place.";
    }
    if (microId.includes("pick_pencil")) {
      return args.voiceLanguage === "fi-FI"
        ? "Tama auttaa nain. Kyna on tyokalu, jolla voit nayttaa mita osaat."
        : "This helps because the pencil is the tool that helps you show what you know.";
    }
    if (microId.includes("find_first_problem")) {
      return args.voiceLanguage === "fi-FI"
        ? "Tama auttaa nain. Ensimmaisen kohdan loytaminen tekee isosta tehtavasta pienemman."
        : "This helps because finding the first problem makes a big assignment feel smaller.";
    }
    if (microId.includes("read_question")) {
      return args.voiceLanguage === "fi-FI"
        ? "Tama auttaa nain. Kysymyksen lukeminen kertoo, mita tehtava oikeasti pyytää."
        : "This helps because reading the question tells you what the work is really asking.";
    }
    if (microId.includes("think_answer")) {
      return args.voiceLanguage === "fi-FI"
        ? "Tama auttaa nain. Pieni ajatteluhetki auttaa aivoja etsimaan vastauksen rauhassa."
        : "This helps because a short thinking pause helps your brain look for the answer calmly.";
    }
    if (microId.includes("write_answer")) {
      return args.voiceLanguage === "fi-FI"
        ? "Tama auttaa nain. Vastauksen kirjoittaminen auttaa nayttamaan, mita osaat."
        : "This helps because writing the answer helps you show what you know.";
    }
    if (microId.includes("check_answer")) {
      return args.voiceLanguage === "fi-FI"
        ? "Tama auttaa nain. Vastauksen tarkistaminen auttaa huomaamaan, nayttaako se valmiilta."
        : "This helps because checking the answer helps you notice whether it looks complete.";
    }
    if (microId.includes("put_back")) {
      return args.voiceLanguage === "fi-FI"
        ? "Tama auttaa nain. Tyon laittaminen takaisin auttaa pitaa koulutavarat valmiina seuraavaa kertaa varten."
        : "This helps because putting the work back keeps your school things ready for next time.";
    }
    if (microId.includes("start_first_part")) {
      return args.voiceLanguage === "fi-FI"
        ? "Tama auttaa nain. Yksi pieni osa kerrallaan auttaa aivoja harjoittelemaan ilman liikaa painetta."
        : "This helps because doing one small part at a time helps your brain practice without feeling too big.";
    }
    if (microId.includes("check_work")) {
      return args.voiceLanguage === "fi-FI"
        ? "Tama auttaa nain. Oman tyon katsominen auttaa huomaamaan, etta tehtava todella edistyy."
        : "This helps because checking your work helps you notice that your homework is really moving forward.";
    }
  }

  if (args.actionId === "get_dressed" && microId) {
    if (microId.includes("pick_shirt")) {
      return args.voiceLanguage === "fi-FI"
        ? "Tama auttaa nain. Paidan etsiminen aloittaa pukeutumisen yhdesta vaatteesta kerrallaan."
        : "This helps because finding your shirt starts dressing one clothing piece at a time.";
    }
    if (microId.includes("put_on_shirt")) {
      return args.voiceLanguage === "fi-FI"
        ? "Tama auttaa nain. Paita pitaa ylavartalon peitettyna ja valmiina paivaan."
        : "This helps because your shirt keeps your top half covered and ready for the day.";
    }
    if (microId.includes("pick_pants")) {
      return args.voiceLanguage === "fi-FI"
        ? "Tama auttaa nain. Housujen etsiminen auttaa kehoa seuraamaan pukeutumisjarjestysta."
        : "This helps because finding your pants helps your body follow the dressing order.";
    }
    if (microId.includes("put_on_pants")) {
      return args.voiceLanguage === "fi-FI"
        ? "Tama auttaa nain. Housut pitavat jalat peitettyina ja valmiina lahtemaan."
        : "This helps because pants keep your legs covered and ready to go out.";
    }
    if (microId.includes("pick_socks")) {
      return args.voiceLanguage === "fi-FI"
        ? "Tama auttaa nain. Sukkien etsiminen valmistelee jalat kenkia varten."
        : "This helps because finding socks gets your feet ready for shoes.";
    }
    if (microId.includes("put_on_socks")) {
      return args.voiceLanguage === "fi-FI"
        ? "Tama auttaa nain. Sukat auttavat jalkoja pysymaan mukavina kengissa."
        : "This helps because socks help your feet stay comfortable in shoes.";
    }
  }

  if (args.actionId === "shoes_backpack" && microId) {
    if (microId.includes("find_shoes")) {
      return args.voiceLanguage === "fi-FI"
        ? "Tama auttaa nain. Kenkien etsiminen auttaa kehoa valmistautumaan lahtoon."
        : "This helps because finding your shoes helps your body get ready to leave.";
    }
    if (microId.includes("put_on_shoes")) {
      return args.voiceLanguage === "fi-FI"
        ? "Tama auttaa nain. Kengat suojaavat jalkoja ulkona ja koulumatkalla."
        : "This helps because shoes protect your feet outside and on the way to school.";
    }
    if (microId.includes("find_backpack")) {
      return args.voiceLanguage === "fi-FI"
        ? "Tama auttaa nain. Repun etsiminen auttaa muistamaan koulutarvikkeet."
        : "This helps because finding your backpack helps you remember your school things.";
    }
    if (microId.includes("pick_up_backpack")) {
      return args.voiceLanguage === "fi-FI"
        ? "Tama auttaa nain. Repun ottaminen kertoo, etta olet melkein valmis lahtemaan."
        : "This helps because picking up your backpack means you are almost ready to go.";
    }
  }

  const whyLine = String(args.whyBody || args.currentStep?.whyItMatters || "").trim();
  if (!whyLine) return "";

  if (args.voiceLanguage === "fi-FI") {
    return `Tama auttaa nain. ${whyLine}`;
  }

  return `This helps because ${whyLine}`;
}

function teachingReminderDelayMs(pace: YimmaRoutinePace) {
  switch (pace) {
    case "extra_gentle":
      return 9000;
    case "steady":
      return 7200;
    default:
      return 5600;
  }
}

function hesitationThresholdMs(pace: YimmaRoutinePace) {
  switch (pace) {
    case "extra_gentle":
      return 9500;
    case "steady":
      return 8000;
    default:
      return 6500;
  }
}

function resolveEmotionalTone(
  step: RoutineStep | null,
  sensoryMode: YimmaSensoryMode
): "gentle" | "steady" | "celebrate" {
  if (!step) return sensoryMode === "low_stimulation" ? "gentle" : "steady";
  if (step.difficulty === "too_hard") return "gentle";
  if (step.difficulty === "too_easy" && sensoryMode !== "low_stimulation") return "celebrate";
  if (Array.isArray(step.supportTags) && step.supportTags.includes("calming_helped")) return "gentle";
  return sensoryMode === "low_stimulation" ? "gentle" : "steady";
}

function buildHesitationLine(args: {
  voiceLanguage: "en-US" | "fi-FI";
  tone: "gentle" | "steady" | "celebrate";
  activeMicroAction: RoutineSceneActiveMicroAction | null;
  instructionStyle: YimmaInstructionStyle;
  currentStep?: RoutineStep | null;
  actionId?: string;
  profile?: YimmaChildProfile | null;
  sensoryMode?: YimmaSensoryMode;
}) {
  const followLine = getYimmaVoiceLine(args.voiceLanguage, "follow_me");
  const slowLine = getYimmaVoiceLine(args.voiceLanguage, "take_your_time");
  const pattern = buildPatternDrivenVoiceParts(
    args.voiceLanguage,
    args.activeMicroAction,
    args.currentStep,
    args.actionId,
    args.profile,
    args.sensoryMode,
    args.instructionStyle
  );
  const actionLine = pattern.teachLine || pattern.bodyCue || pattern.actionLine;
  const richTeaching =
    Boolean(pattern.patternType) ||
    Boolean(pattern.teachLine) ||
    Boolean(pattern.bodyCue) ||
    Boolean(pattern.doneLine) ||
    Boolean(pattern.helpLine);

  if (args.voiceLanguage === "fi-FI") {
    if (args.instructionStyle === "visual_first") {
      return actionLine
        ? `${slowLine} Katso esinetta. ${actionLine}`
        : `${slowLine} Katso seuraavaa vaihetta rauhassa.`;
    }
    if (args.tone === "gentle") {
      return actionLine
        ? [slowLine, "Voimme tehda vain taman pienen osan nyt.", actionLine, pattern.helpLine].filter(Boolean).join(" ")
        : `${slowLine} Pieni osa riittaa juuri nyt.`;
    }
    if (richTeaching) {
      return actionLine
        ? [slowLine, actionLine, pattern.doneLine, pattern.helpLine].filter(Boolean).join(" ")
        : `${slowLine} Yksi pieni vaihe kerrallaan.`;
    }
    return actionLine
      ? [followLine, actionLine, pattern.doneLine].filter(Boolean).join(" ")
      : `${slowLine} Yksi pieni vaihe kerrallaan.`;
  }

  if (args.instructionStyle === "visual_first") {
    return actionLine
      ? `${slowLine} Look at the object first. ${actionLine}`
      : `${slowLine} Look at the next action card first.`;
  }
  if (args.tone === "gentle") {
    return actionLine
      ? [slowLine, "We can do just this one small part right now.", actionLine, pattern.helpLine].filter(Boolean).join(" ")
      : `${slowLine} One small part is enough right now.`;
  }
  if (richTeaching) {
    return actionLine
      ? [slowLine, actionLine, pattern.doneLine, pattern.helpLine].filter(Boolean).join(" ")
      : `${slowLine} One small step at a time.`;
  }
  return actionLine
    ? [followLine, actionLine, pattern.doneLine].filter(Boolean).join(" ")
    : `${slowLine} One small step at a time.`;
}

function rewardTrailTokens(total: number, completed: number) {
  return Array.from({ length: Math.max(0, total) }, (_, idx) => idx < completed);
}

function buildMissionTeachingPlan(
  step: RoutineStep | null,
  objects: ObjectAsset[],
  profile: YimmaChildProfile | null,
  actionId?: string,
  activeMicroAction?: RoutineSceneActiveMicroAction | null,
  sensoryMode?: YimmaSensoryMode,
  instructionStyle?: YimmaInstructionStyle
) {
  if (!step) {
    return {
      doTitle: "",
      doBody: "",
      whyTitle: "",
      whyBody: "",
      boostTitle: "",
      boostBody: "",
    };
  }

  const title = String(step.title || "").trim();
  const tip = String(step.tip || "").trim();
  const combined = `${title} ${tip}`.toLowerCase();
  const objectLabels = objects.map((obj) => obj.label.toLowerCase());
  const motivators = normalizeTextList(profile?.motivationProfile?.motivators);
  const favoriteTopics = normalizeTextList(profile?.motivationProfile?.favoriteTopics);
  const strengths = normalizeTextList(profile?.learningProfile?.strengths);

  let doBody = tip || "Take one small part at a time. Yimma will stay with you.";
  let whyBody =
    String(step.whyItMatters || "").trim() ||
    "This step helps your body and brain learn strong everyday skills.";
  let boostBody = strengths[0]
    ? `Use your ${strengths[0]} strength on this step.`
    : "Tiny wins count. One small step is a real win.";

  const microTeach = String(activeMicroAction?.teach || "").trim();
  const microBodyCue = String(activeMicroAction?.bodyCue || "").trim();
  const microCompletionCue = String(activeMicroAction?.completionCue || "").trim();
  const microWhy = String(activeMicroAction?.why || "").trim();
  const microFallbackCue = String(activeMicroAction?.fallbackCue || "").trim();
  const companionToolPlan =
    step?.companionTeachingPlan ||
    buildStructuredCompanionPlan({
      stepTitle: step?.title,
      stepTip: step?.tip,
      actionId,
      microLabel: activeMicroAction?.label,
      microSay: activeMicroAction?.say,
      objectLabel: activeMicroAction?.objectLabel,
      voiceLanguage: "en-US",
      profile,
      sensoryMode,
      instructionStyle,
    });
  const resolvedMicroTeach = microTeach || companionToolPlan.teachLine;
  const resolvedMicroBodyCue = microBodyCue || companionToolPlan.bodyCue;
  const resolvedMicroCompletionCue = microCompletionCue || companionToolPlan.completionCue;
  const resolvedMicroWhy = microWhy || companionToolPlan.whyLine;
  const resolvedMicroFallbackCue = microFallbackCue || companionToolPlan.fallbackCue;

  if (combined.includes("homework") || combined.includes("school")) {
    const schoolItems = listWords(
      objectLabels.filter(Boolean).slice(0, 3).map((label) => label)
    );
    doBody = schoolItems
      ? `First get your ${schoolItems}. Then start with one small question, line, or picture.`
      : "Sit down, open your work, and start with one small part using your pencil.";
    whyBody =
      "Homework helps your brain practice, remember, and show what you are learning.";
    boostBody = motivators[0]
      ? `Finish one small part, then think about ${motivators[0]} as your next reward.`
      : "Each small homework part is a brain level-up.";
  } else if (
    combined.includes("brush") ||
    combined.includes("wash") ||
    combined.includes("bathroom")
  ) {
    doBody =
      tip || "Follow the bathroom objects in order and finish one body-care part at a time.";
    whyBody =
      "This step keeps your body clean, healthy, and ready for the day.";
    boostBody = "Your body feels better when you practice this step.";
  } else if (
    combined.includes("dress") ||
    combined.includes("shoes") ||
    combined.includes("backpack")
  ) {
    doBody =
      tip || "Get one getting-ready item at a time until your body is ready to go.";
    whyBody =
      "This step helps you get ready, feel organized, and move into the next part of your day.";
    boostBody = "Getting ready is a strong independence skill.";
  } else if (
    combined.includes("breathe") ||
    combined.includes("calm") ||
    combined.includes("break")
  ) {
    doBody =
      tip || "Slow your body first, then follow one calm action at a time.";
    whyBody =
      "Calm steps help your body feel safer and help your brain get ready again.";
    boostBody = "A calm body can learn, play, and try again.";
  } else if (
    combined.includes("toy") ||
    combined.includes("clean") ||
    combined.includes("put away")
  ) {
    doBody =
      tip || "Pick up one item, put it in the right place, then do the next one.";
    whyBody =
      "Cleaning helps your space feel safe, calm, and ready for the next activity.";
    boostBody = "Every item you put away is a real win for your space.";
  }

  if (favoriteTopics[0] && !boostBody.toLowerCase().includes(favoriteTopics[0].toLowerCase())) {
    boostBody = `${boostBody} Yimma can cheer you on with ${favoriteTopics[0]}.`;
  }

  if (
    resolvedMicroTeach ||
    resolvedMicroBodyCue ||
    resolvedMicroCompletionCue ||
    resolvedMicroWhy ||
    resolvedMicroFallbackCue
  ) {
    const teachParts = [resolvedMicroTeach, resolvedMicroBodyCue];
    if (resolvedMicroCompletionCue) {
      teachParts.push(`You are done when ${resolvedMicroCompletionCue}.`);
    }

    doBody = teachParts.filter(Boolean).join(" ").trim() || doBody;
    whyBody = resolvedMicroWhy || whyBody;
    boostBody = resolvedMicroFallbackCue
      ? `If this feels hard, ${resolvedMicroFallbackCue}.`
      : boostBody;
  }

  if (actionId === "homework_focus" && activeMicroAction?.id) {
    const microId = activeMicroAction.id.toLowerCase();
    if (microId.includes("go_to_workspace")) {
      doBody = "Walk to your homework spot and stop there first. We begin by helping your body get ready to learn.";
      whyBody = "A quiet homework spot helps your brain switch from play mode into learning mode.";
      boostBody = "Just getting to the right place is a real first win.";
    } else if (microId.includes("get_backpack")) {
      doBody = "Bring your backpack to your homework spot and keep it close.";
      whyBody = "Your backpack holds the school things you need for this job.";
      boostBody = "Now your school tools are close enough to use one at a time.";
    } else if (microId.includes("take_out_notebook")) {
      doBody = "Open your backpack and take your notebook out slowly.";
      whyBody = "The notebook shows you where the work starts.";
      boostBody = "You found the work. That makes the next part easier.";
    } else if (microId.includes("open_notebook")) {
      doBody = "Open the notebook to the page you need and let it stay open there.";
      whyBody = "Opening to the right page helps your eyes and brain focus on one clear place.";
      boostBody = "One open page is easier than thinking about the whole assignment.";
    } else if (microId.includes("pick_pencil")) {
      doBody = "Pick up your pencil and hold it ready in your hand.";
      whyBody = "The pencil is the tool that helps you write, draw, and show what you know.";
      boostBody = "Tool ready. You are setting yourself up well.";
    } else if (microId.includes("find_first_problem")) {
      doBody = "Look for the very first question, line, or picture. We only need the first one.";
      whyBody = "Finding the first part makes a big homework page feel smaller and safer to start.";
      boostBody = "You do not need the whole page right now. Just the first part.";
    } else if (microId.includes("read_question")) {
      doBody = "Read the first question slowly. Let your eyes stay on that one question only.";
      whyBody = "Reading the question first helps your brain understand what job to do.";
      boostBody = "One question at a time makes homework feel more clear.";
    } else if (microId.includes("think_answer")) {
      doBody = "Pause before writing and think about what the answer could be.";
      whyBody = "A short thinking moment helps your brain sort ideas before your hand starts writing.";
      boostBody = "Thinking first is part of doing the work well.";
    } else if (microId.includes("write_answer")) {
      doBody = "Write one answer only. You do not need to finish the whole page right now.";
      whyBody = "Writing one answer helps you show what you know in a small manageable way.";
      boostBody = "One written answer is real progress.";
    } else if (microId.includes("check_answer")) {
      doBody = "Look back at the answer you wrote and see if it looks finished.";
      whyBody = "Checking helps you notice your progress and feel more sure about your work.";
      boostBody = "You wrote it and checked it. That is strong learning.";
    } else if (microId.includes("put_back")) {
      doBody = "Put the homework back in your backpack so it stays ready for school.";
      whyBody = "Putting it back now helps tomorrow feel easier and more organized.";
      boostBody = "You finished and put it away. That is a full homework routine.";
    } else if (microId.includes("start_first_part")) {
      doBody = "Do one small part first. You can write one answer, one word, one line, or one picture.";
      whyBody = "Homework helps your brain practice, remember, and grow stronger with the things you are learning.";
      boostBody = "One small part counts. That is how homework gets done.";
    } else if (microId.includes("check_work")) {
      doBody = "Look back at that first part and check that it is finished.";
      whyBody = "Checking your work helps you notice your progress and feel more sure about what you did.";
      boostBody = "You started, worked, and checked. That is strong homework work.";
    }
  }

  if (actionId === "wash_hands" && activeMicroAction?.id) {
    const microId = activeMicroAction.id.toLowerCase();
    const objectLabel = activeMicroAction.objectLabel.toLowerCase();
    if (microId.includes("go_to_sink")) {
      doBody = "Walk to the sink and stop there first. We only do one handwashing part at a time.";
      whyBody = "Starting at the sink helps your body know where handwashing happens.";
      boostBody = "You found the right place. That is the first win.";
    } else if (microId.includes("turn_on_faucet")) {
      doBody = "Turn on a little water. We only need enough water to wet your hands.";
      whyBody = "Clean running water helps get your hands ready for soap.";
      boostBody = "Small water is enough. Gentle and steady works.";
    } else if (microId.includes("wet_hands")) {
      doBody = "Let the water touch both hands before the soap goes on.";
      whyBody = "Wet hands help the soap spread across your skin.";
      boostBody = "Both hands are getting ready now.";
    } else if (microId.includes("get_soap")) {
      doBody = "Press or pump soap onto your hands and keep it there.";
      whyBody = "Soap helps lift dirt and germs off your skin.";
      boostBody = "Soap is the part that helps the clean-up happen.";
    } else if (microId.includes("rub_palms")) {
      doBody = "Rub your palms together slowly until they feel slippery and covered.";
      whyBody = "Your palms touch lots of things, so this part matters.";
      boostBody = "Palm to palm is a strong washing move.";
    } else if (microId.includes("rub_backs")) {
      doBody = "Turn your hands and rub the backs too.";
      whyBody = "The backs of your hands pick up dirt and germs too.";
      boostBody = "You are cleaning the parts people often forget.";
    } else if (microId.includes("rub_fingers")) {
      doBody = "Open your fingers and rub between them.";
      whyBody = "Tiny spaces between fingers can hide germs.";
      boostBody = "Between-the-fingers washing is careful washing.";
    } else if (microId.includes("rub_thumbs")) {
      doBody = "Wrap one hand around your thumb, then switch.";
      whyBody = "Thumbs get used a lot and are easy to miss.";
      boostBody = "You noticed an easy-to-miss part. That is smart washing.";
    } else if (microId.includes("rub_wrists")) {
      doBody = "Rub a little past your hands onto your wrists.";
      whyBody = "A little extra washing helps finish the clean edge around your hands.";
      boostBody = "You are almost at the finish now.";
    } else if (microId.includes("rinse")) {
      doBody = "Hold your hands under the water and let the soap wash away.";
      whyBody = "Rinsing carries the soap, dirt, and germs off your hands.";
      boostBody = "Now your clean hands can start to show.";
    } else if (microId.includes("turn_off_faucet")) {
      doBody = "Turn the water off when your hands are rinsed.";
      whyBody = "Turning the water off means this washing step is nearly complete.";
      boostBody = "You are finishing the routine in the right order.";
    } else if (microId.includes("dry")) {
      doBody = `Use the ${objectLabel} to dry both hands carefully.`;
      whyBody = "Dry hands help stop germs from sticking to wet skin.";
      boostBody = "Dry hands mean the whole handwashing mission is complete.";
    }
  }

  if (actionId === "bathroom_toilet" && activeMicroAction?.id) {
    const microId = activeMicroAction.id.toLowerCase();
    if (microId.includes("go_to_toilet")) {
      doBody = "Walk all the way to the toilet first and stop there. We stay with this one part until your body is ready.";
      whyBody = "Going all the way to the toilet helps your body connect the bathroom with using the toilet.";
      boostBody = "You made it to the right place. That is the first bathroom step.";
    } else if (microId.includes("use_toilet")) {
      doBody = "Sit on the toilet and give your body time. Bathroom steps do not need to be rushed.";
      whyBody = "Your body needs quiet time to finish using the toilet comfortably.";
      boostBody = "Taking your time is part of learning this skill well.";
    } else if (microId.includes("toilet_paper")) {
      doBody = "Take some toilet paper, wipe carefully, and check that your body feels clean before the next step.";
      whyBody = "Using toilet paper carefully helps your body stay clean and comfortable.";
      boostBody = "Careful wiping is an important bathroom skill.";
    } else if (microId.includes("flush")) {
      doBody = "Press or push the flush when the toilet step is finished.";
      whyBody = "Flushing keeps the bathroom clean and ready for the next person.";
      boostBody = "You are finishing the toilet part in the right order.";
    } else if (microId.includes("go_to_sink")) {
      doBody = "Now walk to the sink and stop there before you start washing.";
      whyBody = "Going to the sink helps your body switch from toilet steps to clean-hands steps.";
      boostBody = "Now you are moving into the clean-up part.";
    } else if (microId.includes("turn_on_faucet")) {
      doBody = "Turn on a small amount of water. We only need enough to get your hands wet.";
      whyBody = "Running water gets your hands ready for soap.";
      boostBody = "Gentle water is enough. Slow and steady works.";
    } else if (microId.includes("get_soap")) {
      doBody = "Put soap on your hands and keep it there so both hands can get covered.";
      whyBody = "Soap helps lift dirt and germs off your skin.";
      boostBody = "Soap is what helps the hand-cleaning part really work.";
    } else if (microId.includes("rub_hands")) {
      doBody = "Rub both hands together slowly so the soap reaches all around them.";
      whyBody = "Rubbing spreads the soap and helps clean more of your skin.";
      boostBody = "Slow rubbing helps your hands get really clean.";
    } else if (microId.includes("rinse_hands")) {
      doBody = "Keep your hands under the water until the soap washes away.";
      whyBody = "Rinsing removes the soap, dirt, and germs from your hands.";
      boostBody = "Now your clean hands are starting to show.";
    } else if (microId.includes("turn_off_faucet")) {
      doBody = "Turn the water off when your hands are rinsed.";
      whyBody = "Turning the water off means your washing step is almost complete.";
      boostBody = "You are following the bathroom routine in order.";
    } else if (microId.includes("dry_hands")) {
      doBody = "Dry both hands carefully with the towel until they are not wet anymore.";
      whyBody = "Dry hands help stop germs from staying on wet skin.";
      boostBody = "Dry hands mean your bathroom routine is complete.";
    }
  }

  if (actionId === "brush_teeth" && activeMicroAction?.id) {
    const microId = activeMicroAction.id.toLowerCase();
    if (microId.includes("pick_toothbrush")) {
      doBody = "Pick up your toothbrush and hold it in your hand before you do anything else.";
      whyBody = "Holding the toothbrush first gets your body ready for the brushing routine.";
      boostBody = "You found the first brushing tool. That is the first win.";
    } else if (microId.includes("pick_toothpaste")) {
      doBody = "Pick up the toothpaste and keep it ready next to your toothbrush.";
      whyBody = "Getting the toothpaste ready helps you set up the next brushing step.";
      boostBody = "Now you have both brushing tools ready.";
    } else if (microId.includes("add_toothpaste")) {
      doBody = "Squeeze a small amount of toothpaste onto the toothbrush and then stop.";
      whyBody = "A small amount of toothpaste helps your brush clean your teeth.";
      boostBody = "A little toothpaste is enough. Nice careful setup.";
    } else if (microId.includes("top_teeth")) {
      doBody = "Brush the top teeth slowly and stay there until that part feels done.";
      whyBody = "Food and sugar can stay on the top teeth, so they need their own turn.";
      boostBody = "You are cleaning one tooth area at a time.";
    } else if (microId.includes("bottom_teeth")) {
      doBody = "Move to the bottom teeth and brush them slowly too.";
      whyBody = "Bottom teeth need brushing too so they can stay clean and healthy.";
      boostBody = "You remembered another important tooth area.";
    } else if (microId.includes("front_teeth")) {
      doBody = "Brush the front teeth so the front of your smile gets cleaned too.";
      whyBody = "Front teeth need brushing because they touch food and show in your smile.";
      boostBody = "Front teeth done. Your smile is getting cleaner.";
    } else if (microId.includes("spit")) {
      doBody = "Spit the extra toothpaste into the sink when you are ready.";
      whyBody = "Spitting helps move the extra toothpaste out of your mouth.";
      boostBody = "You are moving into the finish part of brushing.";
    } else if (microId.includes("rinse_mouth")) {
      doBody = "Rinse your mouth and let the water wash around before you spit it out.";
      whyBody = "Rinsing helps your mouth feel clean and fresh after brushing.";
      boostBody = "A clean rinse helps the whole brushing routine feel complete.";
    } else if (microId.includes("rinse_brush")) {
      doBody = "Rinse the toothbrush under water until the toothpaste is gone.";
      whyBody = "Rinsing the toothbrush gets it ready for the next time you use it.";
      boostBody = "You are taking care of your toothbrush too.";
    } else if (microId.includes("put_away")) {
      doBody = "Put the toothbrush back in its place when you are finished.";
      whyBody = "Putting the toothbrush away keeps the bathroom organized and ready for next time.";
      boostBody = "Brushing mission complete. You finished the whole routine in order.";
    }
  }

  if (actionId === "get_dressed" && activeMicroAction?.id) {
    const microId = activeMicroAction.id.toLowerCase();
    if (microId.includes("pick_shirt")) {
      doBody = "Find your shirt first and hold it so you can see it clearly.";
      whyBody = "Finding the shirt first starts dressing one clothing piece at a time.";
      boostBody = "You found the first clothing item.";
    } else if (microId.includes("put_on_shirt")) {
      doBody = "Put on the shirt and keep working until your arms and body are all the way in.";
      whyBody = "Your shirt helps cover your top half and get your body ready for the day.";
      boostBody = "Shirt on. That is a strong getting-dressed step.";
    } else if (microId.includes("pick_pants")) {
      doBody = "Find your pants and get them ready before you try to put them on.";
      whyBody = "Finding pants next helps your body follow the dressing order.";
      boostBody = "You are moving through the clothing steps in order.";
    } else if (microId.includes("put_on_pants")) {
      doBody = "Put on your pants and keep going until both legs are in and they are pulled up.";
      whyBody = "Pants help cover your legs and get you ready to move around.";
      boostBody = "Pants on. Your body is getting more ready now.";
    } else if (microId.includes("pick_socks")) {
      doBody = "Find your socks and hold them ready for your feet.";
      whyBody = "Socks come before shoes so your feet are ready for the next step.";
      boostBody = "Socks ready. You are almost at the shoe part.";
    } else if (microId.includes("put_on_socks")) {
      doBody = "Put the socks on both feet and keep going until they feel comfortable.";
      whyBody = "Socks help your feet stay comfortable when the shoes go on.";
      boostBody = "Both feet are getting ready now.";
    }
  }

  if (actionId === "shoes_backpack" && activeMicroAction?.id) {
    const microId = activeMicroAction.id.toLowerCase();
    if (microId.includes("find_shoes")) {
      doBody = "Find both shoes before you start putting them on.";
      whyBody = "Finding both shoes first helps your body get ready to leave.";
      boostBody = "You found the shoes. That is the next getting-ready win.";
    } else if (microId.includes("put_on_shoes")) {
      doBody = "Put on your shoes and keep going until both feet are ready.";
      whyBody = "Shoes protect your feet outside and help your body get ready for going out.";
      boostBody = "Shoes on. Your feet are ready now.";
    } else if (microId.includes("find_backpack")) {
      doBody = "Find your backpack and bring it close to your body.";
      whyBody = "Finding the backpack helps you remember the last school-ready item.";
      boostBody = "You found the last getting-ready tool.";
    } else if (microId.includes("pick_up_backpack")) {
      doBody = "Pick up your backpack and hold it so you are ready to go.";
      whyBody = "Picking up your backpack means your getting-ready routine is almost complete.";
      boostBody = "Backpack ready. You finished getting ready for school.";
    }
  }

  return {
    doTitle: "What to do",
    doBody,
    whyTitle: "Why this matters",
    whyBody,
    boostTitle: "Yimma mission boost",
    boostBody,
  };
}

function pickPraise(
  step: RoutineStep | null,
  voiceLanguage: "en-US" | "fi-FI" = "en-US",
  tone: "gentle" | "steady" | "celebrate" = "steady"
) {
  const praiseLine = getYimmaVoiceLine(voiceLanguage, "good_job");
  const t = String(step?.title || "").toLowerCase();

  if (tone === "gentle") {
    if (t.includes("breathe") || t.includes("calm")) return `${praiseLine} That was a calm, careful breath.`;
    if (t.includes("wash") || t.includes("brush") || t.includes("bathroom")) return `${praiseLine} That was a brave body-care step.`;
    return `${praiseLine} That was a strong small step.`;
  }

  if (t.includes("brush")) return `${praiseLine} Awesome brushing!`;
  if (t.includes("wash")) return `${praiseLine} Great washing!`;
  if (t.includes("dress")) return `${praiseLine} Nice job getting dressed!`;
  if (t.includes("shoes") || t.includes("backpack")) return `${praiseLine} You are getting ready so well!`;
  if (t.includes("bathroom")) return `${praiseLine} Great job in the bathroom!`;
  if (t.includes("breathe")) return `${praiseLine} Beautiful breathing!`;
  if (t.includes("homework") || t.includes("school")) {
    return tone === "celebrate"
      ? `${praiseLine} Homework mission started strong!`
      : `${praiseLine} You stayed with your school step.`;
  }
  return `${praiseLine} Great job!`;
}

function pickImpact(
  stepTitle: string,
  whyItMatters?: string,
  tone: "gentle" | "steady" | "celebrate" = "steady"
) {
  const customWhy = String(whyItMatters || "").trim();
  if (customWhy) return customWhy;

  const t = stepTitle.toLowerCase();
  if (t.includes("homework") || t.includes("school")) {
    return tone === "gentle"
      ? "You stayed with a hard brain step, and that matters."
      : "Homework helps your brain practice and remember what you learned.";
  }
  if (t.includes("brush") || t.includes("wash") || t.includes("bathroom")) {
    return tone === "gentle"
      ? "You took care of your body one small part at a time."
      : "This helps keep your body clean, healthy, and ready.";
  }
  if (t.includes("dress") || t.includes("shoes") || t.includes("backpack")) {
    return "This helps you get ready for the next part of your day.";
  }
  if (t.includes("breathe") || t.includes("calm")) {
    return "A calm body helps your brain feel safe and ready.";
  }
  if (t.includes("toy") || t.includes("clean")) {
    return "Cleaning helps your space feel calm and ready to use.";
  }

  const lines = [
    "You are building strong habits.",
    "That is your brain getting stronger.",
    "You are taking care of yourself.",
    "Small steps make big wins.",
    "You are doing it. Keep going.",
  ];
  return lines[Math.floor(Math.random() * lines.length)] ?? "You are doing great.";
}

function buildHardStepCompletionAcknowledgment(
  voiceLanguage: string,
  sensoryMode: YimmaSensoryMode,
  context: "school" | "care" | "dressing" | "general" = "general"
) {
  if (voiceLanguage === "fi-FI") {
    if (context === "school") {
      return sensoryMode === "low_stimulation" ? "Pysyit mukana." : "Pysyit kouluasiassa mukana.";
    }
    if (context === "care") {
      return sensoryMode === "low_stimulation" ? "Pysyit mukana." : "Pysyit taman hoito-osan kanssa.";
    }
    if (context === "dressing") {
      return sensoryMode === "low_stimulation" ? "Pysyit mukana." : "Pysyit taman pukemisosan kanssa.";
    }
    return sensoryMode === "low_stimulation"
      ? "Pysyit mukana."
      : "Pysyit taman kanssa.";
  }
  if (context === "school") {
    return sensoryMode === "low_stimulation"
      ? "You stayed with it."
      : "You stayed with this school part.";
  }
  if (context === "care") {
    return sensoryMode === "low_stimulation"
      ? "You stayed with it."
      : "You stayed with this body-care part.";
  }
  if (context === "dressing") {
    return sensoryMode === "low_stimulation"
      ? "You stayed with it."
      : "You stayed with this getting-ready part.";
  }
  return sensoryMode === "low_stimulation"
    ? "You stayed with it."
    : "You stayed with this hard part.";
}

function inferHardStepSupportContext(actionId?: string, stepTitle?: string) {
  const action = String(actionId || "").toLowerCase();
  const title = String(stepTitle || "").toLowerCase();
  if (
    action.includes("homework") ||
    action.includes("school") ||
    title.includes("homework") ||
    title.includes("school")
  ) {
    return "school" as const;
  }
  if (
    action.includes("wash") ||
    action.includes("brush") ||
    action.includes("bathroom") ||
    title.includes("wash") ||
    title.includes("brush") ||
    title.includes("bathroom")
  ) {
    return "care" as const;
  }
  if (
    action.includes("dress") ||
    action.includes("shoes") ||
    action.includes("backpack") ||
    title.includes("dress") ||
    title.includes("shirt") ||
    title.includes("pants") ||
    title.includes("shoes") ||
    title.includes("backpack")
  ) {
    return "dressing" as const;
  }
  return "general" as const;
}

function buildSmallerPartTransitionLine(
  voiceLanguage: string,
  sensoryMode: YimmaSensoryMode,
  context: "school" | "care" | "dressing" | "general" = "general"
) {
  if (voiceLanguage === "fi-FI") {
    if (sensoryMode === "low_stimulation") {
      if (context === "school") return "Pienempi kouluosa.";
      if (context === "care") return "Pienempi hoito-osa.";
      if (context === "dressing") return "Pienempi pukemisosa.";
      return "Pienempi osa.";
    }
    if (context === "school") return "Tama on pienempi kouluosa.";
    if (context === "care") return "Tama on pienempi hoito-osa.";
    if (context === "dressing") return "Tama on pienempi pukemisosa.";
    return "Tama on pienempi osa.";
  }

  if (sensoryMode === "low_stimulation") {
    if (context === "school") return "School part.";
    if (context === "care") return "Care part.";
    if (context === "dressing") return "Dressing part.";
    return "Smaller part.";
  }
  if (context === "school") return "This is the smaller school part.";
  if (context === "care") return "This is the smaller care part.";
  if (context === "dressing") return "This is the smaller dressing part.";
  return "This is the smaller part.";
}

function getMascotPose(
  currentStep: RoutineStep | null,
  praiseOpen: boolean,
  isRunning: boolean
): MascotPose {
  if (praiseOpen) return "celebrate";
  if (!currentStep) return "idle";

  const title = String(currentStep.title || "").toLowerCase();

  if (
    title.includes("brush") ||
    title.includes("toothbrush") ||
    title.includes("teeth") ||
    title.includes("toothpaste")
  ) {
    return "brush";
  }

  if (
    title.includes("wash") ||
    title.includes("soap") ||
    title.includes("bathroom") ||
    title.includes("rinse")
  ) {
    return "wash";
  }

  if (
    title.includes("breathe") ||
    title.includes("calm") ||
    title.includes("break")
  ) {
    return "breathe";
  }

  if (
    title.includes("dress") ||
    title.includes("shirt") ||
    title.includes("pants") ||
    title.includes("socks") ||
    title.includes("shoes") ||
    title.includes("backpack")
  ) {
    return "wave";
  }

  if (title.includes("homework") || title.includes("school")) {
    return isRunning ? "wave" : "idle";
  }

  return isRunning ? "wave" : "idle";
}

async function logRoutineCompletion(args: {
  routineId: string;
  routineName: string;
  totalSteps: number;
  source?: string;
}) {
  const sourceLabel =
    args.source === "kids.daily"
      ? "Kids Daily"
      : args.source === "kids.routine"
        ? "My Routine"
        : "Routine Player";

  await addLog({
    skillId: `routine:${args.routineId}`,
    eventType: "routine_completed",
    routineId: args.routineId,
    title: args.routineName,
    note: `${sourceLabel} completed with ${args.totalSteps} steps.`,
  });
}

async function logRoutineStepCompletion(args: {
  routineId: string;
  routineName: string;
  stepId: string;
  stepIndex: number;
  stepTitle: string;
  promptLevelUsed: YimmaPromptLevel;
  noteTags: string[];
}) {
  await addLog({
    skillId: `routine:${args.routineId}`,
    eventType: "routine_step_completed",
    routineId: args.routineId,
    stepId: args.stepId,
    stepIndex: args.stepIndex,
    promptLevelUsed: args.promptLevelUsed,
    noteTags: args.noteTags,
    title: args.routineName,
    note: `Step ${args.stepIndex + 1}: ${args.stepTitle}`,
  });
}

async function syncRoutineProgressToDailyStore(args: {
  routineId: string;
  currentStepId: string;
  currentStepIndex: number;
  isFinalStep: boolean;
  nextStepId?: string;
  nextStepIndex?: number;
}) {
  const raw = await AsyncStorage.getItem(DAILY_MISSIONS_KEY);
  const todayList = parseDailyMissionStore(raw) as StoredDailyMission[];

  if (!todayList.length) return;

  const sameRoutine = todayList.filter((item) => item.routineId === args.routineId);
  if (!sameRoutine.length) return;

  const now = Date.now();

  const next = todayList.map((item) => {
    if (item.routineId !== args.routineId) return item;

    const itemStepId = String(item.stepId ?? "").trim();
    const itemStepIndex = Number.isFinite(Number(item.stepIndex)) ? Number(item.stepIndex) : -1;

    const isCurrent =
      itemStepId === args.currentStepId ||
      itemStepIndex === args.currentStepIndex;

    const isNext =
      !args.isFinalStep &&
      (
        (args.nextStepId && itemStepId === args.nextStepId) ||
        (typeof args.nextStepIndex === "number" && itemStepIndex === args.nextStepIndex)
      );

    if (args.isFinalStep) {
      return {
        ...item,
        status: "done" as const,
        startedAt: item.startedAt ?? now,
        completedAt: item.completedAt ?? now,
      };
    }

    if (isCurrent) {
      return {
        ...item,
        status: "done" as const,
        startedAt: item.startedAt ?? now,
        completedAt: item.completedAt ?? now,
      };
    }

    if (isNext) {
      return {
        ...item,
        status: "active" as const,
        startedAt: item.startedAt ?? now,
        completedAt: undefined,
      };
    }

    if (item.status === "done") {
      return item;
    }

    return {
      ...item,
      status: "todo" as const,
      completedAt: undefined,
    };
  });

  const payload = saveDailyMissionShape(raw, next as any);
  await AsyncStorage.setItem(DAILY_MISSIONS_KEY, payload);
}

async function unlockAppsForFinishedScheduledRoutine(args: {
  routineId: string;
  sourceMissionId?: string;
}) {
  const raw = await AsyncStorage.getItem(DAILY_MISSIONS_KEY);
  const todayList = parseDailyMissionStore(raw) as StoredDailyMission[];
  if (!todayList.length) return null;

  const matching = todayList.filter((item) => item.routineId === args.routineId);
  if (!matching.length) return null;

  const completedGroup = matching.every((item) => item.status === "done");
  if (!completedGroup) return null;

  const scheduleId = matching.find((item) => item.scheduleId)?.scheduleId;
  const unlockAppKeys = matching.find((item) => Array.isArray(item.unlockAppKeys) && item.unlockAppKeys.length)?.unlockAppKeys ?? [];
  const unlockMinutes = Number(
    matching.find((item) => Number.isFinite(Number(item.unlockMinutes)))?.unlockMinutes ?? 0
  );

  if (!scheduleId || !unlockAppKeys.length || unlockMinutes <= 0) return null;

  await grantAppAccessWindow({
    scheduleId,
    routineId: args.routineId,
    sourceMissionId: args.sourceMissionId,
    appKeys: unlockAppKeys as any,
    minutes: unlockMinutes,
  });

  return {
    appKeys: unlockAppKeys,
    minutes: unlockMinutes,
  };
}

function buildIndependenceGuidance(plan: StepIndependencePlan | null) {
  if (!plan) {
    return {
      title: "",
      body: "",
    };
  }

  if (plan.mode === "fade_support") {
    return {
      title: plan.summaryTitle,
      body: `${plan.summaryBody} Recommended prompt level: ${plan.recommendedPromptLevel.replace(/_/g, " ")}.`,
    };
  }

  if (plan.mode === "independent_ready") {
    return {
      title: plan.summaryTitle,
      body: `${plan.summaryBody} Yimma can now try this step with mostly child-led support.`,
    };
  }

  if (plan.mode === "build_support") {
    return {
      title: plan.summaryTitle,
      body: `${plan.summaryBody} Recommended prompt level: ${plan.recommendedPromptLevel.replace(/_/g, " ")}.`,
    };
  }

  return {
    title: plan.summaryTitle,
    body: plan.summaryBody,
  };
}

function buildChildMasteryMemory(
  plan: StepIndependencePlan | null,
  voiceLanguage: "en-US" | "fi-FI"
) {
  if (!plan) {
    return {
      title: voiceLanguage === "fi-FI" ? "Opit tata" : "Learning this",
      body:
        voiceLanguage === "fi-FI"
          ? "Yksi pieni vaihe kerrallaan."
          : "One small step at a time.",
      level: 1,
      tone: "steady" as const,
    };
  }

  if (plan.mode === "independent_ready") {
    return {
      title: voiceLanguage === "fi-FI" ? "Osaat taman jo" : "You know this now",
      body:
        voiceLanguage === "fi-FI"
          ? "Tama alkaa tuntua omalta taidolta."
          : "This is starting to feel like your skill.",
      level: 4,
      tone: "mastered" as const,
    };
  }

  if (plan.mode === "fade_support") {
    return {
      title: voiceLanguage === "fi-FI" ? "Vahvistut tassa" : "Getting stronger",
      body:
        voiceLanguage === "fi-FI"
          ? "Yimma voi auttaa tassa jo vahemman."
          : "Yimma can help a little less here now.",
      level: 3,
      tone: "growing" as const,
    };
  }

  if (plan.mode === "build_support") {
    return {
      title: voiceLanguage === "fi-FI" ? "Harjoitellaan rauhassa" : "Practice gently",
      body:
        voiceLanguage === "fi-FI"
          ? "Tama vaihe tarvitsee viela tukea."
          : "This step still needs support for now.",
      level: 1,
      tone: "support" as const,
    };
  }

  const level =
    plan.consecutiveIndependent >= 2
      ? 3
      : plan.independentAttempts >= 1
        ? 2
        : 1;

  return {
    title: voiceLanguage === "fi-FI" ? "Opit tata" : "Learning this",
    body:
      voiceLanguage === "fi-FI"
        ? "Tama tuntuu tutummalta joka kerta."
        : "This feels more familiar each time.",
    level,
    tone: "steady" as const,
  };
}

function firstSentence(text?: string) {
  const clean = String(text || "").trim();
  if (!clean) return "";
  const match = clean.match(/^.*?[.!?](?:\s|$)/);
  return (match?.[0] || clean).trim();
}

function buildChildTeachingPlan(
  plan: StepIndependencePlan | null,
  teachingPlan: {
    doTitle: string;
    doBody: string;
    whyTitle: string;
    whyBody: string;
    boostTitle: string;
    boostBody: string;
  },
  instructionStyle: YimmaInstructionStyle
) {
  if (!plan) return teachingPlan;

  const next = { ...teachingPlan };

  if (plan.mode === "independent_ready") {
    next.doBody = firstSentence(teachingPlan.doBody);
    next.whyBody = instructionStyle === "visual_first" ? "" : "";
    next.boostBody = "";
    return next;
  }

  if (plan.mode === "fade_support") {
    next.doBody = firstSentence(teachingPlan.doBody);
    next.whyBody = instructionStyle === "visual_first" ? "" : firstSentence(teachingPlan.whyBody);
    next.boostBody = "";
    return next;
  }

  return next;
}

function buildMasteryVoiceLine(
  plan: StepIndependencePlan | null,
  voiceLanguage: "en-US" | "fi-FI",
  sensoryMode: YimmaSensoryMode
) {
  if (!plan) return "";
  if (plan.mode === "independent_ready") {
    if (sensoryMode === "low_stimulation") {
      return voiceLanguage === "fi-FI"
        ? "Muistat taman."
        : "You remember this.";
    }
    return voiceLanguage === "fi-FI"
      ? "Yimma muistaa, etta osaat taman jo."
      : "Yimma remembers that you know this step now.";
  }
  if (plan.mode === "fade_support") {
    if (sensoryMode === "low_stimulation") {
      return voiceLanguage === "fi-FI"
        ? "Tama sujuu kevyemmin."
        : "This is getting easier.";
    }
    return voiceLanguage === "fi-FI"
      ? "Yimma muistaa, etta tama alkaa sujua kevyemmalla avulla."
      : "Yimma remembers that this step is getting stronger with less help.";
  }
  return "";
}

function buildRememberedSkillShelfCopy(
  items: RememberedSkillShelfItem[],
  voiceLanguage: "en-US" | "fi-FI"
) {
  return items.map((item) => ({
    ...item,
    title: item.stepTitle,
    body:
      item.caregiverRemembered
        ? voiceLanguage === "fi-FI"
          ? "Muistettu arjessa."
          : "Remembered in real life."
        : item.generalizedRecently
          ? buildRotatingPhrase(
              voiceLanguage,
              [
                "Tama toimii jo useammassa paikassa.",
                "Tama sujuu nyt myos muualla.",
                "Tama kantaa jo uusiin paikkoihin.",
              ],
              [
                "This is working in more places now.",
                "This is carrying into more places now.",
                "This is starting to travel to new places.",
              ],
              `${item.id}:${item.lastPracticedAt}`
            )
        : item.mode === "independent_ready"
        ? voiceLanguage === "fi-FI"
          ? "Muistat taman jo."
          : "You remember this one."
        : item.mode === "fade_support"
          ? voiceLanguage === "fi-FI"
          ? "Tama sujuu jo kevyemmin."
            : "This one needs less help now."
          : voiceLanguage === "fi-FI"
            ? "Tama tuntuu tutulta."
            : "This feels familiar now.",
    contextBody:
      item.rememberedContext === "generalized"
        ? voiceLanguage === "fi-FI"
          ? "Muistat taman jo useammassa paikassa."
          : "You know this in more places."
        : item.rememberedContext === "generalizing_now"
          ? voiceLanguage === "fi-FI"
            ? "Harjoittelet tata jo useammassa paikassa."
            : "You are practicing this in more places."
        : item.rememberedContext === "home_only"
          ? voiceLanguage === "fi-FI"
            ? "Muistat taman kotona."
            : "You know this at home."
          : item.rememberedContext === "school_only"
            ? voiceLanguage === "fi-FI"
              ? "Muistat taman koulussa."
              : "You know this at school."
            : item.rememberedContext === "community_only"
              ? voiceLanguage === "fi-FI"
                ? "Muistat taman kodin ulkopuolella."
                : "You know this out in the community."
            : "",
    revisitLabel:
      voiceLanguage === "fi-FI"
        ? "Avaa uudelleen"
        : "Tap to revisit",
  }));
}

function hashPhraseSeed(seed: string) {
  let hash = 0;
  for (let index = 0; index < seed.length; index += 1) {
    hash = (hash * 31 + seed.charCodeAt(index)) % 2147483647;
  }
  return Math.abs(hash);
}

function buildRotatingPhrase(
  voiceLanguage: "en-US" | "fi-FI",
  fiVariants: string[],
  enVariants: string[],
  seed: string
) {
  const options = voiceLanguage === "fi-FI" ? fiVariants : enVariants;
  if (!options.length) return "";
  return options[hashPhraseSeed(seed) % options.length] || options[0] || "";
}

function buildChildRememberedContextLine(
  voiceLanguage: "en-US" | "fi-FI",
  context?: "home_only" | "school_only" | "community_only" | "generalizing_now" | "generalized",
  generalizedRecently?: boolean,
  seed: string = "",
  sensoryMode: YimmaSensoryMode = "balanced"
) {
  if (generalizedRecently) {
    if (sensoryMode === "low_stimulation") {
      return buildRotatingPhrase(
        voiceLanguage,
        ["Tama toimii muuallakin.", "Tama sujuu muuallakin.", "Tama toimii jo muualla."],
        ["This works in more places.", "This works elsewhere too.", "This works beyond here."],
        `recent-soft:${seed}`
      );
    }
    return buildRotatingPhrase(
      voiceLanguage,
      [
        "Tama sujuu nyt useammassa paikassa.",
        "Tama toimii nyt myos muualla.",
        "Tama kantaa nyt useampaan paikkaan.",
      ],
      [
        "This is working in more places now.",
        "This is working in other places now.",
        "This is starting to work in more places.",
      ],
      `recent:${seed}`
    );
  }
  if (context === "generalized") {
    if (sensoryMode === "low_stimulation") {
      return buildRotatingPhrase(
        voiceLanguage,
        ["Osaat taman muuallakin.", "Tama onnistuu muuallakin.", "Tama toimii jo useammassa paikassa."],
        ["You know this in more places.", "You can do this in more places.", "This works in more places now."],
        `generalized-soft:${seed}`
      );
    }
    return buildRotatingPhrase(
      voiceLanguage,
      [
        "Kaytat tata jo useammassa paikassa.",
        "Tama onnistuu jo useammassa paikassa.",
        "Osaat taman jo useammassa paikassa.",
      ],
      [
        "You use this in more places now.",
        "You can do this in more places now.",
        "This works for you in more places now.",
      ],
      `generalized:${seed}`
    );
  }
  if (context === "generalizing_now") {
    return voiceLanguage === "fi-FI" ? "Harjoittelet tata jo useammassa paikassa." : "You are practicing this in more places.";
  }
  if (context === "home_only") {
    return voiceLanguage === "fi-FI" ? "Muistat taman kotona." : "You know this at home.";
  }
  if (context === "school_only") {
    return voiceLanguage === "fi-FI" ? "Muistat taman koulussa." : "You know this at school.";
  }
  if (context === "community_only") {
    return voiceLanguage === "fi-FI" ? "Muistat taman kodin ulkopuolella." : "You know this out in the community.";
  }
  return "";
}

function buildChildGeneralizationNudgeLine(
  voiceLanguage: "en-US" | "fi-FI",
  context?: "home_only" | "school_only" | "community_only" | "generalizing_now" | "generalized",
  actionId?: string,
  schoolExamples?: string[],
  communityExamples?: string[],
  generalizationOutcome?: "worked_well" | "needed_support",
  supportRepeatCount: number = 0,
  seed: string = "",
  sensoryMode: YimmaSensoryMode = "balanced"
) {
  if (context === "home_only") {
    const schoolPlace = schoolExamples?.[0];
    const communityPlace = communityExamples?.[0];
    const knownPlace = schoolPlace || communityPlace;
    const preferSchool = actionId === "homework_focus";
    const preferCommunity =
      actionId === "wash_hands" || actionId === "bathroom_toilet" || actionId === "brush_teeth";
    const outcomeHeld = generalizationOutcome === "worked_well";
    const outcomeNeedsSupport = generalizationOutcome === "needed_support";
    if (voiceLanguage === "fi-FI") {
      if (outcomeNeedsSupport && knownPlace) {
        return buildRotatingPhrase(
          voiceLanguage,
          sensoryMode === "low_stimulation"
            ? supportRepeatCount >= 2
              ? ["Sama paikka viela.", "Rauhallisesti tassa paikassa."]
              : [`Viela ${knownPlace.toLowerCase()}ssa.`, `Yksi rauhallinen kerta ${knownPlace.toLowerCase()}ssa.`]
            : supportRepeatCount >= 3
              ? ["Ei haittaa. Tehdaan tama rauhassa taas.", "Sinulla on aikaa. Harjoitellaan tata rauhassa."]
              : [
                  `Pysytaan viela rauhallisesti paikassa ${knownPlace.toLowerCase()}.`,
                  `Voimme harjoitella tata viela uudelleen paikassa ${knownPlace.toLowerCase()}.`,
                ],
          [],
          `support-place:${knownPlace}:${seed}:${sensoryMode}`
        );
      }
      if (outcomeHeld && knownPlace) {
        return buildRotatingPhrase(
          voiceLanguage,
          sensoryMode === "low_stimulation"
            ? ["Yksi paikka lisa myohemmin.", "Tama voi siirtya viela yhteen paikkaan."]
            : [
                `Tama pysyi mukana paikassa ${knownPlace.toLowerCase()}. Voimme kokeilla tata viela yhdessa paikassa.`,
                `Tama onnistui paikassa ${knownPlace.toLowerCase()}. Myohemmin voimme kokeilla viela yhdessa paikassa.`,
              ],
          [],
          `held-place:${knownPlace}:${seed}:${sensoryMode}`
        );
      }
      if (preferSchool) {
        return schoolPlace
          ? buildRotatingPhrase(
              voiceLanguage,
              sensoryMode === "low_stimulation"
                ? [`Myos ${schoolPlace.toLowerCase()}ssa.`, `Tama toimii myos ${schoolPlace.toLowerCase()}ssa.`]
                : [
                    `Myohemmin voimme kokeilla tata myos paikassa ${schoolPlace.toLowerCase()}.`,
                    `Tama onnistuu myos paikassa ${schoolPlace.toLowerCase()}.`,
                  ],
              [],
              `school:${seed}:${sensoryMode}`
            )
          : buildRotatingPhrase(
              voiceLanguage,
              sensoryMode === "low_stimulation"
                ? ["Myos koulussa.", "Tama voi toimia myos koulussa."]
                : ["Myohemmin voimme kokeilla tata myos koulussa.", "Voimme kokeilla tata myos koulussa."],
              [],
              `school-fallback:${seed}:${sensoryMode}`
            );
      }
      if (preferCommunity || communityPlace) {
        return communityPlace
          ? buildRotatingPhrase(
              voiceLanguage,
              sensoryMode === "low_stimulation"
                ? [`Myos ${communityPlace.toLowerCase()}ssa.`, `Tama toimii myos ${communityPlace.toLowerCase()}ssa.`]
                : [
                    `Myohemmin voimme kokeilla tata myos paikassa ${communityPlace.toLowerCase()}.`,
                    `Tama onnistuu myos paikassa ${communityPlace.toLowerCase()}.`,
                  ],
              [],
              `community:${seed}:${sensoryMode}`
            )
          : buildRotatingPhrase(
              voiceLanguage,
              sensoryMode === "low_stimulation"
                ? ["Myos muualla.", "Tama voi toimia myos muualla."]
                : [
                    "Myohemmin voimme kokeilla tata myos kodin ulkopuolella.",
                    "Voimme kokeilla tata myos uudessa paikassa.",
                  ],
              [],
              `community-fallback:${seed}:${sensoryMode}`
            );
      }
      return buildRotatingPhrase(
        voiceLanguage,
        sensoryMode === "low_stimulation"
          ? ["Myos muualla.", "Tama voi toimia myos muualla."]
          : [
              "Myohemmin voimme kokeilla tata myos kodin ulkopuolella.",
              "Voimme kokeilla tata myos uudessa paikassa.",
            ],
        [],
        `home-general:${seed}:${sensoryMode}`
      );
    }
    if (outcomeNeedsSupport && knownPlace) {
      return buildRotatingPhrase(
        voiceLanguage,
        [],
        sensoryMode === "low_stimulation"
          ? supportRepeatCount >= 2
            ? ["Same place for now.", "One calm try here."]
            : [`Stay with ${knownPlace.toLowerCase()}.`, `One calm try there.`]
          : supportRepeatCount >= 3
            ? ["That is okay. We can do this slowly again.", "You have time. We can practice this calmly."]
            : [
                `We can keep practicing this in the ${knownPlace.toLowerCase()}.`,
                `Let's stay with one more calm try in the ${knownPlace.toLowerCase()}.`,
              ],
        `support-place:${knownPlace}:${seed}:${sensoryMode}`
      );
    }
    if (outcomeHeld && knownPlace) {
      return buildRotatingPhrase(
        voiceLanguage,
        [],
        sensoryMode === "low_stimulation"
          ? ["One more place later.", "This can move to one more place."]
          : [
              `This held in the ${knownPlace.toLowerCase()}. We can try one more place later.`,
              `This worked in the ${knownPlace.toLowerCase()}. We can try one more place next.`,
            ],
        `held-place:${knownPlace}:${seed}:${sensoryMode}`
      );
    }
    if (preferSchool) {
      return schoolPlace
        ? buildRotatingPhrase(
            voiceLanguage,
            [],
            sensoryMode === "low_stimulation"
              ? [`In the ${schoolPlace.toLowerCase()} too.`, `This works in the ${schoolPlace.toLowerCase()} too.`]
              : [
                  `You do this in the ${schoolPlace.toLowerCase()} too.`,
                  `This works in the ${schoolPlace.toLowerCase()} too.`,
                ],
            `school:${seed}:${sensoryMode}`
          )
        : buildRotatingPhrase(
            voiceLanguage,
            [],
            sensoryMode === "low_stimulation"
              ? ["At school too.", "This can work at school too."]
              : ["Let's try this at school too.", "We can try this at school too."],
            `school-fallback:${seed}:${sensoryMode}`
          );
    }
    if (preferCommunity || communityPlace) {
      return communityPlace
        ? buildRotatingPhrase(
            voiceLanguage,
            [],
            sensoryMode === "low_stimulation"
              ? [`In the ${communityPlace.toLowerCase()} too.`, `This works in the ${communityPlace.toLowerCase()} too.`]
              : [
                  `You do this in the ${communityPlace.toLowerCase()} too.`,
                  `This works in the ${communityPlace.toLowerCase()} too.`,
                ],
            `community:${seed}:${sensoryMode}`
          )
        : buildRotatingPhrase(
            voiceLanguage,
            [],
            sensoryMode === "low_stimulation"
              ? ["Somewhere else too.", "This can work in one more place."]
              : ["Let's try this outside home too.", "We can try this in one more place."],
            `community-fallback:${seed}:${sensoryMode}`
          );
    }
    return buildRotatingPhrase(
      voiceLanguage,
      [],
      sensoryMode === "low_stimulation"
        ? ["Somewhere else too.", "This can work in one more place."]
        : ["Let's try this outside home too.", "We can try this in one more place."],
      `home-general:${seed}:${sensoryMode}`
    );
  }
  if (context === "school_only") {
    return voiceLanguage === "fi-FI"
      ? "Myohemmin voimme kokeilla tata myos kotona."
      : "Later, we can try this at home too.";
  }
  if (context === "generalizing_now") {
    return voiceLanguage === "fi-FI"
      ? "Tama levi aa jo uusiin paikkoihin."
      : "This is starting to work in new places.";
  }
  return "";
}

function buildChildGeneralizationWeekSummary(
  voiceLanguage: "en-US" | "fi-FI",
  items: RememberedSkillShelfItem[]
) {
  const weeklyCount = items.filter((item) => item.generalizedRecently).length;
  if (!weeklyCount) return "";
  if (voiceLanguage === "fi-FI") {
    return weeklyCount === 1
      ? "Talla viikolla yksi taito toimii useammassa paikassa."
      : `Talla viikolla ${weeklyCount} taitoa toimii useammassa paikassa.`;
  }
  return weeklyCount === 1
    ? "This week, 1 skill is working in more places."
    : `This week, ${weeklyCount} skills are working in more places.`;
}

function buildWeeklyGeneralizationVoiceLine(
  voiceLanguage: "en-US" | "fi-FI",
  sensoryMode: YimmaSensoryMode,
  items: RememberedSkillShelfItem[]
) {
  const weeklyCount = items.filter((item) => item.generalizedRecently).length;
  if (!weeklyCount) return "";
  if (voiceLanguage === "fi-FI") {
    if (sensoryMode === "low_stimulation") {
      return weeklyCount === 1
        ? "Yksi taito toimii nyt muuallakin."
        : `${weeklyCount} taitoa toimii nyt muuallakin.`;
    }
    return weeklyCount === 1
      ? "Talla viikolla yksi taito toimii useammassa paikassa."
      : `Talla viikolla ${weeklyCount} taitoa toimii useammassa paikassa.`;
  }
  if (sensoryMode === "low_stimulation") {
    return weeklyCount === 1
      ? "One skill works elsewhere now."
      : `${weeklyCount} skills work elsewhere now.`;
  }
  return weeklyCount === 1
    ? "This week, 1 skill is working in more places."
    : `This week, ${weeklyCount} skills are working in more places.`;
}

function buildNewPlaceAddedLine(
  voiceLanguage: "en-US" | "fi-FI",
  sensoryMode: YimmaSensoryMode,
  place?: string
) {
  const cleanPlace = String(place || "").trim();
  if (!cleanPlace) return "";
  const lower = cleanPlace.toLowerCase();
  if (voiceLanguage === "fi-FI") {
    if (sensoryMode === "low_stimulation") {
      return `Uusi paikka myos: ${lower}.`;
    }
    return `Tama toimii nyt myos paikassa ${lower}.`;
  }
  if (sensoryMode === "low_stimulation") {
    return `New place too: ${lower}.`;
  }
  return `This works in the ${lower} too now.`;
}

function buildGeneralizedMilestoneLine(
  voiceLanguage: "en-US" | "fi-FI",
  sensoryMode: YimmaSensoryMode
) {
  if (voiceLanguage === "fi-FI") {
    return sensoryMode === "low_stimulation"
      ? "Tama toimii nyt useammassa paikassa."
      : "Tama toimii nyt rauhallisesti useammassa paikassa.";
  }
  return sensoryMode === "low_stimulation"
    ? "This works in more places now."
    : "This is working calmly in more places now.";
}

function getWeekKey(timestamp: number) {
  const date = new Date(timestamp);
  const utc = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const day = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil((((utc.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
  return `${utc.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

function buildRememberedIntroLine(
  voiceLanguage: "en-US" | "fi-FI",
  sensoryMode: YimmaSensoryMode,
  actionId?: string
) {
  const context =
    actionId === "homework_focus"
      ? voiceLanguage === "fi-FI"
        ? "kouluvaihe"
        : "school step"
      : actionId === "wash_hands" || actionId === "bathroom_toilet" || actionId === "brush_teeth"
        ? voiceLanguage === "fi-FI"
          ? "kehonhoitovaihe"
          : "body-care step"
        : voiceLanguage === "fi-FI"
          ? "kotivaihe"
          : "home step";
  if (voiceLanguage === "fi-FI") {
    return sensoryMode === "low_stimulation"
      ? "Osaat taman vaiheen."
      : `Osaat taman ${context} jo. Tehdaan se rauhassa.`;
  }
  return sensoryMode === "low_stimulation"
    ? "You know this step."
    : `You know this ${context} already. Let's do it calmly.`;
}

function rememberedContextBadge(
  voiceLanguage: "en-US" | "fi-FI",
  actionId?: string
) {
  if (actionId === "homework_focus") {
    return voiceLanguage === "fi-FI" ? "KOU" : "SCH";
  }
  if (actionId === "wash_hands" || actionId === "bathroom_toilet" || actionId === "brush_teeth") {
    return voiceLanguage === "fi-FI" ? "KEH" : "CARE";
  }
  return voiceLanguage === "fi-FI" ? "KOTI" : "HOME";
}

function rememberedContextTag(actionId?: string) {
  return actionId === "homework_focus" ? "remembered_context_school" : "remembered_context_home";
}

function applyOverrideToPlan(
  plan: StepIndependencePlan,
  override: {
    mode: "follow_yimma" | "hold_support" | "fade_now" | "independent_now" | "remembered_now";
    promptLevel?: YimmaPromptLevel;
  } | null
): StepIndependencePlan {
  if (!override || override.mode === "follow_yimma") return plan;

  if (override.mode === "remembered_now") {
    return {
      ...plan,
      recommendedPromptLevel: "independent",
      mode: "independent_ready",
      summaryTitle: "Caregiver override: remembered",
      summaryBody: "A caregiver marked this step as remembered in real life, so Yimma can keep this one very light.",
    };
  }

  if (override.mode === "independent_now") {
    return {
      ...plan,
      recommendedPromptLevel: "independent",
      mode: "independent_ready",
      summaryTitle: "Caregiver override: independence",
      summaryBody: "A caregiver asked Yimma to let the child lead this step more independently for now.",
    };
  }

  if (override.mode === "fade_now") {
    const nextPrompt =
      plan.recommendedPromptLevel === "independent"
        ? "independent"
        : (override.promptLevel || plan.recommendedPromptLevel);
    return {
      ...plan,
      recommendedPromptLevel: nextPrompt,
      mode: nextPrompt === "independent" ? "independent_ready" : "fade_support",
      summaryTitle: "Caregiver override: fade support",
      summaryBody: "A caregiver asked Yimma to try lighter prompting on this step now.",
    };
  }

  return {
    ...plan,
    recommendedPromptLevel: override.promptLevel || plan.recentPromptLevel,
    mode: "steady",
    summaryTitle: "Caregiver override: hold support",
    summaryBody: "A caregiver asked Yimma to hold this step at a steadier support level for now.",
  };
}

function inferRoutineDomainForDefaults(args: {
  actionId?: string;
  routineName?: string;
  stepTitle?: string;
  stepTip?: string;
}): YimmaRoutineDomain {
  const text = `${String(args.routineName || "").toLowerCase()} ${String(args.stepTitle || "").toLowerCase()} ${String(args.stepTip || "").toLowerCase()}`;
  const actionId = String(args.actionId || "").trim();

  if (actionId === "homework_focus" || text.includes("school") || text.includes("homework")) {
    return "school";
  }
  if (actionId === "wash_hands" || actionId === "brush_teeth" || text.includes("brush") || text.includes("wash")) {
    return "hygiene";
  }
  if (actionId === "bathroom_toilet" || text.includes("bathroom") || text.includes("toilet")) {
    return "toileting";
  }
  if (actionId === "get_dressed" || actionId === "shoes_backpack" || text.includes("dress") || text.includes("shoes") || text.includes("backpack")) {
    return "morning";
  }
  if (text.includes("bed") || text.includes("sleep")) {
    return "bedtime";
  }
  if (text.includes("breathe") || text.includes("calm") || text.includes("break")) {
    return "calming";
  }
  if (text.includes("eat") || text.includes("snack") || text.includes("drink") || text.includes("meal")) {
    return "mealtime";
  }
  return "custom";
}

async function maybeUpdatePromptDefaultFromIndependence(args: {
  profile: YimmaChildProfile | null;
  routineDomain: YimmaRoutineDomain;
  plan: StepIndependencePlan | null;
}) {
  if (!args.profile || !args.plan) return;
  if (args.profile.learningProfile?.supportFadingEnabled === false) return;

  const nextPrompt =
    args.plan.mode === "independent_ready" || args.plan.mode === "fade_support"
      ? args.plan.recommendedPromptLevel
      : args.plan.mode === "build_support"
        ? args.plan.recommendedPromptLevel
        : null;

  if (!nextPrompt) return;

  const currentDefaults = args.profile.learningProfile?.promptDefaultsByDomain || {};
  if (currentDefaults[args.routineDomain] === nextPrompt) return;

  await saveSharedChildProfile({
    ...args.profile,
    learningProfile: {
      ...args.profile.learningProfile,
      promptDefaultsByDomain: {
        ...currentDefaults,
        [args.routineDomain]: nextPrompt,
      },
    },
  });
}

export default function RoutinePlayerScreen() {
  const router = useRouter();
  const isFocused = useIsFocused();
  const { height: windowHeight } = useWindowDimensions();
  const params = useLocalSearchParams<{
    routineId?: string;
    startStepId?: string;
    startStepIndex?: string;
    source?: string;
    dailyMissionId?: string;
  }>();

  const routineId = String(params?.routineId ?? "").trim();
  const startStepId = String(params?.startStepId ?? "").trim();
  const startStepIndexRaw = params?.startStepIndex;
  const source = String(params?.source ?? "").trim();
  const dailyMissionId = String(params?.dailyMissionId ?? "").trim();

  const [routine, setRoutine] = useState<Routine | null>(null);
  const [allRoutines, setAllRoutines] = useState<Routine[]>([]);
  const [childProfile, setChildProfile] = useState<YimmaChildProfile | null>(null);
  const [companionMemory, setCompanionMemory] = useState<CompanionMemorySnapshot | null>(null);
  const [rememberedSkillShelf, setRememberedSkillShelf] = useState<RememberedSkillShelfItem[]>([]);
  const [rememberedShelfVersion, setRememberedShelfVersion] = useState(0);
  const [loading, setLoading] = useState(true);

  const [stepIndex, setStepIndex] = useState(0);
  const [isRunning, setIsRunning] = useState(false);
  const [remainingSec, setRemainingSec] = useState(0);
  const [teachingPhase, setTeachingPhase] = useState<TeachingPhase>("learn");
  const [sceneRunKey, setSceneRunKey] = useState(0);
  const [manualMicroIndex, setManualMicroIndex] = useState(0);

  const [praiseOpen, setPraiseOpen] = useState(false);
  const [praiseLine, setPraiseLine] = useState<string>("Nice work!");
  const [impactLine, setImpactLine] = useState<string>("Youâ€™re building strong habits.");

  const [voiceOn, setVoiceOn] = useState(true);
  const [screenActive, setScreenActive] = useState(true);
  const [promptLevelUsed, setPromptLevelUsed] = useState<YimmaPromptLevel>("independent");
  const [supportNoteTags, setSupportNoteTags] = useState<string[]>([]);
  const [independencePlan, setIndependencePlan] = useState<StepIndependencePlan | null>(null);
  const [stepOverride, setStepOverride] = useState<StepSupportOverride | null>(null);
  const [activeMicroAction, setActiveMicroAction] = useState<RoutineSceneActiveMicroAction | null>(null);
  const [pauseSupportVisible, setPauseSupportVisible] = useState(false);
  const [hesitationSupportVisible, setHesitationSupportVisible] = useState(false);
  const [childAssistMode, setChildAssistMode] =
    useState<"none" | "help_start" | "wait" | "replay">("none");
  const [waitAssistCount, setWaitAssistCount] = useState(0);
  const [motionDemoTick, setMotionDemoTick] = useState(0);
  const [motionDemoFocus, setMotionDemoFocus] = useState(false);
  const [hardStepRevealStage, setHardStepRevealStage] = useState<0 | 1 | 2>(0);
  const [showHardStepStartAffirm, setShowHardStepStartAffirm] = useState(false);
  const [showHardStepSmallCue, setShowHardStepSmallCue] = useState(false);
  const [showHardStepCompletionCue, setShowHardStepCompletionCue] = useState(false);
  const [showNextPartSmallerCue, setShowNextPartSmallerCue] = useState(false);
  const [showCalmerPartCue, setShowCalmerPartCue] = useState(false);
  const [postHardStepSlowStart, setPostHardStepSlowStart] = useState(false);
  const [showSteadyNowCue, setShowSteadyNowCue] = useState(false);
  const [hesitationLine, setHesitationLine] = useState("");

  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const completedThisStepRef = useRef(false);
  const currentStepRef = useRef<RoutineStep | null>(null);
  const lastSpokenMicroActionIdRef = useRef<string>("");
  const fallbackSpeechTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const microActionCoachingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hesitationTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const teachingReminderTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const learnNarrationTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const masteryVoiceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const spokenCoachingCueIdsRef = useRef<Set<string>>(new Set());
  const lastMicroActionCoachingIdRef = useRef<string>("");
  const lastSpeechStartedAtRef = useRef(0);
  const activeMicroActionStartedAtRef = useRef(Date.now());
  const lastHesitationCueIdRef = useRef("");
  const lastLearnCueRef = useRef("");
  const teachingReminderCountRef = useRef(0);
  const repeatedWaitCountRef = useRef(0);
  const hardStepRestartCountRef = useRef(0);
  const motionDemoFocusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hardStepStartAffirmTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hardStepSmallCueTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hardStepStartedRef = useRef(false);
  const postHandoffSteadyLineSpokenRef = useRef(false);
  const steadyLandingReadyLineSpokenRef = useRef(false);
  const steadyLandingBeginLineSpokenRef = useRef(false);
  const supportRowFade = useRef(new Animated.Value(0)).current;
  const extraAgencyFade = useRef(new Animated.Value(0)).current;
  const hardStepDoneCueFade = useRef(new Animated.Value(0)).current;
  const hardStepDoneCueScale = useRef(new Animated.Value(0.96)).current;
  const hardStepStillHereSpokenRef = useRef(false);
  const playerScrollRef = useRef<ScrollView | null>(null);
  const rememberedShelfYRef = useRef(0);
  const [rememberedShelfFocused, setRememberedShelfFocused] = useState(false);
  const [rememberedShelfPulse, setRememberedShelfPulse] = useState(false);

  const steps = routine?.steps ?? [];

  const currentStep: RoutineStep | null = useMemo(() => {
    if (!steps.length) return null;
    const idx = clamp(stepIndex, 0, steps.length - 1);
    return steps[idx] ?? null;
  }, [steps, stepIndex]);
  const teachMode = useMemo(
    () => isTeachingRoutine(routine, currentStep),
    [routine, currentStep]
  );

  useEffect(() => {
    currentStepRef.current = currentStep;
  }, [currentStep]);

  const clearMotionDemoFocusTimer = useCallback(() => {
    if (motionDemoFocusTimerRef.current) {
      clearTimeout(motionDemoFocusTimerRef.current);
      motionDemoFocusTimerRef.current = null;
    }
  }, []);

  const clearHardStepStartAffirmTimer = useCallback(() => {
    if (hardStepStartAffirmTimerRef.current) {
      clearTimeout(hardStepStartAffirmTimerRef.current);
      hardStepStartAffirmTimerRef.current = null;
    }
  }, []);

  const clearHardStepSmallCueTimer = useCallback(() => {
    if (hardStepSmallCueTimerRef.current) {
      clearTimeout(hardStepSmallCueTimerRef.current);
      hardStepSmallCueTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    setMotionDemoFocus(false);
    setHardStepRevealStage(0);
    setShowHardStepStartAffirm(false);
    setShowHardStepSmallCue(false);
    setShowHardStepCompletionCue(false);
    setShowNextPartSmallerCue(false);
    setShowCalmerPartCue(false);
    setPostHardStepSlowStart(false);
    setShowSteadyNowCue(false);
    postHandoffSteadyLineSpokenRef.current = false;
    steadyLandingReadyLineSpokenRef.current = false;
    steadyLandingBeginLineSpokenRef.current = false;
    hardStepStartedRef.current = false;
    hardStepRestartCountRef.current = 0;
    hardStepStillHereSpokenRef.current = false;
    clearMotionDemoFocusTimer();
    clearHardStepStartAffirmTimer();
    clearHardStepSmallCueTimer();
  }, [currentStep?.id, clearMotionDemoFocusTimer, clearHardStepStartAffirmTimer, clearHardStepSmallCueTimer]);

  useEffect(() => {
    return () => {
      clearMotionDemoFocusTimer();
      clearHardStepStartAffirmTimer();
      clearHardStepSmallCueTimer();
    };
  }, [clearMotionDemoFocusTimer, clearHardStepStartAffirmTimer, clearHardStepSmallCueTimer]);

  const totalSteps = steps.length;
  const voiceLanguage = childProfile?.communicationPreferences?.voiceLanguage === "fi-FI"
    ? "fi-FI"
    : "en-US";
  const adaptiveSupport = useMemo(
    () => buildAdaptiveStepSupport(currentStep, voiceLanguage),
    [currentStep, voiceLanguage]
  );

  useEffect(() => {
    let cancelled = false;

    if (!routine || !currentStep) {
      setIndependencePlan(null);
      setStepOverride(null);
      return () => {
        cancelled = true;
      };
    }

    const supportFadingEnabled =
      childProfile?.learningProfile?.supportFadingEnabled !== false;
    if (!supportFadingEnabled) {
      setIndependencePlan(null);
      setStepOverride(null);
      return () => {
        cancelled = true;
      };
    }

    const basePrompt = resolveProfilePromptDefault(childProfile, adaptiveSupport.promptDefault);

    Promise.all([
      buildStepIndependencePlan({
        routineId: routine.id,
        stepId: currentStep.id,
        stepTitle: currentStep.title,
        currentPromptLevel: basePrompt,
        fadeAfterIndependentSteps: childProfile?.learningProfile?.fadeAfterIndependentSteps,
        restoreSupportAfterStruggles: childProfile?.learningProfile?.restoreSupportAfterStruggles,
      }),
      loadStepSupportOverride(routine.id, currentStep.id),
    ])
      .then(([plan, override]) => {
        if (cancelled) return;
        setStepOverride(override);
        const resolvedPlan = applyOverrideToPlan(plan, override);
        setIndependencePlan(resolvedPlan);
        setPromptLevelUsed(resolvedPlan.recommendedPromptLevel);
      })
      .catch(() => {
        if (cancelled) return;
        setIndependencePlan(null);
        setStepOverride(null);
        setPromptLevelUsed(basePrompt);
      });

    return () => {
      cancelled = true;
    };
  }, [
    routine?.id,
    currentStep?.id,
    currentStep?.title,
    childProfile,
    adaptiveSupport.promptDefault,
  ]);

  useEffect(() => {
    let cancelled = false;

    if (!allRoutines.length) {
      setRememberedSkillShelf([]);
      return () => {
        cancelled = true;
      };
    }

    buildRememberedSkillShelf(allRoutines)
      .then((items) => {
        if (cancelled) return;
        setRememberedSkillShelf(items);
      })
      .catch(() => {
        if (cancelled) return;
        setRememberedSkillShelf([]);
      });

    return () => {
      cancelled = true;
    };
  }, [allRoutines, rememberedShelfVersion]);
  const profileGuidance = useMemo(
    () => buildProfileRoutineGuidance(childProfile, currentStep),
    [childProfile, currentStep]
  );
  const independenceGuidance = useMemo(
    () => buildIndependenceGuidance(independencePlan),
    [independencePlan]
  );
  const childMasteryMemory = useMemo(
    () => buildChildMasteryMemory(independencePlan, voiceLanguage),
    [independencePlan, voiceLanguage]
  );
  const rememberedSkillShelfCopy = useMemo(
    () => buildRememberedSkillShelfCopy(rememberedSkillShelf, voiceLanguage),
    [rememberedSkillShelf, voiceLanguage]
  );
  const childGeneralizationWeekSummary = useMemo(
    () => buildChildGeneralizationWeekSummary(voiceLanguage, rememberedSkillShelf),
    [voiceLanguage, rememberedSkillShelf]
  );

  const progressLabel = useMemo(() => {
    if (!totalSteps) return "Step 0 of 0";
    return `Step ${stepIndex + 1} of ${totalSteps}`;
  }, [stepIndex, totalSteps]);
  const routinePace = useMemo(() => resolveRoutinePace(childProfile), [childProfile]);
  const sensoryMode = useMemo(() => resolveSensoryMode(childProfile), [childProfile]);
  const instructionStyle = useMemo(() => resolveInstructionStyle(childProfile), [childProfile]);
  const weeklyGeneralizationVoiceLine = useMemo(
    () => buildWeeklyGeneralizationVoiceLine(voiceLanguage, sensoryMode, rememberedSkillShelf),
    [voiceLanguage, sensoryMode, rememberedSkillShelf]
  );
  const emotionalTone = useMemo(
    () => resolveEmotionalTone(currentStep, sensoryMode),
    [currentStep, sensoryMode]
  );
  const speechRate = useMemo(
    () => paceSpeechRate(routinePace, childProfile?.communicationPreferences?.preferredVoiceRate),
    [routinePace, childProfile?.communicationPreferences?.preferredVoiceRate]
  );
  const speechGapMs = useMemo(() => paceSpeechGapMs(routinePace), [routinePace]);
  const startNarrationDelayMs = useMemo(() => paceStartDelayMs(routinePace), [routinePace]);
  const praiseSpeechDelayMs = useMemo(() => pacePraiseDelayMs(routinePace), [routinePace]);
  const microPromptDelayMs = useMemo(() => paceMicroPromptDelayMs(routinePace), [routinePace]);
  const teachingActionDelayMs = useMemo(() => paceTeachingActionDelayMs(routinePace), [routinePace]);
  const teachingReminderDelay = useMemo(() => teachingReminderDelayMs(routinePace), [routinePace]);
  const waitSpeechDelayMs = useMemo(
    () =>
      waitAssistCount >= 2
        ? sensoryMode === "low_stimulation"
          ? 850
          : 520
        : waitAssistCount >= 1
          ? sensoryMode === "low_stimulation"
            ? 420
            : 240
          : 0,
    [waitAssistCount, sensoryMode]
  );

  const buildHardStepRestartLine = useCallback(() => {
    if (voiceLanguage === "fi-FI") {
      return sensoryMode === "low_stimulation"
        ? "Pidetaan tama pienenä."
        : "Voimme pitaa taman pienenä.";
    }
    return sensoryMode === "low_stimulation"
      ? "Keep this small."
      : "We can keep this small.";
  }, [voiceLanguage, sensoryMode]);

  const triggerHardStepSmallCue = useCallback(() => {
    clearHardStepSmallCueTimer();
    setShowHardStepSmallCue(true);
    hardStepSmallCueTimerRef.current = setTimeout(() => {
      setShowHardStepSmallCue(false);
    }, 1800);
  }, [clearHardStepSmallCueTimer]);

  const buildStillHereWithYouLine = useCallback((context: "school" | "care" | "dressing" | "general" = "general") => {
    if (voiceLanguage === "fi-FI") {
      if (context === "school") {
        return sensoryMode === "low_stimulation" ? "Olen tassa." : "Olen tassa koulukohdan kanssa.";
      }
      if (context === "care") {
        return sensoryMode === "low_stimulation" ? "Olen tassa." : "Olen tassa tassa hoito-osassa.";
      }
      if (context === "dressing") {
        return sensoryMode === "low_stimulation" ? "Olen tassa." : "Olen tassa pukemisosan kanssa.";
      }
      return sensoryMode === "low_stimulation"
        ? "Olen tassa."
        : "Olen yha tassa kanssasi.";
    }
    if (context === "school") {
      return sensoryMode === "low_stimulation" ? "Still here." : "Still here with this school part.";
    }
    if (context === "care") {
      return sensoryMode === "low_stimulation" ? "Still here." : "Still here with this body-care part.";
    }
    if (context === "dressing") {
      return sensoryMode === "low_stimulation" ? "Still here." : "Still here with this getting-ready part.";
    }
    return sensoryMode === "low_stimulation"
      ? "Still here."
      : "Still here with you.";
  }, [voiceLanguage, sensoryMode]);
  const pauseSupportLine = useMemo(
    () => buildPauseSupportLine(voiceLanguage, routinePace, sensoryMode),
    [voiceLanguage, routinePace, sensoryMode]
  );
  const hesitationDelayMs = useMemo(() => hesitationThresholdMs(routinePace), [routinePace]);
  const yimmaFollowLine = useMemo(
    () => getYimmaVoiceLine(MISSION_STARTUP_LANGUAGE, "follow_me"),
    []
  );
  const yimmaStartLine = useMemo(
    () => getYimmaVoiceLine(MISSION_STARTUP_LANGUAGE, "lets_start"),
    []
  );

  const stepDurationSec = useMemo(() => {
    const mins = Number(currentStep?.minutes ?? 0);
    const safeMins = clamp(Number.isFinite(mins) ? mins : 1, 1, 60);
    return Math.round(safeMins * 60 * adaptiveSupport.timerMultiplier * paceTimerMultiplier(routinePace));
  }, [currentStep?.minutes, adaptiveSupport.timerMultiplier, routinePace]);

  const stepNarration = useMemo(() => {
    if (!currentStep) return "";
    const base = buildStrongerNarration(currentStep, voiceLanguage, MISSION_STARTUP_LANGUAGE);
    if (instructionStyle === "visual_first") {
      return activeMicroAction?.say?.trim() || currentStep.tip?.trim() || `${currentStep.title}.`;
    }
    const extras = [
      adaptiveSupport.helperBody.trim(),
      profileGuidance.body.trim(),
    ].filter(Boolean);
    return extras.length ? `${base} ${extras.join(" ")}` : base;
  }, [currentStep, voiceLanguage, adaptiveSupport.helperBody, profileGuidance.body, instructionStyle, activeMicroAction?.say]);

  const mascotPose = useMemo(
    () => getMascotPose(currentStep, praiseOpen, isRunning),
    [currentStep, praiseOpen, isRunning]
  );

  const inferredObjects = useMemo(
    () => getObjectsForStep(currentStep?.title, currentStep?.tip),
    [currentStep?.title, currentStep?.tip]
  );
  const routineLooksHomework = useMemo(() => {
    const hay = `${String(routine?.name || "").toLowerCase()} ${String(currentStep?.title || "").toLowerCase()} ${String(currentStep?.tip || "").toLowerCase()}`.trim();
    return hay.includes("homework") || hay.includes("worksheet") || hay.includes("school work");
  }, [routine?.name, currentStep?.title, currentStep?.tip]);
  const visualPlan = useMemo(
    () =>
      inferRoutineVisualPlan(
        routineLooksHomework && currentStep
          ? {
              ...currentStep,
              actionId: "homework_focus",
              sceneId: "classroom",
            }
          : currentStep,
        inferredObjects
      ),
    [currentStep, inferredObjects, routineLooksHomework]
  );
  const sceneMicroActions = useMemo(
    () =>
      buildRoutineMicroActions({
        title: currentStep?.title,
        tip: currentStep?.tip,
        narration: currentStep?.narration,
        actionId: visualPlan.actionId,
        voiceLanguage,
      }),
    [currentStep?.title, currentStep?.tip, currentStep?.narration, visualPlan.actionId, voiceLanguage]
  );
  const matchedObjects = useMemo(
    () => {
      if (visualPlan.actionId === "homework_focus") {
        return HOMEWORK_OBJECT_KEYS
          .map((key) => OBJECTS[key])
          .filter(Boolean)
          .slice(0, 4);
      }

      return visualPlan.objectKeys
        .map((key) => OBJECTS[key])
        .filter(Boolean)
        .slice(0, 6);
    },
    [visualPlan]
  );
  const manualWashFlow = teachMode && visualPlan.actionId === "wash_hands";
  const manualBathroomFlow = teachMode && visualPlan.actionId === "bathroom_toilet";
  const manualBrushFlow = teachMode && visualPlan.actionId === "brush_teeth";
  const manualDressFlow = teachMode && visualPlan.actionId === "get_dressed";
  const manualReadyFlow = teachMode && visualPlan.actionId === "shoes_backpack";
  const manualHomeworkFlow = teachMode && visualPlan.actionId === "homework_focus";
  const manualGuidedFlow =
    manualWashFlow ||
    manualBathroomFlow ||
    manualBrushFlow ||
    manualDressFlow ||
    manualReadyFlow ||
    manualHomeworkFlow;
  const teachingPlan = useMemo(
    () =>
      buildMissionTeachingPlan(
        currentStep,
        matchedObjects,
        childProfile,
        visualPlan.actionId,
        activeMicroAction,
        sensoryMode,
        instructionStyle
      ),
    [currentStep, matchedObjects, childProfile, visualPlan.actionId, activeMicroAction, sensoryMode, instructionStyle]
  );
  const childTeachingPlan = useMemo(
    () => buildChildTeachingPlan(independencePlan, teachingPlan, instructionStyle),
    [independencePlan, teachingPlan, instructionStyle]
  );
  const strongSkillMode = useMemo(
    () =>
      independencePlan?.mode === "independent_ready" || independencePlan?.mode === "fade_support"
        ? independencePlan.mode
        : undefined,
    [independencePlan]
  );
  const teachingReminderLine = useMemo(
    () =>
      buildTeachingReminderLine({
        voiceLanguage,
        activeMicroAction,
        currentStep,
        actionId: visualPlan.actionId,
        profile: childProfile,
        sensoryMode,
        instructionStyle,
      }),
    [voiceLanguage, activeMicroAction, currentStep, visualPlan.actionId, childProfile, sensoryMode, instructionStyle]
  );
  const teachingReasonLine = useMemo(
    () =>
      buildTeachingReasonLine({
        voiceLanguage,
        actionId: visualPlan.actionId,
        activeMicroAction,
        whyBody: childTeachingPlan.whyBody,
        currentStep,
      }),
    [voiceLanguage, visualPlan.actionId, activeMicroAction, childTeachingPlan.whyBody, currentStep]
  );
  const companionSupportPlan = useMemo(
    () =>
      buildCompanionSupportPlan({
        stepTitle: currentStep?.title,
        stepTip: currentStep?.tip,
        actionId: visualPlan.actionId,
        microLabel: activeMicroAction?.label,
        microTeach: activeMicroAction?.teach,
        microWhy: activeMicroAction?.why,
        sensoryMode,
        voiceLanguage,
        profile: childProfile,
        memory: companionMemory,
        supportTags: currentStep?.supportTags,
        difficulty: currentStep?.difficulty,
      }),
    [
      currentStep?.title,
      currentStep?.tip,
      currentStep?.supportTags,
      currentStep?.difficulty,
      visualPlan.actionId,
      activeMicroAction?.label,
      activeMicroAction?.teach,
      activeMicroAction?.why,
      sensoryMode,
      voiceLanguage,
      childProfile,
      companionMemory,
    ]
  );
  const preferGuidedScene = teachMode;
  const effectiveScreenActive = screenActive && isFocused;
  const videoPlayer = useVideoPlayer(
    !preferGuidedScene && currentStep?.media?.kind === "video" ? { uri: currentStep.media.uri } : null,
    (player) => {
      player.loop = true;
      player.muted = true;
    }
  );
  const minimalTeachActionText = useMemo(
    () => String(activeMicroAction?.say || currentStep?.title || "").trim(),
    [activeMicroAction?.say, currentStep?.title]
  );
  const minimalTeachStepLabel = useMemo(() => {
    const phaseLabel = teachingPhaseLabel(voiceLanguage, teachingPhase);
    const microLabel = String(activeMicroAction?.label || currentStep?.title || "").trim();
    return microLabel ? `${phaseLabel}: ${microLabel}` : phaseLabel;
  }, [voiceLanguage, teachingPhase, activeMicroAction?.label, currentStep?.title]);
  const childRememberedChip = useMemo(() => {
    if (stepOverride?.mode !== "remembered_now") return "";
    if (independencePlan?.consecutiveSupported >= 1) {
      return voiceLanguage === "fi-FI" ? "Tarvitsee kertausta" : "Needs refreshing";
    }
    return voiceLanguage === "fi-FI" ? "Muistettu" : "I know this";
  }, [stepOverride?.mode, independencePlan?.consecutiveSupported, voiceLanguage]);
  const childRememberedBadge = useMemo(
    () =>
      stepOverride?.mode === "remembered_now"
        ? rememberedContextBadge(voiceLanguage, visualPlan.actionId)
        : "",
    [stepOverride?.mode, voiceLanguage, visualPlan.actionId]
  );
  const activeRememberedContext = useMemo(() => {
    if (!currentStep) return undefined;
    const matched = rememberedSkillShelf.find(
      (item) => item.routineId === routine?.id && item.stepId === currentStep.id
    );
    return matched?.rememberedContext;
  }, [rememberedSkillShelf, routine?.id, currentStep]);
  const activeRememberedRecently = useMemo(() => {
    if (!currentStep) return false;
    const matched = rememberedSkillShelf.find(
      (item) => item.routineId === routine?.id && item.stepId === currentStep.id
    );
    return Boolean(matched?.generalizedRecently);
  }, [rememberedSkillShelf, routine?.id, currentStep]);
  const activeRememberedItem = useMemo(() => {
    if (!currentStep) return null;
    return (
      rememberedSkillShelf.find(
        (item) => item.routineId === routine?.id && item.stepId === currentStep.id
      ) ?? null
    );
  }, [rememberedSkillShelf, routine?.id, currentStep]);
  const activeRememberedSeed = useMemo(
    () =>
      activeRememberedItem
        ? `${activeRememberedItem.id}:${activeRememberedItem.lastPracticedAt}:${independencePlan?.totalAttempts || 0}`
        : `${routine?.id || "routine"}:${currentStep?.id || "step"}:${independencePlan?.totalAttempts || 0}`,
    [activeRememberedItem, independencePlan?.totalAttempts, routine?.id, currentStep?.id]
  );
  const childRememberedContextLine = useMemo(
    () =>
      stepOverride?.mode === "remembered_now"
        ? buildChildRememberedContextLine(
            voiceLanguage,
            activeRememberedContext,
            activeRememberedRecently,
            activeRememberedSeed,
            sensoryMode
          )
        : "",
    [
      stepOverride?.mode,
      voiceLanguage,
      activeRememberedContext,
      activeRememberedRecently,
      activeRememberedSeed,
    ]
  );
  const [supportPlaceRepeatCount, setSupportPlaceRepeatCount] = useState(0);
  const childGeneralizationNudgeLine = useMemo(
    () =>
      stepOverride?.mode === "remembered_now"
        ? buildChildGeneralizationNudgeLine(
            voiceLanguage,
            activeRememberedContext,
            visualPlan.actionId,
            stepOverride?.observedSchoolExamples,
            stepOverride?.observedCommunityExamples,
            stepOverride?.generalizationOutcome,
            supportPlaceRepeatCount,
            activeRememberedSeed,
            sensoryMode
          )
        : "",
    [
      stepOverride?.mode,
      stepOverride?.observedSchoolExamples,
      stepOverride?.observedCommunityExamples,
      stepOverride?.generalizationOutcome,
      supportPlaceRepeatCount,
      voiceLanguage,
      activeRememberedContext,
      visualPlan.actionId,
      activeRememberedSeed,
      sensoryMode,
    ]
  );
  const currentObservedPlaces = useMemo(
    () => [
      ...(Array.isArray(stepOverride?.observedSchoolExamples) ? stepOverride.observedSchoolExamples : []),
      ...(Array.isArray(stepOverride?.observedCommunityExamples) ? stepOverride.observedCommunityExamples : []),
    ],
    [stepOverride?.observedSchoolExamples, stepOverride?.observedCommunityExamples]
  );
  const currentGeneralizationPlace = useMemo(
    () => currentObservedPlaces[0] || "",
    [currentObservedPlaces]
  );
  const coachingCues = useMemo(
    () =>
      buildRoutineCoachingCues({
        actionId: visualPlan.actionId,
        totalSec: stepDurationSec,
        stepTitle: currentStep?.title || "this step",
      }),
    [visualPlan.actionId, stepDurationSec, currentStep?.title]
  );
  const resolvedManualMicroIndex = useMemo(() => {
    const activeId = String(activeMicroAction?.id || "").trim();
    if (activeId) {
      const foundIndex = sceneMicroActions.findIndex((item) => item.id === activeId);
      if (foundIndex >= 0) return foundIndex;
    }
    return clamp(manualMicroIndex, 0, Math.max(0, sceneMicroActions.length - 1));
  }, [activeMicroAction?.id, manualMicroIndex, sceneMicroActions]);
  const hasNextManualMicroStep = manualGuidedFlow && resolvedManualMicroIndex < Math.max(0, sceneMicroActions.length - 1);

  const speak = useCallback(
    async (text: string, overrides?: { rate?: number }) => {
      if (!voiceOn) return;
      if (!effectiveScreenActive) return;
      const t = String(text || "").trim();
      if (!t) return;

      const now = Date.now();
      const sinceLastSpeech = now - lastSpeechStartedAtRef.current;
      if (sinceLastSpeech < speechGapMs) {
        await new Promise((resolve) =>
          setTimeout(resolve, speechGapMs - sinceLastSpeech)
        );
      }

      await initAudioOnce();
      lastSpeechStartedAtRef.current = Date.now();
      await busSpeak(t, {
        rate: typeof overrides?.rate === "number" ? overrides.rate : speechRate,
        pitch: 0.98,
        language: voiceLanguage,
      });
    },
    [voiceOn, effectiveScreenActive, voiceLanguage, speechGapMs, speechRate]
  );

  useEffect(() => {
    clearMasteryVoiceTimer();

    if (!voiceOn) return;
    if (!effectiveScreenActive) return;
    if (!teachMode) return;
    if (!currentStep || !independencePlan) return;
    if (praiseOpen) return;
    if (isRunning) return;
    if (teachingPhase !== "learn") return;

    const masteryLine = buildMasteryVoiceLine(independencePlan, voiceLanguage, sensoryMode);
    if (!masteryLine) return;

    const stepKey = `${routine?.id || "routine"}::${currentStep.id}`;
    const nextMode = independencePlan.mode;

    masteryVoiceTimerRef.current = setTimeout(async () => {
      try {
        const raw = await AsyncStorage.getItem(MASTERY_VOICE_MEMORY_KEY);
        const parsed =
          raw && typeof raw === "string"
            ? (JSON.parse(raw) as Record<string, string>)
            : {};
        if (parsed[stepKey] === nextMode) return;
        await speak(masteryLine);
        parsed[stepKey] = nextMode;
        await AsyncStorage.setItem(MASTERY_VOICE_MEMORY_KEY, JSON.stringify(parsed));
      } catch {}
    }, startNarrationDelayMs + 2200);

    return () => clearMasteryVoiceTimer();
  }, [
    voiceOn,
    effectiveScreenActive,
    teachMode,
    currentStep,
    independencePlan,
    praiseOpen,
    isRunning,
    teachingPhase,
    voiceLanguage,
    sensoryMode,
    routine?.id,
    speak,
    startNarrationDelayMs,
    clearMasteryVoiceTimer,
  ]);

  const stop = useCallback(async () => {
    try {
      await stopSpeech();
    } catch {}
  }, []);
  const stopAllMedia = useCallback(async () => {
    try {
      await stopSpeech();
    } catch {}
    try {
      await stopMusic();
    } catch {}
    try {
      if (videoPlayer) {
        videoPlayer.pause();
        videoPlayer.currentTime = 0;
      }
    } catch {}
  }, [videoPlayer]);

  useEffect(() => {
    if (!videoPlayer) return;
    if (!preferGuidedScene && currentStep?.media?.kind === "video" && !praiseOpen && effectiveScreenActive) {
      videoPlayer.play();
      return;
    }
    videoPlayer.pause();
  }, [videoPlayer, preferGuidedScene, currentStep?.media?.kind, praiseOpen, effectiveScreenActive]);

  const clearTick = useCallback(() => {
    if (tickRef.current) clearInterval(tickRef.current);
    tickRef.current = null;
  }, []);

  const clearFallbackSpeechTimer = useCallback(() => {
    if (fallbackSpeechTimerRef.current) {
      clearTimeout(fallbackSpeechTimerRef.current);
      fallbackSpeechTimerRef.current = null;
    }
  }, []);

  const clearMicroActionCoachingTimer = useCallback(() => {
    if (microActionCoachingTimerRef.current) {
      clearTimeout(microActionCoachingTimerRef.current);
      microActionCoachingTimerRef.current = null;
    }
  }, []);
  const deactivateRoutineScreen = useCallback(() => {
    setScreenActive(false);
    setIsRunning(false);
    setPauseSupportVisible(false);
    setHesitationSupportVisible(false);
    setPraiseOpen(false);
  }, []);

  const clearHesitationTimer = useCallback(() => {
    if (hesitationTimerRef.current) {
      clearTimeout(hesitationTimerRef.current);
      hesitationTimerRef.current = null;
    }
  }, []);

  const clearTeachingReminderTimer = useCallback(() => {
    if (teachingReminderTimerRef.current) {
      clearTimeout(teachingReminderTimerRef.current);
      teachingReminderTimerRef.current = null;
    }
  }, []);
  const clearLearnNarrationTimer = useCallback(() => {
    if (learnNarrationTimerRef.current) {
      clearTimeout(learnNarrationTimerRef.current);
      learnNarrationTimerRef.current = null;
    }
  }, []);
  const clearMasteryVoiceTimer = useCallback(() => {
    if (masteryVoiceTimerRef.current) {
      clearTimeout(masteryVoiceTimerRef.current);
      masteryVoiceTimerRef.current = null;
    }
  }, []);

  const resetSpeechTracking = useCallback(() => {
    setActiveMicroAction(null);
    setHesitationSupportVisible(false);
    setHesitationLine("");
    lastSpokenMicroActionIdRef.current = "";
    spokenCoachingCueIdsRef.current = new Set();
    lastMicroActionCoachingIdRef.current = "";
    lastHesitationCueIdRef.current = "";
    teachingReminderCountRef.current = 0;
    activeMicroActionStartedAtRef.current = Date.now();
    clearFallbackSpeechTimer();
    clearMicroActionCoachingTimer();
    clearHesitationTimer();
    clearTeachingReminderTimer();
    clearLearnNarrationTimer();
    clearMasteryVoiceTimer();
  }, [clearFallbackSpeechTimer, clearMicroActionCoachingTimer, clearHesitationTimer, clearTeachingReminderTimer, clearLearnNarrationTimer, clearMasteryVoiceTimer]);

  const resetToStep = useCallback(
    async (idx: number) => {
      completedThisStepRef.current = false;
      clearTick();
      resetSpeechTracking();
      setStepIndex(idx);
      setIsRunning(false);
      setTeachingPhase("learn");
      setManualMicroIndex(0);
      setPauseSupportVisible(false);
      setPraiseOpen(false);
      setRemainingSec(0);
      setSceneRunKey((value) => value + 1);
      await stop();
    },
    [clearTick, resetSpeechTracking, stop]
  );

  useFocusEffect(
    useCallback(() => {
      let alive = true;
      setScreenActive(true);

      (async () => {
        await initAudioOnce();

        setLoading(true);
        try {
          const [all, profile] = await Promise.all([
            loadRoutines(),
            loadSharedChildProfile(),
          ]);
          const memory = await loadCompanionMemory(profile.id);
          const found = all.find((r) => r.id === routineId) ?? null;
          if (!alive) return;

          setAllRoutines(all);
          setChildProfile(profile);
          setCompanionMemory(memory);
          setRoutine(found);

          const initialIndex = found?.steps?.length
            ? resolveInitialStepIndex(found.steps, startStepId, startStepIndexRaw)
            : 0;

          setStepIndex(initialIndex);
          setIsRunning(false);
          setTeachingPhase("learn");
          setManualMicroIndex(0);
          setPauseSupportVisible(false);
          setPraiseOpen(false);
          completedThisStepRef.current = false;
          resetSpeechTracking();
          setSceneRunKey(0);
        } finally {
          if (alive) setLoading(false);
        }
      })();

      return () => {
        alive = false;
        deactivateRoutineScreen();
        clearTick();
        clearFallbackSpeechTimer();
        clearMicroActionCoachingTimer();
        clearHesitationTimer();
        clearTeachingReminderTimer();
        clearLearnNarrationTimer();
        clearMasteryVoiceTimer();
        stopAllMedia().catch(() => {});
      };
    }, [
      routineId,
      startStepId,
      startStepIndexRaw,
      clearTick,
      clearFallbackSpeechTimer,
      clearMicroActionCoachingTimer,
      clearHesitationTimer,
      clearTeachingReminderTimer,
      clearLearnNarrationTimer,
      clearMasteryVoiceTimer,
      resetSpeechTracking,
      deactivateRoutineScreen,
      stopAllMedia,
    ])
  );

  useEffect(() => {
    if (isFocused) {
      setScreenActive(true);
      return;
    }

    deactivateRoutineScreen();
    clearTick();
    clearFallbackSpeechTimer();
    clearMicroActionCoachingTimer();
    clearHesitationTimer();
    clearTeachingReminderTimer();
    clearLearnNarrationTimer();
    clearMasteryVoiceTimer();
    stopAllMedia().catch(() => {});
  }, [
    isFocused,
    deactivateRoutineScreen,
    clearTick,
    clearFallbackSpeechTimer,
    clearMicroActionCoachingTimer,
    clearHesitationTimer,
    clearTeachingReminderTimer,
    clearLearnNarrationTimer,
    clearMasteryVoiceTimer,
    stopAllMedia,
  ]);

  useEffect(() => {
    if (!currentStep) return;

    setRemainingSec(stepDurationSec);
    completedThisStepRef.current = false;
    setTeachingPhase("learn");
    setManualMicroIndex(0);
    setIndependencePlan(null);
    setPromptLevelUsed(resolveProfilePromptDefault(childProfile, adaptiveSupport.promptDefault));
    setSupportNoteTags([]);
    setPauseSupportVisible(false);
    resetSpeechTracking();
    setSceneRunKey((value) => value + 1);
  }, [
    currentStep?.id,
    stepDurationSec,
    resetSpeechTracking,
    adaptiveSupport.promptDefault,
    childProfile,
  ]);

  useEffect(() => {
    if (!independencePlan) return;
    setPromptLevelUsed(independencePlan.recommendedPromptLevel);
  }, [independencePlan]);

  useEffect(() => {
    clearTick();

    if (!isRunning || praiseOpen || !currentStep) {
      return;
    }

    if (teachMode) {
      return;
    }

    tickRef.current = setInterval(() => {
      setRemainingSec((prev) => {
        const next = prev - 1;

        if (next <= 0) {
          clearTick();
          clearFallbackSpeechTimer();

          if (!completedThisStepRef.current) {
            completedThisStepRef.current = true;
            setIsRunning(false);

            const stepNow = currentStepRef.current;
            const praise =
              String(stepNow?.celebrationLine || "").trim() ||
              pickPraise(stepNow, voiceLanguage, emotionalTone);
            const impact = pickImpact(
              String(stepNow?.title || "").trim(),
              stepNow?.whyItMatters,
              emotionalTone
            );

            setPraiseLine(praise);
            setImpactLine(impact);
            setPraiseOpen(true);

            setTimeout(() => {
              speak(`${praise} ${impact}`);
            }, praiseSpeechDelayMs);
          }

          return 0;
        }

        return next;
      });
    }, 1000);

    return () => {
      clearTick();
    };
  }, [isRunning, praiseOpen, currentStep, teachMode, clearTick, clearFallbackSpeechTimer, speak, praiseSpeechDelayMs, emotionalTone, voiceLanguage]);

  useEffect(() => {
    return () => {
      deactivateRoutineScreen();
      clearTick();
      clearFallbackSpeechTimer();
      clearMicroActionCoachingTimer();
      clearHesitationTimer();
      clearTeachingReminderTimer();
      clearLearnNarrationTimer();
      stopAllMedia().catch(() => {});
    };
  }, [deactivateRoutineScreen, clearTick, clearFallbackSpeechTimer, clearMicroActionCoachingTimer, clearHesitationTimer, clearTeachingReminderTimer, clearLearnNarrationTimer, stopAllMedia]);

  const handleActiveMicroActionChange = useCallback(
    async (payload: RoutineSceneActiveMicroAction | null) => {
      setActiveMicroAction(payload);

      if (teachMode) {
        activeMicroActionStartedAtRef.current = Date.now();
        setHesitationSupportVisible(false);
        setHesitationLine("");
        return;
      }

      if (!isRunning) return;
      if (praiseOpen) return;
      if (!payload?.id) return;

      activeMicroActionStartedAtRef.current = Date.now();
      setHesitationSupportVisible(false);
      setHesitationLine("");

      if (lastSpokenMicroActionIdRef.current === payload.id) return;

    clearFallbackSpeechTimer();
    clearMicroActionCoachingTimer();
    clearHesitationTimer();
    clearTeachingReminderTimer();
    lastSpokenMicroActionIdRef.current = payload.id;
      await new Promise((resolve) => setTimeout(resolve, teachMode ? teachingActionDelayMs : microPromptDelayMs));
      await speak(
        teachMode
          ? buildTeachingDoLine({
              voiceLanguage,
              instructionStyle,
              activeMicroAction: payload,
              currentStep,
              actionId: visualPlan.actionId,
              profile: childProfile,
              sensoryMode,
            })
          : instructionStyle === "visual_first"
            ? `${yimmaFollowLine} ${payload.objectLabel}. ${payload.say}`
            : payload.say
      );

      if (teachMode) return;

      const coachingLine = getMicroActionCoachingLine({
        actionId: visualPlan.actionId,
        microActionId: payload.id,
        objectLabel: payload.objectLabel,
      });

      if (!coachingLine) return;
      if (instructionStyle === "visual_first") return;
      if (lastMicroActionCoachingIdRef.current === payload.id) return;

      microActionCoachingTimerRef.current = setTimeout(() => {
        if (!isRunning) return;
        if (praiseOpen) return;
        if (!voiceOn) return;

        lastMicroActionCoachingIdRef.current = payload.id;
        speak(coachingLine);
      }, Math.max(
        teachMode
          ? routinePace === "extra_gentle"
            ? 3200
            : routinePace === "steady"
              ? 2600
              : 2200
          : routinePace === "extra_gentle"
            ? 2400
            : routinePace === "steady"
              ? 1900
              : 1700,
        Math.min(
          teachMode
            ? routinePace === "extra_gentle"
              ? 6200
              : routinePace === "steady"
                ? 5200
                : 4400
            : routinePace === "extra_gentle"
              ? 4600
              : routinePace === "steady"
                ? 3900
                : 3400,
          Math.floor(
            payload.durationMs *
              (teachMode
                ? routinePace === "extra_gentle"
                  ? 0.82
                  : routinePace === "steady"
                    ? 0.78
                    : 0.74
                : routinePace === "extra_gentle"
                  ? 0.72
                  : routinePace === "steady"
                    ? 0.67
                    : 0.62)
          )
        )
      ));
    },
    [
      isRunning,
      praiseOpen,
      voiceOn,
      teachMode,
      teachingPhase,
      voiceLanguage,
      routinePace,
      microPromptDelayMs,
      teachingActionDelayMs,
      instructionStyle,
      currentStep,
      childProfile,
      sensoryMode,
      visualPlan.actionId,
      clearFallbackSpeechTimer,
      clearMicroActionCoachingTimer,
      clearHesitationTimer,
      clearTeachingReminderTimer,
      speak,
      yimmaFollowLine,
    ]
  );

  const onStartPause = async () => {
    if (!currentStep) return;
    if (praiseOpen) return;

    if (isRunning) {
      setIsRunning(false);
      setPauseSupportVisible(true);
      setHesitationSupportVisible(false);
      clearFallbackSpeechTimer();
      clearMicroActionCoachingTimer();
      clearHesitationTimer();
      clearTeachingReminderTimer();
      clearLearnNarrationTimer();
      await stopMusic().catch(() => {});
      await stop();
      return;
    }

    if (currentStep.difficulty === "too_hard") {
      setHardStepRevealStage(2);
      if (!hardStepStartedRef.current) {
        hardStepStartedRef.current = true;
        clearHardStepStartAffirmTimer();
        setShowHardStepStartAffirm(true);
        hardStepStartAffirmTimerRef.current = setTimeout(() => {
          setShowHardStepStartAffirm(false);
        }, sensoryMode === "low_stimulation" ? 1400 : 1600);
      }
    }

    clearMotionDemoFocusTimer();
    setMotionDemoFocus(false);
    setChildAssistMode("none");
    setTeachingPhase("do");
    setIsRunning(true);
    setPauseSupportVisible(false);
    setHesitationSupportVisible(false);
    lastSpokenMicroActionIdRef.current = "";
    spokenCoachingCueIdsRef.current = new Set();
    lastMicroActionCoachingIdRef.current = "";
    lastHesitationCueIdRef.current = "";
    teachingReminderCountRef.current = 0;
    repeatedWaitCountRef.current = 0;
    setWaitAssistCount(0);

    clearFallbackSpeechTimer();
    clearMicroActionCoachingTimer();
    clearHesitationTimer();
    clearTeachingReminderTimer();
    clearLearnNarrationTimer();
    activeMicroActionStartedAtRef.current = Date.now();
    fadeMusicTo(sensoryMode === "low_stimulation" ? 0.05 : 0.1, 260).catch(() => {});
    await stop();

    if (activeMicroAction?.say) {
      lastSpokenMicroActionIdRef.current = activeMicroAction.id;
      await new Promise((resolve) =>
        setTimeout(
          resolve,
          (teachMode ? teachingActionDelayMs + TEACH_STEP_QUIET_GAP_MS : microPromptDelayMs) + waitSpeechDelayMs
        )
      );
      await speak(
        teachMode
          ? buildTeachingDoLine({
              voiceLanguage,
              instructionStyle,
              activeMicroAction,
              currentStep,
              actionId: visualPlan.actionId,
              profile: childProfile,
              sensoryMode,
            })
          : instructionStyle === "visual_first"
            ? `${yimmaFollowLine} ${activeMicroAction.objectLabel}. ${activeMicroAction.say}`
            : `${yimmaFollowLine} ${activeMicroAction.say}`
      );
      return;
    }

    fallbackSpeechTimerRef.current = setTimeout(() => {
      speak(`${yimmaFollowLine} ${stepNarration || `${yimmaStartLine} ${currentStep.title}.`}`);
    }, startNarrationDelayMs + waitSpeechDelayMs);
  };

  const onShowMeAgain = async () => {
    if (!currentStep) return;
    if (currentStep.difficulty === "too_hard") {
      setHardStepRevealStage((value) => (value < 2 ? 2 : value));
      hardStepRestartCountRef.current += 1;
    }
    clearMotionDemoFocusTimer();
    setMotionDemoFocus(false);
    setChildAssistMode("replay");
    clearTick();
    clearFallbackSpeechTimer();
    clearMicroActionCoachingTimer();
    clearHesitationTimer();
    clearTeachingReminderTimer();
    clearLearnNarrationTimer();
    await stopMusic().catch(() => {});
    await stop();
    setIsRunning(false);
    setTeachingPhase("learn");
    setManualMicroIndex(resolvedManualMicroIndex);
    setPauseSupportVisible(false);
    setHesitationSupportVisible(false);
    lastSpokenMicroActionIdRef.current = "";
    spokenCoachingCueIdsRef.current = new Set();
    lastMicroActionCoachingIdRef.current = "";
    lastHesitationCueIdRef.current = "";
    teachingReminderCountRef.current = 0;
    repeatedWaitCountRef.current = 0;
    setWaitAssistCount(0);
    activeMicroActionStartedAtRef.current = Date.now();
    setSceneRunKey((value) => value + 1);
    await new Promise((resolve) => setTimeout(resolve, 450));
    const replayCurrentMicro = !!activeMicroAction?.id;
    const fullLine = replayCurrentMicro
      ? buildTeachingDoLine({
          voiceLanguage,
          instructionStyle,
          activeMicroAction,
          currentStep,
          actionId: visualPlan.actionId,
          profile: childProfile,
          sensoryMode,
        })
      : [
          stepOverride?.mode === "remembered_now"
            ? buildRememberedIntroLine(voiceLanguage, sensoryMode, visualPlan.actionId)
            : "",
          childGeneralizationNudgeLine,
          buildTeachingLearnLine(
            currentStep,
            voiceLanguage,
            instructionStyle,
            activeMicroAction,
            childTeachingPlan.doBody,
            childTeachingPlan.whyBody,
            visualPlan.actionId,
            childProfile,
            sensoryMode
          ),
        ]
          .filter(Boolean)
          .join(" ")
          .trim();
    if (fullLine) {
      const hardStepContext = inferHardStepSupportContext(visualPlan.actionId, currentStep.title);
      const restartSoftLine =
        currentStep.difficulty === "too_hard" && hardStepRestartCountRef.current >= 2
          ? buildHardStepRestartLine()
          : "";
      if (restartSoftLine) {
        triggerHardStepSmallCue();
      }
      const stillHereLine =
        currentStep.difficulty === "too_hard" &&
        hardStepRestartCountRef.current >= 3 &&
        !hardStepStillHereSpokenRef.current
          ? buildStillHereWithYouLine(hardStepContext)
          : "";
      if (stillHereLine) {
        hardStepStillHereSpokenRef.current = true;
      }
      const repeatedHardRate =
        currentStep.difficulty === "too_hard" && hardStepRestartCountRef.current >= 2
          ? Math.max(0.58, speechRate - (sensoryMode === "low_stimulation" ? 0.08 : 0.05))
          : undefined;
      await speak(
        [fullLine, restartSoftLine, stillHereLine].filter(Boolean).join(" ").trim(),
        repeatedHardRate ? { rate: repeatedHardRate } : undefined
      );
    }
  };

  const recordCompanionEvent = useCallback(
    async (signals: {
      confusingSituation?: string;
      helpfulSupport?: string;
      selfAdvocacyMethod?: string;
    }) => {
      if (!childProfile?.id) return;
      const next = await recordCompanionSignals(childProfile.id, signals);
      setCompanionMemory(next);
    },
    [childProfile?.id]
  );

  const onHelpMeStart = async () => {
    if (!currentStep) return;
    if (currentStep.difficulty === "too_hard") {
      setHardStepRevealStage((value) => (value < 1 ? 1 : value));
    }
    clearMotionDemoFocusTimer();
    setMotionDemoFocus(false);
    setChildAssistMode("help_start");
    repeatedWaitCountRef.current = 0;
    setWaitAssistCount(0);
    const line = buildChildAgencyLine({
      kind: "help_start",
      voiceLanguage,
      activeMicroAction,
      currentStep,
      doBody: childTeachingPlan.doBody,
    });
    clearHesitationTimer();
    clearTeachingReminderTimer();
    clearLearnNarrationTimer();
    await stop();
    setHesitationLine(line);
    setHesitationSupportVisible(true);
    setPauseSupportVisible(false);
    const beginHereLine =
      showSteadyNowCue && !steadyLandingBeginLineSpokenRef.current
        ? voiceLanguage === "fi-FI"
          ? sensoryMode === "low_stimulation"
            ? "Aloita tassa."
            : "Voimme aloittaa tassa."
          : sensoryMode === "low_stimulation"
            ? "Begin here."
            : "We can begin here."
        : "";
    if (beginHereLine) {
      steadyLandingBeginLineSpokenRef.current = true;
    }
    recordCompanionEvent({
      confusingSituation: companionSupportPlan.contextTag,
      helpfulSupport: "help_me_start",
      selfAdvocacyMethod: "ask_for_start_help",
    }).catch(() => {});
    await speak(
      [beginHereLine, companionSupportPlan.selfAdvocacyLine, line]
        .filter(Boolean)
        .join(" ")
    );
  };

  const onWaitHere = async () => {
    if (currentStep?.difficulty === "too_hard") {
      setHardStepRevealStage((value) => (value < 1 ? 1 : value));
    }
    clearMotionDemoFocusTimer();
    setMotionDemoFocus(false);
    setChildAssistMode("wait");
    repeatedWaitCountRef.current += 1;
    setWaitAssistCount(repeatedWaitCountRef.current);
    clearTick();
    clearFallbackSpeechTimer();
    clearMicroActionCoachingTimer();
    clearHesitationTimer();
    clearTeachingReminderTimer();
    clearLearnNarrationTimer();
    await fadeMusicTo(sensoryMode === "low_stimulation" ? 0.015 : 0.03, 420).catch(() => {});
    await stop();
    setIsRunning(false);
    setPauseSupportVisible(true);
    setHesitationSupportVisible(false);
    const line = buildChildAgencyLine({
      kind: "wait",
      voiceLanguage,
      activeMicroAction,
      currentStep,
      doBody: childTeachingPlan.doBody,
    });
    const reassuranceLine =
      repeatedWaitCountRef.current >= 2
        ? buildWaitReassuranceLine(voiceLanguage, sensoryMode)
        : "";
    const steadyAfterHandoffLine =
      showSteadyNowCue && !postHandoffSteadyLineSpokenRef.current
        ? voiceLanguage === "fi-FI"
          ? sensoryMode === "low_stimulation"
            ? "Pysytaan tassa tasaisena."
            : "Voimme pysya tassa tasaisena."
          : sensoryMode === "low_stimulation"
            ? "Stay steady here."
            : "We can stay steady here."
        : "";
    if (steadyAfterHandoffLine) {
      postHandoffSteadyLineSpokenRef.current = true;
    }
    recordCompanionEvent({
      confusingSituation: companionSupportPlan.mode,
      helpfulSupport: "wait",
      selfAdvocacyMethod: "ask_for_time",
    }).catch(() => {});
    await speak(
      [line, reassuranceLine, steadyAfterHandoffLine, companionSupportPlan.recoveryLine]
        .filter(Boolean)
        .join(" ")
    );
  };

  const onShowMeWithMotion = async () => {
    if (!currentStep) return;
    if (currentStep.difficulty === "too_hard") {
      setHardStepRevealStage((value) => (value < 2 ? 2 : value));
    }
    clearHesitationTimer();
    clearTeachingReminderTimer();
    clearLearnNarrationTimer();
    setPauseSupportVisible(false);
    setHesitationSupportVisible(false);
    setChildAssistMode("none");
    clearMotionDemoFocusTimer();
    setMotionDemoFocus(true);
    await stop();
    initAudioOnce()
      .then(() =>
        playEffectAsset(pickShowMeCue({
          actionId: visualPlan.actionId,
          objectKey: activeMicroAction?.objectKey,
        }), {
          volume: sensoryMode === "low_stimulation" ? 0.08 : 0.14,
        })
      )
      .catch(() => {});
    setMotionDemoTick((value) => value + 1);
    recordCompanionEvent({
      confusingSituation: companionSupportPlan.contextTag,
      helpfulSupport: "show_me",
      selfAdvocacyMethod: "ask_for_model",
    }).catch(() => {});
    motionDemoFocusTimerRef.current = setTimeout(() => {
      setMotionDemoFocus(false);
    }, 900);
  };

  const onResetStep = async () => {
    if (!currentStep) return;
    if (currentStep.difficulty === "too_hard") {
      hardStepRestartCountRef.current += 1;
    }
    clearMotionDemoFocusTimer();
    clearHardStepStartAffirmTimer();
    clearTick();
    clearFallbackSpeechTimer();
    clearMicroActionCoachingTimer();
    clearHesitationTimer();
    clearTeachingReminderTimer();
    clearLearnNarrationTimer();
    await stopMusic().catch(() => {});
    await stop();
    setIsRunning(false);
    setTeachingPhase("learn");
    setManualMicroIndex(0);
    setPauseSupportVisible(false);
    setHesitationSupportVisible(false);
    setPraiseOpen(false);
    setChildAssistMode("none");
    setMotionDemoFocus(false);
    setHardStepRevealStage(0);
    setShowHardStepStartAffirm(false);
    setShowHardStepSmallCue(false);
    hardStepStartedRef.current = false;
    repeatedWaitCountRef.current = 0;
    setWaitAssistCount(0);
    completedThisStepRef.current = false;
    setRemainingSec(stepDurationSec);
    setActiveMicroAction(null);
    lastSpokenMicroActionIdRef.current = "";
    spokenCoachingCueIdsRef.current = new Set();
    lastMicroActionCoachingIdRef.current = "";
    teachingReminderCountRef.current = 0;
    setSceneRunKey((value) => value + 1);
    if (currentStep.difficulty === "too_hard" && hardStepRestartCountRef.current >= 2) {
      const hardStepContext = inferHardStepSupportContext(visualPlan.actionId, currentStep.title);
      triggerHardStepSmallCue();
      const parts = [buildHardStepRestartLine()];
      if (hardStepRestartCountRef.current >= 3 && !hardStepStillHereSpokenRef.current) {
        parts.push(buildStillHereWithYouLine(hardStepContext));
        hardStepStillHereSpokenRef.current = true;
      }
      await speak(parts.join(" "), {
        rate: Math.max(0.58, speechRate - (sensoryMode === "low_stimulation" ? 0.08 : 0.05)),
      });
    }
  };

  useEffect(() => {
    if (!isRunning) return;
    if (praiseOpen) return;
    if (!voiceOn) return;
    if (teachMode) return;
    if (instructionStyle === "visual_first") return;
    if (!coachingCues.length) return;

    const elapsedSec = Math.max(0, stepDurationSec - remainingSec);
    const nextCue = coachingCues.find(
      (cue) => elapsedSec >= cue.atSec && !spokenCoachingCueIdsRef.current.has(cue.id)
    );

    if (!nextCue) return;

    spokenCoachingCueIdsRef.current.add(nextCue.id);
    speak(nextCue.text);
  }, [
    isRunning,
    praiseOpen,
    voiceOn,
    coachingCues,
    stepDurationSec,
    remainingSec,
    speak,
    instructionStyle,
    teachMode,
  ]);

  useEffect(() => {
    clearHesitationTimer();
    if (!isRunning) return;
    if (praiseOpen) return;
    if (!voiceOn) return;
    if (!activeMicroAction?.id) return;

    hesitationTimerRef.current = setTimeout(() => {
      if (!isRunning) return;
      if (praiseOpen) return;

      const cueKey = `${currentStep?.id || "step"}:${activeMicroAction.id}`;
      if (lastHesitationCueIdRef.current === cueKey) return;

      const line = buildHesitationLine({
        voiceLanguage,
        tone: emotionalTone,
        activeMicroAction,
        instructionStyle,
        currentStep,
        actionId: visualPlan.actionId,
        profile: childProfile,
        sensoryMode,
      });

      lastHesitationCueIdRef.current = cueKey;
      setHesitationLine(line);
      setHesitationSupportVisible(true);
      speak(line);
    }, hesitationDelayMs);

    return () => clearHesitationTimer();
  }, [
    isRunning,
    praiseOpen,
    voiceOn,
    activeMicroAction,
    currentStep?.id,
    voiceLanguage,
    emotionalTone,
    instructionStyle,
    childProfile,
    sensoryMode,
    visualPlan.actionId,
    hesitationDelayMs,
    clearHesitationTimer,
    speak,
  ]);

  useEffect(() => {
    if (!teachMode) return;
    if (!currentStep) return;
    if (praiseOpen) return;
    if (isRunning) return;
    if (teachingPhase !== "learn") return;

    const cueKey = `${currentStep.id}:${teachingPhase}:${instructionStyle}:${voiceLanguage}:${activeMicroAction?.id || manualMicroIndex}`;
    if (lastLearnCueRef.current === cueKey) return;
    lastLearnCueRef.current = cueKey;

    const line = buildTeachingLearnLine(
      currentStep,
      voiceLanguage,
      instructionStyle,
      activeMicroAction,
      childTeachingPlan.doBody,
      childTeachingPlan.whyBody,
      visualPlan.actionId,
      childProfile,
      sensoryMode
    );

    const introLine =
      stepOverride?.mode === "remembered_now"
        ? buildRememberedIntroLine(voiceLanguage, sensoryMode, visualPlan.actionId)
        : "";
    const companionIntroLine =
      companionSupportPlan.mode === "school_confusion" ||
      companionSupportPlan.mode === "change_of_plan" ||
      companionSupportPlan.mode === "overwhelm"
        ? companionSupportPlan.translationLine
        : companionSupportPlan.reassuranceLine;
    const fullLine = [
      introLine,
      companionIntroLine,
      companionSupportPlan.memoryLine,
      childGeneralizationNudgeLine,
      line,
    ]
      .filter(Boolean)
      .join(" ")
      .trim();

    if (!fullLine) return;

    clearLearnNarrationTimer();
    learnNarrationTimerRef.current = setTimeout(() => {
      speak(fullLine);
    }, startNarrationDelayMs);

    return () => clearLearnNarrationTimer();
  }, [
    teachMode,
    currentStep,
    praiseOpen,
    isRunning,
    teachingPhase,
    instructionStyle,
    voiceLanguage,
    activeMicroAction,
    manualMicroIndex,
    childTeachingPlan.doBody,
    childTeachingPlan.whyBody,
    childProfile,
    stepOverride?.mode,
    sensoryMode,
    visualPlan.actionId,
    companionSupportPlan.mode,
    companionSupportPlan.translationLine,
    companionSupportPlan.reassuranceLine,
    companionSupportPlan.memoryLine,
    childGeneralizationNudgeLine,
    speak,
    startNarrationDelayMs,
    clearLearnNarrationTimer,
  ]);

  useEffect(() => {
    clearTeachingReminderTimer();

    if (!teachMode) return;
    if (!currentStep) return;
    if (!voiceOn) return;
    if (praiseOpen) return;
    if (isRunning) return;
    if (teachingPhase !== "learn") return;
    if (!teachingReminderLine) return;

    let cancelled = false;

    const queueReminder = () => {
      teachingReminderTimerRef.current = setTimeout(async () => {
        if (cancelled) return;
        if (isRunning || praiseOpen || teachingPhase !== "learn") return;
        const reminderCount = teachingReminderCountRef.current;
        const nextLine =
          reminderCount % 2 === 1 && teachingReasonLine
            ? teachingReasonLine
            : teachingReminderLine;
        teachingReminderCountRef.current = reminderCount + 1;
        await speak(nextLine);
        if (!cancelled) queueReminder();
      }, teachingReminderDelay);
    };

    queueReminder();

    return () => {
      cancelled = true;
      clearTeachingReminderTimer();
    };
  }, [
    teachMode,
    currentStep,
    voiceOn,
    praiseOpen,
    isRunning,
    teachingPhase,
    teachingReminderLine,
    teachingReasonLine,
    teachingReminderDelay,
    speak,
    clearTeachingReminderTimer,
  ]);

  const onPrev = async () => {
    if (!steps.length) return;
    const next = clamp(stepIndex - 1, 0, steps.length - 1);
    await resetToStep(next);
  };

  const onNext = async () => {
    if (!steps.length) return;
    const next = clamp(stepIndex + 1, 0, steps.length - 1);
    await resetToStep(next);
  };

  const onCompleteStepNow = async () => {
    if (!currentStep) return;
    if (completedThisStepRef.current) return;

    if (hasNextManualMicroStep) {
      clearTick();
      clearFallbackSpeechTimer();
      clearMicroActionCoachingTimer();
      clearHesitationTimer();
      clearTeachingReminderTimer();
      clearLearnNarrationTimer();
      completedThisStepRef.current = false;
      setIsRunning(false);
      setTeachingPhase("learn");
      setPauseSupportVisible(false);
      setHesitationSupportVisible(false);
      setChildAssistMode("none");
      setMotionDemoFocus(false);
      setHardStepRevealStage(0);
      setShowHardStepStartAffirm(false);
      hardStepStartedRef.current = false;
      repeatedWaitCountRef.current = 0;
      setWaitAssistCount(0);
      setActiveMicroAction(null);
      setManualMicroIndex(Math.min(resolvedManualMicroIndex + 1, Math.max(0, sceneMicroActions.length - 1)));
      setSceneRunKey((value) => value + 1);

      stopMusic().catch(() => {});
      stop().catch(() => {});
      return;
    }

    completedThisStepRef.current = true;
    clearTick();
    clearFallbackSpeechTimer();
    clearTeachingReminderTimer();
    clearLearnNarrationTimer();
    setIsRunning(false);
    setRemainingSec(0);

    stop().catch(() => {});
    await stopMusic().catch(() => {});

    const title = currentStep.title.trim();
    const hardStepContext = inferHardStepSupportContext(visualPlan.actionId, currentStep.title);
    const hardStepCompletionAck =
      currentStep.difficulty === "too_hard" && hardStepRestartCountRef.current >= 2
        ? buildHardStepCompletionAcknowledgment(voiceLanguage, sensoryMode, hardStepContext)
        : "";
    const praise =
      hardStepCompletionAck ||
      String(currentStep.celebrationLine || "").trim() ||
      pickPraise(currentStep, voiceLanguage, emotionalTone);
    const impact =
      hardStepCompletionAck
        ? pickImpact(title, currentStep.whyItMatters, "gentle")
        : pickImpact(title, currentStep.whyItMatters, emotionalTone);

    setPraiseLine(praise);
    setImpactLine(impact);
    setShowHardStepCompletionCue(!!hardStepCompletionAck);
    setShowNextPartSmallerCue(false);
    setTeachingPhase("done");
    setPraiseOpen(true);
    setPauseSupportVisible(false);
    setHesitationSupportVisible(false);
    setChildAssistMode("none");
    setMotionDemoFocus(false);
    repeatedWaitCountRef.current = 0;
    setWaitAssistCount(0);

    await speak(`${praise} ${impact}`);
  };

  const onContinueAfterPraise = async () => {
    if (!currentStep || !routine) return;

    setPraiseOpen(false);
    setPauseSupportVisible(false);
    setHesitationSupportVisible(false);
    setShowHardStepCompletionCue(false);
    setShowCalmerPartCue(false);
    setPostHardStepSlowStart(false);
    setShowSteadyNowCue(false);
    setTeachingPhase("learn");
    setChildAssistMode("none");
    setMotionDemoFocus(false);
    setHardStepRevealStage(0);
    setShowHardStepStartAffirm(false);
    hardStepStartedRef.current = false;
    repeatedWaitCountRef.current = 0;
    setWaitAssistCount(0);

    if (
      currentStep.difficulty === "too_hard" &&
      hardStepRestartCountRef.current >= 2 &&
      stepIndex < steps.length - 1
    ) {
      const hardStepContext = inferHardStepSupportContext(visualPlan.actionId, currentStep.title);
      setShowNextPartSmallerCue(true);
      setShowCalmerPartCue(true);
      setPostHardStepSlowStart(true);
      postHandoffSteadyLineSpokenRef.current = false;
      steadyLandingReadyLineSpokenRef.current = false;
      steadyLandingBeginLineSpokenRef.current = false;
      if (hardStepRestartCountRef.current >= 3) {
        setTimeout(() => {
          speak(buildSmallerPartTransitionLine(voiceLanguage, sensoryMode, hardStepContext));
        }, sensoryMode === "low_stimulation" ? 720 : 860);
        if (hardStepRestartCountRef.current >= 4) {
          setTimeout(() => {
            speak(
              voiceLanguage === "fi-FI"
                ? sensoryMode === "low_stimulation"
                  ? hardStepContext === "school"
                    ? "Kouluosa nyt rauhallisempi."
                    : hardStepContext === "care"
                      ? "Hoito-osa nyt rauhallisempi."
                      : hardStepContext === "dressing"
                        ? "Pukemisosa nyt rauhallisempi."
                        : "Nyt rauhallisempi."
                  : hardStepContext === "school"
                    ? "Olet nyt rauhallisemmassa kouluosassa."
                    : hardStepContext === "care"
                      ? "Olet nyt rauhallisemmassa hoito-osassa."
                      : hardStepContext === "dressing"
                        ? "Olet nyt rauhallisemmassa pukemisosassa."
                        : "Olet nyt rauhallisemmassa osassa."
                : sensoryMode === "low_stimulation"
                  ? hardStepContext === "school"
                    ? "School calmer now."
                    : hardStepContext === "care"
                      ? "Care calmer now."
                      : hardStepContext === "dressing"
                        ? "Dressing calmer now."
                        : "Calmer now."
                  : hardStepContext === "school"
                    ? "You're in the calmer school part now."
                    : hardStepContext === "care"
                      ? "You're in the calmer care part now."
                      : hardStepContext === "dressing"
                        ? "You're in the calmer dressing part now."
                        : "You're in the calmer part now."
            );
          }, sensoryMode === "low_stimulation" ? 1180 : 1340);
        }
      }
      const nextPartCueDurationMs =
        hardStepRestartCountRef.current >= 4
          ? sensoryMode === "low_stimulation"
            ? 3900
            : 3800
          : sensoryMode === "low_stimulation"
            ? 3200
            : 3200;
      setTimeout(() => {
        setShowSteadyNowCue(true);
      }, sensoryMode === "low_stimulation" ? 1180 : 1260);
      setTimeout(() => {
        setShowNextPartSmallerCue(false);
        setShowCalmerPartCue(false);
        setPostHardStepSlowStart(false);
        setShowSteadyNowCue(false);
      }, nextPartCueDurationMs);
    } else {
      setShowNextPartSmallerCue(false);
      setShowCalmerPartCue(false);
      setPostHardStepSlowStart(false);
      setShowSteadyNowCue(false);
    }

    await stop();

    const isFinalStep = stepIndex >= steps.length - 1;
    const nextIndex = clamp(stepIndex + 1, 0, steps.length - 1);
    const nextStep = !isFinalStep ? steps[nextIndex] ?? null : null;

    await syncRoutineProgressToDailyStore({
      routineId: routine.id,
      currentStepId: currentStep.id,
      currentStepIndex: stepIndex,
      isFinalStep,
      nextStepId: nextStep?.id,
      nextStepIndex: nextStep ? nextIndex : undefined,
    });

    let rememberedOverrideShouldClear = false;
    let rememberedNeedsRefreshing = false;
    if (stepOverride?.mode === "remembered_now") {
      const currentAttemptNeedsSupport = promptLevelUsed !== "independent";
      const nextSupportedRun = currentAttemptNeedsSupport
        ? (independencePlan?.consecutiveSupported || 0) + 1
        : 0;
      rememberedNeedsRefreshing = nextSupportedRun === 1;
      rememberedOverrideShouldClear = nextSupportedRun >= 2;
    }

    await logRoutineStepCompletion({
      routineId: routine.id,
      routineName: routine.name,
      stepId: currentStep.id,
      stepIndex,
      stepTitle: currentStep.title,
      promptLevelUsed,
      noteTags: [
        ...supportNoteTags,
        ...(independencePlan?.mode === "fade_support" ? ["fade_support"] : []),
        ...(independencePlan?.mode === "independent_ready" ? ["independent_ready"] : []),
        ...(independencePlan?.mode === "build_support" ? ["build_support"] : []),
        ...(
          stepOverride?.mode === "remembered_now" ||
          independencePlan?.mode === "fade_support" ||
          independencePlan?.mode === "independent_ready"
            ? [rememberedContextTag(visualPlan.actionId)]
            : []
        ),
        ...(rememberedNeedsRefreshing ? ["remembered_refreshing"] : []),
        ...(rememberedOverrideShouldClear ? ["remembered_removed", "support_returned"] : []),
      ],
    });
    recordCompanionEvent({
      confusingSituation:
        promptLevelUsed !== "independent" || supportNoteTags.length
          ? companionSupportPlan.mode
          : undefined,
      helpfulSupport:
        supportNoteTags[0] || (promptLevelUsed !== "independent" ? promptLevelUsed : undefined),
      selfAdvocacyMethod:
        supportNoteTags.includes("visual_cue")
          ? "used_visual_support"
          : supportNoteTags.includes("extra_time")
            ? "asked_for_time"
            : supportNoteTags.includes("modeled_first")
              ? "asked_for_model"
              : undefined,
    }).catch(() => {});

    if (rememberedOverrideShouldClear) {
      await clearStepSupportOverride(routine.id, currentStep.id);
      setStepOverride(null);
    }

    setRememberedShelfVersion((value) => value + 1);

    await maybeUpdatePromptDefaultFromIndependence({
      profile: childProfile,
      routineDomain: inferRoutineDomainForDefaults({
        actionId: visualPlan.actionId,
        routineName: routine.name,
        stepTitle: currentStep.title,
        stepTip: currentStep.tip,
      }),
      plan: independencePlan,
    });

    if (steps.length && isFinalStep) {
      const unlocked = await unlockAppsForFinishedScheduledRoutine({
        routineId: routine.id,
        sourceMissionId: dailyMissionId || undefined,
      });
      await logRoutineCompletion({
        routineId: routine.id,
        routineName: routine.name,
        totalSteps: steps.length,
        source,
      });
      router.back();
      Alert.alert(
        "Routine complete ðŸŽ‰",
        unlocked
          ? `Great job! You unlocked ${unlocked.appKeys.join(", ")} for ${unlocked.minutes} minutes.`
          : "Great job! You finished your routine."
      );
      return;
    }

    await resetToStep(nextIndex);
  };

  const onExit = () => {
    Alert.alert("Exit routine?", "Do you want to leave the routine player?", [
      { text: "Stay", style: "cancel" },
      {
        text: "Exit",
        style: "destructive",
        onPress: async () => {
          setChildAssistMode("none");
          setMotionDemoFocus(false);
          setHardStepRevealStage(0);
          setShowHardStepStartAffirm(false);
          hardStepStartedRef.current = false;
          repeatedWaitCountRef.current = 0;
          setWaitAssistCount(0);
          await stopAllMedia().catch(() => {});
          router.back();
        },
      },
    ]);
  };

  const onOpenRememberedSkill = useCallback(
    async (item: RememberedSkillShelfItem) => {
      await stopAllMedia().catch(() => {});

      if (item.routineId === routine?.id) {
        const targetIndex = (routine.steps || []).findIndex((step) => step.id === item.stepId);
        if (targetIndex >= 0) {
          await resetToStep(targetIndex);
          return;
        }
      }

      router.push({
        pathname: "/routines/player",
        params: {
          routineId: item.routineId,
          startStepId: item.stepId,
          source: "kids.daily",
        },
      });
    },
    [router, routine, resetToStep, stopAllMedia]
  );

  const onFocusRememberedShelf = useCallback(() => {
    setRememberedShelfFocused(true);
    setRememberedShelfPulse(true);
    const y = rememberedShelfYRef.current;
    if (typeof y === "number" && y > 0) {
      playerScrollRef.current?.scrollTo({ y: Math.max(0, y - 24), animated: true });
    }
    setTimeout(() => {
      setRememberedShelfPulse(false);
    }, 800);
    setTimeout(() => {
      setRememberedShelfFocused(false);
    }, 1800);
  }, []);

  useEffect(() => {
    if (source !== "kids.daily") return;
    if (!weeklyGeneralizationVoiceLine) return;
    if (!voiceOn) return;
    if (!effectiveScreenActive) return;
    if (praiseOpen) return;

    let cancelled = false;
    const run = async () => {
      try {
        const weekKey = getWeekKey(Date.now());
        const raw = await AsyncStorage.getItem(WEEKLY_GENERALIZATION_MEMORY_KEY);
        const parsed =
          raw && typeof raw === "string"
            ? (JSON.parse(raw) as Record<string, string>)
            : {};
        const summaryKey = `${weekKey}:${voiceLanguage}:${weeklyGeneralizationVoiceLine}`;
        if (parsed[routineId || "global"] === summaryKey) return;
        await new Promise((resolve) => setTimeout(resolve, startNarrationDelayMs + 900));
        if (cancelled || !effectiveScreenActive) return;
        await speak(weeklyGeneralizationVoiceLine);
        parsed[routineId || "global"] = summaryKey;
        await AsyncStorage.setItem(WEEKLY_GENERALIZATION_MEMORY_KEY, JSON.stringify(parsed));
      } catch {}
    };
    run();
    return () => {
      cancelled = true;
    };
  }, [
    source,
    weeklyGeneralizationVoiceLine,
    voiceOn,
    effectiveScreenActive,
    praiseOpen,
    routineId,
    voiceLanguage,
    startNarrationDelayMs,
    speak,
  ]);

  useEffect(() => {
    if (source !== "kids.daily") return;
    if (!voiceOn) return;
    if (!effectiveScreenActive) return;
    if (praiseOpen) return;
    if (!routineId || !currentStep?.id) return;
    if (!currentObservedPlaces.length) return;

    let cancelled = false;
    const run = async () => {
      try {
        const placeKey = `${routineId}:${currentStep.id}`;
        const raw = await AsyncStorage.getItem(GENERALIZATION_PLACE_MEMORY_KEY);
        const parsed =
          raw && typeof raw === "string"
            ? (JSON.parse(raw) as Record<string, string[]>)
            : {};
        const seenPlaces = Array.isArray(parsed[placeKey]) ? parsed[placeKey] : [];
        const unseenPlace = currentObservedPlaces.find(
          (place) =>
            !seenPlaces.some(
              (known) => String(known || "").trim().toLowerCase() === String(place || "").trim().toLowerCase()
            )
        );
        if (!unseenPlace) return;
        const line = buildNewPlaceAddedLine(voiceLanguage, sensoryMode, unseenPlace);
        if (!line) return;
        await new Promise((resolve) => setTimeout(resolve, startNarrationDelayMs + 1200));
        if (cancelled || !effectiveScreenActive) return;
        await speak(line);
        parsed[placeKey] = Array.from(
          new Set([...seenPlaces, ...currentObservedPlaces].map((value) => String(value || "").trim()).filter(Boolean))
        );
        await AsyncStorage.setItem(GENERALIZATION_PLACE_MEMORY_KEY, JSON.stringify(parsed));
      } catch {}
    };
    run();
    return () => {
      cancelled = true;
    };
  }, [
    source,
    voiceOn,
    effectiveScreenActive,
    praiseOpen,
    routineId,
    currentStep?.id,
    currentObservedPlaces,
    voiceLanguage,
    sensoryMode,
    startNarrationDelayMs,
    speak,
  ]);

  useEffect(() => {
    if (source !== "kids.daily") return;
    if (!voiceOn) return;
    if (!effectiveScreenActive) return;
    if (praiseOpen) return;
    if (!routineId || !currentStep?.id) return;
    if (activeRememberedContext !== "generalized") return;

    let cancelled = false;
    const run = async () => {
      try {
        const key = `${routineId}:${currentStep.id}`;
        const raw = await AsyncStorage.getItem(GENERALIZATION_MILESTONE_MEMORY_KEY);
        const parsed =
          raw && typeof raw === "string"
            ? (JSON.parse(raw) as Record<string, string>)
            : {};
        if (parsed[key] === "generalized") return;
        const line = buildGeneralizedMilestoneLine(voiceLanguage, sensoryMode);
        if (!line) return;
        await new Promise((resolve) => setTimeout(resolve, startNarrationDelayMs + 1500));
        if (cancelled || !effectiveScreenActive) return;
        await speak(line);
        parsed[key] = "generalized";
        await AsyncStorage.setItem(GENERALIZATION_MILESTONE_MEMORY_KEY, JSON.stringify(parsed));
      } catch {}
    };
    run();
    return () => {
      cancelled = true;
    };
  }, [
    source,
    voiceOn,
    effectiveScreenActive,
    praiseOpen,
    routineId,
    currentStep?.id,
    activeRememberedContext,
    voiceLanguage,
    sensoryMode,
    startNarrationDelayMs,
    speak,
  ]);

  useEffect(() => {
    if (!routineId || !currentStep?.id || !currentGeneralizationPlace) {
      setSupportPlaceRepeatCount(0);
      return;
    }
    if (stepOverride?.generalizationOutcome !== "needed_support") {
      setSupportPlaceRepeatCount(0);
      return;
    }

    let cancelled = false;
    const run = async () => {
      try {
        const storageKey = `${routineId}:${currentStep.id}:${currentGeneralizationPlace.toLowerCase()}`;
        const signature = `${storageKey}:${stepOverride?.updatedAt || 0}`;
        const raw = await AsyncStorage.getItem(GENERALIZATION_SUPPORT_MEMORY_KEY);
        const parsed =
          raw && typeof raw === "string"
            ? (JSON.parse(raw) as { counts?: Record<string, number>; signatures?: Record<string, string> })
            : {};
        const counts = parsed.counts ?? {};
        const signatures = parsed.signatures ?? {};
        let nextCount = counts[storageKey] ?? 0;
        if (signatures[storageKey] !== signature) {
          nextCount += 1;
          counts[storageKey] = nextCount;
          signatures[storageKey] = signature;
          await AsyncStorage.setItem(
            GENERALIZATION_SUPPORT_MEMORY_KEY,
            JSON.stringify({ counts, signatures })
          );
        }
        if (!cancelled) setSupportPlaceRepeatCount(nextCount);
      } catch {
        if (!cancelled) setSupportPlaceRepeatCount(0);
      }
    };
    run();
    return () => {
      cancelled = true;
    };
  }, [
    routineId,
    currentStep?.id,
    currentGeneralizationPlace,
    stepOverride?.generalizationOutcome,
    stepOverride?.updatedAt,
  ]);

  const media = currentStep?.media ?? null;
  const isFinalStep = stepIndex >= steps.length - 1;
  const rewardTokens = rewardTrailTokens(steps.length, praiseOpen ? stepIndex + 1 : stepIndex);
  const minimalDailyMissionView = source === "kids.daily";
  const heroSceneHeight = Math.max(320, Math.round(windowHeight * 0.66));
  const veryHardIntroMode =
    minimalDailyMissionView &&
    teachMode &&
    currentStep?.difficulty === "too_hard" &&
    teachingPhase === "learn" &&
    !isRunning &&
    hardStepRevealStage === 0;
  const showVeryHardSupportRow = !veryHardIntroMode;
  const showVeryHardExtraAgency = !veryHardIntroMode && hardStepRevealStage >= 2;
  const sourceLabel =
    source === "kids.daily"
      ? routineUiText(voiceLanguage, "from_kids_daily")
      : source === "kids.routine"
        ? routineUiText(voiceLanguage, "from_my_routine")
        : "";

  useEffect(() => {
    Animated.timing(supportRowFade, {
      toValue: showVeryHardSupportRow ? 1 : 0,
      duration: showVeryHardSupportRow
        ? sensoryMode === "low_stimulation"
          ? 380
          : 260
        : sensoryMode === "low_stimulation"
          ? 220
          : 140,
      useNativeDriver: true,
    }).start();
  }, [showVeryHardSupportRow, supportRowFade, sensoryMode]);

  useEffect(() => {
    Animated.timing(extraAgencyFade, {
      toValue: showVeryHardExtraAgency ? 1 : 0,
      duration: showVeryHardExtraAgency
        ? sensoryMode === "low_stimulation"
          ? 420
          : 280
        : sensoryMode === "low_stimulation"
          ? 220
          : 140,
      useNativeDriver: true,
    }).start();
  }, [showVeryHardExtraAgency, extraAgencyFade, sensoryMode]);

  useEffect(() => {
    if (!showHardStepCompletionCue) {
      hardStepDoneCueFade.setValue(0);
      hardStepDoneCueScale.setValue(0.96);
      return;
    }

    Animated.parallel([
      Animated.sequence([
        Animated.timing(hardStepDoneCueFade, {
          toValue: 1,
          duration: 220,
          useNativeDriver: true,
        }),
        Animated.timing(hardStepDoneCueFade, {
          toValue: 1,
          duration: 520,
          useNativeDriver: true,
        }),
        Animated.timing(hardStepDoneCueFade, {
          toValue: 0.82,
          duration: 300,
          useNativeDriver: true,
        }),
      ]),
      Animated.sequence([
        Animated.timing(hardStepDoneCueScale, {
          toValue: 1.03,
          duration: 220,
          useNativeDriver: true,
        }),
        Animated.timing(hardStepDoneCueScale, {
          toValue: 1,
          duration: 320,
          useNativeDriver: true,
        }),
      ]),
    ]).start();
  }, [showHardStepCompletionCue, hardStepDoneCueFade, hardStepDoneCueScale]);

  useEffect(() => {
    if (!showSteadyNowCue) return;
    fadeMusicTo(sensoryMode === "low_stimulation" ? 0.01 : 0.02, 260).catch(() => {});
  }, [showSteadyNowCue, sensoryMode]);

  useEffect(() => {
    if (!showSteadyNowCue) return;
    if (isRunning) return;
    if (steadyLandingReadyLineSpokenRef.current) return;

    const timer = setTimeout(() => {
      steadyLandingReadyLineSpokenRef.current = true;
      speak(
        voiceLanguage === "fi-FI"
          ? sensoryMode === "low_stimulation"
            ? "Valmis kun olet."
            : "Valmis kun sina olet."
          : sensoryMode === "low_stimulation"
            ? "Ready when you are."
            : "Ready when you are."
      );
    }, sensoryMode === "low_stimulation" ? 1900 : 1700);

    return () => clearTimeout(timer);
  }, [showSteadyNowCue, isRunning, sensoryMode, voiceLanguage, speak]);

  if (loading) {
    return (
      <View style={styles.container}>
        <Text style={styles.title}>{routineUiText(voiceLanguage, "my_routine")}</Text>
        <Text style={styles.sub}>{routineUiText(voiceLanguage, "loading")}</Text>
      </View>
    );
  }

  if (!routine) {
    return (
      <View style={styles.container}>
        <Text style={styles.title}>{routineUiText(voiceLanguage, "my_routine")}</Text>
        <Text style={styles.sub}>{routineUiText(voiceLanguage, "routine_not_found")}</Text>
        <TouchableOpacity onPress={() => router.back()} style={styles.primaryBtn} activeOpacity={0.85}>
          <Text style={styles.primaryTxt}>{routineUiText(voiceLanguage, "go_back")}</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (!steps.length) {
    return (
      <View style={styles.container}>
        <Text style={styles.title}>{routineUiText(voiceLanguage, "my_routine")}</Text>
        <Text style={styles.sub}>{routine.name}</Text>
        <View style={styles.card}>
          <Text style={styles.cardTitle}>{routineUiText(voiceLanguage, "no_steps_yet")}</Text>
          <Text style={styles.cardBody}>{routineUiText(voiceLanguage, "ask_caregiver")}</Text>
        </View>
        <TouchableOpacity onPress={() => router.back()} style={styles.primaryBtn} activeOpacity={0.85}>
          <Text style={styles.primaryTxt}>{routineUiText(voiceLanguage, "go_back")}</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScrollView
        ref={playerScrollRef}
        style={{ flex: 1 }}
        contentContainerStyle={[
          styles.pageContent,
          minimalDailyMissionView && styles.pageContentMinimal,
        ]}
        keyboardShouldPersistTaps="handled"
        nestedScrollEnabled
        scrollEnabled
      >
        {!minimalDailyMissionView ? (
          <View style={styles.topRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>{routineUiText(voiceLanguage, "my_routine")}</Text>
              <Text style={styles.sub}>
                {routine.name} • {progressLabel}
              </Text>
              {!!sourceLabel && <Text style={styles.sourceLine}>{sourceLabel}</Text>}
              {!!dailyMissionId && source === "kids.daily" ? (
                <Text style={styles.sourceSub}>{routineUiText(voiceLanguage, "assigned_exact_step")}</Text>
              ) : null}
            </View>

            <Pressable style={styles.iconBtn} onPress={onExit}>
              <Text style={styles.iconBtnTxt}>âœ•</Text>
            </Pressable>
          </View>
        ) : null}

        <View
          style={[
            styles.mediaCard,
            minimalDailyMissionView && styles.mediaCardMinimal,
            minimalDailyMissionView && { minHeight: heroSceneHeight, height: heroSceneHeight },
          ]}
        >
          {minimalDailyMissionView ? (
            <Pressable style={[styles.iconBtn, styles.iconBtnOverlay]} onPress={onExit}>
              <Text style={styles.iconBtnTxt}>âœ•</Text>
            </Pressable>
          ) : null}

          {!preferGuidedScene && media?.kind === "video" ? (
            <VideoView
              player={videoPlayer}
              style={[styles.video, minimalDailyMissionView && styles.videoMinimal]}
              contentFit="contain"
              nativeControls
            />
          ) : !preferGuidedScene && media?.kind === "image" ? (
            <Image
              source={{ uri: media.uri }}
              style={[styles.image, minimalDailyMissionView && styles.imageMinimal]}
              resizeMode="contain"
            />
          ) : (
            <RoutineScene
              key={`${currentStep?.id || "step"}:${sceneRunKey}`}
              stepTitle={currentStep?.title || ""}
              stepTip={currentStep?.tip || ""}
              stepWhy={childTeachingPlan.whyBody}
              stepBoost={childTeachingPlan.boostBody}
              stepNarration={stepNarration}
              actionId={visualPlan.actionId}
              sceneId={visualPlan.sceneId}
              voiceLanguage={voiceLanguage}
              routinePace={routinePace}
              sensoryMode={sensoryMode}
              strongSkillMode={strongSkillMode}
              mascotPose={mascotPose}
              objects={matchedObjects}
              isRunning={isRunning && effectiveScreenActive}
              immersive={minimalDailyMissionView}
              assistMode={childAssistMode}
              waitGlow={waitAssistCount >= (currentStep?.difficulty === "too_hard" ? 1 : 2)}
              motionDemoTick={motionDemoTick}
              motionDemoFocus={motionDemoFocus}
              startAffirmVisible={showHardStepStartAffirm}
              startAffirmLabel={
                voiceLanguage === "fi-FI"
                  ? sensoryMode === "low_stimulation"
                    ? "Aloitit."
                    : "Hyva, aloitit."
                  : sensoryMode === "low_stimulation"
                    ? "You started."
                          : "Good, you started."
              }
              hardStepSmallCueVisible={showHardStepSmallCue}
              hardStepSmallCueLabel={
                voiceLanguage === "fi-FI"
                  ? sensoryMode === "low_stimulation"
                    ? "Pieni askel"
                    : "Pidetaan tama pienena"
                  : sensoryMode === "low_stimulation"
                    ? "Small step"
                    : "Keep this small"
              }
              samePartCueVisible={currentStep?.difficulty === "too_hard" && hardStepRestartCountRef.current >= 2}
              samePartCueLabel={
                voiceLanguage === "fi-FI"
                  ? sensoryMode === "low_stimulation"
                    ? "Sama osa"
                    : "Olemme yha samassa osassa"
                  : sensoryMode === "low_stimulation"
                    ? "Same part"
                    : "We're still on the same part"
              }
              nextPartSmallerCueVisible={showNextPartSmallerCue}
              nextPartSmallerCueLabel={
                voiceLanguage === "fi-FI"
                  ? sensoryMode === "low_stimulation"
                    ? "Seuraava on pienempi"
                    : "Seuraava osa on nyt pienempi"
                  : sensoryMode === "low_stimulation"
                    ? "Smaller next part."
                    : "The next part is smaller now."
              }
              calmerPartCueVisible={showCalmerPartCue}
              calmerPartCueLabel={
                voiceLanguage === "fi-FI"
                  ? sensoryMode === "low_stimulation"
                    ? "Tama osa on rauhallisempi"
                    : "Tama osa tuntuu nyt rauhallisemmalta"
                  : sensoryMode === "low_stimulation"
                    ? "This part is calmer."
                    : "This part feels calmer now."
              }
              steadyNowCueVisible={showSteadyNowCue}
              steadyNowCueLabel={
                voiceLanguage === "fi-FI"
                  ? sensoryMode === "low_stimulation"
                    ? "Nyt tasainen"
                    : "Nyt tama tuntuu tasaisemmalta"
                  : sensoryMode === "low_stimulation"
                    ? "Steady now."
                    : "This part feels steady now."
              }
              steadyNowCueKind={
                visualPlan.actionId?.includes("homework") || visualPlan.actionId?.includes("school")
                  ? "school"
                  : visualPlan.actionId === "wash_hands" ||
                      visualPlan.actionId === "brush_teeth" ||
                      visualPlan.actionId === "bathroom_toilet"
                    ? "care"
                    : visualPlan.actionId === "get_dressed" ||
                        visualPlan.actionId === "shoes_backpack"
                      ? "home"
                      : "calm"
              }
              repeatedHardReturnMode={currentStep?.difficulty === "too_hard" && hardStepRestartCountRef.current >= 2}
              postHardStepTransitionMode={showNextPartSmallerCue}
              postHardStepSlowStartMode={postHardStepSlowStart}
              manualMicroFlow={manualGuidedFlow}
              forcedMicroIndex={manualGuidedFlow ? manualMicroIndex : undefined}
              onActiveMicroActionChange={handleActiveMicroActionChange}
            />
          )}
        </View>

        {minimalDailyMissionView ? (
          <View style={styles.minimalChildStack}>
            {teachMode ? (
              <View style={styles.minimalTeachPanel}>
                <Text style={styles.minimalTeachStepLabel}>
                  {minimalTeachStepLabel}
                </Text>
                {!!childRememberedChip ? (
                  <View
                    style={[
                      styles.minimalRememberedChip,
                      independencePlan?.consecutiveSupported >= 1 && styles.minimalRememberedChipRefreshing,
                      praiseOpen && styles.minimalRememberedChipSuccess,
                    ]}
                  >
                    {!!childRememberedBadge ? (
                      <View style={styles.minimalRememberedChipIcon}>
                        <Text style={styles.minimalRememberedChipIconText}>{childRememberedBadge}</Text>
                      </View>
                    ) : null}
                    <Text
                      style={[
                        styles.minimalRememberedChipText,
                        independencePlan?.consecutiveSupported >= 1 && styles.minimalRememberedChipTextRefreshing,
                      ]}
                    >
                      {childRememberedChip}
                    </Text>
                    {!!childRememberedContextLine ? (
                      <Text style={styles.minimalRememberedContextText}>
                        {childRememberedContextLine}
                      </Text>
                    ) : null}
                    {!!childGeneralizationNudgeLine ? (
                      <Text style={styles.minimalRememberedNudgeText}>
                        {childGeneralizationNudgeLine}
                      </Text>
                    ) : null}
                  </View>
                ) : null}
                <Text style={styles.minimalTeachPrompt}>
                  {teachingReminderLine}
                </Text>
                {!!childTeachingPlan.doBody ? (
                  <Text style={styles.minimalTeachBody}>
                    {childTeachingPlan.doBody}
                  </Text>
                ) : null}
                {!!childTeachingPlan.whyBody ? (
                  <Text style={styles.minimalTeachWhy}>
                    {childTeachingPlan.whyBody}
                  </Text>
                ) : null}
                {!!childTeachingPlan.boostBody ? (
                  <Text style={styles.minimalTeachBoost}>
                    {childTeachingPlan.boostBody}
                  </Text>
                ) : null}
                <View
                  style={[
                    styles.childMemoryCard,
                    childMasteryMemory.tone === "mastered"
                      ? styles.childMemoryCardMastered
                      : childMasteryMemory.tone === "growing"
                        ? styles.childMemoryCardGrowing
                        : childMasteryMemory.tone === "support"
                          ? styles.childMemoryCardSupport
                          : styles.childMemoryCardSteady,
                  ]}
                >
                  <Text style={styles.childMemoryTitle}>{childMasteryMemory.title}</Text>
                  <View style={styles.childMemoryDots}>
                    {[0, 1, 2, 3].map((idx) => {
                      const active = idx < childMasteryMemory.level;
                      return (
                        <View
                          key={`memory-dot-${idx}`}
                          style={[
                            styles.childMemoryDot,
                            active && styles.childMemoryDotActive,
                            childMasteryMemory.tone === "mastered" && active
                              ? styles.childMemoryDotMastered
                              : childMasteryMemory.tone === "growing" && active
                                ? styles.childMemoryDotGrowing
                                : childMasteryMemory.tone === "support" && active
                                  ? styles.childMemoryDotSupport
                                  : active
                                    ? styles.childMemoryDotSteady
                                    : null,
                          ]}
                        />
                      );
                    })}
                  </View>
                  <Text style={styles.childMemoryBody}>{childMasteryMemory.body}</Text>
                  {!!childGeneralizationWeekSummary ? (
                    <Pressable
                      style={styles.childMemoryMetaBtn}
                      onPress={onFocusRememberedShelf}
                    >
                      <Text style={styles.childMemoryMeta}>{childGeneralizationWeekSummary}</Text>
                    </Pressable>
                  ) : null}
                </View>
                <View
                  style={[
                    styles.companionCard,
                    companionSupportPlan.tone === "gentle"
                      ? styles.companionCardGentle
                      : companionSupportPlan.tone === "support"
                        ? styles.companionCardSupport
                        : styles.companionCardSteady,
                  ]}
                >
                  <Text style={styles.companionTitle}>{companionSupportPlan.title}</Text>
                  <Text style={styles.companionBody}>{companionSupportPlan.body}</Text>
                  <Text style={styles.companionTranslation}>
                    {companionSupportPlan.translationLine}
                  </Text>
                  <Text style={styles.companionReassurance}>
                    {companionSupportPlan.reassuranceLine}
                  </Text>
                  <Text style={styles.companionAdvocacy}>
                    {companionSupportPlan.selfAdvocacyLine}
                  </Text>
                  {!!companionSupportPlan.memoryLine ? (
                    <Text style={styles.companionMemory}>
                      {companionSupportPlan.memoryLine}
                    </Text>
                  ) : null}
                  <Text style={styles.companionRecovery}>
                    {companionSupportPlan.recoveryLine}
                  </Text>
                </View>

                {!!rememberedSkillShelfCopy.length && (
                  <View
                    style={[
                      styles.rememberedShelfCard,
                      rememberedShelfPulse && styles.rememberedShelfCardPulse,
                      rememberedShelfFocused && styles.rememberedShelfCardFocused,
                    ]}
                    onLayout={(event) => {
                      rememberedShelfYRef.current = event.nativeEvent.layout.y;
                    }}
                  >
                    <Text style={styles.rememberedShelfTitle}>
                      {voiceLanguage === "fi-FI" ? "Yimma muistaa myos" : "Yimma remembers too"}
                    </Text>
                    <View style={styles.rememberedShelfRow}>
                      {rememberedSkillShelfCopy.map((item) => (
                        <Pressable
                          key={item.id}
                          onPress={() => onOpenRememberedSkill(item)}
                          style={[
                            styles.rememberedSkillPill,
                            item.mode === "independent_ready"
                              ? styles.rememberedSkillPillMastered
                              : item.mode === "fade_support"
                                ? styles.rememberedSkillPillGrowing
                                : styles.rememberedSkillPillSteady,
                          ]}
                        >
                          <Text style={styles.rememberedSkillName} numberOfLines={1}>
                            {item.title}
                          </Text>
                          <Text style={styles.rememberedSkillBody} numberOfLines={2}>
                            {item.body}
                          </Text>
                          {!!item.contextBody ? (
                            <Text style={styles.rememberedSkillMeta} numberOfLines={1}>
                              {item.contextBody}
                            </Text>
                          ) : null}
                          <Text style={styles.rememberedSkillAction} numberOfLines={1}>
                            ↗ {item.revisitLabel}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  </View>
                )}
              </View>
            ) : null}

            <View style={styles.minimalControlsWrap}>
            <View style={styles.controlsRow}>
              <Pressable style={[styles.smallBtn, stepIndex === 0 && { opacity: 0.4 }]} onPress={onPrev}>
                <Text style={styles.smallBtnTxt}>{routineUiText(voiceLanguage, "back")}</Text>
              </Pressable>

              <Pressable style={[styles.primaryBtnWide, praiseOpen && { opacity: 0.5 }]} onPress={onStartPause}>
                <Text style={styles.primaryWideTxt}>
                  {teachMode
                    ? isRunning
                      ? routineUiText(voiceLanguage, "pause")
                      : teachingPhase === "learn"
                        ? (voiceLanguage === "fi-FI" ? "Aloita vaihe" : "Start step")
                        : (voiceLanguage === "fi-FI" ? "Jatka rauhassa" : "Resume softly")
                    : isRunning
                      ? routineUiText(voiceLanguage, "pause")
                      : adaptiveSupport.helperTone === "gentle"
                        ? routineUiText(voiceLanguage, "start_gently")
                        : routineUiText(voiceLanguage, "start")}
                </Text>
              </Pressable>

              {!veryHardIntroMode ? (
                <Pressable
                  style={styles.minimalDoneBtn}
                  onPress={onCompleteStepNow}
                  hitSlop={10}
                  pressRetentionOffset={12}
                >
                  <Text style={styles.minimalDoneTxt}>
                    {teachMode ? (voiceLanguage === "fi-FI" ? "Mina tein sen" : "I did it") : routineUiText(voiceLanguage, "done")}
                  </Text>
                </Pressable>
              ) : null}
            </View>

            {showVeryHardSupportRow ? (
              <Animated.View
                style={[
                  styles.minimalBottomRow,
                  {
                    opacity: supportRowFade,
                    transform: [
                      {
                        translateY: supportRowFade.interpolate({
                          inputRange: [0, 1],
                          outputRange: [6, 0],
                        }),
                      },
                    ],
                  },
                ]}
              >
                {teachMode ? (
                  <Pressable style={styles.ghostBtn} onPress={onShowMeAgain}>
                    <Text style={styles.ghostTxt}>
                      {voiceLanguage === "fi-FI" ? "Nayta uudelleen" : "Show me again"}
                    </Text>
                  </Pressable>
                ) : (
                  <Pressable style={[styles.ghostBtn, stepIndex >= steps.length - 1 && { opacity: 0.4 }]} onPress={onNext}>
                    <Text style={styles.ghostTxt}>{routineUiText(voiceLanguage, "next")}</Text>
                  </Pressable>
                )}

                <Pressable
                  style={styles.minimalVoiceBtn}
                  onPress={() => setVoiceOn((v) => !v)}
                  hitSlop={8}
                  pressRetentionOffset={10}
                >
                  <Text style={styles.minimalVoiceTxt}>
                    {voiceOn ? routineUiText(voiceLanguage, "voice_on") : routineUiText(voiceLanguage, "voice_off")}
                  </Text>
                </Pressable>
              </Animated.View>
            ) : null}

            {teachMode ? (
              <View style={styles.minimalAgencyRow}>
                <Pressable style={styles.minimalAgencyBtn} onPress={onHelpMeStart}>
                  <Text style={styles.minimalAgencyTxt}>
                    {voiceLanguage === "fi-FI" ? "Auta alkuun" : "Help me start"}
                  </Text>
                </Pressable>
                <Pressable style={styles.minimalAgencyBtn} onPress={onWaitHere}>
                  <Text style={styles.minimalAgencyTxt}>
                    {voiceLanguage === "fi-FI" ? "Odota" : "Wait"}
                  </Text>
                </Pressable>
                {showVeryHardExtraAgency ? (
                  <Animated.View
                    style={[
                      styles.minimalAgencyRevealWrap,
                      {
                        opacity: extraAgencyFade,
                        transform: [
                          {
                            translateY: extraAgencyFade.interpolate({
                              inputRange: [0, 1],
                              outputRange: [6, 0],
                            }),
                          },
                        ],
                      },
                    ]}
                  >
                    <Pressable style={styles.minimalAgencyBtn} onPress={onShowMeAgain}>
                      <Text style={styles.minimalAgencyTxt}>
                        {voiceLanguage === "fi-FI" ? "Yksi kerta lisaa" : "One more time"}
                      </Text>
                    </Pressable>
                    <Pressable style={styles.minimalAgencyBtn} onPress={onShowMeWithMotion}>
                      <Text style={styles.minimalAgencyTxt}>
                        {voiceLanguage === "fi-FI" ? "Nayta liikkeella" : "Show me"}
                      </Text>
                    </Pressable>
                  </Animated.View>
                ) : null}
              </View>
            ) : null}
            </View>
          </View>
        ) : matchedObjects.length > 0 ? (
          <View style={styles.objectsCard}>
            <Text style={styles.objectsTitle}>{routineUiText(voiceLanguage, "things_needed")}</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.objectsRow}
              nestedScrollEnabled
            >
              {matchedObjects.map((obj) => (
                <View key={obj.key} style={styles.objectPill}>
                  <Image source={obj.source} style={styles.objectImage} resizeMode="contain" />
                  <Text style={styles.objectLabel} numberOfLines={1}>{obj.label}</Text>
                  <Text style={styles.objectCategory}>{categoryLabel(obj.category)}</Text>
                </View>
              ))}
            </ScrollView>
          </View>
        ) : null}

        {!minimalDailyMissionView ? (
        <View style={styles.stepCard}>
          <Text style={styles.stepTitle}>
            {stepIndex + 1}. {currentStep?.title}
          </Text>

          {teachMode ? (
            <View style={styles.phaseRow}>
              {(["learn", "do", "done"] as TeachingPhase[]).map((phase) => {
                const active = phase === teachingPhase;
                return (
                  <View
                    key={phase}
                    style={[styles.phaseChip, active && styles.phaseChipActive]}
                  >
                    <Text style={[styles.phaseChipText, active && styles.phaseChipTextActive]}>
                      {teachingPhaseLabel(voiceLanguage, phase)}
                    </Text>
                  </View>
                );
              })}
            </View>
          ) : null}

          {!!currentStep?.tip && (
            <Text style={styles.stepTip}>
              {routineUiText(voiceLanguage, "helper")}: {currentStep.tip}
            </Text>
          )}

          {!!teachingPlan.doBody && (
            <View style={[styles.adaptiveCard, styles.teachingCard]}>
              <Text style={styles.adaptiveTitle}>{teachingPlan.doTitle}</Text>
              <Text style={styles.adaptiveBody}>{teachingPlan.doBody}</Text>
            </View>
          )}

          {!!teachingPlan.whyBody && (
            <View style={[styles.adaptiveCard, styles.whyCard]}>
              <Text style={styles.adaptiveTitle}>{teachingPlan.whyTitle}</Text>
              <Text style={styles.adaptiveBody}>
                {instructionStyle === "visual_first" ? activeMicroAction?.objectLabel || teachingPlan.whyBody : teachingPlan.whyBody}
              </Text>
            </View>
          )}

          {!!teachingPlan.boostBody && instructionStyle !== "visual_first" && (
            <View style={[styles.adaptiveCard, styles.boostCard]}>
              <Text style={styles.adaptiveTitle}>{teachingPlan.boostTitle}</Text>
              <Text style={styles.adaptiveBody}>{teachingPlan.boostBody}</Text>
            </View>
          )}

          {!!adaptiveSupport.helperBody && (
            <View
              style={[
                styles.adaptiveCard,
                adaptiveSupport.helperTone === "gentle"
                  ? styles.adaptiveCardGentle
                  : adaptiveSupport.helperTone === "celebrate"
                    ? styles.adaptiveCardCelebrate
                    : styles.adaptiveCardNeutral,
              ]}
            >
              <Text style={styles.adaptiveTitle}>{adaptiveSupport.helperTitle}</Text>
              <Text style={styles.adaptiveBody}>{adaptiveSupport.helperBody}</Text>
            </View>
          )}

          {pauseSupportVisible && !praiseOpen ? (
            <View style={[styles.adaptiveCard, styles.adaptiveCardGentle, styles.pauseSupportCard]}>
              <Text style={styles.adaptiveTitle}>{getYimmaVoiceLine(voiceLanguage, "take_your_time")}</Text>
              <Text style={styles.adaptiveBody}>{pauseSupportLine}</Text>
            </View>
          ) : null}

          {hesitationSupportVisible && !praiseOpen ? (
            <View style={[styles.adaptiveCard, styles.adaptiveCardGentle, styles.hesitationSupportCard]}>
              <Text style={styles.adaptiveTitle}>
                {instructionStyle === "visual_first"
                  ? voiceLanguage === "fi-FI"
                    ? "Katso ensin"
                    : "Look first"
                  : getYimmaVoiceLine(voiceLanguage, "take_your_time")}
              </Text>
              <Text style={styles.adaptiveBody}>{hesitationLine}</Text>
            </View>
          ) : null}

          {!!profileGuidance.body && (
            <View style={[styles.adaptiveCard, styles.profilePlanCard, instructionStyle === "visual_first" && styles.profilePlanCardVisual]}>
              <Text style={styles.adaptiveTitle}>{profileGuidance.title}</Text>
              <Text style={styles.adaptiveBody}>
                {instructionStyle === "visual_first"
                  ? `Follow the object and do one small action at a time.`
                  : profileGuidance.body}
              </Text>
            </View>
          )}

          <View style={styles.supportCard}>
            {!!independenceGuidance.body && (
              <View style={styles.independencePlanBox}>
                <Text style={styles.independencePlanTitle}>{independenceGuidance.title}</Text>
                <Text style={styles.independencePlanBody}>{independenceGuidance.body}</Text>
              </View>
            )}
            <Text style={styles.supportTitle}>{routineUiText(voiceLanguage, "how_much_help")}</Text>
            <View style={styles.supportRow}>
              {SUPPORT_LEVEL_OPTIONS.map((option) => {
                const selected = promptLevelUsed === option.value;
                return (
                  <Pressable
                    key={option.value}
                    style={[styles.supportChip, selected && styles.supportChipActive]}
                    onPress={() => setPromptLevelUsed(option.value)}
                  >
                    <Text
                      style={[
                        styles.supportChipText,
                        selected && styles.supportChipTextActive,
                      ]}
                    >
                      {supportLevelLabel(voiceLanguage, option.value)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={styles.supportTitle}>{routineUiText(voiceLanguage, "what_helped")}</Text>
            <View style={styles.supportRow}>
              {SUPPORT_NOTE_OPTIONS.map((option) => {
                const selected = supportNoteTags.includes(option.value);
                return (
                  <Pressable
                    key={option.value}
                    style={[styles.supportChip, selected && styles.supportChipActive]}
                    onPress={() =>
                      setSupportNoteTags((current) =>
                        current.includes(option.value)
                          ? current.filter((value) => value !== option.value)
                          : [...current, option.value]
                      )
                    }
                  >
                    <Text
                      style={[
                        styles.supportChipText,
                        selected && styles.supportChipTextActive,
                      ]}
                    >
                      {supportNoteLabel(voiceLanguage, option.value)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {!!activeMicroAction?.say && (
            <Text style={styles.microActionLine}>
              {routineUiText(voiceLanguage, "now")}: {instructionStyle === "visual_first"
                ? `${activeMicroAction.objectLabel} â€¢ ${activeMicroAction.say}`
                : activeMicroAction.say}
            </Text>
          )}

          <View style={styles.timerRow}>
            <View style={styles.timerPill}>
              <Text style={styles.timerTxt}>
                {teachMode ? (voiceLanguage === "fi-FI" ? "Lapsen tahdissa" : "Child-paced") : formatMMSS(remainingSec)}
              </Text>
            </View>

            <View style={styles.progressPill}>
              <Text style={styles.progressTxt}>
                {teachMode ? `${progressLabel} â€¢ ${teachingPhaseLabel(voiceLanguage, teachingPhase)}` : progressLabel}
              </Text>
            </View>
          </View>

          <View style={styles.controlsRow}>
            <Pressable style={[styles.smallBtn, stepIndex === 0 && { opacity: 0.4 }]} onPress={onPrev}>
              <Text style={styles.smallBtnTxt}>{routineUiText(voiceLanguage, "back")}</Text>
            </Pressable>

            <Pressable style={[styles.primaryBtnWide, praiseOpen && { opacity: 0.5 }]} onPress={onStartPause}>
              <Text style={styles.primaryWideTxt}>
                {teachMode
                  ? isRunning
                    ? routineUiText(voiceLanguage, "pause")
                    : teachingPhase === "learn"
                      ? (voiceLanguage === "fi-FI" ? "Aloita vaihe" : "Start step")
                      : (voiceLanguage === "fi-FI" ? "Jatka rauhassa" : "Resume softly")
                  : isRunning
                    ? routineUiText(voiceLanguage, "pause")
                    : adaptiveSupport.helperTone === "gentle"
                      ? routineUiText(voiceLanguage, "start_gently")
                      : routineUiText(voiceLanguage, "start")}
              </Text>
            </Pressable>

            {teachMode ? (
              <Pressable style={styles.smallBtn} onPress={onShowMeAgain}>
                <Text style={styles.smallBtnTxt}>
                  {voiceLanguage === "fi-FI" ? "Nayta uudelleen" : "Show me again"}
                </Text>
              </Pressable>
            ) : (
              <Pressable style={[styles.smallBtn, stepIndex >= steps.length - 1 && { opacity: 0.4 }]} onPress={onNext}>
                <Text style={styles.smallBtnTxt}>{routineUiText(voiceLanguage, "next")}</Text>
              </Pressable>
            )}
          </View>

          <View style={styles.controlsRow2}>
            <Pressable style={styles.ghostBtn} onPress={onResetStep}>
              <Text style={styles.ghostTxt}>{routineUiText(voiceLanguage, "restart_step")}</Text>
            </Pressable>

            <Pressable style={styles.ghostBtn} onPress={() => setVoiceOn((v) => !v)}>
              <Text style={styles.ghostTxt}>{voiceOn ? routineUiText(voiceLanguage, "voice_on") : routineUiText(voiceLanguage, "voice_off")}</Text>
            </Pressable>

            <Pressable style={styles.doneBtn} onPress={onCompleteStepNow}>
              <Text style={styles.doneTxt}>
                {teachMode ? (voiceLanguage === "fi-FI" ? "Mina tein sen" : "I did it") : routineUiText(voiceLanguage, "done")}
              </Text>
            </Pressable>
          </View>
        </View>
        ) : null}

        {!minimalDailyMissionView ? (
        <Text style={styles.section}>{routineUiText(voiceLanguage, "steps")}</Text>
        ) : null}

        {!minimalDailyMissionView ? (
        <View style={{ gap: 10, paddingBottom: 24 }}>
          {steps.map((s, idx) => {
            const active = idx === stepIndex;
            return (
              <Pressable
                key={s.id}
                onPress={() => resetToStep(idx)}
                style={[styles.stepRow, active && styles.stepRowActive]}
              >
                <Text style={[styles.stepRowNum, active && styles.stepRowNumActive]}>{idx + 1}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.stepRowTitle, active && styles.stepRowTitleActive]}>{s.title}</Text>
                  <Text style={styles.stepRowMeta}>
                    {clamp(Number(s.minutes) || 1, 1, 60)}m{!!s.tip ? ` â€¢ ${s.tip}` : ""}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>
        ) : null}
      </ScrollView>

      <Modal visible={praiseOpen} transparent animationType="fade" onRequestClose={() => {}}>
        <View style={styles.backdrop}>
          <View style={[styles.praiseCard, isFinalStep && styles.praiseCardFinal]}>
            <YimmaMascot pose="celebrate" size={130} />
            {showHardStepCompletionCue ? (
              <Animated.View
                style={[
                  styles.hardStepDoneCue,
                  {
                    opacity: hardStepDoneCueFade,
                    transform: [{ scale: hardStepDoneCueScale }],
                  },
                ]}
              >
                <View style={styles.hardStepDoneCueDot} />
                <Text style={styles.hardStepDoneCueText}>
                  {voiceLanguage === "fi-FI"
                    ? sensoryMode === "low_stimulation"
                      ? "Vaikea osa valmis"
                      : "Vaikea osa on nyt valmis"
                    : sensoryMode === "low_stimulation"
                      ? "Hard part done"
                      : "The hard part is done now"}
                </Text>
              </Animated.View>
            ) : null}

            <Text style={styles.praiseTitle}>
              {isFinalStep ? routineUiText(voiceLanguage, "routine_complete_title") : praiseLine}
            </Text>
            <Text style={styles.praiseImpact}>
              {isFinalStep ? routineUiText(voiceLanguage, "routine_complete_hint") : impactLine}
            </Text>

            {isFinalStep ? (
              <View style={styles.finalRewardCard}>
                <View style={styles.finalRewardHeader}>
                  <Text style={styles.finalRewardTitle}>{routineUiText(voiceLanguage, "reward_trail")}</Text>
                  <Text style={styles.finalRewardMeta}>
                    {rewardTokens.filter(Boolean).length}/{rewardTokens.length} {routineUiText(voiceLanguage, "trail_goal")}
                  </Text>
                </View>
                <View style={styles.finalRewardRow}>
                  {rewardTokens.map((filled, idx) => (
                    <View
                      key={`final_reward_${idx}`}
                      style={[styles.finalRewardToken, filled && styles.finalRewardTokenFilled]}
                    >
                      <Text style={[styles.finalRewardTokenText, filled && styles.finalRewardTokenTextFilled]}>
                        {filled ? "+" : "o"}
                      </Text>
                    </View>
                  ))}
                </View>
                <Text style={styles.finalRewardHint}>{routineUiText(voiceLanguage, "celebration_ready")}</Text>
              </View>
            ) : null}

            <View style={{ height: 10 }} />

            <Pressable style={styles.continueBtn} onPress={onContinueAfterPraise}>
              <Text style={styles.continueTxt}>{isFinalStep ? routineUiText(voiceLanguage, "finish_routine") : routineUiText(voiceLanguage, "continue")}</Text>
            </Pressable>

            <Text style={styles.praiseHint}>
              {isFinalStep ? routineUiText(voiceLanguage, "routine_complete_hint") : routineUiText(voiceLanguage, "praise_hint")}
            </Text>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F9FAFB" },
  pageContent: { padding: 16 },
  pageContentMinimal: { padding: 12, paddingBottom: 20 },

  topRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  title: { fontSize: 22, fontWeight: "900", color: "#111827" },
  sub: { marginTop: 4, color: "#6B7280", fontWeight: "700" },
  sourceLine: { marginTop: 6, color: "#374151", fontWeight: "800", fontSize: 12 },
  sourceSub: { marginTop: 4, color: "#6B7280", fontWeight: "700", fontSize: 12 },

  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    alignItems: "center",
    justifyContent: "center",
  },
  iconBtnOverlay: {
    position: "absolute",
    top: 6,
    right: 6,
    zIndex: 5,
    width: 34,
    height: 34,
    borderRadius: 12,
    backgroundColor: "rgba(255,255,255,0.82)",
    borderColor: "rgba(229,231,235,0.72)",
  },
  iconBtnTxt: { fontWeight: "900", color: "#111827", fontSize: 16 },

  mediaCard: {
    marginTop: 12,
    backgroundColor: "#fff",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    overflow: "hidden",
    minHeight: 220,
    alignItems: "center",
    justifyContent: "center",
  },
  mediaCardMinimal: {
    marginTop: 0,
    borderRadius: 24,
    alignItems: "stretch",
    justifyContent: "flex-start",
  },
  minimalChildStack: {
    marginTop: 10,
    gap: 10,
  },
  minimalBottomRow: {
    flexDirection: "row",
    gap: 10,
    alignItems: "stretch",
  },
  minimalAgencyRow: {
    flexDirection: "row",
    gap: 8,
    alignItems: "stretch",
    flexWrap: "wrap",
  },
  minimalAgencyRevealWrap: {
    flex: 1,
    minWidth: 132,
    flexDirection: "row",
    gap: 8,
    alignItems: "stretch",
  },
  minimalAgencyBtn: {
    flex: 1,
    minWidth: 132,
    minHeight: 44,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#D6DAF5",
    backgroundColor: "#F8FAFF",
    paddingVertical: 10,
    paddingHorizontal: 10,
    justifyContent: "center",
  },
  minimalAgencyTxt: {
    color: "#334155",
    fontWeight: "800",
    fontSize: 11,
    textAlign: "center",
  },
  minimalTeachPanel: {
    borderRadius: 18,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E8EAF6",
    paddingVertical: 12,
    paddingHorizontal: 14,
    gap: 6,
  },
  minimalTeachStepLabel: {
    color: "#4338CA",
    fontWeight: "900",
    fontSize: 11,
    textTransform: "uppercase",
    letterSpacing: 0.6,
    textAlign: "center",
  },
  minimalRememberedChip: {
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 999,
    paddingVertical: 4,
    paddingHorizontal: 10,
    backgroundColor: "#ECFDF5",
    borderWidth: 1,
    borderColor: "#A7F3D0",
  },
  minimalRememberedChipRefreshing: {
    backgroundColor: "#FFF7ED",
    borderColor: "#FED7AA",
  },
  minimalRememberedChipSuccess: {
    backgroundColor: "#DCFCE7",
    borderColor: "#4ADE80",
    transform: [{ scale: 1.03 }],
  },
  minimalRememberedChipIcon: {
    minWidth: 28,
    height: 18,
    borderRadius: 999,
    paddingHorizontal: 6,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  minimalRememberedChipIconText: {
    color: "#1E3A8A",
    fontWeight: "900",
    fontSize: 9,
    letterSpacing: 0.2,
  },
  minimalRememberedChipText: {
    color: "#047857",
    fontWeight: "900",
    fontSize: 10,
    letterSpacing: 0.2,
  },
  minimalRememberedChipTextRefreshing: {
    color: "#C2410C",
  },
  minimalRememberedContextText: {
    color: "#475569",
    fontSize: 10,
    fontWeight: "700",
  },
  minimalRememberedNudgeText: {
    color: "#1D4ED8",
    fontSize: 10,
    fontWeight: "700",
  },
  minimalTeachPrompt: {
    color: "#1F2937",
    fontWeight: "900",
    fontSize: 13,
    textAlign: "center",
  },
  minimalTeachBody: {
    color: "#4338CA",
    fontWeight: "800",
    fontSize: 12,
    textAlign: "center",
  },
  minimalTeachWhy: {
    color: "#6B7280",
    fontWeight: "700",
    fontSize: 12,
    lineHeight: 18,
    textAlign: "center",
  },
  minimalTeachBoost: {
    color: "#0F766E",
    fontWeight: "800",
    fontSize: 12,
    lineHeight: 18,
    textAlign: "center",
  },
  childMemoryCard: {
    marginTop: 2,
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderWidth: 1,
    gap: 6,
    alignItems: "center",
  },
  childMemoryCardSteady: {
    backgroundColor: "#F8FAFC",
    borderColor: "#CBD5E1",
  },
  childMemoryCardGrowing: {
    backgroundColor: "#EEF2FF",
    borderColor: "#C7D2FE",
  },
  childMemoryCardMastered: {
    backgroundColor: "#ECFDF5",
    borderColor: "#A7F3D0",
  },
  childMemoryCardSupport: {
    backgroundColor: "#FFF7ED",
    borderColor: "#FED7AA",
  },
  childMemoryTitle: {
    fontSize: 12,
    fontWeight: "900",
    color: "#0F172A",
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  childMemoryDots: {
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  childMemoryDot: {
    width: 12,
    height: 12,
    borderRadius: 999,
    backgroundColor: "#E2E8F0",
  },
  childMemoryDotActive: {
    transform: [{ scale: 1.02 }],
  },
  childMemoryDotSteady: {
    backgroundColor: "#64748B",
  },
  childMemoryDotGrowing: {
    backgroundColor: "#6366F1",
  },
  childMemoryDotMastered: {
    backgroundColor: "#10B981",
  },
  childMemoryDotSupport: {
    backgroundColor: "#F59E0B",
  },
  childMemoryBody: {
    color: "#475569",
    fontSize: 12,
    fontWeight: "700",
    lineHeight: 17,
    textAlign: "center",
  },
  companionCard: {
    borderRadius: 16,
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderWidth: 1,
    gap: 4,
    alignItems: "center",
  },
  companionCardSteady: {
    backgroundColor: "#F8FAFC",
    borderColor: "#CBD5E1",
  },
  companionCardGentle: {
    backgroundColor: "#FFF7ED",
    borderColor: "#FED7AA",
  },
  companionCardSupport: {
    backgroundColor: "#EEF2FF",
    borderColor: "#C7D2FE",
  },
  companionTitle: {
    color: "#0F172A",
    fontSize: 12,
    fontWeight: "900",
    textTransform: "uppercase",
    textAlign: "center",
    letterSpacing: 0.4,
  },
  companionBody: {
    color: "#475569",
    fontSize: 12,
    lineHeight: 18,
    textAlign: "center",
    fontWeight: "700",
  },
  companionTranslation: {
    color: "#4338CA",
    fontSize: 12,
    lineHeight: 18,
    textAlign: "center",
    fontWeight: "800",
  },
  companionReassurance: {
    color: "#0F766E",
    fontSize: 12,
    lineHeight: 17,
    textAlign: "center",
    fontWeight: "800",
  },
  companionAdvocacy: {
    color: "#7C3AED",
    fontSize: 11,
    lineHeight: 17,
    textAlign: "center",
    fontWeight: "800",
  },
  companionMemory: {
    color: "#1D4ED8",
    fontSize: 11,
    lineHeight: 17,
    textAlign: "center",
    fontWeight: "700",
  },
  companionRecovery: {
    color: "#6B7280",
    fontSize: 11,
    lineHeight: 17,
    textAlign: "center",
    fontWeight: "700",
  },
  childMemoryMeta: {
    color: "#2563EB",
    fontSize: 11,
    fontWeight: "800",
    lineHeight: 16,
    textAlign: "center",
  },
  childMemoryMetaBtn: {
    alignSelf: "stretch",
  },
  rememberedShelfCard: {
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#F8FAFC",
    gap: 8,
  },
  rememberedShelfCardFocused: {
    borderColor: "#93C5FD",
    backgroundColor: "#EFF6FF",
  },
  rememberedShelfCardPulse: {
    borderColor: "#60A5FA",
    backgroundColor: "#DBEAFE",
    shadowColor: "#60A5FA",
    shadowOpacity: 0.18,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  rememberedShelfTitle: {
    color: "#334155",
    fontSize: 11,
    fontWeight: "900",
    textTransform: "uppercase",
    letterSpacing: 0.4,
    textAlign: "center",
  },
  rememberedShelfRow: {
    flexDirection: "row",
    gap: 8,
  },
  rememberedSkillPill: {
    flex: 1,
    minHeight: 62,
    borderRadius: 12,
    paddingVertical: 8,
    paddingHorizontal: 8,
    borderWidth: 1,
    gap: 4,
    justifyContent: "center",
  },
  rememberedSkillPillSteady: {
    backgroundColor: "#FFFFFF",
    borderColor: "#CBD5E1",
  },
  rememberedSkillPillGrowing: {
    backgroundColor: "#EEF2FF",
    borderColor: "#C7D2FE",
  },
  rememberedSkillPillMastered: {
    backgroundColor: "#ECFDF5",
    borderColor: "#A7F3D0",
  },
  rememberedSkillName: {
    color: "#0F172A",
    fontSize: 11,
    fontWeight: "900",
    textAlign: "center",
  },
  rememberedSkillBody: {
    color: "#475569",
    fontSize: 10,
    fontWeight: "700",
    lineHeight: 14,
    textAlign: "center",
  },
  rememberedSkillMeta: {
    color: "#1D4ED8",
    fontSize: 10,
    fontWeight: "800",
    textAlign: "center",
  },
  rememberedSkillAction: {
    color: "#2563EB",
    fontSize: 10,
    fontWeight: "900",
    textAlign: "center",
  },
  video: { width: "100%", height: 230, backgroundColor: "#000" },
  image: { width: "100%", height: 230, backgroundColor: "#fff" },
  videoMinimal: { height: "100%" },
  imageMinimal: { height: "100%" },
  minimalControlsWrap: {
    gap: 10,
    paddingBottom: 6,
  },
  minimalVoiceBtn: {
    flex: 0.95,
    minHeight: 52,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  minimalVoiceTxt: {
    fontWeight: "900",
    color: "#111827",
    fontSize: 12,
    textAlign: "center",
  },
  minimalDoneBtn: {
    flex: 1.25,
    minHeight: 56,
    paddingVertical: 14,
    paddingHorizontal: 18,
    borderRadius: 18,
    backgroundColor: "#0F766E",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#0F766E",
    shadowOpacity: 0.18,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 5 },
    elevation: 3,
  },
  minimalDoneTxt: {
    fontWeight: "900",
    color: "#FFFFFF",
    fontSize: 15,
    textAlign: "center",
  },

  objectsCard: {
    marginTop: 12,
    backgroundColor: "#fff",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    paddingVertical: 12,
  },
  objectsTitle: {
    paddingHorizontal: 12,
    fontSize: 13,
    fontWeight: "900",
    color: "#111827",
  },
  objectsRow: {
    paddingHorizontal: 12,
    paddingTop: 10,
    gap: 10,
  },
  objectPill: {
    width: 96,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#F9FAFB",
    padding: 8,
    alignItems: "center",
  },
  objectImage: {
    width: 54,
    height: 54,
  },
  objectLabel: {
    marginTop: 6,
    fontSize: 11,
    fontWeight: "900",
    color: "#111827",
    textAlign: "center",
  },
  objectCategory: {
    marginTop: 2,
    fontSize: 10,
    fontWeight: "700",
    color: "#6B7280",
    textAlign: "center",
  },

  stepCard: {
    marginTop: 12,
    backgroundColor: "#fff",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    padding: 14,
    gap: 10,
  },
  stepTitle: { fontSize: 18, fontWeight: "900", color: "#111827" },
  stepTip: { color: "#6B7280", fontWeight: "700", lineHeight: 18 },
  phaseRow: {
    flexDirection: "row",
    gap: 8,
    flexWrap: "wrap",
  },
  phaseChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: "#F3F4F6",
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  phaseChipActive: {
    backgroundColor: "#DBEAFE",
    borderColor: "#93C5FD",
  },
  phaseChipText: {
    color: "#4B5563",
    fontWeight: "900",
    fontSize: 12,
  },
  phaseChipTextActive: {
    color: "#1D4ED8",
  },
  adaptiveCard: {
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    gap: 6,
  },
  adaptiveCardNeutral: {
    backgroundColor: "#F8FAFC",
    borderColor: "#E2E8F0",
  },
  adaptiveCardGentle: {
    backgroundColor: "#EFF6FF",
    borderColor: "#BFDBFE",
  },
  adaptiveCardCelebrate: {
    backgroundColor: "#ECFDF5",
    borderColor: "#A7F3D0",
  },
  pauseSupportCard: {
    backgroundColor: "#F5F3FF",
    borderColor: "#DDD6FE",
  },
  hesitationSupportCard: {
    backgroundColor: "#FFF7ED",
    borderColor: "#FED7AA",
  },
  profilePlanCard: {
    backgroundColor: "#FFF7ED",
    borderColor: "#FDBA74",
  },
  profilePlanCardVisual: {
    backgroundColor: "#F8FAFC",
    borderColor: "#CBD5E1",
  },
  teachingCard: {
    backgroundColor: "#EEF2FF",
    borderColor: "#C7D2FE",
  },
  whyCard: {
    backgroundColor: "#ECFEFF",
    borderColor: "#A5F3FC",
  },
  boostCard: {
    backgroundColor: "#FEF3C7",
    borderColor: "#FCD34D",
  },
  adaptiveTitle: {
    fontSize: 13,
    fontWeight: "900",
    color: "#0F172A",
  },
  adaptiveBody: {
    color: "#475569",
    fontWeight: "700",
    lineHeight: 18,
  },
  supportCard: {
    padding: 10,
    borderRadius: 14,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    gap: 8,
  },
  independencePlanBox: {
    padding: 10,
    borderRadius: 12,
    backgroundColor: "#EEF2FF",
    borderWidth: 1,
    borderColor: "#C7D2FE",
    gap: 4,
  },
  independencePlanTitle: {
    color: "#3730A3",
    fontWeight: "800",
    fontSize: 12,
  },
  independencePlanBody: {
    color: "#4338CA",
    fontSize: 12,
    lineHeight: 17,
  },
  supportTitle: {
    color: "#475569",
    fontWeight: "800",
    fontSize: 12,
  },
  supportRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  supportChip: {
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    backgroundColor: "#FFFFFF",
  },
  supportChipActive: {
    backgroundColor: "#DBEAFE",
    borderColor: "#60A5FA",
  },
  supportChipText: {
    color: "#334155",
    fontSize: 12,
    fontWeight: "800",
  },
  supportChipTextActive: {
    color: "#1D4ED8",
  },
  microActionLine: {
    color: "#4338CA",
    fontWeight: "800",
    lineHeight: 18,
  },

  timerRow: { flexDirection: "row", gap: 10, alignItems: "center" },
  timerPill: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: "#111827",
  },
  timerTxt: { color: "#fff", fontWeight: "900", fontSize: 14 },

  progressPill: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: "#F3F4F6",
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  progressTxt: { color: "#111827", fontWeight: "900", fontSize: 12 },

  controlsRow: { flexDirection: "row", gap: 10, alignItems: "center" },
  smallBtn: {
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 14,
    backgroundColor: "rgba(0,0,0,0.06)",
  },
  smallBtnTxt: { fontWeight: "900", color: "#111827" },

  primaryBtnWide: {
    flex: 1,
    backgroundColor: "#111827",
    paddingVertical: 12,
    borderRadius: 14,
    alignItems: "center",
  },
  primaryWideTxt: { color: "#fff", fontWeight: "900" },

  controlsRow2: { flexDirection: "row", gap: 10, alignItems: "center" },
  ghostBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#fff",
    alignItems: "center",
  },
  ghostTxt: { fontWeight: "900", color: "#111827", fontSize: 12 },

  doneBtn: {
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 14,
    backgroundColor: "#0F766E",
    alignItems: "center",
  },
  doneTxt: { fontWeight: "900", color: "#fff", fontSize: 12 },

  section: { marginTop: 14, marginBottom: 8, color: "#6B7280", fontWeight: "900", letterSpacing: 1 },

  stepRow: {
    flexDirection: "row",
    gap: 10,
    alignItems: "center",
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#fff",
  },
  stepRowActive: { borderColor: "#111827", backgroundColor: "#F3F4F6" },
  stepRowNum: {
    width: 26,
    height: 26,
    borderRadius: 999,
    backgroundColor: "#F3F4F6",
    textAlign: "center",
    textAlignVertical: "center",
    fontWeight: "900",
    color: "#111827",
  },
  stepRowNumActive: { backgroundColor: "#111827", color: "#fff" },
  stepRowTitle: { fontWeight: "900", color: "#111827" },
  stepRowTitleActive: { color: "#111827" },
  stepRowMeta: { marginTop: 4, color: "#6B7280", fontWeight: "700", fontSize: 12 },

  card: {
    marginTop: 12,
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  cardTitle: { fontSize: 16, fontWeight: "900", color: "#111827" },
  cardBody: { marginTop: 6, color: "#6B7280", fontWeight: "700" },

  primaryBtn: {
    marginTop: 12,
    backgroundColor: "#111827",
    paddingVertical: 14,
    borderRadius: 16,
    alignItems: "center",
  },
  primaryTxt: { color: "#fff", fontWeight: "900" },

  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.35)",
    alignItems: "center",
    justifyContent: "center",
    padding: 18,
  },
  praiseCard: {
    width: "100%",
    maxWidth: 420,
    backgroundColor: "#fff",
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    alignItems: "center",
  },
  praiseCardFinal: {
    backgroundColor: "#FFF9ED",
    borderColor: "#F3D6A4",
    shadowColor: "#E7B35A",
    shadowOpacity: 0.22,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 },
    elevation: 8,
  },
  praiseTitle: { marginTop: 6, fontSize: 18, fontWeight: "900", color: "#111827", textAlign: "center" },
  praiseImpact: { marginTop: 6, color: "#6B7280", fontWeight: "800", textAlign: "center" },
  finalRewardCard: {
    marginTop: 12,
    width: "100%",
    borderRadius: 18,
    backgroundColor: "rgba(255,255,255,0.82)",
    borderWidth: 1,
    borderColor: "#F3D6A4",
    paddingVertical: 12,
    paddingHorizontal: 14,
    alignItems: "center",
    gap: 10,
  },
  finalRewardHeader: {
    width: "100%",
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
  finalRewardTitle: {
    fontSize: 11,
    fontWeight: "900",
    color: "#B45309",
    textTransform: "uppercase",
    letterSpacing: 0.8,
  },
  finalRewardMeta: {
    fontSize: 11,
    fontWeight: "900",
    color: "#92400E",
  },
  finalRewardRow: {
    width: "100%",
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 8,
  },
  finalRewardToken: {
    width: 30,
    height: 30,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.92)",
    borderWidth: 1,
    borderColor: "#FCD34D",
    alignItems: "center",
    justifyContent: "center",
  },
  finalRewardTokenFilled: {
    backgroundColor: "#FDE68A",
    borderColor: "#F59E0B",
  },
  finalRewardTokenText: {
    fontSize: 12,
    fontWeight: "900",
    color: "#B45309",
  },
  finalRewardTokenTextFilled: {
    color: "#7C2D12",
  },
  finalRewardHint: {
    fontSize: 12,
    fontWeight: "800",
    color: "#92400E",
    textAlign: "center",
  },
  hardStepDoneCue: {
    marginTop: 8,
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 999,
    paddingVertical: 6,
    paddingHorizontal: 12,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#DBEAFE",
  },
  hardStepDoneCueDot: {
    width: 8,
    height: 8,
    borderRadius: 999,
    backgroundColor: "#60A5FA",
  },
  hardStepDoneCueText: {
    color: "#334155",
    fontSize: 11,
    fontWeight: "800",
    textAlign: "center",
  },
  nextPartSmallerCue: {
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 999,
    paddingVertical: 6,
    paddingHorizontal: 12,
    backgroundColor: "#EFF6FF",
    borderWidth: 1,
    borderColor: "#BFDBFE",
  },
  nextPartSmallerCueDot: {
    width: 8,
    height: 8,
    borderRadius: 999,
    backgroundColor: "#93C5FD",
  },
  nextPartSmallerCueText: {
    color: "#1E3A8A",
    fontSize: 11,
    fontWeight: "800",
    textAlign: "center",
  },

  continueBtn: {
    marginTop: 8,
    width: "100%",
    backgroundColor: "#111827",
    paddingVertical: 14,
    borderRadius: 16,
    alignItems: "center",
  },
  continueTxt: { color: "#fff", fontWeight: "900" },
  praiseHint: { marginTop: 10, color: "#6B7280", fontWeight: "700", fontSize: 12, textAlign: "center" },
});




