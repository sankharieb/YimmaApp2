// app/reflection.tsx
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

const KEY_REFLECTION_LAST = "yimma.reflection.last.v1";
const KEY_REG_LAST = "yimma.regulation.last.v1"; // ✅ keep Home “Continue” accurate

type From = "calm" | "active" | "creative";
type Felt =
  | "lighter"
  | "same"
  | "bigger"
  | "sleepy"
  | "energized"
  | "not_sure";
type Need = "break" | "move" | "talk" | "quiet" | "water" | "hug" | "not_sure";
type Mode = "help" | "try";

type Reflection = {
  from: From;
  felt: Felt | null;
  need: Need | null;
  mode: Mode | null;
  note?: string; // for future AI / parent notes
  at: number;
};

function titleFor(from: From) {
  if (from === "calm") return "Nice work taking a calm moment.";
  if (from === "active") return "Nice work moving your body.";
  return "Nice work creating something.";
}

function chipLabelFrom(from: From) {
  if (from === "calm") return "Calm";
  if (from === "active") return "Active";
  return "Creative";
}

function storyFor(from: From, felt: Felt | null, need: Need | null, mode: Mode | null) {
  // Short OT-style reflection. No “diagnosis”, no guessing.
  const feltLine =
    felt === "lighter"
      ? "Your body feels a little lighter."
      : felt === "same"
      ? "Your body feels about the same."
      : felt === "bigger"
      ? "The feeling still feels big."
      : felt === "sleepy"
      ? "Your body feels sleepy."
      : felt === "energized"
      ? "Your body feels energized."
      : felt === "not_sure"
      ? "It’s okay to not be sure."
      : "You’re doing your best.";

  const needLine =
    need === "break"
      ? "A short break could help."
      : need === "move"
      ? "A little movement could help."
      : need === "talk"
      ? "Talking to someone safe could help."
      : need === "quiet"
      ? "A quiet moment could help."
      : need === "water"
      ? "A sip of water could help."
      : need === "hug"
      ? "A safe hug or comfort item could help."
      : need === "not_sure"
      ? "We can try one small step together."
      : "We can try one small step.";

  const modeLine =
    mode === "help"
      ? "I can help you step-by-step."
      : mode === "try"
      ? "You can try it on your own — I’m still here."
      : "We can go at your speed.";

  const opener =
    from === "calm"
      ? "You chose calm."
      : from === "active"
      ? "You chose active."
      : "You chose creative.";

  return `${opener} ${feltLine} ${needLine} ${modeLine}`;
}

function Chip({
  label,
  active,
  onPress,
}: {
  label: string;
  active?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={[styles.chip, active ? styles.chipOn : undefined]}>
      <Text style={[styles.chipText, active ? styles.chipTextOn : undefined]}>{label}</Text>
    </Pressable>
  );
}

export default function ReflectionScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ from?: string }>();

  const from = useMemo<From>(() => {
    const f = (params?.from || "calm").toLowerCase();
    return f === "active" ? "active" : f === "creative" ? "creative" : "calm";
  }, [params?.from]);

  const [felt, setFelt] = useState<Felt | null>(null);
  const [need, setNeed] = useState<Need | null>(null);
  const [mode, setMode] = useState<Mode | null>(null);

  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  const summary = useMemo(
    () => storyFor(from, felt, need, mode),
    [from, felt, need, mode]
  );

  const canSave = !!felt && !!need && !!mode && !saving;

  const save = async () => {
    if (!canSave) return;
    setSaving(true);

    try {
      const payload: Reflection = { from, felt, need, mode, at: Date.now() };

      // ✅ Save reflection (for future caregiver insights)
      await AsyncStorage.setItem(KEY_REFLECTION_LAST, JSON.stringify(payload));

      // ✅ ALSO update regulation “Continue” memory used on Home screen
      // Home expects JSON like { path: "calm"|"active"|"creative", at: number }
      await AsyncStorage.setItem(
        KEY_REG_LAST,
        JSON.stringify({ path: from, at: Date.now() })
      );

      setSaved(true);
    } finally {
      setSaving(false);
    }
  };

  const goNext = (to: string) => router.push(to as any);


  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.kicker}>Reflection</Text>
      <Text style={styles.title}>{titleFor(from)}</Text>

      <View style={styles.badgeRow}>
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{chipLabelFrom(from)}</Text>
        </View>
        <Text style={styles.sub}>Pick what feels true. No wrong answers.</Text>
      </View>

      {/* Q1 */}
      <View style={styles.card}>
        <Text style={styles.qTitle}>1) Right now my feelings feel…</Text>
        <View style={styles.rowWrap}>
          <Chip label="A little lighter" active={felt === "lighter"} onPress={() => setFelt("lighter")} />
          <Chip label="About the same" active={felt === "same"} onPress={() => setFelt("same")} />
          <Chip label="Still big" active={felt === "bigger"} onPress={() => setFelt("bigger")} />
          <Chip label="Sleepy" active={felt === "sleepy"} onPress={() => setFelt("sleepy")} />
          <Chip label="Energized" active={felt === "energized"} onPress={() => setFelt("energized")} />
          <Chip label="Not sure" active={felt === "not_sure"} onPress={() => setFelt("not_sure")} />
        </View>
      </View>

      {/* Q2 */}
      <View style={styles.card}>
        <Text style={styles.qTitle}>2) I want…</Text>
        <View style={styles.rowWrap}>
          <Chip label="A break" active={need === "break"} onPress={() => setNeed("break")} />
          <Chip label="To move" active={need === "move"} onPress={() => setNeed("move")} />
          <Chip label="To talk" active={need === "talk"} onPress={() => setNeed("talk")} />
          <Chip label="Quiet" active={need === "quiet"} onPress={() => setNeed("quiet")} />
          <Chip label="Water" active={need === "water"} onPress={() => setNeed("water")} />
          <Chip label="A hug/comfort" active={need === "hug"} onPress={() => setNeed("hug")} />
          <Chip label="Not sure" active={need === "not_sure"} onPress={() => setNeed("not_sure")} />
        </View>
      </View>

      {/* Q3 */}
      <View style={styles.card}>
        <Text style={styles.qTitle}>3) Do you want help, or do you want to try?</Text>
        <View style={styles.rowWrap}>
          <Chip label="Help me" active={mode === "help"} onPress={() => setMode("help")} />
          <Chip label="I’ll try" active={mode === "try"} onPress={() => setMode("try")} />
        </View>
      </View>

      {/* Reflection summary */}
      <View style={styles.summary}>
        <Text style={styles.summaryTitle}>Yimma says:</Text>
        <Text style={styles.summaryText}>{summary}</Text>
      </View>

      {/* Actions */}
      <Pressable
        style={[styles.primaryBtn, (!canSave || saved) && styles.btnDisabled]}
        disabled={!canSave || saved}
        onPress={save}
      >
        <Text style={styles.primaryText}>
          {saved ? "Saved ✅" : saving ? "Saving…" : "Save Reflection"}
        </Text>
      </Pressable>

      <View style={styles.nextCard}>
        <Text style={styles.nextTitle}>What would you like to do next?</Text>

        <View style={styles.nextRow}>
          <Pressable style={styles.nextBtn} onPress={() => goNext("/(tabs)/calm")}>
            <Text style={styles.nextBtnText}>Calm Kit</Text>
          </Pressable>

          <Pressable style={styles.nextBtn} onPress={() => goNext("/(tabs)/games")}>
            <Text style={styles.nextBtnText}>Mini-games</Text>
          </Pressable>
        </View>

        <View style={styles.nextRow}>
          <Pressable style={styles.nextBtn} onPress={() => goNext("/(tabs)/drawing")}>
            <Text style={styles.nextBtnText}>Draw & Animate</Text>
          </Pressable>

          <Pressable style={styles.nextBtn} onPress={() => goNext("/(tabs)/lifeskills")}>
            <Text style={styles.nextBtnText}>Life Skills</Text>
          </Pressable>
        </View>

        <Pressable style={styles.ghostBtn} onPress={() => goNext("/(tabs)")}>
          <Text style={styles.ghostText}>Back to Home</Text>
        </Pressable>
      </View>

      <Text style={styles.note}>
        This is the “caregiver voice” foundation. Later we’ll swap the summary generator with a real AI brain
        without changing this flow.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, backgroundColor: "#F9FAFB", gap: 12 },
  kicker: { fontSize: 12, opacity: 0.7, fontWeight: "700" },
  title: { fontSize: 22, fontWeight: "900", color: "#111827" },

  badgeRow: { marginTop: 2 },
  badge: {
    alignSelf: "flex-start",
    backgroundColor: "rgba(0,0,0,0.06)",
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 999,
    marginBottom: 6,
  },
  badgeText: { fontWeight: "900", color: "#111827" },
  sub: { color: "#6B7280", fontWeight: "600" },

  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    padding: 14,
  },
  qTitle: { fontWeight: "900", color: "#111827", marginBottom: 10 },

  rowWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },

  chip: {
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#FFFFFF",
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 999,
  },
  chipOn: { backgroundColor: "rgba(0,0,0,0.06)", borderColor: "rgba(0,0,0,0.12)" },
  chipText: { fontWeight: "800", color: "#111827" },
  chipTextOn: { fontWeight: "900" },

  summary: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    padding: 14,
  },
  summaryTitle: { fontWeight: "900", color: "#111827" },
  summaryText: { marginTop: 6, color: "#374151", fontWeight: "600", lineHeight: 20 },

  primaryBtn: {
    backgroundColor: "black",
    paddingVertical: 14,
    borderRadius: 16,
    alignItems: "center",
  },
  btnDisabled: { opacity: 0.35 },
  primaryText: { color: "white", fontWeight: "900" },

  nextCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    padding: 14,
    gap: 10,
  },
  nextTitle: { fontWeight: "900", color: "#111827" },
  nextRow: { flexDirection: "row", gap: 10 },
  nextBtn: {
    flex: 1,
    borderRadius: 14,
    paddingVertical: 12,
    backgroundColor: "rgba(0,0,0,0.06)",
    alignItems: "center",
  },
  nextBtnText: { fontWeight: "900", color: "#111827" },

  ghostBtn: {
    marginTop: 2,
    borderRadius: 14,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
  },
  ghostText: { fontWeight: "900", color: "#111827" },

  note: { marginTop: 4, fontSize: 12, color: "#6B7280", fontWeight: "600", lineHeight: 18 },
});
