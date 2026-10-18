export type MediaBlueprintScene = {
  id: string;
  order: number;
  sceneTitle: string;
  environment: string;
  narration: string;
  mascot: "Yimma";
  mascotAction: string;
  cameraShot: "close" | "medium" | "wide";
  focusObject: string;
  backgroundElements: string[];
  animationIntent: string;
  childLearningFocus: string;
  emotionalTone: "calm" | "encouraging" | "celebratory" | "focused" | "supportive";
  durationSeconds: number;
  qualityGuardrails: string[];
};

export type MediaBlueprint = {
  id: string;
  sceneScriptId: string;
  storyboardId: string;
  missionId: string;
  title: string;
  environment: string;
  scenes: MediaBlueprintScene[];
  reuseStatus?: "draft" | "approved";
};
