// app/(tabs)/firstthen.tsx
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Speech from "expo-speech";
import { useEffect, useState } from "react";
import {
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

import { awardCompletion } from "@ai/rewards";
import { emitEvent } from "@data/events";

const KEY = "yimma.firstthen.v1";

type FTState = {
  firstLabel: string;
  thenLabel: string;
  firstEmoji: string;
  thenEmoji: string;
  firstDone: boolean;
  thenDone: boolean;
};

const PRESETS_FIRST = [
  { label: "Brush teeth", emoji: "🪥" },
  { label: "Homework 10 min", emoji: "📚" },
  { label: "Put on shoes", emoji: "👟" },
  { label: "Clean up toys", emoji: "🧸" },
];

const PRESETS_THEN = [
  { label: "iPad 5 min", emoji: "📱" },
  { label: "Stickers", emoji: "⭐" },
  { label: "Snack", emoji: "🍎" },
  { label: "Dance!", emoji: "💃" },
];

export default function FirstThen() {
  const [s, setS] = useState<FTState>({
    firstLabel: "Brush teeth",
    thenLabel: "Stickers",
    firstEmoji: "🪥",
    thenEmoji: "⭐",
    firstDone: false,
    thenDone: false,
  });

  // Load saved state
  useEffect(() => {
    (async () => {
      const raw = await AsyncStorage.getItem(KEY);
      if (raw) setS(JSON.parse(raw));
    })();
  }, []);

  const persist = async (next: FTState) => {
    setS(next);
    await AsyncStorage.setItem(KEY, JSON.stringify(next));
  };

  const say = (t: string) => {
    try {
      Speech.stop();
      Speech.speak(t, { rate: 0.98, pitch: 1.0, language: "en-US" });
    } catch {}
  };

  const setFirst = (label: string, emoji: string) =>
    persist({
      ...s,
      firstLabel: label,
      firstEmoji: emoji,
      firstDone: false,
      thenDone: false,
    });

  const setThen = (label: string, emoji: string) =>
    persist({
      ...s,
      thenLabel: label,
      thenEmoji: emoji,
      thenDone: false,
    });

  /* ---------------------- MARK FIRST DONE ---------------------- */
  const markFirst = async () => {
    if (s.firstDone) return;

    const next = { ...s, firstDone: true };
    await persist(next);

    emitEvent({
      type: "FIRST_DONE",
      ts: Date.now(),
      value: s.firstLabel,
      meta: { emoji: s.firstEmoji },
    });

    say("Great job! First is done. Now it's time for Then!");
  };

  /* ---------------------- MARK THEN DONE ----------------------- */
  const markThen = async () => {
    if (!s.firstDone) {
      say("We must do First before Then.");
      return;
    }
    if (s.thenDone) return;

    const now = Date.now();

    const next = { ...s, thenDone: true };
    await persist(next);

    // Log the completion event for analytics/brain
    emitEvent({
      type: "THEN_REWARD_GIVEN",
      ts: now,
      value: s.thenLabel,
      meta: { first: s.firstLabel, reward: s.thenLabel, emoji: s.thenEmoji },
    });

    // Award tokens/streak/badges via rewards engine (single source of truth)
    try {
      await awardCompletion("first-then"); // virtual skill id for this routine
    } catch (e: any) {
      // Non-fatal; show a soft warning
      console.warn("[FirstThen] awardCompletion failed:", e?.message || e);
    }

    say("Reward time! You earned it!");
    Alert.alert("Yimma", "Reward time! 🎉");
  };

  const reset = async () => {
    await persist({ ...s, firstDone: false, thenDone: false });
  };

  return (
    <View style={{ flex: 1, backgroundColor: "#fff", padding: 16 }}>
      <Text style={styles.title}>First — Then</Text>
      <Text style={styles.sub}>Pick a short task and a reward. Do First to unlock Then.</Text>

      {/* FIRST */}
      <View style={styles.card}>
        <Text style={styles.head}>First</Text>
        <View style={styles.row}>
          <Text style={styles.bigEmoji}>{s.firstEmoji}</Text>
          <TextInput
            value={s.firstLabel}
            onChangeText={(t) =>
              persist({ ...s, firstLabel: t, firstDone: false, thenDone: false })
            }
            placeholder="What will we do first?"
            placeholderTextColor="#94a3b8"
            style={styles.input}
          />
        </View>

        <ScrollChips
          items={PRESETS_FIRST}
          selectedLabel={s.firstLabel}
          onPick={(it) => setFirst(it.label, it.emoji)}
        />

        <TouchableOpacity
          style={[styles.btn, s.firstDone ? styles.done : styles.primary]}
          onPress={markFirst}
        >
          <Text style={[styles.btnTxt, { color: "#fff" }]}>
            {s.firstDone ? "First ✓" : "Mark First Done"}
          </Text>
        </TouchableOpacity>
      </View>

      {/* THEN */}
      <View style={styles.card}>
        <Text style={styles.head}>Then</Text>
        <View style={styles.row}>
          <Text style={styles.bigEmoji}>{s.thenEmoji}</Text>
          <TextInput
            value={s.thenLabel}
            onChangeText={(t) => persist({ ...s, thenLabel: t, thenDone: false })}
            placeholder="What is the reward?"
            placeholderTextColor="#94a3b8"
            style={styles.input}
          />
        </View>

        <ScrollChips
          items={PRESETS_THEN}
          selectedLabel={s.thenLabel}
          onPick={(it) => setThen(it.label, it.emoji)}
        />

        <TouchableOpacity
          style={[
            styles.btn,
            !s.firstDone ? styles.locked : s.thenDone ? styles.done : styles.success,
          ]}
          onPress={markThen}
          disabled={!s.firstDone}
        >
          <Text style={[styles.btnTxt, { color: "#fff" }]}>
            {!s.firstDone ? "Do First to Unlock" : s.thenDone ? "Reward ✓" : "Give Reward 🎉"}
          </Text>
        </TouchableOpacity>
      </View>

      {/* CONTROLS */}
      <View style={{ flexDirection: "row", gap: 10, marginTop: 8 }}>
        <TouchableOpacity style={[styles.btn, styles.ghost]} onPress={reset}>
          <Text style={styles.ghostTxt}>Reset</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.btn, styles.outline]}
          onPress={() => say(`First ${s.firstLabel}. Then ${s.thenLabel}.`)}
        >
          <Text style={styles.outlineTxt}>Speak Plan</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.footer}>
        <Text style={styles.footerTxt}>
          Tip: Keep “First” short (1–5 min) and “Then” fun and motivating.
        </Text>
      </View>
    </View>
  );
}

function ScrollChips({
  items,
  selectedLabel,
  onPick,
}: {
  items: { label: string; emoji: string }[];
  onPick: (it: { label: string; emoji: string }) => void;
  selectedLabel: string;
}) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.chipsRow}
    >
      {items.map((it) => {
        const on = it.label === selectedLabel;
        return (
          <TouchableOpacity
            key={it.label}
            onPress={() => onPick(it)}
            style={[styles.chip, on && styles.chipOn]}
          >
            <Text style={[styles.chipTxt, on && styles.chipTxtOn]}>
              {it.emoji} {it.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
}

/* ---------------------- Styles ---------------------- */
const styles = StyleSheet.create({
  title: { fontSize: 22, fontWeight: "900", color: "#111827" },
  sub: { color: "#6b7280", marginTop: 4, marginBottom: 12, fontWeight: "600" },
  card: {
    backgroundColor: "#f9fafb",
    borderWidth: 1,
    borderColor: "#e5e7eb",
    borderRadius: 12,
    padding: 12,
    marginTop: 10,
  },
  head: { fontSize: 16, fontWeight: "900", color: "#111827", marginBottom: 6 },
  row: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 8 },
  bigEmoji: { fontSize: 28 },
  input: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#e5e7eb",
    borderRadius: 10,
    padding: 10,
    color: "#111827",
    backgroundColor: "#fff",
  },
  chipsRow: {
    flexDirection: "row",
    gap: 8,
    paddingVertical: 6,
  },
  chip: {
    borderWidth: 1,
    borderColor: "#e5e7eb",
    borderRadius: 999,
    paddingVertical: 8,
    paddingHorizontal: 12,
    backgroundColor: "#fff",
    marginRight: 8,
  },
  chipOn: { backgroundColor: "#111827", borderColor: "#111827" },
  chipTxt: { color: "#111827", fontWeight: "900" },
  chipTxtOn: { color: "#fff" },
  btn: {
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 10,
    alignItems: "center",
  },
  primary: { backgroundColor: "#2563eb" },
  success: { backgroundColor: "#22c55e" },
  locked: { backgroundColor: "#94a3b8" },
  done: { backgroundColor: "#0ea5e9" },
  ghost: { backgroundColor: "#fff", borderWidth: 1, borderColor: "#e5e7eb" },
  ghostTxt: { color: "#111827", fontWeight: "900" },
  outline: { backgroundColor: "#fff", borderWidth: 2, borderColor: "#2563eb" },
  outlineTxt: { color: "#2563eb", fontWeight: "900" },
  footer: { marginTop: 12 },
  footerTxt: { color: "#6b7280" },
});
