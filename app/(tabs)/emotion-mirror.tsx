// app/(tabs)/emotion-mirror.tsx
import AsyncStorage from "@react-native-async-storage/async-storage";
import { CameraView, useCameraPermissions } from "expo-camera";
import { useRouter } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { logAIEvent } from "../../ai/telemetry";

const KEY = "yimma.emotion.last.v1";

type Path = "calm" | "active" | "creative";
type Mode = "help" | "try";

type Last = {
  path: Path;
  mode: Mode;
  feeling: string;
  at: number;
} | null;

function safeParse(v: string | null): Last {
  if (!v) return null;
  try {
    const obj = JSON.parse(v);
    if (!obj?.path || !obj?.mode || !obj?.feeling) return null;
    if (obj.path !== "calm" && obj.path !== "active" && obj.path !== "creative") return null;
    if (obj.mode !== "help" && obj.mode !== "try") return null;
    return {
      path: obj.path,
      mode: obj.mode,
      feeling: String(obj.feeling),
      at: Number(obj.at ?? Date.now()),
    };
  } catch {
    return null;
  }
}

function labelPath(p: Path) {
  if (p === "calm") return "Calm";
  if (p === "active") return "Active";
  return "Creative";
}

const FEELINGS: { label: string; tags: Path[] }[] = [
  { label: "Happy", tags: ["calm", "active", "creative"] },
  { label: "Excited", tags: ["active", "creative"] },
  { label: "Proud", tags: ["calm", "active", "creative"] },

  { label: "Worried", tags: ["calm"] },
  { label: "Sad", tags: ["calm"] },
  { label: "Tired", tags: ["calm"] },

  { label: "Angry", tags: ["active"] },
  { label: "Frustrated", tags: ["active"] },
  { label: "Too much!", tags: ["active"] },

  { label: "Curious", tags: ["creative"] },
  { label: "Silly", tags: ["creative"] },
  { label: "Stuck", tags: ["creative"] },
];

export default function EmotionMirrorScreen() {
  const router = useRouter();

  const [permission, requestPermission] = useCameraPermissions();
  const [mirrorOn, setMirrorOn] = useState(false);

  const [path, setPath] = useState<Path>("calm");
  const [mode, setMode] = useState<Mode>("help");
  const [feeling, setFeeling] = useState<string>("");

  const [last, setLast] = useState<Last>(null);

  // ✅ prevent log spam
  const sessionIdRef = useRef(`emo_${Date.now()}_${Math.random().toString(16).slice(2)}`);
  const lastLoggedRef = useRef<{ path?: Path; mode?: Mode; feeling?: string; mirrorOn?: boolean }>({});

  const safeLog = async (event: string, source: string, payload: any) => {
    try {
      await logAIEvent(event, source, payload);
    } catch {
      // never block the kid UX
    }
  };

  useEffect(() => {
    (async () => {
      const v = await AsyncStorage.getItem(KEY);
      const parsed = safeParse(v);
      setLast(parsed);

      if (parsed) {
        setPath(parsed.path);
        setMode(parsed.mode);
        setFeeling(parsed.feeling);
      }

      // ✅ session start
      safeLog("emotion_screen_open", "emotion-mirror.open", {
        sessionId: sessionIdRef.current,
        hadHistory: Boolean(parsed),
      });
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filteredFeelings = useMemo(() => {
    return FEELINGS.filter((f) => f.tags.includes(path)).map((f) => f.label);
  }, [path]);

  const canContinue = Boolean(feeling);

  const onSelectPath = async (p: Path) => {
    setPath(p);
    if (lastLoggedRef.current.path !== p) {
      lastLoggedRef.current.path = p;
      await safeLog("emotion_path", "emotion-mirror.selectPath", {
        sessionId: sessionIdRef.current,
        path: p,
      });
    }
  };

  const onSelectMode = async (m: Mode) => {
    setMode(m);
    if (lastLoggedRef.current.mode !== m) {
      lastLoggedRef.current.mode = m;
      await safeLog("emotion_mode", "emotion-mirror.selectMode", {
        sessionId: sessionIdRef.current,
        mode: m,
      });
    }
  };

  const onSelectFeeling = async (f: string) => {
    setFeeling(f);
    if (lastLoggedRef.current.feeling !== f) {
      lastLoggedRef.current.feeling = f;
      await safeLog("emotion_feeling", "emotion-mirror.selectFeeling", {
        sessionId: sessionIdRef.current,
        path,
        mode,
        feeling: f,
      });
    }
  };

  const toggleMirror = async () => {
    const next = !mirrorOn;
    setMirrorOn(next);

    if (lastLoggedRef.current.mirrorOn !== next) {
      lastLoggedRef.current.mirrorOn = next;
      await safeLog("mirror_toggle", "emotion-mirror.toggleMirror", {
        sessionId: sessionIdRef.current,
        mirrorOn: next,
        permissionGranted: Boolean(permission?.granted),
      });
    }
  };

  const save = async () => {
    if (!feeling) return;
    const payload = { path, mode, feeling, at: Date.now() };
    await AsyncStorage.setItem(KEY, JSON.stringify(payload));
    setLast(payload);

    await safeLog("emotion_selected", "emotion-mirror.save", {
      sessionId: sessionIdRef.current,
      path,
      mode,
      feeling,
    });
  };

  const continueToNext = async () => {
    await save();

    await safeLog("emotion_continue", "emotion-mirror.continue", {
      sessionId: sessionIdRef.current,
      path,
      mode,
      feeling,
      next: "/regulation",
    });

    router.push("/regulation");
  };

  const lastLabel = last
    ? `${labelPath(last.path)} • ${last.mode === "help" ? "Help" : "Try"} • ${last.feeling}`
    : null;

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>Emotion Mirror</Text>
      <Text style={styles.sub}>
        This is a mirror — a safe way to tell Yimma how you feel.{"\n"}
        Yimma won’t guess. You choose.
      </Text>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>I’m here with you.</Text>
        <Text style={styles.cardSub}>We can start whenever you want.</Text>

        <View style={{ marginTop: 12 }}>
          <Text style={styles.smallLabel}>Mirror (optional)</Text>

          {!permission?.granted ? (
            <Pressable
              style={[styles.btn, styles.btnGhost]}
              onPress={async () => {
                await safeLog("mirror_permission_request", "emotion-mirror.permission", {
                  sessionId: sessionIdRef.current,
                });
                await requestPermission();
              }}
            >
              <Text style={[styles.btnText, styles.btnGhostText]}>Enable Mirror</Text>
            </Pressable>
          ) : (
            <Pressable style={[styles.btn, styles.btnGhost]} onPress={toggleMirror}>
              <Text style={[styles.btnText, styles.btnGhostText]}>
                {mirrorOn ? "Turn Mirror Off" : "Turn Mirror On"}
              </Text>
            </Pressable>
          )}

          {permission?.granted && mirrorOn ? (
            <View style={styles.cameraWrap}>
              <CameraView style={styles.camera} facing="front" />
            </View>
          ) : (
            <View style={styles.cameraPlaceholder}>
              <Text style={styles.placeholderText}>
                {permission?.granted ? "Mirror is off." : "Camera permission not granted."}
              </Text>
            </View>
          )}
        </View>

        <Text style={styles.prompt}>Want something calm, something active, or something creative?</Text>
        <View style={styles.chipsRow}>
          <Chip label="Calm" active={path === "calm"} onPress={() => onSelectPath("calm")} />
          <Chip label="Active" active={path === "active"} onPress={() => onSelectPath("active")} />
          <Chip label="Creative" active={path === "creative"} onPress={() => onSelectPath("creative")} />
        </View>

        <Text style={styles.prompt}>Do you want help, or do you want to try?</Text>
        <View style={styles.chipsRow}>
          <Chip label="Help" active={mode === "help"} onPress={() => onSelectMode("help")} />
          <Chip label="Try" active={mode === "try"} onPress={() => onSelectMode("try")} />
        </View>

        <Text style={styles.prompt}>Which feeling fits best right now?</Text>
        <View style={styles.feelingsWrap}>
          {filteredFeelings.map((f) => (
            <Chip key={f} label={f} active={feeling === f} onPress={() => onSelectFeeling(f)} big />
          ))}
        </View>

        {lastLabel ? <Text style={styles.lastText}>Last time: {lastLabel}</Text> : null}

        <View style={{ marginTop: 12, gap: 10 }}>
          <Pressable style={[styles.btn, styles.btnGhost]} onPress={save} disabled={!canContinue}>
            <Text style={[styles.btnText, styles.btnGhostText, !canContinue && { opacity: 0.4 }]}>Save</Text>
          </Pressable>

          <Pressable
            style={[styles.btn, styles.btnPrimary, !canContinue && styles.btnDisabled]}
            onPress={continueToNext}
            disabled={!canContinue}
          >
            <Text style={styles.btnText}>Continue</Text>
          </Pressable>
        </View>

        <Text style={styles.note}>We can do this together. You’re in control.</Text>
      </View>

      <Pressable
        style={[styles.btn, styles.btnGhost, { marginTop: 12 }]}
        onPress={async () => {
          await safeLog("emotion_back", "emotion-mirror.back", {
            sessionId: sessionIdRef.current,
            path,
            mode,
            feeling: feeling || null,
          });
          router.back();
        }}
      >
        <Text style={[styles.btnText, styles.btnGhostText]}>Back</Text>
      </Pressable>

      <View style={{ height: 30 }} />
    </ScrollView>
  );
}

function Chip({
  label,
  active,
  onPress,
  big,
}: {
  label: string;
  active?: boolean;
  onPress: () => void;
  big?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={[styles.chip, big && styles.chipBig, active ? styles.chipOn : undefined]}
      accessibilityRole="button"
    >
      <Text style={[styles.chipText, active ? styles.chipTextOn : undefined]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, backgroundColor: "#F9FAFB" },
  title: { fontSize: 24, fontWeight: "900", color: "#111827" },
  sub: { marginTop: 6, fontSize: 14, fontWeight: "600", color: "#6B7280", lineHeight: 20 },

  card: {
    marginTop: 12,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 18,
    padding: 14,
  },
  cardTitle: { fontSize: 18, fontWeight: "900", color: "#111827" },
  cardSub: { marginTop: 4, fontWeight: "600", color: "#6B7280" },

  smallLabel: { fontSize: 12, fontWeight: "800", color: "#374151", marginBottom: 6 },

  cameraWrap: {
    marginTop: 10,
    borderRadius: 16,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    height: 220,
    backgroundColor: "#111827",
  },
  camera: { flex: 1 },
  cameraPlaceholder: {
    marginTop: 10,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    height: 90,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F9FAFB",
  },
  placeholderText: { fontWeight: "700", color: "#6B7280" },

  prompt: { marginTop: 14, fontWeight: "900", color: "#111827" },
  chipsRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10 },
  feelingsWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10 },

  chip: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: "rgba(0,0,0,0.06)",
    borderWidth: 1,
    borderColor: "transparent",
  },
  chipBig: { paddingVertical: 10, paddingHorizontal: 14 },
  chipOn: { backgroundColor: "#DBEAFE", borderColor: "#93C5FD" },
  chipText: { fontWeight: "800", color: "#111827" },
  chipTextOn: { color: "#1E3A8A" },

  lastText: { marginTop: 12, fontWeight: "700", color: "#6B7280" },

  btn: { paddingVertical: 12, paddingHorizontal: 14, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  btnPrimary: { backgroundColor: "black" },
  btnGhost: { backgroundColor: "rgba(0,0,0,0.06)" },
  btnDisabled: { opacity: 0.4 },
  btnText: { fontWeight: "900", color: "white" },
  btnGhostText: { color: "black" },

  note: { marginTop: 12, textAlign: "center", fontSize: 12, fontWeight: "700", color: "#6B7280" },
});
