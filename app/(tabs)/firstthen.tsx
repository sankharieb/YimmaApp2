// app/(tabs)/firstthen.tsx
import { useEffect, useMemo, useState } from "react";
import {
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

import { emitEvent } from "@domain/events";

type Step = {
  title: string;
  details?: string;
};

const DEFAULT_FIRST: Step = {
  title: "Brush teeth",
  details: "2 minutes",
};

const DEFAULT_THEN: Step = {
  title: "iPad time",
  details: "10 minutes",
};

const REWARDS = [
  "Sticker",
  "High five",
  "Favorite song",
  "Short video",
  "Snack",
  "Toy time",
  "Coloring",
];

export default function FirstThenTab() {
  const [firstTitle, setFirstTitle] = useState(DEFAULT_FIRST.title);
  const [firstDetails, setFirstDetails] = useState(DEFAULT_FIRST.details ?? "");
  const [thenTitle, setThenTitle] = useState(DEFAULT_THEN.title);
  const [thenDetails, setThenDetails] = useState(DEFAULT_THEN.details ?? "");

  const [selectedReward, setSelectedReward] = useState<string>("Sticker");
  const [doneFirst, setDoneFirst] = useState(false);

  const first: Step = useMemo(
    () => ({ title: firstTitle.trim() || "First", details: firstDetails.trim() || undefined }),
    [firstTitle, firstDetails]
  );

  const then: Step = useMemo(
    () => ({ title: thenTitle.trim() || "Then", details: thenDetails.trim() || undefined }),
    [thenTitle, thenDetails]
  );

  useEffect(() => {
    // screen opened
    (async () => {
      try {
        await emitEvent({ type: "FIRSTTHEN_OPENED", ts: Date.now() });
      } catch {}
    })();
  }, []);

  const onSelectReward = async (r: string) => {
    setSelectedReward(r);
    try {
      await emitEvent({ type: "FIRSTTHEN_REWARD_SET", ts: Date.now(), reward: r });
    } catch {}
  };

  const markFirstDone = async () => {
    if (!first.title.trim()) {
      Alert.alert("Missing First", "Please set the First activity.");
      return;
    }
    setDoneFirst(true);
    try {
      await emitEvent({
        type: "FIRSTTHEN_FIRST_DONE",
        ts: Date.now(),
        first: first.title,
        then: then.title,
        reward: selectedReward,
      });
    } catch {}
  };

  const reset = async () => {
    setDoneFirst(false);
    try {
      await emitEvent({ type: "FIRSTTHEN_RESET", ts: Date.now() });
    } catch {}
  };

  const celebrate = async () => {
    try {
      await emitEvent({
        type: "FIRSTTHEN_CELEBRATE",
        ts: Date.now(),
        reward: selectedReward,
        then: then.title,
      });
    } catch {}
    Alert.alert("Nice job!", `Reward: ${selectedReward}\nThen: ${then.title}`);
  };

  return (
    <ScrollView contentContainerStyle={styles.wrap}>
      <Text style={styles.title}>First → Then</Text>
      <Text style={styles.sub}>A simple visual plan: do the First task, then earn the Then reward.</Text>

      {/* Preview cards */}
      <View style={styles.card}>
        <Text style={styles.head}>Visual Plan</Text>

        <View style={styles.planRow}>
          <View style={[styles.block, !doneFirst ? styles.blockActive : styles.blockDone]}>
            <Text style={styles.blockLabel}>FIRST</Text>
            <Text style={styles.blockTitle}>{first.title}</Text>
            {!!first.details && <Text style={styles.blockSub}>{first.details}</Text>}
            <Text style={styles.bigEmoji}>{doneFirst ? "✅" : "🧩"}</Text>
          </View>

          <Text style={styles.arrow}>→</Text>

          <View style={[styles.block, doneFirst ? styles.blockActive : styles.blockLocked]}>
            <Text style={styles.blockLabel}>THEN</Text>
            <Text style={styles.blockTitle}>{then.title}</Text>
            {!!then.details && <Text style={styles.blockSub}>{then.details}</Text>}
            <Text style={styles.bigEmoji}>{doneFirst ? "🎉" : "🔒"}</Text>
          </View>
        </View>

        <Text style={styles.muted}>
          Reward selected: <Text style={styles.bold}>{selectedReward}</Text>
        </Text>

        <View style={[styles.row, { marginTop: 10 }]}>
          {!doneFirst ? (
            <Primary label="Mark First Done" onPress={markFirstDone} />
          ) : (
            <Primary label="Celebrate Then" onPress={celebrate} />
          )}
          <Ghost label="Reset" onPress={reset} />
        </View>
      </View>

      {/* Editor */}
      <View style={styles.card}>
        <Text style={styles.head}>Edit Plan</Text>

        <Text style={styles.label}>First</Text>
        <View style={styles.row}>
          <TextInput
            style={styles.input}
            value={firstTitle}
            onChangeText={setFirstTitle}
            placeholder="e.g., Brush teeth"
            placeholderTextColor="#9CA3AF"
          />
        </View>
        <View style={[styles.row, { marginTop: 8 }]}>
          <TextInput
            style={styles.input}
            value={firstDetails}
            onChangeText={setFirstDetails}
            placeholder="Optional detail (e.g., 2 minutes)"
            placeholderTextColor="#9CA3AF"
          />
        </View>

        <Text style={[styles.label, { marginTop: 14 }]}>Then</Text>
        <View style={styles.row}>
          <TextInput
            style={styles.input}
            value={thenTitle}
            onChangeText={setThenTitle}
            placeholder="e.g., iPad time"
            placeholderTextColor="#9CA3AF"
          />
        </View>
        <View style={[styles.row, { marginTop: 8 }]}>
          <TextInput
            style={styles.input}
            value={thenDetails}
            onChangeText={setThenDetails}
            placeholder="Optional detail (e.g., 10 minutes)"
            placeholderTextColor="#9CA3AF"
          />
        </View>

        <Text style={[styles.label, { marginTop: 14 }]}>Choose Reward</Text>
        <View style={styles.chips}>
          {REWARDS.map((r) => {
            const on = r === selectedReward;
            return (
              <TouchableOpacity
                key={r}
                onPress={() => onSelectReward(r)}
                style={[styles.chip, on && styles.chipOn]}
              >
                <Text style={[styles.chipTxt, on && styles.chipTxtOn]}>{r}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Text style={styles.muted}>
          Tip: keep “First” short + specific. Then becomes the motivation.
        </Text>
      </View>

      <View style={{ height: 24 }} />
    </ScrollView>
  );
}

/* ---------------- UI Buttons ---------------- */

function Primary({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <TouchableOpacity onPress={onPress} style={[styles.btn, styles.primary]}>
      <Text style={[styles.btnTxt, { color: "#fff" }]}>{label}</Text>
    </TouchableOpacity>
  );
}

function Ghost({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <TouchableOpacity onPress={onPress} style={[styles.btn, styles.ghost]}>
      <Text style={[styles.btnTxt, styles.ghostTxt]}>{label}</Text>
    </TouchableOpacity>
  );
}

/* ---------------- styles ---------------- */

const styles = StyleSheet.create({
  wrap: { padding: 16, backgroundColor: "#F3F4F6" },

  title: { fontSize: 22, fontWeight: "900", color: "#111827" },
  sub: { color: "#6B7280", marginTop: 4, marginBottom: 12, fontWeight: "600" },

  card: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 14,
    padding: 14,
    marginTop: 12,
  },

  head: { fontSize: 16, fontWeight: "900", color: "#111827", marginBottom: 10 },

  row: { flexDirection: "row", alignItems: "center", gap: 10 },

  label: { fontWeight: "900", color: "#111827", marginBottom: 6 },

  input: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: "#111827",
    backgroundColor: "#fff",
    fontWeight: "700",
  },

  planRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  arrow: { fontSize: 22, fontWeight: "900", color: "#6B7280" },

  block: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
    minHeight: 120,
    justifyContent: "space-between",
  },
  blockLabel: { fontSize: 12, fontWeight: "900", letterSpacing: 1, color: "#6B7280" },
  blockTitle: { fontSize: 16, fontWeight: "900", color: "#111827", marginTop: 6 },
  blockSub: { color: "#6B7280", marginTop: 2, fontWeight: "700" },
  bigEmoji: { fontSize: 30, marginTop: 8 },

  blockActive: { borderColor: "#2563EB", backgroundColor: "#EFF6FF" },
  blockLocked: { borderColor: "#E5E7EB", backgroundColor: "#F9FAFB" },
  blockDone: { borderColor: "#10B981", backgroundColor: "#ECFDF5" },

  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 6 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#fff",
  },
  chipOn: { borderColor: "#111827", backgroundColor: "#111827" },
  chipTxt: { fontWeight: "900", color: "#111827", fontSize: 12 },
  chipTxtOn: { color: "#fff" },

  muted: { color: "#6B7280", marginTop: 10, fontWeight: "600" },
  bold: { fontWeight: "900", color: "#111827" },

  btn: { paddingVertical: 10, paddingHorizontal: 12, borderRadius: 12 },
  btnTxt: { fontWeight: "900" }, // ✅ this fixes your "btnTxt missing" errors
  primary: { backgroundColor: "#2563EB" },
  ghost: { backgroundColor: "#fff", borderWidth: 1, borderColor: "#E5E7EB" },
  ghostTxt: { color: "#111827" },
});
