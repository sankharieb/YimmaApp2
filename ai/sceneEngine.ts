// ai/sceneEngine.ts
// ✅ FULL FILE — Instruction Scene Engine (v3.4 FIXED)
// ✅ Stronger real-world mapping
// ✅ Better intent understanding
// ✅ Improved autism-friendly predictability
// ✅ Keeps SAME output shape (no breakage)
// ✅ NEW: stronger scene stability
// ✅ NEW: better entity extraction
// ✅ NEW: calmer and more consistent action routing
// ✅ NEW: better primary entity selection
// ✅ FIX: adds safe eat/snack/table support
// ✅ FIX: better table entity recovery for cup/water
// ✅ FIX: keeps your structure intact
// ✅ NEW: stronger play / learn / help routing
// ✅ NEW: safer fallback logic for drawing-centered scenes
// ✅ FIX: cleaner room/table/closet selection for downstream playback
// ✅ FIX: removed invalid "ball" entity reference

export type SceneId =
  | "sink"
  | "hands"
  | "mirror"
  | "closet"
  | "room"
  | "table"
  | "calm"
  | "generic";

export type ActionId =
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

export type EntityId =
  | "toothbrush"
  | "toothpaste"
  | "water"
  | "cup"
  | "sink"
  | "soap"
  | "towel"
  | "hairbrush"
  | "mirror"
  | "shirt"
  | "pants"
  | "socks"
  | "shoes"
  | "backpack"
  | "toy"
  | "book"
  | "trash"
  | "hamper"
  | "bed"
  | "none";

export type ScenePlan = {
  sceneId: SceneId;
  actionId: ActionId;
  entities: EntityId[];
  primaryEntity: EntityId;
  hints: {
    task?: string;
    mode?: string;
    caption?: string;
    say?: string;
    stepIndex?: number;
    totalSteps?: number;
  };
};

export type AnyStep = {
  id?: string;
  caption?: string;
  say?: string;
  motion?: string;
  props?: string[];
  animationId?: string;
};

type IntentId =
  | "calm"
  | "brush_teeth"
  | "wash_hands"
  | "wash_face"
  | "hair"
  | "dress"
  | "organize"
  | "throw_away"
  | "put_away"
  | "mirror_check"
  | "learn"
  | "eat"
  | "play"
  | "help"
  | "neutral";

export function buildScenePlan(args: {
  task?: string;
  mode?: string;
  step: AnyStep;
  stepIndex?: number;
  totalSteps?: number;
}): ScenePlan {
  const task = cleanText(args.task);
  const mode = cleanText(args.mode);
  const caption = cleanText(args.step?.caption);
  const say = cleanText(args.step?.say);

  const motion = normalizeMotion(args.step?.motion || args.step?.animationId);
  const intent = detectIntent(task, caption, say, mode);

  const entities = extractEntities({
    task,
    caption,
    say,
    props: args.step?.props,
    intent,
  });

  const sceneId = chooseScene(intent, entities, caption, say);
  const actionId = chooseAction(intent, motion, caption, say);
  const primaryEntity = choosePrimaryEntity(sceneId, actionId, entities, intent);

  return {
    sceneId,
    actionId,
    entities: entities.length ? entities : ["none"],
    primaryEntity: primaryEntity || "none",
    hints: {
      task,
      mode,
      caption,
      say,
      stepIndex: args.stepIndex,
      totalSteps: args.totalSteps,
    },
  };
}

/* ============================
   INTELLIGENCE LAYER
============================ */

function detectIntent(task: string, caption: string, say: string, mode: string): IntentId {
  const t = `${task} ${caption} ${say} ${mode}`.toLowerCase();

  if (
    hasAny(t, [
      "breathe",
      "breath",
      "calm",
      "relax",
      "settle",
      "slow down",
      "quiet body",
      "in and out",
      "deep breath",
    ])
  ) {
    return "calm";
  }

  if (
    hasAny(t, [
      "brush teeth",
      "toothbrush",
      "tooth paste",
      "toothpaste",
      "brush your teeth",
      "brush the teeth",
    ])
  ) {
    return "brush_teeth";
  }

  if (
    hasAny(t, [
      "wash hands",
      "soap",
      "scrub hands",
      "clean hands",
      "rinse hands",
      "dry hands",
    ])
  ) {
    return "wash_hands";
  }

  if (
    hasAny(t, [
      "wash face",
      "clean face",
      "wipe face",
      "face wash",
    ])
  ) {
    return "wash_face";
  }

  if (
    hasAny(t, [
      "hair",
      "brush hair",
      "comb",
      "hairbrush",
    ])
  ) {
    return "hair";
  }

  if (
    hasAny(t, [
      "put on shirt",
      "put on pants",
      "put on socks",
      "put on shoes",
      "get dressed",
      "dress",
      "clothes",
      "backpack",
    ])
  ) {
    return "dress";
  }

  if (
    hasAny(t, [
      "throw away",
      "trash",
      "bin",
      "garbage",
      "put in bin",
    ])
  ) {
    return "throw_away";
  }

  if (
    hasAny(t, [
      "put away",
      "pick up",
      "clean up",
      "organize",
      "hamper",
      "put back",
    ])
  ) {
    return "organize";
  }

  if (
    hasAny(t, [
      "mirror",
      "look in mirror",
      "check mirror",
      "see your face",
    ])
  ) {
    return "mirror_check";
  }

  if (
    hasAny(t, [
      "book",
      "read",
      "reading",
      "learn",
      "study",
      "school",
      "class",
      "lesson",
    ])
  ) {
    return "learn";
  }

  if (
    hasAny(t, [
      "eat",
      "snack",
      "food",
      "meal",
      "drink",
      "water break",
      "cup",
      "sip",
    ])
  ) {
    return "eat";
  }

  if (
    hasAny(t, [
      "play",
      "fun",
      "toy",
      "game",
    ])
  ) {
    return "play";
  }

  if (
    hasAny(t, [
      "help",
      "assist",
      "support",
      "show me",
      "guide me",
    ])
  ) {
    return "help";
  }

  return "neutral";
}

/* ============================
   CLEAN + NORMALIZE
============================ */

function cleanText(v: unknown) {
  return String(v ?? "").replace(/\s+/g, " ").trim();
}

function hasAny(text: string, needles: string[]) {
  return needles.some((needle) => text.includes(needle));
}

function normalizeMotion(m: string): string {
  const x = String(m || "").toLowerCase().trim();

  if (!x) return "";

  if (x.includes("brush")) return x.includes("circle") ? "brush_circles" : "brush_updown";
  if (x.includes("rinse")) return "rinse";
  if (x.includes("spit")) return "spit";
  if (x.includes("scrub")) return "scrub";
  if (x.includes("dry")) return "dry";
  if (x.includes("breathe")) return "breathe";
  if (x.includes("inout")) return "inout";
  if (x.includes("smile") || x.includes("celebrate")) return "celebrate";
  if (x.includes("put_on")) return "put_on";
  if (x.includes("mirror")) return "check_mirror";
  if (x.includes("throw")) return "throw_away";
  if (x.includes("bin")) return "put_in_bin";
  if (x.includes("point")) return "point";
  if (x.includes("tap")) return "tap";
  if (x.includes("reach")) return "reach";
  if (x.includes("step")) return "step";
  if (x.includes("wave")) return "wave";
  if (x.includes("hold")) return "hold";
  if (x.includes("idle")) return "idle";
  if (x.includes("pulse")) return "pulse";

  return x;
}

/* ============================
   ENTITY EXTRACTION
============================ */

function extractEntities(args: {
  task: string;
  caption: string;
  say: string;
  props?: string[];
  intent: IntentId;
}): EntityId[] {
  const t = `${args.task} ${args.caption} ${args.say} ${(args.props || []).join(" ")}`.toLowerCase();

  const list: EntityId[] = [];

  if (hasAny(t, ["tooth", "toothbrush", "brush teeth"])) list.push("toothbrush");
  if (hasAny(t, ["paste", "toothpaste"])) list.push("toothpaste");
  if (hasAny(t, ["water", "rinse", "drink", "sip"])) list.push("water");
  if (hasAny(t, ["cup"])) list.push("cup");
  if (hasAny(t, ["sink"])) list.push("sink");
  if (hasAny(t, ["soap"])) list.push("soap");
  if (hasAny(t, ["towel", "dry"])) list.push("towel");
  if (hasAny(t, ["hairbrush", "brush hair", "comb", "hair"])) list.push("hairbrush");
  if (hasAny(t, ["mirror"])) list.push("mirror");
  if (hasAny(t, ["shirt"])) list.push("shirt");
  if (hasAny(t, ["pants"])) list.push("pants");
  if (hasAny(t, ["sock", "socks"])) list.push("socks");
  if (hasAny(t, ["shoe", "shoes"])) list.push("shoes");
  if (hasAny(t, ["backpack"])) list.push("backpack");
  if (hasAny(t, ["toy", "toys", "game"])) list.push("toy");
  if (hasAny(t, ["book", "read", "reading", "notebook", "lesson"])) list.push("book");
  if (hasAny(t, ["trash", "garbage", "bin"])) list.push("trash");
  if (hasAny(t, ["hamper"])) list.push("hamper");
  if (hasAny(t, ["bed"])) list.push("bed");

  if (args.intent === "brush_teeth") {
    list.push("toothbrush", "toothpaste", "sink");
  }

  if (args.intent === "wash_hands") {
    list.push("soap", "sink", "towel");
  }

  if (args.intent === "wash_face") {
    list.push("sink", "towel", "mirror");
  }

  if (args.intent === "hair") {
    list.push("hairbrush", "mirror");
  }

  if (args.intent === "dress") {
    if (!list.some((x) => x === "shirt" || x === "pants" || x === "socks" || x === "shoes")) {
      list.push("shirt");
    }
  }

  if (args.intent === "organize" || args.intent === "put_away") {
    if (!list.some((x) => x === "toy" || x === "book" || x === "trash" || x === "hamper")) {
      list.push("toy");
    }
  }

  if (args.intent === "learn" && !list.includes("book")) {
    list.push("book");
  }

  if (args.intent === "eat") {
    if (!list.includes("cup") && hasAny(t, ["cup", "drink", "sip"])) list.push("cup");
    if (!list.includes("water")) list.push("water");
  }

  if (args.intent === "play" && !list.includes("toy")) {
    list.push("toy");
  }

  return Array.from(new Set(list));
}

/* ============================
   SCENE SELECTION
============================ */

function chooseScene(
  intent: IntentId,
  entities: EntityId[],
  caption: string,
  say: string
): SceneId {
  const t = `${caption} ${say}`.toLowerCase();

  if (intent === "calm") return "calm";
  if (intent === "brush_teeth") return "sink";
  if (intent === "wash_hands") return "hands";
  if (intent === "wash_face") return "sink";
  if (intent === "hair" || intent === "mirror_check") return "mirror";
  if (intent === "dress") return "closet";
  if (intent === "organize" || intent === "throw_away" || intent === "put_away") return "room";
  if (intent === "learn" || intent === "eat") return "table";
  if (intent === "play") return "room";
  if (intent === "help") {
    if (entities.includes("book") || entities.includes("cup") || entities.includes("water")) return "table";
    if (entities.includes("mirror") || entities.includes("hairbrush")) return "mirror";
    if (
      entities.includes("shirt") ||
      entities.includes("pants") ||
      entities.includes("socks") ||
      entities.includes("shoes") ||
      entities.includes("backpack")
    ) {
      return "closet";
    }
    if (
      entities.includes("toy") ||
      entities.includes("trash") ||
      entities.includes("hamper") ||
      entities.includes("bed")
    ) {
      return "room";
    }
    return "generic";
  }

  if (entities.includes("toothbrush") || entities.includes("sink")) return "sink";
  if (entities.includes("soap") || entities.includes("towel")) return "hands";
  if (entities.includes("mirror") || entities.includes("hairbrush")) return "mirror";
  if (
    entities.includes("shirt") ||
    entities.includes("pants") ||
    entities.includes("socks") ||
    entities.includes("shoes") ||
    entities.includes("backpack")
  ) {
    return "closet";
  }
  if (entities.includes("book") || entities.includes("cup") || entities.includes("water")) return "table";
  if (
    entities.includes("toy") ||
    entities.includes("trash") ||
    entities.includes("hamper") ||
    entities.includes("bed")
  ) {
    return "room";
  }

  if (hasAny(t, ["table", "desk"])) return "table";
  if (hasAny(t, ["bedroom", "room"])) return "room";

  return "generic";
}

/* ============================
   ACTION SELECTION
============================ */

function chooseAction(
  intent: IntentId,
  motion: string,
  caption: string,
  say: string
): ActionId {
  const t = `${caption} ${say}`.toLowerCase();

  if (motion === "brush_updown") return "brush_updown";
  if (motion === "brush_circles") return "brush_circles";
  if (motion === "rinse") return "rinse";
  if (motion === "spit") return "spit";
  if (motion === "scrub") return "scrub";
  if (motion === "dry") return "dry";
  if (motion === "breathe") return "breathe";
  if (motion === "inout") return "inout";
  if (motion === "put_on") return "put_on";
  if (motion === "check_mirror") return "check_mirror";
  if (motion === "throw_away") return "throw_away";
  if (motion === "put_in_bin") return "put_in_bin";
  if (motion === "point") return "point";
  if (motion === "tap") return "tap";
  if (motion === "reach") return "reach";
  if (motion === "step") return "step";
  if (motion === "wave") return "wave";
  if (motion === "hold") return "hold";
  if (motion === "celebrate") return "celebrate";
  if (motion === "idle") return "idle";
  if (motion === "pulse") return "pulse";

  if (intent === "calm") {
    if (hasAny(t, ["in and out", "in out"])) return "inout";
    return "breathe";
  }

  if (intent === "brush_teeth") {
    if (hasAny(t, ["circle", "small circles"])) return "brush_circles";
    if (hasAny(t, ["rinse"])) return "rinse";
    if (hasAny(t, ["spit"])) return "spit";
    return "brush_updown";
  }

  if (intent === "wash_hands" || intent === "wash_face") {
    if (hasAny(t, ["rinse"])) return "rinse";
    if (hasAny(t, ["dry", "towel"])) return "dry";
    return "scrub";
  }

  if (intent === "hair") {
    if (hasAny(t, ["mirror"])) return "check_mirror";
    return "reach";
  }

  if (intent === "dress") {
    return "put_on";
  }

  if (intent === "throw_away") {
    return "throw_away";
  }

  if (intent === "organize" || intent === "put_away") {
    return "put_in_bin";
  }

  if (intent === "mirror_check") {
    return "check_mirror";
  }

  if (intent === "learn") {
    if (hasAny(t, ["tap", "touch"])) return "tap";
    if (hasAny(t, ["turn page", "open", "reach"])) return "reach";
    return hasAny(t, ["point", "look"]) ? "point" : "hold";
  }

  if (intent === "eat") {
    if (hasAny(t, ["sip", "drink"])) return "hold";
    if (hasAny(t, ["reach", "take"])) return "reach";
    return "hold";
  }

  if (intent === "play") {
    if (hasAny(t, ["step", "go", "move"])) return "step";
    if (hasAny(t, ["wave"])) return "wave";
    return "tap";
  }

  if (intent === "help") {
    if (hasAny(t, ["show", "point", "look"])) return "point";
    if (hasAny(t, ["come", "follow", "go"])) return "wave";
    return "hold";
  }

  return "pulse";
}

/* ============================
   PRIMARY ENTITY
============================ */

function choosePrimaryEntity(
  scene: SceneId,
  action: ActionId,
  entities: EntityId[],
  intent: IntentId
): EntityId {
  if (entities.length === 0) return "none";

  if (intent === "brush_teeth") {
    if (action === "brush_updown" || action === "brush_circles") return "toothbrush";
    if (action === "rinse" || action === "spit") return entities.includes("sink") ? "sink" : "water";
    return entities.includes("toothbrush") ? "toothbrush" : "sink";
  }

  if (intent === "wash_hands") {
    if (action === "scrub") return entities.includes("soap") ? "soap" : "sink";
    if (action === "rinse") return entities.includes("sink") ? "sink" : "water";
    if (action === "dry") return entities.includes("towel") ? "towel" : "soap";
    return entities.includes("soap") ? "soap" : entities[0];
  }

  if (intent === "wash_face") {
    if (action === "scrub" || action === "rinse") return entities.includes("sink") ? "sink" : "water";
    if (action === "dry") return entities.includes("towel") ? "towel" : "sink";
    return entities.includes("mirror") ? "mirror" : entities[0];
  }

  if (intent === "hair") {
    if (entities.includes("hairbrush")) return "hairbrush";
    if (entities.includes("mirror")) return "mirror";
  }

  if (intent === "dress") {
    if (entities.includes("shirt")) return "shirt";
    if (entities.includes("pants")) return "pants";
    if (entities.includes("socks")) return "socks";
    if (entities.includes("shoes")) return "shoes";
    if (entities.includes("backpack")) return "backpack";
  }

  if (intent === "throw_away") {
    if (entities.includes("trash")) return "trash";
    return entities[0];
  }

  if (intent === "organize" || intent === "put_away") {
    if (entities.includes("toy")) return "toy";
    if (entities.includes("book")) return "book";
    if (entities.includes("hamper")) return "hamper";
    return entities[0];
  }

  if (intent === "mirror_check") {
    return entities.includes("mirror") ? "mirror" : entities[0];
  }

  if (intent === "learn") {
    return entities.includes("book") ? "book" : entities[0];
  }

  if (intent === "eat") {
    if (entities.includes("cup")) return "cup";
    if (entities.includes("water")) return "water";
    return entities[0];
  }

  if (intent === "play") {
    if (entities.includes("toy")) return "toy";
    return entities[0];
  }

  if (intent === "help") {
    if (entities.includes("book")) return "book";
    if (entities.includes("toy")) return "toy";
    if (entities.includes("cup")) return "cup";
    if (entities.includes("mirror")) return "mirror";
    return entities[0];
  }

  if (scene === "sink") {
    if (entities.includes("toothbrush")) return "toothbrush";
    if (entities.includes("sink")) return "sink";
    if (entities.includes("water")) return "water";
  }

  if (scene === "hands") {
    if (entities.includes("soap")) return "soap";
    if (entities.includes("towel")) return "towel";
  }

  if (scene === "mirror") {
    if (entities.includes("mirror")) return "mirror";
    if (entities.includes("hairbrush")) return "hairbrush";
  }

  if (scene === "closet") {
    if (entities.includes("shirt")) return "shirt";
    if (entities.includes("pants")) return "pants";
    if (entities.includes("backpack")) return "backpack";
  }

  if (scene === "table") {
    if (entities.includes("book")) return "book";
    if (entities.includes("cup")) return "cup";
    if (entities.includes("water")) return "water";
  }

  if (scene === "room") {
    if (entities.includes("toy")) return "toy";
    if (entities.includes("bed")) return "bed";
    if (entities.includes("trash")) return "trash";
    if (entities.includes("hamper")) return "hamper";
  }

  return entities[0];
}