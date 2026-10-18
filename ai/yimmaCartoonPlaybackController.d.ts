import type { YimmaCartoonPlaybackScene } from "./yimmaCartoonPlaybackModel";
import type { YimmaNarrationController } from "./yimmaNarrationController";
import type { YimmaPlaybackAudioController } from "./yimmaPlaybackAudioController";

export type YimmaCartoonPlaybackState = "idle" | "entering_scene" | "speaking" | "processing_pause" | "transitioning" | "completed" | "paused";
export type YimmaCartoonPlaybackSnapshot = {
  activeSceneIndex: number;
  activeSceneId: string | null;
  playbackState: YimmaCartoonPlaybackState;
  autoplayEnabled: boolean;
  isPaused: boolean;
  isComplete: boolean;
  narrationStarted: boolean;
  narrationCompleted: boolean;
  advanceReason: "auto" | "next" | "previous" | "replay" | "resume" | "play_again" | null;
};
export declare const PLAYBACK_PHASE: "phase_2_18b_timeline_cartoon_player_v1";
export declare const DEFAULT_PLAYBACK_CONFIG: { readonly sceneEntryDelayMs: 500; readonly postNarrationPauseMs: 1500; readonly transitionDurationMs: 500; readonly autoplayEnabled: true };
export declare function createYimmaCartoonPlaybackController(options: {
  scenes: YimmaCartoonPlaybackScene[];
  narrationController: YimmaNarrationController;
  audioController?: YimmaPlaybackAudioController;
  lessonId?: string;
  config?: Partial<typeof DEFAULT_PLAYBACK_CONFIG>;
  onStateChange?: (snapshot: YimmaCartoonPlaybackSnapshot) => void;
  schedule?: (callback: () => void, delayMs: number) => unknown;
  cancelScheduled?: (timer: unknown) => void;
  development?: boolean;
  log?: (...args: unknown[]) => void;
}): {
  start(): void; pause(reason?: string): void; resume(): void; replay(): void; previous(): void; next(): void;
  playAgain(): void; setReducedMotion(enabled: boolean): void; stop(reason?: string): void; dispose(): void;
  getSnapshot(): YimmaCartoonPlaybackSnapshot;
};
