import AsyncStorage from "@react-native-async-storage/async-storage";

import {
  type YimmaChildProfile,
  type YimmaCommunicationMode,
  type YimmaInstructionStyle,
  type YimmaPromptLevel,
  type YimmaRoutinePace,
  type YimmaSensoryMode,
  type YimmaVoiceLanguage,
} from "./coreSpine";
import { loadProfile, saveProfile, type ChildProfile } from "../data/profile";
import { loadRoutineSpineSnapshot } from "./routineSpine";
import {
  listPieces,
  summarizeCommunicationMemory,
  type CommunicationMemorySummary,
} from "../data/pieces";
import { loadLogs, type SessionLog } from "../data/sessionLogs";

const CHILD_PROFILE_KEY = "yimma.childProfile.v1";
export const DEFAULT_CHILD_ID = "default-child";
export const DEFAULT_CHILD_NAME = "Michel";

export function createSharedChildId(
  now: number = Date.now(),
  randomValue: number = Math.random()
): string {
  const timestamp = Math.max(0, Math.floor(now)).toString(36);
  const entropy = Math.min(Math.max(randomValue, 0), 0.999999999999)
    .toString(36)
    .slice(2, 10)
    .padEnd(8, "0");
  return `child_${timestamp}_${entropy}`;
}

export type SharedStoryInsightSummary = {
  totalStarts: number;
  totalHelpful: number;
  totalCompleted: number;
  totalReplayed: number;
  topHelpfulTheme?: string;
  topHelpfulMood?: string;
  mostReplayedTitle?: string;
};

export type SharedRoutineInsightSummary = {
  totalRoutines: number;
  activeRoutines: number;
  strongestRoutineTitle?: string;
  highestIndependenceRate: number;
  highestCompletionRate: number;
};

export type SharedChildProfileSnapshot = {
  profile: YimmaChildProfile;
  routineInsights: SharedRoutineInsightSummary;
  communicationMemory: CommunicationMemorySummary;
  storyInsights: SharedStoryInsightSummary | null;
  generatedAt: number;
};

function normalizeList(values: unknown): string[] {
  if (!Array.isArray(values)) return [];

  const seen = new Set<string>();
  const next: string[] = [];
  for (const raw of values) {
    const value = String(raw || "").trim();
    if (!value) continue;
    if (seen.has(value)) continue;
    seen.add(value);
    next.push(value);
  }
  return next;
}

function toPromptDefaults(focusAreas: string[]): Partial<Record<string, YimmaPromptLevel>> {
  const joined = focusAreas.map((item) => item.toLowerCase());
  const out: Partial<Record<string, YimmaPromptLevel>> = {};

  if (joined.some((item) => item.includes("communication"))) {
    out.communication = "visual";
  }
  if (joined.some((item) => item.includes("emotional") || item.includes("regulation"))) {
    out.calming = "gesture";
  }
  if (joined.some((item) => item.includes("daily") || item.includes("self-care"))) {
    out.hygiene = "verbal";
    out.bedtime = "visual";
  }

  return out;
}

function inferCommunicationModes(profile: ChildProfile | null): YimmaCommunicationMode[] {
  const modes = new Set<YimmaCommunicationMode>(["drawing"]);
  const diagnosis = String(profile?.diagnosis || "").toLowerCase();
  const focusAreas = normalizeList(profile?.focusAreas).map((item) =>
    item.toLowerCase()
  );

  if (diagnosis.includes("speech") || focusAreas.some((item) => item.includes("communication"))) {
    modes.add("speech");
    modes.add("gesture");
  }
  if (focusAreas.some((item) => item.includes("emotion") || item.includes("regulation"))) {
    modes.add("emotion");
  }

  return Array.from(modes);
}

function buildDefaultChildProfile(): YimmaChildProfile {
  return {
    id: DEFAULT_CHILD_ID,
    displayName: DEFAULT_CHILD_NAME,
    communicationPreferences: {
      primaryModes: ["drawing"],
      usesVisualSupports: true,
      usesSpeechSupport: false,
      preferredVoiceRate: 0.92,
      voiceLanguage: "en-US",
      routinePace: "steady",
      instructionStyle: "balanced",
    },
    regulationProfile: {
      sensoryTriggers: [],
      calmingSupports: [],
      preferredTransitions: [],
      sensoryMode: "balanced",
    },
    motivationProfile: {
      favoriteTopics: [],
      favoriteCharacters: [],
      motivators: [],
    },
    learningProfile: {
      focusAreas: [],
      promptDefaultsByDomain: {},
      strengths: [],
      companionAdaptation: {
        moreVisual: false,
        fewerWords: false,
        moreBodyCues: true,
        moreReassurance: true,
        kidCanvasMode: true,
        toddlerCanvasMode: false,
        blankCanvasMode: false,
        toolbarAlignment: "center",
        teachingStrictness: "balanced",
        magicPlaybackStyle: "more_story",
        warningPreferences: {},
      },
      supportFadingEnabled: true,
      fadeAfterIndependentSteps: 3,
      restoreSupportAfterStruggles: 2,
    },
    caregiverNotes: "",
    updatedAt: Date.now(),
  };
}

function mergeLegacyProfile(
  base: YimmaChildProfile,
  legacy: ChildProfile | null
): YimmaChildProfile {
  const favoriteThings = normalizeList(legacy?.favoriteThings);
  const focusAreas = normalizeList(legacy?.focusAreas);
  const diagnoses = normalizeList(
    String(legacy?.diagnosis || "")
      .split(/[,;\n]/)
      .map((item) => item.trim())
  );

  return {
    ...base,
    displayName: String(legacy?.name || "").trim() || base.displayName || DEFAULT_CHILD_NAME,
    ageYears:
      typeof legacy?.age === "number" && Number.isFinite(legacy.age)
        ? legacy.age
        : base.ageYears,
    diagnoses: diagnoses.length ? diagnoses : base.diagnoses,
    communicationPreferences: {
      ...base.communicationPreferences,
      primaryModes:
        base.communicationPreferences.primaryModes?.length
          ? base.communicationPreferences.primaryModes
          : inferCommunicationModes(legacy),
      usesVisualSupports: true,
      usesSpeechSupport:
        base.communicationPreferences.usesSpeechSupport ||
        diagnoses.some((item) => item.toLowerCase().includes("speech")),
    },
    motivationProfile: {
      ...base.motivationProfile,
      favoriteTopics: favoriteThings.length
        ? favoriteThings
        : base.motivationProfile.favoriteTopics,
      motivators:
        base.motivationProfile.motivators.length > 0
          ? base.motivationProfile.motivators
          : favoriteThings,
    },
    learningProfile: {
      ...base.learningProfile,
      focusAreas: focusAreas.length ? focusAreas : base.learningProfile.focusAreas,
      companionAdaptation: {
        moreVisual: Boolean(base.learningProfile.companionAdaptation?.moreVisual),
        fewerWords: Boolean(base.learningProfile.companionAdaptation?.fewerWords),
        moreBodyCues:
          base.learningProfile.companionAdaptation?.moreBodyCues !== false,
        moreReassurance:
          base.learningProfile.companionAdaptation?.moreReassurance !== false,
        kidCanvasMode:
          base.learningProfile.companionAdaptation?.kidCanvasMode !== false,
        toddlerCanvasMode: Boolean(
          base.learningProfile.companionAdaptation?.toddlerCanvasMode
        ),
        blankCanvasMode: Boolean(
          base.learningProfile.companionAdaptation?.blankCanvasMode
        ),
        toolbarAlignment:
          base.learningProfile.companionAdaptation?.toolbarAlignment === "left" ||
          base.learningProfile.companionAdaptation?.toolbarAlignment === "right"
            ? base.learningProfile.companionAdaptation.toolbarAlignment
            : "center",
        teachingStrictness:
          base.learningProfile.companionAdaptation?.teachingStrictness === "more_concrete" ||
          base.learningProfile.companionAdaptation?.teachingStrictness === "more_natural"
            ? base.learningProfile.companionAdaptation.teachingStrictness
            : "balanced",
        magicPlaybackStyle:
          base.learningProfile.companionAdaptation?.magicPlaybackStyle === "more_calming" ||
          base.learningProfile.companionAdaptation?.magicPlaybackStyle === "more_teaching" ||
          base.learningProfile.companionAdaptation?.magicPlaybackStyle === "less_words"
            ? base.learningProfile.companionAdaptation.magicPlaybackStyle
            : "more_story",
        warningPreferences:
          base.learningProfile.companionAdaptation?.warningPreferences || {},
      },
      promptDefaultsByDomain:
        Object.keys(base.learningProfile.promptDefaultsByDomain || {}).length > 0
          ? base.learningProfile.promptDefaultsByDomain
          : (toPromptDefaults(focusAreas) as YimmaChildProfile["learningProfile"]["promptDefaultsByDomain"]),
    },
    updatedAt: Math.max(base.updatedAt || 0, Date.now()),
  };
}

function toLegacyProfile(profile: YimmaChildProfile): ChildProfile {
  return {
    name: profile.displayName || DEFAULT_CHILD_NAME,
    age:
      typeof profile.ageYears === "number" && Number.isFinite(profile.ageYears)
        ? profile.ageYears
        : undefined,
    diagnosis: normalizeList(profile.diagnoses).join(", ") || undefined,
    favoriteThings: normalizeList(profile.motivationProfile.favoriteTopics),
    focusAreas: normalizeList(profile.learningProfile.focusAreas),
  };
}

function countTopLabel(values: Array<string | undefined>) {
  const counts = new Map<string, number>();
  for (const raw of values) {
    const value = String(raw || "").trim();
    if (!value) continue;
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }

  let bestLabel: string | undefined;
  let bestCount = 0;
  for (const [label, count] of counts.entries()) {
    if (count > bestCount) {
      bestLabel = label;
      bestCount = count;
    }
  }

  return bestLabel;
}

function buildStoryInsightSummary(logs: SessionLog[]): SharedStoryInsightSummary | null {
  const storyLogs = logs.filter((log) =>
    log.eventType === "story_started" ||
    log.eventType === "story_completed" ||
    log.eventType === "story_replayed" ||
    log.eventType === "story_helpful"
  );

  if (storyLogs.length === 0) return null;

  const helpfulLogs = storyLogs.filter((log) => log.eventType === "story_helpful");
  const replayedLogs = storyLogs.filter((log) => log.eventType === "story_replayed");

  return {
    totalStarts: storyLogs.filter((log) => log.eventType === "story_started").length,
    totalHelpful: helpfulLogs.length,
    totalCompleted: storyLogs.filter((log) => log.eventType === "story_completed").length,
    totalReplayed: replayedLogs.length,
    topHelpfulTheme: countTopLabel(helpfulLogs.map((log) => log.storyTheme)),
    topHelpfulMood: countTopLabel(helpfulLogs.map((log) => log.storyMood)),
    mostReplayedTitle: countTopLabel(replayedLogs.map((log) => log.title || log.storyGoal)),
  };
}

export async function loadSharedChildProfile(): Promise<YimmaChildProfile> {
  const [legacyProfile, storedRaw] = await Promise.all([
    loadProfile(),
    AsyncStorage.getItem(CHILD_PROFILE_KEY).catch(() => null),
  ]);

  let base = buildDefaultChildProfile();

  if (storedRaw) {
    try {
      const parsed = JSON.parse(storedRaw);
      if (parsed && typeof parsed === "object") {
        base = {
          ...base,
          ...parsed,
          communicationPreferences: {
            ...base.communicationPreferences,
            ...(parsed.communicationPreferences || {}),
            primaryModes: normalizeList(parsed.communicationPreferences?.primaryModes) as YimmaCommunicationMode[],
            voiceLanguage:
              parsed.communicationPreferences?.voiceLanguage === "fi-FI"
                ? "fi-FI"
                : "en-US",
            routinePace:
              parsed.communicationPreferences?.routinePace === "extra_gentle" ||
              parsed.communicationPreferences?.routinePace === "standard"
                ? (parsed.communicationPreferences?.routinePace as YimmaRoutinePace)
                : "steady",
            instructionStyle:
              parsed.communicationPreferences?.instructionStyle === "visual_first"
                ? ("visual_first" as YimmaInstructionStyle)
                : "balanced",
          },
          regulationProfile: {
            ...base.regulationProfile,
            ...(parsed.regulationProfile || {}),
            sensoryTriggers: normalizeList(parsed.regulationProfile?.sensoryTriggers),
            calmingSupports: normalizeList(parsed.regulationProfile?.calmingSupports),
            preferredTransitions: normalizeList(parsed.regulationProfile?.preferredTransitions),
            sensoryMode:
              parsed.regulationProfile?.sensoryMode === "low_stimulation"
                ? ("low_stimulation" as YimmaSensoryMode)
                : "balanced",
          },
          motivationProfile: {
            ...base.motivationProfile,
            ...(parsed.motivationProfile || {}),
            favoriteTopics: normalizeList(parsed.motivationProfile?.favoriteTopics),
            favoriteCharacters: normalizeList(parsed.motivationProfile?.favoriteCharacters),
            motivators: normalizeList(parsed.motivationProfile?.motivators),
          },
          learningProfile: {
            ...base.learningProfile,
            ...(parsed.learningProfile || {}),
            focusAreas: normalizeList(parsed.learningProfile?.focusAreas),
            strengths: normalizeList(parsed.learningProfile?.strengths),
            promptDefaultsByDomain: parsed.learningProfile?.promptDefaultsByDomain || {},
            supportFadingEnabled:
              parsed.learningProfile?.supportFadingEnabled !== false,
            fadeAfterIndependentSteps:
              parsed.learningProfile?.fadeAfterIndependentSteps === 2 ||
              parsed.learningProfile?.fadeAfterIndependentSteps === 4 ||
              parsed.learningProfile?.fadeAfterIndependentSteps === 5
                ? parsed.learningProfile?.fadeAfterIndependentSteps
                : 3,
            restoreSupportAfterStruggles:
              parsed.learningProfile?.restoreSupportAfterStruggles === 3 ||
              parsed.learningProfile?.restoreSupportAfterStruggles === 4 ||
              parsed.learningProfile?.restoreSupportAfterStruggles === 5
                ? parsed.learningProfile?.restoreSupportAfterStruggles
                : 2,
            companionAdaptation: {
              ...base.learningProfile.companionAdaptation,
              ...(parsed.learningProfile?.companionAdaptation || {}),
              kidCanvasMode:
                parsed.learningProfile?.companionAdaptation?.kidCanvasMode !== false,
              toddlerCanvasMode: Boolean(
                parsed.learningProfile?.companionAdaptation?.toddlerCanvasMode
              ),
              blankCanvasMode: Boolean(
                parsed.learningProfile?.companionAdaptation?.blankCanvasMode
              ),
              toolbarAlignment:
                parsed.learningProfile?.companionAdaptation?.toolbarAlignment === "left" ||
                parsed.learningProfile?.companionAdaptation?.toolbarAlignment === "right"
                  ? parsed.learningProfile.companionAdaptation.toolbarAlignment
                  : "center",
            },
          },
          diagnoses: normalizeList(parsed.diagnoses),
        };
      }
    } catch {}
  }

  return mergeLegacyProfile(base, legacyProfile);
}

export async function loadSelectedSharedChildProfile(): Promise<YimmaChildProfile | null> {
  return loadPersistedSharedChildProfile();
}

export async function loadPersistedSharedChildProfile(): Promise<YimmaChildProfile | null> {
  const [legacyProfile, storedRaw] = await Promise.all([
    loadProfile(),
    AsyncStorage.getItem(CHILD_PROFILE_KEY).catch(() => null),
  ]);
  const hasLegacySelection = Boolean(String(legacyProfile?.name || "").trim());
  let hasSharedSelection = false;

  if (storedRaw) {
    try {
      const parsed = JSON.parse(storedRaw);
      hasSharedSelection = Boolean(
        parsed &&
          typeof parsed === "object" &&
          String(parsed.id || "").trim() &&
          String(parsed.displayName || "").trim()
      );
    } catch {
      hasSharedSelection = false;
    }
  }

  if (!hasSharedSelection && !hasLegacySelection) {
    return null;
  }

  const profile = await loadSharedChildProfile();
  return String(profile.id || "").trim() ? profile : null;
}

export async function saveSharedChildProfile(
  profile: YimmaChildProfile
): Promise<YimmaChildProfile> {
  const childId = String(profile.id || "").trim();
  const displayName = String(profile.displayName || "").trim();
  if (!childId) {
    throw new Error("A child ID is required before saving a child profile.");
  }
  if (!displayName) {
    throw new Error("Enter the child's name before saving the care profile.");
  }

  const normalized = {
    ...profile,
    id: childId,
    displayName,
    diagnoses: normalizeList(profile.diagnoses),
    communicationPreferences: {
      ...profile.communicationPreferences,
      primaryModes:
        (normalizeList(profile.communicationPreferences?.primaryModes) as YimmaCommunicationMode[]) ||
        ["drawing"],
      voiceLanguage:
        profile.communicationPreferences?.voiceLanguage === "fi-FI"
          ? "fi-FI"
          : ("en-US" as YimmaVoiceLanguage),
      routinePace:
        profile.communicationPreferences?.routinePace === "extra_gentle" ||
        profile.communicationPreferences?.routinePace === "standard"
          ? profile.communicationPreferences.routinePace
          : ("steady" as YimmaRoutinePace),
      instructionStyle:
        profile.communicationPreferences?.instructionStyle === "visual_first"
          ? ("visual_first" as YimmaInstructionStyle)
          : ("balanced" as YimmaInstructionStyle),
    },
    regulationProfile: {
      ...profile.regulationProfile,
      sensoryTriggers: normalizeList(profile.regulationProfile?.sensoryTriggers),
      calmingSupports: normalizeList(profile.regulationProfile?.calmingSupports),
      preferredTransitions: normalizeList(profile.regulationProfile?.preferredTransitions),
      sensoryMode:
        profile.regulationProfile?.sensoryMode === "low_stimulation"
          ? ("low_stimulation" as YimmaSensoryMode)
          : ("balanced" as YimmaSensoryMode),
    },
    motivationProfile: {
      ...profile.motivationProfile,
      favoriteTopics: normalizeList(profile.motivationProfile?.favoriteTopics),
      favoriteCharacters: normalizeList(profile.motivationProfile?.favoriteCharacters),
      motivators: normalizeList(profile.motivationProfile?.motivators),
    },
    learningProfile: {
      ...profile.learningProfile,
      focusAreas: normalizeList(profile.learningProfile?.focusAreas),
      strengths: normalizeList(profile.learningProfile?.strengths),
      promptDefaultsByDomain: profile.learningProfile?.promptDefaultsByDomain || {},
      supportFadingEnabled: profile.learningProfile?.supportFadingEnabled !== false,
      fadeAfterIndependentSteps:
        profile.learningProfile?.fadeAfterIndependentSteps === 2 ||
        profile.learningProfile?.fadeAfterIndependentSteps === 4 ||
        profile.learningProfile?.fadeAfterIndependentSteps === 5
          ? profile.learningProfile.fadeAfterIndependentSteps
          : 3,
      restoreSupportAfterStruggles:
        profile.learningProfile?.restoreSupportAfterStruggles === 3 ||
        profile.learningProfile?.restoreSupportAfterStruggles === 4 ||
        profile.learningProfile?.restoreSupportAfterStruggles === 5
          ? profile.learningProfile.restoreSupportAfterStruggles
          : 2,
    },
    updatedAt: Date.now(),
  } satisfies YimmaChildProfile;

  await Promise.all([
    AsyncStorage.setItem(CHILD_PROFILE_KEY, JSON.stringify(normalized)),
    saveProfile(toLegacyProfile(normalized)),
  ]);

  return normalized;
}

export async function getPreferredChildName() {
  const profile = await loadSharedChildProfile();
  return profile.displayName || DEFAULT_CHILD_NAME;
}

export async function getPreferredKidIdentity() {
  const profile = await loadSharedChildProfile();
  return {
    name: profile.displayName || DEFAULT_CHILD_NAME,
    age:
      typeof profile.ageYears === "number" && Number.isFinite(profile.ageYears)
        ? profile.ageYears
        : 6,
  };
}

export async function buildSharedChildProfileSnapshot(): Promise<SharedChildProfileSnapshot> {
  const profile = await loadSharedChildProfile();
  const childName = profile.displayName || DEFAULT_CHILD_NAME;
  const [routineSnapshot, pieces, logs] = await Promise.all([
    loadRoutineSpineSnapshot(),
    listPieces(childName),
    loadLogs(),
  ]);

  const routineProgress = routineSnapshot.routineProgress ?? [];
  const strongestRoutine = [...routineProgress].sort((a, b) => {
    if (b.weeklyCompletionRate !== a.weeklyCompletionRate) {
      return b.weeklyCompletionRate - a.weeklyCompletionRate;
    }
    return b.independenceRate - a.independenceRate;
  })[0];

  return {
    profile,
    routineInsights: {
      totalRoutines: routineSnapshot.routines.length,
      activeRoutines: routineSnapshot.routines.filter((routine) => routine.active).length,
      strongestRoutineTitle: strongestRoutine?.title,
      highestIndependenceRate: strongestRoutine?.independenceRate ?? 0,
      highestCompletionRate: strongestRoutine?.weeklyCompletionRate ?? 0,
    },
    communicationMemory: summarizeCommunicationMemory(pieces),
    storyInsights: buildStoryInsightSummary(logs),
    generatedAt: Date.now(),
  };
}
