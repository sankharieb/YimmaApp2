export declare const DEFAULT_AUDIO_CONFIG: {
  readonly musicVolume: 0.09;
  readonly duckedMusicVolume: 0.045;
  readonly fadeInMs: 600;
  readonly duckMs: 180;
  readonly restoreMs: 320;
  readonly fadeOutMs: 400;
};
export type YimmaPlaybackAudioController = {
  start(): Promise<boolean>;
  beforeNarration(): void;
  afterNarration(): void;
  pause(): Promise<void>;
  stop(): Promise<void>;
  dispose(): Promise<void>;
};
export declare function createYimmaPlaybackAudioController(options?: {
  bus?: Record<string, (...args: any[]) => unknown>;
  musicSource?: unknown;
  config?: Partial<typeof DEFAULT_AUDIO_CONFIG>;
}): YimmaPlaybackAudioController;
