import type { MediaBlueprint, MediaBlueprintScene } from "../types/media-blueprint";
import type {
  AutismFriendlyPromptRules,
  EnvironmentRules,
  GeneratorPrompt,
  GeneratorPrompts,
  GeneratorPromptStructuredDirectives,
  GeneratorPromptType,
  MascotConsistencyRules,
} from "../types/generator-prompt";

function uid(prefix: string) {
  return `${prefix}_${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36)}`;
}

function cleanText(value: string, max = 220) {
  return String(value || "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

const mascotConsistency: MascotConsistencyRules = {
  characterName: "Yimma",
  appearanceRules: [
    "same Yimma appearance",
    "same recognizable silhouette",
  ],
  colorRules: [
    "same colors",
    "use approved Yimma palette only",
  ],
  proportionRules: [
    "same proportions",
    "do not stretch or redesign the mascot body",
  ],
  personalityRules: [
    "same personality",
    "calm, patient, supportive, educational",
  ],
  toneRules: [
    "same educational tone",
    "autism-friendly and low stimulation",
  ],
  forbiddenChanges: [
    "no random redesigns",
    "no costume changes unless explicitly designed later",
    "no different mascot species or identity",
  ],
};

const autismFriendlyRules: AutismFriendlyPromptRules = {
  simpleScene: true,
  limitedDistractions: true,
  singleLearningObjective: true,
  oneActionAtATime: true,
  visualClarity: true,
  predictableEnvironment: true,
  positiveReinforcement: true,
};

function buildEnvironmentRules(scene: MediaBlueprintScene): EnvironmentRules {
  return {
    location: cleanText(scene.environment, 120),
    mustInclude: scene.backgroundElements.slice(0, 4),
    mustAvoid: ["visual clutter", "unrelated objects", "random props", "environment changes"],
    stabilityRule: "do not change environment randomly",
  };
}

function buildEducationalObjective(scene: MediaBlueprintScene) {
  return cleanText(scene.childLearningFocus, 160);
}

function buildVisualFocus(scene: MediaBlueprintScene) {
  return cleanText(scene.focusObject, 120) || "teaching action";
}

function buildTeachingAction(scene: MediaBlueprintScene) {
  return cleanText(scene.mascotAction, 180);
}

function buildStructuredDirectives(
  scene: MediaBlueprintScene
): GeneratorPromptStructuredDirectives {
  return {
    subject: "Yimma mascot",
    sceneGoal: cleanText(scene.childLearningFocus, 160),
    foregroundAction: cleanText(scene.mascotAction, 180),
    background: cleanText(scene.backgroundElements.join(", "), 160),
    camera: scene.cameraShot,
    styleTone: scene.emotionalTone,
    reinforcement: cleanText(scene.narration, 160),
    constraints: [
      "simple scene",
      "one action at a time",
      "predictable environment",
      "no unrelated objects",
      "avoid overstimulation",
    ],
  };
}

function buildProviderNeutralPrompt(
  scene: MediaBlueprintScene,
  promptType: GeneratorPromptType
) {
  const promptKind =
    promptType === "image_prompt"
      ? "Create a still educational scene"
      : promptType === "animation_prompt"
        ? "Create a short educational animated scene"
        : promptType === "video_prompt"
          ? "Create a short educational video scene"
          : "Create a calm educational narration scene description";

  return cleanText(
    `${promptKind} for Yimma. Show Yimma in ${scene.environment}, with the focus on ${scene.focusObject}. ` +
      `Yimma should ${scene.mascotAction}. Keep the emotional tone ${scene.emotionalTone}. ` +
      `Use a simple, predictable environment with only relevant background elements such as ${scene.backgroundElements.join(", ")}. ` +
      `The child should understand the skill by watching one clear action at a time. Preserve Yimma's same appearance, same colors, same proportions, same personality, and same educational tone. ` +
      `Avoid overstimulation, unrelated objects, clutter, and random environment changes. ` +
      `Educational objective: ${scene.childLearningFocus}. Narration line: ${scene.narration}.`,
    900
  );
}

function buildGeneratorPrompt(
  mediaBlueprint: MediaBlueprint,
  scene: MediaBlueprintScene,
  promptType: GeneratorPromptType
): GeneratorPrompt {
  return {
    id: uid(`generator_prompt_${scene.order}`),
    promptType,
    missionId: mediaBlueprint.missionId,
    storyboardId: mediaBlueprint.storyboardId,
    sceneScriptId: mediaBlueprint.sceneScriptId,
    mediaBlueprintId: mediaBlueprint.id,
    sceneId: scene.id,
    sceneTitle: cleanText(scene.sceneTitle, 120),
    title: `${scene.sceneTitle} ${promptType}`,
    educationalObjective: buildEducationalObjective(scene),
    mascotConsistency,
    environmentRules: buildEnvironmentRules(scene),
    visualFocus: buildVisualFocus(scene),
    teachingAction: buildTeachingAction(scene),
    emotionalTone: scene.emotionalTone,
    durationSeconds: scene.durationSeconds,
    qualityGuardrails: [...scene.qualityGuardrails],
    autismFriendlyRules,
    providerNeutralPrompt: buildProviderNeutralPrompt(scene, promptType),
    structuredDirectives: buildStructuredDirectives(scene),
  };
}

export function generateGeneratorPromptsFromMediaBlueprint(
  mediaBlueprint: MediaBlueprint
): GeneratorPrompts {
  const promptTypes: GeneratorPromptType[] = [
    "image_prompt",
    "animation_prompt",
    "video_prompt",
    "narration_prompt",
  ];

  const prompts = mediaBlueprint.scenes
    .slice()
    .sort((a, b) => a.order - b.order)
    .flatMap((scene) => promptTypes.map((type) => buildGeneratorPrompt(mediaBlueprint, scene, type)));

  return {
    id: uid("generator_prompts"),
    mediaBlueprintId: mediaBlueprint.id,
    storyboardId: mediaBlueprint.storyboardId,
    sceneScriptId: mediaBlueprint.sceneScriptId,
    missionId: mediaBlueprint.missionId,
    title: `${cleanText(mediaBlueprint.title, 100) || "Media Blueprint"} Generator Prompts`,
    prompts,
  };
}
