export type SceneScriptScene = {
  id: string;
  order: number;
  sceneTitle: string;
  environment: string;
  narration: string;
  mascotAction: string;
  childFocus: string;
  teachingGoal: string;
  visualCue: string;
  reinforcement: string;
  caregiverPrompt: string;
  emotionalTone: "calm" | "encouraging" | "celebratory" | "focused" | "supportive";
  estimatedDurationSeconds: number;
};

export type SceneScript = {
  id: string;
  storyboardId: string;
  missionId: string;
  title: string;
  environment: string;
  scenes: SceneScriptScene[];
};
