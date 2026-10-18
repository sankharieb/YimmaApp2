// app/(tabs)/lifeskills.tsx
// ✅ FULL FILE — LifeSkills Hub using MissionPlayer
// ✅ FIX: MissionStatus typing is now stable
// ✅ FIX: removed stray top-level JSX test line
// ✅ Daily Missions: plays inline (no navigation)
// ✅ Quick Mission: keeps /story/preview route intact
// ✅ Completion-safe: marks DONE only when MissionPlayer reports "complete".
// ✅ No lottie. No AnimPlayer. No mismatched MissionScript types.

import { useFocusEffect, useRoute } from "@react-navigation/native";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Alert,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

import { getWeeklyReps, loadSkills } from "../../ai/recommender";
import { buildMissionScriptServerFirst, type KidProfile, type MissionMode } from "../../ai/storygen";
import { getPreferredKidIdentity } from "../../domain/childProfileSpine";
import MissionPlayer, { type CloseReason } from "../../components/ui/MissionPlayer";

// ---- Local types ----
type Skill = { id: string; name: string; area?: string };

type MissionStatus = "todo" | "active" | "done";

type DailyMission = {
  id: string;
  text: string;
  mode: MissionMode;
  status: MissionStatus;
  createdAt: number;
  startedAt?: number;
  completedAt?: number;
};

// ✅ MissionPlayer-friendly script shape
type PlayerStep = {
  id?: string;
  caption?: string;
  say?: string;
  durationSec?: number;
  animationId?: string;
  durationMs?: number;
  motion?: string;
  props?: string[];
};

type PlayerScript = {
  title?: string;
  mode?: string;
  musicTrackId?: string;
  steps?: PlayerStep[];
  autoSpeak?: boolean;
  from?: "server" | "fallback" | string;
  why?: string;
  impact?: string;
  identity?: string;
  caregiverTip?: string;
};

const STORAGE_KEY = "yimma.dailyMissions.v1";
const MAX_MISSIONS_PER_DAY = 26;

// --- Safe storage helper (won’t crash if AsyncStorage isn’t installed) ---
const memoryStore: Record<string, string> = {};

async function storageGetItem(key: string): Promise<string | null> {
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const AsyncStorage = require("@react-native-async-storage/async-storage").default;
    return await AsyncStorage.getItem(key);
  } catch {
    return memoryStore[key] ?? null;
  }
}

async function storageSetItem(key: string, value: string): Promise<void> {
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const AsyncStorage = require("@react-native-async-storage/async-storage").default;
    await AsyncStorage.setItem(key, value);
  } catch {
    memoryStore[key] = value;
  }
}

function uid(prefix = "m") {
  return `${prefix}_${Math.random().toString(16).slice(2)}_${Date.now().toString(16)}`;
}

function todayKey() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function normalizeMode(raw?: string): MissionMode {
  const m = (raw || "").toLowerCase().trim();
  if (
    m === "routine" ||
    m === "selfcare" ||
    m === "calm" ||
    m === "help" ||
    m === "move" ||
    m === "objects"
  ) {
    return m;
  }
  return "routine";
}

function normalizeMissionStatus(raw: unknown): MissionStatus {
  const s = String(raw || "").toLowerCase().trim();
  if (s === "active") return "active";
  if (s === "done") return "done";
  return "todo";
}

function normalizeDailyMission(raw: any): DailyMission | null {
  if (!raw || typeof raw !== "object") return null;

  const id = String(raw.id || "").trim();
  const text = String(raw.text || "").trim();
  if (!id || !text) return null;

  return {
    id,
    text,
    mode: normalizeMode(raw.mode),
    status: normalizeMissionStatus(raw.status),
    createdAt: Number(raw.createdAt || Date.now()),
    startedAt: typeof raw.startedAt === "number" ? raw.startedAt : undefined,
    completedAt: typeof raw.completedAt === "number" ? raw.completedAt : undefined,
  };
}

function modeLabel(m: MissionMode) {
  switch (m) {
    case "routine":
      return "Routine";
    case "selfcare":
      return "Self-care";
    case "calm":
      return "Calm";
    case "help":
      return "Help";
    case "move":
      return "Move";
    case "objects":
      return "Objects";
    default:
      return "Routine";
  }
}

function statusLabel(s: MissionStatus) {
  if (s === "done") return "Done";
  if (s === "active") return "Active";
  return "To do";
}

function badgeForStatus(s: MissionStatus) {
  if (s === "done") return "✅";
  if (s === "active") return "▶️";
  return "🟦";
}

export default function LifeSkillsScreen() {
  const router = useRouter();
  const route = useRoute() as any;

  const focusId: string | undefined =
    (route?.params && (route.params.focus as string)) ||
    (route?.params && (route.params?.params?.focus as string)) ||
    undefined;

  // ---- Skills ----
  const [skills, setSkills] = useState<Skill[]>([]);
  const [weeklyReps, setWeeklyReps] = useState<Record<string, number>>({});
  const [refreshing, setRefreshing] = useState(false);
  const [whyOpen, setWhyOpen] = useState(false);

  // ---- Quick Mission ----
  const [missionText, setMissionText] = useState("");
  const [missionMode, setMissionMode] = useState<MissionMode>("routine");

  // ---- Daily Missions ----
  const [dailyMissions, setDailyMissions] = useState<DailyMission[]>([]);
  const [dailyTaskText, setDailyTaskText] = useState("");
  const [dailyTaskMode, setDailyTaskMode] = useState<MissionMode>("routine");
  const [editOpen, setEditOpen] = useState(false);
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);

  // ---- Inline Mission Player ----
  const [playerScript, setPlayerScript] = useState<PlayerScript | null>(null);
  const [playerMissionId, setPlayerMissionId] = useState<string | null>(null);
  const [kidIdentity, setKidIdentity] = useState<KidProfile>({ name: "Kid", age: 6 });

  const rowRefs = useRef<Record<string, any>>({});
  const scrollRef = useRef<ScrollView | null>(null);
  const [flashId, setFlashId] = useState<string | null>(null);

  const loadAll = async () => {
    const loadedSkills = await loadSkills();
    const reps = (await getWeeklyReps()) || {};
    setSkills((loadedSkills as Skill[]) ?? []);
    setWeeklyReps(reps);
  };

  const loadDailyMissions = useCallback(async () => {
    const raw = await storageGetItem(STORAGE_KEY);
    const key = todayKey();

    if (!raw) {
      setDailyMissions([]);
      return;
    }

    try {
      const parsed = JSON.parse(raw) as {
        version: number;
        byDay: Record<string, any[]>;
      };

      const todayRaw = parsed?.byDay?.[key] ?? [];
      const today = Array.isArray(todayRaw)
        ? todayRaw.map(normalizeDailyMission).filter(Boolean) as DailyMission[]
        : [];

      setDailyMissions(today);
    } catch {
      setDailyMissions([]);
    }
  }, []);

  const saveDailyMissions = useCallback(async (next: DailyMission[]) => {
    const raw = await storageGetItem(STORAGE_KEY);
    const key = todayKey();

    let parsed: { version: number; byDay: Record<string, DailyMission[]> } = {
      version: 1,
      byDay: {},
    };

    try {
      if (raw) parsed = JSON.parse(raw);
    } catch {}

    parsed.byDay = parsed.byDay || {};
    parsed.byDay[key] = next;

    try {
      const keys = Object.keys(parsed.byDay).sort();
      if (keys.length > 14) {
        const toDrop = keys.slice(0, keys.length - 14);
        for (const k of toDrop) delete parsed.byDay[k];
      }
    } catch {}

    await storageSetItem(STORAGE_KEY, JSON.stringify(parsed));
  }, []);

  useEffect(() => {
    (async () => {
      try {
        await Promise.all([loadAll(), loadDailyMissions()]);
      } catch {
        // keep UI resilient
      }
    })();
  }, [loadDailyMissions]);

  useFocusEffect(
    useCallback(() => {
      (async () => {
        try {
          await Promise.all([loadAll(), loadDailyMissions()]);
        } catch {}
      })();
    }, [loadDailyMissions])
  );

  useFocusEffect(
    useCallback(() => {
      let alive = true;

      (async () => {
        try {
          const preferredKid = await getPreferredKidIdentity();
          if (alive) setKidIdentity(preferredKid);
        } catch {
          if (alive) setKidIdentity({ name: "Kid", age: 6 });
        }
      })();

      return () => {
        alive = false;
      };
    }, [])
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await Promise.all([loadAll(), loadDailyMissions()]);
    } finally {
      setRefreshing(false);
    }
  }, [loadDailyMissions]);

  const recommended = useMemo(() => {
    if (!skills.length) return null;
    return [...skills].sort((a, b) => (weeklyReps[a.id] ?? 0) - (weeklyReps[b.id] ?? 0))[0];
  }, [skills, weeklyReps]);

  const totalReps = useMemo(
    () => Object.values(weeklyReps).reduce((s, n) => s + (typeof n === "number" ? n : 0), 0),
    [weeklyReps]
  );

  useEffect(() => {
    if (!focusId) return;

    const t = setTimeout(() => {
      rowRefs.current[focusId]?.measure?.((_x: any, _y: any, _w: any, _h: any, _px: any, py: any) => {
        scrollRef.current?.scrollTo({ y: Math.max(0, (py ?? 0) - 80), animated: true });
      });

      AccessibilityInfo.announceForAccessibility?.("Focused skill");
      setFlashId(focusId);
      setTimeout(() => setFlashId(null), 2500);
    }, 250);

    return () => clearTimeout(t);
  }, [focusId, skills.length]);

  const whyText = recommended
    ? `We suggest ${recommended.name} because it has the fewest reps this week (${weeklyReps[recommended.id] ?? 0}).`
    : "Suggestions appear once you add skills.";

  // =========================================================
  // Quick Mission
  // =========================================================
  const missionPlaceholder = "Type a caregiver task… e.g., “Brush teeth”, “Wash hands”, “Get dressed”";

  const startQuickMission = () => {
    const text = missionText.trim();
    if (!text) return;

    router.push({
      pathname: "/story/preview",
      params: {
        task: text,
        mode: missionMode,
        source: "lifeskills.quick",
      },
    } as any);

    setMissionText("");
  };

  // =========================================================
  // Daily Missions
  // =========================================================
  const dailyPlaceholder = "Add today’s task… (A→Z list)";
  const canAddMore = dailyMissions.length < MAX_MISSIONS_PER_DAY;

  const dailyStats = useMemo(() => {
    const total = dailyMissions.length;
    const done = dailyMissions.filter((m) => m.status === "done").length;
    const active = dailyMissions.filter((m) => m.status === "active").length;
    const todo = dailyMissions.filter((m) => m.status === "todo").length;
    return { total, done, active, todo };
  }, [dailyMissions]);

  const nextUp = useMemo(() => {
    const active = dailyMissions.find((m) => m.status === "active");
    if (active) return active;
    const todo = dailyMissions.find((m) => m.status === "todo");
    return todo ?? null;
  }, [dailyMissions]);

  const addDailyTask = async () => {
    const text = dailyTaskText.trim();
    if (!text) return;
    if (!canAddMore) return;

    const next: DailyMission[] = [
      ...dailyMissions,
      {
        id: uid("day"),
        text,
        mode: dailyTaskMode,
        status: dailyMissions.length === 0 ? "active" : "todo",
        createdAt: Date.now(),
      },
    ];

    setDailyMissions(next);
    await saveDailyMissions(next);

    setDailyTaskText("");
    AccessibilityInfo.announceForAccessibility?.("Task added");
  };

  const setStatus = async (id: string, status: MissionStatus) => {
    const next: DailyMission[] = dailyMissions.map((m) => {
      if (m.id !== id) return m;

      const now = Date.now();
      const nextObj: DailyMission = {
        ...m,
        status,
      };

      if (status === "active" && !m.startedAt) nextObj.startedAt = now;
      if (status === "done" && !m.completedAt) nextObj.completedAt = now;

      return nextObj;
    });

    const activeId = next.find((m) => m.status === "active")?.id;

    const normalized: DailyMission[] = activeId
      ? next.map((m): DailyMission => {
          if (m.id === activeId) return m;
          if (m.status === "done") return m;
          return { ...m, status: "todo" };
        })
      : next;

    setDailyMissions(normalized);
    await saveDailyMissions(normalized);
  };

  const removeDaily = async (id: string) => {
    const next = dailyMissions.filter((m) => m.id !== id);

    const hasActive = next.some((m) => m.status === "active");
    const normalized: DailyMission[] = hasActive
      ? next
      : next.map((m, idx): DailyMission =>
          idx === 0 && m.status !== "done" ? { ...m, status: "active" } : m
        );

    setDailyMissions(normalized);
    await saveDailyMissions(normalized);
  };

  const moveDaily = async (id: string, dir: "up" | "down") => {
    const idx = dailyMissions.findIndex((m) => m.id === id);
    if (idx < 0) return;

    const swapWith = dir === "up" ? idx - 1 : idx + 1;
    if (swapWith < 0 || swapWith >= dailyMissions.length) return;

    const next = [...dailyMissions];
    const tmp = next[idx];
    next[idx] = next[swapWith];
    next[swapWith] = tmp;

    setDailyMissions(next);
    await saveDailyMissions(next);
  };

  const clearToday = async () => {
    setClearConfirmOpen(false);
    setDailyMissions([]);
    await saveDailyMissions([]);
  };

  const playMissionInline = async (m: DailyMission) => {
    try {
      await setStatus(m.id, "active");

      const script = await buildMissionScriptServerFirst(
        m.text,
        normalizeMode(m.mode),
        kidIdentity
      );

      if (!script || !Array.isArray((script as any).steps) || (script as any).steps.length < 3) {
        throw new Error("Mission script came back empty. Try a clearer task like “Brush teeth” or “Wash hands”.");
      }

      setPlayerMissionId(m.id);
      setPlayerScript(script as unknown as PlayerScript);
    } catch (e: any) {
      Alert.alert("Mission Error", e?.message ? String(e.message) : "Unknown error building mission");
    }
  };

  const startNextInline = async () => {
    if (!nextUp) return;
    await playMissionInline(nextUp);
  };

  const onPlayerClose = async (reason: CloseReason = "dismiss") => {
    const id = playerMissionId;

    setPlayerScript(null);
    setPlayerMissionId(null);

    if (!id) return;

    try {
      if (reason === "complete") {
        await setStatus(id, "done");
        AccessibilityInfo.announceForAccessibility?.("Mission complete");
      } else {
        await setStatus(id, "active");
        AccessibilityInfo.announceForAccessibility?.("Mission paused");
      }
    } catch {}
  };

  return (
    <>
      <ScrollView
        ref={(r) => {
          scrollRef.current = r;
        }}
        contentContainerStyle={styles.container}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        <Text style={styles.title}>Life Skills Coach</Text>
        <Text style={styles.sub}>Yimma turns tasks into small wins — and tracks progress.</Text>

        <View style={styles.todayCard}>
          <View style={styles.todayHeader}>
            <View style={{ flex: 1 }}>
              <Text style={styles.todayTitle}>Today’s Missions (A→Z)</Text>
              <Text style={styles.todaySub}>Kid goes one-by-one. Caregiver can manage the list.</Text>
            </View>

            <TouchableOpacity onPress={() => setEditOpen(true)} style={styles.editBtn}>
              <Text style={styles.editBtnTxt}>Caregiver</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.todayStatsRow}>
            <View style={styles.statPill}>
              <Text style={styles.statPillTxt}>Total: {dailyStats.total}</Text>
            </View>
            <View style={styles.statPill}>
              <Text style={styles.statPillTxt}>Done: {dailyStats.done}</Text>
            </View>
            <View style={styles.statPill}>
              <Text style={styles.statPillTxt}>Next: {nextUp ? "Ready" : "—"}</Text>
            </View>
          </View>

          <View style={styles.addRow}>
            <TextInput
              value={dailyTaskText}
              onChangeText={setDailyTaskText}
              placeholder={dailyPlaceholder}
              placeholderTextColor="#9ca3af"
              style={styles.addInput}
              returnKeyType="done"
              onSubmitEditing={addDailyTask}
              editable={canAddMore}
            />

            <TouchableOpacity
              onPress={addDailyTask}
              style={[styles.addBtn, (!dailyTaskText.trim() || !canAddMore) && { opacity: 0.45 }]}
              disabled={!dailyTaskText.trim() || !canAddMore}
            >
              <Text style={styles.addBtnTxt}>Add</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.modeRow}>
            {(
              [
                ["routine", "Routine"],
                ["selfcare", "Self-care"],
                ["calm", "Calm"],
                ["help", "Help"],
                ["move", "Move"],
                ["objects", "Objects"],
              ] as Array<[MissionMode, string]>
            ).map(([key, label]) => {
              const active = dailyTaskMode === key;
              return (
                <TouchableOpacity
                  key={key}
                  onPress={() => setDailyTaskMode(key)}
                  style={[styles.modeChip, active && styles.modeChipActive]}
                >
                  <Text style={[styles.modeChipTxt, active && styles.modeChipTxtActive]}>{label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {!canAddMore ? <Text style={styles.limitTxt}>You reached A→Z (26 tasks). Nice work. ✅</Text> : null}

          <View style={styles.divider} />

          <TouchableOpacity
            style={[styles.primaryBtn, !nextUp && { opacity: 0.45 }]}
            onPress={startNextInline}
            disabled={!nextUp}
            activeOpacity={0.85}
          >
            <Text style={styles.primaryText}>{nextUp ? "Start Next Mission" : "No missions yet"}</Text>
          </TouchableOpacity>

          {dailyMissions.length ? (
            <View style={{ marginTop: 10, gap: 10 }}>
              {dailyMissions.map((m, idx) => (
                <TouchableOpacity
                  key={m.id}
                  style={[
                    styles.missionRow,
                    m.status === "active" && styles.missionRowActive,
                    m.status === "done" && styles.missionRowDone,
                  ]}
                  onPress={() => playMissionInline(m)}
                  activeOpacity={0.85}
                >
                  <View style={{ width: 42, alignItems: "center" }}>
                    <Text style={styles.missionLetter}>{String.fromCharCode(65 + idx)}</Text>
                    <Text style={styles.missionBadge}>{badgeForStatus(m.status)}</Text>
                  </View>

                  <View style={{ flex: 1 }}>
                    <Text style={styles.missionText}>{m.text}</Text>
                    <Text style={styles.missionMeta}>
                      {statusLabel(m.status)} · {modeLabel(m.mode)}
                    </Text>
                  </View>

                  <View style={{ alignItems: "flex-end", gap: 6 }}>
                    {m.status !== "done" ? (
                      <TouchableOpacity
                        onPress={() => setStatus(m.id, "done")}
                        style={styles.smallBtn}
                        activeOpacity={0.85}
                      >
                        <Text style={styles.smallBtnTxt}>Done</Text>
                      </TouchableOpacity>
                    ) : (
                      <TouchableOpacity
                        onPress={() => setStatus(m.id, "todo")}
                        style={[styles.smallBtn, styles.smallBtnGhost]}
                        activeOpacity={0.85}
                      >
                        <Text style={[styles.smallBtnTxt, styles.smallBtnTxtGhost]}>Undo</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </TouchableOpacity>
              ))}
            </View>
          ) : (
            <Text style={styles.emptyTxt}>
              Add today’s tasks (A→Z). Then the kid taps “Start Next Mission” and goes through them one-by-one.
            </Text>
          )}

          <View style={styles.divider} />

          <TouchableOpacity onPress={() => setClearConfirmOpen(true)} style={styles.clearBtn} activeOpacity={0.85}>
            <Text style={styles.clearBtnTxt}>Clear Today</Text>
          </TouchableOpacity>

          <Text style={styles.hubHint}>Next: we’ll connect completion timing + rewards automatically.</Text>
        </View>

        <View style={styles.missionCard}>
          <Text style={styles.missionTitle}>Quick Mission</Text>
          <Text style={styles.missionSub}>Caregiver types any task. Yimma turns it into a guided mission.</Text>

          <TextInput
            value={missionText}
            onChangeText={setMissionText}
            placeholder={missionPlaceholder}
            placeholderTextColor="#9ca3af"
            style={styles.missionInput}
            returnKeyType="go"
            onSubmitEditing={startQuickMission}
          />

          <View style={styles.modeRow}>
            {(
              [
                ["routine", "Routine"],
                ["selfcare", "Self-care"],
                ["calm", "Calm"],
                ["help", "Help"],
                ["move", "Move"],
                ["objects", "Objects"],
              ] as Array<[MissionMode, string]>
            ).map(([key, label]) => {
              const active = missionMode === key;
              return (
                <TouchableOpacity
                  key={key}
                  onPress={() => setMissionMode(key)}
                  style={[styles.modeChip, active && styles.modeChipActive]}
                >
                  <Text style={[styles.modeChipTxt, active && styles.modeChipTxtActive]}>{label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <TouchableOpacity
            style={[styles.missionBtn, !missionText.trim() && styles.missionBtnDisabled]}
            onPress={startQuickMission}
            disabled={!missionText.trim()}
          >
            <Text style={styles.missionBtnTxt}>Start Mission</Text>
          </TouchableOpacity>

          <Text style={styles.missionHint}>Tip: if it’s unclear, pick “Routine”.</Text>
        </View>

        {recommended && (
          <View style={styles.recoBlock}>
            <Text style={styles.recoLabel}>Yimma suggests today</Text>
            <Text style={styles.recoTitle}>{recommended.name}</Text>
            {!!recommended.area && <Text style={styles.recoArea}>{recommended.area}</Text>}

            <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 6 }}>
              <Text style={styles.recoHint}>{weeklyReps[recommended.id] ?? 0} reps this week.</Text>
              <TouchableOpacity onPress={() => setWhyOpen(true)} style={styles.chip}>
                <Text style={styles.chipTxt}>Why this?</Text>
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={styles.recoBtn}
              onPress={() =>
                router.push({
                  pathname: "/skill/[id]",
                  params: { id: recommended.id },
                } as any)
              }
            >
              <Text style={styles.recoBtnTxt}>Start This Skill</Text>
            </TouchableOpacity>
          </View>
        )}

        <View style={styles.statsRow}>
          <View style={styles.statCard}>
            <Text style={styles.statLabel}>Total reps this week</Text>
            <Text style={styles.statValue}>{totalReps}</Text>
          </View>
        </View>

        <Text style={styles.sectionTitle}>All Skills</Text>
        {skills.map((s) => {
          const isFlash = flashId === s.id;
          return (
            <TouchableOpacity
              key={s.id}
              ref={(v) => {
                rowRefs.current[s.id] = v;
              }}
              style={[styles.skillRow, isFlash && styles.skillRowFlash]}
              onPress={() =>
                router.push({
                  pathname: "/skill/[id]",
                  params: { id: s.id },
                } as any)
              }
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.skillName}>{s.name}</Text>
                {!!s.area && <Text style={styles.skillArea}>{s.area}</Text>}
              </View>
              <View style={styles.skillRepsPill}>
                <Text style={styles.skillRepsTxt}>{weeklyReps[s.id] ?? 0} this week</Text>
              </View>
            </TouchableOpacity>
          );
        })}

        <View style={{ height: 24 }} />
      </ScrollView>

      {playerScript ? <MissionPlayer script={playerScript} onClose={onPlayerClose} /> : null}

      <Modal visible={whyOpen} transparent animationType="fade" onRequestClose={() => setWhyOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setWhyOpen(false)}>
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>Why this suggestion?</Text>
            <Text style={styles.sheetBody}>{whyText}</Text>
            <TouchableOpacity onPress={() => setWhyOpen(false)} style={styles.sheetBtn}>
              <Text style={styles.sheetBtnTxt}>Got it</Text>
            </TouchableOpacity>
          </View>
        </Pressable>
      </Modal>

      <Modal visible={editOpen} transparent animationType="fade" onRequestClose={() => setEditOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setEditOpen(false)}>
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>Caregiver: Manage Today</Text>
            <Text style={styles.sheetBody}>Reorder, delete, or set which task is active. (Only one active at a time.)</Text>

            {dailyMissions.length ? (
              <View style={{ gap: 10 }}>
                {dailyMissions.map((m, idx) => (
                  <View key={m.id} style={styles.editRow}>
                    <View style={{ width: 34, alignItems: "center" }}>
                      <Text style={{ fontWeight: "900", color: "#111827" }}>{String.fromCharCode(65 + idx)}</Text>
                    </View>

                    <View style={{ flex: 1 }}>
                      <Text style={{ fontWeight: "900", color: "#111827" }} numberOfLines={1}>
                        {m.text}
                      </Text>
                      <Text style={{ color: "#6b7280", fontWeight: "700", marginTop: 2 }}>
                        {badgeForStatus(m.status)} {statusLabel(m.status)} · {modeLabel(m.mode)}
                      </Text>
                    </View>

                    <View style={{ flexDirection: "row", gap: 8 }}>
                      <TouchableOpacity
                        onPress={() => moveDaily(m.id, "up")}
                        style={[styles.iconBtn, idx === 0 && { opacity: 0.35 }]}
                        disabled={idx === 0}
                      >
                        <Text style={styles.iconBtnTxt}>↑</Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        onPress={() => moveDaily(m.id, "down")}
                        style={[styles.iconBtn, idx === dailyMissions.length - 1 && { opacity: 0.35 }]}
                        disabled={idx === dailyMissions.length - 1}
                      >
                        <Text style={styles.iconBtnTxt}>↓</Text>
                      </TouchableOpacity>

                      <TouchableOpacity onPress={() => setStatus(m.id, "active")} style={styles.iconBtn}>
                        <Text style={styles.iconBtnTxt}>▶</Text>
                      </TouchableOpacity>

                      <TouchableOpacity onPress={() => removeDaily(m.id)} style={[styles.iconBtn, styles.iconBtnDanger]}>
                        <Text style={[styles.iconBtnTxt, { color: "#fff" }]}>✕</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                ))}
              </View>
            ) : (
              <Text style={styles.sheetBody}>No missions yet. Add tasks first.</Text>
            )}

            <TouchableOpacity onPress={() => setEditOpen(false)} style={styles.sheetBtn}>
              <Text style={styles.sheetBtnTxt}>Done</Text>
            </TouchableOpacity>
          </View>
        </Pressable>
      </Modal>

      <Modal visible={clearConfirmOpen} transparent animationType="fade" onRequestClose={() => setClearConfirmOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setClearConfirmOpen(false)}>
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>Clear Today?</Text>
            <Text style={styles.sheetBody}>This removes today’s A→Z mission list.</Text>

            <View style={{ flexDirection: "row", gap: 10 }}>
              <TouchableOpacity
                onPress={() => setClearConfirmOpen(false)}
                style={[styles.sheetBtn, { flex: 1, backgroundColor: "#fff", borderWidth: 1, borderColor: "#E5E7EB" }]}
              >
                <Text style={[styles.sheetBtnTxt, { color: "#111827" }]}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity onPress={clearToday} style={[styles.sheetBtn, { flex: 1, backgroundColor: "#DC2626" }]}>
                <Text style={styles.sheetBtnTxt}>Clear</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, backgroundColor: "#f9fafb" },
  title: { fontSize: 24, fontWeight: "900", color: "#111827", marginBottom: 4 },
  sub: { color: "#6b7280", marginBottom: 14, fontWeight: "600" },

  todayCard: {
    backgroundColor: "#ffffff",
    borderRadius: 16,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: "#e5e7eb",
  },
  todayHeader: { flexDirection: "row", alignItems: "center", gap: 10 },
  todayTitle: { fontSize: 16, fontWeight: "900", color: "#111827" },
  todaySub: { marginTop: 4, color: "#6b7280", fontWeight: "600", lineHeight: 18 },

  editBtn: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: 12, backgroundColor: "#111827" },
  editBtnTxt: { color: "#fff", fontWeight: "900" },

  todayStatsRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10 },
  statPill: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 999,
    backgroundColor: "#F3F4F6",
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  statPillTxt: { fontWeight: "900", color: "#111827", fontSize: 12 },

  addRow: { flexDirection: "row", gap: 10, marginTop: 12, alignItems: "center" },
  addInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#e5e7eb",
    backgroundColor: "#f9fafb",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: "#111827",
    fontWeight: "700",
  },
  addBtn: {
    backgroundColor: "#111827",
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  addBtnTxt: { color: "#fff", fontWeight: "900" },

  limitTxt: { marginTop: 10, color: "#6b7280", fontWeight: "700" },
  divider: { height: 1, backgroundColor: "#E5E7EB", marginVertical: 12 },

  primaryBtn: { backgroundColor: "black", paddingVertical: 14, borderRadius: 16, alignItems: "center" },
  primaryText: { color: "white", fontWeight: "900" },

  missionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#F9FAFB",
  },
  missionRowActive: { backgroundColor: "#EEF2FF", borderColor: "#C7D2FE" },
  missionRowDone: { backgroundColor: "#ECFDF5", borderColor: "#6EE7B7" },
  missionLetter: { fontWeight: "900", color: "#111827" },
  missionBadge: { marginTop: 4, fontSize: 14 },
  missionText: { fontWeight: "900", color: "#111827", lineHeight: 18 },
  missionMeta: { marginTop: 4, color: "#6b7280", fontWeight: "700" },

  smallBtn: { paddingVertical: 6, paddingHorizontal: 10, borderRadius: 10, backgroundColor: "#111827" },
  smallBtnTxt: { color: "#fff", fontWeight: "900", fontSize: 12 },
  smallBtnGhost: { backgroundColor: "#fff", borderWidth: 1, borderColor: "#E5E7EB" },
  smallBtnTxtGhost: { color: "#111827" },

  emptyTxt: { color: "#6b7280", fontWeight: "700", lineHeight: 18 },

  clearBtn: {
    alignSelf: "flex-start",
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#fff",
  },
  clearBtnTxt: { fontWeight: "900", color: "#111827" },

  hubHint: { marginTop: 10, color: "#6b7280", fontWeight: "700", lineHeight: 18 },

  missionCard: {
    backgroundColor: "#ffffff",
    borderRadius: 16,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: "#e5e7eb",
  },
  missionTitle: { fontSize: 16, fontWeight: "900", color: "#111827" },
  missionSub: { color: "#6b7280", marginTop: 4, marginBottom: 10, fontWeight: "600", lineHeight: 18 },
  missionInput: {
    borderWidth: 1,
    borderColor: "#e5e7eb",
    backgroundColor: "#f9fafb",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: "#111827",
    fontWeight: "700",
  },
  modeRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10 },
  modeChip: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 999,
    backgroundColor: "#f3f4f6",
    borderWidth: 1,
    borderColor: "#e5e7eb",
  },
  modeChipActive: { backgroundColor: "#eef2ff", borderColor: "#c7d2fe" },
  modeChipTxt: { color: "#374151", fontWeight: "900", fontSize: 12 },
  modeChipTxtActive: { color: "#4338ca" },

  missionBtn: { marginTop: 12, backgroundColor: "#111827", paddingVertical: 10, borderRadius: 12, alignItems: "center" },
  missionBtnDisabled: { opacity: 0.5 },
  missionBtnTxt: { color: "#ffffff", fontWeight: "900" },
  missionHint: { marginTop: 10, color: "#6b7280", fontWeight: "600" },

  recoBlock: {
    backgroundColor: "#eef2ff",
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: "#e5e7eb",
  },
  recoLabel: { fontSize: 12, fontWeight: "800", textTransform: "uppercase", color: "#4f46e5", marginBottom: 4 },
  recoTitle: { fontSize: 20, fontWeight: "900", color: "#111827" },
  recoArea: { color: "#6b7280", marginTop: 2, fontWeight: "600" },
  recoHint: { color: "#374151" },
  chip: { paddingVertical: 4, paddingHorizontal: 10, borderRadius: 999, backgroundColor: "#e0e7ff" },
  chipTxt: { color: "#4338ca", fontWeight: "900", fontSize: 12 },
  recoBtn: { marginTop: 12, backgroundColor: "#4f46e5", paddingVertical: 10, borderRadius: 999, alignItems: "center" },
  recoBtnTxt: { color: "#ffffff", fontWeight: "900" },

  statsRow: { flexDirection: "row", gap: 10, marginBottom: 10 },
  statCard: { flex: 1, backgroundColor: "#ffffff", borderRadius: 12, padding: 12, borderWidth: 1, borderColor: "#e5e7eb" },
  statLabel: { fontSize: 12, color: "#6b7280", fontWeight: "700", textTransform: "uppercase" },
  statValue: { fontSize: 20, fontWeight: "900", color: "#111827", marginTop: 4 },

  sectionTitle: { marginTop: 8, marginBottom: 6, fontSize: 16, fontWeight: "900", color: "#111827" },

  skillRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#ffffff",
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: "#e5e7eb",
    marginBottom: 8,
  },
  skillRowFlash: { borderColor: "#4f46e5", backgroundColor: "#eef2ff" },

  skillName: { fontSize: 16, fontWeight: "800", color: "#111827" },
  skillArea: { color: "#6b7280", marginTop: 2 },
  skillRepsPill: { paddingVertical: 4, paddingHorizontal: 10, borderRadius: 999, backgroundColor: "#eff6ff" },
  skillRepsTxt: { color: "#1d4ed8", fontWeight: "800", fontSize: 12 },

  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.35)",
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
  },
  sheet: { width: "100%", backgroundColor: "#fff", borderRadius: 16, padding: 16 },
  sheetTitle: { fontSize: 18, fontWeight: "900", color: "#111827", marginBottom: 8 },
  sheetBody: { color: "#374151", marginBottom: 12, fontWeight: "700", lineHeight: 18 },
  sheetBtn: { backgroundColor: "#111827", paddingVertical: 10, borderRadius: 12, alignItems: "center", marginTop: 12 },
  sheetBtnTxt: { color: "#fff", fontWeight: "900" },

  editRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#F9FAFB",
  },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
  },
  iconBtnDanger: { backgroundColor: "#DC2626", borderColor: "#DC2626" },
  iconBtnTxt: { fontWeight: "900", color: "#111827" },
});
