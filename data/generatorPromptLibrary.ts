import AsyncStorage from "@react-native-async-storage/async-storage";

import type {
  AutismFriendlyPromptRules,
  EnvironmentRules,
  GeneratorPrompt,
  GeneratorPrompts,
  GeneratorPromptStructuredDirectives,
  GeneratorPromptType,
  MascotConsistencyRules,
} from "../types/generator-prompt";

export const GENERATOR_PROMPT_LIBRARY_KEY = "yimma.generatorPromptLibrary.v1";

type GeneratorPromptLibraryStore = {
  version: number;
  promptBundles: GeneratorPrompts[];
};

function sanitizeString(value: unknown) {
  return String(value ?? "").trim();
}

function sanitizeStringList(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value.map((item) => sanitizeString(item)).filter(Boolean);
}

function sanitizePromptType(value: unknown): GeneratorPromptType {
  return value === "animation_prompt" ||
    value === "video_prompt" ||
    value === "narration_prompt"
    ? value
    : "image_prompt";
}

function sanitizeMascotConsistency(raw: any): MascotConsistencyRules {
  return {
    characterName: "Yimma",
    appearanceRules: sanitizeStringList(raw?.appearanceRules),
    colorRules: sanitizeStringList(raw?.colorRules),
    proportionRules: sanitizeStringList(raw?.proportionRules),
    personalityRules: sanitizeStringList(raw?.personalityRules),
    toneRules: sanitizeStringList(raw?.toneRules),
    forbiddenChanges: sanitizeStringList(raw?.forbiddenChanges),
  };
}

function sanitizeEnvironmentRules(raw: any): EnvironmentRules {
  return {
    location: sanitizeString(raw?.location),
    mustInclude: sanitizeStringList(raw?.mustInclude),
    mustAvoid: sanitizeStringList(raw?.mustAvoid),
    stabilityRule: sanitizeString(raw?.stabilityRule),
  };
}

function sanitizeAutismFriendlyRules(raw: any): AutismFriendlyPromptRules {
  return {
    simpleScene: true,
    limitedDistractions: true,
    singleLearningObjective: true,
    oneActionAtATime: true,
    visualClarity: true,
    predictableEnvironment: true,
    positiveReinforcement: true,
  };
}

function sanitizeStructuredDirectives(raw: any): GeneratorPromptStructuredDirectives {
  return {
    subject: sanitizeString(raw?.subject),
    sceneGoal: sanitizeString(raw?.sceneGoal),
    foregroundAction: sanitizeString(raw?.foregroundAction),
    background: sanitizeString(raw?.background),
    camera: sanitizeString(raw?.camera),
    styleTone: sanitizeString(raw?.styleTone),
    reinforcement: sanitizeString(raw?.reinforcement),
    constraints: sanitizeStringList(raw?.constraints),
  };
}

function sanitizePrompt(raw: any, index: number): GeneratorPrompt | null {
  if (!raw || typeof raw !== "object") return null;

  const id = sanitizeString(raw.id) || `generator_prompt_${index + 1}`;
  const missionId = sanitizeString(raw.missionId);
  const storyboardId = sanitizeString(raw.storyboardId);
  const sceneScriptId = sanitizeString(raw.sceneScriptId);
  const mediaBlueprintId = sanitizeString(raw.mediaBlueprintId);
  const sceneId = sanitizeString(raw.sceneId);
  const sceneTitle = sanitizeString(raw.sceneTitle);
  const title = sanitizeString(raw.title);

  if (
    !id ||
    !missionId ||
    !storyboardId ||
    !sceneScriptId ||
    !mediaBlueprintId ||
    !sceneId ||
    !sceneTitle ||
    !title
  ) {
    return null;
  }

  return {
    id,
    promptType: sanitizePromptType(raw.promptType),
    missionId,
    storyboardId,
    sceneScriptId,
    mediaBlueprintId,
    sceneId,
    sceneTitle,
    title,
    educationalObjective: sanitizeString(raw.educationalObjective),
    mascotConsistency: sanitizeMascotConsistency(raw.mascotConsistency),
    environmentRules: sanitizeEnvironmentRules(raw.environmentRules),
    visualFocus: sanitizeString(raw.visualFocus),
    teachingAction: sanitizeString(raw.teachingAction),
    emotionalTone: sanitizeString(raw.emotionalTone),
    durationSeconds: Math.max(1, Number(raw.durationSeconds) || 8),
    qualityGuardrails: sanitizeStringList(raw.qualityGuardrails),
    autismFriendlyRules: sanitizeAutismFriendlyRules(raw.autismFriendlyRules),
    providerNeutralPrompt: sanitizeString(raw.providerNeutralPrompt),
    structuredDirectives: sanitizeStructuredDirectives(raw.structuredDirectives),
  };
}

function sanitizePromptBundle(raw: any): GeneratorPrompts | null {
  if (!raw || typeof raw !== "object") return null;

  const id = sanitizeString(raw.id);
  const mediaBlueprintId = sanitizeString(raw.mediaBlueprintId);
  const storyboardId = sanitizeString(raw.storyboardId);
  const sceneScriptId = sanitizeString(raw.sceneScriptId);
  const missionId = sanitizeString(raw.missionId);
  const title = sanitizeString(raw.title);

  if (!id || !mediaBlueprintId || !storyboardId || !sceneScriptId || !missionId || !title) {
    return null;
  }

  const prompts = Array.isArray(raw.prompts)
    ? raw.prompts.map(sanitizePrompt).filter(Boolean)
    : [];

  return {
    id,
    mediaBlueprintId,
    storyboardId,
    sceneScriptId,
    missionId,
    title,
    prompts: prompts as GeneratorPrompt[],
    reuseStatus: raw.reuseStatus === "approved" ? "approved" : "draft",
  };
}

async function loadStore(): Promise<GeneratorPromptLibraryStore> {
  try {
    const raw = await AsyncStorage.getItem(GENERATOR_PROMPT_LIBRARY_KEY);
    if (!raw) {
      return { version: 1, promptBundles: [] };
    }

    const parsed = JSON.parse(raw);
    const promptBundles = Array.isArray(parsed?.promptBundles)
      ? parsed.promptBundles.map(sanitizePromptBundle).filter(Boolean)
      : [];

    return {
      version: 1,
      promptBundles: promptBundles as GeneratorPrompts[],
    };
  } catch {
    return { version: 1, promptBundles: [] };
  }
}

async function saveStore(store: GeneratorPromptLibraryStore) {
  await AsyncStorage.setItem(
    GENERATOR_PROMPT_LIBRARY_KEY,
    JSON.stringify({
      version: 1,
      promptBundles: store.promptBundles,
    })
  );
}

export async function loadGeneratorPromptLibrary(): Promise<GeneratorPrompts[]> {
  const store = await loadStore();
  return store.promptBundles;
}

export async function upsertGeneratorPromptLibraryItem(
  promptBundle: GeneratorPrompts
): Promise<GeneratorPrompts[]> {
  const store = await loadStore();
  const next = [...store.promptBundles];
  const index = next.findIndex((item) => item.id === promptBundle.id);

  if (index >= 0) {
    next[index] = promptBundle;
  } else {
    next.unshift(promptBundle);
  }

  await saveStore({
    ...store,
    promptBundles: next,
  });

  return next;
}

export async function approveGeneratorPromptLibraryItem(
  promptBundle: GeneratorPrompts
): Promise<GeneratorPrompts[]> {
  return upsertGeneratorPromptLibraryItem({
    ...promptBundle,
    reuseStatus: "approved",
  });
}
