// components/ui/RoutineScene.tsx
// ✅ FULL FILE — Routine Scene (v4.1)
// ✅ FIX: compile-safe animated style typing
// ✅ FIX: keeps current visual logic intact
// ✅ Object-first teaching scene
// ✅ Uses routine micro-action engine for ordered focus objects
// ✅ Bigger primary object for clearer instruction
// ✅ Mascot acts as guide
// ✅ Real motion with react-native-reanimated
// ✅ Helper objects stay supportive and secondary
// ✅ Accepts full Yimma mascot pose set
// ✅ stepTip and stepNarration are optional for backward compatibility
// ✅ Emits active micro-action changes to parent for narration sync
// ✅ Adds pacing gap between micro-actions for slower, calmer teaching flow
// ✅ Mascot choreography switches pose per active micro-action
// ✅ Real background scene integration
// ✅ Background is less transparent
// ✅ Visual micro-step timer with countdown + progress bar
// ✅ FIX: micro-actions DO NOT loop anymore
// ✅ FIX: after final micro-action, scene holds on the last object calmly
// ✅ FIX: per-micro-action timer is stable and does not reset incorrectly

import { useEffect, useMemo, useRef, useState } from "react";
import { Image, ImageBackground, StyleSheet, Text, View } from "react-native";
import * as Haptics from "expo-haptics";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import type { ObjectAsset } from "../../ai/objectRegistry";
import { OBJECTS } from "../../ai/objectRegistry";
import { initAudioOnce, playEffectAsset } from "../../ai/audioBus";
import { buildRoutineMicroActions, type MicroAction } from "../../ai/routineMicroActions";
import type {
  YimmaRoutinePace,
  YimmaSensoryMode,
  YimmaVoiceLanguage,
} from "../../domain/coreSpine";
import type { RoutineActionId, RoutineSceneId } from "../../ai/routineVisuals";
import type { MascotPose } from "./mascotPoses";
import YimmaMascot from "./YimmaMascot";

export type RoutineSceneActiveMicroAction = {
  id: string;
  label: string;
  objectKey: string;
  objectLabel: string;
  say: string;
  durationMs: number;
  teachingPatternType?:
    | "body_part_focus"
    | "move_to_target"
    | "hold_position"
    | "wait_regulation"
    | "social_signal"
    | "help_request"
    | "transition_ready";
  teach?: string;
  bodyCue?: string;
  completionCue?: string;
  why?: string;
  fallbackCue?: string;
};

type Props = {
  stepTitle: string;
  stepTip?: string;
  stepWhy?: string;
  stepBoost?: string;
  stepNarration?: string;
  actionId?: RoutineActionId;
  sceneId?: RoutineSceneId;
  voiceLanguage?: YimmaVoiceLanguage;
  routinePace?: YimmaRoutinePace;
  sensoryMode?: YimmaSensoryMode;
  strongSkillMode?: "fade_support" | "independent_ready";
  mascotPose?: MascotPose;
  objects?: ObjectAsset[];
  isRunning?: boolean;
  immersive?: boolean;
  assistMode?: "none" | "help_start" | "wait" | "replay";
  waitGlow?: boolean;
  motionDemoTick?: number;
  motionDemoFocus?: boolean;
  startAffirmVisible?: boolean;
  startAffirmLabel?: string;
  hardStepSmallCueVisible?: boolean;
  hardStepSmallCueLabel?: string;
  samePartCueVisible?: boolean;
  samePartCueLabel?: string;
  nextPartSmallerCueVisible?: boolean;
  nextPartSmallerCueLabel?: string;
  calmerPartCueVisible?: boolean;
  calmerPartCueLabel?: string;
  repeatedHardReturnMode?: boolean;
  postHardStepTransitionMode?: boolean;
  postHardStepSlowStartMode?: boolean;
  steadyNowCueVisible?: boolean;
  steadyNowCueLabel?: string;
  steadyNowCueKind?: "school" | "care" | "home" | "calm";
  manualMicroFlow?: boolean;
  forcedMicroIndex?: number;
  onActiveMicroActionChange?: (payload: RoutineSceneActiveMicroAction | null) => void;
};

type SceneItem = {
  micro: MicroAction;
  obj: ObjectAsset;
};

type HelperRenderItem = SceneItem & {
  featured?: boolean;
};

const MICRO_ACTION_PACING_GAP_MS = 3200;
const MICRO_ACTION_TRANSITION_MS = 650;
const COMPLETION_BURST_VISIBLE_MS = 1700;
const MICRO_WIN_CHIME = require("../../assets/audio/magic/sparkle_01.mp3");

const BACKGROUNDS = {
  bathroom: require("../../assets/environments/background/background_bathroom.png"),
  bedroom: require("../../assets/environments/background/background_bedroom.png"),
  classroom: require("../../assets/environments/background/background_classroom.png"),
  kitchen: require("../../assets/environments/background/background_kitchen.png"),
} as const;

function norm(text: string) {
  return String(text || "").toLowerCase().trim();
}

function clamp(n: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, n));
}

function pacingGapMs(pace: YimmaRoutinePace) {
  switch (pace) {
    case "extra_gentle":
      return 4300;
    case "steady":
      return 3600;
    default:
      return MICRO_ACTION_PACING_GAP_MS;
  }
}

function formatSecondsLabel(msRemaining: number) {
  const sec = Math.max(1, Math.ceil(msRemaining / 1000));
  return `${sec}s`;
}

function sceneText(
  voiceLanguage: YimmaVoiceLanguage,
  key:
    | "bathroom"
    | "getting_ready"
    | "bedroom"
    | "kitchen"
    | "school"
    | "calm_time"
    | "clean_up"
    | "routine"
    | "do_this_now"
    | "routine_step"
    | "first_action"
    | "next_action"
    | "finish_action"
    | "focus_now"
    | "why_it_matters"
    | "yimma_boost"
    | "stay_last_action"
    | "no_object_yet"
    | "ok"
    | "small_win"
    | "step_complete"
    | "ready_zone"
    | "clean_hands_zone"
    | "brush_done_zone"
    | "toy_box_zone"
    | "school_ready_zone"
    | "calm_zone"
    | "body_care_zone"
    | "state_soapy"
    | "state_scrubbing"
    | "state_rinsed"
    | "state_dry"
    | "state_toothpaste_on"
    | "state_toothbrush_ready"
    | "state_brushing"
    | "state_spit_done"
    | "state_brush_rinsed"
    | "state_mouth_rinsed"
    | "state_put_away"
    | "state_in_box"
    | "state_ready"
    | "state_in_progress"
    | "state_shirt_ready"
    | "state_pants_ready"
    | "state_socks_ready"
    | "state_shoes_on"
    | "state_backpack_ready"
    | "reward_trail"
    | "trail_goal"
    | "next_object"
) {
  if (voiceLanguage === "fi-FI") {
    const fi = {
      bathroom: "Kylpyhuone",
      getting_ready: "Valmistautuminen",
      bedroom: "Makuuhuone",
      kitchen: "Keittio",
      school: "Koulu",
      calm_time: "Rauhoittuminen",
      clean_up: "Siivous",
      routine: "Rutiini",
      do_this_now: "Tee tama nyt",
      routine_step: "Rutiinin vaihe",
      first_action: "Ensimmainen vaihe",
      next_action: "Seuraava vaihe",
      finish_action: "Viimeinen vaihe",
      focus_now: "Katso nyt",
      why_it_matters: "Miksi tama auttaa",
      yimma_boost: "Yimma tsemppaa",
      stay_last_action: "Pysy tassa viimeisessa vaiheessa kunnes askel loppuu.",
      no_object_yet: "Ei esinetta viela",
      ok: "OK",
      small_win: "Pieni voitto",
      step_complete: "Valmis",
      ready_zone: "Valmis alue",
      clean_hands_zone: "Puhtaat kadet",
      brush_done_zone: "Harjaus valmis",
      toy_box_zone: "Lelulaatikko",
      school_ready_zone: "Valmis kouluun",
      calm_zone: "Rauhallinen tila",
      body_care_zone: "Keho hoidettu",
      state_soapy: "Saippuaa kasissa",
      state_scrubbing: "Pesu meneillaan",
      state_rinsed: "Huuhdeltu",
      state_dry: "Kuiva",
      state_toothpaste_on: "Tahna valmis",
      state_toothbrush_ready: "Harja valmis",
      state_brushing: "Harjaus meneillaan",
      state_spit_done: "Syljetty",
      state_brush_rinsed: "Harja huuhdeltu",
      state_mouth_rinsed: "Suu huuhdeltu",
      state_put_away: "Laitettu takaisin",
      state_in_box: "Laatikossa",
      state_ready: "Valmis",
      state_in_progress: "Meneillaan",
      state_shirt_ready: "Paita paalla",
      state_pants_ready: "Housut paalla",
      state_socks_ready: "Sukat paalla",
      state_shoes_on: "Kengat jalassa",
      state_backpack_ready: "Reppu valmiina",
      reward_trail: "Palkintopolku",
      trail_goal: "Jatka eteenpain",
      next_object: "Seuraava esine",
    } as const;
    return fi[key];
  }

  const en = {
    bathroom: "Bathroom",
    getting_ready: "Getting Ready",
    bedroom: "Bedroom",
    kitchen: "Kitchen",
    school: "School",
    calm_time: "Calm Time",
    clean_up: "Clean Up",
    routine: "Routine",
    do_this_now: "Do this now",
    routine_step: "Routine step",
    first_action: "First action",
    next_action: "Next action",
    finish_action: "Finish action",
    focus_now: "Focus now",
    why_it_matters: "Why it matters",
    yimma_boost: "Yimma boost",
    stay_last_action: "Stay with this last action until the step finishes.",
    no_object_yet: "No object yet",
    ok: "OK",
    small_win: "Small win",
    step_complete: "Done",
    ready_zone: "Ready zone",
    clean_hands_zone: "Clean hands zone",
    brush_done_zone: "Brushing done",
    toy_box_zone: "Toy box",
    school_ready_zone: "Ready for school",
    calm_zone: "Calm corner",
    body_care_zone: "Body care done",
    state_soapy: "Soapy",
    state_scrubbing: "Scrubbing",
    state_rinsed: "Rinsed",
    state_dry: "Dry",
    state_toothpaste_on: "Toothpaste on",
    state_toothbrush_ready: "Toothbrush ready",
    state_brushing: "Brushing",
    state_spit_done: "Spit done",
    state_brush_rinsed: "Brush rinsed",
    state_mouth_rinsed: "Rinsed mouth",
    state_put_away: "Put away",
    state_in_box: "In the box",
    state_ready: "Ready",
    state_in_progress: "In progress",
    state_shirt_ready: "Shirt on",
    state_pants_ready: "Pants on",
    state_socks_ready: "Socks on",
    state_shoes_on: "Shoes on",
    state_backpack_ready: "Backpack ready",
    reward_trail: "Reward trail",
    trail_goal: "Keep going",
    next_object: "Next object",
  } as const;
  return en[key];
}

function pickStageLabel(actionId: RoutineActionId, stepTitle: string, voiceLanguage: YimmaVoiceLanguage) {
  switch (actionId) {
    case "bathroom_toilet":
    case "wash_hands":
    case "brush_teeth":
      return sceneText(voiceLanguage, "bathroom");
    case "get_dressed":
    case "shoes_backpack":
      return sceneText(voiceLanguage, "getting_ready");
    case "wake_up":
      return sceneText(voiceLanguage, "bedroom");
    case "snack_drink":
      return sceneText(voiceLanguage, "kitchen");
    case "homework_focus":
      return sceneText(voiceLanguage, "school");
    case "calm_breathing":
      return sceneText(voiceLanguage, "calm_time");
    case "cleanup_toys":
      return sceneText(voiceLanguage, "clean_up");
    default:
      return norm(stepTitle).includes("school")
        ? sceneText(voiceLanguage, "school")
        : sceneText(voiceLanguage, "routine");
  }
}

function pickSupportLine(actionId: RoutineActionId) {
  switch (actionId) {
    case "brush_teeth":
      return "Follow the real brushing order, one mouth-care action at a time.";
    case "wash_hands":
    case "bathroom_toilet":
      return "Follow the bathroom objects in the same order you would use them in real life.";
    case "get_dressed":
      return "Focus on one clothing item at a time until your body is ready.";
    case "shoes_backpack":
      return "Finish the getting-ready items in the same order you leave the house.";
    case "snack_drink":
      return "Move through the snack objects in a real mealtime order.";
    case "calm_breathing":
      return "Slow down and follow the calm sequence with gentle timing.";
    case "cleanup_toys":
      return "Pick up one item, move it, then place it where it belongs.";
    case "homework_focus":
      return "Set up your real school tools before starting the first small part.";
    default:
      return "Focus on one object at a time. Yimma will guide you.";
  }
}

function environmentZoneLabel(
  actionId: RoutineActionId,
  voiceLanguage: YimmaVoiceLanguage
) {
  switch (actionId) {
    case "wash_hands":
      return sceneText(voiceLanguage, "clean_hands_zone");
    case "brush_teeth":
      return sceneText(voiceLanguage, "brush_done_zone");
    case "cleanup_toys":
      return sceneText(voiceLanguage, "toy_box_zone");
    case "homework_focus":
    case "shoes_backpack":
    case "get_dressed":
      return sceneText(voiceLanguage, "school_ready_zone");
    case "calm_breathing":
      return sceneText(voiceLanguage, "calm_zone");
    case "bathroom_toilet":
      return sceneText(voiceLanguage, "body_care_zone");
    default:
      return sceneText(voiceLanguage, "ready_zone");
  }
}

function primaryStateLabel(args: {
  actionId: RoutineActionId;
  voiceLanguage: YimmaVoiceLanguage;
  primaryMicroId?: string;
  completedMicroIds: string[];
}) {
  const current = norm(args.primaryMicroId || "");
  const done = args.completedMicroIds.map((id) => norm(id));

  if (args.actionId === "wash_hands" || args.actionId === "bathroom_toilet") {
    if (current.includes("dry") || done.some((id) => id.includes("dry"))) {
      return sceneText(args.voiceLanguage, "state_dry");
    }
    if (current.includes("rinse") || done.some((id) => id.includes("rinse"))) {
      return sceneText(args.voiceLanguage, "state_rinsed");
    }
    if (current.includes("rub") || done.some((id) => id.includes("get_soap") || id.includes("rub"))) {
      return sceneText(args.voiceLanguage, "state_scrubbing");
    }
    if (current.includes("soap")) {
      return sceneText(args.voiceLanguage, "state_soapy");
    }
  }

  if (args.actionId === "brush_teeth") {
    if (current.includes("put_away") || done.some((id) => id.includes("put_away"))) {
      return sceneText(args.voiceLanguage, "state_put_away");
    }
    if (current.includes("rinse_brush") || done.some((id) => id.includes("rinse_brush"))) {
      return sceneText(args.voiceLanguage, "state_brush_rinsed");
    }
    if (current.includes("rinse_mouth") || done.some((id) => id.includes("rinse_mouth"))) {
      return sceneText(args.voiceLanguage, "state_mouth_rinsed");
    }
    if (current.includes("spit") || done.some((id) => id.includes("spit"))) {
      return sceneText(args.voiceLanguage, "state_spit_done");
    }
    if (current.includes("top_teeth") || current.includes("bottom_teeth") || current.includes("front_teeth")) {
      return sceneText(args.voiceLanguage, "state_brushing");
    }
    if (current.includes("add_toothpaste") || done.some((id) => id.includes("add_toothpaste"))) {
      return sceneText(args.voiceLanguage, "state_toothpaste_on");
    }
    if (current.includes("pick_toothbrush") || done.some((id) => id.includes("pick_toothbrush"))) {
      return sceneText(args.voiceLanguage, "state_toothbrush_ready");
    }
  }

  if (args.actionId === "cleanup_toys") {
    if (current.includes("put_away") || done.some((id) => id.includes("put_away"))) {
      return sceneText(args.voiceLanguage, "state_in_box");
    }
  }

  if (args.actionId === "get_dressed") {
    if (current.includes("put_on_socks") || done.some((id) => id.includes("put_on_socks"))) {
      return sceneText(args.voiceLanguage, "state_socks_ready");
    }
    if (current.includes("put_on_pants") || done.some((id) => id.includes("put_on_pants"))) {
      return sceneText(args.voiceLanguage, "state_pants_ready");
    }
    if (current.includes("put_on_shirt") || done.some((id) => id.includes("put_on_shirt"))) {
      return sceneText(args.voiceLanguage, "state_shirt_ready");
    }
  }

  if (args.actionId === "shoes_backpack") {
    if (current.includes("pick_up_backpack") || done.some((id) => id.includes("pick_up_backpack"))) {
      return sceneText(args.voiceLanguage, "state_backpack_ready");
    }
    if (current.includes("put_on_shoes") || done.some((id) => id.includes("put_on_shoes"))) {
      return sceneText(args.voiceLanguage, "state_shoes_on");
    }
  }

  if (args.actionId === "homework_focus" || args.actionId === "shoes_backpack" || args.actionId === "get_dressed") {
    if (done.length > 0) {
      return sceneText(args.voiceLanguage, "state_ready");
    }
  }

  return sceneText(args.voiceLanguage, "state_in_progress");
}

function pickBackgroundKey(sceneId?: RoutineSceneId): keyof typeof BACKGROUNDS | null {
  switch (sceneId) {
    case "bathroom":
      return "bathroom";
    case "bedroom":
    case "calm_corner":
    case "cleanup_zone":
      return "bedroom";
    case "kitchen":
      return "kitchen";
    case "classroom":
      return "classroom";
    default:
      return null;
  }
}

function helperPriority(actionId: RoutineActionId, currentMicroId?: string, item?: SceneItem | null) {
  const current = norm(currentMicroId || "");
  const micro = norm(item?.micro?.id || "");
  const key = norm(item?.obj?.key || "");

  if (actionId === "brush_teeth") {
    if (current.includes("pick_toothbrush") && key === "toothpaste") return 10;
    if (current.includes("pick_toothpaste") && key === "toothbrush") return 10;
    if (current.includes("add_toothpaste") && key === "toothpaste") return 10;
    if ((current.includes("top_teeth") || current.includes("bottom_teeth") || current.includes("front_teeth")) && key === "sink") return 9;
    if (current.includes("spit") && key === "sink") return 10;
    if (current.includes("rinse_mouth") && key === "cup_rinse") return 10;
    if (current.includes("rinse_brush") && key === "sink") return 10;
    if (current.includes("put_away") && key === "toothbrush") return 10;
  }

  if (actionId === "get_dressed") {
    if (current.includes("pick_shirt") && key === "shirt") return 10;
    if (current.includes("put_on_shirt") && key === "pants") return 9;
    if (current.includes("pick_pants") && key === "pants") return 10;
    if (current.includes("put_on_pants") && key === "socks") return 9;
    if (current.includes("pick_socks") && key === "socks") return 10;
    if (current.includes("put_on_socks") && key === "shoes") return 10;
  }

  if (actionId === "shoes_backpack") {
    if (current.includes("find_shoes") && key === "shoes") return 10;
    if (current.includes("put_on_shoes") && key === "backpack") return 9;
    if (current.includes("find_backpack") && key === "backpack") return 10;
    if (current.includes("pick_up_backpack") && key === "backpack") return 10;
  }

  if (micro.includes("pick") || micro.includes("find") || micro.includes("put_on")) return 4;
  return 0;
}

function inferAnimationType(actionId: RoutineActionId, microId?: string, objectKey?: string) {
  const micro = norm(microId || "");
  const key = norm(objectKey || "");

  if (actionId === "brush_teeth") {
    if (micro.includes("add_toothpaste")) return "apply";
    if (micro.includes("top_teeth") || micro.includes("bottom_teeth") || micro.includes("front_teeth")) return "brush";
    if (micro.includes("spit") || micro.includes("rinse")) return "rinse";
    return "reach";
  }

  if (actionId === "wash_hands" || actionId === "bathroom_toilet") {
    if (micro.includes("rub") || key === "soap") return "scrub";
    if (micro.includes("dry") || key === "towel") return "dry";
    if (micro.includes("turn_on") || micro.includes("turn_off") || key === "sink") return "tap";
    return "reach";
  }

  if (actionId === "get_dressed" || actionId === "shoes_backpack") {
    if (micro.includes("put_on")) return "wear";
    if (micro.includes("pick") || micro.includes("find")) return "reach";
    return "lift";
  }

  if (actionId === "snack_drink") {
    if (micro.includes("drink")) return "sip";
    if (micro.includes("bite")) return "bite";
    return "reach";
  }

  if (actionId === "calm_breathing") {
    return "breathe";
  }

  if (actionId === "cleanup_toys") {
    if (micro.includes("put_away")) return "place";
    return "lift";
  }

  if (actionId === "homework_focus") {
    if (micro.includes("start")) return "write";
    if (micro.includes("open")) return "open";
    return "focus";
  }

  if (actionId === "wake_up") {
    return "rise";
  }

  return "generic";
}

function pickRotationMs(stepTitle: string) {
  const t = norm(stepTitle);

  if (t.includes("breathe") || t.includes("calm")) return 2400;
  if (t.includes("bathroom")) return 2200;
  if (t.includes("brush")) return 2200;
  if (t.includes("wash")) return 2200;

  return 2200;
}

function microActionToObject(m: MicroAction): ObjectAsset | null {
  const found = OBJECTS[m.objectKey];
  return found ?? null;
}

function isGenericObjectKey(key?: string | null) {
  const k = norm(key || "");
  return k === "toy" || k === "object" || k === "item" || k === "block";
}

function dedupeObjects(list: ObjectAsset[]) {
  const seen = new Set<string>();
  const out: ObjectAsset[] = [];

  for (const obj of list) {
    if (!obj?.key) continue;
    if (seen.has(obj.key)) continue;
    seen.add(obj.key);
    out.push(obj);
  }

  return out;
}

function isHomeworkObjectKey(key?: string | null) {
  const k = norm(key || "");
  return k === "school_desk" || k === "notebook" || k === "pencil" || k === "backpack";
}

function buildFallbackSpeech(stepTitle: string, obj: ObjectAsset, idx: number, total: number) {
  return buildFallbackSpeechForLanguage(stepTitle, obj, idx, total, "en-US");
}

function buildFallbackSpeechForLanguage(
  stepTitle: string,
  obj: ObjectAsset,
  idx: number,
  total: number,
  voiceLanguage: YimmaVoiceLanguage = "en-US"
) {
  const t = norm(stepTitle);

  if (voiceLanguage === "fi-FI") {
    if (t.includes("homework") || t.includes("school")) {
      if (obj.key === "backpack") return "Katso ensin reppua.";
      if (obj.key === "notebook") return "Katso nyt vihkoa.";
      if (obj.key === "pencil") return "Ota nyt lyijykyna valmiiksi.";
      return `Katso nyt ${obj.label.toLowerCase()}.`;
    }

    if (t.includes("brush")) {
      if (obj.key === "toothbrush") return "Katso hammasharjaa.";
      if (obj.key === "toothpaste") return "Katso nyt hammastahnaa.";
    }

    if (t.includes("wash")) {
      if (obj.key === "sink") return "Mene altaalle.";
      if (obj.key === "soap" || obj.key === "soap_dispenser") return "Kayta nyt saippuaa.";
      if (obj.key === "towel") return "Kuivaa nyt pyyhkeella.";
    }

    if (idx === total - 1) {
      return `Viimeistele ${obj.label.toLowerCase()} avulla.`;
    }

    return `Katso nyt ${obj.label.toLowerCase()}.`;
  }

  if (t.includes("homework") || t.includes("school")) {
    if (obj.key === "backpack") return "Look at your backpack first.";
    if (obj.key === "notebook") return "Now focus on your notebook.";
    if (obj.key === "pencil") return "Now get your pencil ready.";
    if (obj.key === "eraser") return "Keep your eraser nearby.";
    return `Now focus on the ${obj.label.toLowerCase()}.`;
  }

  if (t.includes("brush")) {
    if (obj.key === "toothbrush") return "Focus on the toothbrush.";
    if (obj.key === "toothpaste") return "Now look at the toothpaste.";
  }

  if (t.includes("wash")) {
    if (obj.key === "sink") return "Go to the sink.";
    if (obj.key === "soap" || obj.key === "soap_dispenser") return "Now use the soap.";
    if (obj.key === "towel") return "Now dry with the towel.";
  }

  if (idx === total - 1) {
    return `Finish with the ${obj.label.toLowerCase()}.`;
  }

  return `Now focus on the ${obj.label.toLowerCase()}.`;
}

function buildVisualFirstSceneObjects(args: {
  stepTitle: string;
  stepTip?: string;
  stepNarration?: string;
  actionId?: RoutineActionId;
  voiceLanguage?: YimmaVoiceLanguage;
  fallbackObjects?: ObjectAsset[];
}) {
  const microActions = buildRoutineMicroActions({
    title: args.stepTitle,
    tip: args.stepTip,
    narration: args.stepNarration,
    actionId: args.actionId,
    voiceLanguage: args.voiceLanguage,
  });

  const mappedMicroItems = microActions
    .map((m) => {
      const obj = microActionToObject(m);
      if (!obj) return null;
      return { micro: m, obj };
    })
    .filter(Boolean) as SceneItem[];

  const fallback = dedupeObjects(Array.isArray(args.fallbackObjects) ? args.fallbackObjects : []);
  const homeworkOnlyMapped = args.actionId === "homework_focus"
    ? mappedMicroItems.filter((item) => isHomeworkObjectKey(item.obj.key))
    : mappedMicroItems;
  const homeworkOnlyFallback = args.actionId === "homework_focus"
    ? fallback.filter((obj) => isHomeworkObjectKey(obj.key))
    : fallback;

  const strongFallback = homeworkOnlyFallback.filter((obj) => !isGenericObjectKey(obj.key));
  const mappedHasStrongVisual = homeworkOnlyMapped.some((item) => !isGenericObjectKey(item.obj.key));

  if (args.actionId === "homework_focus" && homeworkOnlyMapped.length > 0) {
    return homeworkOnlyMapped;
  }

  if (strongFallback.length > 0) {
    return strongFallback.slice(0, 5).map((obj, idx) => {
      const matchedMicro =
        homeworkOnlyMapped.find((item) => item.obj.key === obj.key) ??
        homeworkOnlyMapped[idx] ??
        null;

      const durationMs = matchedMicro?.micro?.durationMs ?? 2200;

      return {
        micro: matchedMicro?.micro ?? {
          id: `visual_${obj.key}_${idx}`,
          label: obj.label,
          objectKey: obj.key as any,
          say: buildFallbackSpeechForLanguage(
            args.stepTitle,
            obj,
            idx,
            strongFallback.length,
            args.voiceLanguage
          ),
          durationMs,
        },
        obj,
      };
    });
  }

  if (mappedHasStrongVisual) {
    return homeworkOnlyMapped;
  }

  if (homeworkOnlyFallback.length > 0) {
    return homeworkOnlyFallback.slice(0, 5).map((obj, idx) => ({
      micro: {
        id: `fallback_${obj.key}_${idx}`,
        label: obj.label,
        objectKey: obj.key as any,
        say: buildFallbackSpeechForLanguage(
          args.stepTitle,
          obj,
          idx,
          homeworkOnlyFallback.length,
          args.voiceLanguage
        ),
        durationMs: 2200,
      },
      obj,
    }));
  }

  if (homeworkOnlyMapped.length) {
    return homeworkOnlyMapped;
  }

  return [];
}

function pickMascotPoseForMicroAction(params: {
  actionId: RoutineActionId;
  stepTitle: string;
  micro?: MicroAction | null;
  fallbackPose?: MascotPose;
}): MascotPose {
  const stepTitle = norm(params.stepTitle);
  const label = norm(params.micro?.label || "");
  const say = norm(params.micro?.say || "");
  const objectKey = norm(params.micro?.objectKey || "");

  const combined = `${stepTitle} ${label} ${say} ${objectKey}`.trim();

  if (params.actionId === "homework_focus") {
    return "think";
  }

  if (params.actionId === "cleanup_toys") {
    return "point";
  }

  if (
    combined.includes("brush") ||
    objectKey === "toothbrush" ||
    objectKey === "toothpaste"
  ) {
    return "brush";
  }

  if (
    combined.includes("wash") ||
    combined.includes("soap") ||
    combined.includes("dry hands") ||
    combined.includes("rinse") ||
    objectKey === "soap_dispenser" ||
    objectKey === "soap" ||
    objectKey === "sink" ||
    objectKey === "towel" ||
    objectKey === "cup_rinse"
  ) {
    return "wash";
  }

  if (
    combined.includes("breathe") ||
    combined.includes("calm") ||
    combined.includes("slow breath") ||
    objectKey === "breathing_bubble" ||
    objectKey === "calm_jar" ||
    objectKey === "timer" ||
    objectKey === "headphones" ||
    objectKey === "weighted_blanket"
  ) {
    return "breathe";
  }

  if (
    combined.includes("hello") ||
    combined.includes("wave") ||
    combined.includes("good morning") ||
    combined.includes("good night") ||
    combined.includes("hi")
  ) {
    return "wave";
  }

  if (
    combined.includes("help") ||
    combined.includes("stuck") ||
    combined.includes("scared") ||
    combined.includes("support")
  ) {
    return "help";
  }

  if (
    combined.includes("wake up") ||
    combined.includes("sit up") ||
    combined.includes("check") ||
    combined.includes("look") ||
    combined.includes("find") ||
    combined.includes("open backpack") ||
    combined.includes("check notebook") ||
    combined.includes("check pencil")
  ) {
    return "think";
  }

  if (
    combined.includes("focus") ||
    combined.includes("pick") ||
    combined.includes("put on") ||
    combined.includes("pick up") ||
    combined.includes("go to") ||
    combined.includes("sit on") ||
    combined.includes("use toilet paper") ||
    combined.includes("take a drink") ||
    combined.includes("take your snack") ||
    combined.includes("backpack") ||
    combined.includes("notebook") ||
    combined.includes("pencil")
  ) {
    return "point";
  }

  return params.fallbackPose || "point";
}

function AnimatedHelperObject({
  obj,
  side,
  immersive = false,
  featured = false,
  spotlight = false,
  calmMode = false,
  slowStartMode = false,
  mutedHint = false,
  voiceLanguage = "en-US",
}: {
  obj: ObjectAsset;
  side: "left" | "right";
  immersive?: boolean;
  featured?: boolean;
  spotlight?: boolean;
  calmMode?: boolean;
  slowStartMode?: boolean;
  mutedHint?: boolean;
  voiceLanguage?: YimmaVoiceLanguage;
}) {
  const bob = useSharedValue(0);
  const rotate = useSharedValue(0);
  const scale = useSharedValue(1);
  const spotlightBoost = useSharedValue(1);
  const mutedOpacity = useSharedValue(1);
  const slowStartScale = useSharedValue(1);
  const slowStartBob = useSharedValue(0);

  useEffect(() => {
    if (calmMode) {
      bob.value = withTiming(0, { duration: 220 });
      rotate.value = withTiming(0, { duration: 220 });
      scale.value = withTiming(spotlight ? 1.02 : 1, { duration: 220 });
      return;
    }
    bob.value = withRepeat(
      withSequence(
        withTiming(-3, { duration: 1800, easing: Easing.inOut(Easing.ease) }),
        withTiming(0, { duration: 1800, easing: Easing.inOut(Easing.ease) })
      ),
      -1,
      false
    );

    rotate.value = withRepeat(
      withSequence(
        withTiming(side === "left" ? -3 : 3, { duration: 1800, easing: Easing.inOut(Easing.ease) }),
        withTiming(side === "left" ? 3 : -3, { duration: 1800, easing: Easing.inOut(Easing.ease) })
      ),
      -1,
      true
    );

    scale.value = withRepeat(
      withSequence(
        withTiming(1.02, { duration: 1800, easing: Easing.inOut(Easing.ease) }),
        withTiming(0.99, { duration: 1800, easing: Easing.inOut(Easing.ease) })
      ),
      -1,
      false
    );
  }, [bob, rotate, scale, side, calmMode, spotlight]);

  useEffect(() => {
    if (!spotlight || calmMode) {
      spotlightBoost.value = withTiming(1, { duration: 180 });
      return;
    }

    spotlightBoost.value = 1;
    spotlightBoost.value = withSequence(
      withTiming(1.14, { duration: 180, easing: Easing.out(Easing.cubic) }),
      withTiming(1.05, { duration: 220, easing: Easing.out(Easing.cubic) })
    );
  }, [spotlight, calmMode, spotlightBoost]);

  useEffect(() => {
    if (!mutedHint) {
      mutedOpacity.value = withTiming(1, { duration: 180 });
      return;
    }

    mutedOpacity.value = 1;
    mutedOpacity.value = withSequence(
      withTiming(0.56, { duration: 170, easing: Easing.out(Easing.cubic) }),
      withTiming(0.84, { duration: 260, easing: Easing.out(Easing.cubic) })
    );
  }, [mutedHint, mutedOpacity]);

  useEffect(() => {
    if (!slowStartMode) {
      slowStartScale.value = withTiming(1, { duration: 180 });
      slowStartBob.value = withTiming(0, { duration: 180 });
      return;
    }

    slowStartScale.value = 0.985;
    slowStartBob.value = side === "left" ? 3 : 2;
    slowStartScale.value = withTiming(1, {
      duration: 1000,
      easing: Easing.out(Easing.cubic),
    });
    slowStartBob.value = withTiming(0, {
      duration: 1000,
      easing: Easing.out(Easing.cubic),
    });
  }, [slowStartMode, slowStartScale, slowStartBob, side, obj.key]);

  const animatedStyle = useAnimatedStyle(
    () =>
      ({
        transform: [
          { translateY: bob.value + slowStartBob.value },
          { rotate: `${rotate.value}deg` },
          { scale: scale.value * spotlightBoost.value * slowStartScale.value },
        ],
        opacity: mutedOpacity.value,
      }) as any
  );

  return (
    <Animated.View
      style={[
        styles.helperObjectCard,
        immersive && styles.helperObjectCardImmersive,
        immersive && featured && styles.helperObjectCardImmersiveFeatured,
        immersive && featured && side === "left" && styles.helperObjectCardImmersiveFeaturedLeft,
        immersive && featured && side === "right" && styles.helperObjectCardImmersiveFeaturedRight,
        spotlight && styles.helperObjectCardSpotlight,
        calmMode && !spotlight && styles.helperObjectCardCalm,
        animatedStyle,
      ] as any}
    >
      <Image
        source={obj.source}
        style={[
          styles.helperObjectImage,
          immersive && styles.helperObjectImageImmersive,
          immersive && featured && styles.helperObjectImageImmersiveFeatured,
        ]}
        resizeMode="contain"
      />
      {!immersive ? (
        <Text style={styles.helperObjectLabel} numberOfLines={1}>
          {obj.label}
        </Text>
      ) : featured ? (
        <View style={styles.helperFeaturedBadge}>
          <Text style={styles.helperFeaturedBadgeEyebrow} numberOfLines={1}>
            {sceneText(voiceLanguage, "next_object")}
          </Text>
          <Text style={styles.helperFeaturedBadgeText} numberOfLines={1}>
            {obj.label}
          </Text>
        </View>
      ) : null}
    </Animated.View>
  );
}

function AnimatedPrimaryObject({
  obj,
  actionId,
  microId,
  stateLabel,
  immersive = false,
  spotlight = false,
  calmMode = false,
  mutedHint = false,
  demoMotionTick = 0,
  slowStartMode = false,
}: {
  obj: ObjectAsset;
  actionId: RoutineActionId;
  microId?: string;
  stateLabel?: string;
  immersive?: boolean;
  spotlight?: boolean;
  calmMode?: boolean;
  mutedHint?: boolean;
  demoMotionTick?: number;
  slowStartMode?: boolean;
}) {
  const actionType = inferAnimationType(actionId, microId, obj.key);

  const bob = useSharedValue(0);
  const scale = useSharedValue(1);
  const rotate = useSharedValue(0);
  const glow = useSharedValue(0.18);
  const spotlightBoost = useSharedValue(1);
  const mutedOpacity = useSharedValue(1);
  const demoY = useSharedValue(0);
  const demoRotate = useSharedValue(0);
  const demoScale = useSharedValue(1);
  const entranceY = useSharedValue(20);
  const entranceScale = useSharedValue(0.94);
  const entranceOpacity = useSharedValue(0);
  const slowStartScale = useSharedValue(1);
  const slowStartBob = useSharedValue(0);

  useEffect(() => {
    entranceY.value = 18;
    entranceScale.value = 0.95;
    entranceOpacity.value = 0;

    entranceY.value = withTiming(0, {
      duration: MICRO_ACTION_TRANSITION_MS,
      easing: Easing.out(Easing.cubic),
    });
    entranceScale.value = withTiming(1, {
      duration: MICRO_ACTION_TRANSITION_MS,
      easing: Easing.out(Easing.cubic),
    });
    entranceOpacity.value = withTiming(1, {
      duration: Math.round(MICRO_ACTION_TRANSITION_MS * 0.8),
      easing: Easing.out(Easing.cubic),
    });
  }, [actionType, entranceOpacity, entranceScale, entranceY, microId, obj.key]);

  useEffect(() => {
    if (calmMode) {
      bob.value = withTiming(0, { duration: 240 });
      rotate.value = withTiming(0, { duration: 240 });
      scale.value = withTiming(spotlight ? 1.03 : 1, { duration: 240 });
      glow.value = withTiming(spotlight ? 0.34 : 0.2, { duration: 240 });
      return;
    }
    if (actionType === "brush") {
      bob.value = withRepeat(
        withSequence(
          withTiming(-8, { duration: 760, easing: Easing.inOut(Easing.ease) }),
          withTiming(0, { duration: 760, easing: Easing.inOut(Easing.ease) })
        ),
        -1,
        false
      );

      rotate.value = withRepeat(
        withSequence(
          withTiming(-5, { duration: 760, easing: Easing.inOut(Easing.ease) }),
          withTiming(5, { duration: 760, easing: Easing.inOut(Easing.ease) }),
          withTiming(0, { duration: 760, easing: Easing.inOut(Easing.ease) })
        ),
        -1,
        false
      );

      scale.value = withRepeat(
        withSequence(
          withTiming(1.06, { duration: 920, easing: Easing.inOut(Easing.ease) }),
          withTiming(1, { duration: 920, easing: Easing.inOut(Easing.ease) })
        ),
        -1,
        false
      );
    } else if (actionType === "apply" || actionType === "tap") {
      bob.value = withRepeat(
        withSequence(
          withTiming(-4, { duration: 920, easing: Easing.inOut(Easing.ease) }),
          withTiming(0, { duration: 920, easing: Easing.inOut(Easing.ease) })
        ),
        -1,
        false
      );

      rotate.value = withRepeat(
        withSequence(
          withTiming(-8, { duration: 920, easing: Easing.inOut(Easing.ease) }),
          withTiming(8, { duration: 920, easing: Easing.inOut(Easing.ease) }),
          withTiming(0, { duration: 760, easing: Easing.inOut(Easing.ease) })
        ),
        -1,
        false
      );

      scale.value = withRepeat(
        withSequence(
          withTiming(1.03, { duration: 920, easing: Easing.inOut(Easing.ease) }),
          withTiming(1, { duration: 920, easing: Easing.inOut(Easing.ease) })
        ),
        -1,
        false
      );
    } else if (actionType === "scrub" || actionType === "dry") {
      bob.value = withRepeat(
        withSequence(
          withTiming(-7, { duration: 900, easing: Easing.inOut(Easing.ease) }),
          withTiming(0, { duration: 900, easing: Easing.inOut(Easing.ease) })
        ),
        -1,
        false
      );

      rotate.value = withRepeat(
        withSequence(
          withTiming(-3, { duration: 900, easing: Easing.inOut(Easing.ease) }),
          withTiming(3, { duration: 900, easing: Easing.inOut(Easing.ease) }),
          withTiming(0, { duration: 900, easing: Easing.inOut(Easing.ease) })
        ),
        -1,
        false
      );

      scale.value = withRepeat(
        withSequence(
          withTiming(1.06, { duration: 900, easing: Easing.inOut(Easing.ease) }),
          withTiming(1, { duration: 900, easing: Easing.inOut(Easing.ease) })
        ),
        -1,
        false
      );
    } else if (actionType === "rinse" || actionType === "sip" || actionType === "bite") {
      bob.value = withRepeat(
        withSequence(
          withTiming(-9, { duration: 850, easing: Easing.inOut(Easing.ease) }),
          withTiming(0, { duration: 850, easing: Easing.inOut(Easing.ease) })
        ),
        -1,
        false
      );

      rotate.value = withRepeat(
        withSequence(
          withTiming(-8, { duration: 850, easing: Easing.inOut(Easing.ease) }),
          withTiming(8, { duration: 850, easing: Easing.inOut(Easing.ease) }),
          withTiming(0, { duration: 650, easing: Easing.inOut(Easing.ease) })
        ),
        -1,
        false
      );

      scale.value = withRepeat(
        withSequence(
          withTiming(1.06, { duration: 900, easing: Easing.inOut(Easing.ease) }),
          withTiming(1, { duration: 900, easing: Easing.inOut(Easing.ease) })
        ),
        -1,
        false
      );
    } else if (actionType === "breathe") {
      bob.value = withRepeat(
        withSequence(
          withTiming(-5, { duration: 1600, easing: Easing.inOut(Easing.ease) }),
          withTiming(0, { duration: 1600, easing: Easing.inOut(Easing.ease) })
        ),
        -1,
        false
      );

      scale.value = withRepeat(
        withSequence(
          withTiming(1.12, { duration: 1700, easing: Easing.inOut(Easing.ease) }),
          withTiming(0.96, { duration: 1700, easing: Easing.inOut(Easing.ease) })
        ),
        -1,
        false
      );

      rotate.value = withTiming(0, { duration: 300 });
    } else if (actionType === "place" || actionType === "lift") {
      bob.value = withRepeat(
        withSequence(
          withTiming(-8, { duration: 900, easing: Easing.inOut(Easing.ease) }),
          withTiming(0, { duration: 900, easing: Easing.inOut(Easing.ease) })
        ),
        -1,
        false
      );

      rotate.value = withRepeat(
        withSequence(
          withTiming(-4, { duration: 900, easing: Easing.inOut(Easing.ease) }),
          withTiming(4, { duration: 900, easing: Easing.inOut(Easing.ease) })
        ),
        -1,
        true
      );

      scale.value = withRepeat(
        withSequence(
          withTiming(1.07, { duration: 900, easing: Easing.inOut(Easing.ease) }),
          withTiming(1, { duration: 900, easing: Easing.inOut(Easing.ease) })
        ),
        -1,
        false
      );
    } else if (actionType === "write" || actionType === "open" || actionType === "focus") {
      bob.value = withRepeat(
        withSequence(
          withTiming(-6, { duration: 1100, easing: Easing.inOut(Easing.ease) }),
          withTiming(0, { duration: 1100, easing: Easing.inOut(Easing.ease) })
        ),
        -1,
        false
      );

      rotate.value = withRepeat(
        withSequence(
          withTiming(-2, { duration: 1100, easing: Easing.inOut(Easing.ease) }),
          withTiming(2, { duration: 1100, easing: Easing.inOut(Easing.ease) })
        ),
        -1,
        true
      );

      scale.value = withRepeat(
        withSequence(
          withTiming(1.05, { duration: 1100, easing: Easing.inOut(Easing.ease) }),
          withTiming(1, { duration: 1100, easing: Easing.inOut(Easing.ease) })
        ),
        -1,
        false
      );
    } else if (actionType === "wear" || actionType === "rise" || actionType === "reach") {
      bob.value = withRepeat(
        withSequence(
          withTiming(-7, { duration: 1000, easing: Easing.inOut(Easing.ease) }),
          withTiming(0, { duration: 1000, easing: Easing.inOut(Easing.ease) })
        ),
        -1,
        false
      );

      rotate.value = withRepeat(
        withSequence(
          withTiming(-5, { duration: 1000, easing: Easing.inOut(Easing.ease) }),
          withTiming(5, { duration: 1000, easing: Easing.inOut(Easing.ease) })
        ),
        -1,
        true
      );

      scale.value = withRepeat(
        withSequence(
          withTiming(1.07, { duration: 1000, easing: Easing.inOut(Easing.ease) }),
          withTiming(1, { duration: 1000, easing: Easing.inOut(Easing.ease) })
        ),
        -1,
        false
      );
    } else {
      bob.value = withRepeat(
        withSequence(
          withTiming(-6, { duration: 1200, easing: Easing.inOut(Easing.ease) }),
          withTiming(0, { duration: 1200, easing: Easing.inOut(Easing.ease) })
        ),
        -1,
        false
      );

      rotate.value = withRepeat(
        withSequence(
          withTiming(-2, { duration: 1200, easing: Easing.inOut(Easing.ease) }),
          withTiming(2, { duration: 1200, easing: Easing.inOut(Easing.ease) })
        ),
        -1,
        true
      );

      scale.value = withRepeat(
        withSequence(
          withTiming(1.05, { duration: 1200, easing: Easing.inOut(Easing.ease) }),
          withTiming(1, { duration: 1200, easing: Easing.inOut(Easing.ease) })
        ),
        -1,
        false
      );
    }

    glow.value = withRepeat(
      withSequence(
        withTiming(0.3, { duration: 1500, easing: Easing.inOut(Easing.ease) }),
        withTiming(0.16, { duration: 1500, easing: Easing.inOut(Easing.ease) })
      ),
      -1,
      false
    );
  }, [actionType, bob, glow, rotate, scale, obj.key, calmMode, spotlight]);

  useEffect(() => {
    if (!spotlight || calmMode) {
      spotlightBoost.value = withTiming(1, { duration: 180 });
      return;
    }

    spotlightBoost.value = 1;
    spotlightBoost.value = withSequence(
      withTiming(1.16, { duration: 180, easing: Easing.out(Easing.cubic) }),
      withTiming(1.07, { duration: 240, easing: Easing.out(Easing.cubic) })
    );
  }, [spotlight, calmMode, spotlightBoost]);

  useEffect(() => {
    if (!mutedHint) {
      mutedOpacity.value = withTiming(1, { duration: 180 });
      return;
    }

    mutedOpacity.value = 1;
    mutedOpacity.value = withSequence(
      withTiming(0.58, { duration: 170, easing: Easing.out(Easing.cubic) }),
      withTiming(0.86, { duration: 260, easing: Easing.out(Easing.cubic) })
    );
  }, [mutedHint, mutedOpacity]);

  useEffect(() => {
    if (!demoMotionTick) return;

    demoY.value = 0;
    demoRotate.value = 0;
    demoScale.value = 1;

    if (actionType === "brush" || actionType === "scrub" || actionType === "write") {
      demoY.value = withSequence(
        withTiming(-10, { duration: 220, easing: Easing.out(Easing.cubic) }),
        withTiming(0, { duration: 260, easing: Easing.out(Easing.cubic) })
      );
      demoRotate.value = withSequence(
        withTiming(-8, { duration: 180, easing: Easing.out(Easing.cubic) }),
        withTiming(8, { duration: 180, easing: Easing.inOut(Easing.ease) }),
        withTiming(0, { duration: 220, easing: Easing.out(Easing.cubic) })
      );
      demoScale.value = withSequence(
        withTiming(1.12, { duration: 220, easing: Easing.out(Easing.cubic) }),
        withTiming(1, { duration: 260, easing: Easing.out(Easing.cubic) })
      );
      return;
    }

    if (actionType === "lift" || actionType === "place" || actionType === "reach" || actionType === "wear") {
      demoY.value = withSequence(
        withTiming(-12, { duration: 220, easing: Easing.out(Easing.cubic) }),
        withTiming(0, { duration: 260, easing: Easing.out(Easing.cubic) })
      );
      demoScale.value = withSequence(
        withTiming(1.14, { duration: 220, easing: Easing.out(Easing.cubic) }),
        withTiming(1, { duration: 260, easing: Easing.out(Easing.cubic) })
      );
      return;
    }

    demoY.value = withSequence(
      withTiming(-8, { duration: 220, easing: Easing.out(Easing.cubic) }),
      withTiming(0, { duration: 260, easing: Easing.out(Easing.cubic) })
    );
    demoScale.value = withSequence(
      withTiming(1.1, { duration: 220, easing: Easing.out(Easing.cubic) }),
      withTiming(1, { duration: 260, easing: Easing.out(Easing.cubic) })
    );
  }, [demoMotionTick, actionType, demoRotate, demoScale, demoY]);

  useEffect(() => {
    if (!slowStartMode) {
      slowStartScale.value = withTiming(1, { duration: 180 });
      slowStartBob.value = withTiming(0, { duration: 180 });
      return;
    }

    slowStartScale.value = 0.985;
    slowStartBob.value = 4;
    slowStartScale.value = withTiming(1, {
      duration: 1000,
      easing: Easing.out(Easing.cubic),
    });
    slowStartBob.value = withTiming(0, {
      duration: 1000,
      easing: Easing.out(Easing.cubic),
    });
  }, [slowStartMode, slowStartScale, slowStartBob, microId, obj.key]);

  const cardStyle = useAnimatedStyle(
    () =>
      ({
        transform: [
          { translateY: bob.value + entranceY.value + demoY.value + slowStartBob.value },
          { rotate: `${rotate.value + demoRotate.value}deg` },
          { scale: scale.value * entranceScale.value * spotlightBoost.value * demoScale.value * slowStartScale.value },
        ],
        opacity: entranceOpacity.value * mutedOpacity.value,
        shadowOpacity: glow.value,
      }) as any
  );

  const haloStyle = useAnimatedStyle(
    () =>
      ({
        opacity: glow.value,
        transform: [{ scale: 0.96 + glow.value * 0.22 }],
      }) as any
  );

  return (
    <View style={[styles.primaryWrap, immersive && styles.primaryWrapImmersive]}>
      <Animated.View style={[styles.primaryHalo, immersive && styles.primaryHaloImmersive, spotlight && styles.primaryHaloSpotlight, haloStyle] as any} />
      <Animated.View style={[styles.primaryObjectCard, immersive && styles.primaryObjectCardImmersive, spotlight && styles.primaryObjectCardSpotlight, calmMode && !spotlight && styles.primaryObjectCardCalm, cardStyle] as any}>
        <Image
          source={obj.source}
          style={[styles.primaryObjectImage, immersive && styles.primaryObjectImageImmersive]}
          resizeMode="contain"
        />
        <StateOverlay actionId={actionId} microId={microId} stateLabel={stateLabel} />
        {!!stateLabel && !immersive && (
          <View style={styles.primaryStateBadge}>
            <Text style={styles.primaryStateBadgeText} numberOfLines={1}>
              {stateLabel}
            </Text>
          </View>
        )}
      </Animated.View>
      {!immersive ? (
        <Text style={styles.primaryObjectLabel} numberOfLines={1}>
          {obj.label}
        </Text>
      ) : null}
    </View>
  );
}

function AnimatedMascotGuide({
  mascotPose,
  celebrateTick = 0,
  immersive = false,
  calmMode = false,
}: {
  mascotPose: MascotPose;
  celebrateTick?: number;
  immersive?: boolean;
  calmMode?: boolean;
}) {
  const floatY = useSharedValue(0);
  const scale = useSharedValue(1);
  const cheerRotate = useSharedValue(0);

  useEffect(() => {
    if (calmMode) {
      floatY.value = withTiming(0, { duration: 240 });
      scale.value = withTiming(0.99, { duration: 240 });
      return;
    }

    floatY.value = withRepeat(
      withSequence(
        withTiming(-6, { duration: 1800, easing: Easing.inOut(Easing.ease) }),
        withTiming(0, { duration: 1800, easing: Easing.inOut(Easing.ease) })
      ),
      -1,
      false
    );

    scale.value = withRepeat(
      withSequence(
        withTiming(1.03, { duration: 1800, easing: Easing.inOut(Easing.ease) }),
        withTiming(0.995, { duration: 1800, easing: Easing.inOut(Easing.ease) })
      ),
      -1,
      false
    );
  }, [floatY, scale, mascotPose, calmMode]);

  useEffect(() => {
    if (!celebrateTick) return;

    cheerRotate.value = withSequence(
      withTiming(-5, { duration: 140, easing: Easing.out(Easing.cubic) }),
      withTiming(5, { duration: 160, easing: Easing.inOut(Easing.ease) }),
      withTiming(0, { duration: 180, easing: Easing.out(Easing.cubic) })
    );
    scale.value = withSequence(
      withTiming(1.12, { duration: 160, easing: Easing.out(Easing.cubic) }),
      withTiming(1.02, { duration: 220, easing: Easing.out(Easing.cubic) })
    );
  }, [celebrateTick, cheerRotate, scale]);

  const animatedStyle = useAnimatedStyle(
    () =>
      ({
        transform: [
          { translateY: floatY.value },
          { rotate: `${cheerRotate.value}deg` },
          { scale: scale.value },
        ],
      }) as any
  );

  return (
    <Animated.View style={[styles.mascotGuideCard, immersive && styles.mascotGuideCardImmersive, animatedStyle] as any}>
      <YimmaMascot pose={mascotPose} size={immersive ? 142 : 112} />
    </Animated.View>
  );
}

function AnimatedLessonDot({
  index,
  active,
  done,
  label,
}: {
  index: number;
  active: boolean;
  done: boolean;
  label: string | number;
}) {
  const scale = useSharedValue(done ? 1.04 : active ? 1.06 : 1);
  const glow = useSharedValue(done ? 1 : active ? 0.82 : 0.42);

  useEffect(() => {
    if (done) {
      scale.value = withSequence(
        withTiming(1.22, { duration: 220, easing: Easing.out(Easing.cubic) }),
        withTiming(1.02, { duration: 260, easing: Easing.out(Easing.cubic) })
      );
      glow.value = withSequence(
        withTiming(1, { duration: 200, easing: Easing.out(Easing.cubic) }),
        withTiming(0.84, { duration: 260, easing: Easing.out(Easing.cubic) })
      );
      return;
    }

    if (active) {
      scale.value = withRepeat(
        withSequence(
          withTiming(1.08, { duration: 900, easing: Easing.inOut(Easing.ease) }),
          withTiming(1.02, { duration: 900, easing: Easing.inOut(Easing.ease) })
        ),
        -1,
        false
      );
      glow.value = withRepeat(
        withSequence(
          withTiming(0.92, { duration: 900, easing: Easing.inOut(Easing.ease) }),
          withTiming(0.68, { duration: 900, easing: Easing.inOut(Easing.ease) })
        ),
        -1,
        false
      );
      return;
    }

    scale.value = withTiming(1, { duration: 260, easing: Easing.out(Easing.cubic) });
    glow.value = withTiming(0.38, { duration: 260, easing: Easing.out(Easing.cubic) });
  }, [active, done, glow, index, scale]);

  const animatedStyle = useAnimatedStyle(
    () =>
      ({
        transform: [{ scale: scale.value }],
        opacity: 0.88 + glow.value * 0.12,
      }) as any
  );

  return (
    <Animated.View
      style={[
        styles.lessonDot,
        done && styles.lessonDotDone,
        active && styles.lessonDotActive,
        animatedStyle,
      ] as any}
    >
      <Text
        style={[
          styles.lessonDotText,
          done && styles.lessonDotTextDone,
          active && styles.lessonDotTextActive,
        ]}
      >
        {label}
      </Text>
    </Animated.View>
  );
}

function AnimatedDoneChip({ label }: { label: string }) {
  const pop = useSharedValue(0.88);
  const opacity = useSharedValue(0);

  useEffect(() => {
    pop.value = withSequence(
      withTiming(1.08, { duration: 220, easing: Easing.out(Easing.cubic) }),
      withTiming(1, { duration: 240, easing: Easing.out(Easing.cubic) })
    );
    opacity.value = withTiming(1, { duration: 220, easing: Easing.out(Easing.cubic) });
  }, [label, opacity, pop]);

  const chipStyle = useAnimatedStyle(
    () =>
      ({
        opacity: opacity.value,
        transform: [{ scale: pop.value }],
      }) as any
  );

  return (
    <Animated.View style={[styles.doneChip, chipStyle] as any}>
      <Text style={styles.doneChipSpark}>+</Text>
      <Text style={styles.doneChipText}>{label}</Text>
    </Animated.View>
  );
}

function CompletionBurst({
  voiceLanguage,
  label,
}: {
  voiceLanguage: YimmaVoiceLanguage;
  label: string;
}) {
  const opacity = useSharedValue(0);
  const translateY = useSharedValue(14);
  const scale = useSharedValue(0.94);

  useEffect(() => {
    opacity.value = withSequence(
      withTiming(1, { duration: 260, easing: Easing.out(Easing.cubic) }),
      withTiming(1, { duration: 850, easing: Easing.inOut(Easing.ease) }),
      withTiming(0, { duration: 380, easing: Easing.out(Easing.cubic) })
    );
    translateY.value = withSequence(
      withTiming(0, { duration: 260, easing: Easing.out(Easing.cubic) }),
      withTiming(-4, { duration: 850, easing: Easing.inOut(Easing.ease) }),
      withTiming(-10, { duration: 380, easing: Easing.out(Easing.cubic) })
    );
    scale.value = withSequence(
      withTiming(1.04, { duration: 240, easing: Easing.out(Easing.cubic) }),
      withTiming(1, { duration: 260, easing: Easing.out(Easing.cubic) })
    );
  }, [label, opacity, scale, translateY]);

  const burstStyle = useAnimatedStyle(
    () =>
      ({
        opacity: opacity.value,
        transform: [{ translateY: translateY.value }, { scale: scale.value }],
      }) as any
  );

  return (
    <Animated.View style={[styles.completionBurst, burstStyle] as any}>
      <Text style={styles.completionBurstSparkle}>+</Text>
      <View style={styles.completionBurstBody}>
        <Text style={styles.completionBurstTitle}>{sceneText(voiceLanguage, "small_win")}</Text>
        <Text style={styles.completionBurstLabel}>
          {label} {sceneText(voiceLanguage, "step_complete")}
        </Text>
      </View>
      <Text style={styles.completionBurstSparkle}>+</Text>
    </Animated.View>
  );
}

function AnimatedEnvironmentItem({ obj }: { obj: ObjectAsset }) {
  const opacity = useSharedValue(0);
  const translateY = useSharedValue(10);
  const scale = useSharedValue(0.9);

  useEffect(() => {
    opacity.value = withTiming(1, { duration: 260, easing: Easing.out(Easing.cubic) });
    translateY.value = withTiming(0, { duration: 320, easing: Easing.out(Easing.cubic) });
    scale.value = withSequence(
      withTiming(1.06, { duration: 220, easing: Easing.out(Easing.cubic) }),
      withTiming(1, { duration: 220, easing: Easing.out(Easing.cubic) })
    );
  }, [obj.key, opacity, scale, translateY]);

  const animatedStyle = useAnimatedStyle(
    () =>
      ({
        opacity: opacity.value,
        transform: [{ translateY: translateY.value }, { scale: scale.value }],
      }) as any
  );

  return (
    <Animated.View style={[styles.environmentItem, animatedStyle] as any}>
      <Image source={obj.source} style={styles.environmentItemImage} resizeMode="contain" />
      <Text style={styles.environmentItemLabel} numberOfLines={1}>
        {obj.label}
      </Text>
    </Animated.View>
  );
}

function SteadyNowBadge({ kind }: { kind: "school" | "care" | "home" | "calm" }) {
  if (kind === "school") {
    return (
      <View style={styles.steadyNowBadgeFrame}>
        <View style={styles.steadyNowBadgeSchoolInner} />
      </View>
    );
  }
  if (kind === "care") {
    return (
      <View style={styles.steadyNowBadgeCircle}>
        <View style={styles.steadyNowBadgeCareH} />
        <View style={styles.steadyNowBadgeCareV} />
      </View>
    );
  }
  if (kind === "home") {
    return (
      <View style={styles.steadyNowBadgeHome}>
        <View style={styles.steadyNowBadgeRoofLeft} />
        <View style={styles.steadyNowBadgeRoofRight} />
      </View>
    );
  }
  return (
    <View style={styles.steadyNowBadgeCalm}>
      <View style={styles.steadyNowBadgeCalmWaveTop} />
      <View style={styles.steadyNowBadgeCalmWaveBottom} />
    </View>
  );
}

function AnimatedRewardTrailToken({
  active,
  done,
  index,
}: {
  active: boolean;
  done: boolean;
  index: number;
}) {
  const scale = useSharedValue(done ? 1.08 : active ? 1.04 : 1);
  const glow = useSharedValue(done ? 1 : active ? 0.72 : 0.3);

  useEffect(() => {
    if (done) {
      scale.value = withSequence(
        withTiming(1.18, { duration: 220, easing: Easing.out(Easing.cubic) }),
        withTiming(1.02, { duration: 240, easing: Easing.out(Easing.cubic) })
      );
      glow.value = withSequence(
        withTiming(1, { duration: 200, easing: Easing.out(Easing.cubic) }),
        withTiming(0.82, { duration: 240, easing: Easing.out(Easing.cubic) })
      );
      return;
    }

    if (active) {
      scale.value = withRepeat(
        withSequence(
          withTiming(1.08, { duration: 900, easing: Easing.inOut(Easing.ease) }),
          withTiming(1, { duration: 900, easing: Easing.inOut(Easing.ease) })
        ),
        -1,
        false
      );
      glow.value = withRepeat(
        withSequence(
          withTiming(0.82, { duration: 900, easing: Easing.inOut(Easing.ease) }),
          withTiming(0.54, { duration: 900, easing: Easing.inOut(Easing.ease) })
        ),
        -1,
        false
      );
      return;
    }

    scale.value = withTiming(1, { duration: 200, easing: Easing.out(Easing.cubic) });
    glow.value = withTiming(0.3, { duration: 200, easing: Easing.out(Easing.cubic) });
  }, [active, done, glow, index, scale]);

  const animatedStyle = useAnimatedStyle(
    () =>
      ({
        transform: [{ scale: scale.value }],
        opacity: 0.82 + glow.value * 0.18,
      }) as any
  );

  return (
    <Animated.View
      style={[
        styles.rewardTrailToken,
        done && styles.rewardTrailTokenDone,
        active && styles.rewardTrailTokenActive,
        animatedStyle,
      ] as any}
    >
      <Text
        style={[
          styles.rewardTrailTokenText,
          done && styles.rewardTrailTokenTextDone,
          active && styles.rewardTrailTokenTextActive,
        ]}
      >
        {done ? "+" : active ? ">" : "o"}
      </Text>
    </Animated.View>
  );
}

function StateOverlay({
  actionId,
  microId,
  stateLabel,
}: {
  actionId: RoutineActionId;
  microId?: string;
  stateLabel?: string;
}) {
  const id = norm(microId || "");
  const overlayPulse = useSharedValue(0.7);

  useEffect(() => {
    overlayPulse.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 900, easing: Easing.inOut(Easing.ease) }),
        withTiming(0.68, { duration: 900, easing: Easing.inOut(Easing.ease) })
      ),
      -1,
      false
    );
  }, [id, overlayPulse, stateLabel]);

  const pulseStyle = useAnimatedStyle(
    () =>
      ({
        opacity: overlayPulse.value,
        transform: [{ scale: 0.96 + overlayPulse.value * 0.08 }],
      }) as any
  );

  if (actionId === "wash_hands" || actionId === "bathroom_toilet") {
    if (id.includes("get_soap") || id.includes("rub") || stateLabel?.toLowerCase().includes("soap")) {
      return (
        <View style={styles.overlayWrap} pointerEvents="none">
          <Animated.View style={[styles.soapBubble, styles.soapBubbleTop, pulseStyle] as any} />
          <Animated.View style={[styles.soapBubble, styles.soapBubbleLeft, pulseStyle] as any} />
          <Animated.View style={[styles.soapBubble, styles.soapBubbleRight, pulseStyle] as any} />
        </View>
      );
    }

    if (id.includes("rinse") || id.includes("wet") || stateLabel?.toLowerCase().includes("rins")) {
      return (
        <View style={styles.overlayWrap} pointerEvents="none">
          <Animated.View style={[styles.waterSweep, pulseStyle] as any} />
          <View style={styles.waterDropLeft} />
          <View style={styles.waterDropRight} />
        </View>
      );
    }

    if (id.includes("dry") || stateLabel?.toLowerCase().includes("dry")) {
      return (
        <View style={styles.overlayWrap} pointerEvents="none">
          <View style={styles.towelGlow} />
        </View>
      );
    }
  }

  if (actionId === "brush_teeth") {
    if (id.includes("pick_toothbrush")) {
      return (
        <View style={styles.overlayWrap} pointerEvents="none">
          <Animated.View style={[styles.toolReadyRing, pulseStyle] as any} />
        </View>
      );
    }

    if (id.includes("add_toothpaste") || stateLabel?.toLowerCase().includes("toothpaste")) {
      return (
        <View style={styles.overlayWrap} pointerEvents="none">
          <View style={styles.toothpasteStripe} />
        </View>
      );
    }

    if (id.includes("top_teeth") || id.includes("bottom_teeth") || id.includes("front_teeth") || stateLabel?.toLowerCase().includes("brushing")) {
      return (
        <View style={styles.overlayWrap} pointerEvents="none">
          <Animated.View style={[styles.brushArc, pulseStyle] as any} />
        </View>
      );
    }

    if (id.includes("rinse_mouth") || stateLabel?.toLowerCase().includes("rinsed mouth")) {
      return (
        <View style={styles.overlayWrap} pointerEvents="none">
          <Animated.View style={[styles.mouthFreshGlow, pulseStyle] as any} />
        </View>
      );
    }

    if (id.includes("spit") || stateLabel?.toLowerCase().includes("spit")) {
      return (
        <View style={styles.overlayWrap} pointerEvents="none">
          <Animated.View style={[styles.waterSweep, styles.spitSweep, pulseStyle] as any} />
        </View>
      );
    }

    if (id.includes("rinse_brush") || stateLabel?.toLowerCase().includes("brush rinsed")) {
      return (
        <View style={styles.overlayWrap} pointerEvents="none">
          <Animated.View style={[styles.toolReadyRing, styles.cleanRing, pulseStyle] as any} />
        </View>
      );
    }
  }

  if (actionId === "cleanup_toys" && (id.includes("put_away") || stateLabel?.toLowerCase().includes("box"))) {
    return (
      <View style={styles.overlayWrap} pointerEvents="none">
        <View style={styles.putAwayCorner} />
      </View>
    );
  }

  if (actionId === "get_dressed" || actionId === "shoes_backpack") {
    if (id.includes("put_on_shirt") || stateLabel?.toLowerCase().includes("shirt on")) {
      return (
        <View style={styles.overlayWrap} pointerEvents="none">
          <View style={styles.wearFrame} />
        </View>
      );
    }

    if (id.includes("put_on_pants") || stateLabel?.toLowerCase().includes("pants on")) {
      return (
        <View style={styles.overlayWrap} pointerEvents="none">
          <View style={styles.wearFrameTall} />
        </View>
      );
    }

    if (id.includes("put_on_socks") || stateLabel?.toLowerCase().includes("socks on")) {
      return (
        <View style={styles.overlayWrap} pointerEvents="none">
          <View style={styles.sockGlowLeft} />
          <View style={styles.sockGlowRight} />
        </View>
      );
    }

    if (id.includes("put_on_shoes") || stateLabel?.toLowerCase().includes("shoes on")) {
      return (
        <View style={styles.overlayWrap} pointerEvents="none">
          <View style={styles.shoeReadyBar} />
        </View>
      );
    }

    if (id.includes("pick_up_backpack") || stateLabel?.toLowerCase().includes("backpack ready")) {
      return (
        <View style={styles.overlayWrap} pointerEvents="none">
          <Animated.View style={[styles.backpackLiftGlow, pulseStyle] as any} />
        </View>
      );
    }
  }

  return null;
}

export default function RoutineScene({
  stepTitle,
  stepTip,
  stepWhy,
  stepBoost,
  stepNarration,
  actionId = "generic",
  sceneId,
  voiceLanguage = "en-US",
  routinePace = "steady",
  sensoryMode = "balanced",
  strongSkillMode,
  mascotPose = "idle",
  objects = [],
  isRunning = false,
  immersive = false,
  assistMode = "none",
  waitGlow = false,
  motionDemoTick = 0,
  motionDemoFocus = false,
  startAffirmVisible = false,
  startAffirmLabel = "",
  hardStepSmallCueVisible = false,
  hardStepSmallCueLabel = "",
  samePartCueVisible = false,
  samePartCueLabel = "",
  nextPartSmallerCueVisible = false,
  nextPartSmallerCueLabel = "",
  calmerPartCueVisible = false,
  calmerPartCueLabel = "",
  repeatedHardReturnMode = false,
  postHardStepTransitionMode = false,
  postHardStepSlowStartMode = false,
  steadyNowCueVisible = false,
  steadyNowCueLabel = "",
  steadyNowCueKind = "calm",
  manualMicroFlow = false,
  forcedMicroIndex,
  onActiveMicroActionChange,
}: Props) {
  const stageLabel = pickStageLabel(actionId, stepTitle, voiceLanguage);
  const supportLine = pickSupportLine(actionId);
  const fallbackRotationMs = useMemo(
    () => pickRotationMs(stepTitle) + (assistMode === "replay" ? 1400 : 0),
    [stepTitle, assistMode]
  );
  const backgroundKey = useMemo(() => pickBackgroundKey(sceneId), [sceneId]);
  const backgroundSource = backgroundKey ? BACKGROUNDS[backgroundKey] : null;

  const orderedSceneItems = useMemo(
    () =>
      buildVisualFirstSceneObjects({
        stepTitle,
        stepTip,
        stepNarration,
        actionId,
        voiceLanguage,
        fallbackObjects: objects,
      }),
    [stepTitle, stepTip, stepNarration, actionId, voiceLanguage, objects]
  );

  const [focusIndex, setFocusIndex] = useState(0);
  const [tickNow, setTickNow] = useState(Date.now());
  const [stepStartedAt, setStepStartedAt] = useState(Date.now());
  const [celebrationItem, setCelebrationItem] = useState<SceneItem | null>(null);
  const [mascotCelebrateTick, setMascotCelebrateTick] = useState(0);
  const pauseStartedAtRef = useRef<number | null>(null);
  const helpStartMode = assistMode === "help_start";
  const waitMode = assistMode === "wait";
  const demoFocusMode = motionDemoFocus;
  const reducedStimulation = sensoryMode === "low_stimulation" || waitMode || postHardStepTransitionMode;
  const simplifiedStrongSkill = !!strongSkillMode;
  const deeplySimplifiedSkill = strongSkillMode === "independent_ready";
  const activePacingGapMs = useMemo(() => pacingGapMs(routinePace), [routinePace]);

  const hasMultipleMicroActions = orderedSceneItems.length > 1;
  const isLastMicroAction = focusIndex >= Math.max(0, orderedSceneItems.length - 1);

  useEffect(() => {
    setFocusIndex(0);
    setStepStartedAt(Date.now());
    setTickNow(Date.now());
    setCelebrationItem(null);
    pauseStartedAtRef.current = isRunning ? null : Date.now();
  }, [stepTitle, stepTip, stepNarration, orderedSceneItems.length]);

  useEffect(() => {
    if (!manualMicroFlow) return;
    const nextIndex = clamp(
      Number.isFinite(Number(forcedMicroIndex)) ? Number(forcedMicroIndex) : 0,
      0,
      Math.max(0, orderedSceneItems.length - 1)
    );
    setFocusIndex(nextIndex);
    setStepStartedAt(Date.now());
    setTickNow(Date.now());
  }, [manualMicroFlow, forcedMicroIndex, orderedSceneItems.length]);

  useEffect(() => {
    if (isRunning) {
      if (pauseStartedAtRef.current !== null) {
        const pausedFor = Date.now() - pauseStartedAtRef.current;
        setStepStartedAt((current) => current + pausedFor);
        pauseStartedAtRef.current = null;
      }
      setTickNow(Date.now());
      return;
    }

    pauseStartedAtRef.current = Date.now();
    setTickNow(Date.now());
  }, [isRunning]);

  useEffect(() => {
    if (!orderedSceneItems.length) {
      setCelebrationItem(null);
      return;
    }

    if (focusIndex <= 0) return;

    const finishedItem = orderedSceneItems[Math.max(0, focusIndex - 1)] ?? null;
    if (!finishedItem) return;

    setCelebrationItem(finishedItem);
    setMascotCelebrateTick((value) => value + 1);

    initAudioOnce()
      .then(() => playEffectAsset(MICRO_WIN_CHIME, { volume: reducedStimulation ? 0.08 : 0.16 }))
      .catch(() => {});
    if (!reducedStimulation) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    }

    const timer = setTimeout(() => setCelebrationItem(null), COMPLETION_BURST_VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [focusIndex, orderedSceneItems, reducedStimulation]);

  const activeDurationMs = useMemo(() => {
    const raw = orderedSceneItems[focusIndex]?.micro?.durationMs;
    const base = raw && Number.isFinite(raw) ? raw : fallbackRotationMs;
    return base + activePacingGapMs + (assistMode === "replay" ? 900 : 0);
  }, [orderedSceneItems, focusIndex, fallbackRotationMs, activePacingGapMs, assistMode]);

  useEffect(() => {
    if (!hasMultipleMicroActions) return;
    if (isLastMicroAction) return;
    if (!isRunning) return;
    if (manualMicroFlow) return;

    const timer = setTimeout(() => {
      setFocusIndex((prev) => Math.min(prev + 1, orderedSceneItems.length - 1));
      setStepStartedAt(Date.now());
      setTickNow(Date.now());
    }, activeDurationMs);

    return () => clearTimeout(timer);
  }, [hasMultipleMicroActions, isLastMicroAction, activeDurationMs, orderedSceneItems.length, focusIndex, isRunning, manualMicroFlow]);

  useEffect(() => {
    if (!isRunning) return;
    const id = setInterval(() => setTickNow(Date.now()), 100);
    return () => clearInterval(id);
  }, [isRunning]);

  const primaryItem = orderedSceneItems[focusIndex] ?? null;
  const completedItems = orderedSceneItems.slice(0, focusIndex);
  const completedMicroIds = completedItems.map((item) => item.micro.id);
  const helperItems = useMemo(() => {
    const upcoming = orderedSceneItems.filter((_, idx) => idx > focusIndex);
    const ranked = [...upcoming].sort((a, b) => {
      const scoreDiff =
        helperPriority(actionId, primaryItem?.micro.id, b) -
        helperPriority(actionId, primaryItem?.micro.id, a);
      if (scoreDiff !== 0) return scoreDiff;
      return upcoming.indexOf(a) - upcoming.indexOf(b);
    });
    const maxHelpers = postHardStepTransitionMode ? 1 : deeplySimplifiedSkill ? 1 : simplifiedStrongSkill ? 1 : 2;
    return ranked.slice(0, maxHelpers).map((item, idx) => ({
      ...item,
      featured: idx === 0 && helperPriority(actionId, primaryItem?.micro.id, item) > 0,
    }));
  }, [orderedSceneItems, focusIndex, actionId, primaryItem?.micro.id, simplifiedStrongSkill, deeplySimplifiedSkill, postHardStepTransitionMode]);
  const environmentLabel = useMemo(
    () => environmentZoneLabel(actionId, voiceLanguage),
    [actionId, voiceLanguage]
  );
  const currentStateLabel = useMemo(
    () =>
      primaryStateLabel({
        actionId,
        voiceLanguage,
        primaryMicroId: primaryItem?.micro.id,
        completedMicroIds,
      }),
    [actionId, voiceLanguage, primaryItem?.micro.id, completedMicroIds]
  );

  const leftHelpers = helperItems.filter((_, idx) => idx % 2 === 0).slice(0, 2) as HelperRenderItem[];
  const rightHelpers = helperItems.filter((_, idx) => idx % 2 === 1).slice(0, 2) as HelperRenderItem[];
  const spotlightObjectKey = helpStartMode
    ? helperItems[0]?.obj.key || primaryItem?.obj.key || ""
    : demoFocusMode
      ? primaryItem?.obj.key || ""
      : "";
  const spotlightZone =
    spotlightObjectKey
      ? leftHelpers.some((item) => item.obj.key === spotlightObjectKey)
        ? "left"
        : rightHelpers.some((item) => item.obj.key === spotlightObjectKey)
          ? "right"
          : "center"
      : null;
  const helperMuteCue = (helpStartMode || demoFocusMode) && !!spotlightObjectKey;
  const cueScale = useSharedValue(1);
  const cueOpacity = useSharedValue(0.76);
  const waitGlowScale = useSharedValue(1);
  const waitGlowOpacity = useSharedValue(0);
  const startAffirmOpacity = useSharedValue(0);
  const startAffirmTranslateY = useSharedValue(6);
  const hardStepSmallCueOpacity = useSharedValue(0);
  const hardStepSmallCueScale = useSharedValue(0.96);
  const samePartCueOpacity = useSharedValue(0);
  const samePartCueScale = useSharedValue(0.96);
  const nextPartCueOpacity = useSharedValue(0);
  const nextPartCueTranslateY = useSharedValue(6);
  const nextPartCueScale = useSharedValue(0.98);
  const calmerPartCueOpacity = useSharedValue(0);
  const calmerPartCueScale = useSharedValue(0.96);
  const calmerPartCueTranslateY = useSharedValue(0);
  const steadyNowCueOpacity = useSharedValue(0);
  const steadyNowCueScale = useSharedValue(0.96);
  const steadyNowCueTranslateY = useSharedValue(0);

  useEffect(() => {
    if (!spotlightZone) {
      cueScale.value = withTiming(1, { duration: 180 });
      cueOpacity.value = withTiming(0.76, { duration: 180 });
      return;
    }

    cueScale.value = 0.94;
    cueOpacity.value = 0.32;
    cueScale.value = withSequence(
      withTiming(1.1, { duration: 190, easing: Easing.out(Easing.cubic) }),
      withTiming(1, { duration: 260, easing: Easing.out(Easing.cubic) })
    );
    cueOpacity.value = withSequence(
      withTiming(1, { duration: 190, easing: Easing.out(Easing.cubic) }),
      withTiming(0.76, { duration: 260, easing: Easing.out(Easing.cubic) })
    );
  }, [spotlightZone, cueOpacity, cueScale]);

  const cueAnimatedStyle = useAnimatedStyle(
    () =>
      ({
        opacity: cueOpacity.value,
        transform: [{ scale: cueScale.value }],
      }) as any
  );

  useEffect(() => {
    if (!waitGlow) {
      waitGlowScale.value = withTiming(1, { duration: 180 });
      waitGlowOpacity.value = withTiming(0, { duration: 180 });
      return;
    }

    waitGlowScale.value = withRepeat(
      withSequence(
        withTiming(1.08, { duration: 1600, easing: Easing.inOut(Easing.ease) }),
        withTiming(0.98, { duration: 1600, easing: Easing.inOut(Easing.ease) })
      ),
      -1,
      false
    );
    waitGlowOpacity.value = withRepeat(
      withSequence(
        withTiming(0.22, { duration: 1600, easing: Easing.inOut(Easing.ease) }),
        withTiming(0.1, { duration: 1600, easing: Easing.inOut(Easing.ease) })
      ),
      -1,
      false
    );
  }, [waitGlow, waitGlowOpacity, waitGlowScale]);

  const waitGlowStyle = useAnimatedStyle(
    () =>
      ({
        opacity: waitGlowOpacity.value,
        transform: [{ scale: waitGlowScale.value }],
      }) as any
  );

  useEffect(() => {
    if (!startAffirmVisible) {
      startAffirmOpacity.value = withTiming(0, { duration: 160 });
      startAffirmTranslateY.value = withTiming(0, { duration: 160 });
      return;
    }

    startAffirmOpacity.value = withSequence(
      withTiming(1, { duration: 220, easing: Easing.out(Easing.cubic) }),
      withTiming(1, { duration: 720, easing: Easing.inOut(Easing.ease) }),
      withTiming(0, { duration: 360, easing: Easing.out(Easing.cubic) })
    );
    startAffirmTranslateY.value = withSequence(
      withTiming(0, { duration: 220, easing: Easing.out(Easing.cubic) }),
      withTiming(-2, { duration: 720, easing: Easing.inOut(Easing.ease) }),
      withTiming(-10, { duration: 360, easing: Easing.out(Easing.cubic) })
    );
  }, [startAffirmVisible, startAffirmOpacity, startAffirmTranslateY]);

  const startAffirmAnimatedStyle = useAnimatedStyle(
    () =>
      ({
        opacity: startAffirmOpacity.value,
        transform: [{ translateY: startAffirmTranslateY.value }],
      }) as any
  );

  useEffect(() => {
    if (!hardStepSmallCueVisible) {
      hardStepSmallCueOpacity.value = withTiming(0, { duration: 160 });
      hardStepSmallCueScale.value = withTiming(0.96, { duration: 160 });
      return;
    }

    hardStepSmallCueOpacity.value = withSequence(
      withTiming(1, { duration: 220, easing: Easing.out(Easing.cubic) }),
      withTiming(1, { duration: 900, easing: Easing.inOut(Easing.ease) }),
      withTiming(0, { duration: 320, easing: Easing.out(Easing.cubic) })
    );
    hardStepSmallCueScale.value = withSequence(
      withTiming(1.02, { duration: 220, easing: Easing.out(Easing.cubic) }),
      withTiming(1, { duration: 260, easing: Easing.out(Easing.cubic) })
    );
  }, [hardStepSmallCueVisible, hardStepSmallCueOpacity, hardStepSmallCueScale]);

  useEffect(() => {
    if (!samePartCueVisible) {
      samePartCueOpacity.value = withTiming(0, { duration: 180 });
      samePartCueScale.value = withTiming(0.96, { duration: 180 });
      return;
    }

    samePartCueOpacity.value = withTiming(1, { duration: 220, easing: Easing.out(Easing.cubic) });
    samePartCueScale.value = withSequence(
      withTiming(1.05, { duration: 180, easing: Easing.out(Easing.cubic) }),
      withTiming(1, { duration: 240, easing: Easing.out(Easing.cubic) })
    );
  }, [samePartCueVisible, samePartCueOpacity, samePartCueScale]);

  const hardStepSmallCueAnimatedStyle = useAnimatedStyle(
    () =>
      ({
        opacity: hardStepSmallCueOpacity.value,
        transform: [{ scale: hardStepSmallCueScale.value }],
      }) as any
  );

  const samePartCueAnimatedStyle = useAnimatedStyle(
    () =>
      ({
        opacity: samePartCueOpacity.value,
        transform: [{ scale: samePartCueScale.value }],
      }) as any
  );

  useEffect(() => {
    if (!nextPartSmallerCueVisible) {
      nextPartCueOpacity.value = withTiming(0, { duration: 160 });
      nextPartCueTranslateY.value = withTiming(4, { duration: 160 });
      return;
    }

    nextPartCueOpacity.value = withSequence(
      withTiming(1, { duration: 220, easing: Easing.out(Easing.cubic) }),
      withTiming(1, { duration: 880, easing: Easing.inOut(Easing.ease) }),
      withTiming(0, { duration: 320, easing: Easing.out(Easing.cubic) })
    );
    nextPartCueTranslateY.value = withSequence(
      withTiming(0, { duration: 220, easing: Easing.out(Easing.cubic) }),
      withTiming(-1, { duration: 820, easing: Easing.inOut(Easing.ease) }),
      withTiming(-6, { duration: 320, easing: Easing.out(Easing.cubic) })
    );
    nextPartCueScale.value = withSequence(
      withTiming(1.03, { duration: 220, easing: Easing.out(Easing.cubic) }),
      withTiming(1, { duration: 240, easing: Easing.out(Easing.cubic) }),
      withTiming(1.02, { duration: 180, easing: Easing.inOut(Easing.ease) }),
      withTiming(1, { duration: 220, easing: Easing.out(Easing.cubic) })
    );
  }, [nextPartSmallerCueVisible, nextPartCueOpacity, nextPartCueTranslateY, nextPartCueScale]);

  const nextPartCueAnimatedStyle = useAnimatedStyle(
    () =>
      ({
        opacity: nextPartCueOpacity.value,
        transform: [{ translateY: nextPartCueTranslateY.value }, { scale: nextPartCueScale.value }],
      }) as any
  );

  useEffect(() => {
    if (!calmerPartCueVisible) {
      calmerPartCueOpacity.value = withTiming(0, { duration: 160 });
      calmerPartCueScale.value = withTiming(0.96, { duration: 160 });
      calmerPartCueTranslateY.value = withTiming(0, { duration: 160 });
      return;
    }

    calmerPartCueOpacity.value = withSequence(
      withTiming(1, { duration: 220, easing: Easing.out(Easing.cubic) }),
      withTiming(1, { duration: 760, easing: Easing.inOut(Easing.ease) }),
      withTiming(0, { duration: 320, easing: Easing.out(Easing.cubic) })
    );
    calmerPartCueScale.value = withSequence(
      withTiming(1.03, { duration: 220, easing: Easing.out(Easing.cubic) }),
      withTiming(1, { duration: 220, easing: Easing.out(Easing.cubic) })
    );
    calmerPartCueTranslateY.value = withSequence(
      withTiming(0, { duration: 220, easing: Easing.out(Easing.cubic) }),
      withTiming(-1, { duration: 760, easing: Easing.inOut(Easing.ease) }),
      withTiming(-8, { duration: 320, easing: Easing.out(Easing.cubic) })
    );
  }, [calmerPartCueVisible, calmerPartCueOpacity, calmerPartCueScale, calmerPartCueTranslateY]);

  const calmerPartCueAnimatedStyle = useAnimatedStyle(
    () =>
      ({
        opacity: calmerPartCueOpacity.value,
        transform: [{ translateY: calmerPartCueTranslateY.value }, { scale: calmerPartCueScale.value }],
      }) as any
  );

  useEffect(() => {
    if (!steadyNowCueVisible) {
      steadyNowCueOpacity.value = withTiming(0, { duration: 160 });
      steadyNowCueScale.value = withTiming(0.96, { duration: 160 });
      steadyNowCueTranslateY.value = withTiming(0, { duration: 160 });
      return;
    }

    steadyNowCueOpacity.value = withSequence(
      withTiming(1, { duration: 220, easing: Easing.out(Easing.cubic) }),
      withTiming(1, { duration: 740, easing: Easing.inOut(Easing.ease) }),
      withTiming(0, { duration: 320, easing: Easing.out(Easing.cubic) })
    );
    steadyNowCueScale.value = withSequence(
      withTiming(1.03, { duration: 220, easing: Easing.out(Easing.cubic) }),
      withTiming(1, { duration: 220, easing: Easing.out(Easing.cubic) }),
      withTiming(1.02, { duration: 180, easing: Easing.inOut(Easing.ease) }),
      withTiming(1, { duration: 220, easing: Easing.out(Easing.cubic) })
    );
    steadyNowCueTranslateY.value = withSequence(
      withTiming(0, { duration: 220, easing: Easing.out(Easing.cubic) }),
      withTiming(-1, { duration: 740, easing: Easing.inOut(Easing.ease) }),
      withTiming(-5, { duration: 320, easing: Easing.out(Easing.cubic) })
    );
  }, [steadyNowCueVisible, steadyNowCueOpacity, steadyNowCueScale, steadyNowCueTranslateY]);

  const steadyNowCueAnimatedStyle = useAnimatedStyle(
    () =>
      ({
        opacity: steadyNowCueOpacity.value,
        transform: [{ translateY: steadyNowCueTranslateY.value }, { scale: steadyNowCueScale.value }],
      }) as any
  );

  const liveMascotPose = useMemo(
    () => {
      if (repeatedHardReturnMode) {
        return sensoryMode === "low_stimulation" ? "idle" : "help";
      }
      return pickMascotPoseForMicroAction({
        actionId,
        stepTitle,
        micro: primaryItem?.micro ?? null,
        fallbackPose: mascotPose,
      });
    },
    [actionId, stepTitle, primaryItem, mascotPose, repeatedHardReturnMode, sensoryMode]
  );

  const elapsedMs = clamp(tickNow - stepStartedAt, 0, activeDurationMs);
  const progress = clamp(elapsedMs / Math.max(1, activeDurationMs), 0, 1);
  const remainingMs = Math.max(0, activeDurationMs - elapsedMs);

  useEffect(() => {
    if (!onActiveMicroActionChange) return;

    if (!primaryItem) {
      onActiveMicroActionChange(null);
      return;
    }

    onActiveMicroActionChange({
      id: primaryItem.micro.id,
      label: primaryItem.micro.label,
      objectKey: primaryItem.obj.key,
      objectLabel: primaryItem.micro.objectLabel || primaryItem.obj.label,
      say: primaryItem.micro.say,
      durationMs: activeDurationMs,
      teachingPatternType: primaryItem.micro.teachingPatternType,
      teach: primaryItem.micro.teach,
      bodyCue: primaryItem.micro.bodyCue,
      completionCue: primaryItem.micro.completionCue,
      why: primaryItem.micro.why,
      fallbackCue: primaryItem.micro.fallbackCue,
    });
  }, [primaryItem, onActiveMicroActionChange, activeDurationMs]);

  const content = (
    <>
      {orderedSceneItems.length ? (
        <View style={[styles.lessonMapRow, immersive && styles.lessonMapRowImmersive]}>
          {orderedSceneItems.map((item, idx) => {
            const active = idx === focusIndex;
            const done = idx < focusIndex;
            return (
              <AnimatedLessonDot
                key={`${item.micro.id}_${item.obj.key}`}
                index={idx}
                active={active}
                done={done}
                label={done ? sceneText(voiceLanguage, "ok") : idx + 1}
              />
            );
          })}
        </View>
      ) : null}

      {!immersive ? (
        <>
          <View style={styles.headerRow}>
            <View style={styles.headerPill}>
              <Text style={styles.headerPillText}>{stageLabel}</Text>
            </View>

            <View style={styles.timerChip}>
              <Text style={styles.timerChipText}>
                {manualMicroFlow
                  ? voiceLanguage === "fi-FI"
                    ? "Oma tahti"
                    : "Your pace"
                  : formatSecondsLabel(remainingMs)}
              </Text>
            </View>
          </View>

          <View style={styles.instructionRow}>
            <Text style={styles.nowLabel}>{sceneText(voiceLanguage, "do_this_now")}</Text>
            <Text style={styles.stepTitleText} numberOfLines={2}>
              {stepTitle || sceneText(voiceLanguage, "routine_step")}
            </Text>
          </View>

          <View style={styles.timerTrackOuter}>
            <View style={[styles.timerTrackInner, { width: `${progress * 100}%` }]} />
          </View>
        </>
      ) : null}

      <View style={[styles.sceneArea, immersive && styles.sceneAreaImmersive]}>
        {waitGlow ? <Animated.View pointerEvents="none" style={[styles.waitBreathingGlow, waitGlowStyle] as any} /> : null}
        {spotlightZone ? (
          <View
            pointerEvents="none"
            style={[
              styles.startCueWrap,
              spotlightZone === "left"
                ? styles.startCueWrapLeft
                : spotlightZone === "right"
                  ? styles.startCueWrapRight
                  : styles.startCueWrapCenter,
            ]}
          >
            <Animated.View style={cueAnimatedStyle as any}>
              <View style={styles.startCueArrowHead} />
              <View style={styles.startCuePath} />
            </Animated.View>
          </View>
        ) : null}
        {demoFocusMode ? <View pointerEvents="none" style={styles.demoFocusWash} /> : null}
        <View style={[styles.helperRail, immersive && styles.helperRailImmersive]}>
          {leftHelpers.length ? (
            leftHelpers.map(({ obj, micro, featured }) => (
              <AnimatedHelperObject
                key={`${micro.id}_${obj.key}`}
                obj={obj}
                side="left"
                immersive={immersive}
                featured={featured}
                spotlight={(helpStartMode || demoFocusMode) && spotlightObjectKey === obj.key}
                calmMode={waitMode || repeatedHardReturnMode || postHardStepTransitionMode}
                slowStartMode={postHardStepSlowStartMode}
                mutedHint={helperMuteCue && spotlightObjectKey !== obj.key}
                voiceLanguage={voiceLanguage}
              />
            ))
          ) : (
            <>
              <View style={[styles.helperSpacer, immersive && styles.helperSpacerImmersive]} />
              <View style={[styles.helperSpacer, immersive && styles.helperSpacerImmersive]} />
            </>
          )}
        </View>

        <View style={[styles.centerStage, immersive && styles.centerStageImmersive]}>
          {startAffirmVisible && !!startAffirmLabel ? (
            <Animated.View pointerEvents="none" style={[styles.startAffirmBubble, startAffirmAnimatedStyle] as any}>
              <Text style={styles.startAffirmBubbleText}>{startAffirmLabel}</Text>
            </Animated.View>
          ) : null}
          {nextPartSmallerCueVisible && !!nextPartSmallerCueLabel ? (
            <Animated.View pointerEvents="none" style={[styles.nextPartBubble, nextPartCueAnimatedStyle] as any}>
              <View style={styles.nextPartBubbleDot} />
              <Text style={styles.nextPartBubbleText}>{nextPartSmallerCueLabel}</Text>
            </Animated.View>
          ) : null}
          <AnimatedMascotGuide
            mascotPose={liveMascotPose}
            celebrateTick={mascotCelebrateTick}
            immersive={immersive}
            calmMode={waitMode || repeatedHardReturnMode || postHardStepTransitionMode}
          />
          {primaryItem ? (
            <View style={styles.primaryObjectWrap}>
              {hardStepSmallCueVisible && !!hardStepSmallCueLabel ? (
                <Animated.View pointerEvents="none" style={[styles.smallStepBubble, hardStepSmallCueAnimatedStyle] as any}>
                  <View style={styles.smallStepBubbleIcon}>
                    <View style={styles.smallStepBubbleDot} />
                  </View>
                  <Text style={styles.smallStepBubbleText}>{hardStepSmallCueLabel}</Text>
                </Animated.View>
              ) : null}
              {samePartCueVisible && !!samePartCueLabel ? (
                <Animated.View pointerEvents="none" style={[styles.samePartBubble, samePartCueAnimatedStyle] as any}>
                  <Text style={styles.samePartBubbleText}>{samePartCueLabel}</Text>
                </Animated.View>
              ) : null}
              {calmerPartCueVisible && !!calmerPartCueLabel ? (
                <Animated.View pointerEvents="none" style={[styles.calmerPartBubble, calmerPartCueAnimatedStyle] as any}>
                  <View style={styles.calmerPartBubbleDot} />
                  <Text style={styles.calmerPartBubbleText}>{calmerPartCueLabel}</Text>
                </Animated.View>
              ) : null}
              {steadyNowCueVisible && !!steadyNowCueLabel ? (
                <Animated.View pointerEvents="none" style={[styles.steadyNowBubble, steadyNowCueAnimatedStyle] as any}>
                  <View style={styles.steadyNowBubbleIcon}>
                    <SteadyNowBadge kind={steadyNowCueKind} />
                  </View>
                  <Text style={styles.steadyNowBubbleText}>{steadyNowCueLabel}</Text>
                </Animated.View>
              ) : null}
              <AnimatedPrimaryObject
                obj={primaryItem.obj}
                actionId={actionId}
                microId={primaryItem.micro.id}
                stateLabel={currentStateLabel}
                immersive={immersive}
                spotlight={(helpStartMode || demoFocusMode) && spotlightObjectKey === primaryItem.obj.key}
                calmMode={waitMode || repeatedHardReturnMode || postHardStepTransitionMode}
                mutedHint={helperMuteCue && spotlightObjectKey !== primaryItem.obj.key}
                demoMotionTick={motionDemoTick}
                slowStartMode={postHardStepSlowStartMode}
              />
            </View>
          ) : (
            <View style={styles.emptyPrimaryCard}>
              <Text style={styles.emptyPrimaryText}>{sceneText(voiceLanguage, "no_object_yet")}</Text>
            </View>
          )}
        </View>

        <View style={[styles.helperRail, immersive && styles.helperRailImmersive]}>
          {rightHelpers.length ? (
            rightHelpers.map(({ obj, micro, featured }) => (
              <AnimatedHelperObject
                key={`${micro.id}_${obj.key}`}
                obj={obj}
                side="right"
                immersive={immersive}
                featured={featured}
                spotlight={(helpStartMode || demoFocusMode) && spotlightObjectKey === obj.key}
                calmMode={waitMode || repeatedHardReturnMode || postHardStepTransitionMode}
                slowStartMode={postHardStepSlowStartMode}
                mutedHint={helperMuteCue && spotlightObjectKey !== obj.key}
                voiceLanguage={voiceLanguage}
              />
            ))
          ) : (
            <>
              <View style={[styles.helperSpacer, immersive && styles.helperSpacerImmersive]} />
              <View style={[styles.helperSpacer, immersive && styles.helperSpacerImmersive]} />
            </>
          )}
        </View>
      </View>

      {celebrationItem ? (
        <CompletionBurst voiceLanguage={voiceLanguage} label={celebrationItem.obj.label} />
      ) : null}

      {!immersive && !deeplySimplifiedSkill && completedItems.length ? (
        <View style={styles.environmentZone}>
          <View style={styles.environmentZoneHeader}>
            <Text style={styles.environmentZoneTitle}>{environmentLabel}</Text>
            <Text style={styles.environmentZoneCount}>
              {completedItems.length}/{orderedSceneItems.length}
            </Text>
          </View>
          <View style={styles.environmentZoneShelf}>
            {completedItems.map((item) => (
              <AnimatedEnvironmentItem key={`environment_${item.micro.id}`} obj={item.obj} />
            ))}
          </View>
        </View>
      ) : null}

      {!immersive && !simplifiedStrongSkill && orderedSceneItems.length ? (
        <View style={styles.rewardTrailCard}>
          <View style={styles.rewardTrailHeader}>
            <Text style={styles.rewardTrailTitle}>{sceneText(voiceLanguage, "reward_trail")}</Text>
            <Text style={styles.rewardTrailMeta}>
              {completedItems.length}/{orderedSceneItems.length} {sceneText(voiceLanguage, "trail_goal")}
            </Text>
          </View>
          <View style={styles.rewardTrailRow}>
            {orderedSceneItems.map((item, idx) => {
              const active = idx === focusIndex;
              const done = idx < focusIndex;
              return (
                <AnimatedRewardTrailToken
                  key={`trail_${item.micro.id}`}
                  index={idx}
                  active={active}
                  done={done}
                />
              );
            })}
          </View>
        </View>
      ) : null}

      {!immersive ? (
      <View style={styles.footerBox}>
        {!simplifiedStrongSkill ? (
          <Text style={styles.footerSupport}>{supportLine}</Text>
        ) : null}
        {primaryItem ? (
          <>
            <View style={[styles.trainingCallout, simplifiedStrongSkill && styles.trainingCalloutSimple]}>
              <Text style={styles.trainingCalloutLabel}>
                {focusIndex === 0
                  ? sceneText(voiceLanguage, "first_action")
                  : isLastMicroAction
                    ? sceneText(voiceLanguage, "finish_action")
                    : sceneText(voiceLanguage, "next_action")}
              </Text>
              <Text style={styles.trainingCalloutBody}>{primaryItem.micro.say}</Text>
            </View>
            <Text style={styles.footerFocus}>
              {sceneText(voiceLanguage, "focus_now")}: <Text style={styles.footerFocusStrong}>{primaryItem.obj.label}</Text>
              {!!currentStateLabel ? <Text style={styles.footerFocusState}>  {currentStateLabel}</Text> : null}
            </Text>
            {!!stepWhy && !simplifiedStrongSkill && <Text style={styles.footerWhy}>{sceneText(voiceLanguage, "why_it_matters")}: {stepWhy}</Text>}
            {!!stepBoost && !simplifiedStrongSkill && <Text style={styles.footerBoost}>{sceneText(voiceLanguage, "yimma_boost")}: {stepBoost}</Text>}
            {isLastMicroAction && orderedSceneItems.length > 1 ? (
              <Text style={styles.footerHoldLine}>{sceneText(voiceLanguage, "stay_last_action")}</Text>
            ) : null}
          </>
        ) : null}
        {completedItems.length ? (
          <View style={styles.doneRow}>
            {completedItems.map((item) => (
              <AnimatedDoneChip key={`done_${item.micro.id}`} label={item.obj.label} />
            ))}
          </View>
        ) : null}
      </View>
      ) : null}
    </>
  );

  return (
    <View style={[styles.wrap, immersive && styles.wrapImmersive]}>
      <View style={[styles.stageCard, immersive && styles.stageCardImmersive, waitMode && styles.stageCardWait, steadyNowCueVisible && styles.stageCardSteady]}>
        {backgroundSource ? (
          <ImageBackground
            source={backgroundSource}
            style={[styles.backgroundLayer, immersive && styles.backgroundLayerImmersive]}
            imageStyle={[
              styles.backgroundImage,
              immersive && styles.backgroundImageImmersive,
              reducedStimulation && styles.backgroundImageReduced,
              waitMode && styles.backgroundImageWait,
              steadyNowCueVisible && styles.backgroundImageSteady,
            ]}
            resizeMode="cover"
          >
            <View
              style={[
                styles.backgroundOverlay,
                immersive && styles.backgroundOverlayImmersive,
                reducedStimulation && styles.backgroundOverlayReduced,
                waitMode && styles.backgroundOverlayWait,
                steadyNowCueVisible && styles.backgroundOverlaySteady,
              ]}
            >
              {content}
            </View>
          </ImageBackground>
        ) : (
          content
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: "100%",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    paddingHorizontal: 10,
  },
  wrapImmersive: {
    flex: 1,
    paddingVertical: 0,
    paddingHorizontal: 0,
    alignItems: "stretch",
  },

  stageCard: {
    width: "100%",
    maxWidth: 380,
    minHeight: 352,
    borderRadius: 22,
    backgroundColor: "#FFFDFD",
    borderWidth: 1,
    borderColor: "#EADFE3",
    overflow: "hidden",
    shadowColor: "#CFA1B2",
    shadowOpacity: 0.18,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 14 },
    elevation: 8,
  },
  stageCardImmersive: {
    flex: 1,
    maxWidth: undefined,
    minHeight: 0,
    borderRadius: 0,
    borderWidth: 0,
    shadowOpacity: 0,
    shadowRadius: 0,
    shadowOffset: { width: 0, height: 0 },
    elevation: 0,
  },
  stageCardWait: {
    backgroundColor: "#F8FAFC",
  },
  stageCardSteady: {
    backgroundColor: "#F8FAFC",
  },

  backgroundLayer: {
    width: "100%",
    minHeight: 352,
  },
  backgroundLayerImmersive: {
    flex: 1,
    minHeight: 0,
  },

  backgroundImage: {
    opacity: 0.82,
  },
  backgroundImageImmersive: {
    opacity: 0.94,
  },
  backgroundImageReduced: {
    opacity: 0.64,
  },
  backgroundImageWait: {
    opacity: 0.5,
  },
  backgroundImageSteady: {
    opacity: 0.44,
  },

  backgroundOverlay: {
    flex: 1,
    backgroundColor: "rgba(255,253,253,0.16)",
  },
  backgroundOverlayImmersive: {
    backgroundColor: "rgba(255,253,253,0.08)",
  },
  backgroundOverlayReduced: {
    backgroundColor: "rgba(255,253,253,0.28)",
  },
  backgroundOverlayWait: {
    backgroundColor: "rgba(255,255,255,0.42)",
  },
  backgroundOverlaySteady: {
    backgroundColor: "rgba(248,250,252,0.5)",
  },

  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 16,
    gap: 10,
  },

  headerPill: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 14,
    backgroundColor: "rgba(247,241,243,0.92)",
    borderWidth: 1,
    borderColor: "#EADFE3",
  },

  headerPillText: {
    fontSize: 13,
    fontWeight: "900",
    color: "#5B5560",
  },

  timerChip: {
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.92)",
    borderWidth: 1,
    borderColor: "#E9CDD6",
    minWidth: 56,
    alignItems: "center",
  },

  timerChipText: {
    fontSize: 12,
    fontWeight: "900",
    color: "#2D2430",
  },

  instructionRow: {
    marginTop: 12,
    alignItems: "center",
    paddingHorizontal: 16,
  },
  lessonMapRow: {
    marginTop: 12,
    paddingHorizontal: 16,
    flexDirection: "row",
    justifyContent: "center",
    gap: 12,
    flexWrap: "wrap",
  },
  lessonMapRowImmersive: {
    position: "absolute",
    top: 14,
    left: 16,
    right: 16,
    marginTop: 0,
    zIndex: 4,
    gap: 14,
  },
  lessonDot: {
    width: 28,
    height: 28,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.88)",
    borderWidth: 1,
    borderColor: "#E9CDD6",
    alignItems: "center",
    justifyContent: "center",
  },
  lessonDotDone: {
    backgroundColor: "#DCFCE7",
    borderColor: "#86EFAC",
  },
  lessonDotActive: {
    backgroundColor: "#DBEAFE",
    borderColor: "#93C5FD",
  },
  lessonDotText: {
    fontSize: 11,
    fontWeight: "900",
    color: "#6F636A",
  },
  lessonDotTextDone: {
    color: "#166534",
  },
  lessonDotTextActive: {
    color: "#1D4ED8",
  },

  nowLabel: {
    fontSize: 11,
    fontWeight: "900",
    color: "#6F636A",
    letterSpacing: 1,
    textTransform: "uppercase",
  },

  stepTitleText: {
    marginTop: 6,
    fontSize: 18,
    fontWeight: "900",
    color: "#231B26",
    textAlign: "center",
    lineHeight: 24,
  },

  timerTrackOuter: {
    marginTop: 12,
    marginHorizontal: 16,
    height: 8,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.74)",
    borderWidth: 1,
    borderColor: "#E9CDD6",
    overflow: "hidden",
  },

  timerTrackInner: {
    height: 8,
    borderRadius: 999,
    backgroundColor: "#111827",
  },

  sceneArea: {
    marginTop: 16,
    flexDirection: "row",
    alignItems: "stretch",
    justifyContent: "space-between",
    minHeight: 170,
    paddingHorizontal: 16,
  },
  sceneAreaImmersive: {
    flex: 1,
    marginTop: 0,
    minHeight: 0,
    paddingHorizontal: 12,
    paddingTop: 42,
    paddingBottom: 12,
  },
  waitBreathingGlow: {
    position: "absolute",
    left: "50%",
    top: "50%",
    width: 176,
    height: 176,
    marginLeft: -88,
    marginTop: -34,
    borderRadius: 999,
    backgroundColor: "rgba(191,219,254,0.36)",
    zIndex: 1,
  },
  demoFocusWash: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(241,245,249,0.2)",
    zIndex: 1,
  },
  startCueWrap: {
    position: "absolute",
    top: 52,
    zIndex: 5,
    alignItems: "center",
    justifyContent: "flex-start",
  },
  startCueWrapLeft: {
    left: 28,
  },
  startCueWrapCenter: {
    left: "50%",
    marginLeft: -12,
  },
  startCueWrapRight: {
    right: 28,
  },
  startCueArrowHead: {
    width: 0,
    height: 0,
    borderLeftWidth: 9,
    borderRightWidth: 9,
    borderTopWidth: 13,
    borderLeftColor: "transparent",
    borderRightColor: "transparent",
    borderTopColor: "rgba(96,165,250,0.9)",
  },
  startCuePath: {
    width: 4,
    height: 44,
    marginTop: 3,
    borderRadius: 999,
    backgroundColor: "rgba(147,197,253,0.78)",
  },
  completionBurst: {
    marginTop: 12,
    marginHorizontal: 16,
    alignSelf: "center",
    minHeight: 58,
    borderRadius: 18,
    paddingVertical: 10,
    paddingHorizontal: 14,
    backgroundColor: "rgba(255,247,237,0.96)",
    borderWidth: 1,
    borderColor: "#F5C8A8",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    shadowColor: "#F2B78A",
    shadowOpacity: 0.2,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
  },
  completionBurstSparkle: {
    fontSize: 18,
    fontWeight: "900",
    color: "#D97706",
  },
  completionBurstBody: {
    alignItems: "center",
    justifyContent: "center",
  },
  completionBurstTitle: {
    fontSize: 10,
    fontWeight: "900",
    color: "#B45309",
    textTransform: "uppercase",
    letterSpacing: 0.9,
  },
  completionBurstLabel: {
    marginTop: 2,
    fontSize: 13,
    fontWeight: "900",
    color: "#7C2D12",
    textAlign: "center",
  },
  environmentZone: {
    marginTop: 12,
    marginHorizontal: 16,
    borderRadius: 18,
    backgroundColor: "rgba(248,250,252,0.96)",
    borderWidth: 1,
    borderColor: "#D7E4EC",
    paddingVertical: 10,
    paddingHorizontal: 12,
    shadowColor: "#C7D7E2",
    shadowOpacity: 0.14,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
  },
  environmentZoneHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
  environmentZoneTitle: {
    fontSize: 11,
    fontWeight: "900",
    color: "#334155",
    textTransform: "uppercase",
    letterSpacing: 0.7,
  },
  environmentZoneCount: {
    fontSize: 11,
    fontWeight: "900",
    color: "#64748B",
  },
  environmentZoneShelf: {
    marginTop: 10,
    minHeight: 72,
    borderRadius: 14,
    backgroundColor: "rgba(255,255,255,0.9)",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    paddingHorizontal: 10,
    paddingVertical: 10,
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 8,
  },
  environmentItem: {
    width: 60,
    minHeight: 58,
    borderRadius: 14,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
    paddingVertical: 6,
  },
  environmentItemImage: {
    width: 28,
    height: 28,
  },
  environmentItemLabel: {
    marginTop: 4,
    fontSize: 9,
    fontWeight: "800",
    color: "#475569",
    textAlign: "center",
  },
  rewardTrailCard: {
    marginTop: 12,
    marginHorizontal: 16,
    borderRadius: 18,
    backgroundColor: "rgba(250,245,255,0.96)",
    borderWidth: 1,
    borderColor: "#E9D5FF",
    paddingVertical: 10,
    paddingHorizontal: 12,
    shadowColor: "#D8B4FE",
    shadowOpacity: 0.14,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
  },
  rewardTrailHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
  rewardTrailTitle: {
    fontSize: 11,
    fontWeight: "900",
    color: "#6B21A8",
    textTransform: "uppercase",
    letterSpacing: 0.7,
  },
  rewardTrailMeta: {
    fontSize: 11,
    fontWeight: "800",
    color: "#7C3AED",
  },
  rewardTrailRow: {
    marginTop: 10,
    minHeight: 34,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 8,
  },
  rewardTrailToken: {
    width: 28,
    height: 28,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.92)",
    borderWidth: 1,
    borderColor: "#DDD6FE",
    alignItems: "center",
    justifyContent: "center",
  },
  rewardTrailTokenDone: {
    backgroundColor: "#FDE68A",
    borderColor: "#F59E0B",
  },
  rewardTrailTokenActive: {
    backgroundColor: "#EDE9FE",
    borderColor: "#A78BFA",
  },
  rewardTrailTokenText: {
    fontSize: 12,
    fontWeight: "900",
    color: "#7C3AED",
  },
  rewardTrailTokenTextDone: {
    color: "#92400E",
  },
  rewardTrailTokenTextActive: {
    color: "#5B21B6",
  },

  helperRail: {
    width: 78,
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  helperRailImmersive: {
    width: 56,
    gap: 8,
  },

  helperSpacer: {
    width: 70,
    height: 70,
  },
  helperSpacerImmersive: {
    width: 52,
    height: 52,
  },

  centerStage: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 8,
  },
  centerStageImmersive: {
    paddingHorizontal: 0,
  },
  primaryObjectWrap: {
    alignItems: "center",
    justifyContent: "center",
  },
  startAffirmBubble: {
    position: "absolute",
    top: 4,
    alignSelf: "center",
    zIndex: 6,
    borderRadius: 999,
    paddingVertical: 6,
    paddingHorizontal: 12,
    backgroundColor: "rgba(239,246,255,0.95)",
    borderWidth: 1,
    borderColor: "rgba(191,219,254,0.95)",
  },
  startAffirmBubbleText: {
    color: "#1D4ED8",
    fontWeight: "800",
    fontSize: 10,
    textAlign: "center",
  },
  nextPartBubble: {
    position: "absolute",
    top: 30,
    alignSelf: "center",
    zIndex: 6,
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    borderRadius: 999,
    paddingVertical: 6,
    paddingHorizontal: 12,
    backgroundColor: "rgba(239,246,255,0.96)",
    borderWidth: 1,
    borderColor: "rgba(191,219,254,0.98)",
  },
  nextPartBubbleDot: {
    width: 8,
    height: 8,
    borderRadius: 999,
    backgroundColor: "#60A5FA",
  },
  nextPartBubbleText: {
    color: "#1E3A8A",
    fontWeight: "800",
    fontSize: 10,
    textAlign: "center",
  },
  calmerPartBubble: {
    position: "absolute",
    top: 110,
    alignSelf: "center",
    zIndex: 6,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 999,
    paddingVertical: 5,
    paddingHorizontal: 10,
    backgroundColor: "rgba(248,250,252,0.96)",
    borderWidth: 1,
    borderColor: "rgba(226,232,240,0.98)",
  },
  calmerPartBubbleDot: {
    width: 7,
    height: 7,
    borderRadius: 999,
    backgroundColor: "#94A3B8",
  },
  calmerPartBubbleText: {
    color: "#475569",
    fontWeight: "700",
    fontSize: 10,
    textAlign: "center",
  },
  steadyNowBubble: {
    position: "absolute",
    top: 126,
    alignSelf: "center",
    zIndex: 6,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 999,
    paddingVertical: 5,
    paddingHorizontal: 10,
    backgroundColor: "rgba(255,255,255,0.96)",
    borderWidth: 1,
    borderColor: "rgba(226,232,240,0.96)",
  },
  steadyNowBubbleDot: {
    width: 7,
    height: 7,
    borderRadius: 999,
    backgroundColor: "#CBD5E1",
  },
  steadyNowBubbleIcon: {
    minWidth: 20,
    height: 18,
    borderRadius: 999,
    paddingHorizontal: 5,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  steadyNowBadgeFrame: {
    width: 12,
    height: 10,
    borderRadius: 3,
    borderWidth: 1.4,
    borderColor: "#64748B",
    alignItems: "center",
    justifyContent: "center",
  },
  steadyNowBadgeSchoolInner: {
    width: 6,
    height: 1.5,
    borderRadius: 999,
    backgroundColor: "#94A3B8",
  },
  steadyNowBadgeCircle: {
    width: 12,
    height: 12,
    borderRadius: 999,
    borderWidth: 1.4,
    borderColor: "#64748B",
    alignItems: "center",
    justifyContent: "center",
  },
  steadyNowBadgeCareH: {
    position: "absolute",
    width: 6,
    height: 1.5,
    borderRadius: 999,
    backgroundColor: "#64748B",
  },
  steadyNowBadgeCareV: {
    position: "absolute",
    width: 1.5,
    height: 6,
    borderRadius: 999,
    backgroundColor: "#64748B",
  },
  steadyNowBadgeHome: {
    width: 12,
    height: 10,
    alignItems: "center",
    justifyContent: "flex-end",
  },
  steadyNowBadgeRoofLeft: {
    position: "absolute",
    left: 1,
    top: 2,
    width: 6,
    height: 1.6,
    borderRadius: 999,
    backgroundColor: "#64748B",
    transform: [{ rotate: "-34deg" }],
  },
  steadyNowBadgeRoofRight: {
    position: "absolute",
    right: 1,
    top: 2,
    width: 6,
    height: 1.6,
    borderRadius: 999,
    backgroundColor: "#64748B",
    transform: [{ rotate: "34deg" }],
  },
  steadyNowBadgeCalm: {
    width: 12,
    height: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  steadyNowBadgeCalmWaveTop: {
    width: 8,
    height: 1.5,
    borderRadius: 999,
    backgroundColor: "#94A3B8",
    transform: [{ rotate: "-10deg" }],
  },
  steadyNowBadgeCalmWaveBottom: {
    marginTop: 2,
    width: 8,
    height: 1.5,
    borderRadius: 999,
    backgroundColor: "#CBD5E1",
    transform: [{ rotate: "10deg" }],
  },
  steadyNowBubbleText: {
    color: "#64748B",
    fontWeight: "700",
    fontSize: 10,
    textAlign: "center",
  },
  smallStepBubble: {
    position: "absolute",
    top: 58,
    alignSelf: "center",
    zIndex: 6,
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    borderRadius: 999,
    paddingVertical: 5,
    paddingHorizontal: 10,
    backgroundColor: "rgba(248,250,252,0.96)",
    borderWidth: 1,
    borderColor: "rgba(219,234,254,0.98)",
  },
  smallStepBubbleIcon: {
    width: 18,
    height: 18,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#EFF6FF",
  },
  smallStepBubbleDot: {
    width: 6,
    height: 6,
    borderRadius: 999,
    backgroundColor: "#60A5FA",
  },
  smallStepBubbleText: {
    color: "#475569",
    fontWeight: "800",
    fontSize: 10,
    textAlign: "center",
  },
  samePartBubble: {
    position: "absolute",
    top: 84,
    alignSelf: "center",
    zIndex: 5,
    borderRadius: 999,
    paddingVertical: 5,
    paddingHorizontal: 10,
    backgroundColor: "rgba(255,255,255,0.94)",
    borderWidth: 1,
    borderColor: "rgba(226,232,240,0.96)",
  },
  samePartBubbleText: {
    color: "#64748B",
    fontWeight: "700",
    fontSize: 10,
    textAlign: "center",
  },

  mascotGuideCard: {
    width: 126,
    height: 126,
    borderRadius: 20,
    backgroundColor: "rgba(248,238,241,0.92)",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#E9CDD6",
  },
  mascotGuideCardImmersive: {
    width: 164,
    height: 164,
    borderRadius: 30,
  },

  primaryWrap: {
    marginTop: 12,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 132,
  },
  primaryWrapImmersive: {
    marginTop: 20,
    minHeight: 196,
  },

  primaryHalo: {
    position: "absolute",
    width: 144,
    height: 144,
    borderRadius: 999,
    backgroundColor: "rgba(244,216,226,0.7)",
  },
  primaryHaloImmersive: {
    width: 212,
    height: 212,
  },
  primaryHaloSpotlight: {
    backgroundColor: "rgba(191,219,254,0.9)",
  },

  primaryObjectCard: {
    width: 126,
    height: 126,
    borderRadius: 28,
    backgroundColor: "rgba(255,255,255,0.98)",
    borderWidth: 2,
    borderColor: "#E9CDD6",
    alignItems: "center",
    justifyContent: "center",
    padding: 12,
    shadowColor: "#D8A8B8",
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.22,
    elevation: 6,
  },
  primaryObjectCardImmersive: {
    width: 188,
    height: 188,
    borderRadius: 36,
  },
  primaryObjectCardSpotlight: {
    borderColor: "#60A5FA",
    shadowColor: "#60A5FA",
    shadowOpacity: 0.22,
    shadowRadius: 14,
    elevation: 8,
  },
  primaryObjectCardCalm: {
    opacity: 0.92,
  },
  overlayWrap: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
    pointerEvents: "none",
  },
  soapBubble: {
    position: "absolute",
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.88)",
    borderWidth: 1,
    borderColor: "rgba(191,219,254,0.95)",
  },
  soapBubbleTop: {
    width: 18,
    height: 18,
    top: 20,
    right: 24,
  },
  soapBubbleLeft: {
    width: 14,
    height: 14,
    bottom: 34,
    left: 18,
  },
  soapBubbleRight: {
    width: 12,
    height: 12,
    bottom: 22,
    right: 20,
  },
  waterSweep: {
    position: "absolute",
    width: 92,
    height: 52,
    borderRadius: 999,
    backgroundColor: "rgba(125,211,252,0.26)",
    borderWidth: 1,
    borderColor: "rgba(56,189,248,0.5)",
  },
  waterDropLeft: {
    position: "absolute",
    width: 10,
    height: 18,
    bottom: 22,
    left: 30,
    borderRadius: 999,
    backgroundColor: "rgba(56,189,248,0.56)",
  },
  waterDropRight: {
    position: "absolute",
    width: 10,
    height: 20,
    bottom: 18,
    right: 30,
    borderRadius: 999,
    backgroundColor: "rgba(14,165,233,0.5)",
  },
  towelGlow: {
    position: "absolute",
    width: 96,
    height: 62,
    borderRadius: 24,
    backgroundColor: "rgba(254,243,199,0.42)",
    borderWidth: 1,
    borderColor: "rgba(245,158,11,0.35)",
  },
  toolReadyRing: {
    position: "absolute",
    width: 108,
    height: 108,
    borderRadius: 999,
    borderWidth: 3,
    borderColor: "rgba(59,130,246,0.42)",
    backgroundColor: "rgba(219,234,254,0.18)",
  },
  cleanRing: {
    borderColor: "rgba(16,185,129,0.42)",
    backgroundColor: "rgba(209,250,229,0.18)",
  },
  toothpasteStripe: {
    position: "absolute",
    top: 24,
    width: 64,
    height: 14,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.95)",
    borderWidth: 2,
    borderColor: "rgba(244,114,182,0.55)",
  },
  brushArc: {
    position: "absolute",
    width: 84,
    height: 44,
    borderTopLeftRadius: 50,
    borderTopRightRadius: 50,
    borderWidth: 4,
    borderBottomWidth: 0,
    borderColor: "rgba(59,130,246,0.55)",
    top: 28,
  },
  mouthFreshGlow: {
    position: "absolute",
    width: 78,
    height: 78,
    borderRadius: 999,
    backgroundColor: "rgba(167,243,208,0.24)",
    borderWidth: 1,
    borderColor: "rgba(16,185,129,0.4)",
  },
  spitSweep: {
    width: 86,
    height: 42,
    backgroundColor: "rgba(191,219,254,0.24)",
    borderColor: "rgba(96,165,250,0.45)",
  },
  wearFrame: {
    position: "absolute",
    width: 110,
    height: 94,
    borderRadius: 28,
    borderWidth: 3,
    borderColor: "rgba(236,72,153,0.34)",
    backgroundColor: "rgba(252,231,243,0.16)",
  },
  wearFrameTall: {
    position: "absolute",
    width: 92,
    height: 120,
    borderRadius: 30,
    borderWidth: 3,
    borderColor: "rgba(59,130,246,0.3)",
    backgroundColor: "rgba(219,234,254,0.16)",
  },
  sockGlowLeft: {
    position: "absolute",
    width: 26,
    height: 48,
    bottom: 22,
    left: 34,
    borderRadius: 16,
    backgroundColor: "rgba(253,230,138,0.34)",
    borderWidth: 1,
    borderColor: "rgba(245,158,11,0.35)",
  },
  sockGlowRight: {
    position: "absolute",
    width: 26,
    height: 48,
    bottom: 22,
    right: 34,
    borderRadius: 16,
    backgroundColor: "rgba(253,230,138,0.34)",
    borderWidth: 1,
    borderColor: "rgba(245,158,11,0.35)",
  },
  shoeReadyBar: {
    position: "absolute",
    width: 94,
    height: 26,
    bottom: 18,
    borderRadius: 999,
    backgroundColor: "rgba(191,219,254,0.22)",
    borderWidth: 1,
    borderColor: "rgba(59,130,246,0.36)",
  },
  backpackLiftGlow: {
    position: "absolute",
    width: 108,
    height: 132,
    borderRadius: 30,
    backgroundColor: "rgba(167,243,208,0.18)",
    borderWidth: 2,
    borderColor: "rgba(16,185,129,0.32)",
  },
  putAwayCorner: {
    position: "absolute",
    right: 12,
    bottom: 12,
    width: 26,
    height: 26,
    borderRadius: 8,
    backgroundColor: "rgba(251,191,36,0.24)",
    borderWidth: 1,
    borderColor: "rgba(217,119,6,0.5)",
  },
  primaryStateBadge: {
    position: "absolute",
    bottom: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: "rgba(255,244,230,0.96)",
    borderWidth: 1,
    borderColor: "#F5C8A8",
  },
  primaryStateBadgeText: {
    fontSize: 9,
    fontWeight: "900",
    color: "#9A3412",
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },

  primaryObjectImage: {
    width: 86,
    height: 86,
  },
  primaryObjectImageImmersive: {
    width: 136,
    height: 136,
  },

  primaryObjectLabel: {
    marginTop: 10,
    fontSize: 14,
    fontWeight: "900",
    color: "#2D2430",
    textAlign: "center",
    backgroundColor: "rgba(255,255,255,0.72)",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },

  emptyPrimaryCard: {
    marginTop: 12,
    width: 116,
    height: 116,
    borderRadius: 24,
    backgroundColor: "rgba(250,247,248,0.94)",
    borderWidth: 2,
    borderColor: "#E9CDD6",
    alignItems: "center",
    justifyContent: "center",
    padding: 12,
  },

  emptyPrimaryText: {
    fontSize: 12,
    fontWeight: "800",
    color: "#8A7D84",
    textAlign: "center",
  },

  helperObjectCard: {
    width: 70,
    minHeight: 70,
    borderRadius: 16,
    backgroundColor: "rgba(255,255,255,0.94)",
    borderWidth: 1,
    borderColor: "#EFE7EA",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 8,
    paddingHorizontal: 6,
  },
  helperObjectCardImmersive: {
    width: 72,
    minHeight: 56,
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: 16,
    backgroundColor: "rgba(255,255,255,0.86)",
  },
  helperObjectCardImmersiveFeatured: {
    width: 80,
    minHeight: 64,
    backgroundColor: "rgba(255,255,255,0.94)",
    borderColor: "#D8B4FE",
    shadowColor: "#C4B5FD",
    shadowOpacity: 0.16,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },
  helperObjectCardImmersiveFeaturedLeft: {
    transform: [{ translateX: 8 }],
  },
  helperObjectCardImmersiveFeaturedRight: {
    transform: [{ translateX: -8 }],
  },
  helperObjectCardSpotlight: {
    borderColor: "#60A5FA",
    backgroundColor: "rgba(255,255,255,0.98)",
    shadowColor: "#93C5FD",
    shadowOpacity: 0.18,
    shadowRadius: 10,
    elevation: 5,
  },
  helperObjectCardCalm: {
    opacity: 0.76,
  },

  helperObjectImage: {
    width: 34,
    height: 34,
  },
  helperObjectImageImmersive: {
    width: 42,
    height: 42,
  },
  helperObjectImageImmersiveFeatured: {
    width: 50,
    height: 50,
  },

  helperObjectLabel: {
    marginTop: 6,
    fontSize: 10,
    fontWeight: "800",
    color: "#5B5560",
    textAlign: "center",
  },
  helperFeaturedBadge: {
    marginTop: 7,
    width: "100%",
    paddingHorizontal: 7,
    paddingVertical: 5,
    borderRadius: 12,
    backgroundColor: "rgba(255,255,255,0.98)",
    borderWidth: 1,
    borderColor: "#E9D5FF",
    alignItems: "center",
  },
  helperFeaturedBadgeEyebrow: {
    fontSize: 8,
    fontWeight: "900",
    letterSpacing: 0.4,
    textTransform: "uppercase",
    color: "#8B5CF6",
    marginBottom: 2,
  },
  helperFeaturedBadgeText: {
    fontSize: 10,
    fontWeight: "900",
    color: "#4C1D95",
    textAlign: "center",
  },

  footerBox: {
    marginTop: 16,
    marginHorizontal: 16,
    marginBottom: 16,
    borderRadius: 16,
    backgroundColor: "rgba(251,247,248,0.9)",
    borderWidth: 1,
    borderColor: "#EEDFE5",
    paddingVertical: 10,
    paddingHorizontal: 12,
    alignItems: "center",
  },

  footerSupport: {
    fontSize: 12,
    fontWeight: "700",
    color: "#6D6168",
    textAlign: "center",
    lineHeight: 18,
  },

  footerFocus: {
    marginTop: 8,
    fontSize: 12,
    fontWeight: "800",
    color: "#5B5560",
    textAlign: "center",
  },

  footerFocusStrong: {
    color: "#2D2430",
    fontWeight: "900",
  },
  footerFocusState: {
    color: "#B45309",
    fontWeight: "900",
  },
  trainingCallout: {
    marginTop: 10,
    width: "100%",
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 18,
    backgroundColor: "rgba(255,255,255,0.94)",
    borderWidth: 1,
    borderColor: "#D7C6CE",
    alignItems: "center",
    gap: 4,
    shadowColor: "#D4B2BF",
    shadowOpacity: 0.14,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
  },
  trainingCalloutSimple: {
    marginTop: 6,
    paddingVertical: 10,
    borderColor: "#C7D2FE",
    backgroundColor: "rgba(255,255,255,0.98)",
  },
  trainingCalloutLabel: {
    fontSize: 11,
    fontWeight: "900",
    color: "#4338CA",
    textTransform: "uppercase",
    letterSpacing: 0.6,
  },
  trainingCalloutBody: {
    fontSize: 13,
    fontWeight: "800",
    color: "#312E81",
    textAlign: "center",
    lineHeight: 18,
  },
  footerWhy: {
    marginTop: 8,
    fontSize: 12,
    fontWeight: "800",
    color: "#0F766E",
    textAlign: "center",
    lineHeight: 18,
  },
  footerBoost: {
    marginTop: 6,
    fontSize: 12,
    fontWeight: "800",
    color: "#92400E",
    textAlign: "center",
    lineHeight: 18,
  },
  doneRow: {
    marginTop: 10,
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 8,
  },
  doneChip: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 999,
    backgroundColor: "#ECFDF5",
    borderWidth: 1,
    borderColor: "#A7F3D0",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  doneChipSpark: {
    fontSize: 11,
    fontWeight: "900",
    color: "#059669",
  },
  doneChipText: {
    fontSize: 11,
    fontWeight: "800",
    color: "#166534",
  },

  footerMicroSay: {
    marginTop: 6,
    fontSize: 12,
    fontWeight: "700",
    color: "#6D6168",
    textAlign: "center",
    lineHeight: 18,
  },

  footerHoldLine: {
    marginTop: 6,
    fontSize: 11,
    fontWeight: "800",
    color: "#4338CA",
    textAlign: "center",
    lineHeight: 17,
  },
});
