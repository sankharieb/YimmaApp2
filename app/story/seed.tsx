// app/story/seed.tsx
// ✅ FULL FILE — Story Seed
// ✅ SIMPLIFIED: goal-first caregiver setup
// ✅ KEEPS: existing storage shape and preview flow
// ✅ IMPROVED: auto-builds story text from drawing subject + inferred setting
// ✅ REDUCED: removes child-facing overload from this screen
// ✅ NEW: drawingBrain injection without re-architecting the file
// ✅ NEW: adaptive seed hint from recommender
// ✅ NEW: prefill goal from learned recommendation when empty
// ✅ NEW: stronger upstream use of child feedback loop

import AsyncStorage from "@react-native-async-storage/async-storage";
import { useFocusEffect } from "@react-navigation/native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { analyzeDrawing } from "../../ai/drawingBrain";
import { loadSkills, suggestNextSkillId, type Skill } from "../../ai/recommender";
import {
  getPreferredChildName,
  loadSharedChildProfile,
} from "../../domain/childProfileSpine";
import type { YimmaChildProfile } from "../../domain/coreSpine";

type Mood = "calm" | "happy" | "brave" | "curious" | "sleepy";
type Theme = "friendship" | "school" | "feelings" | "bedtime" | "sharing";
type MotionStyle = "gentle" | "bounce" | "drift" | "hero" | "sleepy";

const MOOD_OPTIONS: Array<{ id: Mood; label: string }> = [
  { id: "calm", label: "Calm" },
  { id: "happy", label: "Happy" },
  { id: "brave", label: "Brave" },
  { id: "curious", label: "Curious" },
  { id: "sleepy", label: "Sleepy" },
];

const THEME_OPTIONS: Array<{ id: Theme; label: string }> = [
  { id: "feelings", label: "Feelings" },
  { id: "bedtime", label: "Bedtime" },
  { id: "friendship", label: "Friendship" },
  { id: "sharing", label: "Sharing" },
  { id: "school", label: "School" },
];

const MOTION_OPTIONS: Array<{ id: MotionStyle; label: string }> = [
  { id: "gentle", label: "Gentle" },
  { id: "bounce", label: "Bouncy" },
  { id: "drift", label: "Drifting" },
  { id: "hero", label: "Hero" },
  { id: "sleepy", label: "Sleepy" },
];

type StorySeedPlan = {
  kidName?: string;
  mood: Mood;
  theme: Theme;
  motionStyle: MotionStyle;
  goal?: string;
  setting?: string;
  title: string;
  intro: string;
  openingLine: string;
  prompt: string;
  scenePlan: Array<{
    title: string;
    text: string;
    motionStyle: MotionStyle;
  }>;
  updatedAt: number;
};

type StoryProfileSummary = {
  favoriteTopic?: string;
  motivator?: string;
  strength?: string;
  calmingSupport?: string;
  communicationMode?: string;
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

const POSSIBLE_COLLECTION_KEYS = [
  "yimma_cartoon_collections",
  "yimma_story_cartoon_collections",
  "yimma_story_collections",
  "story_cartoon_collections",
  "cartoon_collections",
];

function getParamString(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return typeof value[0] === "string" ? value[0] : "";
  return typeof value === "string" ? value : "";
}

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

function normalizePiece(raw: any, index: number): CartoonPiece {
  return {
    id: safeId(raw?.id, `piece-${index}`),
    title:
      safeString(raw?.title) ||
      safeString(raw?.label) ||
      safeString(raw?.name) ||
      `Drawing ${index + 1}`,
    subtitle:
      safeString(raw?.subtitle) ||
      safeString(raw?.description) ||
      safeString(raw?.prompt) ||
      undefined,
    imageUri:
      safeString(raw?.imageUri) ||
      safeString(raw?.uri) ||
      safeString(raw?.drawingUri) ||
      safeString(raw?.thumbnailUri) ||
      undefined,
    prompt: safeString(raw?.prompt) || undefined,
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
    storySeedPlan: sanitizeStorySeedPlan(raw?.storySeedPlan),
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

async function loadCollectionFromStorage(
  targetId: string
): Promise<{ collection: CartoonCollection | null; storageKey: string | null }> {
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
      // continue
    }
  }

  return {
    collection: null,
    storageKey: null,
  };
}

function humanize(value: string): string {
  return value
    .split(/[\s_-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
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

function themeText(theme: Theme): string {
  switch (theme) {
    case "friendship":
      return "friendship and kindness";
    case "school":
      return "learning and growth";
    case "feelings":
      return "understanding feelings";
    case "bedtime":
      return "rest and routine";
    case "sharing":
    default:
      return "sharing and care";
  }
}

function moodText(mood: Mood): string {
  switch (mood) {
    case "happy":
      return "happy";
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

function subjectDisplay(subject: string): string {
  if (!subject || subject === "unknown") return "Drawing";
  return humanize(subject);
}

function sanitizeGoalText(value: string) {
  return safeString(value)
    .replace(/\b(kill|hurt|weapon|blood|attack|dead|die)\b/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeList(values: unknown): string[] {
  if (!Array.isArray(values)) return [];
  return values
    .map((value) => safeString(value))
    .filter(Boolean);
}

function buildStoryProfileSummary(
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

function buildSafetySummary(args: {
  mood: Mood;
  theme: Theme;
  motionStyle: MotionStyle;
  goal: string;
  subject: string;
}) {
  const safeGoal = sanitizeGoalText(args.goal);
  const subject = subjectDisplay(args.subject || "drawing");
  const tone =
    args.mood === "sleepy" || args.theme === "bedtime"
      ? "extra calm and winding down"
      : args.mood === "brave"
      ? "supportive and confidence-building"
      : args.mood === "happy"
      ? "bright and encouraging"
      : args.mood === "curious"
      ? "gentle and exploratory"
      : "steady and reassuring";

  const motion =
    args.motionStyle === "hero"
      ? "bold motion with safe emotional framing"
      : args.motionStyle === "bounce"
      ? "playful motion without overload"
      : args.motionStyle === "drift"
      ? "slow drifting movement"
      : args.motionStyle === "sleepy"
      ? "slow sleepy pacing"
      : "gentle movement";

  const focus = safeGoal
    ? `Story focus: ${safeGoal}.`
    : `Story focus stays centered on ${subject}.`;

  return {
    focus,
    note: `This setup keeps the story ${tone}, uses ${motion}, and stays child-appropriate around ${subject}.`,
  };
}

function buildDefaultTitle(
  collectionTitle: string,
  theme: Theme,
  mood: Mood,
  subject: string
): string {
  const moodWord =
    mood === "happy"
      ? "Happy"
      : mood === "brave"
      ? "Brave"
      : mood === "curious"
      ? "Curious"
      : mood === "sleepy"
      ? "Sleepy"
      : "Gentle";

  if (subject && subject !== "unknown") {
    return `${moodWord} ${subjectDisplay(subject)}`;
  }

  const base = safeString(collectionTitle, "My Story");
  const themeWord =
    theme === "friendship"
      ? "Friendship"
      : theme === "school"
      ? "School"
      : theme === "feelings"
      ? "Feelings"
      : theme === "bedtime"
      ? "Bedtime"
      : "Sharing";

  return `${moodWord} ${themeWord}: ${base}`;
}

function buildDefaultOpeningLine(
  kidName: string,
  setting: string,
  mood: Mood,
  subject: string
): string {
  const child = safeString(kidName, "Your child");
  const place = prettySetting(setting);
  const storySubject =
    subject && subject !== "unknown"
      ? subjectDisplay(subject).toLowerCase()
      : "drawing";

  switch (mood) {
    case "happy":
      return `${child} begins in ${place}, where the ${storySubject} brings a bright and playful feeling.`;
    case "brave":
      return `${child} begins in ${place}, where the ${storySubject} helps the story feel strong and brave.`;
    case "curious":
      return `${child} begins in ${place}, ready to discover what the ${storySubject} can become.`;
    case "sleepy":
      return `${child} begins in ${place}, where the ${storySubject} belongs to a soft and sleepy moment.`;
    case "calm":
    default:
      return `${child} begins in ${place}, where the ${storySubject} helps the story feel calm and steady.`;
  }
}

function buildDefaultIntro(
  kidName: string,
  theme: Theme,
  goal: string,
  subject: string,
  setting: string,
  adaptiveGoalHint?: string
): string {
  const child = safeString(kidName, "Your child");
  const goalText = safeString(goal) || safeString(adaptiveGoalHint);
  const place = prettySetting(setting);
  const storySubject =
    subject && subject !== "unknown"
      ? subjectDisplay(subject).toLowerCase()
      : "drawing";

  if (goalText) {
    return `${child} moves through a story about ${themeText(theme)}. The ${storySubject} becomes part of the journey in ${place}, gently leading toward ${goalText}.`;
  }

  return `${child} moves through a story about ${themeText(theme)}. The ${storySubject} becomes part of the journey in ${place}.`;
}

function buildDefaultPrompt(
  collectionTitle: string,
  mood: Mood,
  theme: Theme,
  setting: string,
  subject: string,
  adaptiveGoalHint?: string
): string {
  const baseTitle = safeString(collectionTitle, "saved drawings");
  const subjectText = subject && subject !== "unknown" ? subject : "drawing";
  const adaptiveText = safeString(adaptiveGoalHint)
    ? ` Let the story gently support ${safeString(adaptiveGoalHint)}.`
    : "";
  return `Turn ${baseTitle} into a ${moodText(mood)} story about ${themeText(theme)}. Keep the story centered on ${subjectText}, and place it in ${prettySetting(setting)}.${adaptiveText}`;
}

function buildPersonalizedPromptMemory(
  summary: StoryProfileSummary | null
) {
  if (!summary) return "";

  const parts = [
    summary.favoriteTopic ? `Use ${summary.favoriteTopic} as a familiar interest.` : "",
    summary.motivator ? `Keep ${summary.motivator} as a motivating reward or bridge.` : "",
    summary.strength ? `Lead with your child's strength in ${summary.strength}.` : "",
    summary.calmingSupport ? `If the story gets hard, return to ${summary.calmingSupport}.` : "",
    summary.communicationMode ? `Keep the story friendly for ${summary.communicationMode} communication.` : "",
  ].filter(Boolean);

  return parts.join(" ");
}

function buildScenePlan(
  pieces: CartoonPiece[],
  motionStyle: MotionStyle,
  theme: Theme,
  setting: string,
  primarySubject: string
): Array<{ title: string; text: string; motionStyle: MotionStyle }> {
  const place = prettySetting(setting);

  return pieces.map((piece, index) => {
    const total = pieces.length;
    const title = safeString(piece.title, `Scene ${index + 1}`);
    const subject = pieceSubject(piece) || primarySubject || "drawing";

    let text = "";
    if (total <= 1) {
      text = `${title} becomes the main story moment. The ${subject} carries the full feeling of the story in ${place}, with a focus on ${themeText(theme)}.`;
    } else if (index === 0) {
      text = `${title} opens the story. The ${subject} introduces the setting in ${place} and begins the feeling of ${themeText(theme)}.`;
    } else if (index === total - 1) {
      text = `${title} closes the story. The ${subject} helps bring the story toward a gentle ending in ${place}.`;
    } else {
      text = `${title} keeps the story moving. The ${subject} helps the journey continue in ${place}.`;
    }

    return {
      title,
      text,
      motionStyle,
    };
  });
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

    const mergedObject = {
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

    if (Array.isArray(parsed)) {
      const updated = parsed.map((item: any) =>
        safeId(item?.id, "") === updatedCollection.id ? mergedObject : item
      );
      await AsyncStorage.setItem(storageKey, JSON.stringify(updated));
      return;
    }

    if (parsed && typeof parsed === "object") {
      if (safeId((parsed as any)?.id, "") === updatedCollection.id) {
        await AsyncStorage.setItem(storageKey, JSON.stringify(mergedObject));
        return;
      }

      const updatedObject: Record<string, any> = { ...parsed };
      let changed = false;

      for (const key of Object.keys(updatedObject)) {
        const entry = updatedObject[key];
        if (Array.isArray(entry)) {
          updatedObject[key] = entry.map((item: any) => {
            if (safeId(item?.id, "") !== updatedCollection.id) return item;
            changed = true;
            return mergedObject;
          });
        }
      }

      if (changed) {
        await AsyncStorage.setItem(storageKey, JSON.stringify(updatedObject));
      }
    }
  } catch {
    // preserve flow
  }
}

export default function StorySeedScreen() {
  const router = useRouter();
  const params = useLocalSearchParams();
  const collectionId = useMemo(
    () => getParamString(params?.id as string | string[] | undefined),
    [params]
  );

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [sharedChildName, setSharedChildName] = useState("");
  const [childProfile, setChildProfile] = useState<YimmaChildProfile | null>(null);
  const [storageKey, setStorageKey] = useState<string | null>(null);
  const [collection, setCollection] = useState<CartoonCollection | null>(null);
  const [goal, setGoal] = useState("");
  const [selectedMood, setSelectedMood] = useState<Mood>("calm");
  const [selectedTheme, setSelectedTheme] = useState<Theme>("feelings");
  const [selectedMotionStyle, setSelectedMotionStyle] =
    useState<MotionStyle>("gentle");
  const [recommendedSkillId, setRecommendedSkillId] = useState("");
  const [recommendedSkillName, setRecommendedSkillName] = useState("");

  const primarySubject = useMemo(
    () => (collection ? inferPrimarySubject(collection) : ""),
    [collection]
  );

  const heroPiece = useMemo(
    () => (collection?.pieces?.length ? collection.pieces[0] : null),
    [collection]
  );

  const heroBrain = useMemo(() => {
    if (!heroPiece) return null;

    const heroStrokes = Array.isArray(heroPiece.raw?.strokes)
      ? heroPiece.raw.strokes.map((stroke: any) => ({
          path: Array.isArray(stroke?.path) ? stroke.path : [],
          color: safeString(stroke?.color) || undefined,
        }))
      : Array.isArray(heroPiece.raw?.miniStrokes)
      ? heroPiece.raw.miniStrokes.map((stroke: any) => ({
          path: Array.isArray(stroke?.path) ? stroke.path : [],
          color: safeString(stroke?.color) || undefined,
        }))
      : [];

    return analyzeDrawing({
      title: heroPiece.title,
      subtitle: heroPiece.subtitle,
      prompt: heroPiece.prompt,
      labels: Array.isArray(heroPiece.raw?.labels) ? heroPiece.raw.labels : undefined,
      subjectLabel: safeString(heroPiece.raw?.subjectLabel) || undefined,
      subjectGuess: safeString(heroPiece.raw?.subjectGuess) || undefined,
      rawType: safeString(heroPiece.raw?.type) || undefined,
      rawCategory: safeString(heroPiece.raw?.category) || undefined,
      description:
        safeString(heroPiece.raw?.description) ||
        safeString(heroPiece.raw?.sceneText) ||
        safeString(heroPiece.raw?.storyLine) ||
        undefined,
      recognizedSubjects: Array.isArray(heroPiece.raw?.recognizedSubjects)
        ? heroPiece.raw.recognizedSubjects
        : collection?.storySeedPlan?.recognizedSubjects,
      subjectConfidence:
        typeof heroPiece.raw?.subjectConfidence === "number"
          ? heroPiece.raw.subjectConfidence
          : undefined,
      subjectLocked: heroPiece.raw?.subjectLocked === true,
      strokes: heroStrokes,
      strokesCount: Array.isArray(heroPiece.raw?.strokes)
        ? heroPiece.raw.strokes.length
        : Array.isArray(heroPiece.raw?.miniStrokes)
        ? heroPiece.raw.miniStrokes.length
        : undefined,
      hasImage: Boolean(heroPiece.imageUri),
      missionTitle: safeString(collection?.storySeedPlan?.title) || undefined,
      missionGoal: safeString(goal) || safeString(recommendedSkillName) || undefined,
    });
  }, [heroPiece, collection?.storySeedPlan?.title, goal, recommendedSkillName]);

  const inferredSetting = useMemo(() => {
    if (heroBrain?.suggestedSetting) return heroBrain.suggestedSetting;
    return inferSettingFromSubject(primarySubject);
  }, [heroBrain, primarySubject]);

  const seedMood = selectedMood;
  const seedTheme = selectedTheme;
  const seedMotionStyle = selectedMotionStyle;
  const seedKidName = collection?.storySeedPlan?.kidName || sharedChildName || "";
  const storyProfileSummary = useMemo(
    () => buildStoryProfileSummary(childProfile),
    [childProfile]
  );
  const seedSetting =
    safeString(collection?.storySeedPlan?.setting) ||
    inferredSetting ||
    "calm_space";

  const effectiveGoal = useMemo(
    () => sanitizeGoalText(safeString(goal) || safeString(recommendedSkillName)),
    [goal, recommendedSkillName]
  );

  const safetySummary = useMemo(() => {
    return buildSafetySummary({
      mood: seedMood,
      theme: seedTheme,
      motionStyle: seedMotionStyle,
      goal: effectiveGoal,
      subject: heroBrain?.displayName || primarySubject,
    });
  }, [
    effectiveGoal,
    heroBrain?.displayName,
    primarySubject,
    seedMood,
    seedMotionStyle,
    seedTheme,
  ]);

  const personalizedPromptMemory = useMemo(
    () => buildPersonalizedPromptMemory(storyProfileSummary),
    [storyProfileSummary]
  );

  const derivedTitle = useMemo(() => {
    if (!collection) return "";

    if (heroBrain?.displayName) {
      const moodWord =
        seedMood === "happy"
          ? "Happy"
          : seedMood === "brave"
          ? "Brave"
          : seedMood === "curious"
          ? "Curious"
          : seedMood === "sleepy"
          ? "Sleepy"
          : "Gentle";

      return `${moodWord} ${heroBrain.displayName}`;
    }

    return buildDefaultTitle(collection.title, seedTheme, seedMood, primarySubject);
  }, [collection, heroBrain, primarySubject, seedMood, seedTheme]);

  const derivedOpeningLine = useMemo(() => {
    if (heroBrain) {
      const child = safeString(seedKidName, "Your child");
      const place = prettySetting(seedSetting);
      const firstMeaning = heroBrain.meaningTags[0] || "expression";

      return `${child} begins in ${place}, where the drawing becomes ${heroBrain.displayName.toLowerCase()} and opens a story about ${firstMeaning}.`;
    }

    return buildDefaultOpeningLine(
      seedKidName,
      seedSetting,
      seedMood,
      primarySubject
    );
  }, [heroBrain, primarySubject, seedKidName, seedMood, seedSetting]);

  const derivedIntro = useMemo(() => {
    if (heroBrain) {
      const child = safeString(seedKidName, "Your child");
      const place = prettySetting(seedSetting);
      const goalText = effectiveGoal;
      const meaningLine = heroBrain.meaningTags.length
        ? heroBrain.meaningTags.join(", ")
        : "expression";
      const missionLine =
        heroBrain.missionBridge.relevance !== "none"
          ? ` ${heroBrain.missionBridge.explanation}`
          : "";

      if (goalText) {
        return `${child} moves through a story in ${place}. The drawing is understood as ${heroBrain.displayName.toLowerCase()}, carrying ideas of ${meaningLine}, and gently leads toward ${goalText}.${missionLine}`;
      }

      return `${child} moves through a story in ${place}. The drawing is understood as ${heroBrain.displayName.toLowerCase()}, carrying ideas of ${meaningLine}.${missionLine}`;
    }

    return buildDefaultIntro(
      seedKidName,
      seedTheme,
      effectiveGoal,
      primarySubject,
      seedSetting,
      recommendedSkillName
    );
  }, [
    effectiveGoal,
    heroBrain,
    primarySubject,
    recommendedSkillName,
    seedKidName,
    seedSetting,
    seedTheme,
  ]);

  const derivedPrompt = useMemo(() => {
    if (!collection) return "";

    if (heroBrain) {
      const factText = heroBrain.facts[0]?.label ? ` Include this idea: ${heroBrain.facts[0].label}` : "";
      const missionText =
        heroBrain.missionBridge.relevance !== "none"
          ? ` Connect it to the goal through ${heroBrain.missionBridge.explanation.toLowerCase()}`
          : "";
      const goalText = effectiveGoal
        ? ` Let the story support ${effectiveGoal.toLowerCase()}.`
        : "";
      const profileText = personalizedPromptMemory ? ` ${personalizedPromptMemory}` : "";

      return `Turn ${collection.title} into a ${moodText(seedMood)} story about ${heroBrain.displayName.toLowerCase()}. Keep the world in ${prettySetting(seedSetting)} and build around ${heroBrain.meaningTags.join(", ")}.${missionText}${goalText}${factText}${profileText}`;
    }

    const basePrompt = buildDefaultPrompt(
      collection.title,
      seedMood,
      seedTheme,
      seedSetting,
      primarySubject,
      recommendedSkillName
    );
    return personalizedPromptMemory
      ? `${basePrompt} ${personalizedPromptMemory}`
      : basePrompt;
  }, [
    collection,
    effectiveGoal,
    heroBrain,
    personalizedPromptMemory,
    primarySubject,
    recommendedSkillName,
    seedMood,
    seedSetting,
    seedTheme,
  ]);

  const hydrateForm = useCallback((nextCollection: CartoonCollection | null) => {
    if (!nextCollection) return;
    setGoal(safeString(nextCollection.storySeedPlan?.goal));
    setSelectedMood(nextCollection.storySeedPlan?.mood || "calm");
    setSelectedTheme(nextCollection.storySeedPlan?.theme || "feelings");
    setSelectedMotionStyle(nextCollection.storySeedPlan?.motionStyle || "gentle");
  }, []);

  const loadAdaptiveRecommendation = useCallback(async () => {
    try {
      const [skills, suggestedId] = await Promise.all([
        loadSkills(),
        suggestNextSkillId(),
      ]);

      const suggestedSkill: Skill | undefined = skills.find(
        (skill) => skill.id === suggestedId
      );

      setRecommendedSkillId(suggestedSkill?.id || "");
      setRecommendedSkillName(suggestedSkill?.name || "");

      setGoal((current) =>
        safeString(current) ? current : safeString(suggestedSkill?.name)
      );
    } catch {
      setRecommendedSkillId("");
      setRecommendedSkillName("");
    }
  }, []);

  const loadSeed = useCallback(async () => {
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
    hydrateForm(result.collection);
    await loadAdaptiveRecommendation();
    setLoading(false);
  }, [collectionId, hydrateForm, loadAdaptiveRecommendation]);

  useFocusEffect(
    useCallback(() => {
      loadSeed();
    }, [loadSeed])
  );

  useFocusEffect(
    useCallback(() => {
      let alive = true;

      (async () => {
        try {
          const [preferredName, profile] = await Promise.all([
            getPreferredChildName(),
            loadSharedChildProfile(),
          ]);
          if (alive) {
            setSharedChildName(preferredName || "");
            setChildProfile(profile);
          }
        } catch {
          if (alive) {
            setSharedChildName("");
            setChildProfile(null);
          }
        }
      })();

      return () => {
        alive = false;
      };
    }, [])
  );

  const sceneCount = collection?.pieces.length ?? 0;

  const saveSeed = useCallback(async () => {
    if (!collection) return;

    try {
      setSaving(true);

      const finalSetting = seedSetting;

      const nextSeed: StorySeedPlan = {
        kidName: safeString(seedKidName) || undefined,
        mood: seedMood,
        theme: seedTheme,
        motionStyle: seedMotionStyle,
        goal: effectiveGoal || undefined,
        setting: finalSetting,
        title: safeString(derivedTitle),
        intro: safeString(derivedIntro),
        openingLine: safeString(derivedOpeningLine),
        prompt: safeString(derivedPrompt),
        scenePlan: buildScenePlan(
          collection.pieces,
          seedMotionStyle,
          seedTheme,
          finalSetting,
          heroBrain?.subject || primarySubject
        ),
        updatedAt: Date.now(),
      };

      const updatedCollection: CartoonCollection = {
        ...collection,
        storySeedPlan: nextSeed,
        raw: {
          ...(collection.raw && typeof collection.raw === "object"
            ? collection.raw
            : {}),
          storySeedPlan: nextSeed,
          storySafetyProfile: {
            mood: seedMood,
            theme: seedTheme,
            motionStyle: seedMotionStyle,
            focus: safetySummary.focus,
            note: safetySummary.note,
            storyProfileSummary,
          },
        },
      };

      await saveCollectionToStorage(storageKey, updatedCollection);
      setCollection(updatedCollection);
      router.push(`/story/preview?id=${updatedCollection.id}`);
    } finally {
      setSaving(false);
    }
  }, [
    collection,
    derivedIntro,
    derivedOpeningLine,
    derivedPrompt,
    derivedTitle,
    effectiveGoal,
    heroBrain,
    primarySubject,
    router,
    seedKidName,
    seedMood,
    seedMotionStyle,
    seedSetting,
    seedTheme,
    safetySummary.focus,
    safetySummary.note,
    storyProfileSummary,
    storageKey,
  ]);

  if (loading) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centerWrap}>
          <ActivityIndicator size="large" />
          <Text style={styles.loadingText}>Loading story setup…</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!collection) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centerWrap}>
          <Text style={styles.errorTitle}>Story setup unavailable</Text>
          <Text style={styles.errorText}>
            This story collection could not be loaded.
          </Text>

          <Pressable
            style={styles.primaryButton}
            onPress={() => router.push("/story/library" as any)}
          >
            <Text style={styles.primaryButtonText}>Open Story Library</Text>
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
          <Text style={styles.eyebrow}>Caregiver Setup</Text>
          <Text style={styles.title}>Story Goal</Text>
          <Text style={styles.subtitle}>
            Keep this step simple. The drawing is already being understood and the
            story will build around it automatically. Add the main goal, then move
            to preview.
          </Text>

          <View style={styles.infoRow}>
            <View style={styles.infoPill}>
              <Text style={styles.infoPillText}>{sceneCount} scenes</Text>
            </View>
            <View style={styles.infoPill}>
              <Text style={styles.infoPillText}>{collection.title}</Text>
            </View>
            {heroBrain?.displayName ? (
              <View style={styles.infoPill}>
                <Text style={styles.infoPillText}>
                  Subject: {heroBrain.displayName}
                </Text>
              </View>
            ) : primarySubject ? (
              <View style={styles.infoPill}>
                <Text style={styles.infoPillText}>
                  Subject: {subjectDisplay(primarySubject)}
                </Text>
              </View>
            ) : null}
            <View style={styles.infoPill}>
              <Text style={styles.infoPillText}>
                Auto background: {seedSetting}
              </Text>
            </View>
            {heroBrain?.meaningTags?.[0] ? (
              <View style={styles.infoPill}>
                <Text style={styles.infoPillText}>
                  Meaning: {heroBrain.meaningTags[0]}
                </Text>
              </View>
            ) : null}
            {recommendedSkillName ? (
              <View style={styles.infoPill}>
                <Text style={styles.infoPillText}>
                  Adaptive next skill: {recommendedSkillName}
                </Text>
              </View>
            ) : null}
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>What should this story help with?</Text>
          <Text style={styles.helpText}>
            Example goals: calming down, brushing teeth, bedtime, making a
            friend, sharing, trying again, homework, or talking about feelings.
          </Text>

          {recommendedSkillName ? (
            <View style={styles.recommendBlock}>
              <Text style={styles.recommendLabel}>Suggested from recent feedback</Text>
              <Text style={styles.recommendText}>{recommendedSkillName}</Text>
              <Text style={styles.recommendHelp}>
                Yimma can use this learned suggestion if you leave the goal as is,
                or you can replace it with a different goal.
              </Text>
            </View>
          ) : null}

          <Text style={styles.label}>Story goal</Text>
          <TextInput
            value={goal}
            onChangeText={setGoal}
            placeholder="Example: talking about feelings"
            placeholderTextColor="#9CA3AF"
            style={styles.input}
          />
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Caregiver Story Controls</Text>
          <Text style={styles.helpText}>
            Choose the emotional tone, learning theme, and motion style before preview.
            These controls keep the story safer, calmer, and more intentional.
          </Text>

          {storyProfileSummary ? (
            <View style={styles.recommendBlock}>
              <Text style={styles.recommendLabel}>Child profile guidance</Text>
              <Text style={styles.recommendText}>
                {storyProfileSummary.favoriteTopic
                  ? `Favorite topic: ${storyProfileSummary.favoriteTopic}`
                  : "Using the shared child profile"}
              </Text>
              <Text style={styles.recommendHelp}>
                {personalizedPromptMemory || "Yimma will shape this story around your child's care profile."}
              </Text>
            </View>
          ) : null}

          <Text style={styles.label}>Tone</Text>
          <View style={styles.optionRow}>
            {MOOD_OPTIONS.map((option) => (
              <Pressable
                key={option.id}
                style={[
                  styles.optionChip,
                  selectedMood === option.id && styles.optionChipActive,
                ]}
                onPress={() => setSelectedMood(option.id)}
              >
                <Text
                  style={[
                    styles.optionChipText,
                    selectedMood === option.id && styles.optionChipTextActive,
                  ]}
                >
                  {option.label}
                </Text>
              </Pressable>
            ))}
          </View>

          <Text style={styles.label}>Theme</Text>
          <View style={styles.optionRow}>
            {THEME_OPTIONS.map((option) => (
              <Pressable
                key={option.id}
                style={[
                  styles.optionChip,
                  selectedTheme === option.id && styles.optionChipActive,
                ]}
                onPress={() => setSelectedTheme(option.id)}
              >
                <Text
                  style={[
                    styles.optionChipText,
                    selectedTheme === option.id && styles.optionChipTextActive,
                  ]}
                >
                  {option.label}
                </Text>
              </Pressable>
            ))}
          </View>

          <Text style={styles.label}>Motion</Text>
          <View style={styles.optionRow}>
            {MOTION_OPTIONS.map((option) => (
              <Pressable
                key={option.id}
                style={[
                  styles.optionChip,
                  selectedMotionStyle === option.id && styles.optionChipActive,
                ]}
                onPress={() => setSelectedMotionStyle(option.id)}
              >
                <Text
                  style={[
                    styles.optionChipText,
                    selectedMotionStyle === option.id &&
                      styles.optionChipTextActive,
                  ]}
                >
                  {option.label}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Safety Summary</Text>
          <View style={styles.previewBlock}>
            <Text style={styles.previewLabel}>Story focus</Text>
            <Text style={styles.previewText}>{safetySummary.focus}</Text>
          </View>
          <View style={styles.previewBlock}>
            <Text style={styles.previewLabel}>Safety note</Text>
            <Text style={styles.previewText}>{safetySummary.note}</Text>
          </View>
        </View>

        {heroBrain ? (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Drawing understanding</Text>

            <View style={styles.previewBlock}>
              <Text style={styles.previewLabel}>AI subject</Text>
              <Text style={styles.previewText}>{heroBrain.displayName}</Text>
            </View>

            <View style={styles.previewBlock}>
              <Text style={styles.previewLabel}>Meaning</Text>
              <Text style={styles.previewText}>
                {heroBrain.meaningTags.length
                  ? heroBrain.meaningTags.join(", ")
                  : "expression"}
              </Text>
            </View>

            <View style={styles.previewBlock}>
              <Text style={styles.previewLabel}>Mission bridge</Text>
              <Text style={styles.previewText}>
                {heroBrain.missionBridge.explanation}
              </Text>
            </View>
          </View>
        ) : null}

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Auto story setup</Text>

          <View style={styles.previewBlock}>
            <Text style={styles.previewLabel}>Title</Text>
            <Text style={styles.previewText}>{derivedTitle || "My Story"}</Text>
          </View>

          <View style={styles.previewBlock}>
            <Text style={styles.previewLabel}>Opening line</Text>
            <Text style={styles.previewText}>
              {derivedOpeningLine || "The story begins."}
            </Text>
          </View>

          <View style={styles.previewBlock}>
            <Text style={styles.previewLabel}>Story intro</Text>
            <Text style={styles.previewText}>
              {derivedIntro || "The drawing becomes part of the story."}
            </Text>
          </View>

          <View style={styles.previewBlock}>
            <Text style={styles.previewLabel}>Prompt memory</Text>
            <Text style={styles.previewText}>
              {derivedPrompt || "Build a gentle story from the drawing."}
            </Text>
          </View>

          {personalizedPromptMemory ? (
            <View style={styles.previewBlock}>
              <Text style={styles.previewLabel}>Profile personalization</Text>
              <Text style={styles.previewText}>{personalizedPromptMemory}</Text>
            </View>
          ) : null}
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>What happens next</Text>
          <Text style={styles.helpText}>
            Save this setup to build the preview. The preview should match the
            drawing more closely, and later your child can react to the story and
            ask for changes.
          </Text>

          <View style={styles.actionStack}>
            <Pressable
              style={styles.secondaryButton}
              onPress={() => router.back()}
            >
              <Text style={styles.secondaryButtonText}>Back</Text>
            </Pressable>

            <Pressable
              style={[
                styles.primaryButtonWide,
                saving && styles.primaryButtonDisabled,
              ]}
              onPress={saveSeed}
              disabled={saving}
            >
              <Text style={styles.primaryButtonText}>
                {saving ? "Saving…" : "Save and Open Preview"}
              </Text>
            </Pressable>
          </View>
        </View>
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
  subtitle: {
    fontSize: 15,
    color: "#6B7280",
    marginTop: 8,
    fontWeight: "600",
    lineHeight: 22,
  },
  infoRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    marginTop: 14,
  },
  infoPill: {
    backgroundColor: "#EEF2FF",
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginRight: 10,
    marginBottom: 10,
  },
  infoPillText: {
    fontSize: 12,
    fontWeight: "800",
    color: "#4338CA",
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "900",
    color: "#111827",
    marginBottom: 10,
  },
  label: {
    fontSize: 13,
    fontWeight: "900",
    color: "#374151",
    marginTop: 8,
    marginBottom: 8,
    textTransform: "uppercase",
  },
  input: {
    backgroundColor: "#F9FAFB",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: "#111827",
    fontWeight: "600",
  },
  optionRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    marginTop: 2,
  },
  optionChip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#FFFFFF",
  },
  optionChipActive: {
    backgroundColor: "#EEF2FF",
    borderColor: "#A5B4FC",
  },
  optionChipText: {
    color: "#111827",
    fontWeight: "800",
    fontSize: 13,
  },
  optionChipTextActive: {
    color: "#3730A3",
  },
  helpText: {
    fontSize: 15,
    lineHeight: 23,
    color: "#4B5563",
    fontWeight: "600",
  },
  recommendBlock: {
    backgroundColor: "#EEF2FF",
    borderWidth: 1,
    borderColor: "#C7D2FE",
    borderRadius: 16,
    padding: 14,
    marginTop: 8,
    marginBottom: 6,
  },
  recommendLabel: {
    fontSize: 12,
    fontWeight: "900",
    color: "#4338CA",
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginBottom: 6,
  },
  recommendText: {
    fontSize: 16,
    lineHeight: 22,
    color: "#111827",
    fontWeight: "900",
    marginBottom: 6,
  },
  recommendHelp: {
    fontSize: 13,
    lineHeight: 20,
    color: "#4B5563",
    fontWeight: "600",
  },
  previewBlock: {
    backgroundColor: "#F9FAFB",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 16,
    padding: 14,
    marginTop: 10,
  },
  previewLabel: {
    fontSize: 12,
    fontWeight: "900",
    color: "#6B7280",
    textTransform: "uppercase",
    marginBottom: 6,
    letterSpacing: 0.5,
  },
  previewText: {
    fontSize: 15,
    lineHeight: 22,
    color: "#111827",
    fontWeight: "700",
  },
  actionStack: {
    marginTop: 14,
  },
  primaryButton: {
    backgroundColor: "#4F46E5",
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryButtonWide: {
    backgroundColor: "#4F46E5",
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 10,
  },
  primaryButtonDisabled: {
    opacity: 0.6,
  },
  primaryButtonText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "900",
  },
  secondaryButton: {
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#D1D5DB",
  },
  secondaryButtonText: {
    color: "#111827",
    fontSize: 15,
    fontWeight: "800",
  },
});

