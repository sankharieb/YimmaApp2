// ai/sceneAdapter.ts
// ✅ FULL FILE — Scene Adapter (v2.3 FIXED)
// ✅ Keeps existing output shape
// ✅ Fixes Record typing issue
// ✅ Keeps intelligence improvements
// ✅ No missing keys error
// ✅ NEW: calmer and more consistent scene -> render mapping
// ✅ NEW: stronger table/learning routing
// ✅ NEW: safer labels and prop selection
// ✅ FIX: table scene no longer defaults too aggressively
// ✅ FIX: better hint-driven prop recovery when entities are weak
// ✅ FIX: cleaner label selection for learn / play / cleanup flows

import type { ActionId, EntityId, SceneId, ScenePlan } from "./sceneEngine";

export type BgId = "bathroom" | "bedroom" | "kitchen" | "calm" | "generic";

export type PropId =
  | "toothbrush"
  | "toothpaste"
  | "water"
  | "cup"
  | "sink"
  | "soap"
  | "towel"
  | "hairbrush"
  | "mirror"
  | "hamper"
  | "trash"
  | "clothes"
  | "toy"
  | "book"
  | "bed"
  | "none";

export type RenderAction =
  | "idle"
  | "pulse"
  | "tap"
  | "point"
  | "wave"
  | "reach"
  | "step"
  | "hold"
  | "breathe"
  | "inout"
  | "brush_updown"
  | "brush_circles"
  | "rinse"
  | "spit"
  | "scrub"
  | "dry"
  | "throw_away"
  | "put_in_bin"
  | "put_on"
  | "check_mirror"
  | "celebrate";

export type RenderPlan = {
  bg: BgId;
  action: RenderAction;
  prop: PropId;
  labelTop: string;
  labelBottom: string;
};

/* ============================
   HELPERS
============================ */

function cleanText(v: any, fallback = ""): string {
  const text = String(v ?? "").replace(/\s+/g, " ").trim();
  return text || fallback;
}

function lower(v: any): string {
  return cleanText(v).toLowerCase();
}

function hasAny(text: string, values: string[]) {
  return values.some((value) => text.includes(value));
}

function buildHintText(plan: ScenePlan): string {
  return [
    cleanText(plan?.hints?.task),
    cleanText(plan?.hints?.caption),
    cleanText(plan?.hints?.say),
    cleanText(plan?.hints?.mode),
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

function looksLikeLearning(text: string) {
  return hasAny(text, ["book", "read", "reading", "learn", "school", "study", "lesson"]);
}

function looksLikeSnack(text: string) {
  return hasAny(text, ["snack", "eat", "food", "drink", "water", "cup"]);
}

function looksLikeCleanup(text: string) {
  return hasAny(text, ["clean", "put away", "pick up", "organize", "trash", "bin", "hamper"]);
}

function looksLikePlay(text: string) {
  return hasAny(text, ["play", "toy", "game", "fun"]);
}

/* ============================
   BACKGROUND
============================ */

function sceneToBg(sceneId: SceneId, plan?: ScenePlan): BgId {
  const hintText = buildHintText(plan || ({} as ScenePlan));

  if (sceneId === "calm") return "calm";

  if (sceneId === "sink" || sceneId === "hands" || sceneId === "mirror") {
    return "bathroom";
  }

  if (sceneId === "closet") {
    return "bedroom";
  }

  if (sceneId === "room") {
    return "bedroom";
  }

  if (sceneId === "table") {
    if (looksLikeLearning(hintText)) return "bedroom";
    if (looksLikeSnack(hintText)) return "kitchen";
    return "generic";
  }

  return "generic";
}

/* ============================
   ENTITY → PROP (FIXED)
============================ */

function entityToProp(e: EntityId): PropId {
  if (
    e === "shirt" ||
    e === "pants" ||
    e === "socks" ||
    e === "shoes" ||
    e === "backpack"
  ) {
    return "clothes";
  }

  const map: Partial<Record<EntityId, PropId>> = {
    toothbrush: "toothbrush",
    toothpaste: "toothpaste",
    water: "water",
    cup: "cup",
    sink: "sink",
    soap: "soap",
    towel: "towel",
    hairbrush: "hairbrush",
    mirror: "mirror",
    hamper: "hamper",
    trash: "trash",
    toy: "toy",
    book: "book",
    bed: "bed",
    none: "none",
  };

  return map[e] ?? "none";
}

/* ============================
   SMART PROP PICKING
============================ */

function pickBestProp(plan: ScenePlan): PropId {
  const { actionId, entities, primaryEntity, sceneId } = plan;
  const hintText = buildHintText(plan);

  if (actionId === "brush_updown" || actionId === "brush_circles") {
    if (entities.includes("toothbrush")) return "toothbrush";
    if (entities.includes("hairbrush")) return "hairbrush";
    if (hasAny(hintText, ["toothbrush", "brush teeth", "brush"])) return "toothbrush";
    if (hasAny(hintText, ["hairbrush", "brush hair", "comb", "hair"])) return "hairbrush";
  }

  if (actionId === "rinse" || actionId === "spit") {
    if (entities.includes("cup")) return "cup";
    if (entities.includes("water")) return "water";
    if (entities.includes("sink")) return "sink";
    if (hasAny(hintText, ["cup"])) return "cup";
    if (hasAny(hintText, ["water", "rinse"])) return "water";
    return "water";
  }

  if (actionId === "scrub") {
    if (entities.includes("soap")) return "soap";
    if (entities.includes("sink")) return "sink";
    if (hasAny(hintText, ["soap"])) return "soap";
    return "soap";
  }

  if (actionId === "dry") {
    if (entities.includes("towel")) return "towel";
    if (hasAny(hintText, ["towel", "dry"])) return "towel";
    return "towel";
  }

  if (actionId === "check_mirror") {
    if (entities.includes("mirror")) return "mirror";
    if (hasAny(hintText, ["mirror", "face", "look"])) return "mirror";
    return "mirror";
  }

  if (actionId === "put_on") {
    if (entities.includes("shirt")) return "clothes";
    if (entities.includes("pants")) return "clothes";
    if (entities.includes("socks")) return "clothes";
    if (entities.includes("shoes")) return "clothes";
    if (entities.includes("backpack")) return "clothes";
    if (hasAny(hintText, ["shirt", "pants", "socks", "shoes", "backpack", "dress", "clothes"])) {
      return "clothes";
    }
  }

  if (actionId === "put_in_bin") {
    if (entities.includes("toy")) return "toy";
    if (entities.includes("book")) return "book";
    if (entities.includes("hamper")) return "hamper";
    if (entities.includes("trash")) return "trash";

    if (looksLikeCleanup(hintText)) {
      if (hasAny(hintText, ["toy"])) return "toy";
      if (hasAny(hintText, ["book"])) return "book";
      if (hasAny(hintText, ["hamper"])) return "hamper";
      if (hasAny(hintText, ["trash", "bin"])) return "trash";
    }
  }

  if (actionId === "throw_away") {
    if (entities.includes("trash")) return "trash";
    if (hasAny(hintText, ["trash", "garbage", "bin"])) return "trash";
    return "trash";
  }

  if (sceneId === "table") {
    if (entities.includes("book") || looksLikeLearning(hintText)) {
      return "book";
    }
    if (entities.includes("cup")) return "cup";
    if (entities.includes("water")) return "water";
  }

  if (sceneId === "closet" && entities.some((e) => entityToProp(e) === "clothes")) {
    return "clothes";
  }

  if (sceneId === "room") {
    if (entities.includes("toy")) return "toy";
    if (entities.includes("book")) return "book";
    if (entities.includes("trash")) return "trash";
    if (entities.includes("hamper")) return "hamper";
    if (entities.includes("bed")) return "bed";

    if (looksLikePlay(hintText)) return "toy";
    if (looksLikeCleanup(hintText)) {
      if (hasAny(hintText, ["hamper"])) return "hamper";
      if (hasAny(hintText, ["trash", "bin"])) return "trash";
      if (hasAny(hintText, ["book"])) return "book";
      return "toy";
    }
  }

  const primary = entityToProp(primaryEntity);
  if (primary !== "none") return primary;

  for (const e of entities) {
    const p = entityToProp(e);
    if (p !== "none") return p;
  }

  if (sceneId === "sink" || sceneId === "hands") return "sink";
  if (sceneId === "mirror") return "mirror";
  if (sceneId === "closet") return "clothes";
  if (sceneId === "table") {
    if (looksLikeLearning(hintText)) return "book";
    if (looksLikeSnack(hintText)) return "cup";
    return "book";
  }
  if (sceneId === "room") {
    if (looksLikeCleanup(hintText)) return "toy";
    if (looksLikePlay(hintText)) return "toy";
    return "toy";
  }

  return "none";
}

/* ============================
   ACTION
============================ */

function actionToRenderAction(a: ActionId): RenderAction {
  return a as RenderAction;
}

/* ============================
   LABELS (CHILD-FRIENDLY)
============================ */

function labelForScene(sceneId: SceneId, mode?: string, plan?: ScenePlan): string {
  const m = lower(mode);
  const hintText = buildHintText(plan || ({} as ScenePlan));

  if (m === "help") return "Let’s Help";
  if (m === "calm") return "Calm Time";

  if (sceneId === "table") {
    if (looksLikeLearning(hintText)) return "Learning Time";
    if (looksLikeSnack(hintText)) return "Snack Time";
    return "Table Time";
  }

  if (sceneId === "room") {
    if (looksLikeCleanup(hintText)) return "Clean Up Time";
    if (looksLikePlay(hintText)) return "Play Time";
    return "Room Time";
  }

  switch (sceneId) {
    case "sink":
    case "hands":
      return "Bathroom Time";

    case "mirror":
      return "Getting Ready";

    case "closet":
      return "Getting Dressed";

    case "calm":
      return "Quiet Time";

    default:
      return "Let’s Go";
  }
}

function buildBottomLabel(plan: ScenePlan): string {
  const caption = cleanText(plan?.hints?.caption);
  const say = cleanText(plan?.hints?.say);
  const task = cleanText(plan?.hints?.task);
  const action = actionToRenderAction(plan.actionId);

  if (caption) return caption;
  if (say) return say;
  if (task) return task;

  switch (action) {
    case "brush_updown":
    case "brush_circles":
      return "Let’s brush step by step";
    case "rinse":
      return "Now rinse gently";
    case "spit":
      return "All done, now spit";
    case "scrub":
      return "Scrub nice and slow";
    case "dry":
      return "Dry gently";
    case "check_mirror":
      return "Look and check";
    case "put_on":
      return "Let’s put it on";
    case "put_in_bin":
      return "Put it away";
    case "throw_away":
      return "Throw it away";
    case "breathe":
    case "inout":
      return "Breathe in and out";
    case "celebrate":
      return "You did it";
    case "hold":
      if (looksLikeLearning(buildHintText(plan))) return "Let’s learn together";
      return "Hold it gently";
    case "tap":
      if (looksLikePlay(buildHintText(plan))) return "Tap and play";
      return "Tap gently";
    default:
      return "Let’s try this step together";
  }
}

/* ============================
   FINAL
============================ */

export function toRenderPlan(plan: ScenePlan): RenderPlan {
  return {
    bg: sceneToBg(plan.sceneId, plan),
    action: actionToRenderAction(plan.actionId),
    prop: pickBestProp(plan),
    labelTop: labelForScene(plan.sceneId, plan?.hints?.mode, plan),
    labelBottom: buildBottomLabel(plan),
  };
}