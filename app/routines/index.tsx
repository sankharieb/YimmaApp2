// app/routines/index.tsx
// ✅ FULL FILE — Caregiver Mission Assignment (v5.0)
// ✅ FIX: assigning a new mission APPENDS to today's mission list instead of overwriting it
// ✅ FIX: approving edits replaces only that routine's missions, not all daily missions
// ✅ FIX: live mission summary now reflects the currently active caregiver routine only
// ✅ IMPROVE: homework mission breakdown is more educational and child-friendly
// ✅ Keeps Live Mission + Progress dashboard
// ✅ Keeps AI mission assignment as primary flow
// ✅ Keeps advanced manual editing as secondary flow

import AsyncStorage from "@react-native-async-storage/async-storage";
import { useFocusEffect } from "@react-navigation/native";
import * as ImagePicker from "expo-image-picker";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import {
  deleteRoutine,
  loadRoutines,
  upsertRoutine,
  type Routine,
  type RoutineStep,
  type StepMedia,
} from "../../ai/routinesStore";
import {
  loadSharedChildProfile,
  saveSharedChildProfile,
} from "../../domain/childProfileSpine";
import {
  inferRoutineVisualPlan,
  type RoutineActionId,
  type RoutineSceneId,
} from "../../ai/routineVisuals";
import type { CompanionTeachingToolPlan } from "../../ai/companionTool";
import {
  buildStructuredCompanionPlan,
  buildStructuredCompanionPlanAsync,
  type CompanionPlannerMode,
} from "../../ai/companionPlanner";
import type {
  YimmaCompanionWarningPreference,
  YimmaCompanionWarningRule,
} from "../../domain/coreSpine";
import { loadCaregiverSettings } from "../../domain/caregiverSettingsSpine";

const DAILY_MISSIONS_KEY = "yimma.dailyMissions.v1";
const ACTIVE_ROUTINE_KEY = "yimma.activeRoutine.v1";

const uid = () => Math.random().toString(36).slice(2) + Date.now().toString(36);

type MissionTemplate = {
  key: string;
  title: string;
  sub: string;
  mode: "autism" | "growth";
  prompt: string;
};

type DailyMissionStatus = "ACTIVE" | "TODO" | "DONE";

type DailyMission = {
  id: string;
  title: string;
  minutes: number;
  tip?: string;
  status: DailyMissionStatus;
  source: string;
  routineId: string;
  stepId: string;
  startStepIndex: number;
  createdAt: number;
  startedAt?: number;
  completedAt?: number;
  narration?: string;
  mediaKind?: "image" | "video" | null;
};

type DailyMissionStore = {
  version: number;
  byDay: Record<string, DailyMission[]>;
};

type LiveMissionSummary = {
  routine: Routine | null;
  totalSteps: number;
  doneSteps: number;
  activeSteps: number;
  todoSteps: number;
  statusLabel: "Not Started" | "In Progress" | "Completed";
  currentStepTitle: string;
};

const QUICK_STARTS: MissionTemplate[] = [
  {
    key: "brush_teeth",
    title: "Brush Teeth",
    sub: "Daily hygiene mission",
    mode: "autism",
    prompt: "Brush teeth",
  },
  {
    key: "bathroom",
    title: "Use the Bathroom",
    sub: "Toilet + handwashing",
    mode: "autism",
    prompt: "Use the bathroom",
  },
  {
    key: "school",
    title: "Get Ready for School",
    sub: "Morning readiness mission",
    mode: "autism",
    prompt: "Get ready for school",
  },
  {
    key: "homework",
    title: "Do Homework",
    sub: "Simple school focus mission",
    mode: "growth",
    prompt: "Do homework",
  },
  {
    key: "clean_room",
    title: "Clean Room",
    sub: "Pick up and organize",
    mode: "growth",
    prompt: "Clean your room",
  },
];

const STEP_DIFFICULTY_OPTIONS: Array<{
  value: NonNullable<RoutineStep["difficulty"]>;
  label: string;
}> = [
  { value: "too_hard", label: "Too hard" },
  { value: "just_right", label: "Just right" },
  { value: "too_easy", label: "Too easy" },
];

const STEP_SUPPORT_OPTIONS = [
  { value: "visual_cue", label: "Visual cue" },
  { value: "extra_time", label: "Extra time" },
  { value: "break_needed", label: "Break needed" },
  { value: "modeled_first", label: "Modeled first" },
  { value: "transition_hard", label: "Transition hard" },
  { value: "calming_helped", label: "Calming helped" },
] as const;

const STEP_ACTION_OPTIONS: Array<{ value: RoutineActionId; label: string }> = [
  { value: "brush_teeth", label: "Brush Teeth" },
  { value: "wash_hands", label: "Wash Hands" },
  { value: "bathroom_toilet", label: "Bathroom" },
  { value: "get_dressed", label: "Get Dressed" },
  { value: "shoes_backpack", label: "Shoes + Backpack" },
  { value: "snack_drink", label: "Snack + Drink" },
  { value: "calm_breathing", label: "Calm Breathing" },
  { value: "wake_up", label: "Wake Up" },
  { value: "cleanup_toys", label: "Cleanup" },
  { value: "homework_focus", label: "Homework" },
  { value: "generic", label: "Generic" },
];

const STEP_SCENE_OPTIONS: Array<{ value: RoutineSceneId; label: string }> = [
  { value: "bathroom", label: "Bathroom" },
  { value: "bedroom", label: "Bedroom" },
  { value: "classroom", label: "Classroom" },
  { value: "kitchen", label: "Kitchen" },
  { value: "calm_corner", label: "Calm Corner" },
  { value: "cleanup_zone", label: "Cleanup Zone" },
];

function todayKey() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function cleanText(v: string, max = 160) {
  return String(v || "").replace(/\s+/g, " ").trim().slice(0, max);
}

function summarizeSteps(steps: RoutineStep[]) {
  if (!steps.length) return "No steps yet";
  if (steps.length === 1) return steps[0].title;
  if (steps.length === 2) return `${steps[0].title} • ${steps[1].title}`;
  return `${steps[0].title} • ${steps[1].title} • +${steps.length - 2} more`;
}

function suggestNarration(title: string, tip?: string) {
  const t = cleanText(title, 90);
  const p = cleanText(tip || "", 160);

  if (p) return `Step: ${t}. ${p} Take your time. When finished, tap Done.`;
  return `Step: ${t}. Take your time. When finished, tap Done.`;
}

function formatSupportTag(tag: string) {
  switch (tag) {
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
      return tag.replace(/_/g, " ");
  }
}

function difficultyLabel(value?: RoutineStep["difficulty"]) {
  switch (value) {
    case "too_hard":
      return "Too hard";
    case "too_easy":
      return "Too easy";
    default:
      return "Just right";
  }
}

function actionLabel(value?: RoutineActionId) {
  return STEP_ACTION_OPTIONS.find((option) => option.value === value)?.label || "Auto";
}

function sceneLabel(value?: RoutineSceneId) {
  return STEP_SCENE_OPTIONS.find((option) => option.value === value)?.label || "Auto";
}

function plannerModeLabel(value?: CompanionTeachingToolPlan["plannerMode"]) {
  return value === "cloud_structured" ? "Cloud structured" : "Local structured";
}

type CompanionPlanWarning = {
  id: YimmaCompanionWarningRule;
  field: "teachLine" | "bodyCue" | "completionCue";
  message: string;
};

type WarningDecisionState = {
  rule: YimmaCompanionWarningRule;
  previousPreference?: YimmaCompanionWarningPreference;
  nextPreference: YimmaCompanionWarningPreference;
};

function buildCompanionPlanPreview(
  plan: CompanionTeachingToolPlan | null | undefined
): CompanionTeachingToolPlan | null {
  if (!plan) return null;
  return {
    ...plan,
    plannerMode: plan.plannerMode || "local_structured",
    locked: Boolean(plan.locked),
    caregiverEdited: Boolean(plan.caregiverEdited),
  };
}

function countWords(value?: string) {
  return cleanText(value || "", 400)
    .split(" ")
    .filter(Boolean).length;
}

function assessCompanionPlanRisks(plan: CompanionTeachingToolPlan | null | undefined) {
  if (!plan) return [] as CompanionPlanWarning[];

  const warnings: CompanionPlanWarning[] = [];
  const teach = cleanText(plan.teachLine, 260).toLowerCase();
  const bodyCue = cleanText(plan.bodyCue, 220).toLowerCase();
  const completion = cleanText(plan.completionCue, 180).toLowerCase();
  const combinedWords =
    countWords(plan.teachLine) + countWords(plan.bodyCue) + countWords(plan.completionCue);

  const abstractTerms = [
    "do this",
    "keep going",
    "be good",
    "behave",
    "get ready",
    "continue",
    "try your best",
    "finish up",
  ];

  const concreteMarkers = [
    "hand",
    "arm",
    "teeth",
    "mouth",
    "brush",
    "sink",
    "soap",
    "shirt",
    "pants",
    "chair",
    "line",
    "teacher",
    "look",
    "move",
    "lift",
    "hold",
    "put",
    "touch",
  ];
  const bodyMovementMarkers = [
    "move",
    "lift",
    "hold",
    "put",
    "touch",
    "reach",
    "bring",
    "turn",
    "press",
    "step",
    "walk",
    "rub",
    "brush",
    "raise",
    "look",
    "point",
    "stand",
    "sit",
  ];

  if (
    abstractTerms.some((term) => teach.includes(term) || bodyCue.includes(term)) ||
    !concreteMarkers.some((marker) => teach.includes(marker) || bodyCue.includes(marker))
  ) {
    warnings.push({
      id: "abstract_language",
      field: teach.includes("do this") || teach.includes("continue") ? "teachLine" : "bodyCue",
      message: "May be too abstract for a child who needs concrete body or object cues.",
    });
  }

  if (!bodyMovementMarkers.some((marker) => teach.includes(marker) || bodyCue.includes(marker))) {
    warnings.push({
      id: "not_enough_body_movement_language",
      field: "bodyCue",
      message: "May not give enough body-movement language for a child who needs motor planning help.",
    });
  }

  if (combinedWords > 42 || countWords(plan.teachLine) > 20) {
    warnings.push({
      id: "too_many_words",
      field: "teachLine",
      message: "May use too many words for low-language-load teaching.",
    });
  }

  const teachLineIdeaCount =
    (teach.match(/\b(and|then|after|next)\b/g) || []).length +
    (teach.match(/[,;:]/g) || []).length;
  if (teachLineIdeaCount >= 2 || teach.split(".").filter(Boolean).length > 2) {
    warnings.push({
      id: "too_many_ideas_in_teach_line",
      field: "teachLine",
      message: "Teach line may be carrying too many ideas at once for one small step.",
    });
  }

  if (
    countWords(plan.completionCue) < 4 ||
    !["when", "is", "are", "back", "up", "on", "in"].some((marker) =>
      completion.includes(marker)
    ) ||
    ["all done", "good job", "finished", "complete"].includes(completion)
  ) {
    warnings.push({
      id: "unclear_completion",
      field: "completionCue",
      message: "Completion cue may be unclear about what done looks like.",
    });
  }

  return warnings;
}

function step(title: string, minutes: number, tip?: string): RoutineStep {
  const safeTitle = cleanText(title, 90);
  const safeTip = cleanText(tip || "", 160) || undefined;
  const visualPlan = inferRoutineVisualPlan({
    title: safeTitle,
    tip: safeTip,
    narration: suggestNarration(safeTitle, safeTip),
  });
  const companionTeachingPlan = buildStructuredCompanionPlan({
    stepTitle: safeTitle,
    stepTip: safeTip,
    actionId: visualPlan.actionId,
    voiceLanguage: "en-US",
  });

  return {
    id: uid(),
    title: safeTitle,
    minutes: Math.max(1, Math.min(60, Math.floor(minutes || 1))),
    tip: safeTip,
    media: null,
    narration: suggestNarration(safeTitle, safeTip),
    actionId: visualPlan.actionId,
    sceneId: visualPlan.sceneId,
    companionTeachingPlan,
    originalCompanionTeachingPlan: companionTeachingPlan,
  };
}

function normalizeStatus(value: unknown): DailyMissionStatus {
  const v = String(value ?? "").trim().toUpperCase();
  if (v === "DONE") return "DONE";
  if (v === "ACTIVE") return "ACTIVE";
  return "TODO";
}

function sanitizeDailyMission(raw: any): DailyMission | null {
  if (!raw || typeof raw !== "object") return null;

  const title = String(raw.title ?? raw.text ?? "").trim();
  const routineId = String(raw.routineId ?? "").trim();
  const stepId = String(raw.stepId ?? "").trim();

  if (!title) return null;
  if (!routineId) return null;
  if (!stepId) return null;

  const minutes = Number(raw.minutes);
  const startStepIndex = Number(raw.startStepIndex ?? raw.stepIndex);
  const createdAt = Number(raw.createdAt);
  const startedAt = Number(raw.startedAt);
  const completedAt = Number(raw.completedAt);
  const mediaKindRaw = raw.mediaKind;

  return {
    id: String(raw.id ?? `${routineId}_${stepId}`),
    title,
    minutes: Number.isFinite(minutes) ? minutes : 1,
    tip: raw.tip ? String(raw.tip) : undefined,
    status: normalizeStatus(raw.status),
    source: String(raw.source ?? raw.routineName ?? "").trim() || "Routine",
    routineId,
    stepId,
    startStepIndex: Number.isFinite(startStepIndex) ? startStepIndex : 0,
    createdAt: Number.isFinite(createdAt) ? createdAt : Date.now(),
    startedAt: Number.isFinite(startedAt) ? startedAt : undefined,
    completedAt: Number.isFinite(completedAt) ? completedAt : undefined,
    narration: raw.narration ? String(raw.narration) : undefined,
    mediaKind: mediaKindRaw === "image" || mediaKindRaw === "video" ? mediaKindRaw : null,
  };
}

function normalizeDailyMissions(value: unknown): DailyMission[] {
  if (Array.isArray(value)) {
    return value.map(sanitizeDailyMission).filter(Boolean) as DailyMission[];
  }

  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;

    if (Array.isArray(record.missions)) {
      return record.missions.map(sanitizeDailyMission).filter(Boolean) as DailyMission[];
    }

    if (Array.isArray(record.items)) {
      return record.items.map(sanitizeDailyMission).filter(Boolean) as DailyMission[];
    }

    if (record.byDay && typeof record.byDay === "object") {
      const byDay = record.byDay as Record<string, unknown>;
      const today = byDay[todayKey()];
      if (Array.isArray(today)) {
        return today.map(sanitizeDailyMission).filter(Boolean) as DailyMission[];
      }
    }
  }

  return [];
}

async function readDailyMissionStore(): Promise<DailyMissionStore> {
  const raw = await AsyncStorage.getItem(DAILY_MISSIONS_KEY);
  const key = todayKey();

  if (!raw) {
    return { version: 2, byDay: { [key]: [] } };
  }

  try {
    const parsed = JSON.parse(raw);

    if (Array.isArray(parsed)) {
      return {
        version: 2,
        byDay: {
          [key]: normalizeDailyMissions(parsed),
        },
      };
    }

    if (parsed && typeof parsed === "object") {
      const byDayRaw = parsed.byDay && typeof parsed.byDay === "object" ? parsed.byDay : {};
      const nextByDay: Record<string, DailyMission[]> = {};

      Object.keys(byDayRaw).forEach((day) => {
        nextByDay[day] = normalizeDailyMissions((byDayRaw as Record<string, unknown>)[day]);
      });

      if (!nextByDay[key]) nextByDay[key] = [];

      return {
        version: Number(parsed.version) || 2,
        byDay: nextByDay,
      };
    }
  } catch {}

  return { version: 2, byDay: { [key]: [] } };
}

async function writeDailyMissionStore(store: DailyMissionStore) {
  await AsyncStorage.setItem(
    DAILY_MISSIONS_KEY,
    JSON.stringify({
      version: 2,
      byDay: store.byDay,
    })
  );
}

function buildMissionRoutine(taskInput: string, mode: "autism" | "growth"): Routine {
  const prompt = cleanText(taskInput, 120);
  const t = prompt.toLowerCase();
  const now = Date.now();

  let name = prompt;
  let steps: RoutineStep[] = [];

  if (t.includes("brush") && (t.includes("teeth") || t.includes("tooth"))) {
    name = "Brush Teeth";
    steps = [
      step("Go to the sink", 1, "Walk to the bathroom sink."),
      step("Pick up toothbrush", 1, "Hold the toothbrush in your hand."),
      step("Add toothpaste", 1, "Put a small dot of toothpaste on the brush."),
      step("Brush top teeth", 1, "Move gently across the top teeth."),
      step("Brush bottom teeth", 1, "Move gently across the bottom teeth."),
      step("Spit into sink", 1, "Spit the toothpaste into the sink."),
      step("Rinse mouth", 1, "Take water and rinse your mouth."),
      step("Put toothbrush back", 1, "Place the toothbrush where it belongs."),
    ];
  } else if (t.includes("bathroom") || t.includes("toilet") || t.includes("potty")) {
    name = "Use the Bathroom";
    steps = [
      step("Go to the toilet", 1, "Walk to the bathroom."),
      step("Pull clothes down", 1, "Lower pants or shorts carefully."),
      step("Sit on the toilet", 1, "Sit safely and calmly."),
      step("Use the toilet", 1, "Take your time and stay calm."),
      step("Use toilet paper", 1, "Wipe until clean."),
      step("Flush toilet", 1, "Press the handle or button."),
      step("Go to the sink", 1, "Walk to the sink after finishing."),
      step("Turn faucet on", 1, "Use a gentle amount of water."),
      step("Wet hands", 1, "Get both hands wet."),
      step("Use soap", 1, "Put soap on both hands."),
      step("Wash hands", 1, "Scrub front, back, and between fingers."),
      step("Rinse hands", 1, "Wash the soap away."),
      step("Turn faucet off", 1, "Shut the water off."),
      step("Dry hands", 1, "Use a towel to dry both hands."),
    ];
  } else if (t.includes("wash hands") || (t.includes("wash") && t.includes("hands"))) {
    name = "Wash Hands";
    steps = [
      step("Go to the sink", 1, "Stand close to the sink."),
      step("Turn faucet on", 1, "Use a gentle amount of water."),
      step("Wet hands", 1, "Get both hands wet."),
      step("Use soap", 1, "Put soap on your hands."),
      step("Scrub hands", 1, "Rub palms, fingers, thumbs, and wrists."),
      step("Rinse hands", 1, "Wash all the soap away."),
      step("Turn faucet off", 1, "Shut the water off."),
      step("Dry hands", 1, "Use a towel to dry both hands."),
    ];
  } else if (t.includes("dress") || t.includes("get dressed") || t.includes("put on clothes")) {
    name = "Get Dressed";
    steps = [
      step("Pick clothes", 2, "Choose the clothes for today."),
      step("Put on shirt", 2, "Find the neck hole and sleeves."),
      step("Put on pants", 2, "Step in one leg at a time."),
      step("Put on socks", 1, "Pull socks over both feet."),
      step("Put on shoes", 2, "Slide feet in and secure shoes."),
      step("Check you are ready", 1, "Make sure everything feels comfortable."),
    ];
  } else if (t.includes("school") || t.includes("get ready for school")) {
    name = "Get Ready for School";
    steps = [
      step("Get dressed", 5, "Put on school clothes."),
      step("Brush teeth", 3, "Clean top and bottom teeth."),
      step("Use bathroom", 4, "Finish bathroom and wash hands."),
      step("Put on shoes", 2, "Secure both shoes."),
      step("Pack backpack", 3, "Check folder, notebook, and lunch."),
      step("Take water bottle", 1, "Bring your water."),
      step("Go to the door", 1, "Stand ready to leave."),
    ];
  } else if (t.includes("homework") || t.includes("math homework") || t.includes("reading homework")) {
    name = prompt;
    steps = [
      step("Go to homework spot", 1, "Sit at the table or homework desk."),
      step("Take homework from backpack", 1, "Pull out your folder, paper, or workbook."),
      step("Get pencil and eraser", 1, "Place your tools where you can reach them."),
      step("Open to the homework page", 1, "Find the page you need to work on."),
      step("Read the first question", 2, "Look carefully at what the question asks."),
      step("Do the first problem", 3, "Finish just the first one."),
      step("Keep working one problem at a time", 8, "Go slowly and finish each problem in order."),
      step("Check your answers", 2, "Look back and make sure your work is complete."),
      step("Put homework back in folder", 1, "Place it back so it is ready for school."),
    ];
  } else if (t.includes("clean room") || t.includes("clean your room") || t.includes("tidy room")) {
    name = "Clean Room";
    steps = [
      step("Pick up toys", 4, "Put toys in the right place."),
      step("Put books away", 2, "Place books on shelf or table."),
      step("Put clothes in hamper", 2, "Move dirty clothes to hamper."),
      step("Throw trash away", 1, "Put trash in the trash can."),
      step("Check the floor", 1, "Look for anything still left out."),
      step("Celebrate clean room", 1, "Take a moment to feel proud."),
    ];
  } else if (t.includes("shower") || t.includes("take a shower")) {
    name = "Take a Shower";
    steps = [
      step("Go to bathroom", 1, "Bring towel and clean clothes."),
      step("Turn water on", 1, "Make sure the water feels okay."),
      step("Get body wet", 1, "Wet head, arms, and body."),
      step("Use shampoo", 2, "Wash hair gently."),
      step("Rinse hair", 1, "Wash shampoo out."),
      step("Use body wash", 2, "Clean arms, body, and legs."),
      step("Rinse body", 1, "Wash the soap away."),
      step("Turn water off", 1, "Shut the shower off."),
      step("Dry body", 2, "Use towel to get dry."),
      step("Put on clean clothes", 3, "Get dressed after shower."),
    ];
  } else {
    name = prompt;
    steps = [
      step(`Get ready for ${prompt}`, 1, "Take a breath and get the things you need."),
      step(`Do the first part of ${prompt}`, 3, "Start with the first small step."),
      step(`Keep going with ${prompt}`, 5, "Finish one small action at a time."),
      step(`Finish ${prompt}`, 2, "Check that the task is complete."),
    ];
  }

  return {
    id: uid(),
    name,
    mode,
    createdAt: now,
    updatedAt: now,
    steps,
  };
}

function toDailyMissions(routine: Routine, existingForRoutine?: DailyMission[]): DailyMission[] {
  const now = Date.now();
  const prior = Array.isArray(existingForRoutine) ? existingForRoutine : [];

  return routine.steps.map((s, idx) => {
    const prev =
      prior.find((m) => m.stepId === s.id) ??
      prior.find((m) => m.startStepIndex === idx);

    return {
      id: prev?.id ?? `dm_${routine.id}_${s.id}`,
      title: s.title,
      minutes: Math.max(1, Number(s.minutes || 1)),
      tip: s.tip,
      status: prev?.status ?? (idx === 0 ? "ACTIVE" : "TODO"),
      source: routine.name,
      routineId: routine.id,
      stepId: s.id,
      startStepIndex: idx,
      createdAt: prev?.createdAt ?? now,
      startedAt: prev?.startedAt,
      completedAt: prev?.completedAt,
      narration: s.narration?.trim() || undefined,
      mediaKind: s.media?.kind ?? null,
    };
  });
}

function computeLiveMissionSummary(
  routine: Routine | null,
  dailyMissionsInput: unknown
): LiveMissionSummary {
  const allDailyMissions = normalizeDailyMissions(dailyMissionsInput);
  const dailyMissions = routine
    ? allDailyMissions.filter((m) => m.routineId === routine.id)
    : allDailyMissions;

  const totalSteps = dailyMissions.length;
  const doneSteps = dailyMissions.filter((m) => m.status === "DONE").length;
  const activeSteps = dailyMissions.filter((m) => m.status === "ACTIVE").length;
  const todoSteps = dailyMissions.filter((m) => m.status === "TODO").length;

  let statusLabel: LiveMissionSummary["statusLabel"] = "Not Started";
  if (totalSteps > 0 && doneSteps === totalSteps) {
    statusLabel = "Completed";
  } else if (doneSteps > 0 || activeSteps > 0) {
    statusLabel = "In Progress";
  }

  const currentActive = dailyMissions.find((m) => m.status === "ACTIVE");
  const currentTodo = dailyMissions.find((m) => m.status === "TODO");
  const currentStepTitle =
    currentActive?.title ||
    currentTodo?.title ||
    dailyMissions[dailyMissions.length - 1]?.title ||
    "";

  return {
    routine,
    totalSteps,
    doneSteps,
    activeSteps,
    todoSteps,
    statusLabel,
    currentStepTitle,
  };
}

async function pickStepMedia(): Promise<StepMedia | null> {
  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) {
    Alert.alert("Permission needed", "Allow Photos access to attach images or videos.");
    return null;
  }

  const res = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ImagePicker.MediaTypeOptions.All,
    allowsEditing: false,
    quality: 1,
  });

  if (res.canceled) return null;
  const asset = res.assets?.[0];
  if (!asset?.uri) return null;

  const kind: StepMedia["kind"] = (asset as any).type === "video" ? "video" : "image";
  return { kind, uri: asset.uri };
}

export default function CaregiverMissionAssignmentScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    routineId?: string;
    editStepId?: string;
    openEditor?: string;
  }>();

  const [routines, setRoutines] = useState<Routine[]>([]);
  const [loading, setLoading] = useState(true);

  const [quickTask, setQuickTask] = useState("");
  const [quickMode, setQuickMode] = useState<"autism" | "growth">("autism");

  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newMode, setNewMode] = useState<"autism" | "growth">("autism");

  const [editOpen, setEditOpen] = useState(false);
  const [editRoutineId, setEditRoutineId] = useState<string | null>(null);

  const [stepTitle, setStepTitle] = useState("");
  const [stepMinutes, setStepMinutes] = useState("3");
  const [stepTip, setStepTip] = useState("");

  const [stepEditOpen, setStepEditOpen] = useState(false);
  const [editingStepId, setEditingStepId] = useState<string | null>(null);
  const [eTitle, setETitle] = useState("");
  const [eMinutes, setEMinutes] = useState("3");
  const [eTip, setETip] = useState("");
  const [eNarration, setENarration] = useState("");
  const [eMedia, setEMedia] = useState<StepMedia | null>(null);
  const [eDifficulty, setEDifficulty] = useState<NonNullable<RoutineStep["difficulty"]>>("just_right");
  const [eCaregiverNote, setECaregiverNote] = useState("");
  const [eSupportTags, setESupportTags] = useState<string[]>([]);
  const [eActionId, setEActionId] = useState<RoutineActionId>("generic");
  const [eSceneId, setESceneId] = useState<RoutineSceneId>("bedroom");
  const [eCompanionPlan, setECompanionPlan] = useState<CompanionTeachingToolPlan | null>(null);
  const [eOriginalCompanionPlan, setEOriginalCompanionPlan] = useState<CompanionTeachingToolPlan | null>(null);
  const [eCompanionPlanDirty, setECompanionPlanDirty] = useState(false);
  const [ePlanRefreshing, setEPlanRefreshing] = useState(false);
  const [planLearningBadge, setPlanLearningBadge] = useState<string | null>(null);
  const [lastWarningDecision, setLastWarningDecision] = useState<WarningDecisionState | null>(null);
  const [warningPreferences, setWarningPreferences] = useState<
    Partial<Record<YimmaCompanionWarningRule, YimmaCompanionWarningPreference>>
  >({});

  const [liveMission, setLiveMission] = useState<LiveMissionSummary>({
    routine: null,
    totalSteps: 0,
    doneSteps: 0,
    activeSteps: 0,
    todoSteps: 0,
    statusLabel: "Not Started",
    currentStepTitle: "",
  });
  const handledActionKeyRef = useRef<string>("");

  const loadScreenData = useCallback(async () => {
    const loaded = await loadRoutines();
    setRoutines(Array.isArray(loaded) ? loaded : []);

    const results = await AsyncStorage.multiGet([ACTIVE_ROUTINE_KEY, DAILY_MISSIONS_KEY]);

    const activeRoutineValue = results?.[0]?.[1] ?? null;
    const dailyMissionsValue = results?.[1]?.[1] ?? null;

    let activeRoutine: Routine | null = null;
    let dailyMissionsParsed: unknown = [];

    try {
      activeRoutine = activeRoutineValue ? (JSON.parse(activeRoutineValue) as Routine) : null;
    } catch {
      activeRoutine = null;
    }

    try {
      dailyMissionsParsed = dailyMissionsValue ? JSON.parse(dailyMissionsValue) : [];
    } catch {
      dailyMissionsParsed = [];
    }

    setLiveMission(computeLiveMissionSummary(activeRoutine, dailyMissionsParsed));
  }, []);

  useEffect(() => {
    (async () => {
      try {
        await loadScreenData();
        const profile = await loadSharedChildProfile();
        setWarningPreferences(
          profile?.learningProfile?.companionAdaptation?.warningPreferences || {}
        );
      } finally {
        setLoading(false);
      }
    })();
  }, [loadScreenData]);

  useFocusEffect(
    useCallback(() => {
      loadScreenData();
    }, [loadScreenData])
  );

  const selected = useMemo(() => {
    if (!editRoutineId) return null;
    return routines.find((r) => r.id === editRoutineId) ?? null;
  }, [editRoutineId, routines]);

  const selectedStep = useMemo(() => {
    if (!selected || !editingStepId) return null;
    return selected.steps.find((s) => s.id === editingStepId) ?? null;
  }, [selected, editingStepId]);

  const currentPlanWarnings = useMemo(
    () => assessCompanionPlanRisks(eCompanionPlan),
    [eCompanionPlan]
  );
  const teachLineWarnings = useMemo(
    () => currentPlanWarnings.filter((warning) => warning.field === "teachLine"),
    [currentPlanWarnings]
  );
  const bodyCueWarnings = useMemo(
    () => currentPlanWarnings.filter((warning) => warning.field === "bodyCue"),
    [currentPlanWarnings]
  );
  const completionCueWarnings = useMemo(
    () => currentPlanWarnings.filter((warning) => warning.field === "completionCue"),
    [currentPlanWarnings]
  );

  const updateCompanionPlan = useCallback(
    (updater: (current: CompanionTeachingToolPlan | null) => CompanionTeachingToolPlan | null) => {
      setECompanionPlan((current) => buildCompanionPlanPreview(updater(current)));
      setECompanionPlanDirty(true);
    },
    []
  );

  const resolvePlannerMode = useCallback(async (): Promise<CompanionPlannerMode> => {
    const settings = await loadCaregiverSettings();
    return settings.allowCloudProcessing && !settings.localOnlyMode
      ? "cloud_structured"
      : "local_structured";
  }, []);

  const generateCompanionPlan = useCallback(
    async (args: {
      title: string;
      tip?: string;
      actionId?: RoutineActionId;
      preserve?: CompanionTeachingToolPlan | null;
    }) => {
      const plannerMode = await resolvePlannerMode();
      const generated = await buildStructuredCompanionPlanAsync({
        stepTitle: args.title,
        stepTip: args.tip,
        actionId: args.actionId,
        voiceLanguage: "en-US",
        plannerMode,
      });

      return buildCompanionPlanPreview({
        ...generated,
        locked: args.preserve?.locked ?? false,
        caregiverEdited: args.preserve?.caregiverEdited ?? false,
      });
    },
    [resolvePlannerMode]
  );

  const saveWarningPreference = useCallback(
    async (
      rule: YimmaCompanionWarningRule,
      preference: YimmaCompanionWarningPreference
    ) => {
      const profile = await loadSharedChildProfile();
      if (!profile) return;

      const previousPreference =
        profile.learningProfile?.companionAdaptation?.warningPreferences?.[rule];
      const nextPreferences = {
        ...(profile.learningProfile?.companionAdaptation?.warningPreferences || {}),
        [rule]: preference,
      };

      const nextProfile = {
        ...profile,
        learningProfile: {
          ...profile.learningProfile,
          companionAdaptation: {
            moreVisual: Boolean(profile.learningProfile?.companionAdaptation?.moreVisual),
            fewerWords: Boolean(profile.learningProfile?.companionAdaptation?.fewerWords),
            moreBodyCues:
              profile.learningProfile?.companionAdaptation?.moreBodyCues !== false,
            moreReassurance:
              profile.learningProfile?.companionAdaptation?.moreReassurance !== false,
            teachingStrictness:
              profile.learningProfile?.companionAdaptation?.teachingStrictness || "balanced",
            warningPreferences: nextPreferences,
          },
        },
        updatedAt: Date.now(),
      };

      const saved = await saveSharedChildProfile(nextProfile);
      setWarningPreferences(
        saved.learningProfile?.companionAdaptation?.warningPreferences || nextPreferences
      );
      setLastWarningDecision({
        rule,
        previousPreference,
        nextPreference: preference,
      });

      if (editingStepId && eTitle.trim()) {
        const refreshedPlan = await generateCompanionPlan({
          title: cleanText(eTitle, 90),
          tip: cleanText(eTip, 160) || undefined,
          actionId: eActionId,
          preserve: eCompanionPlan,
        });
        setECompanionPlan(buildCompanionPlanPreview(refreshedPlan));
        setECompanionPlanDirty(false);
        setPlanLearningBadge("Plan changed from warning learning");
      }
    },
    [eActionId, eCompanionPlan, eTip, eTitle, editingStepId, generateCompanionPlan]
  );

  const undoLastWarningDecision = useCallback(async () => {
    if (!lastWarningDecision) return;
    const profile = await loadSharedChildProfile();
    if (!profile) return;

    const nextPreferences = {
      ...(profile.learningProfile?.companionAdaptation?.warningPreferences || {}),
    };

    if (lastWarningDecision.previousPreference) {
      nextPreferences[lastWarningDecision.rule] = lastWarningDecision.previousPreference;
    } else {
      delete nextPreferences[lastWarningDecision.rule];
    }

    const nextProfile = {
      ...profile,
      learningProfile: {
        ...profile.learningProfile,
        companionAdaptation: {
          moreVisual: Boolean(profile.learningProfile?.companionAdaptation?.moreVisual),
          fewerWords: Boolean(profile.learningProfile?.companionAdaptation?.fewerWords),
          moreBodyCues:
            profile.learningProfile?.companionAdaptation?.moreBodyCues !== false,
          moreReassurance:
            profile.learningProfile?.companionAdaptation?.moreReassurance !== false,
          teachingStrictness:
            profile.learningProfile?.companionAdaptation?.teachingStrictness || "balanced",
          warningPreferences: nextPreferences,
        },
      },
      updatedAt: Date.now(),
    };

    const saved = await saveSharedChildProfile(nextProfile);
    setWarningPreferences(
      saved.learningProfile?.companionAdaptation?.warningPreferences || nextPreferences
    );
    setLastWarningDecision(null);

    if (editingStepId && eTitle.trim()) {
      const refreshedPlan = await generateCompanionPlan({
        title: cleanText(eTitle, 90),
        tip: cleanText(eTip, 160) || undefined,
        actionId: eActionId,
        preserve: eCompanionPlan,
      });
      setECompanionPlan(buildCompanionPlanPreview(refreshedPlan));
      setECompanionPlanDirty(false);
      setPlanLearningBadge("Last warning learning change undone");
    }
  }, [eActionId, eCompanionPlan, eTip, eTitle, editingStepId, generateCompanionPlan, lastWarningDecision]);

  const hydrateRoutineCompanionPlans = useCallback(
    async (routine: Routine): Promise<Routine> => {
      const nextSteps = await Promise.all(
        routine.steps.map(async (stepItem) => {
          if (stepItem.companionTeachingPlan?.locked || stepItem.companionTeachingPlan?.caregiverEdited) {
            return stepItem;
          }

          const companionTeachingPlan = await generateCompanionPlan({
            title: stepItem.title,
            tip: stepItem.tip,
            actionId: stepItem.actionId,
            preserve: stepItem.companionTeachingPlan,
          });

          return {
            ...stepItem,
            companionTeachingPlan: companionTeachingPlan || stepItem.companionTeachingPlan,
            originalCompanionTeachingPlan:
              stepItem.originalCompanionTeachingPlan ||
              companionTeachingPlan ||
              stepItem.companionTeachingPlan,
          };
        })
      );

      return {
        ...routine,
        steps: nextSteps,
      };
    },
    [generateCompanionPlan]
  );

  const updateRoutine = async (next: Routine) => {
    const nextList = await upsertRoutine(next);
    setRoutines(nextList);
    return next;
  };

  const makeMissionLive = async (routine: Routine) => {
    const store = await readDailyMissionStore();
    const key = todayKey();
    const todayMissions = Array.isArray(store.byDay[key]) ? store.byDay[key] : [];
    const existingForRoutine = todayMissions.filter((m) => m.routineId === routine.id);
    const rebuiltForRoutine = toDailyMissions(routine, existingForRoutine);

    const mergedToday = [
      ...todayMissions.filter((m) => m.routineId !== routine.id),
      ...rebuiltForRoutine,
    ].sort((a, b) => {
      if (a.createdAt !== b.createdAt) return a.createdAt - b.createdAt;
      if (a.routineId !== b.routineId) return a.routineId.localeCompare(b.routineId);
      return a.startStepIndex - b.startStepIndex;
    });

    store.byDay[key] = mergedToday;

    await writeDailyMissionStore(store);
    await AsyncStorage.setItem(ACTIVE_ROUTINE_KEY, JSON.stringify(routine));

    setLiveMission(computeLiveMissionSummary(routine, mergedToday));
  };

  const openEdit = (id: string) => {
    setEditRoutineId(id);
    setStepTitle("");
    setStepMinutes("3");
    setStepTip("");
    setEditOpen(true);
  };

  const openStepEditor = (stepId: string) => {
    if (!selected) return;
    const s = selected.steps.find((x) => x.id === stepId);
    if (!s) return;

    setEditingStepId(stepId);
    setETitle(s.title ?? "");
    setEMinutes(String(s.minutes ?? 3));
    setETip(s.tip ?? "");
    setENarration(s.narration ?? "");
    setEMedia(s.media ?? null);
    setEDifficulty(s.difficulty ?? "just_right");
    setECaregiverNote(s.caregiverNote ?? "");
    setESupportTags(Array.isArray(s.supportTags) ? s.supportTags : []);
    const visualPlan = inferRoutineVisualPlan(s);
    setEActionId(s.actionId ?? visualPlan.actionId);
    setESceneId(s.sceneId ?? visualPlan.sceneId);
    const inferredPlan = buildCompanionPlanPreview(
      s.originalCompanionTeachingPlan ||
        s.companionTeachingPlan ||
        buildStructuredCompanionPlan({
          stepTitle: s.title,
          stepTip: s.tip,
          actionId: s.actionId ?? visualPlan.actionId,
          voiceLanguage: "en-US",
        })
    );
    setEOriginalCompanionPlan(inferredPlan);
    setECompanionPlan(
      buildCompanionPlanPreview(
        s.companionTeachingPlan ||
          buildStructuredCompanionPlan({
            stepTitle: s.title,
            stepTip: s.tip,
            actionId: s.actionId ?? visualPlan.actionId,
            voiceLanguage: "en-US",
          })
      )
    );
    setECompanionPlanDirty(false);
    setEPlanRefreshing(false);
    setPlanLearningBadge(null);
    setLastWarningDecision(null);
    setStepEditOpen(true);
  };

  const onAssignMission = async () => {
    const task = cleanText(quickTask, 120);
    if (!task) {
      Alert.alert("Mission needed", "Type something simple like Brush teeth or Do homework.");
      return;
    }

    const routine = await hydrateRoutineCompanionPlans(buildMissionRoutine(task, quickMode));
    await updateRoutine(routine);
    await makeMissionLive(routine);
    setQuickTask("");

    Alert.alert("Mission assigned", `${routine.name} was added to Kids Daily.`, [
      { text: "Close", style: "cancel" },
      { text: "Edit", onPress: () => openEdit(routine.id) },
      { text: "Preview", onPress: () => onPlay(routine.id) },
    ]);
  };

  const onCreateManualMission = async () => {
    const name = cleanText(newName, 100);
    if (!name) {
      Alert.alert("Name needed", "Give this mission a name.");
      return;
    }

    const now = Date.now();
    const routine: Routine = {
      id: uid(),
      name,
      mode: newMode,
      createdAt: now,
      updatedAt: now,
      steps: [],
    };

    await updateRoutine(routine);

    setNewName("");
    setNewMode("autism");
    setCreateOpen(false);
    openEdit(routine.id);
  };

  const onDeleteMission = async (id: string) => {
    Alert.alert("Delete mission?", "This will remove the mission and its steps.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          const next = await deleteRoutine(id);
          setRoutines(next);

          if (editRoutineId === id) {
            setEditOpen(false);
            setEditRoutineId(null);
          }

          const store = await readDailyMissionStore();
          const key = todayKey();
          const todayMissions = Array.isArray(store.byDay[key]) ? store.byDay[key] : [];
          store.byDay[key] = todayMissions.filter((m) => m.routineId !== id);
          await writeDailyMissionStore(store);

          if (liveMission.routine?.id === id) {
            await AsyncStorage.removeItem(ACTIVE_ROUTINE_KEY);
            setLiveMission(computeLiveMissionSummary(null, store.byDay[key]));
          } else {
            setLiveMission((prev) => prev);
          }

          await loadScreenData();
        },
      },
    ]);
  };

  const onAddManualStep = async () => {
    if (!selected) return;

    const title = cleanText(stepTitle, 90);
    const mins = Math.max(1, Math.min(60, Number(stepMinutes || "0")));

    if (!title) {
      Alert.alert("Step title needed", "Example: Brush teeth");
      return;
    }
    if (!Number.isFinite(mins) || mins <= 0) {
      Alert.alert("Duration needed", "Set minutes (1–60).");
      return;
    }

    const tip = cleanText(stepTip, 160) || undefined;
    const visualPlan = inferRoutineVisualPlan({
      title,
      tip,
      narration: suggestNarration(title, tip),
    });

    const companionTeachingPlan = await generateCompanionPlan({
      title,
      tip,
      actionId: visualPlan.actionId,
    });

    const next: Routine = {
      ...selected,
      updatedAt: Date.now(),
      steps: [
        ...selected.steps,
        {
          id: uid(),
          title,
          minutes: mins,
          tip,
          media: null,
          narration: suggestNarration(title, tip),
          difficulty: "just_right",
          caregiverNote: undefined,
          supportTags: [],
          actionId: visualPlan.actionId,
          sceneId: visualPlan.sceneId,
          companionTeachingPlan: companionTeachingPlan || undefined,
          originalCompanionTeachingPlan: companionTeachingPlan || undefined,
        },
      ],
    };

    await updateRoutine(next);
    setStepTitle("");
    setStepMinutes("3");
    setStepTip("");
  };

  const onRemoveStep = async (stepId: string) => {
    if (!selected) return;

    const next: Routine = {
      ...selected,
      updatedAt: Date.now(),
      steps: selected.steps.filter((s) => s.id !== stepId),
    };

    await updateRoutine(next);

    if (editingStepId === stepId) {
      setStepEditOpen(false);
      setEditingStepId(null);
    }
  };

  const onSaveStepEdits = async () => {
    if (!selected || !editingStepId) return;

    const title = cleanText(eTitle, 90);
    const mins = Math.max(1, Math.min(60, Number(eMinutes || "0")));

    if (!title) {
      Alert.alert("Title needed", "Example: Brush teeth");
      return;
    }
    if (!Number.isFinite(mins) || mins <= 0) {
      Alert.alert("Duration needed", "Set minutes (1–60).");
      return;
    }

    const tip = cleanText(eTip, 160) || undefined;
    const narration = cleanText(eNarration, 260) || suggestNarration(title, tip);
    const caregiverNote = cleanText(eCaregiverNote, 240) || undefined;
    const currentPlan =
      eCompanionPlan ||
      buildStructuredCompanionPlan({
        stepTitle: title,
        stepTip: tip,
        actionId: eActionId,
        voiceLanguage: "en-US",
      });
    const savedPlanBase =
      currentPlan.locked || eCompanionPlanDirty
        ? buildCompanionPlanPreview({
            ...currentPlan,
            plannerMode: currentPlan.plannerMode || "local_structured",
            locked: Boolean(currentPlan.locked),
            caregiverEdited: eCompanionPlanDirty || Boolean(currentPlan.caregiverEdited),
          } as CompanionTeachingToolPlan)
        : await generateCompanionPlan({
            title,
            tip,
            actionId: eActionId,
            preserve: currentPlan,
          });
    const originalPlanBase =
      selected.steps.find((stepItem) => stepItem.id === editingStepId)?.originalCompanionTeachingPlan ||
      eOriginalCompanionPlan ||
      savedPlanBase;

    const nextSteps = selected.steps.map((s) => {
      if (s.id !== editingStepId) return s;
      return {
        ...s,
        title,
        minutes: mins,
        tip,
        narration,
        media: eMedia ?? null,
        difficulty: eDifficulty,
        caregiverNote,
        supportTags: eSupportTags,
        actionId: eActionId,
        sceneId: eSceneId,
        companionTeachingPlan: savedPlanBase || undefined,
        originalCompanionTeachingPlan: originalPlanBase || undefined,
      } as RoutineStep;
    });

    const nextRoutine: Routine = {
      ...selected,
      updatedAt: Date.now(),
      steps: nextSteps,
    };

    await updateRoutine(nextRoutine);
    setEOriginalCompanionPlan(buildCompanionPlanPreview(originalPlanBase));
    setECompanionPlanDirty(false);
    setStepEditOpen(false);
  };

  const onApproveEditedMission = async () => {
    if (!selected) return;

    const refreshed = (await loadRoutines()).find((r) => r.id === selected.id) ?? selected;
    await makeMissionLive(refreshed);
    setEditOpen(false);

    Alert.alert("Mission approved", `${refreshed.name} was updated in Kids Daily.`);
  };

  const onPickMediaForEditingStep = async () => {
    const picked = await pickStepMedia();
    if (!picked) return;
    setEMedia(picked);
  };

  const onRemoveMediaForEditingStep = () => setEMedia(null);

  const onAutoDetectStepVisuals = () => {
    const title = cleanText(eTitle, 90);
    const tip = cleanText(eTip, 160) || undefined;
    const narration = cleanText(eNarration, 260) || suggestNarration(title, tip);
    const visualPlan = inferRoutineVisualPlan({
      title,
      tip,
      narration,
    });

    setEActionId(visualPlan.actionId);
    setESceneId(visualPlan.sceneId);
    if (!eCompanionPlan?.locked && !eCompanionPlanDirty) {
      setECompanionPlan(
        buildCompanionPlanPreview(
          buildStructuredCompanionPlan({
            stepTitle: title,
            stepTip: tip,
            actionId: visualPlan.actionId,
            voiceLanguage: "en-US",
          })
        )
      );
    }
  };

  const onRefreshCompanionPlan = async () => {
    const title = cleanText(eTitle, 90);
    if (!title) {
      Alert.alert("Step title needed", "Name the step before refreshing Yimma's teaching plan.");
      return;
    }

    setEPlanRefreshing(true);
    try {
      const tip = cleanText(eTip, 160) || undefined;
      const refreshedPlan = await generateCompanionPlan({
        title,
        tip,
        actionId: eActionId,
        preserve: eCompanionPlan,
      });
      setECompanionPlan(buildCompanionPlanPreview(refreshedPlan));
      setECompanionPlanDirty(false);
    } finally {
      setEPlanRefreshing(false);
    }
  };

  const onPlay = (routineId: string) => {
    router.push({
      pathname: "/routines/player",
      params: { routineId, source: "caregiver.assignment" },
    } as any);
  };

  useEffect(() => {
    const requestedRoutineId = String(params?.routineId ?? "").trim();
    const requestedStepId = String(params?.editStepId ?? "").trim();
    const shouldOpenEditor = String(params?.openEditor ?? "").trim() === "1";
    const actionKey = `${requestedRoutineId}:${requestedStepId}:${shouldOpenEditor ? "edit" : "open"}`;

    if (!requestedRoutineId) return;
    if (handledActionKeyRef.current === actionKey) return;

    const routine = routines.find((item) => item.id === requestedRoutineId);
    if (!routine) return;

    if (!editOpen || editRoutineId !== requestedRoutineId) {
      handledActionKeyRef.current = actionKey;
      openEdit(requestedRoutineId);
      return;
    }

    if (shouldOpenEditor && requestedStepId && !stepEditOpen) {
      const hasStep = routine.steps.some((step) => step.id === requestedStepId);
      if (hasStep) {
        handledActionKeyRef.current = actionKey;
        openStepEditor(requestedStepId);
      }
    }
  }, [
    params,
    routines,
    editOpen,
    editRoutineId,
    stepEditOpen,
  ]);

  const onQuickStart = async (item: MissionTemplate) => {
    const routine = await hydrateRoutineCompanionPlans(buildMissionRoutine(item.prompt, item.mode));
    await updateRoutine(routine);
    await makeMissionLive(routine);

    Alert.alert("Mission assigned", `${routine.name} was added to Kids Daily.`, [
      { text: "Close", style: "cancel" },
      { text: "Edit", onPress: () => openEdit(routine.id) },
      { text: "Preview", onPress: () => onPlay(routine.id) },
    ]);
  };

  const livePercent =
    liveMission.totalSteps > 0
      ? Math.round((liveMission.doneSteps / liveMission.totalSteps) * 100)
      : 0;

  if (loading) {
    return (
      <View style={styles.container}>
        <Text style={styles.title}>Caregiver Mission Assignment</Text>
        <Text style={styles.sub}>Loading…</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Caregiver Mission Assignment</Text>
          <Text style={styles.sub}>Assign missions for the child to see in Kids Daily.</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={{ paddingBottom: 28 }}>
        <View style={styles.liveCard}>
          <View style={styles.liveTopRow}>
            <Text style={styles.liveTitle}>Live Mission</Text>
            <View
              style={[
                styles.statusPill,
                liveMission.statusLabel === "Completed"
                  ? styles.statusPillDone
                  : liveMission.statusLabel === "In Progress"
                    ? styles.statusPillProgress
                    : styles.statusPillIdle,
              ]}
            >
              <Text
                style={[
                  styles.statusPillText,
                  liveMission.statusLabel === "Completed"
                    ? styles.statusPillTextDone
                    : liveMission.statusLabel === "In Progress"
                      ? styles.statusPillTextProgress
                      : styles.statusPillTextIdle,
                ]}
              >
                {liveMission.statusLabel}
              </Text>
            </View>
          </View>

          {liveMission.routine ? (
            <>
              <Text style={styles.liveMissionName}>{liveMission.routine.name}</Text>
              <Text style={styles.liveMissionMeta}>
                Mode: {liveMission.routine.mode === "autism" ? "Autism (more structure)" : "Growth (faster pace)"}
              </Text>

              <View style={styles.progressBarTrack}>
                <View style={[styles.progressBarFill, { width: `${livePercent}%` }]} />
              </View>

              <View style={styles.metricRow}>
                <View style={styles.metricCard}>
                  <Text style={styles.metricNumber}>{liveMission.totalSteps}</Text>
                  <Text style={styles.metricLabel}>Total</Text>
                </View>

                <View style={styles.metricCard}>
                  <Text style={styles.metricNumber}>{liveMission.doneSteps}</Text>
                  <Text style={styles.metricLabel}>Done</Text>
                </View>

                <View style={styles.metricCard}>
                  <Text style={styles.metricNumber}>{liveMission.todoSteps}</Text>
                  <Text style={styles.metricLabel}>Left</Text>
                </View>
              </View>

              {!!liveMission.currentStepTitle && (
                <Text style={styles.currentLine}>
                  Current step: <Text style={styles.currentLineStrong}>{liveMission.currentStepTitle}</Text>
                </Text>
              )}

              <View style={styles.liveActionsRow}>
                <Pressable style={styles.secondaryBtn} onPress={() => openEdit(liveMission.routine!.id)}>
                  <Text style={styles.secondaryBtnText}>Edit Live</Text>
                </Pressable>

                <Pressable style={styles.primaryBtn} onPress={() => onPlay(liveMission.routine!.id)}>
                  <Text style={styles.primaryBtnText}>Preview Live</Text>
                </Pressable>
              </View>
            </>
          ) : (
            <>
              <Text style={styles.cardTitle}>No live mission yet</Text>
              <Text style={styles.cardBody}>
                Assign a mission below and it will appear here once it is live in Kids Daily.
              </Text>
            </>
          )}
        </View>

        <View style={styles.heroCard}>
          <Text style={styles.heroTitle}>Assign a Mission</Text>
          <Text style={styles.heroSub}>
            Keep it simple. Type what the child needs to do and Yimma will build the guided mission.
          </Text>

          <Text style={styles.label}>Mission</Text>
          <TextInput
            value={quickTask}
            onChangeText={setQuickTask}
            placeholder="Example: Brush teeth"
            placeholderTextColor="#9CA3AF"
            style={styles.input}
          />

          <Text style={styles.label}>Support mode</Text>
          <View style={styles.modeRow}>
            <Pressable
              style={[styles.modePill, quickMode === "autism" && styles.modePillActive]}
              onPress={() => setQuickMode("autism")}
            >
              <Text style={[styles.modeText, quickMode === "autism" && styles.modeTextActive]}>
                Autism (more support)
              </Text>
            </Pressable>

            <Pressable
              style={[styles.modePill, quickMode === "growth" && styles.modePillActive]}
              onPress={() => setQuickMode("growth")}
            >
              <Text style={[styles.modeText, quickMode === "growth" && styles.modeTextActive]}>
                Growth (faster pace)
              </Text>
            </Pressable>
          </View>

          <Pressable style={styles.generateBtn} onPress={onAssignMission}>
            <Text style={styles.generateBtnText}>Assign Mission</Text>
          </Pressable>
        </View>

        <View style={styles.templatesCard}>
          <Text style={styles.templatesTitle}>Quick Assign</Text>
          <Text style={styles.templatesSub}>Common caregiver missions you can assign in one tap.</Text>

          <View style={{ height: 10 }} />

          {QUICK_STARTS.map((item) => (
            <View key={item.key} style={styles.templateRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.templateName}>{item.title}</Text>
                <Text style={styles.templateMeta}>
                  {item.sub} • {item.mode === "autism" ? "Autism" : "Growth"}
                </Text>
              </View>

              <Pressable style={styles.templateAddBtn} onPress={() => onQuickStart(item)}>
                <Text style={styles.templateAddText}>Assign</Text>
              </Pressable>
            </View>
          ))}
        </View>

        <Text style={styles.sectionTitle}>Assigned Missions</Text>

        {routines.length === 0 ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>No assigned missions yet</Text>
            <Text style={styles.cardBody}>
              Assign a mission above. Kids Daily will keep all assigned missions for today.
            </Text>
          </View>
        ) : (
          routines.map((r) => {
            const isLive = liveMission.routine?.id === r.id;

            return (
              <View key={r.id} style={styles.routineCard}>
                <View style={styles.routineTitleRow}>
                  <Text style={styles.routineName}>{r.name}</Text>
                  {isLive ? (
                    <View style={styles.liveBadge}>
                      <Text style={styles.liveBadgeText}>LIVE</Text>
                    </View>
                  ) : null}
                </View>

                <Text style={styles.routineMeta}>
                  Mode: {r.mode === "autism" ? "Autism (more structure)" : "Growth (faster pace)"} • Steps: {r.steps.length}
                </Text>
                <Text style={styles.routineSummary}>{summarizeSteps(r.steps)}</Text>

                <View style={styles.routineBtns}>
                  <Pressable style={styles.secondaryBtn} onPress={() => openEdit(r.id)}>
                    <Text style={styles.secondaryBtnText}>Edit</Text>
                  </Pressable>

                  <Pressable style={styles.primaryBtn} onPress={() => onPlay(r.id)}>
                    <Text style={styles.primaryBtnText}>Preview</Text>
                  </Pressable>
                </View>

                <Pressable onPress={() => onDeleteMission(r.id)} style={{ marginTop: 10 }}>
                  <Text style={styles.dangerText}>Delete mission</Text>
                </Pressable>
              </View>
            );
          })
        )}

        <View style={styles.advancedCard}>
          <Text style={styles.advancedTitle}>Advanced Editor</Text>
          <Text style={styles.advancedSub}>
            Build a mission manually only when you need custom therapist or caregiver control.
          </Text>

          <Pressable style={styles.blackBtn} onPress={() => setCreateOpen(true)}>
            <Text style={styles.blackBtnText}>+ Manual Mission</Text>
          </Pressable>
        </View>
      </ScrollView>

      <Modal visible={createOpen} transparent animationType="fade" onRequestClose={() => setCreateOpen(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Manual Mission</Text>

            <Text style={styles.label}>Mission name</Text>
            <TextInput
              value={newName}
              onChangeText={setNewName}
              placeholder="Example: Evening Self-Care"
              placeholderTextColor="#9CA3AF"
              style={styles.input}
            />

            <Text style={styles.label}>Mode</Text>
            <View style={styles.modeRow}>
              <Pressable
                style={[styles.modePill, newMode === "autism" && styles.modePillActive]}
                onPress={() => setNewMode("autism")}
              >
                <Text style={[styles.modeText, newMode === "autism" && styles.modeTextActive]}>Autism</Text>
              </Pressable>
              <Pressable
                style={[styles.modePill, newMode === "growth" && styles.modePillActive]}
                onPress={() => setNewMode("growth")}
              >
                <Text style={[styles.modeText, newMode === "growth" && styles.modeTextActive]}>Growth</Text>
              </Pressable>
            </View>

            <View style={styles.modalBtns}>
              <Pressable style={styles.modalSecondary} onPress={() => setCreateOpen(false)}>
                <Text style={styles.modalSecondaryText}>Cancel</Text>
              </Pressable>
              <Pressable style={styles.modalPrimary} onPress={onCreateManualMission}>
                <Text style={styles.modalPrimaryText}>Create</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={editOpen} transparent animationType="slide" onRequestClose={() => setEditOpen(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { maxHeight: "88%" }]}>
            <View style={styles.editTopRow}>
              <Text style={styles.modalTitle}>Mission Editor</Text>
              <Pressable onPress={() => setEditOpen(false)}>
                <Text style={styles.closeX}>✕</Text>
              </Pressable>
            </View>

            {!selected ? (
              <Text style={styles.sub}>Mission not found.</Text>
            ) : (
              <>
                <Text style={styles.routineName}>{selected.name}</Text>
                <Text style={styles.routineMeta}>
                  Mode: {selected.mode} • Steps: {selected.steps.length}
                </Text>

                <View style={styles.divider} />

                <Text style={styles.label}>Add a step</Text>
                <TextInput
                  value={stepTitle}
                  onChangeText={setStepTitle}
                  placeholder="Step title"
                  placeholderTextColor="#9CA3AF"
                  style={styles.input}
                />

                <View style={{ flexDirection: "row", gap: 10 }}>
                  <View style={{ flex: 0.35 }}>
                    <Text style={styles.label}>Minutes</Text>
                    <TextInput
                      value={stepMinutes}
                      onChangeText={setStepMinutes}
                      keyboardType="number-pad"
                      style={styles.input}
                    />
                  </View>

                  <View style={{ flex: 0.65 }}>
                    <Text style={styles.label}>Tip (optional)</Text>
                    <TextInput
                      value={stepTip}
                      onChangeText={setStepTip}
                      placeholder="Short helper tip"
                      placeholderTextColor="#9CA3AF"
                      style={styles.input}
                    />
                  </View>
                </View>

                <Pressable style={styles.primaryBtnWide} onPress={onAddManualStep}>
                  <Text style={styles.primaryBtnText}>Add Step</Text>
                </Pressable>

                <View style={styles.divider} />

                <Text style={styles.label}>Mission steps</Text>
                <ScrollView style={{ marginTop: 6 }}>
                  {selected.steps.length === 0 ? (
                    <View style={styles.card}>
                      <Text style={styles.cardTitle}>No steps yet</Text>
                      <Text style={styles.cardBody}>Add the first step above.</Text>
                    </View>
                  ) : (
                    selected.steps.map((s, idx) => (
                      <Pressable key={s.id} onPress={() => openStepEditor(s.id)} style={styles.stepRow}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.stepTitle}>
                            {idx + 1}. {s.title} ({s.minutes}m)
                          </Text>
                          <View style={styles.stepBadgesRow}>
                            <View
                              style={[
                                styles.stepBadge,
                                s.difficulty === "too_hard"
                                  ? styles.stepBadgeHard
                                  : s.difficulty === "too_easy"
                                    ? styles.stepBadgeEasy
                                    : styles.stepBadgeBalanced,
                              ]}
                            >
                              <Text
                                style={[
                                  styles.stepBadgeText,
                                  s.difficulty === "too_hard"
                                    ? styles.stepBadgeTextHard
                                    : s.difficulty === "too_easy"
                                      ? styles.stepBadgeTextEasy
                                      : styles.stepBadgeTextBalanced,
                                ]}
                              >
                                {difficultyLabel(s.difficulty)}
                              </Text>
                            </View>
                            {Array.isArray(s.supportTags) && s.supportTags.length > 0 ? (
                              <Text style={styles.stepSupportLine}>
                                Supports: {s.supportTags.map(formatSupportTag).join(" | ")}
                              </Text>
                            ) : null}
                          </View>
                          {!!s.tip && <Text style={styles.stepTip}>Tip: {s.tip}</Text>}
                          {!!s.caregiverNote && (
                            <Text style={styles.stepNote}>Caregiver note: {s.caregiverNote}</Text>
                          )}
                          <Text style={styles.stepMeta}>
                            Visuals: {actionLabel(s.actionId)} in {sceneLabel(s.sceneId)}
                          </Text>
                          <Text style={styles.stepMeta}>
                            Media: {s.media?.kind ? s.media.kind.toUpperCase() : "None"} • Narration: {s.narration?.trim() ? "Yes" : "No"}
                          </Text>
                        </View>

                        <Pressable onPress={() => onRemoveStep(s.id)} style={styles.stepRemove}>
                          <Text style={styles.stepRemoveText}>Remove</Text>
                        </Pressable>
                      </Pressable>
                    ))
                  )}
                </ScrollView>

                <View style={{ marginTop: 12, flexDirection: "row", gap: 10 }}>
                  <Pressable style={styles.secondaryBtnWide} onPress={onApproveEditedMission}>
                    <Text style={styles.secondaryBtnText}>Done + Approve</Text>
                  </Pressable>

                  <Pressable style={styles.primaryBtnWide} onPress={() => selected && onPlay(selected.id)}>
                    <Text style={styles.primaryBtnText}>Preview</Text>
                  </Pressable>
                </View>
              </>
            )}
          </View>
        </View>
      </Modal>

      <Modal visible={stepEditOpen} transparent animationType="slide" onRequestClose={() => setStepEditOpen(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { maxHeight: "90%" }]}>
            <View style={styles.editTopRow}>
              <Text style={styles.modalTitle}>Edit Step</Text>
              <Pressable onPress={() => setStepEditOpen(false)}>
                <Text style={styles.closeX}>✕</Text>
              </Pressable>
            </View>

            {!selectedStep ? (
              <Text style={styles.sub}>Step not found.</Text>
            ) : (
              <>
                <Text style={styles.label}>Title</Text>
                <TextInput value={eTitle} onChangeText={setETitle} style={styles.input} />

                <View style={{ flexDirection: "row", gap: 10 }}>
                  <View style={{ flex: 0.35 }}>
                    <Text style={styles.label}>Minutes</Text>
                    <TextInput value={eMinutes} onChangeText={setEMinutes} keyboardType="number-pad" style={styles.input} />
                  </View>

                  <View style={{ flex: 0.65 }}>
                    <Text style={styles.label}>Tip (optional)</Text>
                    <TextInput value={eTip} onChangeText={setETip} style={styles.input} />
                  </View>
                </View>

                <Text style={styles.label}>Helper narration (voice)</Text>
                <TextInput
                  value={eNarration}
                  onChangeText={setENarration}
                  placeholder='Example: "Pick up your toothbrush. Add a small toothpaste. Brush the top teeth first."'
                  placeholderTextColor="#9CA3AF"
                  style={[styles.input, { minHeight: 64 }]}
                  multiline
                />

                <Text style={styles.label}>Step difficulty</Text>
                <View style={styles.adaptRow}>
                  {STEP_DIFFICULTY_OPTIONS.map((option) => {
                    const selectedDifficulty = eDifficulty === option.value;
                    return (
                      <Pressable
                        key={option.value}
                        style={[styles.adaptChip, selectedDifficulty && styles.adaptChipActive]}
                        onPress={() => setEDifficulty(option.value)}
                      >
                        <Text
                          style={[
                            styles.adaptChipText,
                            selectedDifficulty && styles.adaptChipTextActive,
                          ]}
                        >
                          {option.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <Text style={styles.label}>Suggested supports</Text>
                <View style={styles.adaptRow}>
                  {STEP_SUPPORT_OPTIONS.map((option) => {
                    const selectedSupport = eSupportTags.includes(option.value);
                    return (
                      <Pressable
                        key={option.value}
                        style={[styles.adaptChip, selectedSupport && styles.adaptChipActive]}
                        onPress={() =>
                          setESupportTags((current) =>
                            current.includes(option.value)
                              ? current.filter((value) => value !== option.value)
                              : [...current, option.value]
                          )
                        }
                      >
                        <Text
                          style={[
                            styles.adaptChipText,
                            selectedSupport && styles.adaptChipTextActive,
                          ]}
                        >
                          {option.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <Text style={styles.label}>Animation family</Text>
                <View style={styles.adaptRow}>
                  {STEP_ACTION_OPTIONS.map((option) => {
                    const selectedAction = eActionId === option.value;
                    return (
                      <Pressable
                        key={option.value}
                        style={[styles.adaptChip, selectedAction && styles.adaptChipActive]}
                        onPress={() => setEActionId(option.value)}
                      >
                        <Text
                          style={[
                            styles.adaptChipText,
                            selectedAction && styles.adaptChipTextActive,
                          ]}
                        >
                          {option.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <Text style={styles.label}>Scene background</Text>
                <View style={styles.adaptRow}>
                  {STEP_SCENE_OPTIONS.map((option) => {
                    const selectedScene = eSceneId === option.value;
                    return (
                      <Pressable
                        key={option.value}
                        style={[styles.adaptChip, selectedScene && styles.adaptChipActive]}
                        onPress={() => setESceneId(option.value)}
                      >
                        <Text
                          style={[
                            styles.adaptChipText,
                            selectedScene && styles.adaptChipTextActive,
                          ]}
                        >
                          {option.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <Pressable style={styles.secondaryBtnWide} onPress={onAutoDetectStepVisuals}>
                  <Text style={styles.secondaryBtnText}>Auto-Detect Visuals</Text>
                </Pressable>

                <Text style={styles.label}>Caregiver note</Text>
                <TextInput
                  value={eCaregiverNote}
                  onChangeText={setECaregiverNote}
                  placeholder="What worked, what was hard, or what to try next time"
                  placeholderTextColor="#9CA3AF"
                  style={[styles.input, { minHeight: 72 }]}
                  multiline
                />

                <View style={styles.divider} />

                <View style={styles.planCard}>
                  <View style={styles.planHeaderRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.cardTitle}>Yimma teaching plan</Text>
                      <Text style={styles.cardBody}>
                        Review what Yimma inferred for this step. You can lightly tune it or lock it.
                      </Text>
                    </View>
                    <View style={styles.planMetaBadge}>
                      <Text style={styles.planMetaBadgeText}>
                        {plannerModeLabel(eCompanionPlan?.plannerMode)}
                      </Text>
                    </View>
                  </View>

                  {planLearningBadge ? (
                    <View style={styles.learningBadgeRow}>
                      <View style={styles.learningBadge}>
                        <Text style={styles.learningBadgeText}>{planLearningBadge}</Text>
                      </View>
                      {lastWarningDecision ? (
                        <Pressable style={styles.undoDecisionBtn} onPress={undoLastWarningDecision}>
                          <Text style={styles.undoDecisionText}>Undo last warning choice</Text>
                        </Pressable>
                      ) : null}
                    </View>
                  ) : null}

                  <View style={styles.stepBadgesRow}>
                    <View style={[styles.stepBadge, styles.stepBadgeBalanced]}>
                      <Text style={[styles.stepBadgeText, styles.stepBadgeTextBalanced]}>
                        {eCompanionPlan?.primaryPattern?.replace(/_/g, " ") || "pattern pending"}
                      </Text>
                    </View>
                    {eCompanionPlan?.locked ? (
                      <View style={[styles.stepBadge, styles.stepBadgeHard]}>
                        <Text style={[styles.stepBadgeText, styles.stepBadgeTextHard]}>Locked</Text>
                      </View>
                    ) : null}
                    {eCompanionPlan?.caregiverEdited ? (
                      <View style={[styles.stepBadge, styles.stepBadgeEasy]}>
                        <Text style={[styles.stepBadgeText, styles.stepBadgeTextEasy]}>Caregiver tuned</Text>
                      </View>
                    ) : null}
                  </View>

                  {eOriginalCompanionPlan ? (
                    <View style={styles.compareCard}>
                      <Text style={styles.compareTitle}>Original inferred plan vs caregiver-tuned plan</Text>
                      <Text style={styles.compareLabel}>Original teach line</Text>
                      <Text style={styles.compareBody}>{eOriginalCompanionPlan.teachLine}</Text>
                      <Text style={styles.compareLabel}>Current teach line</Text>
                      <Text style={styles.compareBody}>{eCompanionPlan?.teachLine || "Not set yet."}</Text>
                      <Text style={styles.compareLabel}>Original completion cue</Text>
                      <Text style={styles.compareBody}>{eOriginalCompanionPlan.completionCue}</Text>
                      <Text style={styles.compareLabel}>Current completion cue</Text>
                      <Text style={styles.compareBody}>
                        {eCompanionPlan?.completionCue || "Not set yet."}
                      </Text>
                    </View>
                  ) : null}

                  <View style={styles.compareCard}>
                    <Text style={styles.compareTitle}>Autism-aware quality check</Text>
                    {currentPlanWarnings.length ? (
                      currentPlanWarnings.map((warning) => (
                        <Text key={`${warning.id}:${warning.field}`} style={styles.warningLine}>
                          • {warning.message}
                        </Text>
                      ))
                    ) : (
                      <Text style={styles.compareBody}>
                        This plan looks concrete, short enough, and clearer about what done looks like.
                      </Text>
                    )}
                  </View>

                  <Text style={styles.label}>Micro-goal</Text>
                  <TextInput
                    value={eCompanionPlan?.microGoal || ""}
                    onChangeText={(value) =>
                      updateCompanionPlan((current) =>
                        current
                          ? {
                              ...current,
                              microGoal: cleanText(value, 140),
                              caregiverEdited: true,
                            }
                          : current
                      )
                    }
                    placeholder="What small goal is Yimma teaching here?"
                    placeholderTextColor="#9CA3AF"
                    style={styles.input}
                  />

                  <Text style={styles.label}>Teach line</Text>
                  <TextInput
                    value={eCompanionPlan?.teachLine || ""}
                    onChangeText={(value) =>
                      updateCompanionPlan((current) =>
                        current
                          ? {
                              ...current,
                              teachLine: cleanText(value, 260),
                              caregiverEdited: true,
                            }
                          : current
                      )
                    }
                    placeholder="How should Yimma explain the action?"
                    placeholderTextColor="#9CA3AF"
                    style={[styles.input, { minHeight: 72 }]}
                    multiline
                  />
                  {teachLineWarnings.map((warning) => (
                    <View key={warning.id} style={styles.inlineWarningCard}>
                      <Text style={styles.inlineWarningText}>{warning.message}</Text>
                      <View style={styles.inlineWarningActions}>
                        <Pressable
                          style={[
                            styles.inlineDecisionChip,
                            warningPreferences[warning.id] === "accept" && styles.inlineDecisionChipActive,
                          ]}
                          onPress={() => saveWarningPreference(warning.id, "accept")}
                        >
                          <Text
                            style={[
                              styles.inlineDecisionText,
                              warningPreferences[warning.id] === "accept" &&
                                styles.inlineDecisionTextActive,
                            ]}
                          >
                            Accept warning
                          </Text>
                        </Pressable>
                        <Pressable
                          style={[
                            styles.inlineDecisionChip,
                            warningPreferences[warning.id] === "dismiss" && styles.inlineDecisionChipActiveMuted,
                          ]}
                          onPress={() => saveWarningPreference(warning.id, "dismiss")}
                        >
                          <Text
                            style={[
                              styles.inlineDecisionText,
                              warningPreferences[warning.id] === "dismiss" &&
                                styles.inlineDecisionTextMuted,
                            ]}
                          >
                            Dismiss warning
                          </Text>
                        </Pressable>
                      </View>
                    </View>
                  ))}

                  <Text style={styles.label}>Body cue</Text>
                  <TextInput
                    value={eCompanionPlan?.bodyCue || ""}
                    onChangeText={(value) =>
                      updateCompanionPlan((current) =>
                        current
                          ? {
                              ...current,
                              bodyCue: cleanText(value, 220),
                              caregiverEdited: true,
                            }
                          : current
                      )
                    }
                    placeholder="What body movement should stand out?"
                    placeholderTextColor="#9CA3AF"
                    style={[styles.input, { minHeight: 64 }]}
                    multiline
                  />
                  {bodyCueWarnings.map((warning) => (
                    <View key={warning.id} style={styles.inlineWarningCard}>
                      <Text style={styles.inlineWarningText}>{warning.message}</Text>
                      <View style={styles.inlineWarningActions}>
                        <Pressable
                          style={[
                            styles.inlineDecisionChip,
                            warningPreferences[warning.id] === "accept" && styles.inlineDecisionChipActive,
                          ]}
                          onPress={() => saveWarningPreference(warning.id, "accept")}
                        >
                          <Text
                            style={[
                              styles.inlineDecisionText,
                              warningPreferences[warning.id] === "accept" &&
                                styles.inlineDecisionTextActive,
                            ]}
                          >
                            Accept warning
                          </Text>
                        </Pressable>
                        <Pressable
                          style={[
                            styles.inlineDecisionChip,
                            warningPreferences[warning.id] === "dismiss" && styles.inlineDecisionChipActiveMuted,
                          ]}
                          onPress={() => saveWarningPreference(warning.id, "dismiss")}
                        >
                          <Text
                            style={[
                              styles.inlineDecisionText,
                              warningPreferences[warning.id] === "dismiss" &&
                                styles.inlineDecisionTextMuted,
                            ]}
                          >
                            Dismiss warning
                          </Text>
                        </Pressable>
                      </View>
                    </View>
                  ))}

                  <Text style={styles.label}>Completion cue</Text>
                  <TextInput
                    value={eCompanionPlan?.completionCue || ""}
                    onChangeText={(value) =>
                      updateCompanionPlan((current) =>
                        current
                          ? {
                              ...current,
                              completionCue: cleanText(value, 180),
                              caregiverEdited: true,
                            }
                          : current
                      )
                    }
                    placeholder="How does the child know this part is done?"
                    placeholderTextColor="#9CA3AF"
                    style={styles.input}
                  />
                  {completionCueWarnings.map((warning) => (
                    <View key={warning.id} style={styles.inlineWarningCard}>
                      <Text style={styles.inlineWarningText}>{warning.message}</Text>
                      <View style={styles.inlineWarningActions}>
                        <Pressable
                          style={[
                            styles.inlineDecisionChip,
                            warningPreferences[warning.id] === "accept" && styles.inlineDecisionChipActive,
                          ]}
                          onPress={() => saveWarningPreference(warning.id, "accept")}
                        >
                          <Text
                            style={[
                              styles.inlineDecisionText,
                              warningPreferences[warning.id] === "accept" &&
                                styles.inlineDecisionTextActive,
                            ]}
                          >
                            Accept warning
                          </Text>
                        </Pressable>
                        <Pressable
                          style={[
                            styles.inlineDecisionChip,
                            warningPreferences[warning.id] === "dismiss" && styles.inlineDecisionChipActiveMuted,
                          ]}
                          onPress={() => saveWarningPreference(warning.id, "dismiss")}
                        >
                          <Text
                            style={[
                              styles.inlineDecisionText,
                              warningPreferences[warning.id] === "dismiss" &&
                                styles.inlineDecisionTextMuted,
                            ]}
                          >
                            Dismiss warning
                          </Text>
                        </Pressable>
                      </View>
                    </View>
                  ))}

                  <Text style={styles.label}>Why it matters</Text>
                  <TextInput
                    value={eCompanionPlan?.whyLine || ""}
                    onChangeText={(value) =>
                      updateCompanionPlan((current) =>
                        current
                          ? {
                              ...current,
                              whyLine: cleanText(value, 220),
                              caregiverEdited: true,
                            }
                          : current
                      )
                    }
                    placeholder="Short meaning line for the child"
                    placeholderTextColor="#9CA3AF"
                    style={[styles.input, { minHeight: 64 }]}
                    multiline
                  />

                  <Text style={styles.label}>Fallback support</Text>
                  <TextInput
                    value={eCompanionPlan?.fallbackCue || ""}
                    onChangeText={(value) =>
                      updateCompanionPlan((current) =>
                        current
                          ? {
                              ...current,
                              fallbackCue: cleanText(value, 220),
                              caregiverEdited: true,
                            }
                          : current
                      )
                    }
                    placeholder="What should Yimma say when this part feels hard?"
                    placeholderTextColor="#9CA3AF"
                    style={[styles.input, { minHeight: 64 }]}
                    multiline
                  />

                  <View style={styles.adaptRow}>
                    <Pressable
                      style={[styles.adaptChip, eCompanionPlan?.locked && styles.adaptChipActive]}
                      onPress={() =>
                        updateCompanionPlan((current) =>
                          current
                            ? {
                                ...current,
                                locked: !current.locked,
                                caregiverEdited: true,
                              }
                            : current
                        )
                      }
                    >
                      <Text
                        style={[
                          styles.adaptChipText,
                          eCompanionPlan?.locked && styles.adaptChipTextActive,
                        ]}
                      >
                        {eCompanionPlan?.locked ? "Plan locked" : "Lock this plan"}
                      </Text>
                    </Pressable>

                    <Pressable
                      style={[styles.secondaryBtnWide, ePlanRefreshing && { opacity: 0.6 }]}
                      onPress={onRefreshCompanionPlan}
                      disabled={ePlanRefreshing}
                    >
                      <Text style={styles.secondaryBtnText}>
                        {ePlanRefreshing ? "Refreshing..." : "Refresh inferred plan"}
                      </Text>
                    </Pressable>
                  </View>
                </View>

                <View style={styles.divider} />

                <Text style={styles.label}>Media (image or video)</Text>

                {eMedia?.uri ? (
                  <View style={styles.mediaPreviewCard}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.mediaLine}>
                        Attached: <Text style={{ fontWeight: "900" }}>{eMedia.kind.toUpperCase()}</Text>
                      </Text>
                      <Text style={styles.mediaUri} numberOfLines={2}>
                        {eMedia.uri}
                      </Text>
                    </View>

                    {eMedia.kind === "image" ? (
                      <Image source={{ uri: eMedia.uri }} style={styles.thumb} />
                    ) : (
                      <View style={styles.videoTag}>
                        <Text style={styles.videoTagText}>VIDEO</Text>
                      </View>
                    )}
                  </View>
                ) : (
                  <View style={styles.card}>
                    <Text style={styles.cardTitle}>No media attached</Text>
                    <Text style={styles.cardBody}>Add a short image or video for this step.</Text>
                  </View>
                )}

                <View style={{ flexDirection: "row", gap: 10, marginTop: 10 }}>
                  <Pressable style={styles.secondaryBtnWide} onPress={onPickMediaForEditingStep}>
                    <Text style={styles.secondaryBtnText}>{eMedia ? "Replace Media" : "Add Media"}</Text>
                  </Pressable>

                  <Pressable
                    style={[styles.secondaryBtnWide, { backgroundColor: "rgba(185,28,28,0.12)" }]}
                    onPress={onRemoveMediaForEditingStep}
                  >
                    <Text style={[styles.secondaryBtnText, { color: "#B91C1C" }]}>Remove Media</Text>
                  </Pressable>
                </View>

                <View style={{ marginTop: 12, flexDirection: "row", gap: 10 }}>
                  <Pressable style={styles.secondaryBtnWide} onPress={() => setStepEditOpen(false)}>
                    <Text style={styles.secondaryBtnText}>Cancel</Text>
                  </Pressable>
                  <Pressable style={styles.primaryBtnWide} onPress={onSaveStepEdits}>
                    <Text style={styles.primaryBtnText}>Save Step</Text>
                  </Pressable>
                </View>
              </>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16, backgroundColor: "#F9FAFB" },

  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },

  title: { fontSize: 22, fontWeight: "900", color: "#111827" },
  sub: { marginTop: 6, color: "#6B7280", fontWeight: "600" },

  liveCard: {
    marginTop: 12,
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  liveTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  liveTitle: { fontSize: 17, fontWeight: "900", color: "#111827" },
  liveMissionName: { marginTop: 10, fontSize: 18, fontWeight: "900", color: "#111827" },
  liveMissionMeta: { marginTop: 4, color: "#6B7280", fontWeight: "700", fontSize: 12 },

  statusPill: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 999,
    borderWidth: 1,
  },
  statusPillIdle: {
    backgroundColor: "#F3F4F6",
    borderColor: "#E5E7EB",
  },
  statusPillProgress: {
    backgroundColor: "#EEF2FF",
    borderColor: "#C7D2FE",
  },
  statusPillDone: {
    backgroundColor: "#ECFDF5",
    borderColor: "#A7F3D0",
  },
  statusPillText: { fontSize: 11, fontWeight: "900" },
  statusPillTextIdle: { color: "#6B7280" },
  statusPillTextProgress: { color: "#4338CA" },
  statusPillTextDone: { color: "#047857" },

  progressBarTrack: {
    marginTop: 12,
    height: 10,
    borderRadius: 999,
    backgroundColor: "#E5E7EB",
    overflow: "hidden",
  },
  progressBarFill: {
    height: 10,
    borderRadius: 999,
    backgroundColor: "#111827",
  },

  metricRow: {
    marginTop: 12,
    flexDirection: "row",
    gap: 10,
  },
  metricCard: {
    flex: 1,
    borderRadius: 14,
    backgroundColor: "#F9FAFB",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    paddingVertical: 12,
    paddingHorizontal: 10,
    alignItems: "center",
  },
  metricNumber: { fontSize: 20, fontWeight: "900", color: "#111827" },
  metricLabel: { marginTop: 4, fontSize: 11, fontWeight: "800", color: "#6B7280" },

  currentLine: {
    marginTop: 12,
    color: "#374151",
    fontWeight: "700",
    lineHeight: 18,
  },
  currentLineStrong: {
    fontWeight: "900",
    color: "#111827",
  },
  liveActionsRow: {
    marginTop: 12,
    flexDirection: "row",
    gap: 10,
  },

  heroCard: {
    marginTop: 12,
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },

  heroTitle: { fontSize: 17, fontWeight: "900", color: "#111827" },
  heroSub: { marginTop: 6, color: "#6B7280", fontWeight: "700", lineHeight: 18 },

  templatesCard: {
    marginTop: 12,
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },

  templatesTitle: { fontSize: 16, fontWeight: "900", color: "#111827" },
  templatesSub: { marginTop: 6, fontWeight: "700", color: "#6B7280", fontSize: 12, lineHeight: 16 },

  templateRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: "#F3F4F6",
  },

  templateName: { fontSize: 14, fontWeight: "900", color: "#111827" },
  templateMeta: { marginTop: 4, color: "#6B7280", fontWeight: "700", fontSize: 12 },

  templateAddBtn: {
    backgroundColor: "#111827",
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 14,
  },
  templateAddText: { color: "white", fontWeight: "900" },

  sectionTitle: {
    marginTop: 14,
    fontSize: 14,
    fontWeight: "900",
    color: "#111827",
    opacity: 0.85,
  },

  routineCard: {
    marginTop: 12,
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  routineTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    justifyContent: "space-between",
  },
  liveBadge: {
    borderRadius: 999,
    backgroundColor: "#111827",
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  liveBadgeText: {
    color: "#FFFFFF",
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 0.4,
  },

  routineName: { fontSize: 16, fontWeight: "900", color: "#111827" },
  routineMeta: { marginTop: 4, color: "#6B7280", fontWeight: "700", fontSize: 12 },
  routineSummary: { marginTop: 8, color: "#374151", fontWeight: "700", fontSize: 12, lineHeight: 16 },

  routineBtns: { flexDirection: "row", gap: 10, marginTop: 10 },

  blackBtn: {
    backgroundColor: "#111827",
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 14,
    alignSelf: "flex-start",
  },
  blackBtnText: { color: "white", fontWeight: "900" },

  generateBtn: {
    marginTop: 14,
    backgroundColor: "#111827",
    paddingVertical: 14,
    borderRadius: 16,
    alignItems: "center",
  },
  generateBtnText: { color: "#fff", fontWeight: "900" },

  primaryBtn: {
    backgroundColor: "black",
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 14,
  },
  primaryBtnText: { color: "white", fontWeight: "900" },

  secondaryBtn: {
    backgroundColor: "rgba(0,0,0,0.06)",
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 14,
  },
  secondaryBtnText: { color: "#111827", fontWeight: "900" },

  primaryBtnWide: {
    marginTop: 10,
    backgroundColor: "black",
    paddingVertical: 12,
    borderRadius: 14,
    alignItems: "center",
    flex: 1,
  },

  secondaryBtnWide: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.06)",
    paddingVertical: 12,
    borderRadius: 14,
    alignItems: "center",
  },

  dangerText: { color: "#B91C1C", fontWeight: "900" },

  advancedCard: {
    marginTop: 18,
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  advancedTitle: { fontSize: 15, fontWeight: "900", color: "#111827" },
  advancedSub: { marginTop: 6, color: "#6B7280", fontWeight: "700", lineHeight: 18, marginBottom: 12 },

  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    padding: 14,
    marginTop: 8,
  },
  cardTitle: { fontSize: 16, fontWeight: "900", color: "#111827" },
  cardBody: { marginTop: 6, color: "#6B7280", fontWeight: "600", lineHeight: 18 },
  planCard: {
    marginTop: 12,
    padding: 14,
    borderRadius: 16,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  planHeaderRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
  },
  planMetaBadge: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: "#E0F2FE",
    borderWidth: 1,
    borderColor: "#BAE6FD",
  },
  planMetaBadgeText: {
    color: "#0C4A6E",
    fontSize: 11,
    fontWeight: "800",
  },
  compareCard: {
    marginTop: 12,
    padding: 12,
    borderRadius: 14,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  learningBadgeRow: {
    marginTop: 10,
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    flexWrap: "wrap",
  },
  learningBadge: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: "#ECFDF5",
    borderWidth: 1,
    borderColor: "#A7F3D0",
  },
  learningBadgeText: {
    color: "#065F46",
    fontSize: 12,
    fontWeight: "800",
  },
  undoDecisionBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: "#EFF6FF",
    borderWidth: 1,
    borderColor: "#93C5FD",
  },
  undoDecisionText: {
    color: "#1D4ED8",
    fontSize: 12,
    fontWeight: "800",
  },
  compareTitle: {
    fontSize: 13,
    fontWeight: "900",
    color: "#111827",
  },
  compareLabel: {
    marginTop: 8,
    fontSize: 12,
    fontWeight: "800",
    color: "#475569",
  },
  compareBody: {
    marginTop: 4,
    color: "#475569",
    fontWeight: "600",
    lineHeight: 18,
  },
  warningLine: {
    marginTop: 8,
    color: "#92400E",
    fontWeight: "700",
    lineHeight: 18,
  },
  inlineWarningCard: {
    marginTop: 8,
    padding: 10,
    borderRadius: 12,
    backgroundColor: "#FFFBEB",
    borderWidth: 1,
    borderColor: "#FDE68A",
  },
  inlineWarningText: {
    color: "#92400E",
    fontWeight: "700",
    lineHeight: 18,
  },
  inlineWarningActions: {
    marginTop: 8,
    flexDirection: "row",
    gap: 8,
    flexWrap: "wrap",
  },
  inlineDecisionChip: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#FCD34D",
  },
  inlineDecisionChipActive: {
    backgroundColor: "#FEF3C7",
    borderColor: "#F59E0B",
  },
  inlineDecisionChipActiveMuted: {
    backgroundColor: "#F3F4F6",
    borderColor: "#CBD5E1",
  },
  inlineDecisionText: {
    color: "#92400E",
    fontWeight: "800",
    fontSize: 12,
  },
  inlineDecisionTextActive: {
    color: "#92400E",
  },
  inlineDecisionTextMuted: {
    color: "#475569",
  },

  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.35)",
    justifyContent: "center",
    padding: 16,
  },

  modalCard: {
    backgroundColor: "#F9FAFB",
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.25)",
  },

  modalTitle: { fontSize: 18, fontWeight: "900", color: "#111827" },

  label: {
    marginTop: 12,
    fontSize: 12,
    fontWeight: "900",
    color: "#111827",
    opacity: 0.75,
  },

  input: {
    marginTop: 6,
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontWeight: "700",
    color: "#111827",
  },

  modeRow: { flexDirection: "row", gap: 10, marginTop: 8 },

  modePill: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: 14,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },

  modePillActive: { backgroundColor: "#111827", borderColor: "#111827" },
  modeText: { fontWeight: "900", fontSize: 12, color: "#111827", textAlign: "center" },
  modeTextActive: { color: "white" },

  modalBtns: { flexDirection: "row", gap: 10, marginTop: 16 },

  modalSecondary: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 14,
    backgroundColor: "rgba(0,0,0,0.06)",
    alignItems: "center",
  },
  modalSecondaryText: { fontWeight: "900", color: "#111827" },

  modalPrimary: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 14,
    backgroundColor: "black",
    alignItems: "center",
  },
  modalPrimaryText: { fontWeight: "900", color: "white" },

  editTopRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },

  closeX: { fontWeight: "900", fontSize: 16, color: "#111827" },

  divider: { marginTop: 14, marginBottom: 10, height: 1, backgroundColor: "#E5E7EB" },

  stepRow: {
    flexDirection: "row",
    gap: 10,
    alignItems: "center",
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#E5E7EB",
  },

  stepTitle: { fontWeight: "900", color: "#111827" },
  stepBadgesRow: {
    marginTop: 6,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    alignItems: "center",
  },
  stepBadge: {
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  stepBadgeHard: {
    backgroundColor: "#FEF2F2",
    borderColor: "#FCA5A5",
  },
  stepBadgeBalanced: {
    backgroundColor: "#EFF6FF",
    borderColor: "#93C5FD",
  },
  stepBadgeEasy: {
    backgroundColor: "#ECFDF5",
    borderColor: "#86EFAC",
  },
  stepBadgeText: {
    fontSize: 11,
    fontWeight: "900",
  },
  stepBadgeTextHard: { color: "#B91C1C" },
  stepBadgeTextBalanced: { color: "#1D4ED8" },
  stepBadgeTextEasy: { color: "#047857" },
  stepSupportLine: {
    color: "#475569",
    fontWeight: "700",
    fontSize: 11,
  },
  stepTip: { marginTop: 4, color: "#6B7280", fontWeight: "700", fontSize: 12 },
  stepNote: { marginTop: 4, color: "#92400E", fontWeight: "700", fontSize: 12 },
  stepMeta: { marginTop: 6, color: "#6B7280", fontWeight: "800", fontSize: 12 },
  adaptRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 8,
  },
  adaptChip: {
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 999,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#D1D5DB",
  },
  adaptChipActive: {
    backgroundColor: "#DBEAFE",
    borderColor: "#60A5FA",
  },
  adaptChipText: {
    color: "#374151",
    fontSize: 12,
    fontWeight: "800",
  },
  adaptChipTextActive: {
    color: "#1D4ED8",
  },

  stepRemove: {
    backgroundColor: "rgba(185,28,28,0.12)",
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 12,
  },
  stepRemoveText: { color: "#B91C1C", fontWeight: "900", fontSize: 12 },

  mediaPreviewCard: {
    marginTop: 8,
    backgroundColor: "#fff",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    padding: 12,
    flexDirection: "row",
    gap: 10,
    alignItems: "center",
  },

  mediaLine: { color: "#111827", fontWeight: "800" },
  mediaUri: { marginTop: 4, color: "#6B7280", fontWeight: "700", fontSize: 12 },
  thumb: { width: 54, height: 54, borderRadius: 12, backgroundColor: "#F3F4F6" },

  videoTag: {
    width: 54,
    height: 54,
    borderRadius: 12,
    backgroundColor: "#111827",
    alignItems: "center",
    justifyContent: "center",
  },
  videoTagText: { color: "#fff", fontWeight: "900", fontSize: 10 },
});
