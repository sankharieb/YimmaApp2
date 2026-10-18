// app/story/preview.tsx
// ✅ FULL FILE
// ✅ Child-first preview flow
// ✅ Preview now moves faster from draw -> animation
// ✅ Caregiver controls kept available but no longer dominate the child flow
// ✅ Real beginning / middle / ending payload still saved for playback
// ✅ FIXED: strong subject-aware world selection now overrides weak calm_space fallback
// ✅ FIXED: bird / sky / park style stories no longer present as generic calm-space previews
// ✅ FIXED: preview removes prompt-heavy setup feel for kid-facing flow
// ✅ NEW: caregiver tools are behind a toggle instead of blocking story start

import AsyncStorage from "@react-native-async-storage/async-storage";
import { useFocusEffect } from "@react-navigation/native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Svg, { Path } from "react-native-svg";
import { analyzeDrawing } from "../../ai/drawingBrain";

type PreviewParams = {
  id?: string | string[];
  collectionId?: string | string[];
  cartoonId?: string | string[];
  storyId?: string | string[];
  title?: string | string[];
};

type Mood = "calm" | "happy" | "brave" | "curious" | "sleepy";
type Theme = "friendship" | "school" | "feelings" | "bedtime" | "sharing";
type SceneMotionStyle = "gentle" | "bounce" | "drift" | "hero" | "sleepy";

type StorySeedPlan = {
  kidName?: string;
  mood: Mood;
  theme: Theme;
  motionStyle: SceneMotionStyle;
  subjectLabel?: string;
  recognizedSubjects?: string[];
  goal?: string;
  setting?: string;
  title: string;
  intro: string;
  openingLine: string;
  prompt: string;
  drawingEssence?: {
    layout?: "top" | "center" | "bottom";
    silhouette?: "tall" | "wide" | "balanced";
    energy?: "gentle" | "active";
    complexity?: "simple" | "detailed";
    strokeCount?: number;
  };
  sceneCompletion?: {
    elements?: string[];
    worldTag?: string;
    feelingLine?: string;
    storyLine?: string;
  };
  scenePlan: Array<{
    title: string;
    text: string;
    motionStyle: SceneMotionStyle;
  }>;
  updatedAt: number;
};

type CartoonPiece = {
  id: string;
  title: string;
  subtitle?: string;
  imageUri?: string;
  prompt?: string;
  raw?: any;
};

type CartoonCollection = {
  id: string;
  title: string;
  subtitle?: string;
  createdAt?: number | string;
  pieces: CartoonPiece[];
  storySeedPlan?: StorySeedPlan;
  raw?: any;
};

type LoadedCollectionResult = {
  collection: CartoonCollection | null;
  storageKey: string | null;
};

type RenderStroke = {
  id: string;
  color: string;
  width: number;
  path: Array<[number, number]>;
};

type SceneBrainSummary = {
  displayName: string;
  subject: string;
  confidence: "low" | "medium" | "high";
  confidenceScore?: number;
  subjectLocked?: boolean;
  family?: string;
  renderFamily?: string;
  alternateSubjects: string[];
  candidates?: Array<{
    type: string;
    score: number;
    family?: string;
    worldVariant?: string;
  }>;
  meaningTags: string[];
  suggestedSetting: string;
  worldFamily?: string;
  worldVariant?: string;
  mood?: string;
  anchorMode?: string;
  fallbackReason?: string;
  preservePolicy?: {
    childWeight: number;
    enhancementWeight: number;
    preserveStrokeShape: boolean;
    preserveImperfectGeometry: boolean;
    preserveRoughLineStyle: boolean;
  };
  missionRelevance: "direct" | "indirect" | "symbolic" | "none";
  missionExplanation: string;
  openingIdea: string;
  lessonAngle: string;
  animationDirection: string;
};

type PreviewStagePalette = {
  skyTop: string;
  skyBottom: string;
  ground: string;
  orb: string;
  labelBg: string;
  labelBorder: string;
  subjectGlow: string;
  worldName: string;
};

type StorySafetyProfile = {
  mood?: string;
  theme?: string;
  motionStyle?: string;
  focus?: string;
  note?: string;
  storyProfileSummary?: {
    favoriteTopic?: string;
    motivator?: string;
    strength?: string;
    calmingSupport?: string;
    communicationMode?: string;
  };
};

const POSSIBLE_COLLECTION_KEYS = [
  "yimma_cartoon_collections",
  "yimma_story_cartoon_collections",
  "yimma_story_collections",
  "story_cartoon_collections",
  "cartoon_collections",
];

function firstString(value: unknown): string {
  if (Array.isArray(value)) return typeof value[0] === "string" ? value[0] : "";
  return typeof value === "string" ? value : "";
}

function safeString(value: unknown, fallback = ""): string {
  return typeof value === "string" && value.trim().length > 0
    ? value.trim()
    : fallback;
}

function formatChoiceLabel(value: string) {
  return safeString(value)
    .split(/[\s_-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function safeId(value: unknown, fallback: string): string {
  if (typeof value === "string" && value.trim()) return value.trim();
  if (typeof value === "number") return String(value);
  return fallback;
}

function isDrawingOriginCollection(collection: CartoonCollection | null): boolean {
  if (!collection) return false;
  if (safeString(collection.raw?.source).toLowerCase() === "drawing") return true;
  if (collection.storySeedPlan?.subjectLabel || collection.storySeedPlan?.drawingEssence) return true;

  return collection.pieces.some((piece) => {
    const raw = piece.raw ?? {};
    return (
      safeString(raw.source).toLowerCase() === "drawing" ||
      safeString(raw.type).toLowerCase() === "drawing" ||
      Array.isArray(raw.strokes) ||
      Array.isArray(raw.miniStrokes)
    );
  });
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

function normalizeMotionStyle(value: unknown): SceneMotionStyle | undefined {
  const normalized = safeString(value).toLowerCase();

  if (
    normalized === "gentle" ||
    normalized === "bounce" ||
    normalized === "drift" ||
    normalized === "hero" ||
    normalized === "sleepy"
  ) {
    return normalized;
  }

  return undefined;
}

function getMotionLabel(style: SceneMotionStyle): string {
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

function extractMotionText(piece: CartoonPiece | null): string {
  if (!piece) return "";

  const raw = piece.raw ?? {};

  return [
    piece.title,
    piece.subtitle,
    piece.prompt,
    raw.motionStyle,
    raw.animationStyle,
    raw.mood,
    raw.tone,
    raw.energy,
    raw.sceneType,
    raw.description,
    raw.label,
    raw.theme,
    raw.setting,
    raw.goal,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

function getSceneMotionStyle(
  piece: CartoonPiece | null,
  fallbackStyle: SceneMotionStyle
): SceneMotionStyle {
  const explicit =
    normalizeMotionStyle(piece?.raw?.motionStyle) ||
    normalizeMotionStyle(piece?.raw?.animationStyle);

  if (explicit) return explicit;

  const text = extractMotionText(piece);

  if (
    text.includes("sleep") ||
    text.includes("sleepy") ||
    text.includes("night") ||
    text.includes("moon") ||
    text.includes("dream") ||
    text.includes("calm") ||
    text.includes("rest")
  ) {
    return "sleepy";
  }

  if (
    text.includes("hero") ||
    text.includes("super") ||
    text.includes("power") ||
    text.includes("brave") ||
    text.includes("strong") ||
    text.includes("victory") ||
    text.includes("king") ||
    text.includes("queen")
  ) {
    return "hero";
  }

  if (
    text.includes("jump") ||
    text.includes("bounce") ||
    text.includes("fun") ||
    text.includes("happy") ||
    text.includes("play") ||
    text.includes("dance") ||
    text.includes("excited")
  ) {
    return "bounce";
  }

  if (
    text.includes("sky") ||
    text.includes("fly") ||
    text.includes("cloud") ||
    text.includes("wind") ||
    text.includes("float") ||
    text.includes("boat") ||
    text.includes("ocean") ||
    text.includes("drift")
  ) {
    return "drift";
  }

  return fallbackStyle;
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

function sanitizeStorySeedPlan(raw: any): StorySeedPlan | undefined {
  if (!raw || typeof raw !== "object") return undefined;

  const mood = normalizeMood(raw.mood) || "calm";
  const theme = normalizeTheme(raw.theme) || "feelings";
  const motionStyle = normalizeMotionStyle(raw.motionStyle) || "gentle";

  return {
    kidName: safeString(raw.kidName) || undefined,
    mood,
    theme,
    motionStyle,
    goal: safeString(raw.goal) || undefined,
    setting: safeString(raw.setting) || undefined,
    title: safeString(raw.title),
    intro: safeString(raw.intro),
    openingLine: safeString(raw.openingLine),
    prompt: safeString(raw.prompt),
    scenePlan: Array.isArray(raw.scenePlan)
      ? raw.scenePlan.map((item: any, index: number) => ({
          title: safeString(item?.title, `Scene ${index + 1}`),
          text: safeString(item?.text),
          motionStyle: normalizeMotionStyle(item?.motionStyle) || motionStyle,
        }))
      : [],
    updatedAt: Number(raw.updatedAt) || Date.now(),
  };
}

function normalizeCollection(raw: any): CartoonCollection {
  const rawPieces = extractRawPieces(raw);
  const pieces = rawPieces.map((piece, index) => normalizePiece(piece, index));

  const title =
    safeString(raw?.title) ||
    safeString(raw?.name) ||
    safeString(raw?.label) ||
    (pieces.length > 0 ? "My Cartoon" : "Cartoon");

  const subtitle =
    safeString(raw?.subtitle) ||
    safeString(raw?.description) ||
    safeString(raw?.storySeed) ||
    undefined;

  return {
    id: safeId(raw?.id, "unknown-cartoon"),
    title,
    subtitle,
    createdAt: raw?.createdAt ?? raw?.updatedAt ?? raw?.timestamp,
    pieces,
    storySeedPlan: sanitizeStorySeedPlan(raw?.storySeedPlan),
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

    const objectValues = Object.values(value);
    for (const entry of objectValues) {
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

async function loadCollectionFromStorage(
  targetId: string
): Promise<LoadedCollectionResult> {
  for (const key of POSSIBLE_COLLECTION_KEYS) {
    try {
      const rawValue = await AsyncStorage.getItem(key);
      if (!rawValue) continue;

      const parsed = JSON.parse(rawValue);
      const match = findCollectionById(parsed, targetId);
      if (match) {
        return {
          collection: match,
          storageKey: key,
        };
      }
    } catch {
      // keep searching
    }
  }

  return {
    collection: null,
    storageKey: null,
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

  const pts = path.map(([x, y]) => {
    const nx = x > 1 ? x / 300 : x;
    const ny = y > 1 ? y / 300 : y;
    return [
      Math.max(0, Math.min(1, nx)) * width,
      Math.max(0, Math.min(1, ny)) * height,
    ] as const;
  });

  if (pts.length === 1) {
    const p = pts[0];
    return `M ${p[0]} ${p[1]} L ${p[0] + 0.01} ${p[1] + 0.01}`;
  }

  let d = `M ${pts[0][0]} ${pts[0][1]}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i];
    const n = pts[i + 1];
    const mx = (p[0] + n[0]) / 2;
    const my = (p[1] + n[1]) / 2;
    d += ` Q ${p[0]} ${p[1]} ${mx} ${my}`;
  }

  const last = pts[pts.length - 1];
  d += ` T ${last[0]} ${last[1]}`;
  return d;
}

function DrawingPreview({
  piece,
  large,
}: {
  piece: CartoonPiece | null;
  large?: boolean;
}) {
  const strokes = useMemo(() => getRenderableStrokes(piece), [piece]);

  if (!piece) {
    return (
      <View style={large ? styles.heroFallback : styles.sceneThumbFallback}>
        <Text
          style={large ? styles.heroFallbackEmoji : styles.sceneThumbFallbackEmoji}
        >
          🎨
        </Text>
        {large ? (
          <Text style={styles.heroFallbackText}>Your story scene preview</Text>
        ) : null}
      </View>
    );
  }

  if (piece.imageUri) {
    return (
      <Image
        source={{ uri: piece.imageUri }}
        style={large ? styles.heroImage : styles.sceneThumb}
        resizeMode="contain"
      />
    );
  }

  if (!strokes.length) {
    return (
      <View style={large ? styles.heroFallback : styles.sceneThumbFallback}>
        <Text
          style={large ? styles.heroFallbackEmoji : styles.sceneThumbFallbackEmoji}
        >
          🎨
        </Text>
        {large ? (
          <Text style={styles.heroFallbackText}>Your story scene preview</Text>
        ) : null}
      </View>
    );
  }

  const width = large ? 320 : 148;
  const height = large ? 220 : 112;

  return (
    <View style={large ? styles.heroDrawWrap : styles.sceneDrawWrap}>
      <Svg width="100%" height="100%" viewBox={`0 0 ${width} ${height}`}>
        {strokes.map((stroke) => {
          const d = pointsToSvgPath(stroke.path, width, height);
          if (!d) return null;

          const strokeWidth = large
            ? Math.max(2.5, Math.min(10, stroke.width * 0.42))
            : Math.max(1.4, Math.min(5, stroke.width * 0.22));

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

function joinNames(parts: string[]): string {
  const clean = parts.filter(Boolean);
  if (clean.length === 0) return "";
  if (clean.length === 1) return clean[0];
  if (clean.length === 2) return `${clean[0]} and ${clean[1]}`;
  return `${clean.slice(0, -1).join(", ")}, and ${clean[clean.length - 1]}`;
}

function normalizeSubject(value: unknown): string {
  const v = safeString(value).toLowerCase();
  if (!v) return "";
  if (v === "face") return "person";
  if (v.startsWith("drawing:")) return normalizeSubject(v.replace("drawing:", "").trim());
  return v;
}

function pieceSubject(piece: CartoonPiece): string {
  const raw = piece.raw ?? {};
  return (
    normalizeSubject(raw?.subjectLabel) ||
    normalizeSubject(raw?.subjectGuess) ||
    normalizeSubject(raw?.label) ||
    normalizeSubject(raw?.type) ||
    ""
  );
}

function inferPrimarySubject(collection: CartoonCollection): string {
  const counts = new Map<string, number>();

  for (const piece of collection.pieces) {
    const subject = pieceSubject(piece);
    if (!subject || subject === "unknown") continue;
    counts.set(subject, (counts.get(subject) || 0) + 1);
  }

  let best = "";
  let bestCount = 0;

  for (const [subject, count] of counts.entries()) {
    if (count > bestCount) {
      best = subject;
      bestCount = count;
    }
  }

  return best;
}

function humanize(value: string): string {
  return value
    .split(/[\s_-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function subjectDisplay(subject: string): string {
  if (!subject || subject === "unknown") return "Special Drawing";
  return humanize(subject);
}

function inferSettingFromSubject(subject: string): string {
  switch (subject) {
    case "house":
      return "home";
    case "person":
      return "bedroom";
    case "flower":
    case "tree":
    case "butterfly":
    case "rainbow":
    case "mountain":
      return "park";
    case "cloud":
    case "sun":
    case "balloon":
    case "bird":
      return "outdoor_sky";
    case "waves":
    case "wave":
    case "fish":
      return "calm_space";
    case "heart":
      return "bedroom";
    case "star":
    case "moon":
      return "bedtime_room";
    case "book":
      return "classroom";
    default:
      return "calm_space";
  }
}

function prettySetting(setting: string): string {
  switch (setting) {
    case "home":
      return "home";
    case "bedroom":
      return "the bedroom";
    case "park":
      return "the park";
    case "outdoor_sky":
      return "the open sky";
    case "calm_space":
      return "a calm space";
    case "bedtime_room":
      return "a bedtime room";
    case "classroom":
      return "the classroom";
    default:
      return safeString(setting, "a gentle place");
  }
}

function getStoryCharacterName(collection: CartoonCollection): string {
  const seedName = safeString(collection.storySeedPlan?.kidName);
  if (seedName) return seedName;
  return "A little explorer";
}

function getStoryMoodWord(mood: Mood | undefined): string {
  switch (mood) {
    case "happy":
      return "joyful";
    case "brave":
      return "brave";
    case "curious":
      return "curious";
    case "sleepy":
      return "sleepy";
    case "calm":
    default:
      return "gentle";
  }
}

function getThemeFocus(theme: Theme | undefined): string {
  switch (theme) {
    case "friendship":
      return "making and caring for friends";
    case "school":
      return "learning and growing";
    case "feelings":
      return "understanding feelings";
    case "bedtime":
      return "getting ready for rest";
    case "sharing":
      return "sharing with others";
    default:
      return "kind everyday moments";
  }
}

function bestMeaningTag(sceneBrain: SceneBrainSummary | null): string {
  if (!sceneBrain) return "";
  return sceneBrain.meaningTags.find(Boolean) || "";
}

function buildStoryIntro(
  collection: CartoonCollection,
  heroBrain: SceneBrainSummary | null,
  dominantSetting: string
): string {
  const seed = collection.storySeedPlan;
  if (safeString(seed?.intro)) return safeString(seed?.intro);

  const mainName = getStoryCharacterName(collection);
  const firstTwo = collection.pieces.slice(0, 2).map((piece) => piece.title);
  const characters = joinNames(firstTwo);
  const moodWord = getStoryMoodWord(seed?.mood);
  const themeFocus = getThemeFocus(seed?.theme);
  const place = prettySetting(dominantSetting);
  const goal = safeString(seed?.goal);

  if (heroBrain) {
    const firstMeaning = bestMeaningTag(heroBrain) || "expression";
    const missionText =
      heroBrain.missionRelevance !== "none"
        ? ` ${heroBrain.missionExplanation}`
        : "";

    if (heroBrain.subject !== "unknown" && heroBrain.confidence !== "low") {
      if (goal) {
        return `${mainName} steps into ${place}. The drawing is understood as ${heroBrain.displayName.toLowerCase()}, carrying ideas of ${firstMeaning}, and the story grows into a ${moodWord} journey about ${themeFocus} while gently moving toward ${goal}.${missionText}`;
      }

      return `${mainName} steps into ${place}. The drawing is understood as ${heroBrain.displayName.toLowerCase()}, carrying ideas of ${firstMeaning}, and the story grows into a ${moodWord} journey about ${themeFocus}.${missionText}`;
    }

    if (goal) {
      return `${mainName} steps into ${place}. The drawing becomes the hero of the story, carrying ideas of ${firstMeaning}, and the world begins to form around it in a ${moodWord} journey about ${themeFocus} while gently moving toward ${goal}.${missionText}`;
    }

    return `${mainName} steps into ${place}. The drawing becomes the hero of the story, carrying ideas of ${firstMeaning}, and the world begins to form around it in a ${moodWord} journey about ${themeFocus}.${missionText}`;
  }

  if (characters) {
    if (goal) {
      return `${mainName} steps into ${place} with ${characters}. It is the start of a ${moodWord} story about ${themeFocus}, gently moving toward ${goal}.`;
    }
    return `${mainName} steps into ${place} with ${characters}. It is the start of a ${moodWord} story about ${themeFocus}.`;
  }

  if (goal) {
    return `${mainName} begins a ${moodWord} story in ${place} about ${themeFocus}, gently moving toward ${goal}.`;
  }

  return `${mainName} begins a ${moodWord} story in ${place} about ${themeFocus}.`;
}

function buildStoryMood(
  collection: CartoonCollection,
  sceneBrains: SceneBrainSummary[]
): string {
  const seed = collection.storySeedPlan;
  const mood = seed?.mood;
  const theme = seed?.theme;

  if (mood === "sleepy" || theme === "bedtime") return "Calm and dreamy";
  if (mood === "happy") return "Bright and playful";
  if (mood === "brave") return "Bold and brave";
  if (mood === "curious") return "Curious and adventurous";
  if (theme === "school") return "Learning journey";
  if (theme === "friendship") return "Warm and friendly";

  const hasGrowth = sceneBrains.some((brain) => brain.meaningTags.includes("growth"));
  const hasCalm = sceneBrains.some((brain) => brain.meaningTags.includes("calm"));
  const hasHope = sceneBrains.some((brain) => brain.meaningTags.includes("hope"));

  if (hasGrowth) return "Growth journey";
  if (hasCalm) return "Calm and steady";
  if (hasHope) return "Hopeful and imaginative";

  return "Imaginative cartoon";
}

function buildStoryPromise(
  collection: CartoonCollection,
  heroBrain: SceneBrainSummary | null,
  sceneBrains: SceneBrainSummary[],
  dominantSetting: string
): string {
  const total = collection.pieces.length;
  const goal = safeString(collection.storySeedPlan?.goal);
  const dominantMeaning = sceneBrains.flatMap((brain) => brain.meaningTags)[0] || "";
  const place = prettySetting(dominantSetting);

  if (heroBrain && goal) {
    if (heroBrain.subject !== "unknown" && heroBrain.confidence !== "low") {
      return `This preview turns the drawings into one story world in ${place}. It begins with ${heroBrain.displayName.toLowerCase()}, builds around ${dominantMeaning || "the drawing's meaning"}, and gently moves toward ${goal}.`;
    }

    return `This preview turns the drawings into one story world in ${place}. It treats your child's drawing as the main hero, builds around ${dominantMeaning || "its meaning"}, and gently moves toward ${goal}.`;
  }

  if (heroBrain) {
    if (heroBrain.subject !== "unknown" && heroBrain.confidence !== "low") {
      return `This preview turns the drawings into one story world in ${place}. It begins with ${heroBrain.displayName.toLowerCase()} and builds around ${dominantMeaning || "the drawing's meaning"}.`;
    }

    return `This preview turns the drawings into one story world in ${place}. It keeps your child's drawing at the center and builds a meaningful story around it.`;
  }

  if (goal) {
    return `This preview shows how the drawings connect into one story that moves toward ${goal}.`;
  }

  if (total <= 1) {
    return "This preview shows how one drawing becomes the opening of a fuller story world.";
  }

  if (total === 2) {
    return "This preview shows how two drawings connect into a beginning and ending.";
  }

  return "This preview shows how multiple drawings connect into a true beginning, middle, and ending.";
}

function buildSceneRoleText(index: number, total: number): string {
  if (total <= 1) return "Whole story";
  if (index === 0) return "Beginning";
  if (index === total - 1) return "Ending";
  return "Middle";
}

function getSceneHeroName(piece: CartoonPiece, sceneBrain: SceneBrainSummary | null): string {
  const fallbackPieceName = safeString(piece.title, `Scene`);
  const fallbackSubject = pieceSubject(piece);

  if (sceneBrain?.subject && sceneBrain.subject !== "unknown" && sceneBrain.confidence !== "low") {
    return sceneBrain.displayName.toLowerCase();
  }

  if (fallbackSubject && fallbackSubject !== "unknown") {
    return subjectDisplay(fallbackSubject).toLowerCase();
  }

  if (
    fallbackPieceName &&
    fallbackPieceName.toLowerCase() !== "drawing" &&
    fallbackPieceName.toLowerCase() !== "scene"
  ) {
    return fallbackPieceName.toLowerCase();
  }

  return "special drawing";
}

function buildSceneNarrativeLine(
  collection: CartoonCollection,
  piece: CartoonPiece,
  index: number,
  total: number,
  motionStyle: SceneMotionStyle,
  sceneBrain: SceneBrainSummary | null,
  dominantSetting: string
): string {
  const seed = collection.storySeedPlan;
  const mainName = getStoryCharacterName(collection);
  const goal = safeString(seed?.goal);
  const moodWord = getStoryMoodWord(seed?.mood);
  const setting = prettySetting(
    safeString(piece.raw?.setting) || sceneBrain?.suggestedSetting || dominantSetting
  );

  const pieceDetail =
    safeString(piece.subtitle) ||
    safeString(piece.prompt) ||
    safeString(piece.raw?.description);

  const subjectText = getSceneHeroName(piece, sceneBrain);
  const firstMeaning = bestMeaningTag(sceneBrain);
  const meaningLine = firstMeaning ? ` It carries a sense of ${firstMeaning}.` : "";

  if (total <= 1) {
    if (pieceDetail) {
      return `${mainName} looks closely at the ${subjectText} in ${setting}. ${pieceDetail}${meaningLine}`;
    }

    return `${mainName} looks closely at the ${subjectText} in ${setting}. The ${subjectText} becomes the center of this ${moodWord} story moment.${meaningLine}`;
  }

  if (index === 0) {
    if (pieceDetail) {
      return `${mainName} arrives in ${setting} and first notices the ${subjectText}. ${pieceDetail}${meaningLine}`;
    }

    return `${mainName} arrives in ${setting} and first notices the ${subjectText}. The ${subjectText} helps the story begin with a clear focus.${meaningLine}`;
  }

  if (index === total - 1) {
    if (goal) {
      if (pieceDetail) {
        return `The ${subjectText} helps ${mainName} reach ${goal}. ${pieceDetail}${meaningLine}`;
      }

      return `The ${subjectText} helps ${mainName} reach ${goal}. The story settles into a warm and ${moodWord} ending.${meaningLine}`;
    }

    if (pieceDetail) {
      return `The ${subjectText} helps bring the story to a warm ending in ${setting}. ${pieceDetail}${meaningLine}`;
    }

    return `The ${subjectText} helps bring the story to a warm ending in ${setting}.${meaningLine}`;
  }

  if (motionStyle === "hero") {
    return pieceDetail
      ? `The ${subjectText} becomes an important turning point. ${pieceDetail}${meaningLine}`
      : `The ${subjectText} becomes an important turning point. ${mainName} interacts with it in a strong and confident way.${meaningLine}`;
  }

  if (motionStyle === "sleepy") {
    return pieceDetail
      ? `The ${subjectText} slows the story into a soft moment. ${pieceDetail}${meaningLine}`
      : `The ${subjectText} slows the story into a soft moment. ${mainName} pauses and feels relaxed.${meaningLine}`;
  }

  if (motionStyle === "bounce") {
    return pieceDetail
      ? `The ${subjectText} adds playful energy to the journey. ${pieceDetail}${meaningLine}`
      : `The ${subjectText} adds playful energy to the journey. ${mainName} enjoys interacting with it.${meaningLine}`;
  }

  if (motionStyle === "drift") {
    return pieceDetail
      ? `The ${subjectText} opens a more curious part of the story. ${pieceDetail}${meaningLine}`
      : `The ${subjectText} opens a more curious part of the story. ${mainName} explores it gently.${meaningLine}`;
  }

  return pieceDetail
    ? `The ${subjectText} keeps the story moving forward. ${pieceDetail}${meaningLine}`
    : `${mainName} continues through the story with the ${subjectText}, staying engaged in the moment.${meaningLine}`;
}

function buildSceneCaptionLine(
  collection: CartoonCollection,
  piece: CartoonPiece,
  index: number,
  total: number,
  sceneBrain: SceneBrainSummary | null
): string {
  const fallbackPieceName = safeString(piece.title, `Scene ${index + 1}`);
  const fallbackSubject = pieceSubject(piece);

  const pieceName =
    sceneBrain?.subject && sceneBrain.subject !== "unknown" && sceneBrain.confidence !== "low"
      ? sceneBrain.displayName
      : fallbackSubject && fallbackSubject !== "unknown"
      ? subjectDisplay(fallbackSubject)
      : fallbackPieceName && fallbackPieceName.toLowerCase() !== "drawing"
      ? fallbackPieceName
      : "Special Drawing";

  const goal = safeString(collection.storySeedPlan?.goal);
  const firstMeaning = bestMeaningTag(sceneBrain);

  if (total <= 1) {
    return firstMeaning
      ? `${pieceName} comes to life through ${firstMeaning}.`
      : `${pieceName} comes to life.`;
  }
  if (index === 0) {
    return firstMeaning
      ? `${pieceName} begins the story through ${firstMeaning}.`
      : `${pieceName} begins the story.`;
  }
  if (index === total - 1 && goal) return `${pieceName} helps reach ${goal}.`;
  if (index === total - 1) return `${pieceName} brings the story home.`;
  return `${pieceName} keeps the adventure going.`;
}

function buildSceneBrainSummary(
  collection: CartoonCollection,
  piece: CartoonPiece
): SceneBrainSummary {
  const renderableStrokes = getRenderableStrokes(piece);
  const result = analyzeDrawing({
    title: piece.title,
    subtitle: piece.subtitle,
    prompt: piece.prompt,
    labels: Array.isArray(piece.raw?.labels) ? piece.raw.labels : undefined,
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

  return {
    displayName: result.displayName,
    subject: result.subject,
    confidence: result.confidence,
    confidenceScore: result.confidenceScore,
    subjectLocked: result.subjectLocked,
    family: result.family,
    renderFamily: result.renderFamily,
    alternateSubjects: result.alternateSubjects,
    candidates: result.candidates,
    meaningTags: result.meaningTags,
    suggestedSetting: result.suggestedSetting,
    worldFamily: result.worldFamily,
    worldVariant: result.worldVariant,
    mood: result.mood,
    anchorMode: result.anchorMode,
    fallbackReason: result.fallbackReason,
    preservePolicy: result.preservePolicy,
    missionRelevance: result.missionBridge.relevance,
    missionExplanation: result.missionBridge.explanation,
    openingIdea: result.storySeed.openingIdea,
    lessonAngle: result.storySeed.lessonAngle,
    animationDirection: result.storySeed.animationDirection,
  };
}

function chooseDominantSetting(
  collection: CartoonCollection,
  sceneBrains: SceneBrainSummary[]
): string {
  const explicit = safeString(collection.storySeedPlan?.setting);
  const primarySubject = inferPrimarySubject(collection);
  const subjectBased = inferSettingFromSubject(primarySubject);

  if (explicit && explicit !== "calm_space") return explicit;
  if (explicit === "calm_space" && subjectBased && subjectBased !== "calm_space") {
    return subjectBased;
  }

  const counts = new Map<string, number>();
  for (const brain of sceneBrains) {
    const setting = safeString(brain.suggestedSetting);
    if (!setting) continue;
    counts.set(setting, (counts.get(setting) || 0) + 1);
  }

  let best = "";
  let bestCount = 0;
  for (const [setting, count] of counts.entries()) {
    if (count > bestCount) {
      best = setting;
      bestCount = count;
    }
  }

  if (best) return best;
  return subjectBased;
}

function buildPreviewStagePalette(
  setting: string,
  subject: string,
  worldFamily?: string,
  worldVariant?: string
): PreviewStagePalette {
  const world = safeString(worldFamily).toLowerCase();
  const variant = safeString(worldVariant).toLowerCase();

  if (
    world === "underwater_world" ||
    variant.includes("underwater") ||
    variant === "fish" ||
    subject === "fish"
  ) {
    return {
      skyTop: "#0F766E",
      skyBottom: "#67E8F9",
      ground: "#164E63",
      orb: "#CFFAFE",
      labelBg: "rgba(240,253,250,0.92)",
      labelBorder: "#5EEAD4",
      subjectGlow: "rgba(45,212,191,0.24)",
      worldName: "Underwater world",
    };
  }

  if (
    world === "space_world" ||
    world === "outer_space_world" ||
    variant.includes("space") ||
    variant === "rocket" ||
    subject === "rocket"
  ) {
    return {
      skyTop: "#1E1B4B",
      skyBottom: "#1D4ED8",
      ground: "#312E81",
      orb: "#FDE68A",
      labelBg: "rgba(238,242,255,0.92)",
      labelBorder: "#818CF8",
      subjectGlow: "rgba(129,140,248,0.24)",
      worldName: "Space world",
    };
  }

  if (
    world === "magic_world" ||
    variant.includes("magic") ||
    subject === "abstract_magic"
  ) {
    return {
      skyTop: "#4338CA",
      skyBottom: "#C084FC",
      ground: "#7C3AED",
      orb: "#F9A8D4",
      labelBg: "rgba(250,245,255,0.92)",
      labelBorder: "#C084FC",
      subjectGlow: "rgba(192,132,252,0.24)",
      worldName: "Magic world",
    };
  }

  if (
    world === "sky_travel_world" ||
    variant === "plane" ||
    subject === "plane"
  ) {
    return {
      skyTop: "#38BDF8",
      skyBottom: "#FEFCE8",
      ground: "#BAE6FD",
      orb: "#FDE68A",
      labelBg: "rgba(255,255,255,0.92)",
      labelBorder: "#7DD3FC",
      subjectGlow: "rgba(125,211,252,0.28)",
      worldName: "Sky travel world",
    };
  }

  if (
    setting === "outdoor_sky" ||
    world === "sky_world" ||
    subject === "cloud" ||
    subject === "sun" ||
    subject === "balloon" ||
    subject === "bird"
  ) {
    return {
      skyTop: "#BFDBFE",
      skyBottom: "#E0F2FE",
      ground: "#BAE6FD",
      orb: "#FDE68A",
      labelBg: "rgba(255,255,255,0.92)",
      labelBorder: "#BFDBFE",
      subjectGlow: "rgba(147,197,253,0.32)",
      worldName: "Open sky",
    };
  }

  if (
    setting === "park" ||
    subject === "tree" ||
    subject === "flower" ||
    subject === "butterfly" ||
    subject === "rainbow" ||
    subject === "mountain"
  ) {
    return {
      skyTop: "#DCFCE7",
      skyBottom: "#ECFCCB",
      ground: "#BBF7D0",
      orb: "#FDE68A",
      labelBg: "rgba(255,255,255,0.92)",
      labelBorder: "#BBF7D0",
      subjectGlow: "rgba(74,222,128,0.24)",
      worldName: "Park world",
    };
  }

  if (
    setting === "bedroom" ||
    setting === "home" ||
    subject === "person" ||
    subject === "heart" ||
    subject === "house"
  ) {
    return {
      skyTop: "#FCE7F3",
      skyBottom: "#F3E8FF",
      ground: "#E9D5FF",
      orb: "#FBCFE8",
      labelBg: "rgba(255,255,255,0.94)",
      labelBorder: "#E9D5FF",
      subjectGlow: "rgba(244,114,182,0.18)",
      worldName: setting === "home" ? "Home world" : "Bedroom world",
    };
  }

  if (
    setting === "bedtime_room" ||
    subject === "star" ||
    subject === "moon"
  ) {
    return {
      skyTop: "#C7D2FE",
      skyBottom: "#DDD6FE",
      ground: "#BFDBFE",
      orb: "#FDE68A",
      labelBg: "rgba(255,255,255,0.92)",
      labelBorder: "#C7D2FE",
      subjectGlow: "rgba(129,140,248,0.22)",
      worldName: "Bedtime world",
    };
  }

  if (setting === "classroom" || subject === "book") {
    return {
      skyTop: "#FEF3C7",
      skyBottom: "#FDE68A",
      ground: "#FCD34D",
      orb: "#FB923C",
      labelBg: "rgba(255,255,255,0.92)",
      labelBorder: "#FDE68A",
      subjectGlow: "rgba(251,191,36,0.18)",
      worldName: "Learning world",
    };
  }

  return {
    skyTop: "#DCEEFF",
    skyBottom: "#EAF6FF",
    ground: "#D9F99D",
    orb: "#FDE68A",
    labelBg: "rgba(255,255,255,0.92)",
    labelBorder: "#D1D5DB",
    subjectGlow: "rgba(99,102,241,0.14)",
    worldName: "Calm world",
  };
}

function buildPlaybackCollection(
  collection: CartoonCollection
): CartoonCollection {
  const seed = collection.storySeedPlan;
  const drawingFirst = isDrawingOriginCollection(collection);
  const fallbackMotion = seed?.motionStyle || "gentle";
  const total = collection.pieces.length;
  const primarySubject = inferPrimarySubject(collection);
  const rawSceneBrains = collection.pieces.map((piece) =>
    buildSceneBrainSummary(collection, piece)
  );
  const dominantSetting = chooseDominantSetting(collection, rawSceneBrains);

  const pieces = collection.pieces.map((piece, index) => {
    const motionStyle = getSceneMotionStyle(piece, fallbackMotion);
    const role = buildSceneRoleText(index, total);
    const sceneBrain = rawSceneBrains[index];
    const storyLine = buildSceneNarrativeLine(
      collection,
      piece,
      index,
      total,
      motionStyle,
      sceneBrain,
      dominantSetting
    );
    const caption = buildSceneCaptionLine(
      collection,
      piece,
      index,
      total,
      sceneBrain
    );
    const raw = piece.raw && typeof piece.raw === "object" ? piece.raw : {};
    const subject = drawingFirst
      ? normalizeSubject(seed?.subjectLabel) ||
        pieceSubject(piece) ||
        primarySubject ||
        sceneBrain?.subject ||
        ""
      : sceneBrain?.subject || pieceSubject(piece) || primarySubject || "";
    const displaySubject = drawingFirst
      ? subjectDisplay(subject)
      : sceneBrain?.displayName || undefined;

    return {
      ...piece,
      subtitle: storyLine,
      raw: {
        ...raw,
        sceneIndex: index,
        totalScenes: total,
        sceneRole: role,
        motionStyle,
        animationStyle: motionStyle,
        mood: seed?.mood || raw?.mood,
        theme: seed?.theme || raw?.theme,
        setting:
          safeString(raw?.setting) ||
          sceneBrain?.suggestedSetting ||
          dominantSetting ||
          raw?.setting,
        goal: seed?.goal || raw?.goal,
        subjectLabel: raw?.subjectLabel || subject || undefined,
        sceneSubject: subject || undefined,
        primarySubject: primarySubject || undefined,
        storyLine,
        sceneText: storyLine,
        sceneCaption: caption,
        caption,
        interpretedSubject: displaySubject,
        interpretedConfidence: drawingFirst ? "high" : sceneBrain?.confidence || undefined,
        interpretedConfidenceScore: drawingFirst ? 1 : sceneBrain?.confidenceScore,
        interpretedSubjectLocked: drawingFirst ? true : sceneBrain?.subjectLocked,
        interpretedFamily: drawingFirst ? undefined : sceneBrain?.family,
        interpretedRenderFamily: drawingFirst ? undefined : sceneBrain?.renderFamily,
        interpretedCandidates: drawingFirst ? [] : sceneBrain?.candidates || [],
        interpretedAlternateSubjects: drawingFirst ? [] : sceneBrain?.alternateSubjects || [],
        interpretedMeaningTags:
          drawingFirst && Array.isArray(seed?.recognizedSubjects) && seed?.recognizedSubjects.length
            ? seed.recognizedSubjects
            : sceneBrain?.meaningTags || [],
        interpretedSetting:
          drawingFirst
            ? safeString(seed?.sceneCompletion?.worldTag) || safeString(seed?.setting) || dominantSetting || undefined
            : sceneBrain?.suggestedSetting || undefined,
        interpretedWorldFamily: drawingFirst ? undefined : sceneBrain?.worldFamily,
        interpretedWorldVariant: drawingFirst ? undefined : sceneBrain?.worldVariant,
        interpretedMood: drawingFirst ? undefined : sceneBrain?.mood,
        interpretedAnchorMode: drawingFirst ? undefined : sceneBrain?.anchorMode,
        interpretedFallbackReason: drawingFirst ? undefined : sceneBrain?.fallbackReason,
        interpretedPreservePolicy: drawingFirst ? undefined : sceneBrain?.preservePolicy,
        interpretedMissionExplanation:
          drawingFirst
            ? "This story grows from the child's current drawing."
            : sceneBrain?.missionExplanation || undefined,
        interpretedMissionRelevance: drawingFirst ? "direct" : sceneBrain?.missionRelevance || undefined,
        dominantPreviewSetting: dominantSetting || undefined,
      },
    };
  });

  const rawCollection =
    collection.raw && typeof collection.raw === "object" ? collection.raw : {};

  const rawPieces = pieces.map((piece) => ({
    ...(piece.raw && typeof piece.raw === "object" ? piece.raw : {}),
    id: piece.id,
    title: piece.title,
    subtitle: piece.subtitle,
    imageUri: piece.imageUri,
    prompt: piece.prompt,
  }));

  return {
    ...collection,
    subtitle: seed?.intro || collection.subtitle,
    pieces,
    raw: {
      ...rawCollection,
      pieces: rawPieces,
      scenes: rawPieces,
      storySeedPlan: seed,
      primarySubject: primarySubject || undefined,
      resolvedSetting: dominantSetting || undefined,
      animationPrepared: true,
      storyNarrativeReady: true,
    },
  };
}

async function saveCollectionToStorage(
  storageKey: string | null,
  updatedCollection: CartoonCollection
): Promise<void> {
  if (!storageKey) return;

  try {
    const rawValue = await AsyncStorage.getItem(storageKey);
    if (!rawValue) return;

    const parsed = JSON.parse(rawValue);

    if (Array.isArray(parsed)) {
      const updated = parsed.map((item: any) =>
        safeId(item?.id, "") === updatedCollection.id
          ? {
              ...(item && typeof item === "object" ? item : {}),
              ...(updatedCollection.raw && typeof updatedCollection.raw === "object"
                ? updatedCollection.raw
                : {}),
              id: updatedCollection.id,
              title: updatedCollection.title,
              subtitle: updatedCollection.subtitle,
              createdAt: updatedCollection.createdAt,
              storySeedPlan: updatedCollection.storySeedPlan,
              pieces: updatedCollection.pieces.map((piece) => ({
                ...(piece.raw && typeof piece.raw === "object" ? piece.raw : {}),
                id: piece.id,
                title: piece.title,
                subtitle: piece.subtitle,
                imageUri: piece.imageUri,
                prompt: piece.prompt,
              })),
            }
          : item
      );

      await AsyncStorage.setItem(storageKey, JSON.stringify(updated));
      return;
    }

    if (parsed && typeof parsed === "object") {
      if (safeId((parsed as any)?.id, "") === updatedCollection.id) {
        const updatedObject = {
          ...parsed,
          ...(updatedCollection.raw && typeof updatedCollection.raw === "object"
            ? updatedCollection.raw
            : {}),
          id: updatedCollection.id,
          title: updatedCollection.title,
          subtitle: updatedCollection.subtitle,
          createdAt: updatedCollection.createdAt,
          storySeedPlan: updatedCollection.storySeedPlan,
          pieces: updatedCollection.pieces.map((piece) => ({
            ...(piece.raw && typeof piece.raw === "object" ? piece.raw : {}),
            id: piece.id,
            title: piece.title,
            subtitle: piece.subtitle,
            imageUri: piece.imageUri,
            prompt: piece.prompt,
          })),
        };

        await AsyncStorage.setItem(storageKey, JSON.stringify(updatedObject));
        return;
      }

      const updatedObject: Record<string, any> = { ...parsed };
      let changed = false;

      for (const key of Object.keys(updatedObject)) {
        const entry = updatedObject[key];

        if (Array.isArray(entry)) {
          const nextEntry = entry.map((item: any) => {
            if (safeId(item?.id, "") !== updatedCollection.id) return item;

            changed = true;

            return {
              ...(item && typeof item === "object" ? item : {}),
              ...(updatedCollection.raw && typeof updatedCollection.raw === "object"
                ? updatedCollection.raw
                : {}),
              id: updatedCollection.id,
              title: updatedCollection.title,
              subtitle: updatedCollection.subtitle,
              createdAt: updatedCollection.createdAt,
              storySeedPlan: updatedCollection.storySeedPlan,
              pieces: updatedCollection.pieces.map((piece) => ({
                ...(piece.raw && typeof piece.raw === "object" ? piece.raw : {}),
                id: piece.id,
                title: piece.title,
                subtitle: piece.subtitle,
                imageUri: piece.imageUri,
                prompt: piece.prompt,
              })),
            };
          });

          updatedObject[key] = nextEntry;
        }
      }

      if (changed) {
        await AsyncStorage.setItem(storageKey, JSON.stringify(updatedObject));
      }
    }
  } catch {
    // preserve flow even if save fails
  }
}

function buildKidStartLine(
  preparedCollection: CartoonCollection,
  heroBrain: SceneBrainSummary | null
): string {
  const subject =
    heroBrain?.displayName ||
    subjectDisplay(inferPrimarySubject(preparedCollection)) ||
    "Drawing";

  const meaning = bestMeaningTag(heroBrain);
  const goal = safeString(preparedCollection.storySeedPlan?.goal);

  if (meaning && goal) {
    return `${subject} begins a story about ${meaning} and gently moves toward ${goal}.`;
  }

  if (meaning) {
    return `${subject} begins a story about ${meaning}.`;
  }

  if (goal) {
    return `${subject} begins a story that gently moves toward ${goal}.`;
  }

  return `${subject} begins the story.`;
}

function formatBrainScore(value?: number): string {
  if (typeof value !== "number" || !Number.isFinite(value)) return "n/a";
  return `${Math.round(Math.max(0, Math.min(1, value)) * 100)}%`;
}

function buildDrawingFirstKidLine(
  preparedCollection: CartoonCollection,
  heroBrain: SceneBrainSummary | null
): string {
  const subject =
    heroBrain?.displayName ||
    safeString(preparedCollection.storySeedPlan?.subjectLabel) ||
    subjectDisplay(inferPrimarySubject(preparedCollection)) ||
    "Drawing";
  const completion = preparedCollection.storySeedPlan?.sceneCompletion;
  const feeling = safeString(completion?.feelingLine);

  if (feeling) return `${subject} comes alive. ${feeling}`;
  return `${subject} comes alive in its own story world.`;
}

function buildDrawingFirstPromise(
  preparedCollection: CartoonCollection,
  heroBrain: SceneBrainSummary | null
): string {
  const subject =
    heroBrain?.displayName ||
    safeString(preparedCollection.storySeedPlan?.subjectLabel) ||
    subjectDisplay(inferPrimarySubject(preparedCollection)) ||
    "Drawing";
  const completion = preparedCollection.storySeedPlan?.sceneCompletion;
  const elements = Array.isArray(completion?.elements)
    ? Array.from(
        new Set(
          completion.elements
            .map((item) => safeString(item))
            .filter(Boolean)
        )
      ).slice(0, 4)
    : [];
  const storyLine = safeString(completion?.storyLine);

  if (storyLine) return storyLine;

  if (elements.length) {
    return `${subject} stays at the center while ${elements.join(", ")} help the story world grow around it.`;
  }

  return `${subject} begins a fuller story world that grows from the child's own drawing.`;
}

export default function StoryPreviewScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<PreviewParams>();

  const [loading, setLoading] = useState(true);
  const [collection, setCollection] = useState<CartoonCollection | null>(null);
  const [storageKey, setStorageKey] = useState<string | null>(null);
  const [showCaregiverTools, setShowCaregiverTools] = useState(false);

  const collectionId = useMemo(() => {
    return (
      firstString(params.id) ||
      firstString(params.collectionId) ||
      firstString(params.cartoonId) ||
      firstString(params.storyId)
    );
  }, [params]);

  const preparedCollection = useMemo(() => {
    if (!collection) return null;
    return buildPlaybackCollection(collection);
  }, [collection]);

  const drawingFirstPreview = useMemo(() => {
    return isDrawingOriginCollection(preparedCollection);
  }, [preparedCollection]);

  const sceneBrains = useMemo(() => {
    if (!preparedCollection) return [];

    return preparedCollection.pieces.map((piece) => ({
      displayName: safeString(
        piece.raw?.interpretedSubject,
        subjectDisplay(piece.raw?.sceneSubject || pieceSubject(piece))
      ),
      subject: safeString(piece.raw?.sceneSubject, pieceSubject(piece)),
      confidence:
        piece.raw?.interpretedConfidence === "high" ||
        piece.raw?.interpretedConfidence === "medium" ||
        piece.raw?.interpretedConfidence === "low"
          ? piece.raw.interpretedConfidence
          : "low",
      confidenceScore:
        typeof piece.raw?.interpretedConfidenceScore === "number"
          ? piece.raw.interpretedConfidenceScore
          : undefined,
      subjectLocked: piece.raw?.interpretedSubjectLocked === true,
      family: safeString(piece.raw?.interpretedFamily) || undefined,
      renderFamily: safeString(piece.raw?.interpretedRenderFamily) || undefined,
      alternateSubjects: Array.isArray(piece.raw?.interpretedAlternateSubjects)
        ? piece.raw.interpretedAlternateSubjects.filter((item: unknown) => typeof item === "string")
        : [],
      candidates: Array.isArray(piece.raw?.interpretedCandidates)
        ? piece.raw.interpretedCandidates
            .map((item: any) =>
              item && typeof item === "object"
                ? {
                    type: safeString(item.type),
                    score: typeof item.score === "number" ? item.score : 0,
                    family: safeString(item.family) || undefined,
                    worldVariant: safeString(item.worldVariant) || undefined,
                  }
                : null
            )
            .filter(Boolean) as any
        : [],
      meaningTags: Array.isArray(piece.raw?.interpretedMeaningTags)
        ? piece.raw.interpretedMeaningTags
        : [],
      suggestedSetting:
        safeString(piece.raw?.interpretedSetting) ||
        safeString(piece.raw?.setting) ||
        "calm_space",
      worldFamily: safeString(piece.raw?.interpretedWorldFamily) || undefined,
      worldVariant: safeString(piece.raw?.interpretedWorldVariant) || undefined,
      mood: safeString(piece.raw?.interpretedMood) || undefined,
      anchorMode: safeString(piece.raw?.interpretedAnchorMode) || undefined,
      fallbackReason: safeString(piece.raw?.interpretedFallbackReason) || undefined,
      preservePolicy:
        piece.raw?.interpretedPreservePolicy &&
        typeof piece.raw.interpretedPreservePolicy === "object"
          ? piece.raw.interpretedPreservePolicy
          : undefined,
      missionRelevance:
        safeString(piece.raw?.interpretedMissionRelevance) === "direct" ||
        safeString(piece.raw?.interpretedMissionRelevance) === "indirect" ||
        safeString(piece.raw?.interpretedMissionRelevance) === "symbolic" ||
        safeString(piece.raw?.interpretedMissionRelevance) === "none"
          ? (piece.raw?.interpretedMissionRelevance as
              | "direct"
              | "indirect"
              | "symbolic"
              | "none")
          : "none",
      missionExplanation: safeString(piece.raw?.interpretedMissionExplanation),
      openingIdea: "",
      lessonAngle: "",
      animationDirection: "",
    }));
  }, [preparedCollection]);

  const heroPiece = useMemo(() => {
    return preparedCollection?.pieces?.[0] ?? null;
  }, [preparedCollection]);

  const heroBrain = useMemo(() => {
    return sceneBrains.length ? sceneBrains[0] : null;
  }, [sceneBrains]);

  const dominantSetting = useMemo(() => {
    if (!preparedCollection) return "calm_space";
    return (
      safeString(preparedCollection.raw?.resolvedSetting) ||
      chooseDominantSetting(preparedCollection, sceneBrains) ||
      "calm_space"
    );
  }, [preparedCollection, sceneBrains]);

  const dominantSubject = useMemo(() => {
    if (heroBrain?.subject) return heroBrain.subject;
    if (!preparedCollection) return "";
    return inferPrimarySubject(preparedCollection);
  }, [heroBrain, preparedCollection]);

  const stagePalette = useMemo(() => {
    return buildPreviewStagePalette(
      dominantSetting,
      dominantSubject,
      heroBrain?.worldFamily,
      heroBrain?.worldVariant
    );
  }, [dominantSetting, dominantSubject, heroBrain?.worldFamily, heroBrain?.worldVariant]);

  const storyIntro = useMemo(() => {
    if (!preparedCollection) return "";
    return buildStoryIntro(preparedCollection, heroBrain, dominantSetting);
  }, [preparedCollection, heroBrain, dominantSetting]);

  const storyMood = useMemo(() => {
    if (!preparedCollection) return "";
    if (drawingFirstPreview) {
      const subject =
        safeString(preparedCollection.storySeedPlan?.subjectLabel) ||
        subjectDisplay(inferPrimarySubject(preparedCollection));
      return subject ? `${subject} story world` : "Drawing story world";
    }
    return buildStoryMood(preparedCollection, sceneBrains);
  }, [preparedCollection, sceneBrains, drawingFirstPreview]);

  const storyPromise = useMemo(() => {
    if (!preparedCollection) return "";
    if (drawingFirstPreview) {
      return buildDrawingFirstPromise(preparedCollection, heroBrain);
    }
    return buildStoryPromise(
      preparedCollection,
      heroBrain,
      sceneBrains,
      dominantSetting
    );
  }, [preparedCollection, heroBrain, sceneBrains, dominantSetting, drawingFirstPreview]);

  const totalScenes = preparedCollection?.pieces.length ?? 0;

  const adaptiveGoalText = useMemo(() => {
    return safeString(preparedCollection?.storySeedPlan?.goal);
  }, [preparedCollection]);

  const storySafetyProfile = useMemo((): StorySafetyProfile | null => {
    const raw = preparedCollection?.raw;
    if (!raw || typeof raw !== "object") return null;
    const profile = (raw as any).storySafetyProfile;
    if (!profile || typeof profile !== "object") return null;
    return profile as StorySafetyProfile;
  }, [preparedCollection]);

  const previewBridgeText = useMemo(() => {
    if (drawingFirstPreview) return "";
    if (!heroBrain) return "";
    if (heroBrain.missionRelevance === "direct") {
      return `This story directly supports ${adaptiveGoalText || "the current goal"}.`;
    }
    if (heroBrain.missionRelevance === "indirect") {
      return `This story supports ${adaptiveGoalText || "the current goal"} through a gentle connection.`;
    }
    if (heroBrain.missionRelevance === "symbolic") {
      return `This story supports ${adaptiveGoalText || "the current goal"} through symbolic meaning.`;
    }
    return adaptiveGoalText
      ? `This preview keeps the story aligned with ${adaptiveGoalText}.`
      : "";
  }, [heroBrain, adaptiveGoalText, drawingFirstPreview]);

  const kidStartLine = useMemo(() => {
    if (!preparedCollection) return "";
    if (drawingFirstPreview) {
      return buildDrawingFirstKidLine(preparedCollection, heroBrain);
    }
    return buildKidStartLine(preparedCollection, heroBrain);
  }, [preparedCollection, heroBrain, drawingFirstPreview]);

  const previewTitle = useMemo(() => {
    if (!preparedCollection) return "";
    if (!drawingFirstPreview) return preparedCollection.title;

    const subject =
      safeString(preparedCollection.storySeedPlan?.subjectLabel) ||
      subjectDisplay(inferPrimarySubject(preparedCollection));
    return subject ? `${subject} Story` : preparedCollection.title;
  }, [preparedCollection, drawingFirstPreview]);

  const openPlayback = useCallback(async () => {
    if (!preparedCollection) return;

    await saveCollectionToStorage(storageKey, preparedCollection);
    router.push(`/story/library/cartoon/${preparedCollection.id}`);
  }, [preparedCollection, router, storageKey]);

  const openSeed = useCallback(() => {
    if (!preparedCollection) return;
    router.push(`/story/seed?id=${preparedCollection.id}`);
  }, [preparedCollection, router]);

  const goBack = useCallback(() => {
    router.back();
  }, [router]);

  const loadPreview = useCallback(async () => {
    if (!collectionId) {
      setCollection(null);
      setStorageKey(null);
      setLoading(false);
      return;
    }

    setLoading(true);

    const result = await loadCollectionFromStorage(collectionId);
    setCollection(result.collection);
    setStorageKey(result.storageKey);

    setLoading(false);
  }, [collectionId]);

  useFocusEffect(
    useCallback(() => {
      loadPreview();
    }, [loadPreview])
  );

  if (loading) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centerWrap}>
          <ActivityIndicator size="large" />
          <Text style={styles.loadingText}>Preparing story preview...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!preparedCollection) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centerWrap}>
          <Text style={styles.errorTitle}>Preview unavailable</Text>
          <Text style={styles.errorText}>
            This story preview could not be loaded.
          </Text>

          <Pressable style={styles.primaryButton} onPress={goBack}>
            <Text style={styles.primaryButtonText}>Go Back</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.heroCard}>
          <Text style={styles.eyebrow}>{drawingFirstPreview ? "Your drawing" : "Ready to start"}</Text>
          <Text style={styles.title}>{previewTitle}</Text>
          <Text style={styles.kidLine}>{kidStartLine}</Text>

          <View style={styles.metaRow}>
            <View style={styles.metaPill}>
              <Text style={styles.metaPillText}>
                {drawingFirstPreview
                  ? totalScenes <= 1
                    ? "1 story world"
                    : `${totalScenes} story worlds`
                  : `${totalScenes} scenes`}
              </Text>
            </View>

            <View style={styles.metaPill}>
              <Text style={styles.metaPillText}>{storyMood}</Text>
            </View>

            {heroBrain?.displayName ? (
              <View style={styles.metaPill}>
                <Text style={styles.metaPillText}>{heroBrain.displayName}</Text>
              </View>
            ) : null}

            {storySafetyProfile?.mood ? (
              <View style={styles.metaPill}>
                <Text style={styles.metaPillText}>
                  Tone: {formatChoiceLabel(storySafetyProfile.mood)}
                </Text>
              </View>
            ) : null}
          </View>
        </View>

        <View
          style={[
            styles.previewStage,
            {
              backgroundColor: stagePalette.skyBottom,
              borderColor: stagePalette.labelBorder,
            },
          ]}
        >
          <View style={[styles.skyTop, { backgroundColor: stagePalette.skyTop }]} />
          <View
            style={[styles.skyBottom, { backgroundColor: stagePalette.skyBottom }]}
          />
          <View style={[styles.ground, { backgroundColor: stagePalette.ground }]} />
          <View style={[styles.sun, { backgroundColor: stagePalette.orb }]} />
          <View
            pointerEvents="none"
            style={[styles.heroGlow, { backgroundColor: stagePalette.subjectGlow }]}
          />

          <DrawingPreview piece={heroPiece} large />

          <View
            style={[
              styles.stageLabel,
              {
                backgroundColor: stagePalette.labelBg,
                borderColor: stagePalette.labelBorder,
              },
            ]}
          >
            <Text style={styles.stageLabelText}>
              {stagePalette.worldName}
              {heroBrain?.displayName ? ` • ${heroBrain.displayName}` : ""}
            </Text>
            <Text style={styles.stageWorldText}>
              {bestMeaningTag(heroBrain)
                ? `${bestMeaningTag(heroBrain)}`
                : "story begins here"}
            </Text>
          </View>
        </View>

        <View style={styles.storyCard}>
          <Text style={styles.storyCardTitle}>
            {drawingFirstPreview ? "What grows next" : "Story teaser"}
          </Text>
          <Text style={styles.storyCardText}>{storyPromise}</Text>
          {previewBridgeText ? (
            <Text style={styles.bridgeText}>{previewBridgeText}</Text>
          ) : null}
        </View>

        <View style={styles.actionCard}>
          <Pressable style={styles.primaryButtonWide} onPress={openPlayback}>
            <Text style={styles.primaryButtonText}>Start Story</Text>
          </Pressable>

          {!drawingFirstPreview ? (
            <Pressable
              style={styles.secondaryButton}
              onPress={() => setShowCaregiverTools((prev) => !prev)}
            >
              <Text style={styles.secondaryButtonText}>
                {showCaregiverTools ? "Hide Caregiver Tools" : "Caregiver Tools"}
              </Text>
            </Pressable>
          ) : null}

          <Pressable style={styles.secondaryButton} onPress={goBack}>
            <Text style={styles.secondaryButtonText}>Back</Text>
          </Pressable>
        </View>

        {showCaregiverTools && !drawingFirstPreview ? (
          <>
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Caregiver summary</Text>
              <Text style={styles.cardText}>{storyIntro}</Text>
            </View>

            <View style={styles.card}>
              <Text style={styles.cardTitle}>Story setup</Text>

              <View style={styles.metaRow}>
                <View style={styles.metaPill}>
                  <Text style={styles.metaPillText}>
                    World: {prettySetting(dominantSetting)}
                  </Text>
                </View>

                {adaptiveGoalText ? (
                  <View style={styles.metaPill}>
                    <Text style={styles.metaPillText}>Goal: {adaptiveGoalText}</Text>
                  </View>
                ) : null}

                {storySafetyProfile?.theme ? (
                  <View style={styles.metaPill}>
                    <Text style={styles.metaPillText}>
                      Theme: {formatChoiceLabel(storySafetyProfile.theme)}
                    </Text>
                  </View>
                ) : null}

                {storySafetyProfile?.motionStyle ? (
                  <View style={styles.metaPill}>
                    <Text style={styles.metaPillText}>
                      Motion: {formatChoiceLabel(storySafetyProfile.motionStyle)}
                    </Text>
                  </View>
                ) : null}
              </View>

              {storySafetyProfile?.focus || storySafetyProfile?.note ? (
                <View style={styles.safetyCard}>
                  <Text style={styles.safetyLabel}>Safety carry-through</Text>
                  {storySafetyProfile?.focus ? (
                    <Text style={styles.safetyText}>{storySafetyProfile.focus}</Text>
                  ) : null}
                  {storySafetyProfile?.note ? (
                    <Text style={styles.safetySubText}>{storySafetyProfile.note}</Text>
                  ) : null}
                </View>
              ) : null}

              {storySafetyProfile?.storyProfileSummary ? (
                <View style={styles.safetyCard}>
                  <Text style={styles.safetyLabel}>Profile personalization</Text>
                  {storySafetyProfile.storyProfileSummary.favoriteTopic ? (
                    <Text style={styles.safetyText}>
                      Favorite topic: {storySafetyProfile.storyProfileSummary.favoriteTopic}
                    </Text>
                  ) : null}
                  {storySafetyProfile.storyProfileSummary.strength ? (
                    <Text style={styles.safetySubText}>
                      Lead with strength: {storySafetyProfile.storyProfileSummary.strength}
                    </Text>
                  ) : null}
                  {storySafetyProfile.storyProfileSummary.motivator ? (
                    <Text style={styles.safetySubText}>
                      Motivator: {storySafetyProfile.storyProfileSummary.motivator}
                    </Text>
                  ) : null}
                  {storySafetyProfile.storyProfileSummary.calmingSupport ? (
                    <Text style={styles.safetySubText}>
                      Calm support: {storySafetyProfile.storyProfileSummary.calmingSupport}
                    </Text>
                  ) : null}
                  {storySafetyProfile.storyProfileSummary.communicationMode ? (
                    <Text style={styles.safetySubText}>
                      Communication mode: {formatChoiceLabel(
                        storySafetyProfile.storyProfileSummary.communicationMode
                      )}
                    </Text>
                  ) : null}
                </View>
              ) : null}

              <Pressable style={styles.secondaryButton} onPress={openSeed}>
                <Text style={styles.secondaryButtonText}>Edit Caregiver Setup</Text>
              </Pressable>
            </View>

            <View style={styles.card}>
              <Text style={styles.cardTitle}>Scene lineup</Text>

              <View style={styles.validationCard}>
                <Text style={styles.validationTitle}>DrawingBrain validation</Text>
                {sceneBrains.map((brain, index) => (
                  <View key={`brain-${preparedCollection.pieces[index]?.id || index}`} style={styles.validationSection}>
                    <Text style={styles.validationSectionTitle}>
                      Scene {index + 1}: {brain.displayName || subjectDisplay(brain.subject)}
                    </Text>
                    <View style={styles.validationRow}>
                      <Text style={styles.validationLabel}>Family</Text>
                      <Text style={styles.validationValue}>{brain.family || "n/a"}</Text>
                    </View>
                    <View style={styles.validationRow}>
                      <Text style={styles.validationLabel}>Render</Text>
                      <Text style={styles.validationValue}>{brain.renderFamily || "creative_fallback"}</Text>
                    </View>
                    <View style={styles.validationRow}>
                      <Text style={styles.validationLabel}>World</Text>
                      <Text style={styles.validationValue}>
                        {brain.worldFamily || "n/a"} / {brain.worldVariant || "n/a"}
                      </Text>
                    </View>
                    <View style={styles.validationRow}>
                      <Text style={styles.validationLabel}>Confidence</Text>
                      <Text style={styles.validationValue}>
                        {brain.confidence} ({formatBrainScore(brain.confidenceScore)})
                      </Text>
                    </View>
                    <View style={styles.validationRow}>
                      <Text style={styles.validationLabel}>Locked</Text>
                      <Text style={styles.validationValue}>{brain.subjectLocked ? "yes" : "no"}</Text>
                    </View>
                    <View style={styles.validationRow}>
                      <Text style={styles.validationLabel}>Mood</Text>
                      <Text style={styles.validationValue}>{brain.mood || "n/a"}</Text>
                    </View>
                    <View style={styles.validationRow}>
                      <Text style={styles.validationLabel}>Anchor</Text>
                      <Text style={styles.validationValue}>{brain.anchorMode || "n/a"}</Text>
                    </View>
                    {brain.fallbackReason ? (
                      <View style={styles.validationRow}>
                        <Text style={styles.validationLabel}>Fallback</Text>
                        <Text style={styles.validationValue}>{brain.fallbackReason}</Text>
                      </View>
                    ) : null}
                    {brain.preservePolicy ? (
                      <View style={styles.validationRow}>
                        <Text style={styles.validationLabel}>Preserve</Text>
                        <Text style={styles.validationValue}>
                          {`${Math.round(brain.preservePolicy.childWeight * 100)}/${Math.round(
                            brain.preservePolicy.enhancementWeight * 100
                          )} child/enhance`}
                        </Text>
                      </View>
                    ) : null}
                    {brain.candidates?.length ? (
                      <Text style={styles.validationCandidates}>
                        Candidates: {brain.candidates
                          .slice(0, 4)
                          .map((candidate) => `${candidate.type} ${formatBrainScore(candidate.score)}`)
                          .join(" • ")}
                      </Text>
                    ) : null}
                  </View>
                ))}
              </View>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.sceneRow}
              >
                {preparedCollection.pieces.map((piece, index) => {
                  const sceneMotion =
                    normalizeMotionStyle(piece.raw?.motionStyle) ||
                    preparedCollection.storySeedPlan?.motionStyle ||
                    "gentle";

                  const role = safeString(
                    piece.raw?.sceneRole,
                    buildSceneRoleText(index, preparedCollection.pieces.length)
                  );

                  const sceneBrain = sceneBrains[index];
                  const sceneSetting =
                    safeString(piece.raw?.setting) ||
                    sceneBrain?.suggestedSetting ||
                    dominantSetting;

                  return (
                    <View key={piece.id || `piece-${index}`} style={styles.sceneCard}>
                      <View style={styles.sceneThumbWrap}>
                        <DrawingPreview piece={piece} />
                        <View style={styles.sceneNumberPill}>
                          <Text style={styles.sceneNumberPillText}>{index + 1}</Text>
                        </View>
                      </View>

                      <Text style={styles.sceneTitle} numberOfLines={1}>
                        {piece.title}
                      </Text>

                      <View style={styles.sceneMetaStack}>
                        <View style={styles.motionPill}>
                          <Text style={styles.motionPillText}>
                            {getMotionLabel(sceneMotion)}
                          </Text>
                        </View>

                        {sceneBrain?.displayName ? (
                          <View style={styles.subjectPill}>
                            <Text style={styles.subjectPillText}>
                              {sceneBrain.displayName}
                            </Text>
                          </View>
                        ) : null}
                      </View>

                      <Text style={styles.roleText}>{role}</Text>

                      <Text style={styles.sceneWorldHint} numberOfLines={1}>
                        {prettySetting(sceneSetting)}
                      </Text>

                      <Text style={styles.sceneSubtitle} numberOfLines={3}>
                        {safeString(piece.raw?.sceneCaption) ||
                          piece.subtitle ||
                          "Ready for story playback"}
                      </Text>

                      {sceneBrain?.meaningTags?.[0] ? (
                        <Text style={styles.sceneMeaningHint} numberOfLines={1}>
                          Meaning: {sceneBrain.meaningTags[0]}
                        </Text>
                      ) : null}
                    </View>
                  );
                })}
              </ScrollView>
            </View>
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#F7F8FC",
  },
  container: {
    padding: 16,
    paddingBottom: 28,
  },
  centerWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  loadingText: {
    marginTop: 12,
    fontSize: 16,
    color: "#4B5563",
  },
  errorTitle: {
    fontSize: 24,
    fontWeight: "900",
    color: "#111827",
    marginBottom: 8,
    textAlign: "center",
  },
  errorText: {
    fontSize: 15,
    color: "#6B7280",
    textAlign: "center",
    marginBottom: 18,
  },
  heroCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 22,
    padding: 18,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    marginBottom: 16,
  },
  eyebrow: {
    fontSize: 12,
    fontWeight: "900",
    letterSpacing: 1,
    textTransform: "uppercase",
    color: "#4F46E5",
    marginBottom: 8,
  },
  title: {
    fontSize: 28,
    fontWeight: "900",
    color: "#111827",
  },
  kidLine: {
    marginTop: 10,
    fontSize: 16,
    lineHeight: 23,
    color: "#374151",
    fontWeight: "700",
  },
  metaRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    marginTop: 14,
  },
  metaPill: {
    backgroundColor: "#EEF2FF",
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginRight: 10,
    marginTop: 8,
  },
  metaPillText: {
    fontSize: 12,
    fontWeight: "800",
    color: "#4338CA",
  },
  previewStage: {
    position: "relative",
    height: 280,
    borderRadius: 24,
    overflow: "hidden",
    marginBottom: 16,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  skyTop: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: "55%",
  },
  skyBottom: {
    position: "absolute",
    top: "45%",
    left: 0,
    right: 0,
    bottom: 0,
  },
  ground: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: 70,
  },
  sun: {
    position: "absolute",
    top: 24,
    right: 24,
    width: 48,
    height: 48,
    borderRadius: 24,
  },
  heroGlow: {
    position: "absolute",
    alignSelf: "center",
    width: 210,
    height: 210,
    borderRadius: 105,
    bottom: 46,
  },
  stageLabel: {
    position: "absolute",
    left: 16,
    right: 16,
    bottom: 14,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
  },
  stageLabelText: {
    fontSize: 13,
    fontWeight: "800",
    color: "#1F2937",
    textAlign: "center",
  },
  stageWorldText: {
    marginTop: 4,
    fontSize: 12,
    fontWeight: "800",
    color: "#4B5563",
    textAlign: "center",
  },
  heroImage: {
    width: 320,
    height: 220,
  },
  sceneThumb: {
    width: "100%",
    height: "100%",
  },
  heroDrawWrap: {
    width: 320,
    height: 220,
    alignItems: "center",
    justifyContent: "center",
  },
  sceneDrawWrap: {
    width: "100%",
    height: "100%",
    alignItems: "center",
    justifyContent: "center",
  },
  heroFallback: {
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
  sceneThumbFallback: {
    width: "100%",
    height: "100%",
    borderRadius: 16,
    backgroundColor: "#F9FAFB",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    alignItems: "center",
    justifyContent: "center",
  },
  heroFallbackEmoji: {
    fontSize: 36,
    marginBottom: 10,
  },
  sceneThumbFallbackEmoji: {
    fontSize: 26,
  },
  heroFallbackText: {
    fontSize: 14,
    fontWeight: "700",
    color: "#6B7280",
    textAlign: "center",
  },
  storyCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 22,
    padding: 18,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    marginBottom: 16,
  },
  storyCardTitle: {
    fontSize: 18,
    fontWeight: "900",
    color: "#111827",
    marginBottom: 10,
  },
  storyCardText: {
    fontSize: 15,
    lineHeight: 22,
    color: "#4B5563",
  },
  bridgeText: {
    marginTop: 10,
    fontSize: 14,
    lineHeight: 21,
    color: "#4338CA",
    fontWeight: "700",
  },
  actionCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 22,
    padding: 18,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    marginBottom: 16,
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 22,
    padding: 18,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    marginBottom: 16,
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: "900",
    color: "#111827",
    marginBottom: 10,
  },
  cardText: {
    fontSize: 15,
    lineHeight: 22,
    color: "#4B5563",
  },
  safetyCard: {
    marginTop: 12,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#C7D2FE",
    borderRadius: 16,
    padding: 14,
  },
  safetyLabel: {
    fontSize: 12,
    fontWeight: "900",
    color: "#4338CA",
    letterSpacing: 0.5,
    textTransform: "uppercase",
  },
  safetyText: {
    marginTop: 8,
    fontSize: 14,
    lineHeight: 21,
    color: "#1F2937",
    fontWeight: "800",
  },
  safetySubText: {
    marginTop: 6,
    fontSize: 13,
    lineHeight: 20,
    color: "#475569",
    fontWeight: "700",
  },
  validationCard: {
    marginBottom: 14,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#DBEAFE",
    borderRadius: 16,
    padding: 14,
    gap: 12,
  },
  validationTitle: {
    fontSize: 14,
    fontWeight: "900",
    color: "#1D4ED8",
  },
  validationSection: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 14,
    padding: 12,
    gap: 6,
  },
  validationSectionTitle: {
    fontSize: 13,
    fontWeight: "900",
    color: "#111827",
    marginBottom: 2,
  },
  validationRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 8,
  },
  validationLabel: {
    fontSize: 12,
    fontWeight: "700",
    color: "#64748B",
  },
  validationValue: {
    flex: 1,
    textAlign: "right",
    fontSize: 12,
    fontWeight: "800",
    color: "#0F172A",
  },
  validationCandidates: {
    marginTop: 4,
    fontSize: 12,
    lineHeight: 18,
    color: "#334155",
    fontWeight: "700",
  },
  sceneRow: {
    paddingTop: 6,
    paddingRight: 4,
  },
  sceneCard: {
    width: 176,
    marginRight: 12,
    backgroundColor: "#F9FAFB",
    borderRadius: 18,
    padding: 10,
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  sceneThumbWrap: {
    position: "relative",
    width: "100%",
    height: 112,
    borderRadius: 14,
    overflow: "hidden",
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    marginBottom: 10,
  },
  sceneNumberPill: {
    position: "absolute",
    top: 8,
    left: 8,
    backgroundColor: "#111827",
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  sceneNumberPillText: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "900",
  },
  sceneTitle: {
    fontSize: 14,
    fontWeight: "800",
    color: "#111827",
  },
  sceneMetaStack: {
    flexDirection: "row",
    flexWrap: "wrap",
    marginTop: 8,
  },
  motionPill: {
    alignSelf: "flex-start",
    backgroundColor: "#EEF2FF",
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginRight: 6,
    marginBottom: 6,
  },
  motionPillText: {
    fontSize: 11,
    fontWeight: "800",
    color: "#4338CA",
  },
  subjectPill: {
    alignSelf: "flex-start",
    backgroundColor: "#ECFDF5",
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginBottom: 6,
  },
  subjectPillText: {
    fontSize: 11,
    fontWeight: "800",
    color: "#047857",
  },
  roleText: {
    marginTop: 2,
    fontSize: 12,
    fontWeight: "800",
    color: "#6B7280",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  sceneWorldHint: {
    marginTop: 6,
    fontSize: 12,
    fontWeight: "700",
    color: "#4B5563",
  },
  sceneSubtitle: {
    marginTop: 6,
    fontSize: 13,
    lineHeight: 18,
    color: "#4B5563",
  },
  sceneMeaningHint: {
    marginTop: 6,
    fontSize: 12,
    fontWeight: "700",
    color: "#6366F1",
  },
  secondaryButton: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 16,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#D1D5DB",
    marginTop: 10,
  },
  secondaryButtonText: {
    fontSize: 15,
    fontWeight: "800",
    color: "#111827",
  },
  primaryButton: {
    backgroundColor: "#4F46E5",
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryButtonWide: {
    backgroundColor: "#4F46E5",
    borderRadius: 14,
    paddingVertical: 15,
    paddingHorizontal: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryButtonText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "900",
  },
});

