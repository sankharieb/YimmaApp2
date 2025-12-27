import AsyncStorage from "@react-native-async-storage/async-storage";
import { useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

type PathKey = "calm" | "active" | "creative";
type ModeKey = "help" | "try";

const LAST_KEY = "yimma.regulation.last.v1";

function labelForPath(p: PathKey) {
  if (p === "calm") return "Calm";
  if (p === "active") return "Active";
  return "Creative";
}

function parseLast(v: string | null): { path: PathKey; mode: ModeKey } | null {
  if (!v) return null;
  const [p, m] = v.split(":");
  if ((p !== "calm" && p !== "active" && p !== "creative") || (m !== "help" && m !== "try")) return null;
  return { path: p, mode: m };
}

export default function RegulationScreen() {
  const router = useRouter();

  const [selected, setSelected] = useState<PathKey | null>(null);
  const [last, setLast] = useState<{ path: PathKey; mode: ModeKey } | null>(null);

  useEffect(() => {
    (async () => {
      const v = await AsyncStorage.getItem(LAST_KEY);
      setLast(parseLast(v));
    })();
  }, []);

  const copy = useMemo(() => {
    if (!selected) {
      return {
        title: "I’m here with you.",
        subtitle: "We can start whenever you want.",
      };
    }
    return {
      title: "Do you want help, or do you want to try?",
      subtitle: "Either way is okay. I’m with you.",
    };
  }, [selected]);

  const routeTo = (path: PathKey) => {
    if (path === "calm") return "/(tabs)/calm";
    if (path === "active") return "/(tabs)/games";
    return "/(tabs)/drawing";
  };

  const saveLast = async (path: PathKey, mode: ModeKey) => {
    const value = `${path}:${mode}`;
    setLast({ path, mode });
    await AsyncStorage.setItem(LAST_KEY, value);
  };

  const go = async (path: PathKey, mode: ModeKey) => {
    await saveLast(path, mode);
    router.replace(routeTo(path));
  };

  const continueLast = async () => {
    if (!last) return;
    await saveLast(last.path, last.mode);
    router.replace(routeTo(last.path));
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>{copy.title}</Text>
        <Text style={styles.subtitle}>{copy.subtitle}</Text>
      </View>

      {/* ✅ Gentle “Continue” (only if we have history) */}
      {!selected && last ? (
        <Pressable style={styles.continueCard} onPress={continueLast}>
          <Text style={styles.continueTitle}>
            Continue: {labelForPath(last.path)}
          </Text>
          <Text style={styles.continueSub}>
            We can do the same thing as last time.
          </Text>
        </Pressable>
      ) : null}

      {!selected ? (
        <>
          <Text style={styles.prompt}>What would you like right now?</Text>

          <View style={styles.grid}>
            <Choice title="Calm" sub="Quiet + soothing" onPress={() => setSelected("calm")} />
            <Choice title="Active" sub="Movement + energy" onPress={() => setSelected("active")} />
            <Choice title="Creative" sub="Draw + make" onPress={() => setSelected("creative")} />
          </View>

          <Pressable style={styles.skip} onPress={() => router.back()}>
            <Text style={styles.skipText}>I’m okay / Skip for now</Text>
          </Pressable>
        </>
      ) : (
        <>
          <View style={styles.helpTryRow}>
            <Pressable style={styles.btnGhost} onPress={() => setSelected(null)}>
              <Text style={styles.btnGhostText}>Back</Text>
            </Pressable>

            <Pressable style={styles.btnPrimary} onPress={() => go(selected, "help")}>
              <Text style={styles.btnPrimaryText}>Help</Text>
            </Pressable>

            <Pressable style={styles.btnPrimary} onPress={() => go(selected, "try")}>
              <Text style={styles.btnPrimaryText}>Try</Text>
            </Pressable>
          </View>

          <View style={styles.noteCard}>
            <Text style={styles.noteTitle}>We can do this together.</Text>
            <Text style={styles.noteText}>
              If you choose “Try,” I’ll still be right here.
            </Text>
          </View>
        </>
      )}
    </View>
  );
}

function Choice({
  title,
  sub,
  onPress,
}: {
  title: string;
  sub: string;
  onPress: () => void;
}) {
  return (
    <Pressable style={styles.choice} onPress={onPress}>
      <Text style={styles.choiceTitle}>{title}</Text>
      <Text style={styles.choiceSub}>{sub}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 18, gap: 14, backgroundColor: "#F9FAFB" },
  header: {
    padding: 16,
    borderRadius: 18,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  title: { fontSize: 22, fontWeight: "900", color: "#111827" },
  subtitle: { marginTop: 6, fontSize: 14, fontWeight: "600", color: "#6B7280" },

  continueCard: {
    padding: 14,
    borderRadius: 18,
    backgroundColor: "rgba(0,0,0,0.04)",
    borderWidth: 1,
    borderColor: "rgba(0,0,0,0.08)",
  },
  continueTitle: { fontSize: 16, fontWeight: "900", color: "#111827" },
  continueSub: { marginTop: 4, fontSize: 13, fontWeight: "600", color: "#6B7280" },

  prompt: { marginTop: 4, fontSize: 14, fontWeight: "800", color: "#374151" },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  choice: {
    width: "48%",
    padding: 14,
    borderRadius: 18,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  choiceTitle: { fontSize: 16, fontWeight: "900", color: "#111827" },
  choiceSub: { marginTop: 4, fontSize: 13, fontWeight: "600", color: "#6B7280" },

  skip: {
    marginTop: 8,
    paddingVertical: 12,
    borderRadius: 14,
    backgroundColor: "rgba(0,0,0,0.06)",
    alignItems: "center",
  },
  skipText: { fontWeight: "800", color: "#111827" },

  helpTryRow: { flexDirection: "row", gap: 10, marginTop: 8 },
  btnPrimary: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 14,
    backgroundColor: "#111827",
    alignItems: "center",
  },
  btnPrimaryText: { color: "white", fontWeight: "900" },

  btnGhost: {
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 14,
    backgroundColor: "rgba(0,0,0,0.06)",
    alignItems: "center",
    justifyContent: "center",
  },
  btnGhostText: { color: "#111827", fontWeight: "900" },

  noteCard: {
    marginTop: 10,
    padding: 14,
    borderRadius: 18,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  noteTitle: { fontSize: 16, fontWeight: "900", color: "#111827" },
  noteText: { marginTop: 4, fontSize: 13, fontWeight: "600", color: "#6B7280" },
});
