import type { YimmaRenderPlan } from "../types/yimma-render-plan";

export type LessonNarration = {
  text: string;
  startMs: number;
  durationMs: number;
};

export type LessonScene = {
  id: string;
  title: string;
  durationMs: number;
  narration: LessonNarration;
};

export type LessonPlayerStatus = "idle" | "playing" | "paused" | "completed";

export type LessonPlayerState = {
  status: LessonPlayerStatus;
  currentSceneIndex: number;
  progress: number;
  scenes: LessonScene[];
};

export function createLessonScenes(renderPlan: YimmaRenderPlan): LessonScene[] {
  return renderPlan.scenes.map((scene) => ({
    id: scene.id,
    title: scene.sceneTitle,
    durationMs: scene.durationMs,
    narration: {
      text: scene.captionText,
      startMs: scene.narration.startMs,
      durationMs: scene.narration.endMs - scene.narration.startMs,
    },
  }));
}

export function createLessonPlayerState(renderPlan: YimmaRenderPlan): LessonPlayerState {
  return {
    status: "idle",
    currentSceneIndex: 0,
    progress: 0,
    scenes: createLessonScenes(renderPlan),
  };
}

export function startLesson(state: LessonPlayerState): LessonPlayerState {
  return {
    ...state,
    status: "playing",
  };
}

export function pauseLesson(state: LessonPlayerState): LessonPlayerState {
  return {
    ...state,
    status: state.status === "completed" ? "completed" : "paused",
  };
}

export function resumeLesson(state: LessonPlayerState): LessonPlayerState {
  return {
    ...state,
    status: state.status === "completed" ? "completed" : "playing",
  };
}

export function goToNextScene(state: LessonPlayerState): LessonPlayerState {
  if (state.currentSceneIndex >= state.scenes.length - 1) {
    return completeLesson(state);
  }

  return {
    ...state,
    currentSceneIndex: state.currentSceneIndex + 1,
    progress: 0,
    status: state.status === "completed" ? "completed" : "paused",
  };
}

export function goToPreviousScene(state: LessonPlayerState): LessonPlayerState {
  return {
    ...state,
    currentSceneIndex: Math.max(0, state.currentSceneIndex - 1),
    progress: 0,
    status: state.status === "completed" ? "completed" : "paused",
  };
}

export function replayLesson(state: LessonPlayerState): LessonPlayerState {
  return {
    ...state,
    currentSceneIndex: 0,
    progress: 0,
    status: "playing",
  };
}

export function completeLesson(state: LessonPlayerState): LessonPlayerState {
  return {
    ...state,
    status: "completed",
    progress: 1,
  };
}

export function setLessonProgress(
  state: LessonPlayerState,
  progress: number
): LessonPlayerState {
  return {
    ...state,
    progress: Math.max(0, Math.min(progress, 1)),
  };
}

export function getProgress(state: LessonPlayerState) {
  if (!state.scenes.length) return 0;
  return (state.currentSceneIndex + state.progress) / state.scenes.length;
}
