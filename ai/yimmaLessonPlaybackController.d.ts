import type { YimmaNarrationController } from "./yimmaNarrationController";

export type YimmaLessonPlaybackState =
  | "idle"
  | "entering_scene"
  | "speaking"
  | "viewing_pause"
  | "transitioning"
  | "completed"
  | "paused";

export type YimmaLessonPlaybackSnapshot = {
  activeSceneIndex: number;
  playbackState: YimmaLessonPlaybackState;
  autoplayEnabled: boolean;
  isPaused: boolean;
  isComplete: boolean;
  narrationStarted: boolean;
  narrationCompleted: boolean;
  advanceReason: "auto" | "next" | "previous" | "replay" | "resume" | "play_again" | null;
};

export declare const PLAYBACK_PHASE: "phase_2_16a_autoplay_lesson_player_v1";
export declare const DEFAULT_PLAYBACK_CONFIG: {
  readonly sceneEntryDelayMs: 500;
  readonly postNarrationPauseMs: 2000;
  readonly transitionDurationMs: 500;
  readonly autoplayEnabled: true;
};

export declare function createYimmaLessonPlaybackController(options: {
  scenes: Array<{
    sceneId: string | null;
    sceneOrder: number;
    providerExecutionResultId: string;
    narration?: Parameters<YimmaNarrationController["autoPlay"]>[1];
  }>;
  narrationController: YimmaNarrationController;
  lessonId?: string;
  config?: {
    sceneEntryDelayMs?: number;
    postNarrationPauseMs?: number;
    transitionDurationMs?: number;
    autoplayEnabled?: boolean;
  };
  onStateChange?: (snapshot: YimmaLessonPlaybackSnapshot) => void;
  schedule?: (callback: () => void, delayMs: number) => unknown;
  cancelScheduled?: (timer: unknown) => void;
  development?: boolean;
  log?: (...args: unknown[]) => void;
}): {
  start(): void;
  pause(reason?: string): void;
  resume(): void;
  replay(): void;
  previous(): void;
  next(): void;
  playAgain(): void;
  setReducedMotion(enabled: boolean): void;
  stop(reason?: string): void;
  dispose(): void;
  getSnapshot(): YimmaLessonPlaybackSnapshot;
};
