// ai/audioBus.ts
// ✅ FULL FILE — Audio Bus (v1.3)
// ✅ Safe across expo-av enum differences
// ✅ Initializes Audio mode once
// ✅ Provides speak() and playMusicUri() helpers
// ✅ Respects global Voice ON/OFF preference
// ✅ Adds Android TTS readiness guard
// ✅ Avoids crashing if interruption enums differ by runtime/version

import {
  createAudioPlayer,
  setAudioModeAsync,
  type AudioPlayer,
} from "expo-audio";
import * as Speech from "expo-speech";
import { getVoiceEnabled } from "./voicePrefs";

let didInit = false;
let music: AudioPlayer | null = null;
let lastMusicSource: string | number | null = null;
let musicFadeOperation = 0;
let speaking = false;
let effectSound: AudioPlayer | null = null;

export async function initAudioOnce() {
  if (didInit) return;

  try {
    await setAudioModeAsync({
      allowsRecording: false,
      playsInSilentMode: true,
      shouldPlayInBackground: false,
      interruptionMode: "duckOthers",
      shouldRouteThroughEarpiece: false,
    });

    try {
      await Speech.stop();
    } catch {}
  } catch (e) {
    console.log("initAudioOnce error", e);
  } finally {
    didInit = true;
  }
}

async function isSpeechUsable(): Promise<boolean> {
  try {
    const enabled = await getVoiceEnabled();
    if (!enabled) return false;

    await Speech.getAvailableVoicesAsync();
    return true;
  } catch {
    return true;
  }
}

export async function getAvailableSpeechVoices(): Promise<Speech.Voice[]> {
  await initAudioOnce();
  try {
    return await Speech.getAvailableVoicesAsync();
  } catch {
    return [];
  }
}

async function performSpeech(
  text: string,
  opts?: { rate?: number; pitch?: number; language?: string; voice?: string },
  stopExisting = true
): Promise<boolean> {
  const t = (text || "").trim();
  if (!t) return false;

  await initAudioOnce();

  const ok = await isSpeechUsable();
  if (!ok) return false;

  if (stopExisting) {
    try {
      await Speech.stop();
    } catch {}
  }

  speaking = true;

  return new Promise<boolean>((resolve) => {
    try {
      Speech.speak(t, {
        rate: opts?.rate ?? 0.95,
        pitch: opts?.pitch ?? 1.0,
        language: opts?.language ?? "en-US",
        voice: opts?.voice,
        onDone: () => {
          speaking = false;
          resolve(true);
        },
        onStopped: () => {
          speaking = false;
          resolve(false);
        },
        onError: () => {
          speaking = false;
          resolve(false);
        },
      });
    } catch {
      speaking = false;
      resolve(false);
    }
  });
}

export function speak(
  text: string,
  opts?: { rate?: number; pitch?: number; language?: string; voice?: string }
) {
  return performSpeech(text, opts, true);
}

export function speakWithoutPreempting(
  text: string,
  opts?: { rate?: number; pitch?: number; language?: string; voice?: string }
) {
  return performSpeech(text, opts, false);
}

export async function stopSpeech() {
  try {
    await Speech.stop();
  } catch {}
  speaking = false;
}

export function isSpeakingNow() {
  return speaking;
}

export async function playMusicAsset(source: string | number, volume = 0.25, loop = true) {
  const normalizedSource = typeof source === "string" ? source.trim() : source;
  if (normalizedSource === "" || normalizedSource == null) return;

  await initAudioOnce();

  try {
    musicFadeOperation += 1;
    if (music && lastMusicSource === normalizedSource) {
      music.volume = volume;
      music.loop = loop;
      music.play();
      return;
    }

    if (music) {
      try {
        music.pause();
        music.currentTime = 0;
        music.remove();
      } catch {}
      music = null;
      lastMusicSource = null;
    }

    const player = createAudioPlayer(
      typeof normalizedSource === "string" ? { uri: normalizedSource } : normalizedSource
    );
    player.volume = volume;
    player.loop = loop;
    player.play();
    music = player;
    lastMusicSource = normalizedSource;
  } catch (e) {
    console.log("playMusicUri error", e);
  }
}

export async function stopMusic() {
  musicFadeOperation += 1;
  if (!music) return;
  try {
    music.pause();
    music.currentTime = 0;
  } catch {}
}

export async function playMusicUri(uri: string, volume = 0.25, loop = true) {
  return playMusicAsset(uri, volume, loop);
}

export async function fadeMusicTo(volume: number, durationMs = 280) {
  if (!music) return;
  const currentFadeOperation = ++musicFadeOperation;
  const target = Math.max(0, Math.min(1, volume));
  const steps = 5;
  const stepDelay = Math.max(20, Math.round(durationMs / steps));

  try {
    const startVolume = typeof music.volume === "number" ? Number(music.volume) : target;

    for (let i = 1; i <= steps; i += 1) {
      if (currentFadeOperation !== musicFadeOperation || !music) return;
      const nextVolume = startVolume + (target - startVolume) * (i / steps);
      music.volume = nextVolume;
      if (i < steps) {
        await new Promise((resolve) => setTimeout(resolve, stepDelay));
      }
    }
  } catch {}
}

export async function unloadMusic() {
  musicFadeOperation += 1;
  if (!music) return;

  try {
    music.pause();
    music.currentTime = 0;
    music.remove();
  } catch {}

  music = null;
  lastMusicSource = null;
}

export async function playEffectAsset(
  source: number,
  opts?: { volume?: number }
) {
  await initAudioOnce();

  try {
    if (effectSound) {
      try {
        effectSound.pause();
        effectSound.currentTime = 0;
        effectSound.remove();
      } catch {}
      effectSound = null;
    }

    const player = createAudioPlayer(source, { keepAudioSessionActive: true });
    player.volume = opts?.volume ?? 0.2;
    player.loop = false;
    player.play();
    effectSound = player;
  } catch (e) {
    console.log("playEffectAsset error", e);
  }
}
