// app/(tabs)/daily.tsx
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

import {
  addCheckin,
  getRecentCheckins,
  type DailyCheckin,
} from "@data/checkins";
import { emitEvent } from "@data/events";

type Mood = "happy" | "calm" | "okay" | "sad" | "angry";

export default function DailyTab() {
  const [mood, setMood] = useState<Mood | null>(null);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [recent, setRecent] = useState<DailyCheckin[]>([]);
  const [loading, setLoading] = useState(false);

  async function load() {
    try {
      setLoading(true);
      const rows = await getRecentCheckins(10);
      setRecent(rows ?? []);
    } catch (e: any) {
      Alert.alert("Error", e?.message ?? "Could not load check-ins.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  const submit = async () => {
    if (!mood) {
      Alert.alert("Pick a mood", "Choose how things feel right now.");
      return;
    }
    try {
      setSaving(true);
      const row: DailyCheckin = {
        id: String(Date.now()),
        ts: Date.now(),
        mood,
        note: note.trim() || undefined,
      };
      await addCheckin(row);

      // log to Yimma Brain
      await emitEvent({
        type: "CHECKIN",
        ts: row.ts,
        value: mood,
        meta: note ? { note: note.trim() } : undefined,
      });

      setMood(null);
      setNote("");
      await load();
    } catch (e: any) {
      Alert.alert("Error", e?.message ?? "Could not save.");
    } finally {
      setSaving(false);
    }
  };

  const summary = useMemo(() => {
    const by: Record<Mood, number> = { happy: 0, calm: 0, okay: 0, sad: 0, angry: 0 };
    for (const r of recent) if (r.mood in by) by[r.mood as Mood] += 1;
    return by;
  }, [recent]);

  return (
    <ScrollView contentContainerStyle={styles.wrap}>
      <Text style={styles.title}>Daily Check-in</Text>
      <Text style={styles.sub}>How are things right now?</Text>

      <View style={styles.row}>
        <MoodChip label="😊 Happy" on={() => setMood("happy")} active={mood === "happy"} />
        <MoodChip label="😌 Calm" on={() => setMood("calm")} active={mood === "calm"} />
        <MoodChip label="🙂 Okay" on={() => setMood("okay")} active={mood === "okay"} />
      </View>
      <View style={[styles.row, { marginTop: 8 }]}>
        <MoodChip label="😢 Sad" on={() => setMood("sad")} active={mood === "sad"} />
        <MoodChip label="😠 Angry" on={() => setMood("angry")} active={mood === "angry"} />
      </View>

      <Text style={styles.label}>Notes (optional)</Text>
      <TextInput
        style={[styles.input, styles.multiline]}
        placeholder="Anything Yimma should know?"
        value={note}
        onChangeText={setNote}
        multiline
      />

      <TouchableOpacity
        onPress={submit}
        disabled={saving}
        style={[styles.primary, saving && { opacity: 0.7 }]}
      >
        <Text style={styles.primaryTxt}>{saving ? "Saving…" : "Save check-in"}</Text>
      </TouchableOpacity>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Last 10</Text>
        {loading && <Text style={styles.muted}>Loading…</Text>}
        {!loading && recent.length === 0 && <Text style={styles.muted}>No check-ins yet.</Text>}
        {!loading &&
          recent.map((r) => (
            <View key={r.id} style={styles.item}>
              <Text style={styles.itemMood}>{iconFor(r.mood)} {r.mood}</Text>
              <Text style={styles.itemTs}>{new Date(r.ts).toLocaleString()}</Text>
              {!!r.note && <Text style={styles.itemNote}>{r.note}</Text>}
            </View>
          ))}
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Quick summary</Text>
        <Row label="Happy" v={summary.happy} />
        <Row label="Calm" v={summary.calm} />
        <Row label="Okay" v={summary.okay} />
        <Row label="Sad" v={summary.sad} />
        <Row label="Angry" v={summary.angry} />
      </View>

      <View style={{ height: 32 }} />
    </ScrollView>
  );
}

function MoodChip({ label, on, active }: { label: string; on: () => void; active: boolean }) {
  return (
    <TouchableOpacity onPress={on} style={[styles.chip, active && styles.chipOn]}>
      <Text style={[styles.chipTxt, active && styles.chipTxtOn]}>{label}</Text>
    </TouchableOpacity>
  );
}

function Row({ label, v }: { label: string; v: number }) {
  return (
    <View style={styles.sumRow}>
      <Text style={styles.sumLabel}>{label}</Text>
      <Text style={styles.sumVal}>{v}</Text>
    </View>
  );
}

function iconFor(m: Mood) {
  switch (m) {
    case "happy": return "😊";
    case "calm": return "😌";
    case "okay": return "🙂";
    case "sad": return "😢";
    case "angry": return "😠";
  }
}

const styles = StyleSheet.create({
  wrap: { padding: 16, backgroundColor: "#F3F4F6" },
  title: { fontSize: 22, fontWeight: "900", color: "#111827" },
  sub: { color: "#6B7280", marginTop: 4, marginBottom: 12, fontWeight: "600" },

  row: { flexDirection: "row", gap: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: "#E5E7EB",
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  chipOn: { backgroundColor: "#2563EB", borderColor: "#2563EB" },
  chipTxt: { fontWeight: "800", color: "#374151" },
  chipTxtOn: { color: "#fff" },

  label: { marginTop: 12, marginBottom: 6, fontWeight: "800", color: "#374151" },
  input: {
    borderWidth: 1, borderColor: "#E5E7EB", backgroundColor: "#FFFFFF",
    borderRadius: 12, paddingHorizontal: 10, paddingVertical: 8,
  },
  multiline: { minHeight: 70, textAlignVertical: "top" },

  primary: { marginTop: 12, backgroundColor: "#111827", paddingVertical: 12, borderRadius: 12, alignItems: "center" },
  primaryTxt: { color: "#fff", fontWeight: "900" },

  card: { marginTop: 14, backgroundColor: "#fff", borderWidth: 1, borderColor: "#E5E7EB", borderRadius: 12, padding: 12 },
  cardTitle: { fontWeight: "900", color: "#111827", marginBottom: 6 },
  muted: { color: "#6B7280" },

  item: { paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: "#F3F4F6" },
  itemMood: { fontWeight: "900", color: "#111827" },
  itemTs: { color: "#6B7280" },
  itemNote: { color: "#374151" },

  sumRow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 6 },
  sumLabel: { color: "#374151", fontWeight: "700" },
  sumVal: { color: "#111827", fontWeight: "900" },
});


