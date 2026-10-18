import { useFocusEffect } from "@react-navigation/native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

import {
  buildRoutineMissionCards,
  getRecentRoutineDayKeys,
  getRoutineDayKey,
  loadDailyMissionHistory,
  loadRoutineSpineSnapshot,
  type RoutineMission,
  type RoutineProgressRow,
  type RoutineSpineSnapshot,
} from "../../domain/routineSpine";
import {
  listPieces,
  summarizeCommunicationMemory,
  type CommunicationMemorySummary,
} from "../../data/pieces";
import { loadLogs, type SessionLog } from "../../data/sessionLogs";
import {
  buildSharedChildProfileSnapshot,
  getPreferredChildName,
  type SharedChildProfileSnapshot,
} from "../../domain/childProfileSpine";
import {
  loadAllStepSupportOverrides,
  type StepSupportOverride,
} from "../../domain/independenceOverrides";

type ProgressState = {
  snapshot: RoutineSpineSnapshot | null;
  missionHistory: Record<string, RoutineMission[]>;
  communicationMemory: CommunicationMemorySummary | null;
  storyInsights: StoryInsightSummary | null;
  childSnapshot: SharedChildProfileSnapshot | null;
  overrides: StepSupportOverride[];
  supportPlaceCounts: Record<string, number>;
};

const CAREGIVER_PROGRESS_FILTERS_KEY = "yimma.caregiverProgressFilters.v1";
const GENERALIZATION_SUPPORT_MEMORY_KEY = "yimma.generalizationSupportPlace.v1";

type StoryInsightSummary = {
  totalStarts: number;
  totalHelpful: number;
  totalCompleted: number;
  totalReplayed: number;
  topHelpfulTheme?: string;
  topHelpfulMood?: string;
  mostReplayedTitle?: string;
  recentActivity: string[];
};

type HomeOnlyRoutineLink = {
  routineId: string;
  title: string;
  stepTitle?: string;
};

function pickBestNextPlace(stepTitle: string, schoolExamples: string[] = [], communityExamples: string[] = []) {
  const text = String(stepTitle || "").toLowerCase();
  const used = new Set([...schoolExamples, ...communityExamples].map((item) => item.toLowerCase()));
  const schoolOptions = ["Classroom", "Bathroom", "Cafeteria", "Hallway"];
  const communityOptions = ["Store", "Clinic", "Bus", "Library"];
  const nextUnused = (options: string[]) => options.find((item) => !used.has(item.toLowerCase())) || options[0] || "";

  if (text.includes("homework") || text.includes("notebook") || text.includes("pencil") || text.includes("school")) {
    return nextUnused(schoolOptions);
  }
  if (
    text.includes("wash") ||
    text.includes("bathroom") ||
    text.includes("toilet") ||
    text.includes("brush") ||
    text.includes("teeth")
  ) {
    return schoolExamples.length ? nextUnused(communityOptions) : nextUnused(schoolOptions);
  }
  return schoolExamples.length ? nextUnused(communityOptions) : nextUnused(schoolOptions);
}

function formatGeneralizationOutcome(outcome?: string) {
  if (outcome === "worked_well") return "Worked well in the new place";
  if (outcome === "needed_support") return "Still needed support in the new place";
  return "";
}

type DayRollup = {
  dayKey: string;
  totalMissions: number;
  completedMissions: number;
  activeMissions: number;
  totalSteps: number;
  completedSteps: number;
};

function buildDayRollup(dayKey: string, list: RoutineMission[]): DayRollup {
  const cards = buildRoutineMissionCards(list);

  return {
    dayKey,
    totalMissions: cards.length,
    completedMissions: cards.filter((card) => card.status === "done").length,
    activeMissions: cards.filter((card) => card.status === "active").length,
    totalSteps: list.length,
    completedSteps: list.filter((item) => item.status === "done").length,
  };
}

function formatShortDay(dayKey: string) {
  const [year, month, day] = dayKey.split("-").map(Number);
  const date = new Date(year, (month || 1) - 1, day || 1);

  return date.toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

function getRoutineHealthLabel(row: RoutineProgressRow) {
  if (
    (row.streakDays >= 5 || row.weeklyCompletionRate >= 0.85) &&
    row.independenceRate >= 0.7
  ) {
    return "Strong";
  }
  if (row.completedThisWeek >= 3 || row.completionRate >= 0.6) return "Growing";
  if (row.totalSessions >= 1 || row.completedDays >= 1) return "Started";
  return "Needs Support";
}

function getSupportBadgeTone(row: RoutineProgressRow) {
  if (row.supportBadge === "needs_help") {
    return {
      label: row.supportBadgeLabel || "Needs Help",
      box: styles.statusIdle,
      text: styles.statusIdleText,
    };
  }
  if (row.supportBadge === "fading_now") {
    return {
      label: row.supportBadgeLabel || "Fading Now",
      box: styles.statusProgress,
      text: styles.statusProgressText,
    };
  }
  if (row.supportBadge === "mastered") {
    return {
      label: row.supportBadgeLabel || "Mastered",
      box: styles.statusDone,
      text: styles.statusDoneText,
    };
  }
  return null;
}

function formatOverrideMode(mode: StepSupportOverride["mode"]) {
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

function formatPercent(value: number) {
  return `${Math.round(value * 100)}%`;
}

function formatSupportTag(tag: string) {
  switch (tag) {
    case "visual_cue":
      return "Visual cue";
    case "extra_time":
      return "Extra time";
    case "break_needed":
      return "Break needed";
    case "modeled_first":
      return "Modeled first";
    case "transition_hard":
      return "Transition hard";
    case "calming_helped":
      return "Calming helped";
    case "remembered_refreshing":
      return "Needs refreshing";
    case "remembered_removed":
      return "Remembered removed";
    default:
      return tag.replace(/_/g, " ");
  }
}

function canEditHardestStep(row: RoutineProgressRow) {
  return Boolean(row.routineId && row.hardestStepId);
}

function humanize(value: string) {
  return String(value || "")
    .trim()
    .split(/[\s_-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function formatMemoryMode(mode: CommunicationMemorySummary["strongestMode"]) {
  if (mode === "scene") return "Big scenes";
  if (mode === "object") return "Objects";
  if (mode === "symbol") return "Small clues";
  return "Mixed style";
}

function buildCommunicationSummaryText(
  summary: CommunicationMemorySummary | null
) {
  if (!summary || summary.totalDrawings === 0) {
    return "No drawing communication has been saved yet. Once drawings are saved, Yimma will start showing repeated themes here.";
  }

  const topSubject = summary.repeatedSubjects[0];
  const topMeaning = summary.repeatedMeaningTags[0];

  if (topSubject && topMeaning) {
    return `Recent drawings often return to ${humanize(topSubject.label)} and may be carrying ${humanize(topMeaning.label)} cues.`;
  }

  if (topSubject) {
    return `Recent drawings often return to ${humanize(topSubject.label)}.`;
  }

  if (topMeaning) {
    return `Recent drawings may be leaning toward ${humanize(topMeaning.label)} cues.`;
  }

  return "Yimma is collecting communication signals from saved drawings.";
}

function countTopLabel(values: Array<string | undefined>) {
  const counts = new Map<string, number>();
  for (const value of values) {
    const key = String(value || "").trim();
    if (!key) continue;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  let bestLabel: string | undefined;
  let bestCount = 0;
  for (const [label, count] of counts.entries()) {
    if (count > bestCount) {
      bestLabel = label;
      bestCount = count;
    }
  }

  return bestLabel;
}

function buildStoryInsightSummary(logs: SessionLog[]): StoryInsightSummary | null {
  const storyLogs = logs.filter(
    (log) =>
      log.eventType === "story_started" ||
      log.eventType === "story_completed" ||
      log.eventType === "story_replayed" ||
      log.eventType === "story_helpful"
  );

  if (storyLogs.length === 0) return null;

  const helpfulLogs = storyLogs.filter((log) => log.eventType === "story_helpful");
  const replayedLogs = storyLogs.filter((log) => log.eventType === "story_replayed");
  const sortedRecent = [...storyLogs]
    .sort((a, b) => b.timestamp - a.timestamp)
    .slice(0, 4)
    .map((log) => {
      const title = humanize(log.title || log.storyGoal || "Story");
      const action =
        log.eventType === "story_helpful"
          ? "felt helpful"
          : log.eventType === "story_completed"
            ? "was completed"
            : log.eventType === "story_replayed"
              ? "was replayed"
              : "was opened";

      return `${title} ${action}.`;
    });

  return {
    totalStarts: storyLogs.filter((log) => log.eventType === "story_started").length,
    totalHelpful: helpfulLogs.length,
    totalCompleted: storyLogs.filter((log) => log.eventType === "story_completed").length,
    totalReplayed: replayedLogs.length,
    topHelpfulTheme: countTopLabel(helpfulLogs.map((log) => log.storyTheme)),
    topHelpfulMood: countTopLabel(helpfulLogs.map((log) => log.storyMood)),
    mostReplayedTitle: countTopLabel(replayedLogs.map((log) => log.title || log.storyGoal)),
    recentActivity: sortedRecent,
  };
}

function buildStorySummaryText(summary: StoryInsightSummary | null) {
  if (!summary) {
    return "Story insight will appear here once stories are opened, completed, or marked helpful.";
  }

  if (summary.topHelpfulTheme && summary.topHelpfulMood) {
    return `Stories with a ${humanize(summary.topHelpfulMood)} tone and ${humanize(summary.topHelpfulTheme)} theme are helping most right now.`;
  }

  if (summary.topHelpfulTheme) {
    return `Stories focused on ${humanize(summary.topHelpfulTheme)} are helping most right now.`;
  }

  if (summary.topHelpfulMood) {
    return `Stories with a ${humanize(summary.topHelpfulMood)} tone are helping most right now.`;
  }

  return "Yimma is collecting story outcome signals from playback and caregiver feedback.";
}

function buildGeneralizationReport(
  rows: RoutineProgressRow[],
  overrides: StepSupportOverride[]
) {
  const overrideByRoutine = new Map<string, StepSupportOverride[]>();
  overrides.forEach((override) => {
    const current = overrideByRoutine.get(override.routineId) ?? [];
    current.push(override);
    overrideByRoutine.set(override.routineId, current);
  });

  const generalized = rows.filter((row) => row.rememberedContextLabel === "Generalized across places");
  const generalizing = rows.filter((row) => row.rememberedContextLabel === "Generalizing now");

  const exampleBits = rows
    .map((row) => {
      const latest = (overrideByRoutine.get(row.routineId) ?? [])[0];
      const school = latest?.observedSchoolExamples?.[0];
      const community = latest?.observedCommunityExamples?.[0];
      if (school && community) return `${row.title}: ${school} + ${community}`;
      if (school) return `${row.title}: ${school}`;
      if (community) return `${row.title}: ${community}`;
      return "";
    })
    .filter(Boolean)
    .slice(0, 3);

  const longestHomeOnly = rows
    .filter((row) => row.rememberedContextLabel === "Home only")
    .sort((a, b) => b.totalSessions - a.totalSessions || b.completedDays - a.completedDays)
    .slice(0, 3)
    .map((row) => ({
      routineId: row.routineId,
      title: row.title,
      stepTitle:
        row.needsHelpStepTitle || row.hardestStepTitle || row.fadingStepTitle || row.masteredStepTitle,
    }));

  const generalizedRecently = rows
    .filter(
      (row) =>
        row.rememberedContextLabel === "Generalized across places" &&
        Number(row.lastCompletedAt || row.lastSessionAt || 0) > Date.now() - 7 * 24 * 60 * 60 * 1000
    )
    .map((row) => row.title)
    .slice(0, 3);

  const newPlaceHeld = rows
    .map((row) => {
      const latest = (overrideByRoutine.get(row.routineId) ?? [])[0];
      return latest?.generalizationOutcome === "worked_well" ? row.title : "";
    })
    .filter(Boolean)
    .slice(0, 3);

  const newPlaceNeedsSupport = rows
    .map((row) => {
      const latest = (overrideByRoutine.get(row.routineId) ?? [])[0];
      return latest?.generalizationOutcome === "needed_support" ? row.title : "";
    })
    .filter(Boolean)
    .slice(0, 3);

  return {
    generalizedCount: generalized.length,
    generalizingCount: generalizing.length,
    summary:
      generalized.length || generalizing.length
        ? `${generalized.length} skill${generalized.length === 1 ? "" : "s"} are working across places, and ${generalizing.length} more are spreading now.`
        : "No skills are marked as spreading across places yet. Once Yimma sees a skill carry into school or community, it will appear here.",
    examples: exampleBits,
    longestHomeOnly,
    generalizedRecently,
    newPlaceHeld,
    newPlaceNeedsSupport,
  };
}

function buildChildDashboardText(snapshot: SharedChildProfileSnapshot | null) {
  if (!snapshot) {
    return "Yimma is preparing the shared child profile from routines, drawing communication, and story support.";
  }

  const childName = snapshot.profile.displayName || "This child";
  const topSubject = snapshot.communicationMemory.repeatedSubjects[0]?.label;
  const topTheme = snapshot.storyInsights?.topHelpfulTheme;

  if (topSubject && topTheme) {
    return `${childName} is returning to ${humanize(topSubject)} in drawings, and stories about ${humanize(topTheme)} are helping most right now.`;
  }

  if (topSubject) {
    return `${childName} is returning to ${humanize(topSubject)} in drawing communication.`;
  }

  if (topTheme) {
    return `${childName} is responding well to stories focused on ${humanize(topTheme)}.`;
  }

  return `${childName}'s shared support profile is ready and will keep learning from routines, drawings, and stories.`;
}

function buildRecommendedSupportMove(snapshot: SharedChildProfileSnapshot | null) {
  if (!snapshot) {
    return "Save a profile and keep using routines, drawing, and stories so Yimma can learn what helps most.";
  }

  const topRoutine = snapshot.routineInsights.strongestRoutineTitle;
  const topTheme = snapshot.storyInsights?.topHelpfulTheme;
  const topSubject = snapshot.communicationMemory.repeatedSubjects[0]?.label;
  const calmingSupport = snapshot.profile.regulationProfile.calmingSupports[0];

  if (topRoutine && topTheme) {
    return `Use ${humanize(topTheme)} stories before or after ${topRoutine} to reinforce the strongest routine pattern.`;
  }

  if (topSubject && calmingSupport) {
    return `Use drawing prompts about ${humanize(topSubject)} alongside ${humanize(calmingSupport)} when extra support is needed.`;
  }

  if (topRoutine) {
    return `Keep building consistency around ${topRoutine} while Yimma learns the next best support move.`;
  }

  return "Keep saving routines, drawings, and stories so Yimma can recommend the next best support move.";
}

export default function CaregiverProgressScreen() {
  const router = useRouter();
  const [refreshing, setRefreshing] = useState(false);
  const [generalizationOutcomeFilter, setGeneralizationOutcomeFilter] = useState<
    "all" | "worked_well" | "needed_support"
  >("all");
  const [placeTypeFilter, setPlaceTypeFilter] = useState<
    "all" | "school" | "community" | "both"
  >("all");
  const [state, setState] = useState<ProgressState>({
    snapshot: null,
    missionHistory: {},
    communicationMemory: null,
    storyInsights: null,
    childSnapshot: null,
    overrides: [],
    supportPlaceCounts: {},
  });
  const [filtersRestored, setFiltersRestored] = useState(false);

  const loadData = useCallback(async () => {
    const [snapshot, missionHistory, childName, logs, childSnapshot, overrides, supportCountsRaw] = await Promise.all([
      loadRoutineSpineSnapshot(),
      loadDailyMissionHistory(),
      getPreferredChildName(),
      loadLogs(),
      buildSharedChildProfileSnapshot(),
      loadAllStepSupportOverrides(),
      AsyncStorage.getItem(GENERALIZATION_SUPPORT_MEMORY_KEY),
    ]);
    const pieces = await listPieces(childName);
    const supportPlaceCounts =
      supportCountsRaw && typeof supportCountsRaw === "string"
        ? ((JSON.parse(supportCountsRaw) as { counts?: Record<string, number> }).counts ?? {})
        : {};

    setState({
      snapshot,
      missionHistory,
      communicationMemory: summarizeCommunicationMemory(pieces),
      storyInsights: buildStoryInsightSummary(logs),
      childSnapshot,
      overrides,
      supportPlaceCounts,
    });
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData])
  );

  useEffect(() => {
    let cancelled = false;
    const restoreFilters = async () => {
      try {
        const raw = await AsyncStorage.getItem(CAREGIVER_PROGRESS_FILTERS_KEY);
        if (!raw || cancelled) {
          setFiltersRestored(true);
          return;
        }
        const parsed = JSON.parse(raw) as {
          generalizationOutcomeFilter?: "all" | "worked_well" | "needed_support";
          placeTypeFilter?: "all" | "school" | "community" | "both";
        };
        if (parsed.generalizationOutcomeFilter) {
          setGeneralizationOutcomeFilter(parsed.generalizationOutcomeFilter);
        }
        if (parsed.placeTypeFilter) {
          setPlaceTypeFilter(parsed.placeTypeFilter);
        }
      } catch {}
      if (!cancelled) setFiltersRestored(true);
    };
    restoreFilters();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!filtersRestored) return;
    AsyncStorage.setItem(
      CAREGIVER_PROGRESS_FILTERS_KEY,
      JSON.stringify({ generalizationOutcomeFilter, placeTypeFilter })
    ).catch(() => {});
  }, [filtersRestored, generalizationOutcomeFilter, placeTypeFilter]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await loadData();
    } finally {
      setRefreshing(false);
    }
  }, [loadData]);

  const snapshot = state.snapshot;
  const communicationMemory = state.communicationMemory;
  const storyInsights = state.storyInsights;
  const childSnapshot = state.childSnapshot;
  const todayKey = getRoutineDayKey();
  const todayMissions = state.missionHistory[todayKey] ?? snapshot?.dailyMissions ?? [];
  const todayCards = snapshot?.missionCards ?? [];
  const summary = snapshot?.summary ?? { total: 0, done: 0, active: 0, todo: 0 };
  const routineProgress = snapshot?.routineProgress ?? [];
  const overrides = state.overrides;
  const overrideByRoutine = useMemo(() => {
    const map = new Map<string, StepSupportOverride[]>();
    overrides.forEach((override) => {
      const current = map.get(override.routineId) ?? [];
      current.push(override);
      map.set(override.routineId, current);
    });
    return map;
  }, [overrides]);
  const generalizationReport = useMemo(
    () => buildGeneralizationReport(routineProgress, overrides),
    [routineProgress, overrides]
  );
  const filteredRoutineProgress = useMemo(() => {
    return routineProgress.filter((row) => {
      const latestOverride = (overrideByRoutine.get(row.routineId) ?? [])[0];
      const matchesOutcome =
        generalizationOutcomeFilter === "all" ||
        latestOverride?.generalizationOutcome === generalizationOutcomeFilter;
      const hasSchool = Boolean(latestOverride?.observedSchoolExamples?.length);
      const hasCommunity = Boolean(latestOverride?.observedCommunityExamples?.length);
      const matchesPlace =
        placeTypeFilter === "all" ||
        (placeTypeFilter === "school" && hasSchool && !hasCommunity) ||
        (placeTypeFilter === "community" && hasCommunity && !hasSchool) ||
        (placeTypeFilter === "both" && hasSchool && hasCommunity);
      return matchesOutcome && matchesPlace;
    });
  }, [generalizationOutcomeFilter, placeTypeFilter, routineProgress, overrideByRoutine]);

  const todayStepSummary = useMemo(() => {
    return {
      totalSteps: todayMissions.length,
      completedSteps: todayMissions.filter((item) => item.status === "done").length,
      activeSteps: todayMissions.filter((item) => item.status === "active").length,
    };
  }, [todayMissions]);

  const weeklyRollup = useMemo(() => {
    return getRecentRoutineDayKeys(7).map((dayKey) =>
      buildDayRollup(dayKey, state.missionHistory[dayKey] ?? [])
    );
  }, [state.missionHistory]);

  const weeklyCompleted = useMemo(() => {
    return weeklyRollup.reduce((sum, day) => sum + day.completedMissions, 0);
  }, [weeklyRollup]);

  const weeklyAssigned = useMemo(() => {
    return weeklyRollup.reduce((sum, day) => sum + day.totalMissions, 0);
  }, [weeklyRollup]);

  const openRoutineEditor = useCallback(
    (row: RoutineProgressRow) => {
      router.push({
        pathname: "/routines",
        params: {
          routineId: row.routineId,
          openEditor: "1",
        },
      } as never);
    },
    [router]
  );

  const editHardestStep = useCallback(
    (row: RoutineProgressRow) => {
      if (!row.hardestStepId) return;
      router.push({
        pathname: "/routines",
        params: {
          routineId: row.routineId,
          editStepId: row.hardestStepId,
          openEditor: "1",
        },
      } as never);
    },
    [router]
  );

  const previewRoutine = useCallback(
    (row: RoutineProgressRow) => {
      router.push({
        pathname: "/routines/player",
        params: {
          routineId: row.routineId,
          source: "caregiver.progress",
        },
      } as never);
    },
    [router]
  );

  const openHomeOnlySkill = useCallback(
    (item: HomeOnlyRoutineLink) => {
      router.push({
        pathname: "/caregiver/independence",
        params: {
          focusRoutineId: item.routineId,
          focusRoutineTitle: item.title,
          focusStepTitle: item.stepTitle || "",
        },
      } as never);
    },
    [router]
  );

  return (
    <ScrollView
      contentContainerStyle={styles.container}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
    >
      <View style={styles.topRow}>
        <View style={styles.headerCopy}>
          <Text style={styles.title}>Progress &amp; Insights</Text>
          <Text style={styles.sub}>
            One shared view of today&apos;s missions, weekly consistency, routine growth, and drawing communication.
          </Text>
        </View>

        <View style={styles.headerActions}>
          <Pressable style={styles.refreshBtn} onPress={() => router.push("/caregiver/independence" as never)}>
            <Text style={styles.refreshBtnText}>Step Mastery</Text>
          </Pressable>
          <Pressable style={styles.refreshBtn} onPress={onRefresh}>
            <Text style={styles.refreshBtnText}>Refresh</Text>
          </Pressable>
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Child Dashboard</Text>
        <Text style={styles.memorySummary}>{buildChildDashboardText(childSnapshot)}</Text>

        {childSnapshot ? (
          <>
            <View style={styles.metricGrid}>
              <View style={styles.metricBox}>
                <Text style={styles.metricValue}>{childSnapshot.profile.displayName || "Child"}</Text>
                <Text style={styles.metricLabel}>Child Name</Text>
              </View>

              <View style={styles.metricBox}>
                <Text style={styles.metricValue}>{childSnapshot.routineInsights.totalRoutines}</Text>
                <Text style={styles.metricLabel}>Active Routines</Text>
              </View>

              <View style={styles.metricBox}>
                <Text style={styles.metricValue}>{childSnapshot.communicationMemory.totalDrawings}</Text>
                <Text style={styles.metricLabel}>Saved Drawings</Text>
              </View>

              <View style={styles.metricBox}>
                <Text style={styles.metricValue}>{childSnapshot.storyInsights?.totalHelpful ?? 0}</Text>
                <Text style={styles.metricLabel}>Helpful Stories</Text>
              </View>
            </View>

            {childSnapshot.profile.learningProfile.focusAreas.length ? (
              <View style={styles.memoryRow}>
                {childSnapshot.profile.learningProfile.focusAreas.map((item) => (
                  <View key={item} style={styles.memoryPill}>
                    <Text style={styles.memoryPillText}>{humanize(item)}</Text>
                  </View>
                ))}
              </View>
            ) : null}

            {childSnapshot.profile.regulationProfile.calmingSupports.length ? (
              <View style={styles.memoryRow}>
                {childSnapshot.profile.regulationProfile.calmingSupports.map((item) => (
                  <View key={item} style={styles.memoryPillSoft}>
                    <Text style={styles.memoryPillSoftText}>{humanize(item)}</Text>
                  </View>
                ))}
              </View>
            ) : null}

            <View style={styles.recommendCard}>
              <Text style={styles.recommendLabel}>Recommended next support move</Text>
              <Text style={styles.recommendText}>
                {buildRecommendedSupportMove(childSnapshot)}
              </Text>
            </View>
          </>
        ) : (
          <Text style={styles.empty}>
            The child dashboard will appear once Yimma can load profile, routine, drawing, and story signals together.
          </Text>
        )}
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Communication Memory</Text>
        <Text style={styles.memorySummary}>
          {buildCommunicationSummaryText(communicationMemory)}
        </Text>

        {communicationMemory?.repeatedSubjects?.length ? (
          <View style={styles.memoryRow}>
            {communicationMemory.repeatedSubjects.map((item) => (
              <View key={item.label} style={styles.memoryPill}>
                <Text style={styles.memoryPillText}>
                  {humanize(item.label)} x{item.count}
                </Text>
              </View>
            ))}
          </View>
        ) : null}

        {communicationMemory?.repeatedMeaningTags?.length ? (
          <View style={styles.memoryRow}>
            {communicationMemory.repeatedMeaningTags.map((item) => (
              <View key={item.label} style={styles.memoryPillSoft}>
                <Text style={styles.memoryPillSoftText}>
                  {humanize(item.label)} x{item.count}
                </Text>
              </View>
            ))}
          </View>
        ) : null}

        <View style={styles.insightStrip}>
          <Text style={styles.insightText}>
            {communicationMemory?.totalDrawings
              ? `Saved drawings: ${communicationMemory.totalDrawings} � Drawing mode: ${formatMemoryMode(
                  communicationMemory.strongestMode
                )}`
              : "Save drawings from Draw to Talk to start building communication history."}
          </Text>
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Story Insights</Text>
        <Text style={styles.memorySummary}>{buildStorySummaryText(storyInsights)}</Text>

        {storyInsights ? (
          <>
            <View style={styles.metricGrid}>
              <View style={styles.metricBox}>
                <Text style={styles.metricValue}>{storyInsights.totalStarts}</Text>
                <Text style={styles.metricLabel}>Story Starts</Text>
              </View>

              <View style={styles.metricBox}>
                <Text style={styles.metricValue}>{storyInsights.totalHelpful}</Text>
                <Text style={styles.metricLabel}>Helpful Marks</Text>
              </View>

              <View style={styles.metricBox}>
                <Text style={styles.metricValue}>{storyInsights.totalCompleted}</Text>
                <Text style={styles.metricLabel}>Completed</Text>
              </View>

              <View style={styles.metricBox}>
                <Text style={styles.metricValue}>{storyInsights.totalReplayed}</Text>
                <Text style={styles.metricLabel}>Replayed</Text>
              </View>
            </View>

            <View style={styles.list}>
              {storyInsights.topHelpfulTheme ? (
                <View style={styles.storyInsightCard}>
                  <Text style={styles.recommendLabel}>Strongest teaching theme</Text>
                  <Text style={styles.recommendText}>
                    {humanize(storyInsights.topHelpfulTheme)}
                  </Text>
                </View>
              ) : null}

              {storyInsights.topHelpfulMood ? (
                <View style={styles.storyInsightCard}>
                  <Text style={styles.recommendLabel}>Best calming tone</Text>
                  <Text style={styles.recommendText}>
                    {humanize(storyInsights.topHelpfulMood)}
                  </Text>
                </View>
              ) : null}

              {storyInsights.mostReplayedTitle ? (
                <View style={styles.storyInsightCard}>
                  <Text style={styles.recommendLabel}>Most replayed story</Text>
                  <Text style={styles.recommendText}>
                    {humanize(storyInsights.mostReplayedTitle)}
                  </Text>
                </View>
              ) : null}
            </View>

            {storyInsights.recentActivity.length ? (
              <View style={styles.insightStrip}>
                <Text style={styles.insightText}>
                  Recent story activity: {storyInsights.recentActivity.join(" ")}
                </Text>
              </View>
            ) : null}
          </>
        ) : (
          <Text style={styles.empty}>
            Open a story, replay it, or mark it helpful to start building story insight.
          </Text>
        )}
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Today Snapshot</Text>

        <View style={styles.metricGrid}>
          <View style={styles.metricBox}>
            <Text style={styles.metricValue}>{summary.total}</Text>
            <Text style={styles.metricLabel}>Missions</Text>
          </View>

          <View style={styles.metricBox}>
            <Text style={styles.metricValue}>{summary.done}</Text>
            <Text style={styles.metricLabel}>Completed</Text>
          </View>

          <View style={styles.metricBox}>
            <Text style={styles.metricValue}>{summary.active}</Text>
            <Text style={styles.metricLabel}>In Progress</Text>
          </View>

          <View style={styles.metricBox}>
            <Text style={styles.metricValue}>
              {todayStepSummary.completedSteps}/{todayStepSummary.totalSteps}
            </Text>
            <Text style={styles.metricLabel}>Steps Done</Text>
          </View>
        </View>

        <View style={styles.insightStrip}>
          <Text style={styles.insightText}>
            {summary.total === 0
              ? "No daily missions yet. Once routines are launched, progress will appear here."
              : summary.done === summary.total
                ? "Today's routine set is fully completed."
                : summary.active > 0
                  ? "A routine is currently in progress."
                  : "Today's routines are ready to begin."}
          </Text>
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Generalization Across Places</Text>
        <Text style={styles.memorySummary}>{generalizationReport.summary}</Text>
        {(generalizationReport.generalizedCount > 0 || generalizationReport.generalizingCount > 0) && (
          <View style={styles.metricGrid}>
            <View style={styles.metricBox}>
              <Text style={styles.metricValue}>{generalizationReport.generalizedCount}</Text>
              <Text style={styles.metricLabel}>Generalized</Text>
            </View>
            <View style={styles.metricBox}>
              <Text style={styles.metricValue}>{generalizationReport.generalizingCount}</Text>
              <Text style={styles.metricLabel}>Generalizing</Text>
            </View>
          </View>
        )}
        {generalizationReport.examples.length ? (
          <View style={styles.memoryRow}>
            {generalizationReport.examples.map((item) => (
              <View key={item} style={styles.memoryPillSoft}>
                <Text style={styles.memoryPillSoftText}>{item}</Text>
              </View>
            ))}
          </View>
        ) : null}
        {generalizationReport.generalizedRecently.length ? (
          <View style={styles.insightStrip}>
            <Text style={styles.insightText}>
              Generalized recently: {generalizationReport.generalizedRecently.join(" · ")}
            </Text>
          </View>
        ) : null}
        {generalizationReport.newPlaceHeld.length ? (
          <View style={styles.insightStrip}>
            <Text style={styles.insightText}>
              New place held: {generalizationReport.newPlaceHeld.join(" · ")}
            </Text>
          </View>
        ) : null}
        {generalizationReport.newPlaceNeedsSupport.length ? (
          <View style={styles.insightStrip}>
            <Text style={styles.insightText}>
              New place still needs scaffolding: {generalizationReport.newPlaceNeedsSupport.join(" · ")}
            </Text>
          </View>
        ) : null}
        {generalizationReport.longestHomeOnly.length ? (
          <View style={styles.recommendCard}>
            <Text style={styles.recommendLabel}>Home-only for the longest</Text>
            <View style={styles.memoryRow}>
              {generalizationReport.longestHomeOnly.map((item) => (
                <Pressable
                  key={`${item.routineId}:${item.stepTitle || item.title}`}
                  onPress={() => openHomeOnlySkill(item)}
                  style={[styles.memoryPillSoft, styles.linkPill]}
                >
                  <Text style={styles.memoryPillSoftText}>{item.title}</Text>
                  {!!item.stepTitle ? (
                    <Text style={styles.linkPillMeta} numberOfLines={1}>
                      {item.stepTitle}
                    </Text>
                  ) : null}
                </Pressable>
              ))}
            </View>
            <Text style={styles.recommendText}>
              Tap one to jump into Step Mastery and help it spread into one new place.
            </Text>
          </View>
        ) : null}
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Today Missions</Text>

        {todayCards.length === 0 ? (
          <Text style={styles.empty}>No mission progress has been recorded yet today.</Text>
        ) : (
          <View style={styles.list}>
            {todayCards.map((card) => (
              <View key={card.id} style={styles.missionRow}>
                <View style={styles.missionCopy}>
                  <Text style={styles.missionTitle}>{card.title}</Text>
                  <Text style={styles.missionMeta}>
                    {card.doneSteps}/{card.totalSteps} steps completed
                    {card.totalMinutes > 0 ? ` � ${card.totalMinutes} min planned` : ""}
                  </Text>
                  {card.activeStepTitle ? (
                    <Text style={styles.missionHint}>Current step: {card.activeStepTitle}</Text>
                  ) : null}
                </View>

                <View
                  style={[
                    styles.statusPill,
                    card.status === "done"
                      ? styles.statusDone
                      : card.status === "active"
                        ? styles.statusProgress
                        : styles.statusIdle,
                  ]}
                >
                  <Text
                    style={[
                      styles.statusPillText,
                      card.status === "done"
                        ? styles.statusDoneText
                        : card.status === "active"
                          ? styles.statusProgressText
                          : styles.statusIdleText,
                    ]}
                  >
                    {card.status === "done"
                      ? "Completed"
                      : card.status === "active"
                        ? "In Progress"
                        : "Not Started"}
                  </Text>
                </View>
              </View>
            ))}
          </View>
        )}
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Routine Growth</Text>
        <View style={styles.filterRow}>
          {[
            { key: "all", label: "All" },
            { key: "worked_well", label: "Worked well" },
            { key: "needed_support", label: "Needed support" },
          ].map((option) => {
            const selected = generalizationOutcomeFilter === option.key;
            return (
              <Pressable
                key={option.key}
                style={[
                  styles.filterChip,
                  selected ? styles.filterChipActive : styles.filterChipInactive,
                ]}
                onPress={() =>
                  setGeneralizationOutcomeFilter(
                    option.key as "all" | "worked_well" | "needed_support"
                  )
                }
              >
                <Text
                  style={[
                    styles.filterChipText,
                    selected ? styles.filterChipTextActive : styles.filterChipTextInactive,
                  ]}
                >
                  {option.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <View style={styles.filterRow}>
          {[
            { key: "all", label: "Any place" },
            { key: "school", label: "School only" },
            { key: "community", label: "Community only" },
            { key: "both", label: "School + Community" },
          ].map((option) => {
            const selected = placeTypeFilter === option.key;
            return (
              <Pressable
                key={option.key}
                style={[
                  styles.filterChip,
                  selected ? styles.filterChipActive : styles.filterChipInactive,
                ]}
                onPress={() =>
                  setPlaceTypeFilter(
                    option.key as "all" | "school" | "community" | "both"
                  )
                }
              >
                <Text
                  style={[
                    styles.filterChipText,
                    selected ? styles.filterChipTextActive : styles.filterChipTextInactive,
                  ]}
                >
                  {option.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {filteredRoutineProgress.length === 0 ? (
          <Text style={styles.empty}>Routine sessions will appear here once play sessions are logged.</Text>
        ) : (
          <View style={styles.list}>
            {filteredRoutineProgress.map((row) => (
              <View key={row.routineId} style={styles.routineRow}>
                {(() => {
                  const routineOverrides = overrideByRoutine.get(row.routineId) ?? [];
                  const latestOverride = routineOverrides[0];
                  return (
                    <>
                <View style={styles.missionCopy}>
                  <Text style={styles.missionTitle}>{row.title}</Text>
                  <Text style={styles.missionMeta}>
                    {row.completedDays}/{row.assignedDays} assigned days completed
                  </Text>
                  {getSupportBadgeTone(row) ? (
                    <View
                      style={[
                        styles.statusPill,
                        getSupportBadgeTone(row)!.box,
                        { alignSelf: "flex-start", marginTop: 6 },
                      ]}
                    >
                      <Text
                        style={[
                          styles.statusPillText,
                          getSupportBadgeTone(row)!.text,
                        ]}
                      >
                        {getSupportBadgeTone(row)!.label}
                      </Text>
                    </View>
                  ) : null}
                  <Text style={styles.missionHint}>
                    This week: {row.completedThisWeek}/{row.assignedThisWeek} days � Streak: {row.streakDays} day{row.streakDays === 1 ? "" : "s"}
                  </Text>
                  <Text style={styles.missionHint}>
                    All-time completion {formatPercent(row.completionRate)} � Independence {formatPercent(row.independenceRate)}
                  </Text>
                  <Text style={styles.missionHint}>
                    Step wins: {row.independentSteps}/{row.totalStepCompletions} independent � Supported steps {row.supportedSteps}
                  </Text>
                  {row.hardestStepTitle ? (
                    <Text style={styles.missionHint}>Hardest step right now: {row.hardestStepTitle}</Text>
                  ) : null}
                  {row.mostIndependentStepTitle ? (
                    <Text style={styles.missionHint}>Strongest step: {row.mostIndependentStepTitle}</Text>
                  ) : null}
                  {row.masteredStepTitle ? (
                    <Text style={styles.missionHint}>Mastered step: {row.masteredStepTitle}</Text>
                  ) : null}
                  {row.fadingStepTitle ? (
                    <Text style={styles.missionHint}>Support fading on: {row.fadingStepTitle}</Text>
                  ) : null}
                  {row.needsHelpStepTitle ? (
                    <Text style={styles.missionHint}>Bring help back on: {row.needsHelpStepTitle}</Text>
                  ) : null}
                  {latestOverride ? (
                    <View
                      style={[
                        styles.statusPill,
                        styles.statusIdle,
                        { alignSelf: "flex-start", marginTop: 6 },
                      ]}
                    >
                      <Text style={[styles.statusPillText, styles.statusIdleText]}>
                        {formatOverrideMode(latestOverride.mode)}
                        {latestOverride.stepTitle ? ` · ${latestOverride.stepTitle}` : ""}
                      </Text>
                    </View>
                  ) : null}
                  {latestOverride?.caregiverNote ? (
                    <Text style={styles.missionHint}>Override note: {latestOverride.caregiverNote}</Text>
                  ) : null}
                  {(() => {
                    const hasSchoolPlaces = Boolean(latestOverride?.observedSchoolExamples?.length);
                    const hasCommunityPlaces = Boolean(latestOverride?.observedCommunityExamples?.length);
                    if (!hasSchoolPlaces && !hasCommunityPlaces) return null;
                    const label = hasSchoolPlaces && hasCommunityPlaces
                      ? "School + Community"
                      : hasSchoolPlaces
                        ? "School Places"
                        : "Community Places";
                    return (
                      <View
                        style={[
                          styles.statusPill,
                          styles.statusProgress,
                          { alignSelf: "flex-start", marginTop: 6 },
                        ]}
                      >
                        <Text style={[styles.statusPillText, styles.statusProgressText]}>{label}</Text>
                      </View>
                    );
                  })()}
                  {Array.isArray(latestOverride?.observedSchoolExamples) &&
                  latestOverride.observedSchoolExamples.length ? (
                    <Text style={styles.missionHint}>
                      School examples: {latestOverride.observedSchoolExamples.join(", ")}
                    </Text>
                  ) : null}
                  {Array.isArray(latestOverride?.observedCommunityExamples) &&
                  latestOverride.observedCommunityExamples.length ? (
                    <Text style={styles.missionHint}>
                      Community examples: {latestOverride.observedCommunityExamples.join(", ")}
                    </Text>
                  ) : null}
                  {latestOverride?.stepTitle ? (
                    <Text style={styles.missionHint}>
                      Best next place to try:{" "}
                      {pickBestNextPlace(
                        latestOverride.stepTitle,
                        Array.isArray(latestOverride?.observedSchoolExamples)
                          ? latestOverride.observedSchoolExamples
                          : [],
                        Array.isArray(latestOverride?.observedCommunityExamples)
                          ? latestOverride.observedCommunityExamples
                          : []
                      )}
                    </Text>
                  ) : null}
                  {!!formatGeneralizationOutcome(latestOverride?.generalizationOutcome) ? (
                    <Text style={styles.missionHint}>
                      {formatGeneralizationOutcome(latestOverride?.generalizationOutcome)}
                    </Text>
                  ) : null}
                  {(() => {
                    const latestPlace =
                      latestOverride?.observedSchoolExamples?.[0] ||
                      latestOverride?.observedCommunityExamples?.[0];
                    if (
                      latestOverride?.generalizationOutcome !== "needed_support" ||
                      !latestOverride?.stepId ||
                      !latestPlace
                    ) {
                      return null;
                    }
                    const supportCount =
                      state.supportPlaceCounts[
                        `${row.routineId}:${latestOverride.stepId}:${latestPlace.toLowerCase()}`
                      ] || 0;
                    if (supportCount < 2) return null;
                    return (
                      <Text style={styles.missionHint}>
                        This place has needed support {supportCount} times.
                      </Text>
                    );
                  })()}
                  {row.rememberedContextLabel ? (
                    <Text style={styles.missionHint}>Remembered in: {row.rememberedContextLabel}</Text>
                  ) : null}
                  {row.rememberedContextLabel === "Generalizing now" ? (
                    <View
                      style={[
                        styles.statusPill,
                        styles.statusProgress,
                        { alignSelf: "flex-start", marginTop: 6 },
                      ]}
                    >
                      <Text style={[styles.statusPillText, styles.statusProgressText]}>
                        Generalizing now
                      </Text>
                    </View>
                  ) : null}
                  {row.topSupportTags.includes("remembered_refreshing") ? (
                    <View
                      style={[
                        styles.statusPill,
                        styles.statusIdle,
                        { alignSelf: "flex-start", marginTop: 6 },
                      ]}
                    >
                      <Text style={[styles.statusPillText, styles.statusIdleText]}>
                        Needs refreshing
                      </Text>
                    </View>
                  ) : null}
                  {row.topSupportTags.includes("remembered_removed") ? (
                    <View
                      style={[
                        styles.statusPill,
                        styles.statusIdle,
                        { alignSelf: "flex-start", marginTop: 6 },
                      ]}
                    >
                      <Text style={[styles.statusPillText, styles.statusIdleText]}>
                        Remembered removed
                      </Text>
                    </View>
                  ) : null}
                  {row.topSupportTags.length > 0 ? (
                    <Text style={styles.missionHint}>
                      Common support: {row.topSupportTags.map(formatSupportTag).join(" � ")}
                    </Text>
                  ) : null}
                  <View style={styles.recommendCard}>
                    <Text style={styles.recommendLabel}>Recommended next action</Text>
                    <Text style={styles.recommendText}>{row.recommendedAction}</Text>
                  </View>
                  <View style={styles.actionRow}>
                    <Pressable
                      style={[
                        styles.actionBtn,
                        !canEditHardestStep(row) && styles.actionBtnDisabled,
                      ]}
                      onPress={() => editHardestStep(row)}
                      disabled={!canEditHardestStep(row)}
                    >
                      <Text style={styles.actionBtnText}>Edit Hardest Step</Text>
                    </Pressable>
                    <Pressable
                      style={[styles.actionBtn, styles.actionBtnSecondary]}
                      onPress={() => openRoutineEditor(row)}
                    >
                      <Text style={[styles.actionBtnText, styles.actionBtnSecondaryText]}>
                        Open Routine
                      </Text>
                    </Pressable>
                    <Pressable
                      style={[styles.actionBtn, styles.actionBtnSecondary]}
                      onPress={() => previewRoutine(row)}
                    >
                      <Text style={[styles.actionBtnText, styles.actionBtnSecondaryText]}>
                        Preview
                      </Text>
                    </Pressable>
                  </View>
                  <Text style={styles.missionHint}>
                    {row.lastCompletedAt
                      ? `Last completed ${new Date(row.lastCompletedAt).toLocaleDateString()}`
                      : row.lastSessionAt
                        ? `Last used ${new Date(row.lastSessionAt).toLocaleDateString()}`
                        : "No completed session timestamp yet"}
                  </Text>
                </View>

                <View style={styles.healthPill}>
                  <Text style={styles.healthPillText}>{getRoutineHealthLabel(row)}</Text>
                </View>
                    </>
                  );
                })()}
              </View>
            ))}
          </View>
        )}
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Last 7 Days</Text>
        <Text style={styles.weekSummary}>
          {weeklyCompleted}/{weeklyAssigned} missions completed this week.
        </Text>

        <View style={styles.list}>
          {weeklyRollup.map((day) => (
            <View key={day.dayKey} style={styles.weekRow}>
              <View style={styles.missionCopy}>
                <Text style={styles.weekTitle}>{formatShortDay(day.dayKey)}</Text>
                <Text style={styles.weekMeta}>
                  Missions {day.completedMissions}/{day.totalMissions} � Steps {day.completedSteps}/{day.totalSteps}
                </Text>
              </View>

              <Text style={styles.weekStatus}>
                {day.totalMissions === 0
                  ? "No plan"
                  : day.completedMissions === day.totalMissions
                    ? "Complete"
                    : day.activeMissions > 0
                      ? "Active"
                      : "Partial"}
              </Text>
            </View>
          ))}
        </View>
      </View>

      <Pressable style={styles.backBtn} onPress={() => router.replace("/caregiver" as never)}>
        <Text style={styles.backBtnText}>Back to Caregiver</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 16,
    paddingBottom: 28,
    backgroundColor: "#F8FAFC",
  },

  topRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },

  headerActions: {
    gap: 8,
    alignItems: "flex-end",
  },

  headerCopy: {
    flex: 1,
  },

  title: {
    fontSize: 24,
    fontWeight: "900",
    color: "#0F172A",
  },

  sub: {
    marginTop: 4,
    color: "#475569",
    fontWeight: "700",
    lineHeight: 18,
  },

  refreshBtn: {
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: "#E2E8F0",
  },

  refreshBtnText: {
    color: "#0F172A",
    fontWeight: "900",
  },

  card: {
    marginTop: 12,
    padding: 14,
    borderRadius: 18,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },

  cardTitle: {
    fontSize: 16,
    fontWeight: "900",
    color: "#0F172A",
  },

  metricGrid: {
    marginTop: 12,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },

  metricBox: {
    width: "47%",
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#DBEAFE",
    backgroundColor: "#F8FBFF",
  },

  metricValue: {
    fontSize: 22,
    fontWeight: "900",
    color: "#0F172A",
  },

  metricLabel: {
    marginTop: 4,
    fontSize: 12,
    fontWeight: "800",
    color: "#64748B",
  },

  insightStrip: {
    marginTop: 12,
    padding: 12,
    borderRadius: 14,
    backgroundColor: "#EFF6FF",
  },

  insightText: {
    color: "#1D4ED8",
    fontWeight: "800",
    lineHeight: 18,
  },

  memorySummary: {
    marginTop: 8,
    color: "#475569",
    fontWeight: "700",
    lineHeight: 20,
  },

  memoryRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 12,
  },

  memoryPill: {
    backgroundColor: "#ECFDF5",
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },

  memoryPillText: {
    color: "#047857",
    fontWeight: "900",
    fontSize: 12,
  },

  memoryPillSoft: {
    backgroundColor: "#F8FAFC",
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },

  memoryPillSoftText: {
    color: "#475569",
    fontWeight: "800",
    fontSize: 12,
  },

  storyInsightCard: {
    padding: 10,
    borderRadius: 12,
    backgroundColor: "#FFF7ED",
    borderWidth: 1,
    borderColor: "#FED7AA",
  },

  list: {
    marginTop: 12,
    gap: 10,
  },

  missionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#F8FAFC",
  },

  routineRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#FFFBEB",
  },

  missionCopy: {
    flex: 1,
  },

  missionTitle: {
    fontSize: 15,
    fontWeight: "900",
    color: "#0F172A",
  },

  missionMeta: {
    marginTop: 4,
    fontSize: 12,
    fontWeight: "700",
    color: "#64748B",
  },

  missionHint: {
    marginTop: 4,
    fontSize: 12,
    fontWeight: "700",
    color: "#475569",
  },

  recommendCard: {
    marginTop: 8,
    padding: 10,
    borderRadius: 12,
    backgroundColor: "#EFF6FF",
    borderWidth: 1,
    borderColor: "#BFDBFE",
  },
  linkPill: {
    minWidth: 132,
  },
  linkPillMeta: {
    color: "#2563EB",
    fontSize: 10,
    fontWeight: "800",
    marginTop: 2,
  },

  recommendLabel: {
    fontSize: 11,
    fontWeight: "900",
    color: "#1D4ED8",
  },

  recommendText: {
    marginTop: 4,
    color: "#1E3A8A",
    fontWeight: "800",
    lineHeight: 18,
  },

  actionRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 10,
  },

  actionBtn: {
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: "#0F172A",
  },

  actionBtnSecondary: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#CBD5E1",
  },

  actionBtnDisabled: {
    opacity: 0.45,
  },

  actionBtnText: {
    color: "#FFFFFF",
    fontWeight: "900",
    fontSize: 12,
  },

  actionBtnSecondaryText: {
    color: "#334155",
  },

  filterRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 10,
    marginBottom: 6,
  },

  filterChip: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1,
  },

  filterChipActive: {
    backgroundColor: "#DBEAFE",
    borderColor: "#93C5FD",
  },

  filterChipInactive: {
    backgroundColor: "#FFFFFF",
    borderColor: "#CBD5E1",
  },

  filterChipText: {
    fontSize: 12,
    fontWeight: "900",
  },

  filterChipTextActive: {
    color: "#1D4ED8",
  },

  filterChipTextInactive: {
    color: "#475569",
  },

  statusPill: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 999,
    borderWidth: 1,
  },

  statusPillText: {
    fontSize: 11,
    fontWeight: "900",
  },

  statusIdle: {
    backgroundColor: "#F1F5F9",
    borderColor: "#CBD5E1",
  },

  statusProgress: {
    backgroundColor: "#EEF2FF",
    borderColor: "#C7D2FE",
  },

  statusDone: {
    backgroundColor: "#ECFDF5",
    borderColor: "#A7F3D0",
  },

  statusIdleText: {
    color: "#64748B",
  },

  statusProgressText: {
    color: "#4338CA",
  },

  statusDoneText: {
    color: "#047857",
  },

  healthPill: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 999,
    backgroundColor: "#FEF3C7",
  },

  healthPillText: {
    fontSize: 11,
    fontWeight: "900",
    color: "#92400E",
  },

  weekSummary: {
    marginTop: 6,
    color: "#64748B",
    fontWeight: "700",
  },

  weekRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#F8FAFC",
  },

  weekTitle: {
    fontSize: 14,
    fontWeight: "900",
    color: "#0F172A",
  },

  weekMeta: {
    marginTop: 4,
    fontSize: 12,
    fontWeight: "700",
    color: "#64748B",
  },

  weekStatus: {
    fontSize: 12,
    fontWeight: "900",
    color: "#334155",
  },

  empty: {
    marginTop: 12,
    color: "#64748B",
    fontWeight: "700",
    lineHeight: 18,
  },

  backBtn: {
    marginTop: 14,
    paddingVertical: 14,
    borderRadius: 16,
    alignItems: "center",
    backgroundColor: "#0F172A",
  },

  backBtnText: {
    color: "#FFFFFF",
    fontWeight: "900",
  },
});
