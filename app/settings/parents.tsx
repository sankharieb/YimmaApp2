import AsyncStorage from "@react-native-async-storage/async-storage";
import { useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";

import type { BadgeId, RewardState } from "../../domain/rewardEngine";
import { rewardEngine } from "../../domain/rewardEngine";

const ONBOARD_KEY = "yimma.onboarding.parent.v1";
const ROUTINES_KEY = "yimma.routines.v1";
const LOGS_KEY = "yimma.routines.logs.v1";

type RoutineStep = { id: string; title: string; minutes: number; tip?: string };
type Routine = {
  id: string;
  name: string;
  mode: "autism" | "growth";
  createdAt: number;
  updatedAt: number;
  steps: RoutineStep[];
};

type RoutineLogEvent = {
  t: number;
  routineId: string;
  routineName: string;
  stepId: string;
  stepTitle: string;
  event:
    | "start_routine"
    | "start_step"
    | "complete_step"
    | "complete_routine"
    | "skip_step"
    | "cancel_routine";
};

async function readJson<T>(key: string, fallback: T): Promise<T> {
  const raw = await AsyncStorage.getItem(key);
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function startOfDay(ts: number) {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

function inLastNDays(ts: number, n: number) {
  const now = Date.now();
  const start = startOfDay(now) - (n - 1) * 24 * 60 * 60 * 1000;
  return ts >= start;
}

function badgeLabel(b: BadgeId): string {
  switch (b) {
    case "first_steps":
      return "First Steps";
    case "first_routine":
      return "First Routine";
    case "three_day_streak":
      return "3-Day Streak";
    case "seven_day_streak":
      return "7-Day Streak";
    case "fifty_steps":
      return "50 Steps";
    case "ten_routines":
      return "10 Routines";
    default:
      return String(b);
  }
}

export default function ParentsScreen() {
  const router = useRouter();
  const [routines, setRoutines] = useState<Routine[]>([]);
  const [logs, setLogs] = useState<RoutineLogEvent[]>([]);
  const [rewards, setRewards] = useState<RewardState | null>(null);
  const [loading, setLoading] = useState(true);

  const reopenParentWelcome = async () => {
    await AsyncStorage.removeItem(ONBOARD_KEY);
    Alert.alert("Ready", "Parent Welcome will show again next time you open the app.");
  };

  const refresh = async () => {
    setLoading(true);
    try {
      const r = await readJson<Routine[]>(ROUTINES_KEY, []);
      const l = await readJson<RoutineLogEvent[]>(LOGS_KEY, []);
      const s = await rewardEngine.getState();

      setRoutines(Array.isArray(r) ? r : []);
      setLogs(Array.isArray(l) ? l : []);
      setRewards(s);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refresh();
  }, []);

  const metrics = useMemo(() => {
    const last7 = logs.filter((e) => inLastNDays(e.t, 7));

    const completedRoutines = last7.filter((e) => e.event === "complete_routine").length;
    const startedRoutines = last7.filter((e) => e.event === "start_routine").length;

    const completedSteps = last7.filter((e) => e.event === "complete_step").length;
    const skippedSteps = last7.filter((e) => e.event === "skip_step").length;

    const completionRate =
      startedRoutines > 0 ? Math.round((completedRoutines / startedRoutines) * 100) : 0;

    const smoothness =
      completedSteps + skippedSteps > 0
        ? Math.round((completedSteps / (completedSteps + skippedSteps)) * 100)
        : 0;

    const daySet = new Set<number>();
    for (const e of last7) {
      if (e.event === "complete_step") daySet.add(startOfDay(e.t));
    }
    const consistencyDays = daySet.size;
    const consistencyScore = Math.round((consistencyDays / 7) * 100);

    return {
      startedRoutines,
      completedRoutines,
      completionRate,
      completedSteps,
      skippedSteps,
      smoothness,
      consistencyDays,
      consistencyScore,
    };
  }, [logs]);

  const topRoutine = routines.slice().sort((a, b) => b.updatedAt - a.updatedAt)[0] ?? null;

  const rewardSummary = useMemo(() => {
    const s = rewards;
    if (!s) {
      return {
        tokens: 0,
        streak: 0,
        steps: 0,
        routines: 0,
        badges: [] as BadgeId[],
      };
    }
    const badges = Array.isArray(s.badges) ? (s.badges as BadgeId[]) : [];
    return {
      tokens: s.totalTokens ?? 0,
      streak: s.weeklyStreak ?? 0,
      steps: s.totalStepsCompleted ?? 0,
      routines: s.totalRoutinesCompleted ?? 0,
      badges,
    };
  }, [rewards]);

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Parents</Text>
          <Text style={styles.body}>
            Build routines, support transitions, and track progress week over week.
          </Text>
        </View>

        <Pressable style={styles.smallBtn} onPress={refresh}>
          <Text style={styles.smallBtnText}>{loading ? "…" : "Refresh"}</Text>
        </Pressable>
      </View>

      {/* ✅ Rewards Snapshot */}
      <View style={styles.rewardsCard}>
        <Text style={styles.dashTitle}>Rewards & Streak</Text>

        <View style={styles.metricRow}>
          <View style={styles.metricBox}>
            <Text style={styles.metricNum}>{rewardSummary.tokens}</Text>
            <Text style={styles.metricLabel}>Tokens earned</Text>
          </View>
          <View style={styles.metricBox}>
            <Text style={styles.metricNum}>{rewardSummary.streak}</Text>
            <Text style={styles.metricLabel}>Day streak</Text>
          </View>
        </View>

        <View style={styles.metricRow}>
          <View style={styles.metricBox}>
            <Text style={styles.metricNum}>{rewardSummary.steps}</Text>
            <Text style={styles.metricLabel}>Steps completed</Text>
          </View>
          <View style={styles.metricBox}>
            <Text style={styles.metricNum}>{rewardSummary.routines}</Text>
            <Text style={styles.metricLabel}>Routines completed</Text>
          </View>
        </View>

        <View style={{ marginTop: 10 }}>
          <Text style={styles.badgesTitle}>Badges</Text>
          {rewardSummary.badges.length === 0 ? (
            <Text style={styles.badgesEmpty}>No badges yet — finish a routine to unlock the first one.</Text>
          ) : (
            <View style={styles.badgeWrap}>
              {rewardSummary.badges.slice(0, 6).map((b) => (
                <View key={b} style={styles.badgePill}>
                  <Text style={styles.badgeText}>{badgeLabel(b)}</Text>
                </View>
              ))}
            </View>
          )}
        </View>

        <Text style={styles.dashNote}>
          Tokens increase motivation. Streak = days with at least one completed step.
        </Text>
      </View>

      {/* ✅ Weekly Dashboard */}
      <View style={styles.dashboardCard}>
        <Text style={styles.dashTitle}>Weekly Dashboard (Last 7 Days)</Text>

        <View style={styles.metricRow}>
          <View style={styles.metricBox}>
            <Text style={styles.metricNum}>{metrics.completionRate}%</Text>
            <Text style={styles.metricLabel}>Routine completion</Text>
          </View>
          <View style={styles.metricBox}>
            <Text style={styles.metricNum}>{metrics.smoothness}%</Text>
            <Text style={styles.metricLabel}>Transition smoothness</Text>
          </View>
        </View>

        <View style={styles.metricRow}>
          <View style={styles.metricBox}>
            <Text style={styles.metricNum}>{metrics.consistencyScore}%</Text>
            <Text style={styles.metricLabel}>Consistency score</Text>
          </View>
          <View style={styles.metricBox}>
            <Text style={styles.metricNum}>{metrics.completedSteps}</Text>
            <Text style={styles.metricLabel}>Steps completed (7d)</Text>
          </View>
        </View>

        <Text style={styles.dashNote}>
          Smoothness = completed vs skipped steps. Consistency = days with at least one completed step.
        </Text>
      </View>

      {/* ✅ Quick Actions */}
      <View style={styles.card}>
        <Pressable style={styles.row} onPress={() => router.push("/routines")}>
          <Text style={styles.rowTitle}>Routine Builder</Text>
          <Text style={styles.rowSub}>Create routines, steps, durations, and tips</Text>
        </Pressable>

        <View style={styles.divider} />

        <Pressable
          style={[styles.row, !topRoutine && { opacity: 0.5 }]}
          onPress={() => {
            if (!topRoutine) {
              Alert.alert("No routine yet", "Create a routine first in Routine Builder.");
              return;
            }
            router.push({ pathname: "/routines/player", params: { routineId: topRoutine.id } });
          }}
        >
          <Text style={styles.rowTitle}>Play Latest Routine</Text>
          <Text style={styles.rowSub}>Start the most recently edited routine</Text>
        </Pressable>
      </View>

      {/* ✅ Safety & Privacy */}
      <View style={styles.safetyCard}>
        <Text style={styles.safetyTitle}>Child Safety & Privacy</Text>
        <Text style={styles.safetyText}>
          Yimma supports children in a safe, respectful environment.
          {"\n\n"}
          No ads. No selling data. Parent access and controls remain available here.
        </Text>
      </View>

      {/* Legal */}
      <View style={styles.card}>
        <Pressable style={styles.row} onPress={() => router.push("/legal/privacy")}>
          <Text style={styles.rowTitle}>Privacy Policy</Text>
          <Text style={styles.rowSub}>How Yimma handles data</Text>
        </Pressable>

        <View style={styles.divider} />

        <Pressable style={styles.row} onPress={() => router.push("/legal/terms")}>
          <Text style={styles.rowTitle}>Terms of Use</Text>
          <Text style={styles.rowSub}>Important usage guidelines</Text>
        </Pressable>
      </View>

      <Pressable style={styles.primaryBtn} onPress={reopenParentWelcome}>
        <Text style={styles.primaryText}>Re-open Parent Welcome</Text>
      </Pressable>

      <Text style={styles.note}>Tip: If a screen looks unchanged, restart with cache cleared.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 20, gap: 14, backgroundColor: "#F9FAFB" },

  headerRow: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  title: { fontSize: 22, fontWeight: "900", color: "#111827" },
  body: { marginTop: 6, fontSize: 14, lineHeight: 20, color: "#374151", fontWeight: "700" },

  smallBtn: {
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 14,
    backgroundColor: "rgba(0,0,0,0.06)",
  },
  smallBtnText: { fontWeight: "900", color: "#111827" },

  rewardsCard: {
    padding: 14,
    borderRadius: 16,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },

  dashboardCard: {
    padding: 14,
    borderRadius: 16,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },

  dashTitle: { fontSize: 15, fontWeight: "900", color: "#111827" },
  dashNote: { marginTop: 10, fontSize: 12, color: "#6B7280", fontWeight: "700", lineHeight: 16 },

  metricRow: { flexDirection: "row", gap: 10, marginTop: 10 },
  metricBox: {
    flex: 1,
    borderRadius: 14,
    backgroundColor: "rgba(0,0,0,0.04)",
    borderWidth: 1,
    borderColor: "rgba(0,0,0,0.08)",
    padding: 12,
  },
  metricNum: { fontSize: 20, fontWeight: "900", color: "#111827" },
  metricLabel: { marginTop: 4, fontWeight: "800", color: "#6B7280", fontSize: 12 },

  badgesTitle: { fontWeight: "900", color: "#111827" },
  badgesEmpty: { marginTop: 6, color: "#6B7280", fontWeight: "700", fontSize: 12, lineHeight: 16 },
  badgeWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 8 },
  badgePill: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 999,
    backgroundColor: "rgba(0,0,0,0.06)",
    borderWidth: 1,
    borderColor: "rgba(0,0,0,0.08)",
  },
  badgeText: { fontWeight: "900", color: "#111827", fontSize: 12 },

  safetyCard: {
    padding: 14,
    borderRadius: 16,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  safetyTitle: { fontSize: 16, fontWeight: "900", color: "#111827" },
  safetyText: { marginTop: 6, fontSize: 13, fontWeight: "700", color: "#374151", lineHeight: 18 },

  card: { borderRadius: 16, backgroundColor: "rgba(0,0,0,0.05)", overflow: "hidden" },
  row: { padding: 14 },
  rowTitle: { fontSize: 16, fontWeight: "900", color: "#111827" },
  rowSub: { marginTop: 4, fontSize: 13, opacity: 0.75, color: "#111827", fontWeight: "700" },
  divider: { height: 1, backgroundColor: "rgba(0,0,0,0.12)" },

  primaryBtn: {
    marginTop: 4,
    paddingVertical: 12,
    borderRadius: 14,
    backgroundColor: "black",
    alignItems: "center",
  },
  primaryText: { color: "white", fontWeight: "900" },
  note: { fontSize: 12, opacity: 0.6, color: "#111827" },
});
