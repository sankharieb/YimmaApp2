// app/story/library/cartoon/[id].tsx
// ✅ FULL FILE
// ✅ Keeps current working asset paths
// ✅ Improves final story world composition
// ✅ Better fallback backgrounds when exact asset is unavailable
// ✅ Better narration priority using seed + preview-generated story lines
// ✅ Keeps playback soft, simple, and autism-friendly
// ✅ NEW: drawing-centered visual composition
// ✅ NEW: safer subject-aware narration
// ✅ NEW: drawingBrain injected into playback layer
// ✅ NEW: smarter background + meaning + mission bridge during story play
// ✅ NEW: end-of-story child feedback prompt
// ✅ NEW: Option B motion layer — drawing hero entrance, mascot entrance, object reveal timing, soft stage rhythm
// ✅ FIX: removes duplicate helper definition
// ✅ FIX: stronger fallback narration when subject is weak
// ✅ FIX: scene-specific world now wins over generic collection-level world when stronger
// ✅ FIX: weak generic scene text is ignored in favor of drawing-aware narration
// ✅ NEW: feedback loop wired to recommender
// ✅ FIX: removes unsupported delay prop from Animated.spring config
// ✅ FIX: real uploaded backgrounds now mapped for park / outdoor_sky / calm_space / playground / living_room

import AsyncStorage from "@react-native-async-storage/async-storage";
import { useFocusEffect } from "@react-navigation/native";
import { useLocalSearchParams, useRouter } from "expo-router";
import * as Speech from "expo-speech";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Easing,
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

import { analyzeDrawing } from "../../../../ai/drawingBrain";
import { logDislike, logLike } from "../../../../ai/recommender";
import {
  composeSceneAssets,
  type MascotPoseId,
  type StoryBackgroundId,
} from "../../../../ai/storyAssetRegistry";

type Mood = "calm" | "happy" | "brave" | "curious" | "sleepy";
type Theme = "friendship" | "school" | "feelings" | "bedtime" | "sharing";
type MotionStyle = "gentle" | "bounce" | "drift" | "hero" | "sleepy";

type DrawingEssenceProfile = {
  layout: "top" | "center" | "bottom";
  silhouette: "tall" | "wide" | "balanced";
  energy: "gentle" | "active";
  complexity: "simple" | "detailed";
  strokeCount: number;
};

type StorySceneCompletion = {
  elements: string[];
  worldTag?: string;
  feelingLine?: string;
  storyLine?: string;
};

type StoryWorldFamily =
  | "sky_world"
  | "nature_world"
  | "home_world"
  | "character_world"
  | "feeling_world"
  | "imagination_world";

type StorySeedPlan = {
  kidName?: string;
  mood: Mood;
  theme: Theme;
  motionStyle?: MotionStyle;
  subjectLabel?: string;
  recognizedSubjects?: string[];
  goal?: string;
  setting?: string;
  title?: string;
  intro?: string;
  openingLine?: string;
  prompt?: string;
  drawingEssence?: DrawingEssenceProfile;
  sceneCompletion?: StorySceneCompletion;
  scenePlan?: Array<{
    title?: string;
    text?: string;
    motionStyle?: MotionStyle;
  }>;
  updatedAt?: number;
};

type CartoonPiece = {
  id: string;
  title: string;
  subtitle?: string;
  prompt?: string;
  imageUri?: string;
  raw?: any;
};

type CartoonCollection = {
  id: string;
  title: string;
  subtitle?: string;
  createdAt?: number | string;
  storySeedPlan?: StorySeedPlan;
  pieces: CartoonPiece[];
  raw?: any;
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
  worldFamily: StoryWorldFamily;
  backgroundLabel: string;
  mascotLabel: string;
  objectLabels: string[];
  backgroundId: StoryBackgroundId | "custom";
  interpretedSubject: string;
  interpretedMeaningTags: string[];
  interpretedSetting: string;
  missionBridgeExplanation: string;
  missionBridgeRelevance: "direct" | "indirect" | "symbolic" | "none";
  funFacts: string[];
};

type FeedbackChoice = "like" | "change" | "different" | null;

const POSSIBLE_COLLECTION_KEYS = [
  "yimma_cartoon_collections",
  "yimma_story_cartoon_collections",
  "yimma_story_collections",
  "story_cartoon_collections",
  "cartoon_collections",
];

const AUTO_PLAY_DELAY_MS = 3400;
const SPEECH_RATE = 0.92;

/* ---------- STATIC ASSET MAPS ---------- */

const BACKGROUND_SOURCES: Record<StoryBackgroundId, ImageSourcePropType | undefined> = {
  bathroom: require("../../../../assets/environments/background/background_bathroom.png"),
  bedroom: require("../../../../assets/environments/background/background_bedroom.png"),
  classroom: require("../../../../assets/environments/background/background_classroom.png"),
  kitchen: require("../../../../assets/environments/background/background_kitchen.png"),
  playground: require("../../../../assets/environments/background/background-school-outside.png"),
  park: require("../../../../assets/environments/background/background_park.png"),
  living_room: require("../../../../assets/environments/background/background_bedroom.png"),
  bedtime_room: require("../../../../assets/environments/background/background_bedroom.png"),
  outdoor_sky: require("../../../../assets/environments/background/background-school-outside.png"),
  calm_space: require("../../../../assets/environments/background/background_calm_lake_environmen.png"),
};

const MASCOT_SOURCES: Record<string, ImageSourcePropType | undefined> = {
  idle: require("../../../../assets/mascot/poses/mascot_pose_idle.png"),
  wave: require("../../../../assets/mascot/poses/mascot_pose_wave.png"),
  point_left: require("../../../../assets/mascot/poses/mascot_pose_point_left.png"),
  point_right: require("../../../../assets/mascot/poses/mascot_pose_point_right.png"),
  celebrate: require("../../../../assets/mascot/poses/mascot_pose_celebrate_v4.png"),
  think: require("../../../../assets/mascot/expressions/mascot_expression_think.png"),
  help: require("../../../../assets/mascot/poses/mascot_expression_help.png"),
  brush: require("../../../../assets/mascot/poses/mascot_pose_brush_hair_v1.png"),
  wash: require("../../../../assets/mascot/poses/mascot_pose_wash_hands.png"),
  breathe: require("../../../../assets/mascot/poses/mascot_pose_breathe.png"),
  sleep: require("../../../../assets/mascot/expressions/mascot_expression_relax.png"),
  walk: require("../../../../assets/mascot/poses/mascot_pose_guide_forward.png"),
  listen: require("../../../../assets/mascot/poses/mascot_pose_listen.png"),

  brush_teeth: require("../../../../assets/mascot/poses/mascot_pose_brush_teeth.png"),
  wash_hands: require("../../../../assets/mascot/poses/mascot_pose_wash_hands.png"),
  happy_jump: require("../../../../assets/mascot/poses/mascot_expression_happy_jump.png"),
  hug_self: require("../../../../assets/mascot/poses/mascot_expression_hug_self.png"),
  point: require("../../../../assets/mascot/poses/mascot_pose_point.png"),
  relax: require("../../../../assets/mascot/expressions/mascot_expression_relax.png"),
  wait: require("../../../../assets/mascot/poses/mascot_pose_wait.png"),
  share: require("../../../../assets/mascot/poses/mascot_pose_share.png"),
  eat_snack: require("../../../../assets/mascot/poses/mascot_pose_eat_snack.png"),
  guide_forward: require("../../../../assets/mascot/poses/mascot_pose_guide_forward.png"),
};

const OBJECT_SOURCES: Record<string, ImageSourcePropType | undefined> = {
  toothbrush: require("../../../../assets/environments/hygiene/object_toothbrush.png"),
  sink: require("../../../../assets/environments/bathroom/object_sink.png"),
  bathtub: require("../../../../assets/environments/bathroom/object_bathtub.png"),
  mirror: require("../../../../assets/environments/bathroom/object_mirror.png"),
  toilet: require("../../../../assets/environments/bathroom/object_toilet.png"),
  toothpaste: require("../../../../assets/environments/hygiene/object_toothpaste.png"),
  towel: require("../../../../assets/environments/hygiene/object_towel.png"),
  soap: require("../../../../assets/environments/hygiene/object_soap_dispenser.png"),
  backpack: require("../../../../assets/environments/school/object_backpack.png"),
  bed: require("../../../../assets/environments/bedroom/object_bed.png"),
  pillow: require("../../../../assets/environments/bedroom/object_pillow.png"),
  blanket: require("../../../../assets/environments/bedroom/object_blanket.png"),
  book: require("../../../../assets/environments/bedroom/object_book.png"),
  apple: require("../../../../assets/environments/kitchen/object_apple.png"),
  banana: require("../../../../assets/environments/kitchen/object_banana.png"),
  bowl: require("../../../../assets/environments/kitchen/object_bowl.png"),
  plate: require("../../../../assets/environments/kitchen/object_plate.png"),
  spoon: require("../../../../assets/environments/kitchen/object_spoon.png"),
  fork: require("../../../../assets/environments/kitchen/object_fork.png"),
  water_bottle: require("../../../../assets/environments/kitchen/object_water_bottle.png"),
  notebook: require("../../../../assets/environments/school/object_notebook.png"),
  pencil: require("../../../../assets/environments/school/object_pencil.png"),
  crayons: require("../../../../assets/environments/school/object_crayons.png"),
  ball: require("../../../../assets/environments/toys/object_toy.png"),
  toy_car: require("../../../../assets/environments/toys/object_toy_car.png"),
  teddy_bear: require("../../../../assets/environments/toys/toy_teddy_bear.png"),
  blocks: require("../../../../assets/environments/toys/toy_blocks.png"),
  calm_star: require("../../../../assets/environments/calm/object_calm_star.png"),
  headphones: require("../../../../assets/environments/calm/object_headphones.png"),
  timer: require("../../../../assets/environments/calm/object_timer.png"),
};

/* ---------- HELPERS ---------- */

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

function uniqueStrings(values: Array<string | undefined | null>): string[] {
  return Array.from(
    new Set(
      values
        .map((value) => safeString(value))
        .filter(Boolean)
    )
  );
}

function normalizeMood(value: unknown): Mood | undefined {
  const v = safeString(value).toLowerCase();
  if (v === "calm" || v === "happy" || v === "brave" || v === "curious" || v === "sleepy") {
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
  if (v === "gentle" || v === "bounce" || v === "drift" || v === "hero" || v === "sleepy") {
    return v;
  }
  return undefined;
}

function normalizeDrawingEssence(raw: any): DrawingEssenceProfile | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const layout = safeString(raw.layout).toLowerCase();
  const silhouette = safeString(raw.silhouette).toLowerCase();
  const energy = safeString(raw.energy).toLowerCase();
  const complexity = safeString(raw.complexity).toLowerCase();
  if (
    (layout === "top" || layout === "center" || layout === "bottom") &&
    (silhouette === "tall" || silhouette === "wide" || silhouette === "balanced") &&
    (energy === "gentle" || energy === "active") &&
    (complexity === "simple" || complexity === "detailed")
  ) {
    return {
      layout: layout as DrawingEssenceProfile["layout"],
      silhouette: silhouette as DrawingEssenceProfile["silhouette"],
      energy: energy as DrawingEssenceProfile["energy"],
      complexity: complexity as DrawingEssenceProfile["complexity"],
      strokeCount: Number(raw.strokeCount) || 0,
    };
  }
  return undefined;
}

function normalizeSceneCompletion(raw: any): StorySceneCompletion | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const elements = Array.isArray(raw.elements)
    ? (Array.from(
        new Set(
          raw.elements
            .map((item: any) => safeString(item).toLowerCase())
            .filter(Boolean)
        )
      ).slice(0, 6) as string[])
    : [];
  if (!elements.length && !safeString(raw.worldTag) && !safeString(raw.storyLine)) {
    return undefined;
  }
  return {
    elements,
    worldTag: safeString(raw.worldTag) || undefined,
    feelingLine: safeString(raw.feelingLine) || undefined,
    storyLine: safeString(raw.storyLine) || undefined,
  };
}

function normalizeStorySeedPlan(raw: any): StorySeedPlan | undefined {
  if (!raw || typeof raw !== "object") return undefined;

  return {
    kidName: safeString(raw.kidName) || undefined,
    mood: normalizeMood(raw.mood) || "calm",
    theme: normalizeTheme(raw.theme) || "feelings",
    motionStyle: normalizeMotionStyle(raw.motionStyle) || "gentle",
    subjectLabel: safeString(raw.subjectLabel) || undefined,
    recognizedSubjects: Array.isArray(raw.recognizedSubjects)
      ? (Array.from(
          new Set(
            raw.recognizedSubjects
              .map((item: any) => safeString(item).toLowerCase())
              .filter(Boolean)
          )
        ).slice(0, 6) as string[])
      : [],
    goal: safeString(raw.goal) || undefined,
    setting: safeString(raw.setting) || undefined,
    title: safeString(raw.title) || undefined,
    intro: safeString(raw.intro) || undefined,
    openingLine: safeString(raw.openingLine) || undefined,
    prompt: safeString(raw.prompt) || undefined,
    drawingEssence: normalizeDrawingEssence(raw.drawingEssence),
    sceneCompletion: normalizeSceneCompletion(raw.sceneCompletion),
    scenePlan: Array.isArray(raw.scenePlan)
      ? raw.scenePlan.map((item: any) => ({
          title: safeString(item?.title) || undefined,
          text: safeString(item?.text) || undefined,
          motionStyle: normalizeMotionStyle(item?.motionStyle) || "gentle",
        }))
      : [],
    updatedAt: Number(raw.updatedAt) || undefined,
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

function normalizePiece(raw: any, index: number): CartoonPiece {
  return {
    id: safeId(raw?.id, `piece-${index}`),
    title:
      safeString(raw?.title) ||
      safeString(raw?.label) ||
      safeString(raw?.name) ||
      safeString(raw?.type) ||
      `Drawing ${index + 1}`,
    subtitle:
      safeString(raw?.subtitle) ||
      safeString(raw?.description) ||
      safeString(raw?.sceneText) ||
      undefined,
    prompt:
      safeString(raw?.prompt) ||
      safeString(raw?.storyPrompt) ||
      safeString(raw?.storyLine) ||
      undefined,
    imageUri:
      safeString(raw?.imageUri) ||
      safeString(raw?.uri) ||
      safeString(raw?.drawingUri) ||
      safeString(raw?.thumbnailUri) ||
      safeString(raw?.previewUri) ||
      safeString(raw?.sourceUri) ||
      undefined,
    raw,
  };
}

function normalizeCollection(raw: any): CartoonCollection {
  const rawPieces = extractRawPieces(raw);

  return {
    id: safeId(raw?.id, "unknown-cartoon"),
    title:
      safeString(raw?.title) ||
      safeString(raw?.name) ||
      safeString(raw?.label) ||
      "My Cartoon",
    subtitle:
      safeString(raw?.subtitle) ||
      safeString(raw?.description) ||
      safeString(raw?.storySeed) ||
      undefined,
    createdAt: raw?.createdAt ?? raw?.updatedAt ?? raw?.timestamp,
    storySeedPlan: normalizeStorySeedPlan(raw?.storySeedPlan),
    pieces: rawPieces.map((piece, index) => normalizePiece(piece, index)),
    raw,
  };
}

function findCollectionById(value: any, targetId: string): CartoonCollection | null {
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

async function loadCollectionFromStorage(targetId: string): Promise<CartoonCollection | null> {
  for (const key of POSSIBLE_COLLECTION_KEYS) {
    try {
      const rawValue = await AsyncStorage.getItem(key);
      if (!rawValue) continue;

      const parsed = JSON.parse(rawValue);
      const match = findCollectionById(parsed, targetId);
      if (match) return match;
    } catch {
      // continue
    }
  }
  return null;
}

function getSceneMotionStyle(
  piece: CartoonPiece | null,
  fallback?: MotionStyle,
  seedPlan?: StorySeedPlan
): MotionStyle {
  const explicit =
    normalizeMotionStyle(piece?.raw?.motionStyle) ||
    normalizeMotionStyle(piece?.raw?.animationStyle);

  if (explicit) return explicit;

  const text = [
    piece?.title,
    piece?.subtitle,
    piece?.prompt,
    piece?.raw?.motionStyle,
    piece?.raw?.animationStyle,
    piece?.raw?.mood,
    piece?.raw?.tone,
    piece?.raw?.energy,
    piece?.raw?.description,
    piece?.raw?.label,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  if (
    text.includes("sleep") ||
    text.includes("dream") ||
    text.includes("night") ||
    text.includes("calm")
  ) {
    return "sleepy";
  }
  if (
    text.includes("hero") ||
    text.includes("brave") ||
    text.includes("victory") ||
    text.includes("strong")
  ) {
    return "hero";
  }
  if (
    text.includes("jump") ||
    text.includes("bounce") ||
    text.includes("fun") ||
    text.includes("happy") ||
    text.includes("play")
  ) {
    return "bounce";
  }
  if (
    text.includes("sky") ||
    text.includes("float") ||
    text.includes("wind") ||
    text.includes("drift") ||
    text.includes("cloud")
  ) {
    return "drift";
  }

  return resolveMotionFromSeed(seedPlan, fallback);
}

function inferStoryWorldFamily(seedPlan?: StorySeedPlan): StoryWorldFamily {
  const subject = safeString(seedPlan?.subjectLabel).toLowerCase();
  const essence = seedPlan?.drawingEssence;
  if (subject === "cloud" || subject === "sun" || subject === "star" || subject === "rainbow") {
    return "sky_world";
  }
  if (subject === "tree" || subject === "flower" || subject === "butterfly") {
    return "nature_world";
  }
  if (subject === "house") return "home_world";
  if (subject === "person") return "character_world";
  if (subject === "heart") return "feeling_world";
  if (essence?.layout === "top" || essence?.silhouette === "wide") return "sky_world";
  if (essence?.layout === "bottom" || essence?.silhouette === "tall") return "nature_world";
  if (essence?.complexity === "detailed") return "character_world";
  if (essence?.energy === "active") return "feeling_world";
  return "imagination_world";
}

function isDrawingOriginCollection(
  collection: CartoonCollection | null,
  piece: CartoonPiece | null
) {
  return (
    safeString(collection?.raw?.source).toLowerCase() === "drawing" ||
    safeString(piece?.raw?.source).toLowerCase() === "drawing" ||
    safeString(piece?.raw?.type).toLowerCase() === "drawing" ||
    Boolean(collection?.storySeedPlan?.subjectLabel) ||
    Boolean(collection?.storySeedPlan?.drawingEssence)
  );
}

function drawingFirstBackgroundIdForSubject(
  subject: string,
  worldFamily: StoryWorldFamily
): StoryBackgroundId | "custom" {
  const clean = safeString(subject).toLowerCase();
  if (clean === "rainbow" || clean === "cloud" || clean === "sun" || worldFamily === "sky_world") {
    return "outdoor_sky";
  }
  if (clean === "tree" || clean === "flower" || clean === "butterfly" || worldFamily === "nature_world") {
    return "park";
  }
  if (clean === "house" || worldFamily === "home_world") {
    return "living_room";
  }
  return "custom";
}

function resolveMotionFromSeed(seedPlan?: StorySeedPlan, fallback?: MotionStyle): MotionStyle {
  const explicit = normalizeMotionStyle(seedPlan?.motionStyle);
  if (explicit) return explicit;
  const essence = seedPlan?.drawingEssence;
  const worldFamily = inferStoryWorldFamily(seedPlan);
  if (essence?.energy === "active") return "bounce";
  if (worldFamily === "sky_world") return "drift";
  if (worldFamily === "home_world" || essence?.complexity === "detailed") return "gentle";
  if (worldFamily === "nature_world" && essence?.silhouette === "tall") return "hero";
  return fallback || "gentle";
}

function getMotionLabel(style: MotionStyle): string {
  switch (style) {
    case "bounce":
      return "Bouncy";
    case "drift":
      return "Floating";
    case "hero":
      return "Big moment";
    case "sleepy":
      return "Sleepy";
    case "gentle":
    default:
      return "Gentle";
  }
}

function getScenePalette(style: MotionStyle) {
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
  motion: MotionStyle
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

  return {
    top: getScenePalette(motion).topAccent,
    middle: getScenePalette(motion).horizonAccent,
    bottom: getScenePalette(motion).bottomAccent,
    ground: getScenePalette(motion).bottomAccent,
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
        width: typeof s?.w === "number" ? Math.max(3, 6 + s.w * 4) : 8,
        path: Array.isArray(s?.path) ? s.path : [],
      }));
  }

  if (Array.isArray(raw.path) && raw.path.length) {
    return [
      {
        id: "single_path",
        color: String(raw?.color || "#111827"),
        width: Number(raw?.width || 8) || 8,
        path: raw.path,
      },
    ];
  }

  return [];
}

function pointsToSvgPath(path: Array<[number, number]>, width: number, height: number) {
  if (!path.length) return "";

  const normalized = path.map(([x, y]) => {
    const nx = x > 1 ? x / 300 : x;
    const ny = y > 1 ? y / 300 : y;
    return {
      x: Math.max(0, Math.min(1, nx)) * width,
      y: Math.max(0, Math.min(1, ny)) * height,
    };
  });

  if (normalized.length === 1) {
    const p = normalized[0];
    return `M ${p.x} ${p.y} L ${p.x + 0.01} ${p.y + 0.01}`;
  }

  let d = `M ${normalized[0].x} ${normalized[0].y}`;
  for (let i = 1; i < normalized.length - 1; i++) {
    const p = normalized[i];
    const n = normalized[i + 1];
    const mx = (p.x + n.x) / 2;
    const my = (p.y + n.y) / 2;
    d += `Q ${p.x} ${p.y} ${mx} ${my} `;
  }

  const last = normalized[normalized.length - 1];
  d += `T ${last.x} ${last.y}`;
  return d;
}

function getPieceSubject(piece: CartoonPiece | null): string {
  if (!piece) return "";

  const raw = piece.raw ?? {};

  const direct =
    safeString(raw?.subjectLabel) ||
    safeString(raw?.subjectGuess) ||
    safeString(raw?.sceneSubject) ||
    safeString(raw?.primarySubject) ||
    safeString(raw?.label) ||
    safeString(raw?.type);

  if (!direct) {
    return safeString(piece.title).toLowerCase();
  }

  const normalized = direct
    .replace(/^drawing:\s*/i, "")
    .replace(/^the\s+/i, "")
    .trim()
    .toLowerCase();

  if (!normalized) {
    return safeString(piece.title).toLowerCase();
  }

  if (normalized === "face") return "person";
  return normalized;
}

function humanizeSubject(value: string): string {
  const clean = safeString(value)
    .replace(/^drawing:\s*/i, "")
    .replace(/^the\s+/i, "")
    .trim();

  if (!clean || clean.toLowerCase() === "unknown") return "Drawing";

  return clean
    .split(/[\s_-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(" ");
}

function buildSceneTitle(piece: CartoonPiece | null, index: number) {
  return safeString(piece?.title, `Scene ${index + 1}`);
}

function buildSceneBeat(piece: CartoonPiece | null, index: number, total: number): string {
  const explicit =
    safeString(piece?.raw?.sceneRole) ||
    safeString(piece?.raw?.storyBeat) ||
    safeString(piece?.raw?.storyArc);

  if (explicit) return explicit;
  if (total <= 1) return "Whole story";
  if (index === 0) return "Beginning";
  if (index === total - 1) return "Ending";
  return "Middle";
}

function buildCollectionSubtitle(collection: CartoonCollection | null): string {
  if (!collection) return "";
  return (
    safeString(collection.storySeedPlan?.intro) ||
    safeString(collection.storySeedPlan?.openingLine) ||
    safeString(collection.subtitle) ||
    ""
  );
}

function buildDrawingFirstCollectionSubtitle(collection: CartoonCollection | null): string {
  if (!collection) return "";

  const subject =
    safeString(collection.storySeedPlan?.subjectLabel) ||
    humanizeSubject(collection.storySeedPlan?.recognizedSubjects?.[0]) ||
    "Drawing";
  const completion = collection.storySeedPlan?.sceneCompletion;
  const feeling = safeString(completion?.feelingLine);
  const storyLine = safeString(completion?.storyLine);

  if (storyLine) return storyLine;
  if (feeling) return `${subject} stays at the center. ${feeling}`;
  return `${subject} grows into a fuller story world from the child's own drawing.`;
}

function pickMascotSource(poseId: string): ImageSourcePropType | undefined {
  return (
    MASCOT_SOURCES[poseId] ||
    MASCOT_SOURCES[poseId.replace("mascot_", "")] ||
    MASCOT_SOURCES.idle
  );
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

function inferBackgroundFromSubject(subject: string): StoryBackgroundId | null {
  const value = safeString(subject).toLowerCase();

  if (!value) return null;
  if (
    value.includes("tooth") ||
    value.includes("brush") ||
    value.includes("soap") ||
    value.includes("sink") ||
    value.includes("bath")
  ) {
    return "bathroom";
  }
  if (
    value.includes("bed") ||
    value.includes("pillow") ||
    value.includes("blanket") ||
    value.includes("heart") ||
    value.includes("person")
  ) {
    return "bedroom";
  }
  if (
    value.includes("book") ||
    value.includes("pencil") ||
    value.includes("crayon") ||
    value.includes("notebook") ||
    value.includes("backpack")
  ) {
    return "classroom";
  }
  if (
    value.includes("apple") ||
    value.includes("banana") ||
    value.includes("bowl") ||
    value.includes("plate") ||
    value.includes("spoon") ||
    value.includes("fork") ||
    value.includes("water")
  ) {
    return "kitchen";
  }
  if (
    value.includes("tree") ||
    value.includes("flower") ||
    value.includes("butterfly") ||
    value.includes("rainbow") ||
    value.includes("mountain")
  ) {
    return "park";
  }
  if (
    value.includes("cloud") ||
    value.includes("sun") ||
    value.includes("balloon") ||
    value.includes("star") ||
    value.includes("bird")
  ) {
    return "outdoor_sky";
  }
  if (value.includes("moon")) {
    return "bedtime_room";
  }
  return null;
}

function prettifyWorldLabel(
  backgroundId: SceneCompositionView["backgroundId"],
  fallbackLabel: string
): string {
  switch (backgroundId) {
    case "bathroom":
      return "Bathroom";
    case "bedroom":
      return "Bedroom";
    case "classroom":
      return "Classroom";
    case "kitchen":
      return "Kitchen";
    case "park":
      return "Park";
    case "playground":
      return "Playground";
    case "living_room":
      return "Living room";
    case "bedtime_room":
      return "Bedtime room";
    case "outdoor_sky":
      return "Open sky";
    case "calm_space":
      return "Calm space";
    default:
      return safeString(fallbackLabel, "Story world");
  }
}

function isWeakNarration(text: string): boolean {
  const value = safeString(text).toLowerCase();
  if (!value) return true;

  const weakPhrases = [
    "special drawing",
    "child drawing",
    "calm space",
    "story keeps moving",
    "part of the journey",
    "becomes part of the journey",
    "becomes part of the story",
    "a new part of the story is ready",
    "ready for story playback",
    "whole story",
  ];

  return weakPhrases.some((phrase) => value.includes(phrase));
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
      worldFamily: "imagination_world",
      backgroundLabel: "",
      mascotLabel: "Idle",
      objectLabels: [],
      backgroundId: "custom",
      interpretedSubject: "",
      interpretedMeaningTags: [],
      interpretedSetting: "",
      missionBridgeExplanation: "",
      missionBridgeRelevance: "none",
      funFacts: [],
    };
  }

  const labels = Array.isArray(piece.raw?.labels)
    ? piece.raw.labels.map((x: any) => String(x))
    : [];
  const drawingOrigin = isDrawingOriginCollection(collection, piece);
  const renderableStrokes = getRenderableStrokes(piece);

  const brain = analyzeDrawing({
    title: safeString(piece.title),
    subtitle: safeString(piece.subtitle),
    prompt: safeString(piece.prompt),
    labels,
    subjectLabel: safeString(piece.raw?.subjectLabel) || undefined,
    subjectGuess: safeString(piece.raw?.subjectGuess) || undefined,
    rawType: safeString(piece.raw?.type) || undefined,
    rawCategory: safeString(piece.raw?.category) || undefined,
    description:
      safeString(piece.raw?.description) ||
      safeString(piece.raw?.sceneText) ||
      safeString(piece.raw?.storyLine) ||
      undefined,
    recognizedSubjects: Array.isArray(piece.raw?.recognizedSubjects)
      ? piece.raw.recognizedSubjects
      : collection.storySeedPlan?.recognizedSubjects,
    subjectConfidence:
      typeof piece.raw?.subjectConfidence === "number"
        ? piece.raw.subjectConfidence
        : undefined,
    subjectLocked: piece.raw?.subjectLocked === true,
    strokes: renderableStrokes.map((stroke) => ({
      path: stroke.path,
      color: stroke.color,
    })),
    strokesCount: Array.isArray(piece.raw?.strokes)
      ? piece.raw.strokes.length
      : Array.isArray(piece.raw?.miniStrokes)
      ? piece.raw.miniStrokes.length
      : undefined,
    hasImage: Boolean(piece.imageUri),
    missionTitle: safeString(collection.storySeedPlan?.title) || undefined,
    missionGoal: safeString(collection.storySeedPlan?.goal) || undefined,
  });

  const composition = composeSceneAssets({
    title: safeString(piece.title),
    subtitle: safeString(piece.subtitle),
    prompt: safeString(piece.prompt),
    description:
      safeString(piece.raw?.description) ||
      safeString(piece.raw?.sceneText) ||
      safeString(piece.raw?.storyLine),
    labels: uniqueStrings([
      ...labels,
      brain.subject,
      ...brain.meaningTags,
      safeString(collection.storySeedPlan?.goal),
    ]),
  });

  const pieceRawBackground = inferBackgroundFromSeed(
    safeString(piece.raw?.setting) ||
      safeString(piece.raw?.interpretedSetting) ||
      safeString(piece.raw?.dominantPreviewSetting)
  );
  const explicitSeedBackground = inferBackgroundFromSeed(collection.storySeedPlan?.setting || "");
  const subjectBackground = inferBackgroundFromSubject(getPieceSubject(piece));
  const brainBackground = inferBackgroundFromSeed(brain.suggestedSetting);

  const backgroundId =
    pieceRawBackground ||
    brainBackground ||
    subjectBackground ||
    explicitSeedBackground ||
    composition.background.id;

  const backgroundSource = BACKGROUND_SOURCES[backgroundId];
  const worldFamily = inferStoryWorldFamily(collection.storySeedPlan);
  const completionElements = Array.isArray(collection.storySeedPlan?.sceneCompletion?.elements)
    ? collection.storySeedPlan?.sceneCompletion?.elements || []
    : [];

  if (drawingOrigin) {
    const subject =
      safeString(collection.storySeedPlan?.subjectLabel) ||
      safeString(piece.raw?.subjectLabel) ||
      safeString(piece.raw?.subjectGuess) ||
      safeString(brain.subject) ||
      "drawing";
    const drawingBackgroundId = drawingFirstBackgroundIdForSubject(subject, worldFamily);
    const drawingBackgroundLabel =
      safeString(collection.storySeedPlan?.sceneCompletion?.worldTag)
        .replace(/_/g, " ")
        .replace(/\b\w/g, (m) => m.toUpperCase()) ||
      prettifyWorldLabel(drawingBackgroundId, safeString(collection.storySeedPlan?.setting) || "Story world");

    return {
      backgroundSource: undefined,
      mascotSource: undefined,
      objectSources: [],
      worldFamily,
      backgroundLabel: drawingBackgroundLabel,
      mascotLabel: "",
      objectLabels: completionElements.map((item) => humanizeSubject(item)).slice(0, 3),
      backgroundId: drawingBackgroundId === "custom" ? "custom" : drawingBackgroundId,
      interpretedSubject: humanizeSubject(subject),
      interpretedMeaningTags: uniqueStrings([
        ...((collection.storySeedPlan?.recognizedSubjects || []).map((item) => humanizeSubject(item))),
        ...brain.meaningTags,
      ]).slice(0, 3),
      interpretedSetting:
        safeString(collection.storySeedPlan?.setting) ||
        safeString(collection.storySeedPlan?.sceneCompletion?.worldTag).replace(/_/g, " ") ||
        brain.suggestedSetting,
      missionBridgeExplanation:
        safeString(collection.storySeedPlan?.sceneCompletion?.storyLine) ||
        safeString(collection.storySeedPlan?.openingLine) ||
        "",
      missionBridgeRelevance: "symbolic",
      funFacts: [],
    };
  }

  const mascotPoseOverride: string | undefined =
    brain.subject === "book"
      ? "point"
      : brain.subject === "tree" || brain.subject === "flower"
      ? "think"
      : brain.subject === "moon" || brain.subject === "star"
      ? "relax"
      : brain.subject === "heart" || brain.subject === "person"
      ? "help"
      : brain.subject === "sun" || brain.subject === "rainbow"
      ? "celebrate"
      : brain.missionBridge.relevance === "direct"
      ? "guide_forward"
      : undefined;

  const mascotSource = pickMascotSource(
    mascotPoseOverride || (composition.mascotPose.id as MascotPoseId)
  );

  const objectSources = composition.supportingObjects
    .map((object) => OBJECT_SOURCES[object.id])
    .filter(Boolean) as ImageSourcePropType[];
  const objectLabels = uniqueStrings([
    ...composition.supportingObjects.map((object) => object.label),
    ...completionElements.map((item) => humanizeSubject(item)),
    ...(brain.subject === "tree" ? ["Leaves"] : []),
    ...(brain.subject === "book" ? ["Learning tools"] : []),
    ...(brain.subject === "heart" ? ["Care"] : []),
  ]).slice(0, 3);

  return {
    backgroundSource,
    mascotSource,
    objectSources: objectSources.slice(0, 2),
    worldFamily,
    backgroundLabel: prettifyWorldLabel(
      backgroundId,
      safeString(piece.raw?.setting) ||
        safeString(collection.storySeedPlan?.setting) ||
        brain.suggestedSetting ||
        composition.background.label
    ),
    mascotLabel: mascotPoseOverride
      ? safeString(mascotPoseOverride, "Yimma")
      : composition.mascotPose.label,
    objectLabels,
    backgroundId,
    interpretedSubject: brain.displayName,
    interpretedMeaningTags: brain.meaningTags,
    interpretedSetting: brain.suggestedSetting,
    missionBridgeExplanation: brain.missionBridge.explanation,
    missionBridgeRelevance: brain.missionBridge.relevance,
    funFacts: brain.facts.map((fact) => fact.label).slice(0, 2),
  };
}

function buildSceneNarration(
  collection: CartoonCollection | null,
  piece: CartoonPiece | null,
  index: number,
  total: number,
  composed: SceneCompositionView
): string {
  if (!piece) return "A new part of the story is ready.";

  if (isDrawingOriginCollection(collection, piece)) {
    const subject =
      safeString(collection?.storySeedPlan?.subjectLabel) ||
      safeString(composed.interpretedSubject) ||
      humanizeSubject(getPieceSubject(piece)) ||
      "Drawing";
    const completion = collection?.storySeedPlan?.sceneCompletion;
    const storyLine = safeString(collection?.storySeedPlan?.scenePlan?.[index]?.text) || safeString(completion?.storyLine);
    const feelingLine = safeString(completion?.feelingLine);
    const world = safeString(composed.backgroundLabel).toLowerCase() || "a gentle world";
    const elements = composed.objectLabels.slice(0, 3);

    if (storyLine && !isWeakNarration(storyLine)) {
      return storyLine.replace(/\s+/g, " ").trim();
    }

    if (total <= 1) {
      return [
        `${subject} comes alive in ${world}.`,
        elements.length ? `${elements.join(", ")} help the story world grow around it.` : "",
        feelingLine,
      ]
        .filter(Boolean)
        .join(" ")
        .replace(/\s+/g, " ")
        .trim();
    }

    if (index === 0) {
      return [
        `${subject} appears first and begins the story.`,
        elements[0] ? `${elements[0]} joins the world next.` : "",
        feelingLine,
      ]
        .filter(Boolean)
        .join(" ")
        .replace(/\s+/g, " ")
        .trim();
    }

    if (index === total - 1) {
      return [
        `${subject} finishes in a fuller world.`,
        elements.length ? `${elements.join(", ")} now belong with it.` : "",
        feelingLine,
      ]
        .filter(Boolean)
        .join(" ")
        .replace(/\s+/g, " ")
        .trim();
    }

    return [
      `${subject} stays at the center while the world keeps growing.`,
      elements.length ? `${elements.join(", ")} help the next part arrive.` : "",
      feelingLine,
    ]
      .filter(Boolean)
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();
  }

  const seedSceneText = safeString(collection?.storySeedPlan?.scenePlan?.[index]?.text);
  if (seedSceneText && !isWeakNarration(seedSceneText)) return seedSceneText;

  const raw = piece.raw ?? {};

  const explicitCandidates = [
    safeString(raw?.storyLine),
    safeString(raw?.sceneText),
    safeString(raw?.sceneCaption),
    safeString(raw?.caption),
    safeString(piece.subtitle),
  ];

  const explicitStrong = explicitCandidates.find(
    (candidate) => candidate && !isWeakNarration(candidate)
  );
  if (explicitStrong) {
    return explicitStrong.replace(/\s+/g, " ").trim();
  }

  const subject =
    safeString(composed.interpretedSubject) ||
    safeString(raw?.interpretedSubject) ||
    safeString(raw?.sceneSubject) ||
    safeString(raw?.subjectLabel) ||
    humanizeSubject(getPieceSubject(piece)) ||
    humanizeSubject(piece.title) ||
    "Drawing";

  const subjectLower = subject.toLowerCase();
  const world = safeString(composed.backgroundLabel).toLowerCase() || "a gentle world";
  const essence = collection?.storySeedPlan?.drawingEssence;
  const sceneCompletion = collection?.storySeedPlan?.sceneCompletion;
  const worldTone =
    composed.worldFamily === "sky_world"
      ? "open and airy"
      : composed.worldFamily === "nature_world"
        ? "grounded and growing"
        : composed.worldFamily === "home_world"
          ? "warm and close"
          : composed.worldFamily === "character_world"
            ? "personal and alive"
            : composed.worldFamily === "feeling_world"
              ? "soft and expressive"
              : "imaginative and open";
  const shapeHint =
    essence?.silhouette === "wide"
      ? "wide across the page"
      : essence?.silhouette === "tall"
        ? "standing tall"
        : essence?.complexity === "detailed"
          ? "full of little parts"
          : "";
  const goal = safeString(collection?.storySeedPlan?.goal).toLowerCase();
  const childName = safeString(collection?.storySeedPlan?.kidName) || "the child";
  const meaningTag = composed.interpretedMeaningTags[0] || "";
  const funFact = composed.funFacts[0] || "";
  const objects = composed.objectLabels.length
    ? composed.objectLabels.join(", ").toLowerCase()
    : "";
  const completionStory = safeString(sceneCompletion?.storyLine);
  const completionFeeling = safeString(sceneCompletion?.feelingLine);
  const bridge = safeString(composed.missionBridgeExplanation);
  const beat =
    total <= 1 ? "Whole story" : index === 0 ? "Beginning" : index === total - 1 ? "Ending" : "Middle";

  if (total <= 1) {
    return [
      `${childName} shares a ${subjectLower} in ${world}.`,
      completionStory,
      meaningTag ? `Yimma understands the drawing as a story about ${meaningTag}.` : "",
      objects ? `${objects.charAt(0).toUpperCase() + objects.slice(1)} help shape the world around it.` : "",
      completionFeeling,
      goal ? `This moment gently connects to ${goal}.` : bridge,
      funFact,
    ]
      .filter(Boolean)
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();
  }

  if (beat === "Beginning") {
    return [
      `${childName} begins in ${world} with the ${subjectLower} at the center.`,
      completionStory,
      shapeHint ? `The drawing feels ${shapeHint} and ${worldTone}.` : `The world feels ${worldTone}.`,
      meaningTag ? `Yimma reads it as a story about ${meaningTag}.` : "",
      objects ? `Nearby, ${objects} help the world feel real and connected.` : "",
      goal ? `The story starts moving toward ${goal}.` : bridge,
    ]
      .filter(Boolean)
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();
  }

  if (beat === "Ending") {
    return [
      `The ${subjectLower} helps the story come together in ${world}.`,
      completionFeeling,
      shapeHint ? `Its shape still feels ${shapeHint}.` : "",
      meaningTag ? `Its meaning stays connected to ${meaningTag}.` : "",
      goal ? `Yimma gently brings the ending toward ${goal}.` : bridge,
      funFact,
    ]
      .filter(Boolean)
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();
  }

  return [
    `The story continues with the ${subjectLower} still at the center.`,
    completionStory,
    shapeHint ? `The drawing stays ${shapeHint} as the world keeps moving.` : "",
    meaningTag ? `This part grows around ${meaningTag}.` : "",
    objects ? `${objects.charAt(0).toUpperCase() + objects.slice(1)} help the world stay clear and calm.` : "",
    goal ? `Yimma keeps guiding ${childName} toward ${goal}.` : bridge,
  ]
    .filter(Boolean)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
}

function buildContinuityText(
  previousPiece: CartoonPiece | null,
  currentPiece: CartoonPiece | null,
  drawingFirstStory = false
) {
  const previous = safeString(previousPiece?.title);
  const current = safeString(currentPiece?.title);

  if (drawingFirstStory) {
    if (previous && current) return `${previous} grows into ${current}.`;
    if (current) return `${current} keeps growing.`;
    return "The story world keeps growing.";
  }

  if (previous && current) return `After ${previous}, the story moves to ${current}.`;
  if (current) return `The story continues with ${current}.`;
  return "The story keeps going.";
}

function buildStoryCompletionLine(
  collection: CartoonCollection | null,
  finalComposition: SceneCompositionView
): string {
  const goal = safeString(collection?.storySeedPlan?.goal);
  const subject = safeString(finalComposition.interpretedSubject, "drawing");
  const meaning = finalComposition.interpretedMeaningTags[0]
    ? `about ${finalComposition.interpretedMeaningTags[0]}`
    : "from the drawing";

  if (goal) {
    return `Yimma finished a story about ${subject.toLowerCase()} ${meaning} and gently connected it to ${goal}.`;
  }

  return `Yimma finished a story about ${subject.toLowerCase()} ${meaning}.`;
}

function buildFeedbackReply(choice: FeedbackChoice, composition: SceneCompositionView): string {
  const subject = safeString(composition.interpretedSubject, "drawing").toLowerCase();

  if (choice === "like") {
    return `Yimma is happy you liked the ${subject} story.`;
  }
  if (choice === "change") {
    return `Good catch. We can make the ${subject} story fit you better next.`;
  }
  if (choice === "different") {
    return `Great idea. We can tell the ${subject} story in a different way next time.`;
  }
  return "";
}

function getProgress(sceneIndex: number, totalScenes: number) {
  if (totalScenes <= 0) return 0;
  return (sceneIndex + 1) / totalScenes;
}

function getDrawingContainerSize(
  piece: CartoonPiece | null,
  motionStyle: MotionStyle,
  essence?: DrawingEssenceProfile
) {
  const subject = getPieceSubject(piece);

  if (
    subject.includes("tree") ||
    subject.includes("person") ||
    subject.includes("rocket") ||
    subject.includes("house")
  ) {
    return 252;
  }

  if (motionStyle === "hero") return 252;
  if (motionStyle === "sleepy") return 224;
  if (essence?.silhouette === "wide") return 246;
  if (essence?.silhouette === "tall") return 250;
  return 238;
}

function getHeroBottomOffset(
  piece: CartoonPiece | null,
  motionStyle: MotionStyle,
  essence?: DrawingEssenceProfile
) {
  const subject = getPieceSubject(piece);

  if (subject.includes("moon") || subject.includes("star") || motionStyle === "drift") {
    return 96;
  }

  if (motionStyle === "hero") {
    return 82;
  }

  if (essence?.layout === "top") return 96;
  if (essence?.layout === "bottom") return 82;
  return 88;
}

function getHeroGlowSize(
  piece: CartoonPiece | null,
  motionStyle: MotionStyle,
  essence?: DrawingEssenceProfile
) {
  const subject = getPieceSubject(piece);

  if (subject.includes("tree") || subject.includes("rocket") || motionStyle === "hero") {
    return 252;
  }

  if (motionStyle === "sleepy") {
    return 224;
  }

  if (essence?.complexity === "detailed") return 228;
  if (essence?.energy === "active") return 246;
  return 238;
}

function getMascotVerticalOffset(motionStyle: MotionStyle) {
  if (motionStyle === "sleepy") return 10;
  if (motionStyle === "bounce") return 2;
  return 0;
}

function getObjectVerticalOffset(motionStyle: MotionStyle) {
  if (motionStyle === "hero") return 122;
  if (motionStyle === "sleepy") return 112;
  return 118;
}

function getMotionTimings(motionStyle: MotionStyle) {
  switch (motionStyle) {
    case "bounce":
      return {
        drawingDuration: 300,
        mascotDuration: 340,
        objectDuration: 280,
      };
    case "hero":
      return {
        drawingDuration: 360,
        mascotDuration: 380,
        objectDuration: 320,
      };
    case "sleepy":
      return {
        drawingDuration: 440,
        mascotDuration: 420,
        objectDuration: 360,
      };
    case "drift":
      return {
        drawingDuration: 360,
        mascotDuration: 360,
        objectDuration: 320,
      };
    case "gentle":
    default:
      return {
        drawingDuration: 320,
        mascotDuration: 340,
        objectDuration: 300,
      };
  }
}

function SceneWorld({
  piece,
  composition,
  motionStyle,
  drawingEssence,
  drawingOpacity,
  drawingScale,
  drawingTranslateY,
  mascotOpacity,
  mascotTranslateX,
  mascotTranslateY,
  mascotBobTranslateY,
  objectLeftOpacity,
  objectLeftScale,
  objectRightOpacity,
  objectRightScale,
  heroGlowScale,
  heroGlowOpacity,
}: {
  piece: CartoonPiece | null;
  composition: SceneCompositionView;
  motionStyle: MotionStyle;
  drawingEssence?: DrawingEssenceProfile;
  drawingOpacity: Animated.Value;
  drawingScale: Animated.Value;
  drawingTranslateY: Animated.Value;
  mascotOpacity: Animated.Value;
  mascotTranslateX: Animated.Value;
  mascotTranslateY: Animated.Value;
  mascotBobTranslateY: Animated.AnimatedInterpolation<number>;
  objectLeftOpacity: Animated.Value;
  objectLeftScale: Animated.Value;
  objectRightOpacity: Animated.Value;
  objectRightScale: Animated.Value;
  heroGlowScale: Animated.Value;
  heroGlowOpacity: Animated.Value;
}) {
  const strokes = useMemo(() => getRenderableStrokes(piece), [piece]);
  const fallbackPalette = useMemo(
    () => getFallbackBackgroundPalette(composition.backgroundId, motionStyle),
    [composition.backgroundId, motionStyle]
  );

  const hasDrawing = !!piece?.imageUri || strokes.length > 0;
  const mascotOnLeft = composition.objectSources.length > 0;
  const heroSize = useMemo(
    () => getDrawingContainerSize(piece, motionStyle, drawingEssence),
    [piece, motionStyle, drawingEssence]
  );
  const heroBottom = useMemo(
    () => getHeroBottomOffset(piece, motionStyle, drawingEssence),
    [piece, motionStyle, drawingEssence]
  );
  const heroGlowSizeValue = useMemo(
    () => getHeroGlowSize(piece, motionStyle, drawingEssence),
    [piece, motionStyle, drawingEssence]
  );
  const mascotBottom = 18 + getMascotVerticalOffset(motionStyle);
  const objectBottom = getObjectVerticalOffset(motionStyle);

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

      <Animated.View
        pointerEvents="none"
        style={[
          styles.heroGlowCore,
          {
            width: heroGlowSizeValue,
            height: heroGlowSizeValue,
            bottom: heroBottom - 8,
            opacity: heroGlowOpacity,
            transform: [{ scale: heroGlowScale }],
          },
        ]}
      />

      {composition.objectSources[0] ? (
        <Animated.Image
          source={composition.objectSources[0]}
          style={[
            styles.sceneObject,
            styles.sceneObjectLeft,
            {
              bottom: objectBottom,
              opacity: objectLeftOpacity,
              transform: [{ scale: objectLeftScale }],
            },
          ]}
          resizeMode="contain"
        />
      ) : null}

      {composition.objectSources[1] ? (
        <Animated.Image
          source={composition.objectSources[1]}
          style={[
            styles.sceneObject,
            styles.sceneObjectRight,
            {
              bottom: objectBottom,
              opacity: objectRightOpacity,
              transform: [{ scale: objectRightScale }],
            },
          ]}
          resizeMode="contain"
        />
      ) : null}

      {composition.mascotSource ? (
        <Animated.Image
          source={composition.mascotSource}
          style={[
            styles.mascotImage,
            mascotOnLeft ? styles.mascotImageLeft : styles.mascotImageRight,
            {
              bottom: mascotBottom,
              opacity: mascotOpacity,
              transform: [
                { translateX: mascotTranslateX },
                { translateY: Animated.add(mascotTranslateY, mascotBobTranslateY) },
              ],
            },
          ]}
          resizeMode="contain"
        />
      ) : null}

      {piece?.imageUri ? (
        <Animated.Image
          source={{ uri: piece.imageUri }}
          style={[
            styles.childDrawingImage,
            {
              width: heroSize,
              height: heroSize,
              bottom: heroBottom,
              opacity: drawingOpacity,
              transform: [{ translateY: drawingTranslateY }, { scale: drawingScale }],
            },
          ]}
          resizeMode="contain"
        />
      ) : strokes.length ? (
        <Animated.View
          style={[
            styles.childDrawingWrap,
            {
              width: heroSize,
              height: heroSize,
              bottom: heroBottom,
              opacity: drawingOpacity,
              transform: [{ translateY: drawingTranslateY }, { scale: drawingScale }],
            },
          ]}
        >
          <Svg width="100%" height="100%" viewBox="0 0 300 300">
            {strokes.map((stroke) => {
              const d = pointsToSvgPath(stroke.path, 300, 300);
              if (!d) return null;

              return (
                <Path
                  key={stroke.id}
                  d={d}
                  stroke={stroke.color}
                  strokeWidth={Math.max(2.2, Math.min(13, stroke.width * 0.48))}
                  fill="none"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              );
            })}
          </Svg>
        </Animated.View>
      ) : null}

      {!hasDrawing ? <Text style={styles.emptyEmoji}>🎨</Text> : null}
    </View>
  );
}

export default function CartoonPlayerScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string }>();

  const [collection, setCollection] = useState<CartoonCollection | null>(null);
  const [loading, setLoading] = useState(true);
  const [sceneIndex, setSceneIndex] = useState(0);
  const [isAutoPlayEnabled, setIsAutoPlayEnabled] = useState(true);
  const [hasFinishedStory, setHasFinishedStory] = useState(false);
  const [isPlaybackPaused, setIsPlaybackPaused] = useState(false);
  const [feedbackChoice, setFeedbackChoice] = useState<FeedbackChoice>(null);

  const autoPlayTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const spokenSceneRef = useRef<number | null>(null);
  const stageFloatLoopRef = useRef<Animated.CompositeAnimation | null>(null);
  const mascotBobLoopRef = useRef<Animated.CompositeAnimation | null>(null);

  const progressAnim = useRef(new Animated.Value(0)).current;
  const captionOpacity = useRef(new Animated.Value(0)).current;
  const captionTranslateY = useRef(new Animated.Value(8)).current;
  const continuityOpacity = useRef(new Animated.Value(0)).current;
  const continuityTranslateY = useRef(new Animated.Value(6)).current;
  const stageFloat = useRef(new Animated.Value(0)).current;
  const stageGlowAnim = useRef(new Animated.Value(0.35)).current;

  const drawingOpacity = useRef(new Animated.Value(0)).current;
  const drawingScale = useRef(new Animated.Value(0.9)).current;
  const drawingTranslateY = useRef(new Animated.Value(26)).current;

  const mascotOpacity = useRef(new Animated.Value(0)).current;
  const mascotTranslateX = useRef(new Animated.Value(18)).current;
  const mascotTranslateY = useRef(new Animated.Value(10)).current;
  const mascotBob = useRef(new Animated.Value(0)).current;

  const objectLeftOpacity = useRef(new Animated.Value(0)).current;
  const objectLeftScale = useRef(new Animated.Value(0.88)).current;
  const objectRightOpacity = useRef(new Animated.Value(0)).current;
  const objectRightScale = useRef(new Animated.Value(0.88)).current;

  const heroGlowScale = useRef(new Animated.Value(0.92)).current;
  const heroGlowOpacity = useRef(new Animated.Value(0.18)).current;

  const load = useCallback(async () => {
    if (!params.id) {
      setCollection(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    const found = await loadCollectionFromStorage(params.id);
    setCollection(found);
    setSceneIndex(0);
    setIsAutoPlayEnabled(true);
    setHasFinishedStory(false);
    setIsPlaybackPaused(false);
    setFeedbackChoice(null);
    spokenSceneRef.current = null;

    progressAnim.setValue(0);
    captionOpacity.setValue(0);
    captionTranslateY.setValue(8);
    continuityOpacity.setValue(0);
    continuityTranslateY.setValue(6);
    stageFloat.setValue(0);
    stageGlowAnim.setValue(0.35);

    drawingOpacity.setValue(0);
    drawingScale.setValue(0.9);
    drawingTranslateY.setValue(26);

    mascotOpacity.setValue(0);
    mascotTranslateX.setValue(18);
    mascotTranslateY.setValue(10);
    mascotBob.setValue(0);

    objectLeftOpacity.setValue(0);
    objectLeftScale.setValue(0.88);
    objectRightOpacity.setValue(0);
    objectRightScale.setValue(0.88);

    heroGlowScale.setValue(0.92);
    heroGlowOpacity.setValue(0.18);

    setLoading(false);
  }, [
    params.id,
    progressAnim,
    captionOpacity,
    captionTranslateY,
    continuityOpacity,
    continuityTranslateY,
    stageFloat,
    stageGlowAnim,
    drawingOpacity,
    drawingScale,
    drawingTranslateY,
    mascotOpacity,
    mascotTranslateX,
    mascotTranslateY,
    mascotBob,
    objectLeftOpacity,
    objectLeftScale,
    objectRightOpacity,
    objectRightScale,
    heroGlowScale,
    heroGlowOpacity,
  ]);

  useFocusEffect(
    useCallback(() => {
      load();

      return () => {
        if (autoPlayTimerRef.current) {
          clearTimeout(autoPlayTimerRef.current);
          autoPlayTimerRef.current = null;
        }

        stageFloatLoopRef.current?.stop();
        mascotBobLoopRef.current?.stop();

        progressAnim.stopAnimation();
        captionOpacity.stopAnimation();
        captionTranslateY.stopAnimation();
        continuityOpacity.stopAnimation();
        continuityTranslateY.stopAnimation();
        stageFloat.stopAnimation();
        stageGlowAnim.stopAnimation();
        drawingOpacity.stopAnimation();
        drawingScale.stopAnimation();
        drawingTranslateY.stopAnimation();
        mascotOpacity.stopAnimation();
        mascotTranslateX.stopAnimation();
        mascotTranslateY.stopAnimation();
        mascotBob.stopAnimation();
        objectLeftOpacity.stopAnimation();
        objectLeftScale.stopAnimation();
        objectRightOpacity.stopAnimation();
        objectRightScale.stopAnimation();
        heroGlowScale.stopAnimation();
        heroGlowOpacity.stopAnimation();

        Speech.stop();
      };
    }, [
      load,
      progressAnim,
      captionOpacity,
      captionTranslateY,
      continuityOpacity,
      continuityTranslateY,
      stageFloat,
      stageGlowAnim,
      drawingOpacity,
      drawingScale,
      drawingTranslateY,
      mascotOpacity,
      mascotTranslateX,
      mascotTranslateY,
      mascotBob,
      objectLeftOpacity,
      objectLeftScale,
      objectRightOpacity,
      objectRightScale,
      heroGlowScale,
      heroGlowOpacity,
    ])
  );

  const pieces = useMemo(() => collection?.pieces ?? [], [collection]);
  const totalScenes = pieces.length;
  const currentPiece = pieces[sceneIndex] ?? null;
  const previousPiece = sceneIndex > 0 ? pieces[sceneIndex - 1] ?? null : null;

  const currentMotionStyle = useMemo(
    () =>
      getSceneMotionStyle(
        currentPiece,
        collection?.storySeedPlan?.motionStyle,
        collection?.storySeedPlan
      ),
    [currentPiece, collection?.storySeedPlan]
  );

  const currentPalette = useMemo(() => getScenePalette(currentMotionStyle), [currentMotionStyle]);
  const drawingFirstStory = useMemo(
    () => isDrawingOriginCollection(collection, currentPiece),
    [collection, currentPiece]
  );
  const drawingFirstTitle = useMemo(() => {
    if (!drawingFirstStory) return collection?.title || "";
    const subject =
      safeString(collection?.storySeedPlan?.subjectLabel) ||
      safeString(currentPiece?.raw?.interpretedSubject) ||
      safeString(currentPiece?.raw?.sceneSubject) ||
      safeString(currentPiece?.title) ||
      "My Drawing";
    return `${subject} Story`;
  }, [collection, drawingFirstStory, currentPiece]);
  const collectionSubtitle = useMemo(
    () =>
      drawingFirstStory
        ? buildDrawingFirstCollectionSubtitle(collection)
        : buildCollectionSubtitle(collection),
    [collection, drawingFirstStory]
  );
  const sceneTitle = useMemo(() => buildSceneTitle(currentPiece, sceneIndex), [currentPiece, sceneIndex]);
  const sceneBeat = useMemo(
    () => buildSceneBeat(currentPiece, sceneIndex, totalScenes),
    [currentPiece, sceneIndex, totalScenes]
  );
  const sceneComposition = useMemo(
    () => buildSceneComposition(collection, currentPiece),
    [collection, currentPiece]
  );
  const sceneNarration = useMemo(
    () => buildSceneNarration(collection, currentPiece, sceneIndex, totalScenes, sceneComposition),
    [collection, currentPiece, sceneIndex, totalScenes, sceneComposition]
  );
  const continuityText = useMemo(
    () => buildContinuityText(previousPiece, currentPiece, drawingFirstStory),
    [previousPiece, currentPiece, drawingFirstStory]
  );
  const completionLine = useMemo(
    () => buildStoryCompletionLine(collection, sceneComposition),
    [collection, sceneComposition]
  );
  const feedbackReply = useMemo(
    () => buildFeedbackReply(feedbackChoice, sceneComposition),
    [feedbackChoice, sceneComposition]
  );

  const progressWidth = progressAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ["0%", "100%"],
  });

  const stageGlowOpacity = stageGlowAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.22, 0.52],
  });

  const stageFloatTranslateY = stageFloat.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -6],
  });

  const mascotBobTranslateY = mascotBob.interpolate({
    inputRange: [0, 1],
    outputRange: currentMotionStyle === "sleepy" ? [0, -3] : [0, -6],
  });

  const speakCurrentScene = useCallback(() => {
    if (!currentPiece) return;
    if (spokenSceneRef.current === sceneIndex) return;

    Speech.stop();
    Speech.speak(sceneNarration, {
      rate: SPEECH_RATE,
      pitch: currentMotionStyle === "sleepy" ? 0.95 : 1,
    });
    spokenSceneRef.current = sceneIndex;
  }, [currentPiece, currentMotionStyle, sceneIndex, sceneNarration]);

  const goNext = useCallback(() => {
    if (sceneIndex >= totalScenes - 1) {
      setHasFinishedStory(true);
      setIsAutoPlayEnabled(false);
      return;
    }

    setSceneIndex((prev) => Math.min(prev + 1, Math.max(0, totalScenes - 1)));
  }, [sceneIndex, totalScenes]);

  const goPrevious = useCallback(() => {
    setHasFinishedStory(false);
    setIsAutoPlayEnabled(false);
    setFeedbackChoice(null);
    setSceneIndex((prev) => Math.max(prev - 1, 0));
  }, []);

  const togglePlaybackPaused = useCallback(() => {
    setIsPlaybackPaused((prev) => !prev);
  }, []);

  const restartStory = useCallback(() => {
    setSceneIndex(0);
    setHasFinishedStory(false);
    setIsPlaybackPaused(false);
    setIsAutoPlayEnabled(true);
    setFeedbackChoice(null);
    spokenSceneRef.current = null;
  }, []);

  const handleFeedback = useCallback(
    async (choice: FeedbackChoice) => {
      setFeedbackChoice(choice);

      const skillId =
        safeString(collection?.storySeedPlan?.goal) ||
        safeString(sceneComposition.interpretedSubject) ||
        "general";

      try {
        if (choice === "like") {
          await logLike(skillId);
        } else if (choice === "change" || choice === "different") {
          await logDislike(skillId);
        }
      } catch (e) {
        console.warn("[cartoon player] feedback logging failed", e);
      }
    },
    [collection, sceneComposition]
  );

  useEffect(() => {
    Animated.timing(progressAnim, {
      toValue: getProgress(sceneIndex, totalScenes),
      duration: 320,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();

    captionOpacity.setValue(0);
    captionTranslateY.setValue(8);
    continuityOpacity.setValue(0);
    continuityTranslateY.setValue(6);

    drawingOpacity.setValue(0);
    drawingScale.setValue(0.9);
    drawingTranslateY.setValue(26);

    mascotOpacity.setValue(0);
    mascotTranslateX.setValue(sceneComposition.objectSources.length > 0 ? -18 : 18);
    mascotTranslateY.setValue(10);
    mascotBob.setValue(0);

    objectLeftOpacity.setValue(0);
    objectLeftScale.setValue(0.88);
    objectRightOpacity.setValue(0);
    objectRightScale.setValue(0.88);

    heroGlowScale.setValue(0.92);
    heroGlowOpacity.setValue(0.18);

    stageFloatLoopRef.current?.stop();
    mascotBobLoopRef.current?.stop();

    Animated.parallel([
      Animated.timing(captionOpacity, {
        toValue: 1,
        duration: 260,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(captionTranslateY, {
        toValue: 0,
        duration: 260,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(continuityOpacity, {
        toValue: 1,
        duration: 280,
        delay: 120,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(continuityTranslateY, {
        toValue: 0,
        duration: 280,
        delay: 120,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();

    stageFloat.setValue(0);
    stageFloatLoopRef.current = Animated.loop(
      Animated.sequence([
        Animated.timing(stageFloat, {
          toValue: 1,
          duration: 1800,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(stageFloat, {
          toValue: 0,
          duration: 1800,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );
    stageFloatLoopRef.current.start();

    stageGlowAnim.setValue(0);
    Animated.timing(stageGlowAnim, {
      toValue: 1,
      duration: 800,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();

    const timings = getMotionTimings(currentMotionStyle);

    Animated.parallel([
      Animated.timing(drawingOpacity, {
        toValue: 1,
        duration: timings.drawingDuration,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.spring(drawingScale, {
        toValue: currentMotionStyle === "hero" ? 1.03 : 1,
        friction: currentMotionStyle === "bounce" ? 5 : 7,
        tension: currentMotionStyle === "bounce" ? 90 : 70,
        useNativeDriver: true,
      }),
      Animated.timing(drawingTranslateY, {
        toValue: 0,
        duration: timings.drawingDuration,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),

      Animated.timing(mascotOpacity, {
        toValue: 1,
        duration: timings.mascotDuration,
        delay: 120,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(mascotTranslateX, {
        toValue: 0,
        duration: timings.mascotDuration,
        delay: 120,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(mascotTranslateY, {
        toValue: 0,
        duration: timings.mascotDuration,
        delay: 120,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),

      Animated.timing(objectLeftOpacity, {
        toValue: sceneComposition.objectSources[0] ? 0.88 : 0,
        duration: timings.objectDuration,
        delay: 200,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.sequence([
        Animated.delay(200),
        Animated.spring(objectLeftScale, {
          toValue: sceneComposition.objectSources[0] ? 1 : 0.88,
          friction: 7,
          tension: 60,
          useNativeDriver: true,
        }),
      ]),

      Animated.timing(objectRightOpacity, {
        toValue: sceneComposition.objectSources[1] ? 0.88 : 0,
        duration: timings.objectDuration,
        delay: 280,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.sequence([
        Animated.delay(280),
        Animated.spring(objectRightScale, {
          toValue: sceneComposition.objectSources[1] ? 1 : 0.88,
          friction: 7,
          tension: 60,
          useNativeDriver: true,
        }),
      ]),

      Animated.timing(heroGlowOpacity, {
        toValue: currentMotionStyle === "hero" ? 0.42 : 0.34,
        duration: timings.drawingDuration + 180,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.spring(heroGlowScale, {
        toValue: currentMotionStyle === "hero" ? 1.06 : 1,
        friction: 8,
        tension: 60,
        useNativeDriver: true,
      }),
    ]).start(() => {
      mascotBob.setValue(0);
      mascotBobLoopRef.current = Animated.loop(
        Animated.sequence([
          Animated.timing(mascotBob, {
            toValue: 1,
            duration: currentMotionStyle === "sleepy" ? 2000 : 1400,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
          Animated.timing(mascotBob, {
            toValue: 0,
            duration: currentMotionStyle === "sleepy" ? 2000 : 1400,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
        ])
      );
      mascotBobLoopRef.current.start();
    });

    speakCurrentScene();
  }, [
    sceneIndex,
    totalScenes,
    progressAnim,
    captionOpacity,
    captionTranslateY,
    continuityOpacity,
    continuityTranslateY,
    stageFloat,
    stageGlowAnim,
    drawingOpacity,
    drawingScale,
    drawingTranslateY,
    mascotOpacity,
    mascotTranslateX,
    mascotTranslateY,
    mascotBob,
    objectLeftOpacity,
    objectLeftScale,
    objectRightOpacity,
    objectRightScale,
    heroGlowScale,
    heroGlowOpacity,
    currentMotionStyle,
    sceneComposition.objectSources,
    speakCurrentScene,
  ]);

  useEffect(() => {
    if (
      !isAutoPlayEnabled ||
      isPlaybackPaused ||
      hasFinishedStory ||
      totalScenes === 0
    ) {
      if (autoPlayTimerRef.current) {
        clearTimeout(autoPlayTimerRef.current);
        autoPlayTimerRef.current = null;
      }
      return;
    }

    if (sceneIndex >= totalScenes - 1) {
      setHasFinishedStory(true);
      setIsAutoPlayEnabled(false);
      return;
    }

    autoPlayTimerRef.current = setTimeout(() => {
      goNext();
    }, AUTO_PLAY_DELAY_MS);

    return () => {
      if (autoPlayTimerRef.current) {
        clearTimeout(autoPlayTimerRef.current);
        autoPlayTimerRef.current = null;
      }
    };
  }, [sceneIndex, totalScenes, isAutoPlayEnabled, isPlaybackPaused, hasFinishedStory, goNext]);

  if (loading) {
    return (
      <SafeAreaView style={styles.loadingWrap}>
        <ActivityIndicator size="large" color="#4F46E5" />
        <Text style={styles.loadingText}>Loading story…</Text>
      </SafeAreaView>
    );
  }

  if (!collection || !currentPiece) {
    return (
      <SafeAreaView style={styles.emptyWrap}>
        <Text style={styles.emptyTitle}>Story not found</Text>
        <Text style={styles.emptyText}>We could not load this cartoon yet.</Text>
        <Pressable style={styles.backButton} onPress={() => router.back()}>
          <Text style={styles.backButtonText}>Go back</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.topRow}>
          <Pressable style={styles.backChip} onPress={() => router.back()}>
            <Text style={styles.backChipText}>Back</Text>
          </Pressable>

          <View style={styles.progressTrack}>
            <Animated.View style={[styles.progressFill, { width: progressWidth }]} />
          </View>
        </View>

        <View style={styles.headerCard}>
          <Text style={styles.collectionTitle}>{drawingFirstStory ? drawingFirstTitle : collection.title}</Text>
          {collectionSubtitle ? <Text style={styles.collectionSubtitle}>{collectionSubtitle}</Text> : null}
        </View>

        <Pressable onPress={togglePlaybackPaused} style={styles.stagePressable}>
          <View style={[styles.stageOuter, { backgroundColor: currentPalette.stageBackground }]}>
            <View style={[styles.stageSky, { backgroundColor: currentPalette.topAccent }]} />
            <View style={[styles.stageHorizon, { backgroundColor: currentPalette.horizonAccent }]} />
            <View style={[styles.stageGround, { backgroundColor: currentPalette.bottomAccent }]} />

            <Animated.View
              pointerEvents="none"
              style={[
                styles.stageGlow,
                {
                  backgroundColor: currentPalette.glow,
                  opacity: stageGlowOpacity,
                },
              ]}
            />

            <Animated.View
              style={[
                styles.stageInner,
                {
                  transform: [{ translateY: stageFloatTranslateY }],
                },
              ]}
            >
              <SceneWorld
                piece={currentPiece}
                composition={sceneComposition}
                motionStyle={currentMotionStyle}
                drawingEssence={collection?.storySeedPlan?.drawingEssence}
                drawingOpacity={drawingOpacity}
                drawingScale={drawingScale}
                drawingTranslateY={drawingTranslateY}
                mascotOpacity={mascotOpacity}
                mascotTranslateX={mascotTranslateX}
                mascotTranslateY={mascotTranslateY}
                mascotBobTranslateY={mascotBobTranslateY}
                objectLeftOpacity={objectLeftOpacity}
                objectLeftScale={objectLeftScale}
                objectRightOpacity={objectRightOpacity}
                objectRightScale={objectRightScale}
                heroGlowScale={heroGlowScale}
                heroGlowOpacity={heroGlowOpacity}
              />
            </Animated.View>

            <Animated.View
              pointerEvents="none"
              style={[
                styles.captionOverlayWrap,
                {
                  opacity: captionOpacity,
                  transform: [{ translateY: captionTranslateY }],
                },
              ]}
            >
              <View style={styles.captionOverlay}>
                <Text style={styles.captionText}>{sceneNarration}</Text>
              </View>
            </Animated.View>

            {!drawingFirstStory ? (
              <View pointerEvents="none" style={styles.motionBadgeWrap}>
                <View style={[styles.motionBadge, { borderColor: currentPalette.badgeBorder }]}>
                  <Text style={styles.motionBadgeText}>{getMotionLabel(currentMotionStyle)}</Text>
                </View>
              </View>
            ) : null}

            {isPlaybackPaused ? (
              <View pointerEvents="none" style={styles.pauseOverlay}>
                <View style={styles.pauseBadge}>
                  <Text style={styles.pauseBadgeText}>Paused</Text>
                </View>
              </View>
            ) : null}
          </View>
        </Pressable>

        {!drawingFirstStory ? (
          <Text style={styles.stageHint}>
            Tap the story to {isPlaybackPaused ? "play" : "pause"}
          </Text>
        ) : null}

        <Animated.View
          style={[
            styles.continuityCard,
            {
              opacity: continuityOpacity,
              transform: [{ translateY: continuityTranslateY }],
            },
          ]}
        >
          <Text style={styles.continuityLabel}>Then...</Text>
          <Text style={styles.continuityText}>{continuityText}</Text>
        </Animated.View>

        <View style={styles.storyHeaderCard}>
          <Text style={styles.storyBeatLabel}>
            {drawingFirstStory ? "Story growing" : sceneBeat}
          </Text>
          <Text style={styles.sceneTitle}>
            {drawingFirstStory
              ? safeString(collection.storySeedPlan?.subjectLabel) || sceneTitle
              : sceneTitle}
          </Text>
          <Text style={styles.sceneCounter}>
            {totalScenes === 0 ? 0 : sceneIndex + 1} / {totalScenes}
          </Text>
        </View>

        <View style={styles.storyCardPrimary}>
          <Text style={styles.storyCardPrimaryTitle}>
            {drawingFirstStory ? "What is happening" : "Story"}
          </Text>
          <Text style={styles.storyCardPrimaryText}>{sceneNarration}</Text>
        </View>

        <View style={styles.assetCard}>
          <Text style={styles.assetCardTitle}>{drawingFirstStory ? "Story world" : "Scene world"}</Text>
          {drawingFirstStory ? (
            <>
              <Text style={styles.assetCardText}>
                {sceneComposition.backgroundLabel || "Story world"}
              </Text>
              <Text style={styles.assetCardText}>
                {sceneComposition.objectLabels.length
                  ? `${sceneComposition.objectLabels.join(", ")} arrive around the drawing.`
                  : "The drawing stays at the center while the world grows around it."}
              </Text>
            </>
          ) : (
            <>
              <Text style={styles.assetCardText}>
                Background: {sceneComposition.backgroundLabel || "Soft space"}
              </Text>
              <Text style={styles.assetCardText}>
                Interpreted subject: {sceneComposition.interpretedSubject || "Drawing"}
              </Text>
              <Text style={styles.assetCardText}>
                Meaning: {sceneComposition.interpretedMeaningTags.length
                  ? sceneComposition.interpretedMeaningTags.join(", ")
                  : "Expression"}
              </Text>
              <Text style={styles.assetCardText}>
                Mission link: {sceneComposition.missionBridgeRelevance}
              </Text>
              <Text style={styles.assetCardText}>
                Yimma: {sceneComposition.mascotLabel || "Yimma"}
              </Text>
              <Text style={styles.assetCardText}>
                Objects: {sceneComposition.objectLabels.length ? sceneComposition.objectLabels.join(", ") : "None"}
              </Text>
              {sceneComposition.funFacts[0] ? (
                <Text style={styles.assetCardFact}>• {sceneComposition.funFacts[0]}</Text>
              ) : null}
            </>
          )}
        </View>

        <View style={styles.controlsCard}>
          <View style={styles.controlsTopRow}>
            <Pressable
              style={[styles.navButton, sceneIndex === 0 && styles.navButtonDisabled]}
              onPress={goPrevious}
              disabled={sceneIndex === 0}
            >
              <Text style={styles.navButtonText}>Previous</Text>
            </Pressable>

            {hasFinishedStory ? (
              <Pressable style={styles.navButton} onPress={restartStory}>
                <Text style={styles.navButtonText}>Restart</Text>
              </Pressable>
            ) : (
              <Pressable
                style={[
                  styles.navButton,
                  sceneIndex >= totalScenes - 1 && styles.navButtonDisabled,
                ]}
                onPress={goNext}
                disabled={sceneIndex >= totalScenes - 1}
              >
                <Text style={styles.navButtonText}>Next</Text>
              </Pressable>
            )}
          </View>

          <View style={styles.controlsBottomRow}>
            <Pressable
              style={styles.secondaryControlButton}
              onPress={() => setIsAutoPlayEnabled((prev) => !prev)}
            >
              <Text style={styles.secondaryControlButtonText}>
                {isAutoPlayEnabled ? "Auto-play on" : "Auto-play off"}
              </Text>
            </Pressable>

            <Pressable
              style={styles.secondaryControlButton}
              onPress={togglePlaybackPaused}
            >
              <Text style={styles.secondaryControlButtonText}>
                {isPlaybackPaused ? "Resume" : "Pause"}
              </Text>
            </Pressable>
          </View>

          <View style={styles.dotsRow}>
            {pieces.map((_, index) => (
              <View
                key={`dot-${index}`}
                style={[styles.dot, index === sceneIndex && styles.dotActive]}
              />
            ))}
          </View>
        </View>

        {hasFinishedStory ? (
          <View style={styles.feedbackCard}>
            <Text style={styles.feedbackTitle}>Did you like the story?</Text>
            <Text style={styles.feedbackText}>{completionLine}</Text>

            <View style={styles.feedbackButtonRow}>
              <Pressable
                style={[
                  styles.feedbackButton,
                  feedbackChoice === "like" && styles.feedbackButtonActive,
                ]}
                onPress={() => handleFeedback("like")}
              >
                <Text
                  style={[
                    styles.feedbackButtonText,
                    feedbackChoice === "like" && styles.feedbackButtonTextActive,
                  ]}
                >
                  I like it
                </Text>
              </Pressable>

              <Pressable
                style={[
                  styles.feedbackButton,
                  feedbackChoice === "change" && styles.feedbackButtonActive,
                ]}
                onPress={() => handleFeedback("change")}
              >
                <Text
                  style={[
                    styles.feedbackButtonText,
                    feedbackChoice === "change" && styles.feedbackButtonTextActive,
                  ]}
                >
                  Change it
                </Text>
              </Pressable>

              <Pressable
                style={[
                  styles.feedbackButton,
                  feedbackChoice === "different" && styles.feedbackButtonActive,
                ]}
                onPress={() => handleFeedback("different")}
              >
                <Text
                  style={[
                    styles.feedbackButtonText,
                    feedbackChoice === "different" && styles.feedbackButtonTextActive,
                  ]}
                >
                  Tell it differently
                </Text>
              </Pressable>
            </View>

            {feedbackReply ? (
              <View style={styles.feedbackReplyBox}>
                <Text style={styles.feedbackReplyText}>{feedbackReply}</Text>
              </View>
            ) : null}
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: "#F7F8FC",
  },
  content: {
    padding: 16,
    paddingBottom: 28,
  },
  loadingWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F7F8FC",
    padding: 24,
  },
  emptyWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F7F8FC",
    padding: 24,
  },
  loadingText: {
    marginTop: 12,
    fontSize: 16,
    color: "#4B5563",
  },
  emptyTitle: {
    fontSize: 24,
    fontWeight: "900",
    color: "#111827",
    marginBottom: 8,
    textAlign: "center",
  },
  emptyText: {
    fontSize: 15,
    color: "#6B7280",
    textAlign: "center",
    marginBottom: 18,
  },
  backButton: {
    backgroundColor: "#4F46E5",
    borderRadius: 14,
    paddingHorizontal: 18,
    paddingVertical: 14,
  },
  backButtonText: {
    color: "#FFFFFF",
    fontWeight: "900",
    fontSize: 15,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 14,
    gap: 12,
  },
  backChip: {
    backgroundColor: "#FFFFFF",
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  backChipText: {
    color: "#111827",
    fontWeight: "800",
    fontSize: 13,
  },
  progressTrack: {
    flex: 1,
    height: 12,
    borderRadius: 999,
    backgroundColor: "#E5E7EB",
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    backgroundColor: "#4F46E5",
    borderRadius: 999,
  },
  headerCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 22,
    padding: 18,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    marginBottom: 14,
  },
  collectionTitle: {
    fontSize: 26,
    fontWeight: "900",
    color: "#111827",
  },
  collectionSubtitle: {
    marginTop: 8,
    fontSize: 15,
    lineHeight: 22,
    color: "#4B5563",
  },
  stagePressable: {
    marginBottom: 10,
  },
  stageOuter: {
    borderRadius: 28,
    overflow: "hidden",
    minHeight: 430,
    borderWidth: 1,
    borderColor: "#D1D5DB",
  },
  stageSky: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: "42%",
  },
  stageHorizon: {
    position: "absolute",
    top: "34%",
    left: 0,
    right: 0,
    height: "28%",
  },
  stageGround: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    height: "30%",
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
  },
  stageGlow: {
    ...StyleSheet.absoluteFillObject,
  },
  stageInner: {
    minHeight: 430,
    padding: 14,
    justifyContent: "center",
  },
  sceneWorld: {
    height: 340,
    borderRadius: 24,
    overflow: "hidden",
    position: "relative",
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
  heroGlowCore: {
    position: "absolute",
    alignSelf: "center",
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.20)",
    zIndex: 2,
  },
  mascotImage: {
    position: "absolute",
    width: 148,
    height: 148,
    zIndex: 4,
  },
  mascotImageLeft: {
    left: 20,
  },
  mascotImageRight: {
    right: 20,
  },
  sceneObject: {
    position: "absolute",
    width: 72,
    height: 72,
    zIndex: 3,
  },
  sceneObjectLeft: {
    left: 18,
  },
  sceneObjectRight: {
    right: 18,
  },
  childDrawingImage: {
    position: "absolute",
    alignSelf: "center",
    zIndex: 6,
    opacity: 1,
  },
  childDrawingWrap: {
    position: "absolute",
    alignSelf: "center",
    zIndex: 6,
  },
  emptyEmoji: {
    position: "absolute",
    alignSelf: "center",
    bottom: 140,
    fontSize: 52,
    zIndex: 6,
  },
  captionOverlayWrap: {
    position: "absolute",
    left: 16,
    right: 16,
    bottom: 14,
  },
  captionOverlay: {
    backgroundColor: "rgba(255,255,255,0.94)",
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  captionText: {
    color: "#1F2937",
    fontSize: 15,
    lineHeight: 22,
    textAlign: "center",
    fontWeight: "700",
  },
  motionBadgeWrap: {
    position: "absolute",
    top: 14,
    right: 14,
  },
  motionBadge: {
    backgroundColor: "rgba(255,255,255,0.96)",
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  motionBadgeText: {
    fontSize: 12,
    fontWeight: "900",
    color: "#111827",
  },
  pauseOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(17,24,39,0.14)",
  },
  pauseBadge: {
    backgroundColor: "rgba(255,255,255,0.96)",
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  pauseBadgeText: {
    color: "#111827",
    fontSize: 14,
    fontWeight: "900",
  },
  stageHint: {
    textAlign: "center",
    color: "#6B7280",
    fontSize: 13,
    marginBottom: 12,
    fontWeight: "600",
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
  storyHeaderCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    marginBottom: 12,
  },
  storyBeatLabel: {
    fontSize: 12,
    fontWeight: "900",
    color: "#6366F1",
    letterSpacing: 0.8,
    textTransform: "uppercase",
    marginBottom: 6,
  },
  sceneTitle: {
    fontSize: 22,
    fontWeight: "900",
    color: "#111827",
    marginBottom: 6,
  },
  sceneCounter: {
    fontSize: 13,
    color: "#6B7280",
    fontWeight: "700",
  },
  storyCardPrimary: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    marginBottom: 12,
  },
  storyCardPrimaryTitle: {
    fontSize: 16,
    fontWeight: "900",
    color: "#111827",
    marginBottom: 8,
  },
  storyCardPrimaryText: {
    fontSize: 15,
    lineHeight: 23,
    color: "#374151",
  },
  assetCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    marginBottom: 12,
  },
  assetCardTitle: {
    fontSize: 16,
    fontWeight: "900",
    color: "#111827",
    marginBottom: 8,
  },
  assetCardText: {
    fontSize: 14,
    color: "#4B5563",
    marginBottom: 6,
    lineHeight: 20,
  },
  assetCardFact: {
    marginTop: 4,
    fontSize: 14,
    color: "#374151",
    lineHeight: 21,
    fontWeight: "600",
  },
  controlsCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    marginBottom: 12,
  },
  controlsTopRow: {
    flexDirection: "row",
    gap: 10,
    marginBottom: 10,
  },
  controlsBottomRow: {
    flexDirection: "row",
    gap: 10,
    marginBottom: 14,
  },
  secondaryControlButton: {
    flex: 1,
    backgroundColor: "#EEF2FF",
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryControlButtonText: {
    color: "#4338CA",
    fontWeight: "800",
    fontSize: 13,
  },
  navButton: {
    flex: 1,
    backgroundColor: "#4F46E5",
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  navButtonDisabled: {
    opacity: 0.45,
  },
  navButtonText: {
    color: "#FFFFFF",
    fontWeight: "800",
    fontSize: 14,
  },
  dotsRow: {
    flex: 1,
    flexDirection: "row",
    justifyContent: "center",
    flexWrap: "wrap",
    gap: 8,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 999,
    backgroundColor: "#CBD5E1",
  },
  dotActive: {
    backgroundColor: "#4F46E5",
    transform: [{ scale: 1.18 }],
  },
  feedbackCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    marginBottom: 20,
  },
  feedbackTitle: {
    fontSize: 18,
    fontWeight: "900",
    color: "#111827",
    marginBottom: 8,
  },
  feedbackText: {
    fontSize: 15,
    lineHeight: 22,
    color: "#4B5563",
    marginBottom: 14,
  },
  feedbackButtonRow: {
    gap: 10,
  },
  feedbackButton: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 13,
    borderWidth: 1,
    borderColor: "#D1D5DB",
    alignItems: "center",
    justifyContent: "center",
  },
  feedbackButtonActive: {
    backgroundColor: "#EEF2FF",
    borderColor: "#4F46E5",
  },
  feedbackButtonText: {
    fontSize: 14,
    fontWeight: "800",
    color: "#111827",
  },
  feedbackButtonTextActive: {
    color: "#4338CA",
  },
  feedbackReplyBox: {
    marginTop: 14,
    backgroundColor: "#F9FAFB",
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  feedbackReplyText: {
    fontSize: 14,
    lineHeight: 21,
    color: "#374151",
    fontWeight: "700",
    textAlign: "center",
  },
});
