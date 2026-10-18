import type { YimmaVoiceLanguage } from "../domain/coreSpine";
import { getAvailableSpeechVoices, speakWithoutPreempting, stopSpeech } from "./audioBus";
import { createSpeechReadinessGuard } from "./speechReadinessGuard";
import {
  createYimmaNarrationController,
  type YimmaNarrationController,
} from "./yimmaNarrationController";

export type YimmaVoiceKey =
  | "follow_me"
  | "lets_start"
  | "take_your_time"
  | "good_job";

const PHRASES: Record<YimmaVoiceLanguage, Record<YimmaVoiceKey, string>> = {
  "en-US": {
    follow_me: "Come with me.",
    lets_start: "Let's begin.",
    take_your_time: "Take your time.",
    good_job: "Good job.",
  },
  "fi-FI": {
    follow_me: "Tule mukaan.",
    lets_start: "Aloitetaan.",
    take_your_time: "",
    good_job: "Hyva tyo.",
  },
};

export function getYimmaVoiceLine(
  language: YimmaVoiceLanguage | undefined,
  key: YimmaVoiceKey
) {
  const safeLanguage = language === "fi-FI" ? "fi-FI" : "en-US";
  return PHRASES[safeLanguage][key];
}

export function createDeviceYimmaNarrationController(requireReadyVoice = false): YimmaNarrationController {
  const engine = { getAvailableVoices: getAvailableSpeechVoices, speak: speakWithoutPreempting, stop: stopSpeech };
  return createYimmaNarrationController(
    requireReadyVoice ? createSpeechReadinessGuard(engine) : engine,
    { development: __DEV__ }
  );
}
