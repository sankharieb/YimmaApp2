import type { YimmaOsMissionInspector, YimmaOsSceneOutput } from "../lib/yimma-os/yimmaOsClient";

export type YimmaCameraTreatment = {
  kind: "gentle_push_in" | "gentle_pull_back" | "gentle_pan" | "hold";
  scaleFrom: number;
  scaleTo: number;
  translateXFrom: number;
  translateXTo: number;
  durationMs: number;
};

export type YimmaCartoonPlaybackScene = YimmaOsSceneOutput & {
  sceneId: string;
  beatId: string | null;
  durationMs: number;
  processingPauseMs: number;
  transitionDurationMs: number;
  camera: Record<string, unknown>;
  transition: Record<string, unknown>;
  cameraTreatment: YimmaCameraTreatment;
};

export function buildYimmaCartoonPlaybackScenes(
  timeline: YimmaOsMissionInspector["learningEpisodeTimeline"],
  sceneOutputs: YimmaOsSceneOutput[]
): YimmaCartoonPlaybackScene[];
