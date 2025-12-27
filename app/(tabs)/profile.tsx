// app/(tabs)/profile.tsx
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
import {
  loadProfile,
  saveProfile,
  type ChildProfile,
} from "@data/profile";

// ---------- Presets ----------
const FAVORITE_PRESETS = [
  "Trains",
  "Numbers",
  "Animals",
  "Drawing",
  "Music",
  "Video games",
  "Reading",
  "Puzzles",
];

const FOCUS_PRESETS = [
  "Communication",
  "Self-care",
  "School skills",
  "Safety in community",
  "Emotional regulation",
  "Friendship",
  "Daily routines",
];

// ---------- Helpers (sanity + normalization) ----------
function normalizeList(arr: string[]): string[] {
  // trim, drop blanks, unique, keep original order
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of arr || []) {
    const v = (raw ?? "").trim();
    if (!v) continue;
    if (!seen.has(v)) {
      seen.add(v);
      out.push(v);
    }
  }
  return out;
}

// Clamp age to a safe child/teen range for the app
function parseAge(input: string): number | undefined {
  if (!input) return undefined;
  const n = parseInt(input, 10);
  if (Number.isNaN(n)) return undefined;
  // clamp 1–30 (covers kids/teens/young adults use-cases you mentioned)
  return Math.max(1, Math.min(30, n));
}

export default function ProfileScreen() {
  const [loaded, setLoaded] = useState(false);
  const [name, setName] = useState("");
  const [age, setAge] = useState("");
  const [diagnosis, setDiagnosis] = useState("");
  const [favoriteThings, setFavoriteThings] = useState<string[]>([]);
  const [focusAreas, setFocusAreas] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  // ---------- Load existing profile once ----------
  useEffect(() => {
    (async () => {
      try {
        const p = await loadProfile();
        if (p) {
          if (p.name) setName(p.name);
          if (typeof p.age === "number" && Number.isFinite(p.age)) {
            setAge(String(p.age));
          }
          if (p.diagnosis) setDiagnosis(p.diagnosis);
          if (Array.isArray(p.favoriteThings)) {
            setFavoriteThings(normalizeList(p.favoriteThings));
          }
          if (Array.isArray(p.focusAreas)) {
            setFocusAreas(normalizeList(p.focusAreas));
          }
        }
      } catch (e) {
        console.warn("profile load error", e);
      } finally {
        setLoaded(true);
      }
    })();
  }, []);

  // ---------- Small state utilities ----------
  const toggleInArray = (
    value: string,
    current: string[],
    setter: (next: string[]) => void
  ) => {
    const v = value.trim();
    if (!v) return;
    if (current.includes(v)) {
      setter(current.filter((x) => x !== v));
    } else {
      setter(normalizeList([...current, v]));
    }
  };

  // ---------- Save ----------
  const onSave = async () => {
    try {
      setSaving(true);

      const profile: ChildProfile = {
        name: name.trim() || undefined,
        age: parseAge(age),
        diagnosis: diagnosis.trim() || undefined,
        favoriteThings: normalizeList(favoriteThings),
        focusAreas: normalizeList(focusAreas),
      };

      await saveProfile(profile);
      Alert.alert("Saved", "Profile updated. Yimma will use this to tailor insights and goals.");
    } catch (e) {
      Alert.alert("Error", "Could not save profile, please try again.");
    } finally {
      setSaving(false);
    }
  };

  if (!loaded) {
    return (
      <View style={styles.center}>
        <Text style={styles.loading}>Loading profile…</Text>
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>Who is Yimma caring for?</Text>
      <Text style={styles.subtitle}>
        This helps Yimma act like a real guardian, not just a checklist app.
      </Text>

      {/* Basic info */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Basic info</Text>

        <Text style={styles.label}>Child name</Text>
        <TextInput
          style={styles.input}
          placeholder="e.g. Tristan"
          value={name}
          onChangeText={setName}
          autoCapitalize="words"
        />

        <Text style={styles.label}>Age</Text>
        <TextInput
          style={styles.input}
          placeholder="e.g. 10"
          keyboardType="number-pad"
          value={age}
          onChangeText={setAge}
        />

        <Text style={styles.label}>Diagnosis or notes (optional)</Text>
        <TextInput
          style={[styles.input, styles.multiline]}
          placeholder="e.g. Autism, ADHD, speech delay…"
          multiline
          value={diagnosis}
          onChangeText={setDiagnosis}
          autoCapitalize="sentences"
        />
      </View>

      {/* Strengths / interests */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>What lights them up?</Text>
        <Text style={styles.helper}>
          Pick a few things they love. Yimma will use these for rewards and motivation.
        </Text>

        <View style={styles.chipWrap}>
          {FAVORITE_PRESETS.map((item) => {
            const on = favoriteThings.includes(item);
            return (
              <TouchableOpacity
                key={item}
                style={[styles.chip, on && styles.chipOn]}
                onPress={() => toggleInArray(item, favoriteThings, setFavoriteThings)}
              >
                <Text style={[styles.chipText, on && styles.chipTextOn]}>{item}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* Focus areas */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>What needs the most support?</Text>
        <Text style={styles.helper}>
          Choose the areas you&apos;re most worried about for the transition to adulthood.
        </Text>

        <View style={styles.chipWrap}>
          {FOCUS_PRESETS.map((item) => {
            const on = focusAreas.includes(item);
            return (
              <TouchableOpacity
                key={item}
                style={[styles.chip, on && styles.chipOn]}
                onPress={() => toggleInArray(item, focusAreas, setFocusAreas)}
              >
                <Text style={[styles.chipText, on && styles.chipTextOn]}>{item}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* Save button */}
      <TouchableOpacity
        style={[styles.saveBtn, saving && { opacity: 0.7 }]}
        onPress={onSave}
        disabled={saving}
      >
        <Text style={styles.saveTxt}>{saving ? "Saving…" : "Save profile"}</Text>
      </TouchableOpacity>

      <Text style={styles.footerNote}>
        After a week of using Life Skills, Emotion, and Games, check the Insights tab to see a
        transition snapshot built from this profile.
      </Text>

      <View style={{ height: 24 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  loading: { fontSize: 16, color: "#6B7280", fontWeight: "600" },

  container: {
    padding: 16,
    backgroundColor: "#F3F4F6",
  },
  title: {
    fontSize: 22,
    fontWeight: "900",
    color: "#111827",
  },
  subtitle: {
    marginTop: 4,
    marginBottom: 10,
    color: "#6B7280",
    fontWeight: "600",
  },

  card: {
    marginTop: 12,
    padding: 14,
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: "900",
    color: "#111827",
    marginBottom: 6,
  },

  label: {
    marginTop: 8,
    marginBottom: 4,
    fontWeight: "700",
    color: "#374151",
  },
  input: {
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    backgroundColor: "#F9FAFB",
  },
  multiline: {
    minHeight: 60,
    textAlignVertical: "top",
  },

  helper: { color: "#6B7280", marginBottom: 8 },

  chipWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 4,
  },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#F9FAFB",
  },
  chipOn: {
    backgroundColor: "#2563EB",
    borderColor: "#2563EB",
  },
  chipText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#374151",
  },
  chipTextOn: {
    color: "#FFFFFF",
  },

  saveBtn: {
    marginTop: 16,
    backgroundColor: "#111827",
    paddingVertical: 12,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
  saveTxt: {
    color: "#FFFFFF",
    fontWeight: "900",
    fontSize: 16,
  },

  footerNote: {
    marginTop: 8,
    color: "#6B7280",
    fontSize: 13,
  },
});










