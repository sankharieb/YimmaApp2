// ai/storyAssetRegistry.ts
// ✅ FULL FILE
// ✅ Smarter Story Asset Registry for Yimma
// ✅ Better drawing-to-scene interpretation
// ✅ Better background / mascot / object matching
// ✅ Less random composition
// ✅ Built to support communication-first story scenes
// ✅ FIXED: keeps comprehensive exports + upgrades composeSceneAssets safely
// ✅ NEW: drawingBrain-aware subject / intent / setting override layer
// ✅ NEW: stronger bird / book / moon / star / abstract / person / tree routing
// ✅ NEW: calmer and more predictable supporting object picks
// ✅ FIX: preserves brain suggested setting correctly without collapsing it too early
// ✅ FIX: safer typing for inferred subject / background fallback / uniqueness
// ✅ FIX: cleaner composeSceneAssets merging logic
// ✅ FIX: all asset paths aligned to the real assets folder structure

import { analyzeDrawing } from "./drawingBrain";

export type StoryBackgroundId =
  | "bedroom"
  | "bathroom"
  | "classroom"
  | "kitchen"
  | "playground"
  | "park"
  | "living_room"
  | "bedtime_room"
  | "outdoor_sky"
  | "calm_space";

export type MascotPoseId =
  | "idle"
  | "wave"
  | "point_left"
  | "point_right"
  | "celebrate"
  | "think"
  | "help"
  | "brush"
  | "wash"
  | "breathe"
  | "sleep"
  | "walk"
  | "listen";

export type StoryObjectCategory =
  | "bathroom"
  | "bedroom"
  | "classroom"
  | "kitchen"
  | "cleaning"
  | "calm"
  | "toys"
  | "school"
  | "clothing"
  | "nature"
  | "food"
  | "people"
  | "feelings"
  | "unknown";

export type StoryIntent =
  | "routine_brush"
  | "routine_wash"
  | "routine_sleep"
  | "routine_eat"
  | "routine_learn"
  | "routine_play"
  | "calm_breathe"
  | "feelings_support"
  | "outside_explore"
  | "friendship"
  | "storytelling"
  | "unknown";

export type StoryAssetTag =
  | "bed"
  | "sleep"
  | "night"
  | "bath"
  | "toothbrush"
  | "sink"
  | "shower"
  | "school"
  | "book"
  | "teacher"
  | "class"
  | "kitchen"
  | "food"
  | "eat"
  | "cook"
  | "play"
  | "toy"
  | "friend"
  | "park"
  | "outside"
  | "tree"
  | "calm"
  | "breathe"
  | "hug"
  | "feelings"
  | "sad"
  | "happy"
  | "brave"
  | "wash"
  | "brush"
  | "clean"
  | "pajamas"
  | "morning"
  | "bedtime"
  | "routine"
  | "story"
  | "home"
  | "family"
  | "person"
  | "face"
  | "flower"
  | "heart"
  | "cloud"
  | "sun"
  | "star"
  | "balloon"
  | "butterfly"
  | "rainbow"
  | "waves"
  | "bird";

export type StoryBackgroundAsset = {
  id: StoryBackgroundId;
  label: string;
  path: string;
  tags: string[];
  priority: number;
};

export type MascotPoseAsset = {
  id: MascotPoseId;
  label: string;
  path: string;
  tags: string[];
};

export type StoryObjectAsset = {
  id: string;
  label: string;
  category: StoryObjectCategory;
  path: string;
  tags: string[];
  aliases?: string[];
};

export type SceneAssetSelection = {
  background: StoryBackgroundAsset;
  mascotPose: MascotPoseAsset;
  supportingObjects: StoryObjectAsset[];
  detectedCategories: StoryObjectCategory[];
  matchedTags: string[];
  detectedIntent: StoryIntent;
  inferredSubject: string;
};

type BrainAwareSignals = {
  inferredSubject: string;
  suggestedSetting: string;
  detectedIntent: StoryIntent;
  meaningTags: string[];
  missionRelevance: "direct" | "indirect" | "symbolic" | "none";
};

export const STORY_BACKGROUNDS: StoryBackgroundAsset[] = [
  {
    id: "bedroom",
    label: "Bedroom",
    path: "assets/environments/background/background_bedroom.png",
    tags: ["bed", "sleep", "room", "home", "routine", "morning", "person", "heart"],
    priority: 90,
  },
  {
    id: "bathroom",
    label: "Bathroom",
    path: "assets/environments/background/background_bathroom.png",
    tags: ["bath", "toothbrush", "sink", "wash", "brush", "clean", "shower"],
    priority: 98,
  },
  {
    id: "classroom",
    label: "Classroom",
    path: "assets/environments/background/background_classroom.png",
    tags: ["school", "teacher", "book", "class", "learn", "pencil", "backpack"],
    priority: 96,
  },
  {
    id: "kitchen",
    label: "Kitchen",
    path: "assets/environments/background/background_kitchen.png",
    tags: ["kitchen", "food", "eat", "cook", "home", "apple", "banana", "plate", "spoon"],
    priority: 96,
  },
  {
    id: "playground",
    label: "Playground",
    path: "assets/environments/background/background-school-outside.png",
    tags: ["play", "toy", "friend", "outside", "park", "ball"],
    priority: 88,
  },
  {
    id: "park",
    label: "Park",
    path: "assets/environments/background/background_park.png",
    tags: [
      "park",
      "outside",
      "tree",
      "friend",
      "walk",
      "play",
      "flower",
      "butterfly",
      "rainbow",
      "cloud",
      "sun",
      "balloon",
      "bird",
    ],
    priority: 92,
  },
  {
    id: "living_room",
    label: "Living Room",
    path: "assets/environments/background/background_bedroom.png",
    tags: ["home", "family", "story", "calm", "routine", "friend"],
    priority: 80,
  },
  {
    id: "bedtime_room",
    label: "Bedtime Room",
    path: "assets/environments/background/background_bedroom.png",
    tags: ["bedtime", "sleep", "night", "pajamas", "calm", "star", "moon"],
    priority: 95,
  },
  {
    id: "outdoor_sky",
    label: "Outdoor Sky",
    path: "assets/environments/background/background-school-outside.png",
    tags: ["outside", "sky", "cloud", "float", "dream", "sun", "star", "balloon", "bird"],
    priority: 84,
  },
  {
    id: "calm_space",
    label: "Calm Space",
    path: "assets/environments/background/background_calm_lake_environmen.png",
    tags: ["calm", "breathe", "feelings", "hug", "rest", "heart", "waves"],
    priority: 93,
  },
];

export const MASCOT_POSES: MascotPoseAsset[] = [
  {
    id: "idle",
    label: "Idle",
    path: "assets/mascot/poses/mascot_pose_idle.png",
    tags: ["story", "home", "default"],
  },
  {
    id: "wave",
    label: "Wave",
    path: "assets/mascot/poses/mascot_pose_wave.png",
    tags: ["hello", "friend", "start", "happy"],
  },
  {
    id: "point_left",
    label: "Point Left",
    path: "assets/mascot/poses/mascot_pose_point_left.png",
    tags: ["guide", "show", "learn", "story"],
  },
  {
    id: "point_right",
    label: "Point Right",
    path: "assets/mascot/poses/mascot_pose_point_right.png",
    tags: ["guide", "show", "learn", "story"],
  },
  {
    id: "celebrate",
    label: "Celebrate",
    path: "assets/mascot/poses/mascot_pose_celebrate_v4.png",
    tags: ["happy", "brave", "finish", "success", "rainbow", "star"],
  },
  {
    id: "think",
    label: "Think",
    path: "assets/mascot/expressions/mascot_expression_think.png",
    tags: ["curious", "question", "learn", "cloud", "story", "bird"],
  },
  {
    id: "help",
    label: "Help",
    path: "assets/mascot/poses/mascot_expression_help.png",
    tags: ["support", "guide", "friend", "feelings"],
  },
  {
    id: "brush",
    label: "Brush",
    path: "assets/mascot/poses/mascot_pose_brush_hair_v1.png",
    tags: ["toothbrush", "brush", "bathroom", "clean"],
  },
  {
    id: "wash",
    label: "Wash",
    path: "assets/mascot/poses/mascot_pose_wash_hands.png",
    tags: ["wash", "sink", "bathroom", "clean"],
  },
  {
    id: "breathe",
    label: "Breathe",
    path: "assets/mascot/poses/mascot_pose_breathe.png",
    tags: ["calm", "breathe", "feelings", "rest", "waves", "heart"],
  },
  {
    id: "sleep",
    label: "Sleep",
    path: "assets/mascot/expressions/mascot_expression_relax.png",
    tags: ["sleep", "bedtime", "night", "rest", "star"],
  },
  {
    id: "walk",
    label: "Walk",
    path: "assets/mascot/poses/mascot_pose_guide_forward.png",
    tags: ["outside", "park", "move", "journey", "explore", "bird"],
  },
  {
    id: "listen",
    label: "Listen",
    path: "assets/mascot/poses/mascot_pose_listen.png",
    tags: ["school", "friend", "feelings", "attention", "person"],
  },
];

export const STORY_OBJECTS: StoryObjectAsset[] = [
  {
    id: "toothbrush",
    label: "Toothbrush",
    category: "bathroom",
    path: "assets/environments/hygiene/object_toothbrush.png",
    tags: ["toothbrush", "brush", "bathroom", "clean"],
    aliases: ["teeth brush", "brush teeth"],
  },
  {
    id: "sink",
    label: "Sink",
    category: "bathroom",
    path: "assets/environments/bathroom/object_sink.png",
    tags: ["sink", "bathroom", "wash", "clean"],
  },
  {
    id: "bathtub",
    label: "Bathtub",
    category: "bathroom",
    path: "assets/environments/bathroom/object_bathtub.png",
    tags: ["bath", "bathtub", "bathroom", "wash"],
  },
  {
    id: "mirror",
    label: "Mirror",
    category: "bathroom",
    path: "assets/environments/bathroom/object_mirror.png",
    tags: ["bathroom", "morning", "wash", "person", "face"],
  },
  {
    id: "bed",
    label: "Bed",
    category: "bedroom",
    path: "assets/environments/bedroom/object_bed.png",
    tags: ["bed", "sleep", "bedtime", "night"],
  },
  {
    id: "pillow",
    label: "Pillow",
    category: "bedroom",
    path: "assets/environments/bedroom/object_pillow.png",
    tags: ["bed", "sleep", "bedtime"],
  },
  {
    id: "blanket",
    label: "Blanket",
    category: "bedroom",
    path: "assets/environments/bedroom/object_blanket.png",
    tags: ["sleep", "bedtime", "calm", "rest"],
  },
  {
    id: "book",
    label: "Book",
    category: "classroom",
    path: "assets/environments/bedroom/object_book.png",
    tags: ["book", "school", "learn", "story"],
  },
  {
    id: "pencil",
    label: "Pencil",
    category: "classroom",
    path: "assets/environments/school/object_pencil.png",
    tags: ["school", "draw", "write", "learn"],
  },
  {
    id: "backpack",
    label: "Backpack",
    category: "school",
    path: "assets/environments/school/object_backpack.png",
    tags: ["school", "class", "learn"],
  },
  {
    id: "crayons",
    label: "Crayons",
    category: "classroom",
    path: "assets/environments/school/object_crayons.png",
    tags: ["draw", "school", "color", "create"],
  },
  {
    id: "apple",
    label: "Apple",
    category: "food",
    path: "assets/environments/kitchen/object_apple.png",
    tags: ["food", "eat", "kitchen", "healthy"],
  },
  {
    id: "banana",
    label: "Banana",
    category: "food",
    path: "assets/environments/kitchen/object_banana.png",
    tags: ["food", "eat", "kitchen", "snack"],
  },
  {
    id: "plate",
    label: "Plate",
    category: "kitchen",
    path: "assets/environments/kitchen/object_plate.png",
    tags: ["food", "eat", "kitchen", "meal"],
  },
  {
    id: "spoon",
    label: "Spoon",
    category: "kitchen",
    path: "assets/environments/kitchen/object_spoon.png",
    tags: ["food", "eat", "kitchen"],
  },
  {
    id: "water_bottle",
    label: "Water Bottle",
    category: "kitchen",
    path: "assets/environments/kitchen/object_water_bottle.png",
    tags: ["drink", "water", "kitchen", "healthy"],
  },
  {
    id: "ball",
    label: "Ball",
    category: "toys",
    path: "assets/environments/toys/object_toy.png",
    tags: ["play", "toy", "outside", "friend", "ball"],
  },
  {
    id: "toy_car",
    label: "Toy Car",
    category: "toys",
    path: "assets/environments/toys/object_toy_car.png",
    tags: ["play", "toy", "fun"],
  },
  {
    id: "teddy_bear",
    label: "Teddy Bear",
    category: "toys",
    path: "assets/environments/toys/toy_teddy_bear.png",
    tags: ["toy", "calm", "bedtime", "hug"],
    aliases: ["bear", "stuffed bear"],
  },
  {
    id: "blocks",
    label: "Blocks",
    category: "toys",
    path: "assets/environments/toys/toy_blocks.png",
    tags: ["toy", "play", "build"],
  },
  {
    id: "tree",
    label: "Tree",
    category: "nature",
    path: "assets/environments/nature/nature_tree.png",
    tags: ["tree", "park", "outside", "nature"],
  },
  {
    id: "bird",
    label: "Bird",
    category: "nature",
    path: "assets/environments/nature/nature_bird.png",
    tags: ["bird", "park", "outside", "nature", "sky"],
  },
  {
    id: "flower",
    label: "Flower",
    category: "nature",
    path: "assets/environments/nature/nature_flower.png",
    tags: ["flower", "park", "outside", "nature", "happy"],
  },
  {
    id: "cloud",
    label: "Cloud",
    category: "nature",
    path: "assets/environments/nature/nature_cloud.png",
    tags: ["cloud", "sky", "outside", "nature"],
  },
  {
    id: "sun",
    label: "Sun",
    category: "nature",
    path: "assets/environments/nature/nature_sun.png",
    tags: ["sun", "sky", "outside", "happy", "nature"],
  },
  {
    id: "heart",
    label: "Heart",
    category: "feelings",
    path: "assets/objects/feelings/heart.png",
    tags: ["feelings", "happy", "friend", "love", "heart"],
  },
  {
    id: "calm_star",
    label: "Calm Star",
    category: "calm",
    path: "assets/environments/calm/object_calm_star.png",
    tags: ["calm", "breathe", "rest", "sleep", "star"],
  },
  {
    id: "headphones",
    label: "Headphones",
    category: "calm",
    path: "assets/environments/calm/object_headphones.png",
    tags: ["calm", "quiet", "rest", "feelings"],
  },
  {
    id: "timer",
    label: "Timer",
    category: "calm",
    path: "assets/environments/calm/object_timer.png",
    tags: ["routine", "wait", "calm", "school"],
  },
];

const CATEGORY_KEYWORDS: Record<StoryObjectCategory, string[]> = {
  bathroom: [
    "bath",
    "tooth",
    "toothbrush",
    "sink",
    "wash",
    "brush",
    "shower",
    "mirror",
  ],
  bedroom: ["bed", "sleep", "night", "pillow", "blanket", "bedtime", "pajamas"],
  classroom: [
    "school",
    "book",
    "teacher",
    "class",
    "learn",
    "read",
    "write",
    "pencil",
    "crayons",
  ],
  kitchen: [
    "kitchen",
    "food",
    "eat",
    "cook",
    "meal",
    "plate",
    "spoon",
    "banana",
    "apple",
    "water",
  ],
  cleaning: ["clean", "wash", "wipe", "brush", "soap"],
  calm: ["calm", "breathe", "rest", "quiet", "hug", "heart", "waves"],
  toys: ["toy", "play", "ball", "bear", "fun", "blocks", "car"],
  school: ["school", "class", "backpack", "teacher", "learn", "pencil"],
  clothing: ["shirt", "pants", "shoes", "pajamas", "hat"],
  nature: [
    "tree",
    "park",
    "outside",
    "grass",
    "sky",
    "cloud",
    "flower",
    "sun",
    "rainbow",
    "butterfly",
    "bird",
  ],
  food: ["food", "apple", "banana", "eat", "snack", "meal", "plate"],
  people: ["friend", "mom", "dad", "family", "teacher", "child", "person", "face"],
  feelings: ["happy", "sad", "brave", "feelings", "heart", "emotion", "love"],
  unknown: [],
};

const SUBJECT_TAG_GROUPS: Array<{ subject: string; tags: string[] }> = [
  { subject: "house", tags: ["house", "home", "family"] },
  { subject: "person", tags: ["person", "face", "friend", "family", "child"] },
  { subject: "flower", tags: ["flower", "park", "nature"] },
  { subject: "tree", tags: ["tree", "park", "nature", "outside"] },
  { subject: "bird", tags: ["bird", "sky", "outside", "nature", "park"] },
  { subject: "cloud", tags: ["cloud", "sky", "outside"] },
  { subject: "waves", tags: ["waves", "calm", "water"] },
  { subject: "balloon", tags: ["balloon", "sky", "happy"] },
  { subject: "star", tags: ["star", "night", "bedtime", "sleep"] },
  { subject: "sun", tags: ["sun", "sky", "outside", "happy"] },
  { subject: "heart", tags: ["heart", "feelings", "love", "friend"] },
  { subject: "butterfly", tags: ["butterfly", "park", "flower", "nature"] },
  { subject: "rainbow", tags: ["rainbow", "sky", "happy", "outside"] },
  { subject: "toothbrush", tags: ["toothbrush", "brush", "bathroom"] },
  { subject: "bed", tags: ["bed", "sleep", "bedtime"] },
  { subject: "book", tags: ["book", "school", "story", "learn"] },
  { subject: "apple", tags: ["apple", "food", "eat", "kitchen"] },
  { subject: "ball", tags: ["ball", "play", "toy", "outside"] },
];

const INTENT_RULES: Array<{
  intent: StoryIntent;
  tags: string[];
}> = [
  { intent: "routine_brush", tags: ["toothbrush", "brush", "bath", "sink", "clean"] },
  { intent: "routine_wash", tags: ["wash", "sink", "bath", "clean"] },
  { intent: "routine_sleep", tags: ["bed", "sleep", "night", "bedtime", "pajamas", "star"] },
  { intent: "routine_eat", tags: ["food", "eat", "kitchen", "apple", "banana", "plate", "spoon"] },
  { intent: "routine_learn", tags: ["school", "book", "teacher", "class", "learn", "pencil", "backpack"] },
  { intent: "routine_play", tags: ["play", "toy", "ball", "friend", "park"] },
  { intent: "calm_breathe", tags: ["calm", "breathe", "waves", "quiet", "rest"] },
  { intent: "feelings_support", tags: ["feelings", "heart", "sad", "happy", "hug", "brave"] },
  { intent: "outside_explore", tags: ["outside", "tree", "park", "cloud", "sun", "butterfly", "rainbow", "bird"] },
  { intent: "friendship", tags: ["friend", "happy", "heart", "play", "family"] },
  { intent: "storytelling", tags: ["story", "book", "home"] },
];

function tokenizeText(...values: Array<string | undefined | null>): string[] {
  return values
    .filter(Boolean)
    .join(" ")
    .toLowerCase()
    .replace(/[^a-z0-9\s_/-]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
}

function uniqueByString<T>(items: T[], getKey: (item: T) => string): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const item of items) {
    const key = getKey(item);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

function uniqueStrings(items: string[]): string[] {
  return Array.from(new Set(items.filter(Boolean)));
}

function scoreTokenMatch(tokens: Set<string>, candidates: string[]): number {
  let score = 0;
  for (const candidate of candidates) {
    if (tokens.has(candidate)) score += 1;
  }
  return score;
}

function buildTokenSet(input: {
  title?: string;
  subtitle?: string;
  prompt?: string;
  description?: string;
  labels?: string[];
}): Set<string> {
  return new Set(
    tokenizeText(
      input.title,
      input.subtitle,
      input.prompt,
      input.description,
      ...(input.labels || [])
    )
  );
}

function mapBrainSettingToBackgroundId(setting: string): StoryBackgroundId | null {
  const value = String(setting || "").toLowerCase().trim();

  if (!value) return null;
  if (value === "home" || value === "living_room") return "living_room";
  if (value === "bedroom") return "bedroom";
  if (value === "bathroom") return "bathroom";
  if (value === "classroom") return "classroom";
  if (value === "kitchen") return "kitchen";
  if (value === "park") return "park";
  if (value === "playground") return "playground";
  if (value === "bedtime_room") return "bedtime_room";
  if (value === "outdoor_sky") return "outdoor_sky";
  if (value === "calm_space") return "calm_space";
  return null;
}

function mapBrainIntentToStoryIntent(
  brainMissionRelevance: string,
  subject: string,
  setting: string
): StoryIntent {
  const s = String(subject || "").toLowerCase();
  const bg = String(setting || "").toLowerCase();

  if (s === "toothbrush") return "routine_brush";
  if (s === "book") return "routine_learn";
  if (s === "star" || s === "moon" || bg === "bedtime_room") return "routine_sleep";
  if (s === "apple" || s === "banana") return "routine_eat";
  if (s === "ball" || s === "butterfly" || s === "rainbow") return "routine_play";
  if (s === "heart" || s === "person") return "feelings_support";
  if (
    s === "tree" ||
    s === "flower" ||
    s === "cloud" ||
    s === "sun" ||
    s === "bird"
  ) {
    return "outside_explore";
  }
  if (s === "waves" || bg === "calm_space") return "calm_breathe";
  if (brainMissionRelevance === "direct" || brainMissionRelevance === "indirect") {
    return "storytelling";
  }
  return "unknown";
}

function buildBrainAwareSignals(input: {
  title?: string;
  subtitle?: string;
  prompt?: string;
  description?: string;
  labels?: string[];
}): BrainAwareSignals {
  const heuristicSubject = inferStorySubject(input);
  const heuristicIntent = detectStoryIntent(input);

  const brain = analyzeDrawing({
    title: input.title,
    subtitle: input.subtitle,
    prompt: input.prompt,
    description: input.description,
    labels: input.labels,
    subjectGuess: heuristicSubject !== "unknown" ? heuristicSubject : undefined,
  });

  const inferredSubject =
    brain.subject && brain.subject !== "unknown"
      ? String(brain.subject)
      : heuristicSubject;

  const suggestedSetting = String(brain.suggestedSetting || "").trim();

  const mappedIntent = mapBrainIntentToStoryIntent(
    brain.missionBridge.relevance,
    inferredSubject,
    suggestedSetting
  );

  return {
    inferredSubject: inferredSubject || "unknown",
    suggestedSetting,
    detectedIntent: mappedIntent === "unknown" ? heuristicIntent : mappedIntent,
    meaningTags: Array.isArray(brain.meaningTags) ? brain.meaningTags : [],
    missionRelevance: brain.missionBridge.relevance,
  };
}

function pickBackgroundBySubject(subject: string): StoryBackgroundAsset | null {
  if (subject === "tree" || subject === "flower" || subject === "butterfly" || subject === "rainbow") {
    return STORY_BACKGROUNDS.find((bg) => bg.id === "park") || null;
  }

  if (subject === "bird") {
    return STORY_BACKGROUNDS.find((bg) => bg.id === "park") || null;
  }

  if (subject === "cloud" || subject === "sun" || subject === "balloon") {
    return STORY_BACKGROUNDS.find((bg) => bg.id === "outdoor_sky") || null;
  }

  if (subject === "star" || subject === "moon") {
    return STORY_BACKGROUNDS.find((bg) => bg.id === "bedtime_room") || null;
  }

  if (subject === "heart" || subject === "waves" || subject === "fish") {
    return STORY_BACKGROUNDS.find((bg) => bg.id === "calm_space") || null;
  }

  if (subject === "person") {
    return STORY_BACKGROUNDS.find((bg) => bg.id === "bedroom") || null;
  }

  if (subject === "house") {
    return STORY_BACKGROUNDS.find((bg) => bg.id === "living_room") || null;
  }

  if (subject === "toothbrush") {
    return STORY_BACKGROUNDS.find((bg) => bg.id === "bathroom") || null;
  }

  if (subject === "bed") {
    return STORY_BACKGROUNDS.find((bg) => bg.id === "bedtime_room") || null;
  }

  if (subject === "book") {
    return STORY_BACKGROUNDS.find((bg) => bg.id === "classroom") || null;
  }

  if (subject === "apple" || subject === "banana") {
    return STORY_BACKGROUNDS.find((bg) => bg.id === "kitchen") || null;
  }

  if (subject === "ball") {
    return STORY_BACKGROUNDS.find((bg) => bg.id === "playground") || null;
  }

  return null;
}

function pickMascotBySubject(subject: string): MascotPoseAsset | null {
  if (subject === "tree" || subject === "flower" || subject === "butterfly") {
    return MASCOT_POSES.find((pose) => pose.id === "walk") || null;
  }

  if (subject === "bird") {
    return (
      MASCOT_POSES.find((pose) => pose.id === "walk") ||
      MASCOT_POSES.find((pose) => pose.id === "think") ||
      null
    );
  }

  if (subject === "cloud" || subject === "sun" || subject === "balloon") {
    return MASCOT_POSES.find((pose) => pose.id === "think") || null;
  }

  if (subject === "star" || subject === "moon" || subject === "bed") {
    return MASCOT_POSES.find((pose) => pose.id === "sleep") || null;
  }

  if (subject === "heart" || subject === "waves" || subject === "fish") {
    return MASCOT_POSES.find((pose) => pose.id === "breathe") || null;
  }

  if (subject === "person") {
    return MASCOT_POSES.find((pose) => pose.id === "listen") || null;
  }

  if (subject === "rainbow") {
    return MASCOT_POSES.find((pose) => pose.id === "celebrate") || null;
  }

  if (subject === "toothbrush") {
    return MASCOT_POSES.find((pose) => pose.id === "brush") || null;
  }

  if (subject === "book") {
    return (
      MASCOT_POSES.find((pose) => pose.id === "point_left") ||
      MASCOT_POSES.find((pose) => pose.id === "point_right") ||
      null
    );
  }

  if (subject === "apple" || subject === "banana") {
    return MASCOT_POSES.find((pose) => pose.id === "help") || null;
  }

  if (subject === "ball") {
    return MASCOT_POSES.find((pose) => pose.id === "wave") || null;
  }

  return null;
}

function pickSubjectObjects(subject: string): StoryObjectAsset[] {
  const picks: StoryObjectAsset[] = [];

  const direct = STORY_OBJECTS.find(
    (obj) =>
      obj.id === subject ||
      obj.tags.includes(subject) ||
      (obj.aliases || []).some((alias) => tokenizeText(alias).includes(subject))
  );

  if (direct) {
    picks.push(direct);
  }

  if (subject === "person") {
    const mirror = STORY_OBJECTS.find((obj) => obj.id === "mirror");
    const heart = STORY_OBJECTS.find((obj) => obj.id === "heart");
    if (mirror) picks.push(mirror);
    if (heart) picks.push(heart);
  }

  if (subject === "flower" || subject === "butterfly" || subject === "rainbow" || subject === "tree") {
    const tree = STORY_OBJECTS.find((obj) => obj.id === "tree");
    const flower = STORY_OBJECTS.find((obj) => obj.id === "flower");
    if (tree) picks.push(tree);
    if (flower) picks.push(flower);
  }

  if (subject === "bird") {
    const bird = STORY_OBJECTS.find((obj) => obj.id === "bird");
    const cloud = STORY_OBJECTS.find((obj) => obj.id === "cloud");
    const tree = STORY_OBJECTS.find((obj) => obj.id === "tree");
    if (bird) picks.push(bird);
    if (cloud) picks.push(cloud);
    if (tree) picks.push(tree);
  }

  if (subject === "star" || subject === "moon") {
    const calmStar = STORY_OBJECTS.find((obj) => obj.id === "calm_star");
    if (calmStar) picks.push(calmStar);
  }

  if (subject === "book") {
    const pencil = STORY_OBJECTS.find((obj) => obj.id === "pencil");
    const backpack = STORY_OBJECTS.find((obj) => obj.id === "backpack");
    if (pencil) picks.push(pencil);
    if (backpack) picks.push(backpack);
  }

  if (subject === "cloud" || subject === "sun" || subject === "balloon") {
    const cloud = STORY_OBJECTS.find((obj) => obj.id === "cloud");
    const sun = STORY_OBJECTS.find((obj) => obj.id === "sun");
    if (cloud) picks.push(cloud);
    if (sun) picks.push(sun);
  }

  if (subject === "waves" || subject === "fish") {
    const timer = STORY_OBJECTS.find((obj) => obj.id === "timer");
    if (timer) picks.push(timer);
  }

  return uniqueByString(picks, (item) => item.id);
}

export function detectStoryTags(input: {
  title?: string;
  subtitle?: string;
  prompt?: string;
  description?: string;
  labels?: string[];
}): string[] {
  const tokens = buildTokenSet(input);
  const matched = new Set<string>();

  for (const background of STORY_BACKGROUNDS) {
    for (const tag of background.tags) {
      if (tokens.has(tag)) matched.add(tag);
    }
  }

  for (const pose of MASCOT_POSES) {
    for (const tag of pose.tags) {
      if (tokens.has(tag)) matched.add(tag);
    }
  }

  for (const object of STORY_OBJECTS) {
    for (const tag of object.tags) {
      if (tokens.has(tag)) matched.add(tag);
    }

    if (tokens.has(object.id.toLowerCase())) matched.add(object.id.toLowerCase());

    const labelTokens = tokenizeText(object.label);
    if (labelTokens.every((token) => tokens.has(token))) {
      matched.add(object.id.toLowerCase());
    }

    for (const alias of object.aliases || []) {
      const aliasTokens = tokenizeText(alias);
      if (aliasTokens.every((token) => tokens.has(token))) {
        matched.add(object.id.toLowerCase());
      }
    }
  }

  return Array.from(matched);
}

export function detectStoryCategories(input: {
  title?: string;
  subtitle?: string;
  prompt?: string;
  description?: string;
  labels?: string[];
}): StoryObjectCategory[] {
  const tokens = buildTokenSet(input);
  const found: StoryObjectCategory[] = [];

  (Object.keys(CATEGORY_KEYWORDS) as StoryObjectCategory[]).forEach((category) => {
    if (category === "unknown") return;
    const keywords = CATEGORY_KEYWORDS[category];
    if (keywords.some((keyword) => tokens.has(keyword))) {
      found.push(category);
    }
  });

  return found.length
    ? (uniqueStrings(found) as StoryObjectCategory[])
    : ["unknown"];
}

export function inferStorySubject(input: {
  title?: string;
  subtitle?: string;
  prompt?: string;
  description?: string;
  labels?: string[];
}): string {
  const tokens = buildTokenSet(input);

  let bestSubject = "unknown";
  let bestScore = 0;

  for (const group of SUBJECT_TAG_GROUPS) {
    const score = scoreTokenMatch(tokens, group.tags);
    if (score > bestScore) {
      bestSubject = group.subject;
      bestScore = score;
    }
  }

  return bestSubject;
}

export function detectStoryIntent(input: {
  title?: string;
  subtitle?: string;
  prompt?: string;
  description?: string;
  labels?: string[];
}): StoryIntent {
  const tokens = buildTokenSet(input);

  let bestIntent: StoryIntent = "unknown";
  let bestScore = 0;

  for (const rule of INTENT_RULES) {
    const score = scoreTokenMatch(tokens, rule.tags);
    if (score > bestScore) {
      bestIntent = rule.intent;
      bestScore = score;
    }
  }

  return bestIntent;
}

export function selectBestBackground(input: {
  title?: string;
  subtitle?: string;
  prompt?: string;
  description?: string;
  labels?: string[];
  preferredBackgroundId?: StoryBackgroundId;
}): StoryBackgroundAsset {
  if (input.preferredBackgroundId) {
    const explicit = STORY_BACKGROUNDS.find(
      (bg) => bg.id === input.preferredBackgroundId
    );
    if (explicit) return explicit;
  }

  const brainSignals = buildBrainAwareSignals(input);
  const tokens = buildTokenSet(input);
  const subject = brainSignals.inferredSubject || inferStorySubject(input);
  const intent = brainSignals.detectedIntent || detectStoryIntent(input);
  const brainBackgroundId = mapBrainSettingToBackgroundId(brainSignals.suggestedSetting);

  let best = STORY_BACKGROUNDS[0];
  let bestScore = -1;

  for (const background of STORY_BACKGROUNDS) {
    let score = background.priority * 0.01;

    for (const tag of background.tags) {
      if (tokens.has(tag)) score += 5;
    }

    if (brainBackgroundId && background.id === brainBackgroundId) {
      score += 36;
    }

    if (brainSignals.meaningTags.includes("calm") && background.id === "calm_space") {
      score += 12;
    }

    if (brainSignals.meaningTags.includes("growth") && background.id === "park") {
      score += 10;
    }

    if (intent === "routine_brush" || intent === "routine_wash") {
      if (background.id === "bathroom") score += 30;
    }

    if (intent === "routine_sleep") {
      if (background.id === "bedtime_room") score += 30;
      if (background.id === "bedroom") score += 18;
    }

    if (intent === "routine_learn") {
      if (background.id === "classroom") score += 30;
    }

    if (intent === "routine_eat") {
      if (background.id === "kitchen") score += 30;
    }

    if (intent === "routine_play") {
      if (background.id === "playground") score += 24;
      if (background.id === "park") score += 20;
    }

    if (intent === "calm_breathe" || intent === "feelings_support") {
      if (background.id === "calm_space") score += 26;
      if (background.id === "bedroom") score += 10;
    }

    if (intent === "outside_explore") {
      if (background.id === "park") score += 24;
      if (background.id === "outdoor_sky") score += 20;
    }

    if (subject === "tree" || subject === "flower" || subject === "butterfly" || subject === "rainbow") {
      if (background.id === "park") score += 20;
    }
    if (subject === "bird") {
      if (background.id === "park") score += 24;
      if (background.id === "outdoor_sky") score += 12;
    }
    if (subject === "cloud" || subject === "sun" || subject === "balloon") {
      if (background.id === "outdoor_sky") score += 22;
    }
    if (subject === "star" || subject === "moon") {
      if (background.id === "bedtime_room") score += 22;
      if (background.id === "outdoor_sky") score += 10;
    }
    if (subject === "heart" || subject === "waves" || subject === "fish") {
      if (background.id === "calm_space") score += 18;
      if (background.id === "bedroom") score += 12;
    }
    if (subject === "person") {
      if (background.id === "bedroom") score += 10;
      if (background.id === "living_room") score += 8;
    }
    if (subject === "book") {
      if (background.id === "classroom") score += 20;
      if (background.id === "bedroom") score += 4;
    }

    if (score > bestScore) {
      best = background;
      bestScore = score;
    }
  }

  return best;
}

export function selectBestMascotPose(input: {
  title?: string;
  subtitle?: string;
  prompt?: string;
  description?: string;
  labels?: string[];
  preferredPoseId?: MascotPoseId;
}): MascotPoseAsset {
  if (input.preferredPoseId) {
    const explicit = MASCOT_POSES.find((pose) => pose.id === input.preferredPoseId);
    if (explicit) return explicit;
  }

  const brainSignals = buildBrainAwareSignals(input);
  const tokens = buildTokenSet(input);
  const subject = brainSignals.inferredSubject || inferStorySubject(input);
  const intent = brainSignals.detectedIntent || detectStoryIntent(input);

  let best = MASCOT_POSES[0];
  let bestScore = -1;

  for (const pose of MASCOT_POSES) {
    let score = 0;

    for (const tag of pose.tags) {
      if (tokens.has(tag)) score += 5;
    }

    if (pose.id === "idle") score += 0.5;

    if (intent === "routine_brush" && pose.id === "brush") score += 30;
    if (intent === "routine_wash" && pose.id === "wash") score += 30;
    if (intent === "routine_sleep" && pose.id === "sleep") score += 28;
    if (
      intent === "routine_learn" &&
      (pose.id === "point_left" || pose.id === "point_right" || pose.id === "listen")
    ) {
      score += 24;
    }
    if (
      intent === "routine_play" &&
      (pose.id === "celebrate" || pose.id === "wave" || pose.id === "walk")
    ) {
      score += 18;
    }
    if (intent === "calm_breathe" && pose.id === "breathe") score += 30;
    if (
      intent === "feelings_support" &&
      (pose.id === "help" || pose.id === "listen" || pose.id === "breathe")
    ) {
      score += 22;
    }
    if (intent === "outside_explore" && (pose.id === "walk" || pose.id === "think")) {
      score += 18;
    }
    if (intent === "friendship" && (pose.id === "wave" || pose.id === "help")) {
      score += 18;
    }

    if (subject === "star" || subject === "moon") {
      if (pose.id === "sleep") score += 16;
    }
    if (subject === "cloud" && pose.id === "think") score += 14;
    if (subject === "bird" && (pose.id === "walk" || pose.id === "think")) score += 16;
    if (subject === "rainbow" && pose.id === "celebrate") score += 14;
    if ((subject === "heart" || subject === "waves" || subject === "fish") && (pose.id === "help" || pose.id === "breathe")) {
      score += 14;
    }
    if (subject === "person" && pose.id === "listen") score += 12;
    if (subject === "tree" && (pose.id === "walk" || pose.id === "think")) score += 10;
    if (subject === "book" && (pose.id === "point_left" || pose.id === "point_right" || pose.id === "listen")) {
      score += 14;
    }

    if (brainSignals.meaningTags.includes("calm") && pose.id === "breathe") {
      score += 12;
    }
    if (brainSignals.meaningTags.includes("hope") && pose.id === "celebrate") {
      score += 8;
    }
    if (
      brainSignals.missionRelevance === "direct" &&
      (pose.id === "help" || pose.id === "point_left" || pose.id === "point_right")
    ) {
      score += 8;
    }

    if (score > bestScore) {
      best = pose;
      bestScore = score;
    }
  }

  return best;
}

export function selectSupportingObjects(input: {
  title?: string;
  subtitle?: string;
  prompt?: string;
  description?: string;
  labels?: string[];
  limit?: number;
}): StoryObjectAsset[] {
  const brainSignals = buildBrainAwareSignals(input);
  const tokens = buildTokenSet(input);
  const subject = brainSignals.inferredSubject || inferStorySubject(input);
  const intent = brainSignals.detectedIntent || detectStoryIntent(input);

  const scored = STORY_OBJECTS.map((object) => {
    let score = 0;

    for (const tag of object.tags) {
      if (tokens.has(tag)) score += 5;
    }

    for (const alias of object.aliases || []) {
      const aliasTokens = tokenizeText(alias);
      if (aliasTokens.every((t) => tokens.has(t))) {
        score += 8;
      }
    }

    if (tokens.has(object.id.toLowerCase())) score += 10;
    if (tokens.has(object.label.toLowerCase())) score += 8;

    if (intent === "routine_brush") {
      if (object.id === "toothbrush") score += 24;
      if (object.id === "sink" || object.id === "mirror") score += 16;
    }

    if (intent === "routine_wash") {
      if (object.id === "sink" || object.id === "mirror" || object.id === "bathtub") {
        score += 18;
      }
    }

    if (intent === "routine_sleep") {
      if (
        object.id === "bed" ||
        object.id === "pillow" ||
        object.id === "blanket" ||
        object.id === "calm_star" ||
        object.id === "teddy_bear"
      ) {
        score += 20;
      }
    }

    if (intent === "routine_learn") {
      if (
        object.id === "book" ||
        object.id === "pencil" ||
        object.id === "backpack" ||
        object.id === "crayons"
      ) {
        score += 18;
      }
    }

    if (intent === "routine_eat") {
      if (
        object.id === "apple" ||
        object.id === "banana" ||
        object.id === "plate" ||
        object.id === "spoon" ||
        object.id === "water_bottle"
      ) {
        score += 18;
      }
    }

    if (intent === "routine_play") {
      if (
        object.id === "ball" ||
        object.id === "toy_car" ||
        object.id === "blocks" ||
        object.id === "teddy_bear"
      ) {
        score += 18;
      }
    }

    if (intent === "calm_breathe" || intent === "feelings_support") {
      if (
        object.id === "calm_star" ||
        object.id === "headphones" ||
        object.id === "timer" ||
        object.id === "heart" ||
        object.id === "teddy_bear"
      ) {
        score += 18;
      }
    }

    if (intent === "outside_explore") {
      if (
        object.id === "tree" ||
        object.id === "bird" ||
        object.id === "cloud" ||
        object.id === "sun" ||
        object.id === "flower" ||
        object.id === "ball" ||
        object.id === "heart"
      ) {
        score += 10;
      }
    }

    if (subject === "tree" && object.id === "tree") score += 20;
    if (subject === "bird" && (object.id === "bird" || object.id === "cloud" || object.id === "tree")) score += 20;
    if (subject === "heart" && object.id === "heart") score += 20;
    if ((subject === "star" || subject === "moon") && object.id === "calm_star") score += 18;
    if ((subject === "person" || subject === "face") && (object.id === "mirror" || object.id === "heart")) score += 10;
    if (subject === "book" && (object.id === "book" || object.id === "pencil" || object.id === "backpack")) {
      score += 18;
    }
    if ((subject === "cloud" || subject === "sun" || subject === "balloon") && (object.id === "cloud" || object.id === "sun")) {
      score += 16;
    }
    if ((subject === "waves" || subject === "fish") && (object.id === "timer" || object.id === "headphones" || object.id === "calm_star")) {
      score += 12;
    }

    if (brainSignals.meaningTags.includes("growth") && object.id === "tree") {
      score += 8;
    }
    if (brainSignals.meaningTags.includes("care") && object.id === "heart") {
      score += 8;
    }
    if (brainSignals.meaningTags.includes("learning") && object.id === "book") {
      score += 8;
    }

    return { object, score };
  })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score);

  const limit = Math.max(0, Math.min(6, input.limit ?? 3));
  const picks = scored.slice(0, limit).map((entry) => entry.object);

  return uniqueByString(picks, (item) => item.id);
}

export function composeSceneAssets(input: {
  title?: string;
  subtitle?: string;
  prompt?: string;
  description?: string;
  labels?: string[];
  preferredBackgroundId?: StoryBackgroundId;
  preferredPoseId?: MascotPoseId;
  objectLimit?: number;
}): SceneAssetSelection {
  const matchedTags = detectStoryTags(input);
  const detectedCategories = detectStoryCategories(input);
  const heuristicIntent = detectStoryIntent(input);
  const heuristicSubject = inferStorySubject(input);
  const brainSignals = buildBrainAwareSignals(input);

  const detectedIntent =
    brainSignals.detectedIntent !== "unknown"
      ? brainSignals.detectedIntent
      : heuristicIntent;

  const inferredSubject =
    brainSignals.inferredSubject && brainSignals.inferredSubject !== "unknown"
      ? brainSignals.inferredSubject
      : heuristicSubject !== "unknown"
      ? heuristicSubject
      : "unknown";

  const preferredBackground =
    input.preferredBackgroundId
      ? getBackgroundById(input.preferredBackgroundId)
      : null;

  const brainBackground =
    mapBrainSettingToBackgroundId(brainSignals.suggestedSetting)
      ? getBackgroundById(mapBrainSettingToBackgroundId(brainSignals.suggestedSetting))
      : null;

  const subjectBackground = pickBackgroundBySubject(inferredSubject);

  const background =
    preferredBackground ||
    brainBackground ||
    subjectBackground ||
    selectBestBackground(input) ||
    STORY_BACKGROUNDS[0];

  const preferredMascot =
    input.preferredPoseId
      ? getMascotPoseById(input.preferredPoseId)
      : null;

  const subjectMascot = pickMascotBySubject(inferredSubject);

  const mascotPose =
    preferredMascot ||
    subjectMascot ||
    selectBestMascotPose(input) ||
    MASCOT_POSES[0];

  const subjectObjects = pickSubjectObjects(inferredSubject);
  const supportingPool = selectSupportingObjects({
    ...input,
    limit: Math.max(0, Math.min(6, input.objectLimit ?? 3)),
  });

  const mergedObjects = uniqueByString(
    [...subjectObjects, ...supportingPool],
    (item) => item.id
  );

  const objectLimit = Math.max(0, Math.min(4, input.objectLimit ?? 3));
  const supportingObjects = mergedObjects.slice(0, objectLimit);

  const enrichedTags = uniqueStrings([
    ...matchedTags,
    ...brainSignals.meaningTags,
    inferredSubject,
    detectedIntent,
  ]);

  return {
    background,
    mascotPose,
    supportingObjects,
    detectedCategories,
    matchedTags: enrichedTags,
    detectedIntent,
    inferredSubject,
  };
}

export function getBackgroundById(id?: StoryBackgroundId | null) {
  if (!id) return null;
  return STORY_BACKGROUNDS.find((bg) => bg.id === id) || null;
}

export function getMascotPoseById(id?: MascotPoseId | null) {
  if (!id) return null;
  return MASCOT_POSES.find((pose) => pose.id === id) || null;
}

export function getObjectById(id?: string | null) {
  if (!id) return null;
  return STORY_OBJECTS.find((obj) => obj.id === id) || null;
}

export function buildSceneAssetDebugSummary(selection: SceneAssetSelection): string {
  const objectNames = selection.supportingObjects.map((obj) => obj.label).join(", ");
  const categories = selection.detectedCategories.join(", ");
  const tags = selection.matchedTags.join(", ");

  return [
    `subject=${selection.inferredSubject || "unknown"}`,
    `intent=${selection.detectedIntent}`,
    `background=${selection.background.id}`,
    `mascot=${selection.mascotPose.id}`,
    `objects=${objectNames || "none"}`,
    `categories=${categories || "unknown"}`,
    `tags=${tags || "none"}`,
  ].join(" | ");
}
