// app/(tabs)/sensory.tsx
import { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from "react-native";

type Mode = "breathe" | "colors" | "rain";

export default function SensoryRoom() {
  const [mode, setMode] = useState<Mode>("breathe");
  return (
    <View style={styles.wrap}>
      <Text style={styles.title}>Sensory Room</Text>

      <View style={styles.modeRow}>
        <ModeBtn label="Breathe" active={mode === "breathe"} onPress={() => setMode("breathe")} />
        <ModeBtn label="Colors"  active={mode === "colors"}  onPress={() => setMode("colors")} />
        <ModeBtn label="Rain"    active={mode === "rain"}    onPress={() => setMode("rain")} />
      </View>

      <View style={styles.stage}>
        {mode === "breathe" && <Breathe />}
        {mode === "colors"  && <CalmColors />}
        {mode === "rain"    && <Rain />}
      </View>

      <Text style={styles.hint}>
        Tap a mode above. Designed to help calm and refocus with gentle visuals and guidance.
      </Text>
    </View>
  );
}

function ModeBtn({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={`Select ${label} mode`}
      onPress={onPress}
      style={[styles.modeBtn, active && styles.modeBtnActive]}
    >
      <Text style={[styles.modeTxt, active && styles.modeTxtActive]}>{label}</Text>
    </TouchableOpacity>
  );
}

/* ---------------- Breathe ---------------- */
function Breathe() {
  const scale = useRef(new Animated.Value(0.85)).current;
  const [phrase, setPhrase] = useState<"Inhale" | "Exhale">("Inhale");

  useEffect(() => {
    let mounted = true;
    const loop = () => {
      if (!mounted) return;
      setPhrase("Inhale");
      Animated.timing(scale, {
        toValue: 1.15,
        duration: 3500,
        easing: Easing.inOut(Easing.ease),
        useNativeDriver: true,
      }).start(() => {
        setPhrase("Exhale");
        Animated.timing(scale, {
          toValue: 0.85,
          duration: 3500,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }).start(loop);
      });
    };
    loop();
    return () => { mounted = false; scale.stopAnimation(); };
  }, [scale]);

  return (
    <View style={styles.center}>
      <Animated.View style={[styles.breatheBall, { transform: [{ scale }] }]} />
      <Text style={styles.breatheText}>{phrase}…</Text>
      <Text style={styles.breatheSub}>Breathe in 4 • hold 2 • out 4</Text>
    </View>
  );
}

/* ---------------- Calm Colors ---------------- */
function CalmColors() {
  const anim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(anim, { toValue: 1, duration: 4000, easing: Easing.inOut(Easing.ease), useNativeDriver: false }),
        Animated.timing(anim, { toValue: 0, duration: 4000, easing: Easing.inOut(Easing.ease), useNativeDriver: false }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [anim]);

  const bg  = anim.interpolate({ inputRange: [0, 1], outputRange: ["rgb(59,130,246)", "rgb(99,102,241)"] });
  const dot = anim.interpolate({ inputRange: [0, 1], outputRange: ["rgba(255,255,255,0.35)", "rgba(255,255,255,0.15)"] });

  return (
    <Animated.View style={[styles.colorsWrap, { backgroundColor: bg }]}>
      <Animated.View style={[styles.colorsDot, { backgroundColor: dot }]} />
    </Animated.View>
  );
}

/* ---------------- Rain ---------------- */
function Rain() {
  const { width, height } = useWindowDimensions();
  // Stable random x positions per mount
  const drops = useMemo(() => Array.from({ length: 18 }, () => Math.random()), []);

  return (
    <View style={{ flex: 1 }}>
      {drops.map((rnd, i) => (
        <Raindrop key={i} x={rnd * width} delay={i * 300} height={height} />
      ))}
    </View>
  );
}

function Raindrop({ x, delay, height }: { x: number; delay: number; height: number }) {
  const y = useRef(new Animated.Value(-50)).current;
  const runningRef = useRef(true);

  useEffect(() => {
    runningRef.current = true;

    const fallOnce = () => {
      if (!runningRef.current) return;
      y.setValue(-50);
      Animated.timing(y, {
        toValue: height + 50,
        duration: 3000 + Math.random() * 1500,
        easing: Easing.linear,
        useNativeDriver: true,
      }).start(() => fallOnce());
    };

    const t = setTimeout(fallOnce, delay);
    return () => {
      runningRef.current = false;
      clearTimeout(t);
      y.stopAnimation();
    };
  }, [y, delay, height]);

  return <Animated.View style={[styles.drop, { transform: [{ translateX: x }, { translateY: y }] }]} />;
}

/* ---------------- Styles ---------------- */
const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: "#fff" },
  title: { fontSize: 22, fontWeight: "800", padding: 16 },
  modeRow: { flexDirection: "row", gap: 8, paddingHorizontal: 16, marginBottom: 8 },
  modeBtn: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: "#d1d5db" },
  modeBtnActive: { backgroundColor: "#111827", borderColor: "#111827" },
  modeTxt: { color: "#111827", fontWeight: "700" },
  modeTxtActive: { color: "#fff" },

  stage: { flex: 1, margin: 16, borderRadius: 16, overflow: "hidden", backgroundColor: "#0ea5e9" },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },

  breatheBall: { width: 180, height: 180, borderRadius: 999, backgroundColor: "rgba(255,255,255,0.35)" },
  breatheText: { marginTop: 16, color: "#fff", fontSize: 24, fontWeight: "800" },
  breatheSub: { marginTop: 8, color: "rgba(255,255,255,0.9)" },

  colorsWrap: { flex: 1, alignItems: "center", justifyContent: "center" },
  colorsDot: { width: 220, height: 220, borderRadius: 999, backgroundColor: "rgba(255,255,255,0.25)" },

  drop: { position: "absolute", width: 6, height: 18, borderRadius: 3, backgroundColor: "rgba(255,255,255,0.9)" },
  hint: { textAlign: "center", color: "#6b7280", paddingBottom: 14 },
});
