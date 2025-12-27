import { useEffect, useMemo, useRef, useState } from "react";
import { Dimensions, Modal, StyleSheet, Text, TouchableOpacity, View } from "react-native";

export type MiniStroke = { color: string; path: Array<[number, number]> };
export type MiniMovie = { frames: MiniStroke[][]; fps?: number; title?: string };

export default function AnimPlayer({
  movie,
  onClose,
}: {
  movie: MiniMovie;
  onClose: () => void;
}) {
  const fps = Math.min(60, Math.max(1, movie.fps ?? 12));
  const [frame, setFrame] = useState(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const total = Math.max(1, movie.frames?.length ?? 0);

  const { width } = Dimensions.get("window");
  const STAGE_W = Math.max(280, Math.min(720, Math.round(width * 0.9) - 40));
  const STAGE_H = Math.round(STAGE_W * 0.6);

  useEffect(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = setInterval(
      () => setFrame((f) => (f + 1) % total),
      Math.round(1000 / fps)
    );
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      timerRef.current = null;
    };
  }, [fps, total]);

  const frameData = useMemo(() => movie.frames?.[frame] ?? [], [movie.frames, frame]);

  return (
    <Modal animationType="fade" transparent visible onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Text style={styles.title}>{movie.title || "Yimma Mini-Movie"}</Text>

          <View style={[styles.stage, { width: STAGE_W, height: STAGE_H }]}>
            {frameData.map((stroke, si) => (
              <Stroke key={si} stroke={stroke} w={STAGE_W} h={STAGE_H} />
            ))}
          </View>

          <View style={styles.footer}>
            <Text style={styles.meta}>
              {String(frame + 1).padStart(2, "0")} / {String(total).padStart(2, "0")} @ {fps} fps
            </Text>

            <View style={styles.buttonsRow}>
              <TouchableOpacity onPress={() => setFrame(0)} style={[styles.btn, styles.ghost]}>
                <Text style={styles.btnTxt}>Replay</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={onClose} style={[styles.btn, styles.primary]}>
                <Text style={styles.btnTxtPrimary}>Close</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}

function Stroke({ stroke, w, h }: { stroke: MiniStroke; w: number; h: number }) {
  const segs = useMemo(() => {
    const out: Array<{
      left: number;
      top: number;
      width: number;
      angle: string;
      color: string;
    }> = [];
    for (let i = 1; i < stroke.path.length; i++) {
      const [axN, ayN] = stroke.path[i - 1];
      const [bxN, byN] = stroke.path[i];
      const ax = axN * w,
        ay = ayN * h,
        bx = bxN * w,
        by = byN * h;
      const dx = bx - ax,
        dy = by - ay;
      const len = Math.max(1, Math.hypot(dx, dy));
      const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
      out.push({ left: ax, top: ay, width: len, angle: `${angle}deg`, color: stroke.color });
    }
    return out;
  }, [stroke.path, w, h, stroke.color]);

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFillObject}>
      {segs.map((s, i) => (
        <View
          key={i}
          style={{
            position: "absolute",
            left: s.left,
            top: s.top,
            width: s.width,
            height: 4,
            backgroundColor: s.color,
            borderRadius: 2,
            transform: [{ rotateZ: s.angle }],
          }}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.55)",
    alignItems: "center",
    justifyContent: "center",
  },
  card: {
    width: "92%",
    backgroundColor: "#fff",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    padding: 12,
  },
  title: { fontWeight: "900", color: "#111827", textAlign: "center", marginBottom: 8 },
  stage: {
    alignSelf: "center",
    backgroundColor: "#F3F4F6",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    overflow: "hidden",
  },
  footer: { marginTop: 10, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  meta: { color: "#6B7280", fontWeight: "800" },
  buttonsRow: { flexDirection: "row" },
  btn: { paddingVertical: 10, paddingHorizontal: 14, borderRadius: 10, borderWidth: 1, borderColor: "#E5E7EB", marginLeft: 8 },
  ghost: { backgroundColor: "#fff" },
  primary: { backgroundColor: "#2563EB", borderColor: "#2563EB" },
  btnTxt: { fontWeight: "900", color: "#111827" },
  btnTxtPrimary: { fontWeight: "900", color: "#fff" },
});
