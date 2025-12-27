// app/(tabs)/drawing.tsx
import { emitEvent } from "@data/events";
import { useRouter } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  LayoutChangeEvent,
  PanResponder,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

type Point = { x: number; y: number };
type Stroke = { id: string; points: Point[] };
type Mode = "draw" | "animate";

export default function DrawingScreen() {
  const router = useRouter();

  const [mode, setMode] = useState<Mode>("draw");
  const [strokes, setStrokes] = useState<Stroke[]>([]);

  // ✅ we will store canvas origin (relative to screen) using onLayout
  const canvasRef = useRef<View | null>(null);
  const [canvasOffset, setCanvasOffset] = useState({ x: 0, y: 0 });

  // animation playback
  const [playing, setPlaying] = useState(false);
  const [visibleCount, setVisibleCount] = useState(0);
  const flatPoints = useMemo(() => strokes.flatMap((s) => s.points), [strokes]);

  const currentStrokeId = useRef<string | null>(null);
  const latestStrokes = useRef<Stroke[]>([]);
  useEffect(() => {
    latestStrokes.current = strokes;
  }, [strokes]);

  useEffect(() => {
    emitEvent({ type: "DRAW_OPENED", ts: Date.now() });
  }, []);

  const onCanvasLayout = (_e: LayoutChangeEvent) => {
    // measure in window so drawing isn't offset on different devices
    requestAnimationFrame(() => {
      if (!canvasRef.current) return;
      canvasRef.current.measureInWindow((x, y) => {
        setCanvasOffset({ x, y });
      });
    });
  };

  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => mode === "draw",
      onMoveShouldSetPanResponder: () => mode === "draw",

      onPanResponderGrant: (_evt, g) => {
        if (mode !== "draw") return;

        const id = String(Date.now());
        currentStrokeId.current = id;

        const p: Point = { x: g.x0 - canvasOffset.x, y: g.y0 - canvasOffset.y };
        setStrokes((prev) => [...prev, { id, points: [p] }]);
      },

      onPanResponderMove: (_evt, g) => {
        if (mode !== "draw") return;
        const id = currentStrokeId.current;
        if (!id) return;

        const p: Point = { x: g.moveX - canvasOffset.x, y: g.moveY - canvasOffset.y };

        setStrokes((prev) =>
          prev.map((s) => (s.id === id ? { ...s, points: [...s.points, p] } : s))
        );
      },

      onPanResponderRelease: () => {
        if (mode !== "draw") return;

        const id = currentStrokeId.current;
        currentStrokeId.current = null;

        const stroke = latestStrokes.current.find((s) => s.id === id);
        emitEvent({
          type: "DRAW_STROKE",
          ts: Date.now(),
          strokePoints: stroke?.points?.length ?? 0,
        });
      },

      onPanResponderTerminate: () => {
        currentStrokeId.current = null;
      },
    })
  ).current;

  const onClear = () => {
    setStrokes([]);
    setPlaying(false);
    setVisibleCount(0);
    emitEvent({ type: "DRAW_CLEAR", ts: Date.now() });
  };

  const startAnimation = async () => {
    if (!flatPoints.length) return;

    setMode("animate");
    setPlaying(true);
    setVisibleCount(0);

    emitEvent({
      type: "DRAW_ANIMATE_START",
      ts: Date.now(),
      points: flatPoints.length,
    });

    let i = 0;
    const total = flatPoints.length;

    const timer = setInterval(() => {
      i += Math.max(1, Math.round(total / 180));
      if (i >= total) {
        i = total;
        clearInterval(timer);
        setPlaying(false);
        emitEvent({ type: "DRAW_ANIMATE_DONE", ts: Date.now(), points: total });
      }
      setVisibleCount(i);
    }, 16);
  };

  const stopAnimation = () => {
    setPlaying(false);
  };

  const finishToReflection = () => {
    setPlaying(false);
    emitEvent({ type: "DRAW_FINISH_TO_REFLECTION", ts: Date.now(), strokes: strokes.length });
    router.push("/reflection?from=creative");
  };

  // Render points either full (draw mode) or partial (animate mode)
  const pointsToRender = mode === "animate" ? flatPoints.slice(0, visibleCount) : null;

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Draw & Animate</Text>

      <View style={styles.topRow}>
        <TouchableOpacity
          style={[styles.modeBtn, mode === "draw" && styles.modeBtnOn]}
          onPress={() => {
            setMode("draw");
            setPlaying(false);
          }}
          activeOpacity={0.85}
        >
          <Text style={[styles.modeTxt, mode === "draw" && styles.modeTxtOn]}>Draw</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.modeBtn, mode === "animate" && styles.modeBtnOn]}
          onPress={() => setMode("animate")}
          activeOpacity={0.85}
        >
          <Text style={[styles.modeTxt, mode === "animate" && styles.modeTxtOn]}>Animate</Text>
        </TouchableOpacity>
      </View>

      <View
        ref={(r) => (canvasRef.current = r)}
        style={styles.canvas}
        onLayout={onCanvasLayout}
        {...pan.panHandlers}
      >
        {mode === "draw" ? (
          strokes.map((stroke) => (
            <View key={stroke.id} style={styles.line}>
              {stroke.points.map((p, j) => (
                <View key={j} style={[styles.dot, { left: p.x - 4, top: p.y - 4 }]} />
              ))}
            </View>
          ))
        ) : (
          <View style={styles.line}>
            {pointsToRender?.map((p, j) => (
              <View key={j} style={[styles.dot, { left: p.x - 4, top: p.y - 4 }]} />
            ))}
          </View>
        )}
      </View>

      <View style={styles.btnRow}>
        <TouchableOpacity style={[styles.btn, styles.ghost]} onPress={onClear} activeOpacity={0.85}>
          <Text style={[styles.btnTxt, styles.ghostTxt]}>Clear</Text>
        </TouchableOpacity>

        {mode === "animate" ? (
          <TouchableOpacity
            style={[
              styles.btn,
              styles.primary,
              (!flatPoints.length || playing) && { opacity: 0.7 },
            ]}
            onPress={playing ? stopAnimation : startAnimation}
            disabled={!flatPoints.length}
            activeOpacity={0.85}
          >
            <Text style={[styles.btnTxt, { color: "#fff" }]}>
              {playing ? "Playing…" : "Play Animation"}
            </Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            style={[styles.btn, styles.primary, !flatPoints.length && { opacity: 0.6 }]}
            onPress={startAnimation}
            disabled={!flatPoints.length}
            activeOpacity={0.85}
          >
            <Text style={[styles.btnTxt, { color: "#fff" }]}>Animate</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* ✅ Finish → Reflection */}
      <View style={styles.finishWrap}>
        <TouchableOpacity style={styles.finishBtn} onPress={finishToReflection} activeOpacity={0.85}>
          <Text style={styles.finishText}>Finish → Reflection</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingTop: 24, backgroundColor: "#fff" },
  title: {
    textAlign: "center",
    fontSize: 22,
    fontWeight: "900",
    color: "#111827",
    marginBottom: 8,
  },

  topRow: { flexDirection: "row", gap: 10, paddingHorizontal: 12, marginBottom: 10 },
  modeBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "#e5e7eb",
    alignItems: "center",
  },
  modeBtnOn: { backgroundColor: "#111827", borderColor: "#111827" },
  modeTxt: { fontWeight: "900", color: "#111827" },
  modeTxtOn: { color: "#fff" },

  canvas: { flex: 1, backgroundColor: "#f3f4f6", position: "relative" },
  line: { position: "absolute" },
  dot: { position: "absolute", width: 8, height: 8, borderRadius: 4, backgroundColor: "#2563eb" },

  btnRow: { flexDirection: "row", gap: 10, padding: 12, backgroundColor: "#fff" },
  btn: { flex: 1, paddingVertical: 12, borderRadius: 12, alignItems: "center" },
  ghost: { backgroundColor: "#fff", borderWidth: 1, borderColor: "#e5e7eb" },
  ghostTxt: { color: "#111827" },
  primary: { backgroundColor: "#2563eb" },
  btnTxt: { fontWeight: "900" },

  finishWrap: { paddingHorizontal: 12, paddingBottom: 12 },
  finishBtn: {
    paddingVertical: 12,
    borderRadius: 14,
    backgroundColor: "rgba(0,0,0,0.06)",
    borderWidth: 1,
    borderColor: "rgba(0,0,0,0.12)",
    alignItems: "center",
  },
  finishText: { fontWeight: "900", color: "#111827" },
});
