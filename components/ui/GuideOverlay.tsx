// components/GuideOverlay.tsx
import { useRouter } from "expo-router";
import React, { useEffect } from "react";
import { Dimensions, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useDemoGuide } from "../guide/demoGuide";

const { width, height } = Dimensions.get("window");

export default function GuideOverlay() {
  const router = useRouter();
  const { visible, ready, step, targetTab, next, skip, start } = useDemoGuide();

  // Jump to the correct tab whenever the step changes
  useEffect(() => {
    if (!visible || !targetTab) return;
    // tabs live under /(tabs)/<name>
    router.navigate(`/(tabs)/${targetTab}`);
  }, [visible, targetTab, router]);

  if (!ready || !visible || !step) return null;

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
            <Text style={styles.btnTxt}>Next</Text>
          </TouchableOpacity>
        </View>

        {/* Safety restart if needed */}
        <TouchableOpacity onPress={start} style={styles.restart}>
          <Text style={styles.restartTxt}>Restart tour</Text>
        </TouchableOpacity>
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






