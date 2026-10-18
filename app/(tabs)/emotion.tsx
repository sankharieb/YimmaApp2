// app/(tabs)/emotion.tsx
import { emitEvent } from "@domain/events";

import { useEffect, useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";

type EmotionUI = "happy" | "sad" | "mad" | "calm";
type EmotionCore = "happy" | "sad" | "angry" | "calm";

const EMOJI: Record<EmotionUI, string> = {
  happy: "??",
  sad: "??",
  mad: "??",
  calm: "??",
};

const toCore = (e: EmotionUI): EmotionCore => (e === "mad" ? "angry" : (e as EmotionCore));

export default function EmotionTab() {
  const [emo, setEmo] = useState<EmotionUI | null>(null);

  // (optional) screen open signal
  useEffect(() => {
    emitEvent({ type: "EMOTION_SCREEN_OPEN", ts: Date.now() });
  }, []);

  const onPick = async (e: EmotionUI) => {
    setEmo(e);
    await emitEvent({
      type: "EMOTION",            // <-- unified event type
      ts: Date.now(),
      value: toCore(e),           // <-- where other modules read it
      meta: { source: "manual" }, // keep provenance if you like
    });
  };

  const onReset = async () => {
    setEmo(null);
    await emitEvent({ type: "EMOTION_RESET", ts: Date.now() });
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>How Are You Feeling?</Text>
      <Text style={styles.subtitle}>Tap one to let Yimma know</Text>

      <View style={styles.row}>
        {(["happy", "sad", "mad", "calm"] as EmotionUI[]).map((e) => (
          <TouchableOpacity
            key={e}
            style={[styles.card, emo === e && styles.cardOn]}
            onPress={() => onPick(e)}
          >
            <Text style={styles.emoji}>{EMOJI[e]}</Text>
            <Text style={[styles.cardTxt, emo === e && styles.cardTxtOn]}>
              {e.toUpperCase()}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {emo && (
        <>
          <Text style={styles.resultTitle}>You picked:</Text>
          <Text style={styles.resultEmoji}>{EMOJI[emo]}</Text>
          <TouchableOpacity onPress={onReset} style={styles.resetBtn}>
            <Text style={styles.resetTxt}>Reset</Text>
          </TouchableOpacity>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingTop: 24, paddingHorizontal: 16, alignItems: "center", backgroundColor: "#fff" },
  title: { fontSize: 24, fontWeight: "900", color: "#111827" },
  subtitle: { marginTop: 4, marginBottom: 20, color: "#6b7280", fontWeight: "600" },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 12, justifyContent: "center" },
  card: { width: 120, paddingVertical: 16, alignItems: "center", backgroundColor: "#f3f4f6", borderRadius: 16, borderWidth: 1, borderColor: "#e5e7eb" },
  cardOn: { backgroundColor: "#2563eb", borderColor: "#2563eb" },
  cardTxt: { marginTop: 8, fontWeight: "800", color: "#111827" },
  cardTxtOn: { color: "#fff" },
  emoji: { fontSize: 40 },
  resultTitle: { marginTop: 32, fontSize: 18, fontWeight: "800" },
  resultEmoji: { fontSize: 80, marginTop: 6 },
  resetBtn: { marginTop: 20, backgroundColor: "#111827", paddingVertical: 10, paddingHorizontal: 20, borderRadius: 999 },
  resetTxt: { color: "#fff", fontWeight: "900", fontSize: 16 },
});
