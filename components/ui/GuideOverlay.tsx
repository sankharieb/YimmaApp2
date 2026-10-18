// components/ui/GuideOverlay.tsx
import { useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Dimensions, StyleSheet, Text, TouchableOpacity, View } from "react-native";

type GuideStep = {
  id: string;
  title: string;
  body: string;
  targetTab?: string; // e.g. "daily", "insights", "drawing"
};

const demoGuide: GuideStep[] = [
  { id: "welcome", title: "Welcome", body: "This is Yimma. Tap around and explore.", targetTab: "daily" },
  { id: "draw", title: "Draw & Calm", body: "Try a quick doodle—Yimma learns from patterns.", targetTab: "drawing" },
  { id: "insights", title: "Insights", body: "See weekly patterns and gentle recommendations.", targetTab: "insights" },
];

const { width, height } = Dimensions.get("window");

export default function GuideOverlay() {
  const router = useRouter();

  // Simple local state "tour"
  const [visible, setVisible] = useState(false);
  const [idx, setIdx] = useState(0);

  const step = useMemo(() => demoGuide[idx] ?? null, [idx]);

  const start = () => {
    setIdx(0);
    setVisible(true);
  };

  const skip = () => setVisible(false);

  const next = () => {
    if (idx >= demoGuide.length - 1) {
      setVisible(false);
      return;
    }
    setIdx((n) => n + 1);
  };

  // Optional: auto-start tour first time (comment out if you don't want this)
  useEffect(() => {
    // start();
  }, []);

  // Jump to correct tab when step changes
  useEffect(() => {
    if (!visible || !step?.targetTab) return;
    router.navigate(`/(tabs)/${step.targetTab}` as any);
  }, [visible, step, router]);

  if (!visible || !step) return null;

  return (
    <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      <View style={styles.backdrop} />

      <View style={styles.card}>
        <Text style={styles.title}>{step.title}</Text>
        <Text style={styles.body}>{step.body}</Text>

        <View style={styles.row}>
          <TouchableOpacity onPress={skip} style={[styles.btn, styles.ghost]}>
            <Text style={[styles.btnTxt, styles.ghostTxt]}>Skip</Text>
          </TouchableOpacity>

          <TouchableOpacity onPress={next} style={styles.btn}>
            <Text style={styles.btnTxt}>{idx === demoGuide.length - 1 ? "Done" : "Next"}</Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity onPress={start} style={styles.restart}>
          <Text style={styles.restartTxt}>Restart tour</Text>
        </TouchableOpacity>

        {/* Debug info if needed */}
        {/* <Text style={{ marginTop: 6, fontSize: 10, color: "#9CA3AF" }}>{width}×{height}</Text> */}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.45)",
  },
  card: {
    position: "absolute",
    left: 16,
    right: 16,
    bottom: 24,
    borderRadius: 16,
    padding: 16,
    backgroundColor: "#fff",
    shadowColor: "#000",
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 8,
  },
  title: { fontSize: 18, fontWeight: "900", color: "#111827" },
  body: { marginTop: 8, color: "#374151", lineHeight: 20 },
  row: { flexDirection: "row", justifyContent: "flex-end", gap: 10, marginTop: 16 },
  btn: { backgroundColor: "#2563eb", paddingHorizontal: 16, paddingVertical: 10, borderRadius: 10 },
  btnTxt: { color: "#fff", fontWeight: "800" },
  ghost: { backgroundColor: "transparent", borderWidth: 1, borderColor: "#2563eb" },
  ghostTxt: { color: "#2563eb" },
  restart: { alignSelf: "center", marginTop: 10 },
  restartTxt: { color: "#6b7280", textDecorationLine: "underline", fontSize: 12 },
});
