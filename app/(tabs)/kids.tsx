// app/(tabs)/kids.tsx
// Kids Daily rebuilt on the shared routine spine
// Uses normalized routines + daily mission cards from domain/routineSpine
// Keeps current player/help/check-in flow while reducing duplicate data logic

import { useFocusEffect } from "@react-navigation/native";
import { useRouter } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import {
  Alert,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

import { logAIEvent } from "../../ai/telemetry";
import { loadSharedChildProfile } from "../../domain/childProfileSpine";
import { syncScheduledMissionsForToday } from "../../domain/missionScheduler";
import type { YimmaChildProfile, YimmaRoutine } from "../../domain/coreSpine";
import {
  buildRoutineMissionCards,
  getNextRoutineMissionCard,
  loadRoutineSpineSnapshot,
  saveDailyMissions,
  summarizeRoutineMissionCards,
  type RoutineMission,
  type RoutineMissionCard,
  type RoutineMissionMode,
} from "../../domain/routineSpine";
import { loadLogs, type SessionLog } from "../../data/sessionLogs";
import {
  loadAllStepSupportOverrides,
  type StepSupportOverride,
} from "../../domain/independenceOverrides";

function appUnlockLabel(appKey: string) {
  switch (appKey) {
    case "youtube":
      return "YouTube";
    case "roblox":
      return "Roblox";
    case "spotify":
      return "Spotify";
    case "calm_music":
      return "Calm Music";
    default:
      return appKey.replace(/_/g, " ");
  }
}

function formatSupportLabel(tag: string) {
  switch (tag) {
    case "visual_cue":
      return "Visual cue";
    case "extra_time":
      return "Extra time";
    case "break_needed":
      return "Break";
    case "modeled_first":
      return "Show first";
    case "transition_hard":
      return "Slow transition";
    case "calming_helped":
      return "Calm first";
    default:
      return tag.replace(/_/g, " ");
  }
}

function modeLabel(mode: RoutineMissionMode) {
  switch (mode) {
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

function missionStatusLabel(card: RoutineMissionCard) {
  if (card.status === "done") return "DONE";
  if (card.status === "active") return "ACTIVE";
  return "READY";
}

function missionStatusEmoji(card: RoutineMissionCard) {
  if (card.status === "done") return "OK";
  if (card.status === "active") return "GO";
  return "UP";
}

function supportBadgeLabel(card: RoutineMissionCard) {
  if (card.supportBadge === "needs_help") return "Needs help";
  if (card.supportBadge === "fading_now") return "Fading now";
  if (card.supportBadge === "mastered") return "Mastered";
  return "";
}

function overrideLabel(mode: StepSupportOverride["mode"]) {
  switch (mode) {
    case "hold_support":
      return "Override: hold support";
    case "fade_now":
      return "Override: fade now";
    case "independent_now":
      return "Override: independent";
    case "remembered_now":
      return "Override: remembered";
    default:
      return "Override active";
  }
}

function normalizeTextList(values: unknown): string[] {
  if (!Array.isArray(values)) return [];
  return values
    .map((value) => String(value || "").trim())
    .filter(Boolean);
}

function unlockSummary(card: RoutineMissionCard) {
  const appKeys = Array.isArray(card.unlockAppKeys)
    ? card.unlockAppKeys.map((item) => String(item)).filter(Boolean)
    : [];
  const minutes = Number(card.unlockMinutes);
  if (!appKeys.length || !Number.isFinite(minutes) || minutes <= 0) return "";
  const label = appKeys.map(appUnlockLabel).join(", ");
  if (card.scheduledTime) {
    return `At ${card.scheduledTime}, this unlocks ${label} for ${minutes} min after finish.`;
  }
  return `This unlocks ${label} for ${minutes} min after finish.`;
}

export default function KidsTab() {
  const router = useRouter();

  const [dailyMissions, setDailyMissions] = useState<RoutineMission[]>([]);
  const [recentLogs, setRecentLogs] = useState<SessionLog[]>([]);
  const [overrides, setOverrides] = useState<StepSupportOverride[]>([]);
  const [routines, setRoutines] = useState<YimmaRoutine[]>([]);
  const [activeRoutine, setActiveRoutine] = useState<YimmaRoutine | null>(null);
  const [childProfile, setChildProfile] = useState<YimmaChildProfile | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [routinesLoading, setRoutinesLoading] = useState(false);

  const [checkInOpen, setCheckInOpen] = useState(false);
  const [mood, setMood] = useState<"happy" | "okay" | "sad">("okay");

  const loadDashboard = useCallback(async () => {
    setRoutinesLoading(true);
    try {
      await syncScheduledMissionsForToday();
      const [snapshot, profile] = await Promise.all([
        loadRoutineSpineSnapshot(),
        loadSharedChildProfile(),
      ]);
      setDailyMissions(snapshot.dailyMissions);
      setRecentLogs(await loadLogs());
      setOverrides(await loadAllStepSupportOverrides());
      setRoutines(snapshot.routines);
      setActiveRoutine(snapshot.activeRoutine);
      setChildProfile(profile);
    } finally {
      setRoutinesLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      let alive = true;

      (async () => {
        try {
          await loadDashboard();
        } catch {}

        if (!alive) return;
      })();

      return () => {
        alive = false;
      };
    }, [loadDashboard])
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await loadDashboard();
    } finally {
      setRefreshing(false);
    }
  }, [loadDashboard]);

  const missionCards = useMemo(
    () => buildRoutineMissionCards(dailyMissions, recentLogs),
    [dailyMissions, recentLogs]
  );
  const routinesById = useMemo(() => {
    return new Map(routines.map((routine) => [routine.id, routine]));
  }, [routines]);
  const overridesByKey = useMemo(() => {
    return new Map(
      overrides.map((override) => [`${override.routineId}::${override.stepId}`, override])
    );
  }, [overrides]);

  const topRoutine = useMemo(() => {
    return activeRoutine ?? routines[0] ?? null;
  }, [activeRoutine, routines]);

  const stats = useMemo(
    () => summarizeRoutineMissionCards(missionCards),
    [missionCards]
  );

  const nextMission = useMemo(
    () => getNextRoutineMissionCard(missionCards),
    [missionCards]
  );
  const routineSupportSummary = useMemo(() => {
    if (!childProfile) return "";

    const calming = normalizeTextList(childProfile.regulationProfile?.calmingSupports);
    const transitions = normalizeTextList(childProfile.regulationProfile?.preferredTransitions);
    const strengths = normalizeTextList(childProfile.learningProfile?.strengths);
    const parts = [];

    if (transitions[0]) parts.push(`Best transition: ${transitions[0]}`);
    if (calming[0]) parts.push(`Calm support: ${calming[0]}`);
    if (strengths[0]) parts.push(`Lead with: ${strengths[0]}`);

    return parts.join(" • ");
  }, [childProfile]);
  const getOverrideForCard = useCallback(
    (card: RoutineMissionCard) => {
      if (!card.routineId || !card.activeStepId) return null;
      return overridesByKey.get(`${card.routineId}::${card.activeStepId}`) ?? null;
    },
    [overridesByKey]
  );

  const getMissionSupportMeta = useCallback(
    (card: RoutineMissionCard) => {
      if (!card.routineId) return null;
      const routine = routinesById.get(card.routineId);
      const step =
        routine?.steps.find((item) => item.id === card.activeStepId) ??
        routine?.steps.find((item) => item.id === card.firstStepId);
      if (!step) return null;

      const supportTags = Array.isArray(step.supportTags) ? step.supportTags : [];
      const hardStep = step.difficulty === "too_hard";
      const helperLabel = supportTags.length > 0 ? formatSupportLabel(supportTags[0]) : "";
      const calming = normalizeTextList(childProfile?.regulationProfile?.calmingSupports);
      const transitions = normalizeTextList(childProfile?.regulationProfile?.preferredTransitions);
      const usesVisualSupports = Boolean(childProfile?.communicationPreferences?.usesVisualSupports);

      const personalizedHints = [
        hardStep && calming[0] ? `Calm first: ${calming[0]}` : "",
        transitions[0] ? `Transition cue: ${transitions[0]}` : "",
        usesVisualSupports ? "Show visual first" : "",
      ].filter(Boolean);

      return {
        hardStep,
        helperLabel,
        caregiverNote: step.caregiverNote?.trim() || "",
        personalizedHint: personalizedHints[0] || "",
      };
    },
    [routinesById, childProfile]
  );

  const setMissionDone = useCallback(
    async (card: RoutineMissionCard) => {
      const now = Date.now();

      const next = dailyMissions.map((item) => {
        const belongs = card.routineId
          ? item.routineId === card.routineId
          : item.id === card.items[0]?.id;

        if (!belongs) return item;

        return {
          ...item,
          status: "done" as const,
          completedAt: item.completedAt ?? now,
          startedAt: item.startedAt ?? now,
        };
      });

      setDailyMissions(next);
      await saveDailyMissions(next);

      await logAIEvent("mission_status", "kids.setMissionDone", {
        missionTitle: card.title,
        routineId: card.routineId ?? "",
        totalSteps: card.totalSteps,
      });
    },
    [dailyMissions]
  );

  const undoMission = useCallback(
    async (card: RoutineMissionCard) => {
      const now = Date.now();
      let firstActivated = false;

      const next = dailyMissions.map((item) => {
        const belongs = card.routineId
          ? item.routineId === card.routineId
          : item.id === card.items[0]?.id;

        if (!belongs) return item;

        const isFirst = Number.isFinite(Number(item.stepIndex))
          ? Number(item.stepIndex) === 0
          : item.id === card.items[0]?.id;

        if (isFirst && !firstActivated) {
          firstActivated = true;
          return {
            ...item,
            status: "active" as const,
            startedAt: now,
            completedAt: undefined,
          };
        }

        return {
          ...item,
          status: "todo" as const,
          completedAt: undefined,
        };
      });

      setDailyMissions(next);
      await saveDailyMissions(next);

      await logAIEvent("mission_status", "kids.undoMission", {
        missionTitle: card.title,
        routineId: card.routineId ?? "",
      });
    },
    [dailyMissions]
  );

  const openMission = useCallback(
    async (card: RoutineMissionCard) => {
      await logAIEvent("mission_open", "kids.openMission", {
        missionTitle: card.title,
        routineId: card.routineId ?? "",
        activeStepId: card.activeStepId ?? "",
        activeStepIndex: card.activeStepIndex,
      });

      if (card.routineId) {
        router.push({
          pathname: "/routines/player",
          params: {
            routineId: card.routineId,
            startStepId: card.activeStepId ?? card.firstStepId ?? "",
            startStepIndex: String(
              card.activeStepIndex ?? card.firstStepIndex ?? 0
            ),
            source: "kids.daily",
            dailyMissionId: card.id,
          },
        } as any);
        return;
      }

      router.push({
        pathname: "/mission/preview",
        params: {
          task: card.title,
          mode: card.mode,
          source: "kids.daily",
          missionId: card.id,
        },
      } as any);
    },
    [router]
  );

  const startNext = async () => {
    if (!nextMission) return;
    await openMission(nextMission);
  };

  const playLatestRoutine = async () => {
    if (!topRoutine) {
      Alert.alert("No routine yet", "Ask a caregiver to assign one.");
      return;
    }

    if (!topRoutine.steps?.length) {
      Alert.alert(
        "Routine has no steps",
        "Ask a caregiver to add steps first."
      );
      return;
    }

    await logAIEvent("routine_play", "kids.playRoutine", {
      routineId: topRoutine.id,
      routineName: topRoutine.title,
      steps: topRoutine.steps.length,
      activeRoutine: activeRoutine?.id === topRoutine.id,
    });

    router.push({
      pathname: "/routines/player",
      params: { routineId: topRoutine.id, source: "kids.routine" },
    } as any);
  };

  const openHelp = async () => {
    await logAIEvent("help_open", "kids.help", {});
    router.push({
      pathname: "/mission/preview",
      params: {
        task: "I need help",
        mode: "help",
        source: "kids.help",
      },
    } as any);
  };

  const saveCheckIn = async () => {
    await logAIEvent("kid_checkin", "kids.checkin", { mood });
    setCheckInOpen(false);
  };

  return (
    <>
      <ScrollView
        contentContainerStyle={styles.container}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      >
        <Text style={styles.title}>Kids Daily</Text>
        <Text style={styles.sub}>
          {childProfile?.displayName
            ? `${childProfile.displayName}'s missions, routine, and check-in.`
            : "Missions + My Routine + check-in."}
        </Text>

        <View style={styles.routineCard}>
          <View style={{ flex: 1 }}>
            <Text style={styles.routineTitle}>My Routine</Text>
            <Text style={styles.routineSub}>
              {topRoutine
                ? `${topRoutine.title} - ${topRoutine.steps?.length ?? 0} steps`
                : "No routine yet. Ask a caregiver to assign one."}
            </Text>
          </View>

          <View style={{ flexDirection: "row", gap: 10 }}>
            <Pressable style={styles.smallBtn} onPress={onRefresh}>
              <Text style={styles.smallBtnText}>
                {routinesLoading ? "..." : "Refresh"}
              </Text>
            </Pressable>

            <Pressable
              style={[styles.playBtn, !topRoutine && { opacity: 0.6 }]}
              onPress={playLatestRoutine}
              disabled={!topRoutine}
            >
              <Text style={styles.playBtnText}>Play</Text>
            </Pressable>
          </View>

          {!topRoutine ? (
            <Text style={styles.routineHint}>
              Caregiver: assign missions in Caregiver Mission Assignment.
            </Text>
          ) : routineSupportSummary ? (
            <Text style={styles.routineHint}>{routineSupportSummary}</Text>
          ) : null}
        </View>

        <View style={{ height: 12 }} />

        <View style={styles.card}>
          <View style={styles.pillsRow}>
            <View style={styles.pill}>
              <Text style={styles.pillTxt}>Total: {stats.total}</Text>
            </View>
            <View style={styles.pill}>
              <Text style={styles.pillTxt}>Done: {stats.done}</Text>
            </View>
            <View style={styles.pill}>
              <Text style={styles.pillTxt}>
                Next: {nextMission ? "Ready" : "-"}
              </Text>
            </View>
          </View>

          <TouchableOpacity
            style={[styles.primaryBtn, !nextMission && { opacity: 0.45 }]}
            onPress={startNext}
            disabled={!nextMission}
            activeOpacity={0.85}
          >
            <Text style={styles.primaryTxt}>
              {nextMission ? "Start Next Mission" : "No missions yet"}
            </Text>
          </TouchableOpacity>

          <View style={styles.rowBtns}>
            <TouchableOpacity
              style={styles.secondaryBtn}
              onPress={() => setCheckInOpen(true)}
              activeOpacity={0.85}
            >
              <Text style={styles.secondaryTxt}>Daily Check-in</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.secondaryBtn}
              onPress={openHelp}
              activeOpacity={0.85}
            >
              <Text style={styles.secondaryTxt}>Ask for Help</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.divider} />

          {missionCards.length ? (
            <View style={{ gap: 12 }}>
              {missionCards.map((card, idx) => (
                <TouchableOpacity
                  key={card.id}
                  style={[
                    styles.missionCard,
                    card.status === "active" && styles.missionCardActive,
                    card.status === "done" && styles.missionCardDone,
                    getMissionSupportMeta(card)?.hardStep && styles.missionCardGentle,
                  ]}
                  onPress={() => openMission(card)}
                  activeOpacity={0.85}
                >
                  <View style={styles.missionLeft}>
                    <Text style={styles.letter}>
                      {String.fromCharCode(65 + idx)}
                    </Text>
                    <Text style={styles.badge}>{missionStatusEmoji(card)}</Text>
                  </View>

                  <View style={{ flex: 1 }}>
                    {(() => {
                      const supportMeta = getMissionSupportMeta(card);
                      const override = getOverrideForCard(card);
                      return (
                        <>
                          <Text style={styles.text}>{card.title}</Text>
                          <Text style={styles.meta2}>
                            {modeLabel(card.mode)} - {missionStatusLabel(card)} - {" "}
                            {card.doneSteps}/{card.totalSteps} steps
                          </Text>

                          {!!card.routineName && (
                            <Text style={styles.meta3}>From: {card.routineName}</Text>
                          )}

                          {!!card.activeStepTitle && (
                            <Text style={styles.progressLine}>
                              Next step: {card.activeStepTitle}
                            </Text>
                          )}

                          {!!card.supportBadge && (
                            <View
                              style={[
                                styles.progressBadge,
                                card.supportBadge === "needs_help"
                                  ? styles.progressBadgeHelp
                                  : card.supportBadge === "fading_now"
                                    ? styles.progressBadgeFading
                                    : styles.progressBadgeMastered,
                              ]}
                            >
                              <Text
                                style={[
                                  styles.progressBadgeText,
                                  card.supportBadge === "needs_help"
                                    ? styles.progressBadgeHelpText
                                    : card.supportBadge === "fading_now"
                                      ? styles.progressBadgeFadingText
                                      : styles.progressBadgeMasteredText,
                                ]}
                              >
                                {supportBadgeLabel(card)}
                                {card.supportBadgeStepTitle ? ` · ${card.supportBadgeStepTitle}` : ""}
                              </Text>
                            </View>
                          )}

                          {override ? (
                            <View style={[styles.progressBadge, styles.overrideBadge]}>
                              <Text style={[styles.progressBadgeText, styles.overrideBadgeText]}>
                                {overrideLabel(override.mode)}
                              </Text>
                            </View>
                          ) : null}

                          {supportMeta?.hardStep ? (
                            <Text style={styles.supportLine}>
                              Gentle support step{supportMeta.helperLabel ? ` · ${supportMeta.helperLabel}` : ""}
                            </Text>
                          ) : supportMeta?.helperLabel ? (
                            <Text style={styles.supportLine}>
                              Helper: {supportMeta.helperLabel}
                            </Text>
                          ) : null}

                          {supportMeta?.caregiverNote ? (
                            <Text style={styles.supportNote}>{supportMeta.caregiverNote}</Text>
                          ) : null}

                          {supportMeta?.personalizedHint ? (
                            <Text style={styles.personalizedLine}>
                              {supportMeta.personalizedHint}
                            </Text>
                          ) : null}

                          {typeof card.totalMinutes === "number" &&
                          card.totalMinutes > 0 ? (
                            <Text style={styles.timeLine}>
                              Estimated time: {card.totalMinutes} min
                            </Text>
                          ) : null}

                          {!!unlockSummary(card) && (
                            <Text style={styles.unlockLine}>{unlockSummary(card)}</Text>
                          )}

                          {!!card.previewTip && (
                            <Text style={styles.tipLine}>Tip: {card.previewTip}</Text>
                          )}
                        </>
                      );
                    })()}
                  </View>

                  <View style={styles.actionCol}>
                    {card.status !== "done" ? (
                      <TouchableOpacity
                        onPress={() => setMissionDone(card)}
                        style={styles.smallBtnDark}
                        activeOpacity={0.85}
                      >
                        <Text style={styles.smallBtnDarkTxt}>Done</Text>
                      </TouchableOpacity>
                    ) : (
                      <TouchableOpacity
                        onPress={() => undoMission(card)}
                        style={[styles.smallBtnDark, styles.smallBtnGhost]}
                        activeOpacity={0.85}
                      >
                        <Text
                          style={[
                            styles.smallBtnDarkTxt,
                            styles.smallBtnGhostTxt,
                          ]}
                        >
                          Undo
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </TouchableOpacity>
              ))}
            </View>
          ) : (
            <Text style={styles.empty}>
              No missions yet - ask a caregiver to assign one and tap Refresh.
            </Text>
          )}
        </View>
      </ScrollView>

      <Modal
        visible={checkInOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setCheckInOpen(false)}
      >
        <Pressable
          style={styles.backdrop}
          onPress={() => setCheckInOpen(false)}
        >
          <Pressable style={styles.sheet} onPress={() => {}}>
            <Text style={styles.sheetTitle}>How do you feel today?</Text>

            <View style={{ flexDirection: "row", gap: 10, marginTop: 10 }}>
              {[
                ["happy", "Happy"],
                ["okay", "Okay"],
                ["sad", "Sad"],
              ].map(([key, label]) => {
                const active = mood === (key as "happy" | "okay" | "sad");
                return (
                  <TouchableOpacity
                    key={key}
                    onPress={() => setMood(key as "happy" | "okay" | "sad")}
                    style={[styles.moodBtn, active && styles.moodBtnOn]}
                    activeOpacity={0.85}
                  >
                    <Text style={[styles.moodTxt, active && styles.moodTxtOn]}>
                      {label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <TouchableOpacity
              onPress={saveCheckIn}
              style={[styles.primaryBtn, { marginTop: 14 }]}
              activeOpacity={0.85}
            >
              <Text style={styles.primaryTxt}>Done</Text>
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, backgroundColor: "#F9FAFB" },
  title: { fontSize: 24, fontWeight: "900", color: "#111827" },
  sub: { marginTop: 4, color: "#6B7280", fontWeight: "700", marginBottom: 12 },

  routineCard: {
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    gap: 10,
  },
  routineTitle: { fontSize: 16, fontWeight: "900", color: "#111827" },
  routineSub: { marginTop: 2, fontWeight: "700", color: "#6B7280" },
  routineHint: { color: "#6B7280", fontWeight: "700", lineHeight: 18 },

  smallBtn: {
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 14,
    backgroundColor: "rgba(0,0,0,0.06)",
  },
  smallBtnText: { fontWeight: "900", color: "#111827" },
  playBtn: {
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 14,
    backgroundColor: "#111827",
  },
  playBtnText: { color: "white", fontWeight: "900" },

  card: {
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },

  pillsRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 12 },
  pill: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 999,
    backgroundColor: "#F3F4F6",
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  pillTxt: { fontWeight: "900", color: "#111827", fontSize: 12 },

  primaryBtn: {
    backgroundColor: "#111827",
    paddingVertical: 14,
    borderRadius: 16,
    alignItems: "center",
  },
  primaryTxt: { color: "#fff", fontWeight: "900" },

  rowBtns: { flexDirection: "row", gap: 10, marginTop: 10 },
  secondaryBtn: {
    flex: 1,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    paddingVertical: 12,
    borderRadius: 16,
    alignItems: "center",
  },
  secondaryTxt: { color: "#111827", fontWeight: "900" },

  divider: { height: 1, backgroundColor: "#E5E7EB", marginVertical: 12 },

  missionCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#F9FAFB",
  },
  missionCardActive: { backgroundColor: "#EEF2FF", borderColor: "#C7D2FE" },
  missionCardDone: { backgroundColor: "#ECFDF5", borderColor: "#6EE7B7" },
  missionCardGentle: { backgroundColor: "#EFF6FF", borderColor: "#93C5FD" },

  missionLeft: {
    width: 42,
    alignItems: "center",
    paddingTop: 4,
  },

  actionCol: {
    justifyContent: "center",
    alignItems: "center",
    paddingTop: 6,
  },

  letter: { fontWeight: "900", color: "#111827" },
  badge: { marginTop: 4, fontSize: 14, fontWeight: "900", color: "#374151" },
  text: { fontWeight: "900", color: "#111827", lineHeight: 20, fontSize: 16 },
  meta2: { marginTop: 4, color: "#6B7280", fontWeight: "700", fontSize: 12 },
  meta3: { marginTop: 4, color: "#374151", fontWeight: "800", fontSize: 12 },
  progressLine: {
    marginTop: 6,
    color: "#111827",
    fontWeight: "800",
    fontSize: 12,
    lineHeight: 16,
  },
  progressBadge: {
    marginTop: 6,
    alignSelf: "flex-start",
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  progressBadgeText: {
    fontSize: 11,
    fontWeight: "900",
  },
  progressBadgeHelp: {
    backgroundColor: "#FFF7ED",
    borderColor: "#FED7AA",
  },
  progressBadgeHelpText: {
    color: "#C2410C",
  },
  progressBadgeFading: {
    backgroundColor: "#EEF2FF",
    borderColor: "#C7D2FE",
  },
  progressBadgeFadingText: {
    color: "#4338CA",
  },
  progressBadgeMastered: {
    backgroundColor: "#ECFDF5",
    borderColor: "#A7F3D0",
  },
  progressBadgeMasteredText: {
    color: "#047857",
  },
  overrideBadge: {
    backgroundColor: "#FEF3C7",
    borderColor: "#FDE68A",
  },
  overrideBadgeText: {
    color: "#92400E",
  },
  supportLine: {
    marginTop: 6,
    color: "#1D4ED8",
    fontWeight: "900",
    fontSize: 12,
    lineHeight: 16,
  },
  supportNote: {
    marginTop: 4,
    color: "#475569",
    fontWeight: "700",
    fontSize: 12,
    lineHeight: 16,
  },
  personalizedLine: {
    marginTop: 4,
    color: "#9A3412",
    fontWeight: "800",
    fontSize: 12,
    lineHeight: 16,
  },
  timeLine: { marginTop: 4, color: "#6B7280", fontWeight: "700", fontSize: 12 },
  unlockLine: {
    marginTop: 6,
    color: "#065F46",
    fontWeight: "900",
    fontSize: 12,
    lineHeight: 16,
  },
  tipLine: {
    marginTop: 6,
    color: "#6B7280",
    fontWeight: "700",
    fontSize: 12,
    lineHeight: 16,
  },

  smallBtnDark: {
    backgroundColor: "#111827",
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 10,
  },
  smallBtnDarkTxt: { color: "#fff", fontWeight: "900", fontSize: 12 },
  smallBtnGhost: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  smallBtnGhostTxt: { color: "#111827" },

  empty: { color: "#6B7280", fontWeight: "700", lineHeight: 18 },

  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.35)",
    alignItems: "center",
    justifyContent: "center",
    padding: 18,
  },
  sheet: {
    width: "100%",
    maxWidth: 420,
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 16,
  },
  sheetTitle: { fontSize: 18, fontWeight: "900", color: "#111827" },

  moodBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#F9FAFB",
    alignItems: "center",
  },
  moodBtnOn: { backgroundColor: "#DBEAFE", borderColor: "#93C5FD" },
  moodTxt: { fontWeight: "900", color: "#111827" },
  moodTxtOn: { color: "#1E3A8A" },
});
