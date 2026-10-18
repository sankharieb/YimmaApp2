// app/(tabs)/explore.tsx
import { emitEvent } from "@domain/events";
import { useState } from "react";
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";

type EmotionId = "happy" | "sad" | "angry" | "calm";

const EMOTIONS: { id: EmotionId; label: string; desc: string }[] = [
  { id: "happy", label: "?? Happy", desc: "Feeling good, excited, or joyful." },
  { id: "sad", label: "?? Sad", desc: "Feeling down or wanting comfort." },
  { id: "angry", label: "?? Angry", desc: "Feeling upset or frustrated." },
  { id: "calm", label: "?? Calm", desc: "Feeling relaxed or peaceful." },
];

export default function ExploreScreen() {
  const [selected, setSelected] = useState<EmotionId | null>(null);
  const [logStatus, setLogStatus] = useState("");

  async function pickEmotion(id: EmotionId) {
    setSelected(id);
    setLogStatus("Logging…");
    try {
      await emitEvent({
        type: "EMOTION",            // <-- unified event name
        ts: Date.now(),
        value: id,                  // <-- where other modules read it
        meta: { source: "explore-tab" },
      });
      setLogStatus("Logged!");
      setTimeout(() => setLogStatus(""), 1200);
    } catch {
      setLogStatus("Error");
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>Explore Emotions</Text>
      <Text style={styles.sub}>Tap an emotion to record how you feel.</Text>

      {EMOTIONS.map((e) => {
        const active = selected === e.id;
        return (
          <TouchableOpacity
            key={e.id}
            style={[styles.card, active && styles.cardActive]}
            onPress={() => pickEmotion(e.id)}
          >
            <Text style={styles.cardLabel}>{e.label}</Text>
            <Text style={styles.cardDesc}>{e.desc}</Text>
          </TouchableOpacity>
        );
      })}

      {!!logStatus && (
        <Text
          style={[
            styles.status,
            logStatus === "Logged!" && styles.statusGood,
            logStatus === "Error" && styles.statusBad,
          ]}
        >
          {logStatus}
        </Text>
      )}

      <View style={{ height: 24 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, backgroundColor: "#F3F4F6" },
  title: { fontSize: 22, fontWeight: "900", color: "#111827" },
  sub: { marginTop: 4, marginBottom: 12, color: "#6B7280", fontWeight: "600" },
  card: { backgroundColor: "#FFFFFF", borderRadius: 16, borderWidth: 1, borderColor: "#E5E7EB", padding: 16, marginTop: 10 },
  cardActive: { borderColor: "#2563EB", backgroundColor: "#DBEAFE" },
  cardLabel: { fontSize: 18, fontWeight: "900", color: "#111827" },
  cardDesc: { marginTop: 4, color: "#374151", fontWeight: "600" },
  status: { marginTop: 16, textAlign: "center", fontWeight: "900", fontSize: 16 },
  statusGood: { color: "#059669" },
  statusBad: { color: "#DC2626" },
});
