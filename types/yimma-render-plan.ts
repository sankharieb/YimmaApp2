import type { ImageSourcePropType } from "react-native";

export type RenderCameraShot = "close" | "medium" | "wide";

export type RenderBackground = {
  id: string;
  label: string;
  palette: {
    sky: string;
    floor: string;
    accent: string;
  };
};

export type RenderMascot = {
  assetId: string;
  label: string;
  variant: "default";
  pose: string;
  poseKey?: string;
  expression: "calm" | "encouraging" | "celebratory" | "focused" | "supportive";
  anchor: "left" | "center" | "right";
  imageSource?: ImageSourcePropType | null;
};

export type RenderProp = {
  id: string;
  assetId: string;
  label: string;
  anchor: "left" | "center" | "right";
  emphasis: "low" | "medium" | "high";
};

export type RenderAction = {
  id: string;
  actionId: string;
  target: "mascot" | "prop" | "scene";
  startMs: number;
  endMs: number;
  instruction: string;
};

export type RenderNarrationCue = {
  text: string;
  startMs: number;
  endMs: number;
};

export type RenderTransition = {
  type: "cut" | "fade" | "hold";
  durationMs: number;
};

export type RenderPlanScene = {
  id: string;
  order: number;
  sceneTitle: string;
  durationMs: number;
  background: RenderBackground;
  camera: {
    shot: RenderCameraShot;
    focusObject: string;
  };
  mascot: RenderMascot;
  props: RenderProp[];
  actions: RenderAction[];
  narration: RenderNarrationCue;
  captionText: string;
  transition: RenderTransition;
  teachingGoal: string;
  emotionalTone: "calm" | "encouraging" | "celebratory" | "focused" | "supportive";
  qualityChecks: string[];
};

export type YimmaRenderPlan = {
  id: string;
  missionId: string;
  storyboardId: string;
  sceneScriptId: string;
  mediaBlueprintId: string;
  title: string;
  environment: string;
  renderVersion: string;
  scenes: RenderPlanScene[];
  globalGuardrails: string[];
};
