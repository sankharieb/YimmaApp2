// app/(tabs)/calm.tsx
import { emitEvent } from "@domain/events";
import { useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  Animated,
  Easing,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

type Mode = "box" | "4-7-8" | "rainbow";

export default function CalmKit() {
  const router = useRouter();

  const [mode, setMode] = useState<Mode>("box");
  const [running, setRunning] = useState(false);

  // animated values
  const breath = useRef(new Animated.Value(0)).current;
  const bg = useRef(new Animated.Value(0)).current;

  // track current breath value without __getValue()
  const breathNow = useRef(0);
  useEffect(() => {
    const id = breath.addListener(({ value }) => {
      breathNow.current = typeof value === "number" ? value : Number(value);
    });
    return () => breath.removeListener(id);
  }, [breath]);

  // log screen open
  useEffect(() => {
    emitEvent({ type: "CALM_OPENED", ts: Date.now() });
  }, []);

  // helpers
  const step = (to: number, dur: number) =>
    Animated.timing(breath, {
      toValue: to,
      duration: dur,
      easing: Easing.inOut(Easing.quad),
      useNativeDriver: false,
    });

  const runBoxBreath = () =>
    Animated.loop(
      Animated.sequence([
        step(1, 4000), // inhale
        step(1, 4000), // hold
        step(0, 4000), // exhale
        step(0, 4000), // hold
      ])
    ).start();

  const run478Breath = () =>
    Animated.loop(
      Animated.sequence([
        step(1, 4000), // inhale
        step(1, 7000), // hold
        step(0, 8000), // exhale
      ])
    ).start();

  const runRainbow = () =>
    Animated.loop(
      Animated.timing(bg, {
        toValue: 1,
        duration: 8000,
        easing: Easing.linear,
        useNativeDriver: false,
      })
    ).start();

  // start/stop animations on mode/running changes
  useEffect(() => {
    breath.stopAnimation();
    bg.stopAnimation();
    breath.setValue(0);
    bg.setValue(0);

    if (!running) return;

    if (mode === "box") runBoxBreath();
    else if (mode === "4-7-8") run478Breath();
    else runRainbow();

    return () => {
      breath.stopAnimation();
      bg.stopAnimation();
    };
  }, [mode, running, breath, bg]);

  const changeMode = (m: Mode) => {
    setMode(m);
    emitEvent({ type: "CALM_MODE_CHANGE", ts: Date.now(), mode: m });
  };

  const startSession = () => {
    setRunning(true);
    emitEvent({ type: "CALM_START", ts: Date.now(), mode });
  };

  const pauseSession = () => {
    setRunning(false);
    emitEvent({ type: "CALM_PAUSE", ts: Date.now(), mode });
  };

  const resetSession = () => {
    setRunning(false);
    breath.setValue(0);
    bg.setValue(0);
    setCue("Tap Start");
    emitEvent({ type: "CALM_RESET", ts: Date.now(), mode });
  };

  // UI bindings
  const circleSize = breath.interpolate({
    inputRange: [0, 1],
    outputRange: [120, 240],
  });
  const circleOpacity = breath.interpolate({
    inputRange: [0, 1],
    outputRange: [0.6, 1],
  });
  const background = bg.interpolate({
    inputRange: [0, 1],
    outputRange: ["rgb(59,130,246)", "rgb(236,72,153)"],
  });

  // cue text without __getValue()
  const [cue, setCue] = useState("Tap Start");
  useEffect(() => {
    if (!running || mode === "rainbow") {
      setCue(mode === "rainbow" ? "Watch the colors. Breathe slowly." : "Tap Start");
      return;
    }
    const id = setInterval(() => {
      const v = breathNow.current;
      if (v < 0.02) setCue(mode === "box" ? "Hold" : "Exhale…");
      else if (v > 0.98) setCue(mode === "box" ? "Hold" : "Hold…");
      else setCue("Inhale…");
    }, 300);
    return () => clearInterval(id);
  }, [running, mode]);

  const finishToReflection = () => {
    setRunning(false);
    emitEvent({ type: "CALM_FINISH_TO_REFLECTION", ts: Date.now(), mode });
    router.push("/reflection?from=calm");
  };

  return (
    <View style={[styles.container, mode === "rainbow" && { backgroundColor: undefined }]}>
      {mode === "rainbow" && (
        <Animated.View
          style={[StyleSheet.absoluteFill, { backgroundColor: background }]}
        />
      )}

      <Text style={styles.title}>Calm Kit</Text>
      <Text style={styles.sub}>
        {mode === "box" && "Box Breathing • 4-4-4-4"}
        {mode === "4-7-8" && "4–7–8 Breathing"}
        {mode === "rainbow" && "Soothing Colors"}
      </Text>

      <View style={{ height: 24 }} />

      {mode !== "rainbow" && (
        <Animated.View
          style={[
            styles.circle,
            { width: circleSize, height: circleSize, opacity: circleOpacity },
          ]}
        />
      )}

      <View style={{ height: 16 }} />
      <Text style={styles.cue}>{cue}</Text>

      <View style={{ height: 24 }} />

      <View style={styles.row}>
        <ModeBtn label="Box" onPress={() => changeMode("box")} active={mode === "box"} />
        <ModeBtn label="4–7–8" onPress={() => changeMode("4-7-8")} active={mode === "4-7-8"} />
        <ModeBtn label="Rainbow" onPress={() => changeMode("rainbow")} active={mode === "rainbow"} />
      </View>

      <View style={{ height: 12 }} />

      <View style={styles.row}>
        {!running ? (
          <PrimaryBtn label="Start" onPress={startSession} />
        ) : (
          <PrimaryBtn label="Pause" onPress={pauseSession} />
        )}
        <SecondaryBtn label="Reset" onPress={resetSession} />
      </View>

      {/* ? Finish ? Reflection (always visible, safe exit) */}
      <TouchableOpacity
        style={styles.finishBtn}
        onPress={finishToReflection}
        activeOpacity={0.85}
      >
        <Text style={styles.finishText}>Finish ? Reflection</Text>
      </TouchableOpacity>

      <Text style={styles.note}>
        Tip: Try for 3 minutes. If you feel calmer, Yimma will remember and suggest Calm Kit next time.
      </Text>
    </View>
  );
}

/* ---------- UI bits ---------- */
function ModeBtn({ label, onPress, active }: { label: string; onPress: () => void; active: boolean }) {
  return (
    <TouchableOpacity onPress={onPress} style={[styles.pill, active && styles.pillActive]} activeOpacity={0.85}>
      <Text style={[styles.pillTxt, active && styles.pillTxtActive]}>{label}</Text>
    </TouchableOpacity>
  );
}

function PrimaryBtn({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <TouchableOpacity onPress={onPress} style={[styles.btn, { backgroundColor: "#2563eb" }]} activeOpacity={0.85}>
      <Text style={[styles.btnTxt, { color: "#fff" }]}>{label}</Text>
    </TouchableOpacity>
  );
}

function SecondaryBtn({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      style={[styles.btn, { backgroundColor: "#fff", borderWidth: 1, borderColor: "#e5e7eb" }]}
      activeOpacity={0.85}
    >
      <Text style={[styles.btnTxt, { color: "#111827" }]}>{label}</Text>
    </TouchableOpacity>
  );
}

/* ---------- styles ---------- */
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#ffffff",
    alignItems: "center",
    paddingTop: 24,
    paddingHorizontal: 16,
  },
  title: { fontSize: 24, fontWeight: "900", color: "#111827" },
  sub: { color: "#6b7280", marginTop: 4, fontWeight: "700" },
  circle: {
    borderRadius: 9999,
    backgroundColor: "#93c5fd",
    borderWidth: 2,
    borderColor: "#1d4ed8",
  },
  cue: { fontSize: 18, fontWeight: "900", color: "#111827" },
  row: { flexDirection: "row", gap: 10 },

  pill: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: "#F3F4F6",
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  pillActive: { backgroundColor: "#111827", borderColor: "#111827" },
  pillTxt: { fontWeight: "800", color: "#111827" },
  pillTxtActive: { color: "#fff" },

  btn: { paddingVertical: 12, paddingHorizontal: 16, borderRadius: 12 },
  btnTxt: { fontWeight: "900", fontSize: 16 },

  finishBtn: {
    marginTop: 14,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 14,
    backgroundColor: "rgba(0,0,0,0.06)",
    borderWidth: 1,
    borderColor: "rgba(0,0,0,0.12)",
  },
  finishText: { fontWeight: "900", color: "#111827" },

  note: { color: "#6b7280", marginTop: 16, textAlign: "center" },
});
