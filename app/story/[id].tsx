// app/story/[id].tsx
// ✅ FULL FILE
// ✅ Option B child-facing Story World
// ✅ Uses AI story generation for cartoon collections
// ✅ Stronger visual world composition
// ✅ Better supportive flow for kids with special needs
// ✅ Keeps StoryDoc mode + CartoonCollection mode
// ✅ Safe fallback rendering for non-image drawings

import AsyncStorage from "@react-native-async-storage/async-storage";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Image,
  ImageSourcePropType,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Svg, { Path } from "react-native-svg";

import {
  composeSceneAssets,
  type MascotPoseId,
  type StoryBackgroundId,
} from "../../ai/storyAssetRegistry";
import { generateStoryFromScene } from "../../ai/storygen";
import { loadSharedChildProfile } from "../../domain/childProfileSpine";
import type { YimmaChildProfile } from "../../domain/coreSpine";
import { addLog, loadLogsForSkill, type SessionLog } from "../../data/sessionLogs";

type Mood = "calm" | "happy" | "brave" | "curious" | "sleepy";
type Theme = "friendship" | "school" | "feelings" | "bedtime" | "sharing";
type MotionStyle = "gentle" | "bounce" | "drift" | "hero" | "sleepy";

type StoryOutcomeSummary = {
  started: number;
  completed: number;
  replayed: number;
  helpful: number;
};

type StoryDoc = {
  id: string;
  title: string;
  level?: string;
  body: string;
  createdAt?: number;
};

type CartoonPiece = {
  id: string;
  title: string;
  subtitle?: string;
  imageUri?: string;
  prompt?: string;
  raw?: any;
};

type StorySeedPlan = {
  kidName?: string;
  mood: Mood;
  theme: Theme;
  motionStyle?: MotionStyle;
  goal?: string;
  setting?: string;
  title: string;
  intro: string;
  openingLine: string;
  prompt: string;
  scenePlan: Array<{
    title: string;
    text: string;
    motionStyle?: MotionStyle;
  }>;
  updatedAt: number;
};

type CartoonCollection = {
  id: string;
  title: string;
  subtitle?: string;
  createdAt?: number | string;
  pieces: CartoonPiece[];
  storySeedPlan?: StorySeedPlan;
  motionStyle?: MotionStyle;
  raw?: any;
};

type StoryScreenData = {
  mode: "storyDoc" | "cartoonCollection";
  story?: StoryDoc | null;
  collection?: CartoonCollection | null;
};

type RenderStroke = {
  id: string;
  color: string;
  width: number;
  path: Array<[number, number]>;
};

type SceneCompositionView = {
  backgroundSource?: ImageSourcePropType;
  mascotSource?: ImageSourcePropType;
  objectSources: ImageSourcePropType[];
  backgroundLabel: string;
  mascotLabel: string;
  objectLabels: string[];
  inferredSubject: string;
  detectedIntent: string;
  backgroundId: StoryBackgroundId | "custom";
};

type GeneratedSceneWorld = {
  title: string;
  stageTitle: string;
  stageBody: string;
  sceneNarrative: string;
  supportPrompt: string;
  memoryLine: string;
  continuityLine: string;
  motionStyle?: MotionStyle;
  composition: SceneCompositionView;
};

type StoryProfileSummary = {
  favoriteTopic?: string;
  motivator?: string;
  strength?: string;
  calmingSupport?: string;
  communicationMode?: string;
};

const STORY_KEY = "yimma.stories.v1";

const POSSIBLE_COLLECTION_KEYS = [
  "yimma_cartoon_collections",
  "yimma_story_cartoon_collections",
  "yimma_story_collections",
  "story_cartoon_collections",
  "cartoon_collections",
];

const BACKGROUND_SOURCES: Record<StoryBackgroundId, ImageSourcePropType | undefined> = {
  bathroom: require("../../assets/environments/background/background_bathroom.png"),
  bedroom: require("../../assets/environments/background/background_bedroom.png"),
  classroom: require("../../assets/environments/background/background_classroom.png"),
  kitchen: require("../../assets/environments/background/background_kitchen.png"),
  playground: undefined,
  park: undefined,
  living_room: undefined,
  bedtime_room: require("../../assets/environments/background/background_bedroom.png"),
  outdoor_sky: undefined,
  calm_space: undefined,
};

const MASCOT_SOURCES: Record<string, ImageSourcePropType | undefined> = {
  idle: require("../../assets/mascot/poses/mascot_pose_idle.png"),
  wave: require("../../assets/mascot/poses/mascot_pose_wave.png"),
  point_left: require("../../assets/mascot/poses/mascot_pose_point_left.png"),
  point_right: require("../../assets/mascot/poses/mascot_pose_point_right.png"),
  celebrate: require("../../assets/mascot/poses/mascot_pose_celebrate_v4.png"),
  think: require("../../assets/mascot/expressions/mascot_expression_think.png"),
  help: require("../../assets/mascot/poses/mascot_expression_help.png"),
  brush: require("../../assets/mascot/poses/mascot_pose_brush_hair_v1.png"),
  wash: require("../../assets/mascot/poses/mascot_pose_wash_hands.png"),
  breathe: require("../../assets/mascot/poses/mascot_pose_breathe.png"),
  sleep: require("../../assets/mascot/expressions/mascot_expression_relax.png"),
  walk: require("../../assets/mascot/poses/mascot_pose_guide_forward.png"),
  listen: require("../../assets/mascot/poses/mascot_pose_listen.png"),
  brush_teeth: require("../../assets/mascot/poses/mascot_pose_brush_teeth.png"),
  wash_hands: require("../../assets/mascot/poses/mascot_pose_wash_hands.png"),
  happy_jump: require("../../assets/mascot/poses/mascot_expression_happy_jump.png"),
  hug_self: require("../../assets/mascot/poses/mascot_expression_hug_self.png"),
  point: require("../../assets/mascot/poses/mascot_pose_point.png"),
  relax: require("../../assets/mascot/expressions/mascot_expression_relax.png"),
  wait: require("../../assets/mascot/poses/mascot_pose_wait.png"),
  share: require("../../assets/mascot/poses/mascot_pose_share.png"),
  eat_snack: require("../../assets/mascot/poses/mascot_pose_eat_snack.png"),
};

const OBJECT_SOURCES: Record<string, ImageSourcePropType | undefined> = {
  toothbrush: require("../../assets/environments/hygiene/object_toothbrush.png"),
  sink: require("../../assets/environments/bathroom/object_sink.png"),
  bathtub: require("../../assets/environments/bathroom/object_bathtub.png"),
  mirror: require("../../assets/environments/bathroom/object_mirror.png"),
  toilet: require("../../assets/environments/bathroom/object_toilet.png"),
  toothpaste: require("../../assets/environments/hygiene/object_toothpaste.png"),
  towel: require("../../assets/environments/hygiene/object_towel.png"),
  soap: require("../../assets/environments/hygiene/object_soap_dispenser.png"),
  backpack: require("../../assets/environments/school/object_backpack.png"),
  bed: require("../../assets/environments/bedroom/object_bed.png"),
  pillow: require("../../assets/environments/bedroom/object_pillow.png"),
  blanket: require("../../assets/environments/bedroom/object_blanket.png"),
  book: require("../../assets/environments/bedroom/object_book.png"),
  apple: require("../../assets/environments/kitchen/object_apple.png"),
  banana: require("../../assets/environments/kitchen/object_banana.png"),
  bowl: require("../../assets/environments/kitchen/object_bowl.png"),
  plate: require("../../assets/environments/kitchen/object_plate.png"),
  spoon: require("../../assets/environments/kitchen/object_spoon.png"),
  fork: require("../../assets/environments/kitchen/object_fork.png"),
  water_bottle: require("../../assets/environments/kitchen/object_water_bottle.png"),
  notebook: require("../../assets/environments/school/object_notebook.png"),
  pencil: require("../../assets/environments/school/object_pencil.png"),
  crayons: require("../../assets/environments/school/object_crayons.png"),
  ball: require("../../assets/environments/toys/object_toy.png"),
  toy_car: require("../../assets/environments/toys/object_toy_car.png"),
  teddy_bear: require("../../assets/environments/toys/toy_teddy_bear.png"),
  blocks: require("../../assets/environments/toys/toy_blocks.png"),
  calm_star: require("../../assets/environments/calm/object_calm_star.png"),
  headphones: require("../../assets/environments/calm/object_headphones.png"),
  timer: require("../../assets/environments/calm/object_timer.png"),
};

function safeString(value: unknown, fallback = ""): string {
  return typeof value === "string" && value.trim().length > 0
    ? value.trim()
    : fallback;
}

function safeId(value: unknown, fallback: string): string {
  if (typeof value === "string" && value.trim()) return value.trim();
  if (typeof value === "number") return String(value);
  return fallback;
}

function normalizeList(values: unknown): string[] {
  if (!Array.isArray(values)) return [];
  return values
    .map((value) => safeString(value))
    .filter(Boolean);
}

function normalizeMood(value: unknown): Mood | undefined {
  const v = safeString(value).toLowerCase();
  if (
    v === "calm" ||
    v === "happy" ||
    v === "brave" ||
    v === "curious" ||
    v === "sleepy"
  ) {
    return v;
  }
  return undefined;
}

function normalizeTheme(value: unknown): Theme | undefined {
  const v = safeString(value).toLowerCase();
  if (
    v === "friendship" ||
    v === "school" ||
    v === "feelings" ||
    v === "bedtime" ||
    v === "sharing"
  ) {
    return v;
  }
  return undefined;
}

function normalizeMotionStyle(value: unknown): MotionStyle | undefined {
  const v = safeString(value).toLowerCase();
  if (
    v === "gentle" ||
    v === "bounce" ||
    v === "drift" ||
    v === "hero" ||
    v === "sleepy"
  ) {
    return v;
  }
  return undefined;
}

function getMotionLabel(style?: MotionStyle) {
  switch (style) {
    case "bounce":
      return "Bouncy";
    case "drift":
      return "Drifting";
    case "hero":
      return "Hero";
    case "sleepy":
      return "Sleepy";
    case "gentle":
    default:
      return "Gentle";
  }
}

function getMoodLabel(mood?: Mood) {
  if (!mood) return "Mood";
  return mood.charAt(0).toUpperCase() + mood.slice(1);
}

function formatDate(value?: number | string) {
  const ts = Number(value);
  if (!ts) return "";
  try {
    return new Date(ts).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  } catch {
    return "";
  }
}

function humanize(value: string): string {
  return value
    .split(/[\s_-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function lowerHumanize(value: string, fallback: string) {
  const base = safeString(value);
  if (!base) return fallback;
  const readable = humanize(base);
  return readable.charAt(0).toLowerCase() + readable.slice(1);
}

function normalizePiece(raw: any, index: number): CartoonPiece {
  const imageUri =
    safeString(raw?.imageUri) ||
    safeString(raw?.uri) ||
    safeString(raw?.drawingUri) ||
    safeString(raw?.thumbnailUri) ||
    safeString(raw?.previewUri) ||
    safeString(raw?.sourceUri) ||
    undefined;

  const title =
    safeString(raw?.title) ||
    safeString(raw?.label) ||
    safeString(raw?.name) ||
    safeString(raw?.type) ||
    safeString(raw?.category) ||
    `Drawing ${index + 1}`;

  const subtitle =
    safeString(raw?.subtitle) ||
    safeString(raw?.description) ||
    safeString(raw?.storyPrompt) ||
    safeString(raw?.prompt) ||
    undefined;

  return {
    id: safeId(raw?.id, `piece-${index}`),
    title,
    subtitle,
    imageUri,
    prompt: safeString(raw?.prompt) || safeString(raw?.storyPrompt) || undefined,
    raw,
  };
}

function extractRawPieces(rawCollection: any): any[] {
  if (!rawCollection || typeof rawCollection !== "object") return [];

  const directCandidates = [
    rawCollection.pieces,
    rawCollection.items,
    rawCollection.drawings,
    rawCollection.selectedDrawings,
    rawCollection.scenes,
    rawCollection.assets,
    rawCollection.elements,
  ];

  for (const candidate of directCandidates) {
    if (Array.isArray(candidate) && candidate.length > 0) {
      return candidate;
    }
  }

  return [];
}

function normalizeCollection(raw: any): CartoonCollection {
  const rawPieces = extractRawPieces(raw);

  const incomingSeed = raw?.storySeedPlan;
  const storySeedPlan =
    incomingSeed && typeof incomingSeed === "object"
      ? {
          kidName: safeString(incomingSeed.kidName) || undefined,
          mood: normalizeMood(incomingSeed.mood) || "calm",
          theme: normalizeTheme(incomingSeed.theme) || "feelings",
          motionStyle:
            normalizeMotionStyle(incomingSeed.motionStyle) || undefined,
          goal: safeString(incomingSeed.goal) || undefined,
          setting: safeString(incomingSeed.setting) || undefined,
          title: safeString(incomingSeed.title),
          intro: safeString(incomingSeed.intro),
          openingLine: safeString(incomingSeed.openingLine),
          prompt: safeString(incomingSeed.prompt),
          scenePlan: Array.isArray(incomingSeed.scenePlan)
            ? incomingSeed.scenePlan
                .map((item: any, index: number) => ({
                  title: safeString(item?.title) || `Scene ${index + 1}`,
                  text: safeString(item?.text),
                  motionStyle:
                    normalizeMotionStyle(item?.motionStyle) || undefined,
                }))
                .filter((item: { title: string; text: string }) => !!item.text)
            : [],
          updatedAt: Number(incomingSeed.updatedAt) || Date.now(),
        }
      : undefined;

  return {
    id: safeId(raw?.id, "unknown-cartoon"),
    title:
      safeString(raw?.title) ||
      safeString(raw?.name) ||
      safeString(raw?.label) ||
      "My Story",
    subtitle:
      safeString(raw?.subtitle) ||
      safeString(raw?.description) ||
      safeString(raw?.storySeed) ||
      undefined,
    createdAt: raw?.createdAt ?? raw?.updatedAt ?? raw?.timestamp,
    pieces: rawPieces.map((piece, index) => normalizePiece(piece, index)),
    storySeedPlan,
    motionStyle:
      normalizeMotionStyle(raw?.motionStyle) ||
      normalizeMotionStyle(raw?.storySeedPlan?.motionStyle) ||
      normalizeMotionStyle(raw?.pieces?.[0]?.motionStyle),
    raw,
  };
}

function findCollectionById(
  value: any,
  targetId: string
): CartoonCollection | null {
  if (!value) return null;

  const searchInArray = (items: any[]): CartoonCollection | null => {
    const found = items.find((item) => safeId(item?.id, "") === targetId);
    return found ? normalizeCollection(found) : null;
  };

  if (Array.isArray(value)) {
    return searchInArray(value);
  }

  if (typeof value === "object") {
    if (safeId(value?.id, "") === targetId) {
      return normalizeCollection(value);
    }

    for (const entry of Object.values(value)) {
      if (Array.isArray(entry)) {
        const result = searchInArray(entry);
        if (result) return result;
      } else if (
        entry &&
        typeof entry === "object" &&
        safeId((entry as any)?.id, "") === targetId
      ) {
        return normalizeCollection(entry);
      }
    }
  }

  return null;
}

async function loadStoryById(id: string): Promise<StoryDoc | null> {
  try {
    const raw = await AsyncStorage.getItem(STORY_KEY);
    if (!raw) return null;
    const list = JSON.parse(raw) as StoryDoc[];
    const found = list?.find((s) => s.id === id);
    return found ?? null;
  } catch {
    return null;
  }
}

async function loadCollectionById(id: string): Promise<CartoonCollection | null> {
  for (const key of POSSIBLE_COLLECTION_KEYS) {
    try {
      const rawValue = await AsyncStorage.getItem(key);
      if (!rawValue) continue;
      const parsed = JSON.parse(rawValue);
      const match = findCollectionById(parsed, id);
      if (match) return match;
    } catch {
      // keep searching
    }
  }
  return null;
}

async function loadScreenData(id: string): Promise<StoryScreenData | null> {
  const story = await loadStoryById(id);
  if (story) {
    return { mode: "storyDoc", story };
  }

  const collection = await loadCollectionById(id);
  if (collection) {
    return { mode: "cartoonCollection", collection };
  }

  return null;
}

function splitBodyIntoParagraphs(body: string): string[] {
  return body
    .split(/\n{2,}/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function getCollectionMood(collection: CartoonCollection | null): Mood | undefined {
  return (
    collection?.storySeedPlan?.mood ||
    normalizeMood(collection?.raw?.storySeedPlan?.mood)
  );
}

function getCollectionTheme(collection: CartoonCollection | null): Theme | undefined {
  return (
    collection?.storySeedPlan?.theme ||
    normalizeTheme(collection?.raw?.storySeedPlan?.theme)
  );
}

function getCollectionMotion(
  collection: CartoonCollection | null
): MotionStyle | undefined {
  return (
    collection?.storySeedPlan?.motionStyle ||
    collection?.motionStyle ||
    normalizeMotionStyle(collection?.raw?.motionStyle) ||
    normalizeMotionStyle(collection?.raw?.storySeedPlan?.motionStyle)
  );
}

function getStoredStoryProfileSummary(
  collection: CartoonCollection | null
): StoryProfileSummary | null {
  const raw = collection?.raw;
  const summary = raw?.storySafetyProfile?.storyProfileSummary;
  if (!summary || typeof summary !== "object") return null;

  return {
    favoriteTopic: safeString(summary.favoriteTopic) || undefined,
    motivator: safeString(summary.motivator) || undefined,
    strength: safeString(summary.strength) || undefined,
    calmingSupport: safeString(summary.calmingSupport) || undefined,
    communicationMode: safeString(summary.communicationMode) || undefined,
  };
}

function buildLiveStoryProfileSummary(
  profile: YimmaChildProfile | null
): StoryProfileSummary | null {
  if (!profile) return null;

  const favoriteTopics = normalizeList(profile.motivationProfile?.favoriteTopics);
  const motivators = normalizeList(profile.motivationProfile?.motivators);
  const strengths = normalizeList(profile.learningProfile?.strengths);
  const calmingSupports = normalizeList(profile.regulationProfile?.calmingSupports);
  const modes = normalizeList(profile.communicationPreferences?.primaryModes);

  return {
    favoriteTopic: favoriteTopics[0],
    motivator: motivators[0],
    strength: strengths[0],
    calmingSupport: calmingSupports[0],
    communicationMode: modes[0],
  };
}

function formatChoiceLabel(value: string) {
  return safeString(value)
    .split(/[\s_-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function getSceneMotion(
  collection: CartoonCollection | null,
  index: number
): MotionStyle | undefined {
  const explicit =
    collection?.storySeedPlan?.scenePlan?.[index]?.motionStyle ||
    normalizeMotionStyle(collection?.pieces?.[index]?.raw?.motionStyle) ||
    normalizeMotionStyle(collection?.pieces?.[index]?.raw?.animationStyle);

  if (explicit) return explicit;
  return getCollectionMotion(collection);
}

function buildStoryTitle(collection: CartoonCollection): string {
  const seedTitle = safeString(collection.storySeedPlan?.title);
  if (seedTitle) return seedTitle;
  return collection.title || "My Story";
}

function buildCollectionIntro(collection: CartoonCollection): string {
  const seed = collection.storySeedPlan;
  if (seed?.intro) return seed.intro;

  const names = collection.pieces
    .slice(0, 4)
    .map((piece) => piece.title)
    .filter(Boolean);

  if (names.length === 0) {
    return "This story is ready to begin.";
  }

  if (names.length === 1) {
    return `${names[0]} begins the story.`;
  }

  if (names.length === 2) {
    return `${names[0]} and ${names[1]} come together in this story.`;
  }

  const last = names[names.length - 1];
  return `${names.slice(0, -1).join(", ")}, and ${last} all help shape this story.`;
}

function buildStorySummary(collection: CartoonCollection): string {
  const seed = collection.storySeedPlan;
  if (seed?.prompt) return seed.prompt;

  const names = collection.pieces
    .map((piece) => piece.title)
    .filter(Boolean)
    .join(", ");

  if (!names) {
    return "This story world is built from saved drawings.";
  }

  return `This story world is built from ${names}.`;
}

function buildSceneFlowLabel(
  collection: CartoonCollection,
  index: number
): string {
  const total = collection.pieces.length;
  const explicit =
    safeString(collection.pieces[index]?.raw?.sceneRole) ||
    safeString(collection.pieces[index]?.raw?.storyBeat);

  if (explicit) return explicit;
  if (total <= 1) return "Whole story";
  if (index === 0) return "Beginning";
  if (index === total - 1) return "Ending";
  return "Middle";
}

function buildSceneContinuity(
  collection: CartoonCollection,
  index: number
): string {
  const piece = collection.pieces[index];
  const explicit =
    safeString(piece?.raw?.continuityText) ||
    safeString(piece?.raw?.transitionLine) ||
    safeString(piece?.raw?.storyBridge);

  if (explicit) return explicit;

  if (index === 0) {
    return "The story begins here.";
  }

  const previousTitle = safeString(
    collection.pieces[index - 1]?.title,
    "The last scene"
  );
  const currentTitle = safeString(piece?.title, "this scene");

  if (index === collection.pieces.length - 1) {
    return `${previousTitle} gently leads into ${currentTitle}.`;
  }

  return `${previousTitle} flows into ${currentTitle}.`;
}

function inferBackgroundFromSeed(setting: string): StoryBackgroundId | null {
  const value = safeString(setting).toLowerCase();

  if (!value) return null;
  if (value.includes("bath")) return "bathroom";
  if (value.includes("bed")) return "bedroom";
  if (value.includes("class")) return "classroom";
  if (value.includes("school")) return "classroom";
  if (value.includes("kitchen")) return "kitchen";
  if (value.includes("park")) return "park";
  if (value.includes("play")) return "playground";
  if (value.includes("living")) return "living_room";
  if (value.includes("sky")) return "outdoor_sky";
  if (value.includes("calm")) return "calm_space";
  if (value.includes("sleep") || value.includes("bedtime")) return "bedtime_room";

  return null;
}

function pickMascotSource(poseId: string): ImageSourcePropType | undefined {
  return (
    MASCOT_SOURCES[poseId] ||
    MASCOT_SOURCES[poseId.replace("mascot_", "")] ||
    MASCOT_SOURCES.idle
  );
}

function buildSceneComposition(
  collection: CartoonCollection | null,
  piece: CartoonPiece | null
): SceneCompositionView {
  if (!collection || !piece) {
    return {
      backgroundSource: undefined,
      mascotSource: MASCOT_SOURCES.idle,
      objectSources: [],
      backgroundLabel: "",
      mascotLabel: "Idle",
      objectLabels: [],
      inferredSubject: "unknown",
      detectedIntent: "unknown",
      backgroundId: "custom",
    };
  }

  const labels = Array.isArray(piece.raw?.labels)
    ? piece.raw.labels.map((x: any) => String(x))
    : [];

  const composition = composeSceneAssets({
    title: safeString(piece.title),
    subtitle: safeString(piece.subtitle),
    prompt: safeString(piece.prompt),
    description:
      safeString(piece.raw?.description) ||
      safeString(piece.raw?.sceneText) ||
      safeString(piece.raw?.storyLine),
    labels,
  });

  const seedBackground = inferBackgroundFromSeed(
    collection.storySeedPlan?.setting || ""
  );
  const backgroundId = seedBackground || composition.background.id;
  const backgroundSource = BACKGROUND_SOURCES[backgroundId];
  const mascotSource = pickMascotSource(composition.mascotPose.id as MascotPoseId);

  const objectSources = composition.supportingObjects
    .map((object) => OBJECT_SOURCES[object.id])
    .filter(Boolean) as ImageSourcePropType[];

  return {
    backgroundSource,
    mascotSource,
    objectSources: objectSources.slice(0, 3),
    backgroundLabel: seedBackground
      ? safeString(collection.storySeedPlan?.setting) || composition.background.label
      : composition.background.label,
    mascotLabel: composition.mascotPose.label,
    objectLabels: composition.supportingObjects
      .map((object) => object.label)
      .slice(0, 3),
    inferredSubject: safeString(composition.inferredSubject, "unknown"),
    detectedIntent: safeString(composition.detectedIntent, "unknown"),
    backgroundId,
  };
}

function getRenderableStrokes(piece: CartoonPiece | null): RenderStroke[] {
  const raw = piece?.raw;
  if (!raw || typeof raw !== "object") return [];

  if (Array.isArray(raw.strokes) && raw.strokes.length) {
    return raw.strokes
      .filter((s: any) => s && Array.isArray(s.path) && s.path.length)
      .map((s: any, index: number) => ({
        id: String(s?.id || `s_${index}`),
        color: String(s?.color || "#111827"),
        width: Number(s?.width || 8) || 8,
        path: Array.isArray(s?.path) ? s.path : [],
      }));
  }

  if (Array.isArray(raw.miniStrokes) && raw.miniStrokes.length) {
    return raw.miniStrokes
      .filter((s: any) => s && Array.isArray(s.path) && s.path.length)
      .map((s: any, index: number) => ({
        id: `ms_${index}`,
        color: String(s?.color || "#111827"),
        width:
          typeof s?.w === "number" ? Math.max(2, Math.round(6 + s.w * 6)) : 8,
        path: Array.isArray(s?.path) ? s.path : [],
      }));
  }

  return [];
}

function pointsToSvgPath(
  path: Array<[number, number]>,
  width: number,
  height: number
) {
  if (!path.length) return "";

  const pts = path.map(([x, y]) => ({
    x: Math.max(0, Math.min(1, x)) * width,
    y: Math.max(0, Math.min(1, y)) * height,
  }));

  if (pts.length === 1) {
    const p = pts[0];
    return `M ${p.x} ${p.y} L ${p.x + 0.01} ${p.y + 0.01}`;
  }

  let d = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i];
    const n = pts[i + 1];
    const mx = (p.x + n.x) / 2;
    const my = (p.y + n.y) / 2;
    d += ` Q ${p.x} ${p.y} ${mx} ${my}`;
  }

  const last = pts[pts.length - 1];
  d += ` T ${last.x} ${last.y}`;
  return d;
}

function PieceStage({
  piece,
  large,
}: {
  piece: CartoonPiece | null;
  large?: boolean;
}) {
  const strokes = useMemo(() => getRenderableStrokes(piece), [piece]);

  if (!piece) {
    return (
      <View style={large ? styles.stageFallback : styles.thumbFallback}>
        <Text style={large ? styles.stageFallbackEmoji : styles.thumbFallbackEmoji}>
          🎬
        </Text>
      </View>
    );
  }

  if (piece.imageUri) {
    return (
      <Image
        source={{ uri: piece.imageUri }}
        style={large ? styles.stageImage : styles.thumbImage}
        resizeMode="contain"
      />
    );
  }

  if (!strokes.length) {
    return (
      <View style={large ? styles.stageFallback : styles.thumbFallback}>
        <Text style={large ? styles.stageFallbackEmoji : styles.thumbFallbackEmoji}>
          🎨
        </Text>
        {large ? (
          <Text style={styles.stageFallbackText}>Story scene preview</Text>
        ) : null}
      </View>
    );
  }

  const width = large ? 320 : 92;
  const height = large ? 220 : 64;

  return (
    <View style={large ? styles.stageDrawWrap : styles.thumbDrawWrap}>
      <Svg width="100%" height="100%" viewBox={`0 0 ${width} ${height}`}>
        {strokes.map((stroke) => {
          const d = pointsToSvgPath(stroke.path, width, height);
          if (!d) return null;

          const strokeWidth = large
            ? Math.max(2.5, Math.min(10, stroke.width * 0.42))
            : Math.max(1.3, Math.min(5, stroke.width * 0.22));

          return (
            <Path
              key={stroke.id}
              d={d}
              stroke={stroke.color}
              strokeWidth={strokeWidth}
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
          );
        })}
      </Svg>
    </View>
  );
}

function getScenePalette(style?: MotionStyle) {
  switch (style) {
    case "bounce":
      return {
        stageBackground: "#FCE7F3",
        topAccent: "#F9A8D4",
        horizonAccent: "#FBCFE8",
        bottomAccent: "#F5D0FE",
        glow: "rgba(244,114,182,0.18)",
        badgeBorder: "#F9A8D4",
      };
    case "drift":
      return {
        stageBackground: "#DBEAFE",
        topAccent: "#93C5FD",
        horizonAccent: "#BFDBFE",
        bottomAccent: "#C7D2FE",
        glow: "rgba(59,130,246,0.18)",
        badgeBorder: "#93C5FD",
      };
    case "hero":
      return {
        stageBackground: "#FEF3C7",
        topAccent: "#FCD34D",
        horizonAccent: "#FDE68A",
        bottomAccent: "#FCA5A5",
        glow: "rgba(245,158,11,0.18)",
        badgeBorder: "#F59E0B",
      };
    case "sleepy":
      return {
        stageBackground: "#E0E7FF",
        topAccent: "#C7D2FE",
        horizonAccent: "#DDD6FE",
        bottomAccent: "#BFDBFE",
        glow: "rgba(99,102,241,0.15)",
        badgeBorder: "#A5B4FC",
      };
    case "gentle":
    default:
      return {
        stageBackground: "#DCFCE7",
        topAccent: "#BBF7D0",
        horizonAccent: "#DCFCE7",
        bottomAccent: "#BFDBFE",
        glow: "rgba(52,211,153,0.16)",
        badgeBorder: "#86EFAC",
      };
  }
}

function getFallbackBackgroundPalette(
  backgroundId: SceneCompositionView["backgroundId"],
  motion: MotionStyle | undefined
) {
  if (backgroundId === "outdoor_sky") {
    return {
      top: "#BFDBFE",
      middle: "#93C5FD",
      bottom: "#C7D2FE",
      ground: "#86EFAC",
    };
  }

  if (backgroundId === "park" || backgroundId === "playground") {
    return {
      top: "#BBF7D0",
      middle: "#DCFCE7",
      bottom: "#BFDBFE",
      ground: "#86EFAC",
    };
  }

  if (backgroundId === "living_room") {
    return {
      top: "#FDE68A",
      middle: "#FDE68A",
      bottom: "#FED7AA",
      ground: "#FECACA",
    };
  }

  if (backgroundId === "calm_space") {
    return {
      top: "#E0E7FF",
      middle: "#DDD6FE",
      bottom: "#DBEAFE",
      ground: "#C7D2FE",
    };
  }

  const palette = getScenePalette(motion);
  return {
    top: palette.topAccent,
    middle: palette.horizonAccent,
    bottom: palette.bottomAccent,
    ground: palette.bottomAccent,
  };
}

function buildSceneWorldData(
  collection: CartoonCollection,
  piece: CartoonPiece,
  index: number,
  profileSummary?: StoryProfileSummary | null
): GeneratedSceneWorld {
  const total = collection.pieces.length;
  const labels = Array.isArray(piece.raw?.labels)
    ? piece.raw.labels.map((x: any) => String(x))
    : [];

  const generated = generateStoryFromScene({
    title: safeString(piece.title),
    subtitle: safeString(piece.subtitle),
    prompt:
      safeString(piece.prompt) ||
      safeString(collection.storySeedPlan?.prompt) ||
      safeString(collection.storySeedPlan?.title),
    description:
      safeString(piece.raw?.description) ||
      safeString(piece.raw?.sceneText) ||
      safeString(piece.raw?.storyLine) ||
      safeString(collection.storySeedPlan?.scenePlan?.[index]?.text),
    labels,
  });

  const composition = buildSceneComposition(collection, piece);
  const role = buildSceneFlowLabel(collection, index);
  const continuityLine =
    safeString(piece.raw?.continuityText) ||
    safeString(piece.raw?.transitionLine) ||
    safeString(piece.raw?.storyBridge) ||
    buildSceneContinuity(collection, index);

  const stageTitle =
    safeString(collection.storySeedPlan?.scenePlan?.[index]?.title) ||
    generated.title ||
    safeString(piece.title, `Scene ${index + 1}`);

  const settingText = safeString(collection.storySeedPlan?.setting) || composition.backgroundLabel;
  const goalText = safeString(collection.storySeedPlan?.goal);
  const kidName = safeString(collection.storySeedPlan?.kidName, "You");
  const subjectText = lowerHumanize(composition.inferredSubject, lowerHumanize(piece.title, "drawing"));
  const objectText = composition.objectLabels.length
    ? composition.objectLabels.join(", ")
    : "gentle things around the scene";

  let sceneNarrative = generated.full;

  if (index === 0 && safeString(collection.storySeedPlan?.openingLine)) {
    sceneNarrative = `${collection.storySeedPlan?.openingLine} ${generated.full}`.replace(
      /\s+/g,
      " "
    );
  } else if (index === total - 1 && goalText) {
    sceneNarrative =
      `${generated.full} This part helps move the story toward ${goalText}.`.replace(
        /\s+/g,
        " "
      );
  }

  const stageBody =
    safeString(collection.storySeedPlan?.scenePlan?.[index]?.text) ||
    safeString(piece.raw?.sceneCaption) ||
    generated.middle ||
    generated.full;

  let supportPrompt = "";
  if (composition.detectedIntent === "calm_breathe" || getCollectionTheme(collection) === "feelings") {
    supportPrompt = `${kidName}, notice the ${subjectText}. Take a calm breath and stay with the scene.`;
  } else if (getCollectionTheme(collection) === "bedtime" || getCollectionMood(collection) === "sleepy") {
    supportPrompt = `${kidName}, this is a soft story moment. Notice the ${subjectText} and let the scene feel quiet.`;
  } else if (composition.detectedIntent === "routine_learn") {
    supportPrompt = `${kidName}, look closely at the ${subjectText}. What do you notice in this scene?`;
  } else if (composition.detectedIntent === "routine_play") {
    supportPrompt = `${kidName}, the ${subjectText} is part of play. Notice how the world around it feels friendly and safe.`;
  } else {
    supportPrompt = `${kidName}, look at the ${subjectText}. The story world is showing it clearly in ${settingText}.`;
  }

  if (profileSummary?.calmingSupport) {
    supportPrompt = `${supportPrompt} If you need help, remember ${profileSummary.calmingSupport}.`;
  }
  if (profileSummary?.strength) {
    supportPrompt = `${supportPrompt} You can use your ${profileSummary.strength.toLowerCase()} here.`;
  }
  if (profileSummary?.communicationMode === "gesture") {
    supportPrompt = `${supportPrompt} You can point or show what you notice.`;
  } else if (profileSummary?.communicationMode === "drawing") {
    supportPrompt = `${supportPrompt} You can remember this scene with shapes and color in your mind.`;
  }

  let memoryLine = goalText
    ? `This story remembers the ${subjectText}, ${objectText}, and the goal of ${goalText}.`
    : `This story remembers the ${subjectText}, ${objectText}, and the feeling of ${settingText}.`;

  if (profileSummary?.favoriteTopic) {
    memoryLine = `${memoryLine} It stays close to ${profileSummary.favoriteTopic} as a familiar interest.`;
  }
  if (profileSummary?.motivator) {
    memoryLine = `${memoryLine} ${profileSummary.motivator} can be the gentle reward at the end.`;
  }

  return {
    title: role,
    stageTitle,
    stageBody,
    sceneNarrative,
    supportPrompt,
    memoryLine,
    continuityLine,
    motionStyle:
      getSceneMotion(collection, index) || getCollectionMotion(collection),
    composition,
  };
}

function WorldScene({
  piece,
  composition,
  motionStyle,
}: {
  piece: CartoonPiece | null;
  composition: SceneCompositionView;
  motionStyle?: MotionStyle;
}) {
  const strokes = useMemo(() => getRenderableStrokes(piece), [piece]);
  const fallbackPalette = useMemo(
    () => getFallbackBackgroundPalette(composition.backgroundId, motionStyle),
    [composition.backgroundId, motionStyle]
  );

  const hasDrawing = !!piece?.imageUri || strokes.length > 0;

  return (
    <View style={styles.sceneWorld}>
      {composition.backgroundSource ? (
        <Image
          source={composition.backgroundSource}
          style={styles.sceneBackground}
          resizeMode="cover"
        />
      ) : (
        <View style={styles.sceneFallbackBackground}>
          <View style={[styles.fallbackTop, { backgroundColor: fallbackPalette.top }]} />
          <View style={[styles.fallbackMiddle, { backgroundColor: fallbackPalette.middle }]} />
          <View style={[styles.fallbackBottom, { backgroundColor: fallbackPalette.bottom }]} />
          <View style={[styles.fallbackGround, { backgroundColor: fallbackPalette.ground }]} />
        </View>
      )}

      <View style={styles.sceneSoftOverlay} />

      {composition.objectSources[2] ? (
        <Image
          source={composition.objectSources[2]}
          style={[styles.sceneObject, styles.sceneObjectCenterBack]}
          resizeMode="contain"
        />
      ) : null}

      {composition.objectSources[0] ? (
        <Image
          source={composition.objectSources[0]}
          style={[styles.sceneObject, styles.sceneObjectLeft]}
          resizeMode="contain"
        />
      ) : null}

      {composition.objectSources[1] ? (
        <Image
          source={composition.objectSources[1]}
          style={[styles.sceneObject, styles.sceneObjectRight]}
          resizeMode="contain"
        />
      ) : null}

      {composition.mascotSource ? (
        <Image
          source={composition.mascotSource}
          style={styles.mascotImage}
          resizeMode="contain"
        />
      ) : null}

      {piece?.imageUri ? (
        <Image
          source={{ uri: piece.imageUri }}
          style={styles.childDrawingImage}
          resizeMode="contain"
        />
      ) : strokes.length ? (
        <View style={styles.childDrawingWrap}>
          <Svg width="100%" height="100%" viewBox="0 0 300 300">
            {strokes.map((stroke) => {
              const d = pointsToSvgPath(stroke.path, 300, 300);
              if (!d) return null;

              return (
                <Path
                  key={stroke.id}
                  d={d}
                  stroke={stroke.color}
                  strokeWidth={Math.max(2, Math.min(12, stroke.width * 0.45))}
                  fill="none"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              );
            })}
          </Svg>
        </View>
      ) : (
        <Text style={styles.emptyEmoji}>🎨</Text>
      )}
    </View>
  );
}

function isPlaybackReady(collection: CartoonCollection | null) {
  return !!collection?.storySeedPlan && (collection?.pieces.length ?? 0) > 0;
}

function summarizeStoryOutcomeLogs(logs: SessionLog[]): StoryOutcomeSummary {
  return {
    started: logs.filter((log) => log.eventType === "story_started").length,
    completed: logs.filter((log) => log.eventType === "story_completed").length,
    replayed: logs.filter((log) => log.eventType === "story_replayed").length,
    helpful: logs.filter((log) => log.eventType === "story_helpful").length,
  };
}

export default function StoryDetailScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const storyId = useMemo(() => {
    const raw = params?.id;
    if (Array.isArray(raw)) return String(raw[0] ?? "");
    return raw ? String(raw) : "";
  }, [params]);

  const [loading, setLoading] = useState(true);
  const [screenData, setScreenData] = useState<StoryScreenData | null>(null);
  const [childProfile, setChildProfile] = useState<YimmaChildProfile | null>(null);
  const [sceneIndex, setSceneIndex] = useState(0);
  const [storyOutcomeSummary, setStoryOutcomeSummary] = useState<StoryOutcomeSummary>({
    started: 0,
    completed: 0,
    replayed: 0,
    helpful: 0,
  });

  const fadeAnim = useRef(new Animated.Value(1)).current;
  const loggedStartRef = useRef<string | null>(null);

  const loadData = useCallback(async () => {
    if (!storyId) {
      setScreenData(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    const [data, storyLogs, profile] = await Promise.all([
      loadScreenData(storyId),
      loadLogsForSkill(`story:${storyId}`),
      loadSharedChildProfile(),
    ]);
    setScreenData(data);
    setStoryOutcomeSummary(summarizeStoryOutcomeLogs(storyLogs));
    setChildProfile(profile);
    setSceneIndex(0);
    setLoading(false);
  }, [storyId]);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData])
  );

  const runSceneTransition = useCallback(() => {
    fadeAnim.setValue(0.35);
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 260,
      useNativeDriver: true,
    }).start();
  }, [fadeAnim]);

  const currentPiece = useMemo(() => {
    if (screenData?.mode !== "cartoonCollection") return null;
    const pieces = screenData.collection?.pieces ?? [];
    return pieces[sceneIndex] ?? null;
  }, [sceneIndex, screenData]);

  const storyParagraphs = useMemo(() => {
    if (screenData?.mode !== "storyDoc" || !screenData.story?.body) return [];
    return splitBodyIntoParagraphs(screenData.story.body);
  }, [screenData]);

  const collection =
    screenData?.mode === "cartoonCollection"
      ? screenData.collection ?? null
      : null;
  const ready = isPlaybackReady(collection);
  const mood = getCollectionMood(collection);
  const motion = getCollectionMotion(collection);
  const activeStoryProfileSummary = useMemo(
    () => getStoredStoryProfileSummary(collection) || buildLiveStoryProfileSummary(childProfile),
    [collection, childProfile]
  );

  const generatedScene = useMemo(() => {
    if (!collection || !currentPiece) return null;
    return buildSceneWorldData(
      collection,
      currentPiece,
      sceneIndex,
      activeStoryProfileSummary
    );
  }, [collection, currentPiece, sceneIndex, activeStoryProfileSummary]);

  const currentPalette = useMemo(
    () => getScenePalette(generatedScene?.motionStyle || motion),
    [generatedScene?.motionStyle, motion]
  );

  const logStoryOutcome = useCallback(
    async (
      eventType: SessionLog["eventType"],
      outcomeTag?: string
    ) => {
      const activeCollection =
        screenData?.mode === "cartoonCollection" ? screenData.collection : null;
      const activeStoryId =
        activeCollection?.id ||
        (screenData?.mode === "storyDoc" ? screenData.story?.id : null) ||
        storyId;

      if (!activeStoryId || !eventType) return;

      await addLog({
        skillId: `story:${activeStoryId}`,
        title:
          activeCollection?.title ||
          (screenData?.mode === "storyDoc" ? screenData.story?.title : undefined) ||
          "Story",
        eventType,
        storyId: activeStoryId,
        storyCollectionId: activeCollection?.id,
        storyGoal: activeCollection?.storySeedPlan?.goal,
        storyMood: activeCollection?.storySeedPlan?.mood,
        storyTheme: activeCollection?.storySeedPlan?.theme,
        outcomeTag,
      });

      const nextLogs = await loadLogsForSkill(`story:${activeStoryId}`);
      setStoryOutcomeSummary(summarizeStoryOutcomeLogs(nextLogs));
    },
    [screenData, storyId]
  );

  useFocusEffect(
    useCallback(() => {
      const activeStoryId =
        screenData?.mode === "cartoonCollection"
          ? screenData.collection?.id
          : screenData?.mode === "storyDoc"
            ? screenData.story?.id
            : "";

      if (!activeStoryId || loggedStartRef.current === activeStoryId) {
        return;
      }

      loggedStartRef.current = activeStoryId;
      logStoryOutcome("story_started").catch(() => {});
    }, [logStoryOutcome, screenData])
  );

  const goPreviousScene = useCallback(() => {
    if (screenData?.mode !== "cartoonCollection") return;
    const pieces = screenData.collection?.pieces ?? [];
    if (pieces.length === 0) return;
    setSceneIndex((prev) => {
      const next = prev - 1 < 0 ? pieces.length - 1 : prev - 1;
      return next;
    });
    runSceneTransition();
  }, [runSceneTransition, screenData]);

  const goNextScene = useCallback(() => {
    if (screenData?.mode !== "cartoonCollection") return;
    const pieces = screenData.collection?.pieces ?? [];
    if (pieces.length === 0) return;
    setSceneIndex((prev) => {
      const next = prev + 1 >= pieces.length ? 0 : prev + 1;
      return next;
    });
    runSceneTransition();
  }, [runSceneTransition, screenData]);

  const jumpToScene = useCallback(
    (index: number) => {
      if (screenData?.mode !== "cartoonCollection") return;
      const pieces = screenData.collection?.pieces ?? [];
      if (index < 0 || index >= pieces.length) return;
      setSceneIndex(index);
      runSceneTransition();
    },
    [runSceneTransition, screenData]
  );

  const markStoryHelpful = useCallback(() => {
    logStoryOutcome("story_helpful", "helpful").catch(() => {});
  }, [logStoryOutcome]);

  const markStoryCompleted = useCallback(() => {
    logStoryOutcome("story_completed", "completed").catch(() => {});
  }, [logStoryOutcome]);

  const replayStoryPlayer = useCallback(() => {
    logStoryOutcome("story_replayed", "player").catch(() => {});
    if (screenData?.mode === "cartoonCollection") {
      router.push(`/story/library/cartoon/${screenData.collection?.id}`);
    }
  }, [logStoryOutcome, router, screenData]);

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.topBar}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <Text style={styles.backTxt}>Back</Text>
        </Pressable>
        <Pressable
          onPress={() => router.push("/story" as any)}
          style={styles.backBtn}
        >
          <Text style={styles.backTxt}>Stories</Text>
        </Pressable>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator />
          <Text style={styles.muted}>Loading story…</Text>
        </View>
      ) : !screenData ? (
        <View style={styles.center}>
          <Text style={styles.h1}>Story not found</Text>
          <Text style={styles.muted}>
            This story may not be saved yet. Go back to Stories and pick one.
          </Text>
          <Pressable
            onPress={() => router.push("/story" as any)}
            style={styles.primaryBtn}
          >
            <Text style={styles.primaryTxt}>Go to Stories</Text>
          </Pressable>
        </View>
      ) : screenData.mode === "storyDoc" && screenData.story ? (
        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.heroCard}>
            <Text style={styles.eyebrow}>Story Reader</Text>
            <Text style={styles.title}>{screenData.story.title}</Text>

            <View style={styles.metaRow}>
              {!!screenData.story.level && (
                <View style={styles.metaPill}>
                  <Text style={styles.metaPillText}>
                    Level: {screenData.story.level}
                  </Text>
                </View>
              )}

              {!!screenData.story.createdAt && (
                <View style={styles.metaPill}>
                  <Text style={styles.metaPillText}>
                    {formatDate(screenData.story.createdAt)}
                  </Text>
                </View>
              )}
            </View>
          </View>

          <View style={styles.bodyCard}>
            {storyParagraphs.length > 0 ? (
              storyParagraphs.map((paragraph, index) => (
                <Text key={`paragraph-${index}`} style={styles.bodyParagraph}>
                  {paragraph}
                </Text>
              ))
            ) : (
              <Text style={styles.bodyParagraph}>{screenData.story.body}</Text>
            )}
          </View>

          <View style={styles.outcomeCard}>
            <Text style={styles.sectionTitle}>Story outcomes</Text>
            <Text style={styles.summaryLine}>
              Started: {storyOutcomeSummary.started} · Helpful: {storyOutcomeSummary.helpful}
            </Text>
            <Text style={styles.summaryLine}>
              Completed: {storyOutcomeSummary.completed} · Replayed: {storyOutcomeSummary.replayed}
            </Text>
            <View style={styles.outcomeRow}>
              <Pressable style={styles.secondaryBtn} onPress={markStoryHelpful}>
                <Text style={styles.secondaryTxt}>Mark Helpful</Text>
              </Pressable>
              <Pressable style={styles.primaryBtnWide} onPress={markStoryCompleted}>
                <Text style={styles.primaryTxt}>Mark Completed</Text>
              </Pressable>
            </View>
          </View>
        </ScrollView>
      ) : screenData.mode === "cartoonCollection" && screenData.collection ? (
        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.heroCard}>
            <Text style={styles.eyebrow}>Story World</Text>
            <Text style={styles.title}>
              {buildStoryTitle(screenData.collection)}
            </Text>

            {!!screenData.collection.subtitle && (
              <Text style={styles.subtitle}>
                {screenData.collection.subtitle}
              </Text>
            )}

            <Text style={styles.storyIntro}>
              {buildCollectionIntro(screenData.collection)}
            </Text>

            <View style={styles.metaRow}>
              <View style={styles.metaPill}>
                <Text style={styles.metaPillText}>
                  {screenData.collection.pieces.length} scene
                  {screenData.collection.pieces.length === 1 ? "" : "s"}
                </Text>
              </View>

              {motion ? (
                <View style={[styles.metaPill, styles.motionPill]}>
                  <Text style={[styles.metaPillText, styles.motionPillText]}>
                    {getMotionLabel(motion)}
                  </Text>
                </View>
              ) : null}

              {mood ? (
                <View style={[styles.metaPill, styles.moodPill]}>
                  <Text style={[styles.metaPillText, styles.moodPillText]}>
                    {getMoodLabel(mood)}
                  </Text>
                </View>
              ) : null}

              {!!screenData.collection.createdAt && (
                <View style={styles.metaPill}>
                  <Text style={styles.metaPillText}>
                    {formatDate(screenData.collection.createdAt)}
                  </Text>
                </View>
              )}
            </View>

            <View
              style={[
                styles.readyBanner,
                ready ? styles.readyBannerOn : styles.readyBannerOff,
              ]}
            >
              <Text
                style={[
                  styles.readyBannerText,
                  ready ? styles.readyBannerTextOn : styles.readyBannerTextOff,
                ]}
              >
                {ready
                  ? "Ready to play as a full story"
                  : "Finish Story Seed to unlock the full story flow"}
              </Text>
            </View>

            <View style={styles.storyActionsRow}>
              <Pressable
                style={[styles.storyActionBtn, styles.storyActionBtnPrimary]}
                onPress={replayStoryPlayer}
              >
                <Text
                  style={[styles.storyActionText, styles.storyActionTextPrimary]}
                >
                  Play Story
                </Text>
              </Pressable>

              <Pressable
                style={styles.storyActionBtn}
                onPress={() =>
                  router.push(`/story/preview?id=${screenData.collection?.id}`)
                }
              >
                <Text style={styles.storyActionText}>Preview</Text>
              </Pressable>
            </View>
          </View>

          <View style={styles.outcomeCard}>
            <Text style={styles.sectionTitle}>Story outcomes</Text>
            <Text style={styles.summaryLine}>
              Started: {storyOutcomeSummary.started} · Helpful: {storyOutcomeSummary.helpful}
            </Text>
            <Text style={styles.summaryLine}>
              Completed: {storyOutcomeSummary.completed} · Replayed: {storyOutcomeSummary.replayed}
            </Text>
            <View style={styles.outcomeRow}>
              <Pressable style={styles.secondaryBtn} onPress={markStoryHelpful}>
                <Text style={styles.secondaryTxt}>Helpful</Text>
              </Pressable>
              <Pressable style={styles.primaryBtnWide} onPress={markStoryCompleted}>
                <Text style={styles.primaryTxt}>Completed</Text>
              </Pressable>
            </View>
          </View>

          <Animated.View style={[styles.worldCard, { opacity: fadeAnim }]}>
            <View style={[styles.worldOuter, { backgroundColor: currentPalette.stageBackground }]}>
              <View style={[styles.worldSky, { backgroundColor: currentPalette.topAccent }]} />
              <View style={[styles.worldHorizon, { backgroundColor: currentPalette.horizonAccent }]} />
              <View style={[styles.worldGround, { backgroundColor: currentPalette.bottomAccent }]} />
              <View style={[styles.worldGlow, { backgroundColor: currentPalette.glow }]} />

              <WorldScene
                piece={currentPiece}
                composition={
                  generatedScene?.composition || {
                    backgroundSource: undefined,
                    mascotSource: MASCOT_SOURCES.idle,
                    objectSources: [],
                    backgroundLabel: "Soft space",
                    mascotLabel: "Yimma",
                    objectLabels: [],
                    inferredSubject: "unknown",
                    detectedIntent: "unknown",
                    backgroundId: "custom",
                  }
                }
                motionStyle={generatedScene?.motionStyle || motion}
              />

              <View style={styles.worldCaptionWrap}>
                <View style={styles.worldCaption}>
                  <View style={styles.worldCaptionHeader}>
                    <Text style={styles.worldCaptionRole}>
                      {generatedScene?.title || buildSceneFlowLabel(screenData.collection, sceneIndex)}
                    </Text>

                    {(generatedScene?.motionStyle || motion) ? (
                      <View style={[styles.sceneMotionPill, { borderColor: currentPalette.badgeBorder }]}>
                        <Text style={styles.sceneMotionPillText}>
                          {getMotionLabel(generatedScene?.motionStyle || motion)}
                        </Text>
                      </View>
                    ) : null}
                  </View>

                  <Text style={styles.worldCaptionTitle}>
                    {generatedScene?.stageTitle || currentPiece?.title || "Scene"}
                  </Text>

                  <Text style={styles.worldCaptionBody}>
                    {generatedScene?.stageBody || "Your story scene appears here."}
                  </Text>
                </View>
              </View>
            </View>
          </Animated.View>

          <View style={styles.controlsRow}>
            <Pressable style={styles.secondaryBtn} onPress={goPreviousScene}>
              <Text style={styles.secondaryTxt}>Previous</Text>
            </Pressable>

            <Pressable
              style={styles.primaryBtnWide}
              onPress={() =>
                router.push(`/story/library/cartoon/${screenData.collection?.id}`)
              }
            >
              <Text style={styles.primaryTxt}>Open Player</Text>
            </Pressable>

            <Pressable style={styles.secondaryBtn} onPress={goNextScene}>
              <Text style={styles.secondaryTxt}>Next</Text>
            </Pressable>
          </View>

          <View style={styles.supportCard}>
            <Text style={styles.supportLabel}>Supportive prompt</Text>
            <Text style={styles.supportText}>
              {generatedScene?.supportPrompt ||
                "Look closely at this scene and notice what feels calm, clear, and important."}
            </Text>
          </View>

          <View style={styles.continuityCard}>
            <Text style={styles.continuityLabel}>Story flow</Text>
            <Text style={styles.continuityText}>
              {generatedScene?.continuityLine ||
                buildSceneContinuity(screenData.collection, sceneIndex)}
            </Text>
          </View>

          <View style={styles.timelineCard}>
            <Text style={styles.sectionTitle}>Story Sequence</Text>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.timelineScroll}
            >
              {screenData.collection.pieces.map((piece, index) => {
                const active = index === sceneIndex;
                const sceneMotion = getSceneMotion(screenData.collection, index);

                return (
                  <Pressable
                    key={piece.id || `scene-${index}`}
                    onPress={() => jumpToScene(index)}
                    style={[styles.sceneChip, active && styles.sceneChipActive]}
                  >
                    <View style={styles.sceneChipThumbWrap}>
                      <PieceStage piece={piece} />
                    </View>

                    <Text
                      style={[
                        styles.sceneChipNumber,
                        active && styles.sceneChipNumberActive,
                      ]}
                    >
                      {buildSceneFlowLabel(screenData.collection, index)}
                    </Text>

                    <Text
                      style={[
                        styles.sceneChipTitle,
                        active && styles.sceneChipTitleActive,
                      ]}
                      numberOfLines={1}
                    >
                      {piece.title}
                    </Text>

                    {sceneMotion ? (
                      <Text
                        style={[
                          styles.sceneChipMotion,
                          active && styles.sceneChipMotionActive,
                        ]}
                      >
                        {getMotionLabel(sceneMotion)}
                      </Text>
                    ) : null}
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>

          <View style={styles.bodyCard}>
            <Text style={styles.sectionTitle}>What is happening now</Text>
            <Text style={styles.bodyParagraph}>
              {generatedScene?.sceneNarrative ||
                "This story is ready for scene-by-scene playback."}
            </Text>
          </View>

          <View style={styles.bodyCard}>
            <Text style={styles.sectionTitle}>Story memory</Text>
            <Text style={styles.bodyParagraph}>
              {generatedScene?.memoryLine || buildStorySummary(screenData.collection)}
            </Text>
          </View>

          <View style={styles.worldDetailsCard}>
            <Text style={styles.sectionTitle}>Scene understanding</Text>
            <Text style={styles.summaryLine}>
              Subject: {humanize(generatedScene?.composition.inferredSubject || "unknown")}
            </Text>
            <Text style={styles.summaryLine}>
              Background: {generatedScene?.composition.backgroundLabel || "Soft space"}
            </Text>
            <Text style={styles.summaryLine}>
              Mascot: {generatedScene?.composition.mascotLabel || "Yimma"}
            </Text>
            <Text style={styles.summaryLine}>
              Objects: {generatedScene?.composition.objectLabels.length
                ? generatedScene.composition.objectLabels.join(", ")
                : "None"}
            </Text>
            {activeStoryProfileSummary?.strength ? (
              <Text style={styles.summaryLine}>
                Strength support: {activeStoryProfileSummary.strength}
              </Text>
            ) : null}
            {activeStoryProfileSummary?.calmingSupport ? (
              <Text style={styles.summaryLine}>
                Calm support: {activeStoryProfileSummary.calmingSupport}
              </Text>
            ) : null}
            {activeStoryProfileSummary?.motivator ? (
              <Text style={styles.summaryLine}>
                Motivator: {activeStoryProfileSummary.motivator}
              </Text>
            ) : null}
          </View>

          {screenData.collection.storySeedPlan ? (
            <View style={styles.bodyCard}>
              <Text style={styles.sectionTitle}>Story setup</Text>

              {!!screenData.collection.storySeedPlan.openingLine && (
                <Text style={styles.summaryLine}>
                  Opening: {screenData.collection.storySeedPlan.openingLine}
                </Text>
              )}

              {!!screenData.collection.storySeedPlan.goal && (
                <Text style={styles.summaryLine}>
                  Goal: {screenData.collection.storySeedPlan.goal}
                </Text>
              )}

              {!!screenData.collection.storySeedPlan.setting && (
                <Text style={styles.summaryLine}>
                  Setting: {screenData.collection.storySeedPlan.setting}
                </Text>
              )}

              {!!screenData.collection.storySeedPlan.mood && (
                <Text style={styles.summaryLine}>
                  Tone: {formatChoiceLabel(screenData.collection.storySeedPlan.mood)}
                </Text>
              )}

              {!!screenData.collection.storySeedPlan.theme && (
                <Text style={styles.summaryLine}>
                  Theme: {formatChoiceLabel(screenData.collection.storySeedPlan.theme)}
                </Text>
              )}

              {!!screenData.collection.storySeedPlan.motionStyle && (
                <Text style={styles.summaryLine}>
                  Motion: {formatChoiceLabel(screenData.collection.storySeedPlan.motionStyle)}
                </Text>
              )}

              {screenData.collection.raw?.storySafetyProfile?.focus ? (
                <Text style={styles.summaryLine}>
                  Safety focus: {screenData.collection.raw.storySafetyProfile.focus}
                </Text>
              ) : null}

              {screenData.collection.raw?.storySafetyProfile?.note ? (
                <Text style={styles.summaryLine}>
                  Safety note: {screenData.collection.raw.storySafetyProfile.note}
                </Text>
              ) : null}
            </View>
          ) : null}
        </ScrollView>
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F9FAFB",
  },
  topBar: {
    paddingTop: 14,
    paddingHorizontal: 16,
    paddingBottom: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  backBtn: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  backTxt: {
    color: "#111827",
    fontSize: 13,
    fontWeight: "800",
  },
  content: {
    padding: 16,
    paddingBottom: 30,
  },
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 24,
  },
  h1: {
    fontSize: 26,
    fontWeight: "900",
    color: "#111827",
    textAlign: "center",
    marginBottom: 10,
  },
  muted: {
    color: "#6B7280",
    fontSize: 15,
    textAlign: "center",
    lineHeight: 22,
    marginTop: 12,
  },
  heroCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    padding: 18,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    marginBottom: 16,
  },
  eyebrow: {
    color: "#4F46E5",
    fontWeight: "900",
    letterSpacing: 1,
    textTransform: "uppercase",
    fontSize: 12,
    marginBottom: 8,
  },
  title: {
    fontSize: 24,
    fontWeight: "900",
    color: "#111827",
  },
  subtitle: {
    marginTop: 6,
    color: "#6B7280",
    fontWeight: "700",
    lineHeight: 21,
  },
  storyIntro: {
    marginTop: 12,
    color: "#374151",
    fontSize: 15,
    lineHeight: 23,
    fontWeight: "600",
  },
  metaRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 14,
  },
  metaPill: {
    alignSelf: "flex-start",
    backgroundColor: "#EEF2F7",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  metaPillText: {
    fontWeight: "900",
    color: "#111827",
    fontSize: 12,
  },
  motionPill: {
    backgroundColor: "#EEF2FF",
    borderColor: "#C7D2FE",
  },
  motionPillText: {
    color: "#4338CA",
  },
  moodPill: {
    backgroundColor: "#FEF3C7",
    borderColor: "#FCD34D",
  },
  moodPillText: {
    color: "#92400E",
  },
  readyBanner: {
    marginTop: 14,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  readyBannerOn: {
    backgroundColor: "#ECFDF5",
    borderWidth: 1,
    borderColor: "#A7F3D0",
  },
  readyBannerOff: {
    backgroundColor: "#FEF3C7",
    borderWidth: 1,
    borderColor: "#FCD34D",
  },
  readyBannerText: {
    fontSize: 13,
    fontWeight: "900",
  },
  readyBannerTextOn: {
    color: "#065F46",
  },
  readyBannerTextOff: {
    color: "#92400E",
  },
  storyActionsRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 14,
  },
  storyActionBtn: {
    flex: 1,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#D1D5DB",
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  storyActionBtnPrimary: {
    backgroundColor: "#4F46E5",
    borderColor: "#4F46E5",
  },
  storyActionText: {
    fontWeight: "800",
    color: "#111827",
    fontSize: 14,
  },
  storyActionTextPrimary: {
    color: "#FFFFFF",
  },
  worldCard: {
    marginBottom: 14,
  },
  worldOuter: {
    minHeight: 430,
    borderRadius: 28,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#D1D5DB",
    position: "relative",
  },
  worldSky: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: "42%",
  },
  worldHorizon: {
    position: "absolute",
    top: "34%",
    left: 0,
    right: 0,
    height: "28%",
  },
  worldGround: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    height: "30%",
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
  },
  worldGlow: {
    ...StyleSheet.absoluteFillObject,
  },
  sceneWorld: {
    minHeight: 340,
    borderRadius: 24,
    overflow: "hidden",
    position: "relative",
    margin: 14,
  },
  sceneBackground: {
    ...StyleSheet.absoluteFillObject,
    width: "100%",
    height: "100%",
  },
  sceneFallbackBackground: {
    ...StyleSheet.absoluteFillObject,
  },
  fallbackTop: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: "34%",
  },
  fallbackMiddle: {
    position: "absolute",
    top: "28%",
    left: 0,
    right: 0,
    height: "32%",
  },
  fallbackBottom: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    height: "42%",
  },
  fallbackGround: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    height: "26%",
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
  },
  sceneSoftOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(255,255,255,0.08)",
  },
  mascotImage: {
    position: "absolute",
    bottom: 10,
    alignSelf: "center",
    width: 150,
    height: 150,
    zIndex: 4,
  },
  sceneObject: {
    position: "absolute",
    width: 90,
    height: 90,
    zIndex: 3,
    opacity: 0.95,
  },
  sceneObjectLeft: {
    left: 20,
    bottom: 80,
  },
  sceneObjectRight: {
    right: 20,
    bottom: 80,
  },
  sceneObjectCenterBack: {
    top: 80,
    alignSelf: "center",
    width: 80,
    height: 80,
    opacity: 0.9,
  },
  childDrawingImage: {
    position: "absolute",
    bottom: 90,
    alignSelf: "center",
    width: 180,
    height: 180,
    zIndex: 5,
    opacity: 0.98,
  },
  childDrawingWrap: {
    position: "absolute",
    bottom: 90,
    alignSelf: "center",
    width: 180,
    height: 180,
    zIndex: 5,
  },
  emptyEmoji: {
    position: "absolute",
    alignSelf: "center",
    bottom: 120,
    fontSize: 48,
    zIndex: 5,
  },
  worldCaptionWrap: {
    position: "absolute",
    left: 16,
    right: 16,
    bottom: 14,
  },
  worldCaption: {
    backgroundColor: "rgba(255,255,255,0.95)",
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  worldCaptionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    marginBottom: 6,
  },
  worldCaptionRole: {
    color: "#6366F1",
    fontSize: 12,
    fontWeight: "900",
    textTransform: "uppercase",
    letterSpacing: 0.8,
  },
  worldCaptionTitle: {
    color: "#111827",
    fontSize: 18,
    fontWeight: "900",
    marginBottom: 6,
  },
  worldCaptionBody: {
    color: "#374151",
    fontSize: 14,
    lineHeight: 21,
    fontWeight: "700",
  },
  sceneMotionPill: {
    borderWidth: 1,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.96)",
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  sceneMotionPillText: {
    color: "#111827",
    fontSize: 11,
    fontWeight: "900",
  },
  controlsRow: {
    flexDirection: "row",
    gap: 10,
    marginBottom: 12,
  },
  secondaryBtn: {
    flex: 1,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#D1D5DB",
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryTxt: {
    color: "#111827",
    fontWeight: "800",
    fontSize: 14,
  },
  primaryBtn: {
    backgroundColor: "#4F46E5",
    paddingVertical: 14,
    paddingHorizontal: 18,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 18,
  },
  primaryBtnWide: {
    flex: 1.35,
    backgroundColor: "#4F46E5",
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryTxt: {
    color: "#FFFFFF",
    fontWeight: "900",
    fontSize: 14,
  },
  supportCard: {
    backgroundColor: "#EEF2FF",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#C7D2FE",
    padding: 16,
    marginBottom: 12,
  },
  supportLabel: {
    color: "#4338CA",
    fontSize: 12,
    fontWeight: "900",
    textTransform: "uppercase",
    letterSpacing: 0.8,
    marginBottom: 6,
  },
  supportText: {
    color: "#312E81",
    fontSize: 15,
    lineHeight: 22,
    fontWeight: "700",
  },
  outcomeCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    padding: 16,
    marginBottom: 12,
  },
  outcomeRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 10,
  },
  continuityCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    marginBottom: 12,
  },
  continuityLabel: {
    fontSize: 12,
    fontWeight: "900",
    letterSpacing: 0.8,
    textTransform: "uppercase",
    color: "#6366F1",
    marginBottom: 6,
  },
  continuityText: {
    color: "#4B5563",
    fontSize: 14,
    lineHeight: 21,
  },
  timelineCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    paddingVertical: 16,
    marginBottom: 12,
  },
  timelineScroll: {
    paddingHorizontal: 16,
    paddingTop: 4,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "900",
    color: "#111827",
    marginBottom: 10,
    paddingHorizontal: 16,
  },
  sceneChip: {
    width: 140,
    marginRight: 12,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#F9FAFB",
    padding: 10,
  },
  sceneChipActive: {
    backgroundColor: "#EEF2FF",
    borderColor: "#C7D2FE",
  },
  sceneChipThumbWrap: {
    borderRadius: 12,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#FFFFFF",
    marginBottom: 10,
    height: 64,
  },
  sceneChipNumber: {
    fontSize: 11,
    fontWeight: "900",
    color: "#6B7280",
    textTransform: "uppercase",
    letterSpacing: 0.6,
  },
  sceneChipNumberActive: {
    color: "#4338CA",
  },
  sceneChipTitle: {
    marginTop: 6,
    fontSize: 14,
    fontWeight: "800",
    color: "#111827",
  },
  sceneChipTitleActive: {
    color: "#312E81",
  },
  sceneChipMotion: {
    marginTop: 6,
    fontSize: 12,
    fontWeight: "800",
    color: "#6B7280",
  },
  sceneChipMotionActive: {
    color: "#4338CA",
  },
  bodyCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    paddingVertical: 16,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    marginBottom: 12,
  },
  bodyParagraph: {
    fontSize: 15,
    lineHeight: 24,
    color: "#374151",
    paddingHorizontal: 16,
    marginBottom: 10,
  },
  worldDetailsCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    paddingVertical: 16,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    marginBottom: 12,
  },
  summaryLine: {
    color: "#4B5563",
    fontSize: 14,
    lineHeight: 21,
    paddingHorizontal: 16,
    marginBottom: 6,
  },
  stageImage: {
    width: 320,
    height: 220,
  },
  thumbImage: {
    width: "100%",
    height: "100%",
  },
  stageDrawWrap: {
    width: 320,
    height: 220,
    alignItems: "center",
    justifyContent: "center",
  },
  thumbDrawWrap: {
    width: "100%",
    height: "100%",
    alignItems: "center",
    justifyContent: "center",
  },
  stageFallback: {
    width: 320,
    height: 220,
    borderRadius: 20,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
  },
  thumbFallback: {
    width: "100%",
    height: "100%",
    borderRadius: 12,
    backgroundColor: "#F9FAFB",
    alignItems: "center",
    justifyContent: "center",
  },
  stageFallbackEmoji: {
    fontSize: 38,
    marginBottom: 10,
  },
  thumbFallbackEmoji: {
    fontSize: 22,
  },
  stageFallbackText: {
    color: "#6B7280",
    fontWeight: "700",
    fontSize: 14,
    textAlign: "center",
  },
});
