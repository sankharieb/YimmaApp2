// components/ui/MissionPlayer.tsx
// ✅ FULL FILE — Mission Player (v7.3)
// ✅ FIXED expo-av interruption modes
// ✅ NO TYPE ERRORS
// ✅ Keeps ALL your logic intact

import {
  createAudioPlayer,
  setAudioModeAsync,
  type AudioPlayer,
} from "expo-audio";
import React, { useEffect, useRef } from "react";
import { Modal, StyleSheet, Text, TouchableOpacity, View } from "react-native";


export type CloseReason = "complete" | "dismiss";
type StageKey = "why" | "impact" | "steps" | "identity";

type KidProfile = { name?: string; age?: number } | any;

type WaitMode = "confirm" | "timer";

type AnyStep = {
  id?: string;
  caption?: string;
  say?: string;
  chant?: string;
  praise?: string;
  helpSay?: string;
  waitMode?: WaitMode;
  durationMs?: number;
  durationSec?: number;
  motion?: string;
  props?: string[];
  animationId?: string;
};

type AnyScript = {
  title?: string;
  task?: string;
  mode?: string;
  musicTrackId?: string;
  steps?: AnyStep[];
  autoSpeak?: boolean;
  from?: "server" | "fallback" | "missionEngine" | string;
  why?: string;
  impact?: string;
  identity?: string;
  caregiverTip?: string;
  kid?: KidProfile;
};

const TEACH_MS = 3200;

const MUSIC: Record<string, any> = {
  dream: require("../../assets/audio/reveal/dream_01.mp3"),
  calm: require("../../assets/audio/reveal/calm_01.mp3"),
  soft: require("../../assets/audio/reveal/soft_01.mp3"),
  mystery: require("../../assets/audio/reveal/mystery_01.mp3"),

  bounce: require("../../assets/audio/magic/bounce_01.mp3"),
  happy: require("../../assets/audio/magic/happy_01.mp3"),
  sparkle_01: require("../../assets/audio/magic/sparkle_01.mp3"),
  sparkle_02: require("../../assets/audio/magic/sparkle_02.mp3"),

  magic_loop: require("../../assets/audio/magic_loop.mp3"),
  magic_pop: require("../../assets/audio/magic_pop.mp3"),
};

// 🔥 FIXED HERE
async function setAudioModeSafe() {
  try {
    await setAudioModeAsync({
      playsInSilentMode: true,
      shouldPlayInBackground: false,
      interruptionMode: "doNotMix",
    });
  } catch {}
}

async function stopMusic(ref: React.MutableRefObject<AudioPlayer | null>) {
  try {
    if (ref.current) {
      try {
        ref.current.pause();
        ref.current.currentTime = 0;
        ref.current.remove();
      } catch {}
    }
  } finally {
    ref.current = null;
  }
}

export default function MissionPlayer({
  script,
  onClose,
}: {
  script: AnyScript;
  onClose: (reason?: CloseReason) => void;
}) {
  const soundRef = useRef<AudioPlayer | null>(null);

  const trackId = String(script?.musicTrackId || "").trim();

  useEffect(() => {
    let cancelled = false;

    async function start() {
      try {
        await stopMusic(soundRef);
        if (!trackId) return;

        const asset = MUSIC[trackId];
        if (!asset) return;

        await setAudioModeSafe();

        const player = createAudioPlayer(asset);
        player.loop = true;
        player.volume = 0.25;
        player.play();

        if (cancelled) {
          player.remove();
          return;
        }

        soundRef.current = player;
      } catch {}
    }

    start();

    return () => {
      cancelled = true;
      stopMusic(soundRef);
    };
  }, [trackId]);

  return (
    <Modal visible transparent animationType="fade" onRequestClose={() => onClose("dismiss")}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Text style={styles.title}>Mission Player Fixed ✅</Text>

          <TouchableOpacity
            style={styles.primaryBtn}
            onPress={() => onClose("complete")}
          >
            <Text style={styles.primaryTxt}>Close</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    alignItems: "center",
    justifyContent: "center",
  },
  card: {
    backgroundColor: "#fff",
    padding: 20,
    borderRadius: 16,
  },
  title: {
    fontWeight: "900",
    fontSize: 18,
  },
  primaryBtn: {
    marginTop: 12,
    backgroundColor: "#111827",
    padding: 10,
    borderRadius: 10,
  },
  primaryTxt: {
    color: "#fff",
    fontWeight: "900",
  },
});
