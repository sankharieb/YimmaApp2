export type GeneratorPromptType =
  | "image_prompt"
  | "animation_prompt"
  | "video_prompt"
  | "narration_prompt";

export type MascotConsistencyRules = {
  characterName: "Yimma";
  appearanceRules: string[];
  colorRules: string[];
  proportionRules: string[];
  personalityRules: string[];
  toneRules: string[];
  forbiddenChanges: string[];
};

export type EnvironmentRules = {
  location: string;
  mustInclude: string[];
  mustAvoid: string[];
  stabilityRule: string;
};

export type AutismFriendlyPromptRules = {
  simpleScene: true;
  limitedDistractions: true;
  singleLearningObjective: true;
  oneActionAtATime: true;
  visualClarity: true;
  predictableEnvironment: true;
  positiveReinforcement: true;
};

export type GeneratorPromptStructuredDirectives = {
  subject: string;
  sceneGoal: string;
  foregroundAction: string;
  background: string;
  camera: string;
  styleTone: string;
  reinforcement: string;
  constraints: string[];
};

export type GeneratorPrompt = {
  id: string;
  promptType: GeneratorPromptType;
  missionId: string;
  storyboardId: string;
  sceneScriptId: string;
  mediaBlueprintId: string;
  sceneId: string;
  sceneTitle: string;
  title: string;
  educationalObjective: string;
  mascotConsistency: MascotConsistencyRules;
  environmentRules: EnvironmentRules;
  visualFocus: string;
  teachingAction: string;
  emotionalTone: string;
  durationSeconds: number;
  qualityGuardrails: string[];
  autismFriendlyRules: AutismFriendlyPromptRules;
  providerNeutralPrompt: string;
  structuredDirectives: GeneratorPromptStructuredDirectives;
};

export type GeneratorPrompts = {
  id: string;
  mediaBlueprintId: string;
  storyboardId: string;
  sceneScriptId: string;
  missionId: string;
  title: string;
  prompts: GeneratorPrompt[];
  reuseStatus?: "draft" | "approved";
};
