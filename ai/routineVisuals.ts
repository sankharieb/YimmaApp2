import type { ObjectAsset } from "./objectRegistry";
import { getObjectsForStep } from "./objectRegistry";
import type { RoutineStep } from "./routinesStore";

export type RoutineSceneId =
  | "bathroom"
  | "bedroom"
  | "classroom"
  | "kitchen"
  | "calm_corner"
  | "cleanup_zone";

export type RoutineActionId =
  | "brush_teeth"
  | "wash_hands"
  | "bathroom_toilet"
  | "get_dressed"
  | "shoes_backpack"
  | "snack_drink"
  | "calm_breathing"
  | "wake_up"
  | "cleanup_toys"
  | "homework_focus"
  | "generic";

export type RoutineVisualPlan = {
  actionId: RoutineActionId;
  sceneId: RoutineSceneId;
  objectKeys: string[];
};

function norm(value?: string) {
  return String(value || "").toLowerCase().trim();
}

function includesAny(text: string, terms: string[]) {
  return terms.some((term) => text.includes(term));
}

function dedupeKeys(keys: string[]) {
  return [...new Set(keys.filter(Boolean))];
}

export function inferRoutineVisualPlan(
  step: Pick<RoutineStep, "title" | "tip" | "narration" | "actionId" | "sceneId"> | null | undefined,
  fallbackObjects?: ObjectAsset[]
): RoutineVisualPlan {
  const text = `${norm(step?.title)} ${norm(step?.tip)} ${norm(step?.narration)}`.trim();
  const inferredObjects = Array.isArray(fallbackObjects) && fallbackObjects.length
    ? fallbackObjects
    : getObjectsForStep(step?.title, step?.tip);
  const objectKeys = dedupeKeys(inferredObjects.map((item) => item.key));
  const explicitActionId = step?.actionId;
  const explicitSceneId = step?.sceneId;
  const strongHomeworkMatch = includesAny(text, ["homework", "school", "notebook", "pencil", "worksheet", "desk"]);

  if (strongHomeworkMatch) {
    return {
      actionId: "homework_focus",
      sceneId: "classroom",
      objectKeys: dedupeKeys(["school_desk", "notebook", "pencil", "backpack", ...objectKeys]),
    };
  }

  if (explicitActionId && explicitSceneId) {
    return {
      actionId: explicitActionId,
      sceneId: explicitSceneId,
      objectKeys,
    };
  }

  if (includesAny(text, ["brush teeth", "toothbrush", "toothpaste", "rinse mouth", "spit"])) {
    return {
      actionId: explicitActionId ?? "brush_teeth",
      sceneId: explicitSceneId ?? "bathroom",
      objectKeys: dedupeKeys(["toothbrush", "toothpaste", "cup_rinse", "sink", ...objectKeys]),
    };
  }

  if (includesAny(text, ["wash hands", "soap", "dry hands", "rinse hands"])) {
    return {
      actionId: explicitActionId ?? "wash_hands",
      sceneId: explicitSceneId ?? "bathroom",
      objectKeys: dedupeKeys(["sink", "soap_dispenser", "soap", "towel", ...objectKeys]),
    };
  }

  if (includesAny(text, ["go to toilet", "use toilet", "bathroom", "flush", "toilet paper"])) {
    return {
      actionId: explicitActionId ?? "bathroom_toilet",
      sceneId: explicitSceneId ?? "bathroom",
      objectKeys: dedupeKeys(["toilet", "toilet_paper", "sink", "soap_dispenser", "towel", ...objectKeys]),
    };
  }

  if (includesAny(text, ["get dressed", "dress", "shirt", "pants", "socks", "pajamas", "clothes"])) {
    return {
      actionId: explicitActionId ?? "get_dressed",
      sceneId: explicitSceneId ?? "bedroom",
      objectKeys: dedupeKeys(["shirt", "pants", "socks", "shoes", ...objectKeys]),
    };
  }

  if (includesAny(text, ["shoes", "backpack", "ready for school", "get ready"])) {
    return {
      actionId: explicitActionId ?? "shoes_backpack",
      sceneId: explicitSceneId ?? (text.includes("classroom") ? "classroom" : "bedroom"),
      objectKeys: dedupeKeys(["shoes", "backpack", ...objectKeys]),
    };
  }

  if (includesAny(text, ["snack", "drink water", "take a drink", "eat", "breakfast", "lunch"])) {
    return {
      actionId: explicitActionId ?? "snack_drink",
      sceneId: explicitSceneId ?? "kitchen",
      objectKeys: dedupeKeys(["bowl", "water_bottle", "apple", "banana", ...objectKeys]),
    };
  }

  if (includesAny(text, ["breathe", "calm", "quiet time", "calm body", "slow breath"])) {
    return {
      actionId: explicitActionId ?? "calm_breathing",
      sceneId: explicitSceneId ?? "calm_corner",
      objectKeys: dedupeKeys(["breathing_bubble", "calm_jar", "weighted_blanket", ...objectKeys]),
    };
  }

  if (includesAny(text, ["wake up", "sit up", "get out of bed"])) {
    return {
      actionId: explicitActionId ?? "wake_up",
      sceneId: explicitSceneId ?? "bedroom",
      objectKeys: dedupeKeys(["bed", "pillow", ...objectKeys]),
    };
  }

  if (includesAny(text, ["homework", "school", "notebook", "pencil", "worksheet", "desk"])) {
    return {
      actionId: explicitActionId ?? "homework_focus",
      sceneId: explicitSceneId ?? "classroom",
      objectKeys: dedupeKeys(["school_desk", "notebook", "pencil", "backpack", ...objectKeys]),
    };
  }

  if (includesAny(text, ["put toys away", "clean up toys", "clean", "put away", "toy"])) {
    return {
      actionId: explicitActionId ?? "cleanup_toys",
      sceneId: explicitSceneId ?? "cleanup_zone",
      objectKeys: dedupeKeys(["toy", "toy_car", "building_blocks", "toy_box", ...objectKeys]),
    };
  }

  return {
    actionId: explicitActionId ?? "generic",
    sceneId: explicitSceneId ?? "bedroom",
    objectKeys,
  };
}
