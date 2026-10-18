// app/story/library/index.tsx
// ✅ FULL FILE
// ✅ Kid-facing simplified story shelf
// ✅ Hides builder clutter from the main child experience
// ✅ Shows only ready/current-format story collections
// ✅ Big story cards with simple actions
// ✅ Keeps legacy cleanup + dedupe logic
// ✅ NEW: adaptive next-story hint from recommender
// ✅ NEW: smarter hero recommendation card
// ✅ NEW: stronger library entry feel for Yimma
// ✅ NEW: surfaces learned preferences without breaking existing flow

import AsyncStorage from "@react-native-async-storage/async-storage";
import { useFocusEffect } from "@react-navigation/native";
import { useRouter } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { getAdaptiveStoryHint, type AdaptiveStoryHint } from "../../../ai/recommender";
import {
  listPieces,
  summarizeCommunicationMemory,
  type CommunicationMemorySummary,
} from "../../../data/pieces";
import {
  getPreferredChildName,
  loadSharedChildProfile,
} from "../../../domain/childProfileSpine";
import type { YimmaChildProfile } from "../../../domain/coreSpine";

const MODERN_COLLECTION_KEY = "yimma_cartoon_collections";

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

type StorySeedPlan = {
  kidName?: string;
  mood: Mood;
  theme: Theme;
  motionStyle: MotionStyle;
  subjectLabel?: string;
  recognizedSubjects?: string[];
  goal?: string;
  setting?: string;
  title: string;
  intro: string;
  openingLine: string;
  prompt: string;
  drawingEssence?: DrawingEssenceProfile;
  sceneCompletion?: StorySceneCompletion;
  scenePlan: Array<{
    title: string;
    text: string;
    motionStyle: MotionStyle;
  }>;
  updatedAt: number;
};

type CartoonPieceRecord = {
  id: string;
  title: string;
  subtitle?: string;
  prompt?: string;
  imageUri?: string;
  raw?: any;
};

type CartoonCollectionRecord = {
  id: string;
  title: string;
  subtitle?: string;
  createdAt: number;
  kidName: string;
  source: "pieces";
  pieces: CartoonPieceRecord[];
  pieceIds: string[];
  storySeedPlan?: StorySeedPlan;
  motionStyle?: MotionStyle;
  raw?: any;
};

type LibraryProfileSummary = {
  childName: string;
  communicationMode?: string;
  calmingSupport?: string;
  favoriteTopic?: string;
  motivator?: string;
  strength?: string;
};

function safeString(value: unknown, fallback = "") {
  return typeof value === "string" && value.trim().length > 0
    ? value.trim()
    : fallback;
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
    title: safeString(raw.title),
    intro: safeString(raw.intro),
    openingLine: safeString(raw.openingLine),
    prompt: safeString(raw.prompt),
    drawingEssence: normalizeDrawingEssence(raw.drawingEssence),
    sceneCompletion: normalizeSceneCompletion(raw.sceneCompletion),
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

function sanitizeModernCollection(raw: any): CartoonCollectionRecord | null {
  if (!raw || typeof raw !== "object") return null;

  const id = String(raw.id || "").trim();
  if (!id) return null;

  const title = String(raw.title || "My Story").trim() || "My Story";
  const subtitle =
    typeof raw.subtitle === "string" && raw.subtitle.trim()
      ? raw.subtitle.trim()
      : undefined;
  const kidName = String(raw.kidName || "Kid");
  const createdAt = Number(raw.createdAt) || Date.now();

  const pieces = Array.isArray(raw.pieces)
    ? raw.pieces
        .map((piece: any, index: number) => {
          if (!piece || typeof piece !== "object") return null;

          const pieceId = String(piece.id || `piece-${index}`).trim();
          if (!pieceId) return null;

          const pieceTitle =
            String(
              piece.title ||
                piece.label ||
                piece.name ||
                piece.subjectLabel ||
                `Drawing ${index + 1}`
            ).trim() || `Drawing ${index + 1}`;

          const pieceSubtitle =
            typeof piece.subtitle === "string" && piece.subtitle.trim()
              ? piece.subtitle.trim()
              : typeof piece.description === "string" && piece.description.trim()
              ? piece.description.trim()
              : typeof piece.prompt === "string" && piece.prompt.trim()
              ? piece.prompt.trim()
              : undefined;

          const imageUri =
            typeof piece.imageUri === "string" && piece.imageUri.trim()
              ? piece.imageUri.trim()
              : typeof piece.uri === "string" && piece.uri.trim()
              ? piece.uri.trim()
              : typeof piece.drawingUri === "string" && piece.drawingUri.trim()
              ? piece.drawingUri.trim()
              : typeof piece.thumbnailUri === "string" && piece.thumbnailUri.trim()
              ? piece.thumbnailUri.trim()
              : typeof piece.previewUri === "string" && piece.previewUri.trim()
              ? piece.previewUri.trim()
              : undefined;

          return {
            id: pieceId,
            title: pieceTitle,
            subtitle: pieceSubtitle,
            prompt:
              typeof piece.prompt === "string" && piece.prompt.trim()
                ? piece.prompt.trim()
                : undefined,
            imageUri,
            raw: piece.raw ?? piece,
          } as CartoonPieceRecord;
        })
        .filter(Boolean) as CartoonPieceRecord[]
    : [];

  const pieceIds =
    Array.isArray(raw.pieceIds) && raw.pieceIds.length > 0
      ? raw.pieceIds.map((x: any) => String(x || "").trim()).filter(Boolean)
      : pieces.map((piece) => piece.id);

  const storySeedPlan = sanitizeStorySeedPlan(raw.storySeedPlan);
  const motionStyle =
    normalizeMotionStyle(raw.motionStyle) ||
    storySeedPlan?.motionStyle ||
    normalizeMotionStyle(raw?.pieces?.[0]?.motionStyle) ||
    undefined;

  return {
    id,
    title,
    subtitle,
    createdAt,
    kidName,
    source: "pieces",
    pieces,
    pieceIds,
    storySeedPlan,
    motionStyle,
    raw,
  };
}

function isCurrentFormatCollection(collection: CartoonCollectionRecord) {
  if (!collection.id.trim()) return false;
  if (collection.pieces.length === 0) return false;
  if (collection.pieceIds.length === 0) return false;

  const uniquePieceIds = new Set(collection.pieceIds.filter(Boolean));
  if (uniquePieceIds.size === 0) return false;

  const hasRealPieceContent = collection.pieces.some(
    (piece) =>
      piece.id.trim().length > 0 &&
      piece.title.trim().length > 0 &&
      (piece.imageUri ||
        (piece.raw &&
          (Array.isArray(piece.raw.strokes) ||
            Array.isArray(piece.raw.miniStrokes) ||
            Array.isArray(piece.raw.path))))
  );

  return hasRealPieceContent;
}

function buildCollectionSignature(collection: CartoonCollectionRecord) {
  const sortedIds = [...collection.pieceIds].filter(Boolean).sort().join("|");
  const normalizedTitle = collection.title.trim().toLowerCase();
  return `${normalizedTitle}__${sortedIds}`;
}

function dedupeCollections(
  collections: CartoonCollectionRecord[]
): CartoonCollectionRecord[] {
  const byId = new Map<string, CartoonCollectionRecord>();

  for (const collection of collections) {
    const existing = byId.get(collection.id);
    if (!existing || Number(collection.createdAt) > Number(existing.createdAt)) {
      byId.set(collection.id, collection);
    }
  }

  const bySignature = new Map<string, CartoonCollectionRecord>();

  for (const collection of byId.values()) {
    const signature = buildCollectionSignature(collection);
    const existing = bySignature.get(signature);

    if (!existing) {
      bySignature.set(signature, collection);
      continue;
    }

    const existingScore =
      (existing.storySeedPlan ? 10 : 0) +
      existing.pieces.length +
      Number(existing.createdAt || 0) / 1_000_000_000_000;

    const nextScore =
      (collection.storySeedPlan ? 10 : 0) +
      collection.pieces.length +
      Number(collection.createdAt || 0) / 1_000_000_000_000;

    if (nextScore >= existingScore) {
      bySignature.set(signature, collection);
    }
  }

  return Array.from(bySignature.values()).sort(
    (a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0)
  );
}

function isPlaybackReady(collection: CartoonCollectionRecord) {
  return !!collection.storySeedPlan && collection.pieces.length > 0;
}

function getCollectionMood(collection: CartoonCollectionRecord): Mood | undefined {
  return (
    collection.storySeedPlan?.mood ||
    normalizeMood(collection.raw?.storySeedPlan?.mood)
  );
}

function getCollectionTheme(collection: CartoonCollectionRecord): Theme | undefined {
  return (
    collection.storySeedPlan?.theme ||
    normalizeTheme(collection.raw?.storySeedPlan?.theme)
  );
}

function getCollectionMotion(collection: CartoonCollectionRecord): MotionStyle | undefined {
  return (
    collection.storySeedPlan?.motionStyle ||
    collection.motionStyle ||
    normalizeMotionStyle(collection.raw?.motionStyle) ||
    normalizeMotionStyle(collection.raw?.storySeedPlan?.motionStyle)
  );
}

function getCollectionShelfEmoji(collection: CartoonCollectionRecord) {
  const motion = getCollectionMotion(collection);
  const mood = getCollectionMood(collection);

  if (motion === "hero" || mood === "brave") return "🦸";
  if (motion === "sleepy" || mood === "sleepy") return "🌙";
  if (motion === "bounce" || mood === "happy") return "🎉";
  if (motion === "drift" || mood === "curious") return "☁️";
  return "📖";
}

function getSimpleStoryText(collection: CartoonCollectionRecord) {
  const intro = safeString(collection.storySeedPlan?.intro);
  if (intro) return intro;

  const opening = safeString(collection.storySeedPlan?.openingLine);
  if (opening) return opening;

  const subtitle = safeString(collection.subtitle);
  if (subtitle) return subtitle;

  return "Your story is ready to play.";
}

function getSimpleChipText(collection: CartoonCollectionRecord) {
  const subject = safeString(collection.storySeedPlan?.subjectLabel).toLowerCase();
  const essence = collection.storySeedPlan?.drawingEssence;
  if (subject === "cloud" || subject === "sun" || subject === "star" || subject === "rainbow") {
    return "Sky world";
  }
  if (subject === "tree" || subject === "flower" || subject === "butterfly") {
    return "Nature world";
  }
  if (subject === "house") return "Home world";
  if (subject === "person") return "Character world";
  if (subject === "heart") return "Feeling world";
  if (essence?.layout === "top" || essence?.silhouette === "wide") return "Sky world";
  if (essence?.layout === "bottom" || essence?.silhouette === "tall") return "Nature world";
  if (essence?.complexity === "detailed") return "Detail world";
  if (essence?.energy === "active") return "Adventure world";
  const mood = getCollectionMood(collection);
  const theme = getCollectionTheme(collection);

  if (mood === "sleepy") return "Sleepy story";
  if (mood === "happy") return "Happy story";
  if (mood === "brave") return "Brave story";
  if (mood === "curious") return "Curious story";
  if (theme === "bedtime") return "Bedtime story";
  if (theme === "school") return "School story";
  if (theme === "friendship") return "Friendship story";
  return "Story time";
}

function getWorldFamilyPreview(collection: CartoonCollectionRecord) {
  const subject = safeString(collection.storySeedPlan?.subjectLabel).toLowerCase();
  const essence = collection.storySeedPlan?.drawingEssence;
  if (subject === "cloud" || subject === "sun" || subject === "star" || subject === "rainbow") {
    return "Sky world";
  }
  if (subject === "tree" || subject === "flower" || subject === "butterfly") {
    return "Nature world";
  }
  if (subject === "house") return "Home world";
  if (subject === "person") return "Character world";
  if (subject === "heart") return "Feeling world";
  if (essence?.layout === "top" || essence?.silhouette === "wide") return "Sky world";
  if (essence?.layout === "bottom" || essence?.silhouette === "tall") return "Nature world";
  return "Imagination world";
}

function getPrimaryPiece(collection: CartoonCollectionRecord): CartoonPieceRecord | null {
  return collection.pieces[0] ?? null;
}

function getCollectionPrimarySubject(collection: CartoonCollectionRecord) {
  const piece = getPrimaryPiece(collection);
  const raw = piece?.raw ?? {};

  return safeString(
    raw?.subjectLabel || raw?.subjectGuess || raw?.sceneSubject || piece?.title
  ).toLowerCase();
}

function getCollectionMeaningTags(collection: CartoonCollectionRecord): string[] {
  const piece = getPrimaryPiece(collection);
  const raw = piece?.raw ?? {};

  const direct = Array.isArray(raw?.interpretedMeaningTags)
    ? raw.interpretedMeaningTags
    : [];

  return direct
    .map((value: unknown) => safeString(value))
    .filter(Boolean)
    .slice(0, 3);
}

function buildCommunicationHeadline(
  collection: CartoonCollectionRecord,
  profileSummary?: LibraryProfileSummary | null
) {
  const subject = getCollectionPrimarySubject(collection);
  const goal = safeString(collection.storySeedPlan?.goal);
  const childName = profileSummary?.childName || "Your child";

  if (subject && subject !== "unknown" && goal) {
    return `${childName} may be sharing ${humanize(subject)} while working on ${humanize(goal)}.`;
  }

  if (
    subject &&
    subject !== "unknown" &&
    profileSummary?.favoriteTopic &&
    subject.toLowerCase() === profileSummary.favoriteTopic.toLowerCase()
  ) {
    return `${humanize(subject)} keeps showing up as a familiar communication theme.`;
  }

  if (subject && subject !== "unknown") {
    return `${childName} may be sharing ${humanize(subject)} through drawing.`;
  }

  if (goal) {
    return `May be using drawing to talk about ${humanize(goal)}.`;
  }

  if (profileSummary?.communicationMode) {
    return `Saved drawings are being read through ${profileSummary.communicationMode} communication.`;
  }

  return "May be using drawing to share an idea, feeling, or need.";
}

function buildCommunicationSupportLine(
  collection: CartoonCollectionRecord,
  profileSummary?: LibraryProfileSummary | null
) {
  const meaningTags = getCollectionMeaningTags(collection);
  const theme = getCollectionTheme(collection);
  const mood = getCollectionMood(collection);

  if (meaningTags.length) {
    const line = `Communication clues: ${joinPretty(meaningTags)}.`;
    if (profileSummary?.calmingSupport) {
      return `${line} If needed, begin with ${profileSummary.calmingSupport}.`;
    }
    return line;
  }

  if (theme && mood) {
    const line = `Story support leans ${humanize(mood)} and ${humanize(theme)}.`;
    if (profileSummary?.strength) {
      return `${line} This can build on ${profileSummary.strength}.`;
    }
    return line;
  }

  if (theme) {
    return `Story support leans toward ${humanize(theme)}.`;
  }

  if (mood) {
    return `Story support keeps a ${humanize(mood)} tone.`;
  }

  if (profileSummary?.motivator) {
    return `Open the story to keep learning what the child may be trying to say, and use ${profileSummary.motivator} as a gentle motivator.`;
  }

  return "Open the story to keep learning what the child may be trying to say.";
}

function humanize(value: string) {
  return safeString(value)
    .split(/[\s_-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function joinPretty(values: string[]) {
  const clean = values.filter(Boolean).map((item) => humanize(item));
  if (clean.length === 0) return "";
  if (clean.length === 1) return clean[0];
  if (clean.length === 2) return `${clean[0]} and ${clean[1]}`;
  return `${clean.slice(0, -1).join(", ")}, and ${clean[clean.length - 1]}`;
}

function buildProfileSummary(
  profile: YimmaChildProfile | null | undefined
): LibraryProfileSummary | null {
  if (!profile) return null;

  return {
    childName: String(profile.displayName || "Your child").trim() || "Your child",
    communicationMode: profile.communicationPreferences.primaryModes[0],
    calmingSupport: profile.regulationProfile.calmingSupports[0],
    favoriteTopic: profile.motivationProfile.favoriteTopics[0],
    motivator: profile.motivationProfile.motivators[0],
    strength: profile.learningProfile.strengths[0],
  };
}

function getRecommendedCollection(
  collections: CartoonCollectionRecord[],
  adaptiveHint: AdaptiveStoryHint | null
): CartoonCollectionRecord | null {
  if (!collections.length) return null;
  if (!adaptiveHint) return collections[0] ?? null;

  const likedSubjects = new Set(
    (adaptiveHint.likedSubjects || []).map((value) => safeString(value).toLowerCase())
  );
  const preferredGoals = new Set(
    (adaptiveHint.preferredGoals || []).map((value) => safeString(value).toLowerCase())
  );
  const preferredMoods = new Set(
    (adaptiveHint.preferredMoods || []).map((value) => safeString(value).toLowerCase())
  );
  const avoidedSubjects = new Set(
    (adaptiveHint.avoidedSubjects || []).map((value) => safeString(value).toLowerCase())
  );

  let best: CartoonCollectionRecord | null = null;
  let bestScore = -Infinity;

  for (const collection of collections) {
    const subjectPool = [
      ...collection.pieces.map((piece) => safeString(piece.raw?.subjectLabel || piece.raw?.subjectGuess || piece.raw?.sceneSubject).toLowerCase()),
      ...collection.pieces.map((piece) => safeString(piece.title).toLowerCase()),
    ].filter(Boolean);

    const goal = safeString(collection.storySeedPlan?.goal).toLowerCase();
    const mood = safeString(collection.storySeedPlan?.mood).toLowerCase();

    let score = 0;

    for (const subject of subjectPool) {
      if (likedSubjects.has(subject)) score += 5;
      if (avoidedSubjects.has(subject)) score -= 6;
    }

    if (goal && preferredGoals.has(goal)) score += 6;
    if (mood && preferredMoods.has(mood)) score += 4;
    if (adaptiveHint.suggestedSkillName && goal === safeString(adaptiveHint.suggestedSkillName).toLowerCase()) {
      score += 8;
    }

    score += Math.min(collection.pieces.length, 5);
    score += Number(collection.createdAt || 0) / 1_000_000_000_000;

    if (score > bestScore) {
      bestScore = score;
      best = collection;
    }
  }

  return best ?? collections[0] ?? null;
}

function buildAdaptiveTitle(adaptiveHint: AdaptiveStoryHint | null) {
  if (!adaptiveHint) return "Ready for Story Time";
  if (adaptiveHint.suggestedSkillName) {
    return `Recommended Next Story: ${adaptiveHint.suggestedSkillName}`;
  }
  if (adaptiveHint.likedSubjects.length) {
    return `More Stories About ${joinPretty(adaptiveHint.likedSubjects)}`;
  }
  return "Recommended Next Story";
}

function buildAdaptiveBody(adaptiveHint: AdaptiveStoryHint | null) {
  if (!adaptiveHint) {
    return "Yimma will keep learning what stories feel best and suggest a strong next step here.";
  }
  return adaptiveHint.nextHint;
}

function buildMemoryTitle(
  summary: CommunicationMemorySummary | null,
  profileSummary?: LibraryProfileSummary | null
) {
  if (!summary || summary.totalDrawings === 0) {
    return "Communication Memory Is Growing";
  }

  if (summary.repeatedSubjects[0]?.label) {
    return `Keeps Returning To ${humanize(summary.repeatedSubjects[0].label)}`;
  }

  if (profileSummary?.favoriteTopic) {
    return `Communication Around ${humanize(profileSummary.favoriteTopic)}`;
  }

  return "Recent Drawing Patterns";
}

function buildMemoryBody(
  summary: CommunicationMemorySummary | null,
  profileSummary?: LibraryProfileSummary | null
) {
  if (!summary || summary.totalDrawings === 0) {
    if (profileSummary?.communicationMode) {
      return `As drawings are saved, Yimma will start noticing repeated interests, feelings, and communication clues in ${profileSummary.communicationMode} communication here.`;
    }
    return "As drawings are saved, Yimma will start noticing repeated interests, feelings, and communication clues here.";
  }

  if (summary.repeatedMeaningTags[0]?.label) {
    const line = `Recent drawings may be leaning toward ${humanize(
      summary.repeatedMeaningTags[0].label
    )}.`;
    if (profileSummary?.calmingSupport) {
      return `${line} ${profileSummary.calmingSupport} may help while exploring that theme.`;
    }
    return line;
  }

  if (summary.recentSubjects.length) {
    const line = `Recent drawings include ${joinPretty(summary.recentSubjects)}.`;
    if (profileSummary?.strength) {
      return `${line} Yimma can build on ${profileSummary.strength} in the next story.`;
    }
    return line;
  }

  if (profileSummary?.motivator) {
    return `Yimma is starting to recognize repeated communication patterns and can use ${profileSummary.motivator} as a gentle motivator.`;
  }

  return "Yimma is starting to recognize repeated communication patterns.";
}

function formatModeLabel(mode: CommunicationMemorySummary["strongestMode"]) {
  if (mode === "scene") return "Big scenes";
  if (mode === "object") return "Objects";
  if (mode === "symbol") return "Small clues";
  return "Mixed style";
}

async function loadModernCollections(): Promise<CartoonCollectionRecord[]> {
  const raw = await AsyncStorage.getItem(MODERN_COLLECTION_KEY);
  const parsed = raw ? JSON.parse(raw) : [];

  const sanitized = (Array.isArray(parsed) ? parsed : [])
    .map(sanitizeModernCollection)
    .filter(Boolean) as CartoonCollectionRecord[];

  const filtered = sanitized.filter(isCurrentFormatCollection);
  const deduped = dedupeCollections(filtered);

  return deduped;
}

async function persistCleanModernCollections(
  collections: CartoonCollectionRecord[]
): Promise<void> {
  const payload = collections.map((collection) => ({
    ...(collection.raw && typeof collection.raw === "object" ? collection.raw : {}),
    id: collection.id,
    title: collection.title,
    subtitle: collection.subtitle,
    createdAt: collection.createdAt,
    kidName: collection.kidName,
    source: collection.source,
    pieceIds: collection.pieceIds,
    motionStyle: collection.motionStyle,
    storySeedPlan: collection.storySeedPlan,
    pieces: collection.pieces.map((piece) => ({
      ...(piece.raw && typeof piece.raw === "object" ? piece.raw : {}),
      id: piece.id,
      title: piece.title,
      subtitle: piece.subtitle,
      prompt: piece.prompt,
      imageUri: piece.imageUri,
    })),
  }));

  await AsyncStorage.setItem(MODERN_COLLECTION_KEY, JSON.stringify(payload));
}

export default function StoryLibraryScreen() {
  const router = useRouter();

  const [collections, setCollections] = useState<CartoonCollectionRecord[]>([]);
  const [adaptiveHint, setAdaptiveHint] = useState<AdaptiveStoryHint | null>(null);
  const [communicationMemory, setCommunicationMemory] =
    useState<CommunicationMemorySummary | null>(null);
  const [childProfile, setChildProfile] = useState<YimmaChildProfile | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    try {
      setLoading(true);

      const [modernCollections, nextHint, childName, profile] = await Promise.all([
        loadModernCollections(),
        getAdaptiveStoryHint().catch(() => null),
        getPreferredChildName(),
        loadSharedChildProfile().catch(() => null),
      ]);
      const savedPieces = await listPieces(childName);
      const memorySummary = summarizeCommunicationMemory(savedPieces);

      const readyCollections = modernCollections.filter(isPlaybackReady);

      setCollections(readyCollections);
      setAdaptiveHint(nextHint);
      setCommunicationMemory(memorySummary);
      setChildProfile(profile);
      await persistCleanModernCollections(modernCollections);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const storyCount = useMemo(() => collections.length, [collections]);
  const profileSummary = useMemo(
    () => buildProfileSummary(childProfile),
    [childProfile]
  );

  const recommendedCollection = useMemo(
    () => getRecommendedCollection(collections, adaptiveHint),
    [collections, adaptiveHint]
  );

  const openStory = useCallback(
    (collection: CartoonCollectionRecord) => {
      router.push({
        pathname: "/story/library/cartoon/[id]",
        params: { id: collection.id },
      } as any);
    },
    [router]
  );

  const openStoryWorld = useCallback(
    (collection: CartoonCollectionRecord) => {
      router.push({
        pathname: "/story/[id]",
        params: { id: collection.id },
      } as any);
    },
    [router]
  );

  const openSeed = useCallback(
    (collection: CartoonCollectionRecord) => {
      router.push({
        pathname: "/story/seed",
        params: { id: collection.id },
      } as any);
    },
    [router]
  );

  return (
    <ScrollView
      contentContainerStyle={styles.container}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}
      showsVerticalScrollIndicator={false}
    >
      <Text style={styles.title}>My Stories</Text>
      <Pressable accessibilityRole="button" onPress={() => router.push("/my-stories" as any)} style={styles.heroStatCard}><Text style={styles.title}>My episodes</Text><Text>Watch your saved episodes.</Text></Pressable>
      <Text style={styles.sub}>
        Pick a story and press play.
      </Text>

      <View style={styles.heroStatCard}>
        <Text style={styles.heroStatNumber}>{storyCount}</Text>
        <Text style={styles.heroStatLabel}>
          {storyCount === 1 ? "Story Ready" : "Stories Ready"}
        </Text>
      </View>

      <View style={styles.memoryCard}>
        <Text style={styles.memoryEyebrow}>Communication Memory</Text>
        <Text style={styles.memoryTitle}>
          {buildMemoryTitle(communicationMemory, profileSummary)}
        </Text>
        <Text style={styles.memoryBody}>
          {buildMemoryBody(communicationMemory, profileSummary)}
        </Text>

        {communicationMemory?.repeatedSubjects?.length ? (
          <View style={styles.memoryPillRow}>
            {communicationMemory.repeatedSubjects.map((item) => (
              <View key={item.label} style={styles.memoryPill}>
                <Text style={styles.memoryPillText}>
                  {humanize(item.label)} x{item.count}
                </Text>
              </View>
            ))}
          </View>
        ) : null}

        {communicationMemory?.repeatedMeaningTags?.length ? (
          <View style={styles.memoryPillRow}>
            {communicationMemory.repeatedMeaningTags.map((item) => (
              <View key={item.label} style={styles.memoryPillSoft}>
                <Text style={styles.memoryPillSoftText}>
                  {humanize(item.label)} x{item.count}
                </Text>
              </View>
            ))}
          </View>
        ) : null}

        {communicationMemory ? (
          <Text style={styles.memoryFoot}>
            Drawing mode: {formatModeLabel(communicationMemory.strongestMode)}
            {profileSummary?.communicationMode
              ? ` - preferred ${profileSummary.communicationMode} support`
              : ""}
          </Text>
        ) : null}
      </View>

      <View style={styles.adaptiveCard}>
        <Text style={styles.adaptiveEyebrow}>Yimma Learning</Text>
        <Text style={styles.adaptiveTitle}>{buildAdaptiveTitle(adaptiveHint)}</Text>
        <Text style={styles.adaptiveBody}>{buildAdaptiveBody(adaptiveHint)}</Text>

        {adaptiveHint?.likedSubjects?.length ? (
          <View style={styles.adaptivePillRow}>
            <View style={styles.adaptivePill}>
              <Text style={styles.adaptivePillText}>
                Likes: {joinPretty(adaptiveHint.likedSubjects)}
              </Text>
            </View>
          </View>
        ) : null}

        {adaptiveHint?.preferredGoals?.length ? (
          <View style={styles.adaptivePillRow}>
            <View style={styles.adaptivePill}>
              <Text style={styles.adaptivePillText}>
                Goals: {joinPretty(adaptiveHint.preferredGoals)}
              </Text>
            </View>
          </View>
        ) : null}

        {recommendedCollection ? (
          <View style={styles.recommendedBlock}>
            <Text style={styles.recommendedLabel}>Best next story</Text>
            <Text style={styles.recommendedTitle}>{recommendedCollection.title}</Text>
            <Text style={styles.recommendedText} numberOfLines={2}>
              {getSimpleStoryText(recommendedCollection)}
            </Text>

            <View style={styles.storyActions}>
              <Pressable
                style={styles.playButton}
                onPress={() => openStory(recommendedCollection)}
              >
                <Text style={styles.playButtonText}>Play Recommended</Text>
              </Pressable>

              <Pressable
                style={styles.readButton}
                onPress={() => openSeed(recommendedCollection)}
              >
                <Text style={styles.readButtonText}>Adjust Story</Text>
              </Pressable>
            </View>
          </View>
        ) : null}
      </View>

      <View style={styles.storyShelf}>
        {collections.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyEmoji}>📚</Text>
            <Text style={styles.emptyTitle}>No stories yet</Text>
            <Text style={styles.emptyText}>
              A caregiver can set up a story first.
            </Text>
          </View>
        ) : (
          collections.map((collection) => {
            const isRecommended = recommendedCollection?.id === collection.id;

            return (
              <Pressable
                key={collection.id}
                style={[
                  styles.storyCard,
                  isRecommended && styles.storyCardRecommended,
                ]}
                onPress={() => openStory(collection)}
              >
                <View style={styles.storyCardTop}>
                  <View
                    style={[
                      styles.storyEmojiWrap,
                      isRecommended && styles.storyEmojiWrapRecommended,
                    ]}
                  >
                    <Text style={styles.storyEmoji}>
                      {getCollectionShelfEmoji(collection)}
                    </Text>
                  </View>

                  <View style={styles.storyTextWrap}>
                    <Text style={styles.storyTitle} numberOfLines={1}>
                      {collection.title || "My Story"}
                    </Text>

                    <Text style={styles.storySubtitle} numberOfLines={2}>
                      {getSimpleStoryText(collection)}
                    </Text>

                    <Text style={styles.communicationLine} numberOfLines={2}>
                      {buildCommunicationHeadline(collection, profileSummary)}
                    </Text>
                  </View>
                </View>

                <View style={styles.storyMetaRow}>
                  <View style={styles.storyChip}>
                    <Text style={styles.storyChipText}>
                      {getSimpleChipText(collection)}
                    </Text>
                  </View>

                  <View style={styles.storyWorldChip}>
                    <Text style={styles.storyWorldChipText}>
                      {getWorldFamilyPreview(collection)}
                    </Text>
                  </View>

                  {isRecommended ? (
                    <View style={styles.recommendedChip}>
                      <Text style={styles.recommendedChipText}>Recommended</Text>
                    </View>
                  ) : null}
                </View>

                <View style={styles.communicationCard}>
                  <Text style={styles.communicationLabel}>Communication Read</Text>
                  <Text style={styles.communicationText} numberOfLines={2}>
                    {buildCommunicationSupportLine(collection, profileSummary)}
                  </Text>
                </View>

                <View style={styles.storyActions}>
                  <Pressable
                    style={styles.playButton}
                    onPress={() => openStory(collection)}
                  >
                    <Text style={styles.playButtonText}>Play Story</Text>
                  </Pressable>

                  <Pressable
                    style={styles.readButton}
                    onPress={() => openStoryWorld(collection)}
                  >
                    <Text style={styles.readButtonText}>Open Story</Text>
                  </Pressable>
                </View>
              </Pressable>
            );
          })
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 20,
    paddingBottom: 32,
    backgroundColor: "#F9FAFB",
    gap: 16,
  },
  title: {
    fontSize: 28,
    fontWeight: "900",
    color: "#111827",
  },
  sub: {
    marginTop: -6,
    color: "#6B7280",
    fontWeight: "700",
    fontSize: 16,
  },
  heroStatCard: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 24,
    paddingVertical: 22,
    paddingHorizontal: 20,
    alignItems: "center",
  },
  heroStatNumber: {
    fontSize: 34,
    fontWeight: "900",
    color: "#111827",
  },
  heroStatLabel: {
    marginTop: 6,
    fontSize: 15,
    fontWeight: "800",
    color: "#6B7280",
  },
  memoryCard: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#D1FAE5",
    borderRadius: 24,
    padding: 18,
  },
  memoryEyebrow: {
    fontSize: 12,
    fontWeight: "900",
    color: "#047857",
    letterSpacing: 0.7,
    textTransform: "uppercase",
    marginBottom: 8,
  },
  memoryTitle: {
    fontSize: 22,
    fontWeight: "900",
    color: "#111827",
  },
  memoryBody: {
    marginTop: 8,
    fontSize: 15,
    lineHeight: 22,
    fontWeight: "700",
    color: "#4B5563",
  },
  memoryPillRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    marginTop: 12,
  },
  memoryPill: {
    backgroundColor: "#ECFDF5",
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginRight: 8,
    marginBottom: 8,
  },
  memoryPillText: {
    fontSize: 12,
    fontWeight: "900",
    color: "#047857",
  },
  memoryPillSoft: {
    backgroundColor: "#F8FAFC",
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginRight: 8,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  memoryPillSoftText: {
    fontSize: 12,
    fontWeight: "800",
    color: "#475569",
  },
  memoryFoot: {
    marginTop: 8,
    fontSize: 13,
    lineHeight: 19,
    color: "#475569",
    fontWeight: "700",
  },
  adaptiveCard: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#C7D2FE",
    borderRadius: 24,
    padding: 18,
  },
  adaptiveEyebrow: {
    fontSize: 12,
    fontWeight: "900",
    color: "#4338CA",
    letterSpacing: 0.7,
    textTransform: "uppercase",
    marginBottom: 8,
  },
  adaptiveTitle: {
    fontSize: 22,
    fontWeight: "900",
    color: "#111827",
  },
  adaptiveBody: {
    marginTop: 8,
    fontSize: 15,
    lineHeight: 22,
    fontWeight: "700",
    color: "#4B5563",
  },
  adaptivePillRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    marginTop: 10,
  },
  adaptivePill: {
    backgroundColor: "#EEF2FF",
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginRight: 8,
    marginBottom: 8,
  },
  adaptivePillText: {
    fontSize: 12,
    fontWeight: "800",
    color: "#4338CA",
  },
  recommendedBlock: {
    marginTop: 14,
    backgroundColor: "#F9FAFB",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 18,
    padding: 14,
  },
  recommendedLabel: {
    fontSize: 12,
    fontWeight: "900",
    color: "#6B7280",
    letterSpacing: 0.6,
    textTransform: "uppercase",
    marginBottom: 6,
  },
  recommendedTitle: {
    fontSize: 18,
    fontWeight: "900",
    color: "#111827",
  },
  recommendedText: {
    marginTop: 6,
    fontSize: 14,
    lineHeight: 21,
    color: "#4B5563",
    fontWeight: "700",
  },
  storyShelf: {
    gap: 14,
  },
  emptyCard: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 24,
    paddingVertical: 28,
    paddingHorizontal: 20,
    alignItems: "center",
  },
  emptyEmoji: {
    fontSize: 34,
    marginBottom: 10,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: "900",
    color: "#111827",
  },
  emptyText: {
    marginTop: 8,
    fontSize: 15,
    lineHeight: 22,
    fontWeight: "700",
    color: "#6B7280",
    textAlign: "center",
  },
  storyCard: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 24,
    padding: 18,
  },
  storyCardRecommended: {
    borderColor: "#C7D2FE",
    shadowColor: "#4338CA",
    shadowOpacity: 0.06,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  storyCardTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  storyEmojiWrap: {
    width: 68,
    height: 68,
    borderRadius: 20,
    backgroundColor: "#EEF2FF",
    borderWidth: 1,
    borderColor: "#C7D2FE",
    alignItems: "center",
    justifyContent: "center",
  },
  storyEmojiWrapRecommended: {
    backgroundColor: "#E0E7FF",
    borderColor: "#A5B4FC",
  },
  storyEmoji: {
    fontSize: 30,
  },
  storyTextWrap: {
    flex: 1,
  },
  storyTitle: {
    fontSize: 21,
    fontWeight: "900",
    color: "#111827",
  },
  storySubtitle: {
    marginTop: 6,
    fontSize: 15,
    lineHeight: 22,
    color: "#4B5563",
    fontWeight: "700",
  },
  communicationLine: {
    marginTop: 8,
    fontSize: 13,
    lineHeight: 19,
    color: "#1F2937",
    fontWeight: "800",
  },
  storyMetaRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    marginTop: 14,
  },
  storyChip: {
    alignSelf: "flex-start",
    backgroundColor: "#EEF2FF",
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginRight: 8,
    marginBottom: 8,
  },
  storyChipText: {
    fontSize: 13,
    fontWeight: "900",
    color: "#4338CA",
  },
  storyWorldChip: {
    alignSelf: "flex-start",
    backgroundColor: "#ECFEF4",
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginRight: 8,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: "#BBF7D0",
  },
  storyWorldChipText: {
    fontSize: 12,
    fontWeight: "900",
    color: "#166534",
  },
  recommendedChip: {
    alignSelf: "flex-start",
    backgroundColor: "#111827",
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 8,
  },
  recommendedChipText: {
    fontSize: 12,
    fontWeight: "900",
    color: "#FFFFFF",
  },
  communicationCard: {
    marginTop: 14,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 16,
    padding: 12,
  },
  communicationLabel: {
    fontSize: 11,
    fontWeight: "900",
    color: "#6366F1",
    letterSpacing: 0.5,
    textTransform: "uppercase",
  },
  communicationText: {
    marginTop: 6,
    fontSize: 13,
    lineHeight: 19,
    color: "#475569",
    fontWeight: "700",
  },
  storyActions: {
    flexDirection: "row",
    gap: 10,
    marginTop: 16,
  },
  playButton: {
    flex: 1,
    backgroundColor: "#111827",
    borderRadius: 16,
    paddingVertical: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  playButtonText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "900",
  },
  readButton: {
    flex: 1,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#D1D5DB",
    borderRadius: 16,
    paddingVertical: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  readButtonText: {
    color: "#111827",
    fontSize: 16,
    fontWeight: "800",
  },
});
