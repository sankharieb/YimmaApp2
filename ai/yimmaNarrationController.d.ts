export type YimmaNarration = {
  segments?: Array<{ text: string; quietBeforeMs?: number; quietAfterMs?:number }>;
  narratorIdentity: string | null;
  text: string;
  language: string;
  source: string | null;
  delivery: { rate: number; pitch: number };
  context?: { stageId?: string; paused?: boolean };
};

export type SpeechVoice = {
  identifier: string;
  name: string;
  quality: string;
  language: string;
};

export type YimmaNarrationController = {
  autoPlay(sceneKey: string, narration: YimmaNarration | null | undefined): Promise<boolean>;
  replay(sceneKey: string, narration: YimmaNarration | null | undefined): Promise<boolean>;
  stop(reason?: string): Promise<void>;
  dispose(): Promise<void>;
};

export declare const PHASE: "phase_2_19p_r2_narration_reliability";
export declare const VOICE_ENGINE: "expo_speech";
export declare const MAX_SAFE_RETRIES: 1;
export declare function selectYimmaVoice(voices: SpeechVoice[], language: string): SpeechVoice | null;
export declare function createYimmaNarrationController(
  engine: {
    speak(text: string, options: { language: string; rate: number; pitch: number; voice?: string }): Promise<boolean>;
    stop(): Promise<void>;
    getAvailableVoices?(): Promise<SpeechVoice[]>;
  },
  options?: { development?: boolean; log?: (...args: unknown[]) => void }
): YimmaNarrationController;
