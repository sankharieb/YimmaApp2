import AsyncStorage from "@react-native-async-storage/async-storage";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { loadRoutineSpineSnapshot } from "../../domain/routineSpine";
import {
  buildCaregiverStepInsights,
  buildRememberedSkillShelf,
  formatRememberedContext,
  type CaregiverRoutineInsightGroup,
  type RememberedSkillShelfItem,
} from "../../domain/independenceSpine";
import {
  clearStepSupportOverride,
  saveStepSupportOverride,
  type GeneralizationOutcome,
  type ObservedContext,
  type StepSupportOverrideMode,
} from "../../domain/independenceOverrides";
import type { YimmaPromptLevel } from "../../domain/coreSpine";

type ScreenState = {
  groups: CaregiverRoutineInsightGroup[];
  rememberedSkills: RememberedSkillShelfItem[];
  supportPlaceCounts: Record<string, number>;
};

const GENERALIZATION_SUPPORT_MEMORY_KEY = "yimma.generalizationSupportPlace.v1";

function formatPrompt(level: YimmaPromptLevel) {
  switch (level) {
    case "independent":
      return "Independent";
    case "visual":
      return "Visual";
    case "verbal":
      return "Verbal";
    case "gesture":
      return "Gesture";
    case "partial_physical":
      return "Partial physical";
    case "full_physical":
      return "Full physical";
    default:
      return level;
  }
}

function formatWhen(timestamp: number) {
  return new Date(timestamp).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

function formatExactWhen(timestamp: number) {
  return new Date(timestamp).toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function modeLabel(mode: StepSupportOverrideMode) {
  switch (mode) {
    case "hold_support":
      return "Hold support";
    case "fade_now":
      return "Fade now";
    case "independent_now":
      return "Independent now";
    case "remembered_now":
      return "Remembered now";
    default:
      return "Follow Yimma";
  }
}

function pickBestNextPlace(stepTitle: string, schoolExamples: string[], communityExamples: string[]) {
  const text = String(stepTitle || "").toLowerCase();
  const used = new Set([...schoolExamples, ...communityExamples].map((item) => item.toLowerCase()));
  const schoolOptions = [...SCHOOL_EXAMPLES];
  const communityOptions = [...COMMUNITY_EXAMPLES];
  const nextUnused = (options: readonly string[]) =>
    options.find((item) => !used.has(item.toLowerCase())) || options[0] || "";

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

function promptStrength(level: YimmaPromptLevel) {
  switch (level) {
    case "independent":
      return 1;
    case "visual":
      return 0.82;
    case "verbal":
      return 0.66;
    case "gesture":
      return 0.5;
    case "partial_physical":
      return 0.34;
    case "full_physical":
      return 0.2;
    default:
      return 0.5;
  }
}

const SCHOOL_EXAMPLES = ["Classroom", "Bathroom", "Cafeteria", "Hallway"] as const;
const COMMUNITY_EXAMPLES = ["Store", "Clinic", "Bus", "Library"] as const;
const GENERALIZATION_OUTCOMES: GeneralizationOutcome[] = ["worked_well", "needed_support"];

function formatGeneralizationOutcome(outcome?: GeneralizationOutcome) {
  if (outcome === "worked_well") return "Worked well here";
  if (outcome === "needed_support") return "Still needed support here";
  return "";
}

export default function CaregiverIndependenceScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    focusRoutineId?: string;
    focusRoutineTitle?: string;
    focusStepTitle?: string;
  }>();
  const [refreshing, setRefreshing] = useState(false);
  const [savingKey, setSavingKey] = useState("");
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [observedContextDrafts, setObservedContextDrafts] = useState<Record<string, ObservedContext[]>>({});
  const [schoolExampleDrafts, setSchoolExampleDrafts] = useState<Record<string, string[]>>({});
  const [communityExampleDrafts, setCommunityExampleDrafts] = useState<Record<string, string[]>>({});
  const [generalizationOutcomeDrafts, setGeneralizationOutcomeDrafts] = useState<Record<string, GeneralizationOutcome | "">>({});
  const [selectedTimelineEntry, setSelectedTimelineEntry] = useState<Record<string, string>>({});
  const [state, setState] = useState<ScreenState>({ groups: [], rememberedSkills: [], supportPlaceCounts: {} });
  const scrollRef = useRef<ScrollView | null>(null);
  const stepLayoutRef = useRef<Record<string, number>>({});
  const placeLayoutRef = useRef<Record<string, number>>({});
  const focusScrollDoneRef = useRef("");
  const [focusedDetailExpanded, setFocusedDetailExpanded] = useState(false);
  const [pulsingPlaceSection, setPulsingPlaceSection] = useState("");

  const loadData = useCallback(async () => {
    const snapshot = await loadRoutineSpineSnapshot();
    const [groups, rememberedSkills, supportCountsRaw] = await Promise.all([
      buildCaregiverStepInsights(snapshot.routines),
      buildRememberedSkillShelf(snapshot.routines),
      AsyncStorage.getItem(GENERALIZATION_SUPPORT_MEMORY_KEY),
    ]);
    const supportPlaceCounts =
      supportCountsRaw && typeof supportCountsRaw === "string"
        ? ((JSON.parse(supportCountsRaw) as { counts?: Record<string, number> }).counts ?? {})
        : {};
    setState({ groups, rememberedSkills, supportPlaceCounts });
    setNoteDrafts((current) => {
      const next = { ...current };
      groups.forEach((group) => {
        group.steps.forEach((step) => {
          const key = `${step.routineId}::${step.stepId}`;
          if (!(key in next)) {
            next[key] = step.override?.caregiverNote || "";
          }
        });
      });
      return next;
    });
    setObservedContextDrafts((current) => {
      const next = { ...current };
      groups.forEach((group) => {
        group.steps.forEach((step) => {
          const key = `${step.routineId}::${step.stepId}`;
          if (!(key in next)) {
            next[key] = Array.isArray(step.override?.observedContexts) ? step.override.observedContexts : [];
          }
        });
      });
      return next;
    });
    setSchoolExampleDrafts((current) => {
      const next = { ...current };
      groups.forEach((group) => {
        group.steps.forEach((step) => {
          const key = `${step.routineId}::${step.stepId}`;
          if (!(key in next)) {
            next[key] = Array.isArray(step.override?.observedSchoolExamples)
              ? step.override.observedSchoolExamples
              : [];
          }
        });
      });
      return next;
    });
    setCommunityExampleDrafts((current) => {
      const next = { ...current };
      groups.forEach((group) => {
        group.steps.forEach((step) => {
          const key = `${step.routineId}::${step.stepId}`;
          if (!(key in next)) {
            next[key] = Array.isArray(step.override?.observedCommunityExamples)
              ? step.override.observedCommunityExamples
              : [];
          }
        });
      });
      return next;
    });
    setGeneralizationOutcomeDrafts((current) => {
      const next = { ...current };
      groups.forEach((group) => {
        group.steps.forEach((step) => {
          const key = `${step.routineId}::${step.stepId}`;
          if (!(key in next)) {
            next[key] = step.override?.generalizationOutcome || "";
          }
        });
      });
      return next;
    });
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData])
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await loadData();
    } finally {
      setRefreshing(false);
    }
  }, [loadData]);

  const allSteps = useMemo(
    () => state.groups.reduce((sum, group) => sum + group.steps.length, 0),
    [state.groups]
  );
  const rememberedByRoutine = useMemo(() => {
    const map = new Map<string, RememberedSkillShelfItem[]>();
    state.rememberedSkills.forEach((item) => {
      const current = map.get(item.routineId) || [];
      current.push(item);
      map.set(item.routineId, current);
    });
    return map;
  }, [state.rememberedSkills]);
  const focusRoutineId = String(params.focusRoutineId || "").trim();
  const focusRoutineTitle = String(params.focusRoutineTitle || "").trim();
  const focusStepTitle = String(params.focusStepTitle || "").trim();
  const focusedStepKey = useMemo(() => {
    if (!focusRoutineId || !focusStepTitle) return "";
    const matchedGroup = state.groups.find((group) => group.routineId === focusRoutineId);
    const matchedStep = matchedGroup?.steps.find((step) => step.stepTitle === focusStepTitle);
    return matchedStep ? `${matchedStep.routineId}::${matchedStep.stepId}` : "";
  }, [focusRoutineId, focusStepTitle, state.groups]);

  useEffect(() => {
    if (!focusedStepKey) return;
    const y = stepLayoutRef.current[focusedStepKey];
    if (typeof y !== "number") return;
    if (focusScrollDoneRef.current === focusedStepKey) return;
    const timer = setTimeout(() => {
      scrollRef.current?.scrollTo({ y: Math.max(0, y - 24), animated: true });
      focusScrollDoneRef.current = focusedStepKey;
    }, 180);
    return () => clearTimeout(timer);
  }, [focusedStepKey]);

  useEffect(() => {
    if (!focusedStepKey) return;
    const matchedGroup = state.groups.find((group) => group.routineId === focusRoutineId);
    const matchedStep = matchedGroup?.steps.find((step) => `${step.routineId}::${step.stepId}` === focusedStepKey);
    const latestEntry = matchedStep?.timeline[0];
    if (!latestEntry) return;
    setSelectedTimelineEntry((current) => ({
      ...current,
      [focusedStepKey]: latestEntry.id,
    }));
    setFocusedDetailExpanded(true);
    const timer = setTimeout(() => {
      setFocusedDetailExpanded(false);
    }, 1800);
    return () => clearTimeout(timer);
  }, [focusedStepKey, focusRoutineId, state.groups]);

  const jumpToSavedPlaceExamples = useCallback((stepKey: string, target: "school" | "community") => {
    const y = placeLayoutRef.current[`${stepKey}::${target}`];
    if (typeof y !== "number") return;
    setPulsingPlaceSection(`${stepKey}::${target}`);
    scrollRef.current?.scrollTo({ y: Math.max(0, y - 24), animated: true });
  }, []);

  useEffect(() => {
    if (!pulsingPlaceSection) return;
    const timer = setTimeout(() => {
      setPulsingPlaceSection("");
    }, 1400);
    return () => clearTimeout(timer);
  }, [pulsingPlaceSection]);

  const applyOverride = useCallback(
    async (args: {
      routineId: string;
      stepId: string;
      stepTitle: string;
      mode: StepSupportOverrideMode;
      promptLevel?: YimmaPromptLevel;
      caregiverNote?: string;
      observedContexts?: ObservedContext[];
      observedSchoolExamples?: string[];
      observedCommunityExamples?: string[];
      generalizationOutcome?: GeneralizationOutcome;
    }) => {
      const key = `${args.routineId}::${args.stepId}::${args.mode}`;
      setSavingKey(key);
      try {
        if (args.mode === "follow_yimma") {
          await clearStepSupportOverride(args.routineId, args.stepId);
        } else {
          await saveStepSupportOverride({
            routineId: args.routineId,
            stepId: args.stepId,
            stepTitle: args.stepTitle,
            mode: args.mode,
            promptLevel: args.promptLevel,
            caregiverNote: args.caregiverNote?.trim() || undefined,
            observedContexts: args.observedContexts?.length ? args.observedContexts : undefined,
            observedSchoolExamples: args.observedSchoolExamples?.length
              ? args.observedSchoolExamples
              : undefined,
            observedCommunityExamples: args.observedCommunityExamples?.length
              ? args.observedCommunityExamples
              : undefined,
            generalizationOutcome: args.generalizationOutcome,
          });
        }
        await loadData();
      } finally {
        setSavingKey("");
      }
    },
    [loadData]
  );

  return (
    <ScrollView
      ref={scrollRef}
      contentContainerStyle={styles.container}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
    >
      <View style={styles.header}>
        <Text style={styles.title}>Step Mastery Timeline</Text>
        <Text style={styles.sub}>
          See how Yimma is fading support step by step, why it changed, where a caregiver has taken over, and how independence is growing over time.
        </Text>
        {!!focusRoutineId && (
          <View style={styles.focusBanner}>
            <Text style={styles.focusBannerTitle}>Opened from Home-only report</Text>
            <Text style={styles.focusBannerText}>
              {focusRoutineTitle || "This routine"} has been staying strongest at home.
              {!!focusStepTitle ? ` Start with ${focusStepTitle}.` : " This is a good place to plan the next setting."}
            </Text>
          </View>
        )}
      </View>

      <View style={styles.summaryCard}>
        <Text style={styles.summaryLabel}>Tracked steps</Text>
        <Text style={styles.summaryValue}>{allSteps}</Text>
        <Text style={styles.summaryHint}>
          Manual overrides are applied on the next mission run and stay in place until you return the step to Follow Yimma.
        </Text>
        {!!state.rememberedSkills.length && (
          <View style={styles.summaryRememberedBox}>
            <Text style={styles.summaryRememberedTitle}>Skills now remembered</Text>
            <Text style={styles.summaryRememberedBody}>
              {state.rememberedSkills
                .map((item) =>
                  item.rememberedContext
                    ? `${item.stepTitle} (${formatRememberedContext(item.rememberedContext)})`
                    : item.stepTitle
                )
                .join(" · ")}
            </Text>
          </View>
        )}
      </View>

      {state.groups.map((group) => (
        <View
          key={group.routineId}
          style={[
            styles.routineCard,
            focusRoutineId === group.routineId && styles.routineCardFocused,
          ]}
        >
          <Text style={styles.routineTitle}>{group.routineTitle}</Text>
          <Text style={styles.routineSub}>{group.steps.length} tracked steps</Text>
          {!!rememberedByRoutine.get(group.routineId)?.length && (
            <View style={styles.rememberedBox}>
              <Text style={styles.timelineTitle}>Skills now remembered</Text>
              <View style={styles.rememberedRow}>
                {rememberedByRoutine.get(group.routineId)?.map((item) => (
                  <View key={item.id} style={styles.rememberedPill}>
                    <Text style={styles.rememberedPillTitle}>{item.stepTitle}</Text>
                    <Text style={styles.rememberedPillBody}>
                      {item.mode === "independent_ready"
                        ? "Child now remembers this step with independence."
                        : item.mode === "fade_support"
                          ? "Child is remembering this step with lighter prompting."
                          : "Child is beginning to remember this step."}
                    </Text>
                    {item.rememberedContext ? (
                      <Text style={styles.rememberedPillMeta}>
                        Remembered in: {formatRememberedContext(item.rememberedContext)}
                      </Text>
                    ) : null}
                  </View>
                ))}
              </View>
            </View>
          )}

          <View style={styles.stepList}>
            {group.steps.map((step) => {
              const noteKey = `${step.routineId}::${step.stepId}`;
              const noteDraft = noteDrafts[noteKey] ?? "";
              const observedContexts = observedContextDrafts[noteKey] ?? [];
              const schoolExamples = schoolExampleDrafts[noteKey] ?? [];
              const communityExamples = communityExampleDrafts[noteKey] ?? [];
              const generalizationOutcome = generalizationOutcomeDrafts[noteKey] ?? "";
              const stepKey = `${step.routineId}::${step.stepId}`;
              const focusedStep = stepKey === focusedStepKey;
              const selectedEntryId = selectedTimelineEntry[noteKey] || (focusedStep ? step.timeline[0]?.id : "");
              const selectedEntry =
                step.timeline.find((entry) => entry.id === selectedEntryId) ?? step.timeline[0] ?? null;
              const showGeneralizationNudge =
                step.rememberedContext === "home_only" && step.timeline.length >= 4;

              return (
                <View
                  key={step.stepId}
                  style={[styles.stepCard, focusedStep && styles.stepCardFocused]}
                  onLayout={(event) => {
                    stepLayoutRef.current[stepKey] = event.nativeEvent.layout.y;
                  }}
                >
                  <Text style={styles.stepTitle}>{step.stepTitle}</Text>
                  {focusedStep ? (
                    <View style={styles.focusedStepPill}>
                      <Text style={styles.focusedStepPillText}>Focused from report</Text>
                    </View>
                  ) : null}
                  <Text style={styles.stepMeta}>
                    Current support: {formatPrompt(step.currentPromptLevel)} | Suggested: {formatPrompt(step.plan.recommendedPromptLevel)}
                  </Text>
                  <Text style={styles.stepWhy}>{step.whyChanged}</Text>
                  {showGeneralizationNudge ? (
                    <Text style={styles.generalizationNudge}>
                      Generalization nudge: this skill still looks strongest at home. Let Yimma practice it in one new setting next.
                    </Text>
                  ) : null}

                  {step.override ? (
                    <View style={styles.overridePill}>
                      <Text style={styles.overridePillText}>
                        Override active: {modeLabel(step.override.mode)}
                        {step.override.promptLevel ? ` | ${formatPrompt(step.override.promptLevel)}` : ""}
                      </Text>
                    </View>
                  ) : null}

                  {step.override?.caregiverNote ? (
                    <Text style={styles.overrideNote}>Caregiver note: {step.override.caregiverNote}</Text>
                  ) : null}

                  <View style={styles.graphBox}>
                    <Text style={styles.timelineTitle}>Mastery over time</Text>
                    <View style={styles.graphRow}>
                      {step.timeline.length ? (
                        step.timeline
                          .slice()
                          .reverse()
                          .map((entry) => (
                            <Pressable
                              key={`bar-${entry.id}`}
                              style={styles.graphBarWrap}
                              onPress={() =>
                                setSelectedTimelineEntry((current) => ({
                                  ...current,
                                  [noteKey]: entry.id,
                                }))
                              }
                            >
                              <View
                                style={[
                                  styles.graphBar,
                                  {
                                    height: Math.max(14, Math.round(60 * promptStrength(entry.promptLevel))),
                                    backgroundColor:
                                      entry.promptLevel === "independent"
                                        ? "#10B981"
                                        : entry.promptLevel === "visual"
                                          ? "#6366F1"
                                          : entry.promptLevel === "verbal"
                                            ? "#F59E0B"
                                            : "#F97316",
                                    opacity: selectedEntry?.id === entry.id ? 1 : 0.55,
                                    borderWidth: selectedEntry?.id === entry.id ? 2 : 0,
                                    borderColor: selectedEntry?.id === entry.id ? "#0F172A" : "transparent",
                                  },
                                ]}
                              />
                            </Pressable>
                          ))
                      ) : (
                        <Text style={styles.empty}>No mastery bars yet.</Text>
                      )}
                    </View>
                    {selectedEntry ? (
                      <View
                        style={[
                          styles.graphDetailBox,
                          focusedStep && focusedDetailExpanded && styles.graphDetailBoxFocused,
                        ]}
                      >
                        <Text style={styles.graphDetailTitle}>
                          {formatWhen(selectedEntry.timestamp)} · {formatPrompt(selectedEntry.promptLevel)}
                        </Text>
                        <Text style={styles.graphDetailBody}>{selectedEntry.reason}</Text>
                        {selectedEntry.supportTags.includes("remembered_refreshing") ? (
                          <Text style={styles.graphDetailBody}>
                            Needs refreshing: support came back on this step once, so Yimma is watching it closely.
                          </Text>
                        ) : null}
                        {selectedEntry.supportTags.includes("remembered_removed") ? (
                          <Text style={styles.graphDetailBody}>
                            Remembered status was removed because support started coming back on this step.
                          </Text>
                        ) : null}
                        {step.override?.mode === "remembered_now" ? (
                          <Text style={styles.graphDetailBody}>
                            Remembered by caregiver.
                            {step.override.updatedAt ? ` Approved ${formatExactWhen(step.override.updatedAt)}.` : ""}
                          </Text>
                        ) : null}
                        {step.rememberedContext ? (
                          <Text style={styles.graphDetailBody}>
                            Remembered in: {formatRememberedContext(step.rememberedContext)}.
                          </Text>
                        ) : null}
                        {Array.isArray(step.override?.observedSchoolExamples) &&
                        step.override.observedSchoolExamples.length ? (
                          <Text style={styles.graphDetailBody}>
                            School examples: {step.override.observedSchoolExamples.join(", ")}.
                          </Text>
                        ) : null}
                        {Array.isArray(step.override?.observedCommunityExamples) &&
                        step.override.observedCommunityExamples.length ? (
                          <Text style={styles.graphDetailBody}>
                            Community examples: {step.override.observedCommunityExamples.join(", ")}.
                          </Text>
                        ) : null}
                        {focusedStep ? (
                          <Text style={styles.graphDetailBody}>
                            Best next place to try:{" "}
                            {pickBestNextPlace(
                              step.stepTitle,
                              Array.isArray(step.override?.observedSchoolExamples)
                                ? step.override.observedSchoolExamples
                                : [],
                              Array.isArray(step.override?.observedCommunityExamples)
                                ? step.override.observedCommunityExamples
                                : []
                            )}
                            .
                          </Text>
                        ) : null}
                        {showGeneralizationNudge ? (
                          <Text style={styles.graphDetailBody}>
                            Nudge: try this same step in one new place so Yimma can help generalize it beyond home.
                          </Text>
                        ) : null}
                        {!!generalizationOutcome ? (
                          <Pressable
                            style={[
                              styles.contextChip,
                              generalizationOutcome === "worked_well"
                                ? styles.contextChipHeld
                                : styles.contextChipSupport,
                            ]}
                            onPress={() => {
                              const target = Array.isArray(step.override?.observedSchoolExamples) &&
                                step.override.observedSchoolExamples.length
                                ? "school"
                                : "community";
                              jumpToSavedPlaceExamples(stepKey, target);
                            }}
                          >
                            <Text
                              style={[
                                styles.contextChipText,
                                generalizationOutcome === "worked_well"
                                  ? styles.contextChipHeldText
                                  : styles.contextChipSupportText,
                              ]}
                            >
                              {generalizationOutcome === "worked_well"
                                ? "Held here"
                                : "Needs scaffolding here"}
                            </Text>
                          </Pressable>
                        ) : null}
                        {(() => {
                          const latestPlace =
                            step.override?.observedSchoolExamples?.[0] ||
                            step.override?.observedCommunityExamples?.[0];
                          if (
                            generalizationOutcome !== "needed_support" ||
                            !latestPlace
                          ) {
                            return null;
                          }
                          const supportCount =
                            state.supportPlaceCounts[
                              `${step.routineId}:${step.stepId}:${latestPlace.toLowerCase()}`
                            ] || 0;
                          if (supportCount < 2) return null;
                          return (
                            <Text style={styles.graphDetailBody}>
                              This place has needed support {supportCount} times.
                            </Text>
                          );
                        })()}
                        {selectedEntry.supportTags.length ? (
                          <Text style={styles.graphDetailBody}>
                            Tags: {selectedEntry.supportTags.join(", ")}
                          </Text>
                        ) : null}
                      </View>
                    ) : null}
                  </View>

                  <View style={styles.timelineBox}>
                    <Text style={styles.timelineTitle}>Why this changed</Text>
                    {step.timeline.length ? (
                      step.timeline.map((entry) => (
                        <View key={entry.id} style={styles.timelineRow}>
                          <Text style={styles.timelineDate}>{formatWhen(entry.timestamp)}</Text>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.timelinePrompt}>{formatPrompt(entry.promptLevel)}</Text>
                            <Text style={styles.timelineReason}>{entry.reason}</Text>
                          </View>
                        </View>
                      ))
                    ) : (
                      <Text style={styles.empty}>No step history yet. Once this step is used, Yimma will start building its timeline.</Text>
                    )}
                  </View>

                  <View style={styles.noteBox}>
                    <Text style={styles.timelineTitle}>Caregiver note for this override</Text>
                    <TextInput
                      value={noteDraft}
                      onChangeText={(value) =>
                        setNoteDrafts((current) => ({
                          ...current,
                          [noteKey]: value,
                        }))
                      }
                      placeholder="Why are we holding or fading support here?"
                      placeholderTextColor="#94A3B8"
                      style={styles.noteInput}
                      multiline
                    />
                  </View>

                  <View style={styles.noteBox}>
                    <Text style={styles.timelineTitle}>Observed context</Text>
                    <View style={styles.contextRow}>
                      {(["home", "school", "community"] as ObservedContext[]).map((context) => {
                        const selected = observedContexts.includes(context);
                        return (
                          <Pressable
                            key={`${noteKey}-${context}`}
                            style={[styles.contextChip, selected && styles.contextChipActive]}
                            onPress={async () => {
                              const nextContexts = selected
                                ? observedContexts.filter((value) => value !== context)
                                : [...observedContexts, context];
                              setObservedContextDrafts((current) => ({
                                ...current,
                                [noteKey]: nextContexts,
                              }));
                              await applyOverride({
                                routineId: step.routineId,
                                stepId: step.stepId,
                                stepTitle: step.stepTitle,
                                mode: step.override?.mode === "follow_yimma" || !step.override
                                  ? "remembered_now"
                                  : step.override.mode,
                                promptLevel: step.override?.promptLevel || "independent",
                                caregiverNote: noteDraft,
                                observedContexts: nextContexts,
                                observedSchoolExamples: schoolExamples,
                                observedCommunityExamples: communityExamples,
                                generalizationOutcome: generalizationOutcome || undefined,
                              });
                            }}
                          >
                            <Text style={[styles.contextChipText, selected && styles.contextChipTextActive]}>
                              {context.charAt(0).toUpperCase() + context.slice(1)}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>

                  {observedContexts.includes("school") ? (
                    <View
                      style={[
                        styles.noteBox,
                        pulsingPlaceSection === `${stepKey}::school` && styles.noteBoxPulse,
                      ]}
                      onLayout={(event) => {
                        placeLayoutRef.current[`${stepKey}::school`] = event.nativeEvent.layout.y;
                      }}
                    >
                      <Text style={styles.timelineTitle}>School examples</Text>
                      <View style={styles.contextRow}>
                        {SCHOOL_EXAMPLES.map((place) => {
                          const selected = schoolExamples.includes(place);
                          return (
                            <Pressable
                              key={`${noteKey}-${place}`}
                              style={[styles.contextChip, selected && styles.contextChipActive]}
                              onPress={async () => {
                                const nextExamples = selected
                                  ? schoolExamples.filter((value) => value !== place)
                                  : [...schoolExamples, place];
                                setSchoolExampleDrafts((current) => ({
                                  ...current,
                                  [noteKey]: nextExamples,
                                }));
                                await applyOverride({
                                  routineId: step.routineId,
                                  stepId: step.stepId,
                                  stepTitle: step.stepTitle,
                                  mode: step.override?.mode === "follow_yimma" || !step.override
                                    ? "remembered_now"
                                    : step.override.mode,
                                  promptLevel: step.override?.promptLevel || "independent",
                                  caregiverNote: noteDraft,
                                  observedContexts,
                                  observedSchoolExamples: nextExamples,
                                  observedCommunityExamples: communityExamples,
                                  generalizationOutcome: generalizationOutcome || undefined,
                                });
                              }}
                            >
                              <Text style={[styles.contextChipText, selected && styles.contextChipTextActive]}>
                                {place}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    </View>
                  ) : null}

                  {observedContexts.includes("community") ? (
                    <View
                      style={[
                        styles.noteBox,
                        pulsingPlaceSection === `${stepKey}::community` && styles.noteBoxPulse,
                      ]}
                      onLayout={(event) => {
                        placeLayoutRef.current[`${stepKey}::community`] = event.nativeEvent.layout.y;
                      }}
                    >
                      <Text style={styles.timelineTitle}>Community examples</Text>
                      <View style={styles.contextRow}>
                        {COMMUNITY_EXAMPLES.map((place) => {
                          const selected = communityExamples.includes(place);
                          return (
                            <Pressable
                              key={`${noteKey}-${place}`}
                              style={[styles.contextChip, selected && styles.contextChipActive]}
                              onPress={async () => {
                                const nextExamples = selected
                                  ? communityExamples.filter((value) => value !== place)
                                  : [...communityExamples, place];
                                setCommunityExampleDrafts((current) => ({
                                  ...current,
                                  [noteKey]: nextExamples,
                                }));
                                await applyOverride({
                                  routineId: step.routineId,
                                  stepId: step.stepId,
                                  stepTitle: step.stepTitle,
                                  mode: step.override?.mode === "follow_yimma" || !step.override
                                    ? "remembered_now"
                                    : step.override.mode,
                                  promptLevel: step.override?.promptLevel || "independent",
                                  caregiverNote: noteDraft,
                                  observedContexts,
                                  observedSchoolExamples: schoolExamples,
                                  observedCommunityExamples: nextExamples,
                                  generalizationOutcome: generalizationOutcome || undefined,
                                });
                              }}
                            >
                              <Text style={[styles.contextChipText, selected && styles.contextChipTextActive]}>
                                {place}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    </View>
                  ) : null}

                  {(schoolExamples.length > 0 || communityExamples.length > 0) ? (
                    <View style={styles.noteBox}>
                      <Text style={styles.timelineTitle}>How did the new place go?</Text>
                      <View style={styles.contextRow}>
                        {GENERALIZATION_OUTCOMES.map((outcome) => {
                          const selected = generalizationOutcome === outcome;
                          return (
                            <Pressable
                              key={`${noteKey}-${outcome}`}
                              style={[styles.contextChip, selected && styles.contextChipActive]}
                              onPress={async () => {
                                const nextOutcome: GeneralizationOutcome | undefined =
                                  selected ? undefined : outcome;
                                setGeneralizationOutcomeDrafts((current) => ({
                                  ...current,
                                  [noteKey]: nextOutcome || "",
                                }));
                                await applyOverride({
                                  routineId: step.routineId,
                                  stepId: step.stepId,
                                  stepTitle: step.stepTitle,
                                  mode: step.override?.mode === "follow_yimma" || !step.override
                                    ? "remembered_now"
                                    : step.override.mode,
                                  promptLevel: step.override?.promptLevel || "independent",
                                  caregiverNote: noteDraft,
                                  observedContexts,
                                  observedSchoolExamples: schoolExamples,
                                  observedCommunityExamples: communityExamples,
                                  generalizationOutcome: nextOutcome,
                                });
                              }}
                            >
                              <Text style={[styles.contextChipText, selected && styles.contextChipTextActive]}>
                                {formatGeneralizationOutcome(outcome)}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    </View>
                  ) : null}

                  <View style={styles.actions}>
                    <Pressable
                      style={[styles.actionBtn, styles.actionNeutral]}
                      onPress={() =>
                        applyOverride({
                          routineId: step.routineId,
                          stepId: step.stepId,
                          stepTitle: step.stepTitle,
                          mode: "follow_yimma",
                        })
                      }
                    >
                      <Text style={styles.actionNeutralText}>
                        {savingKey === `${step.routineId}::${step.stepId}::follow_yimma` ? "Saving..." : "Follow Yimma"}
                      </Text>
                    </Pressable>

                    <Pressable
                      style={[styles.actionBtn, styles.actionWarm]}
                      onPress={() =>
                        applyOverride({
                          routineId: step.routineId,
                          stepId: step.stepId,
                          stepTitle: step.stepTitle,
                          mode: "hold_support",
                          promptLevel: step.plan.recentPromptLevel,
                          caregiverNote: noteDraft,
                          observedContexts,
                          observedSchoolExamples: schoolExamples,
                          observedCommunityExamples: communityExamples,
                          generalizationOutcome: generalizationOutcome || undefined,
                        })
                      }
                    >
                      <Text style={styles.actionWarmText}>
                        {savingKey === `${step.routineId}::${step.stepId}::hold_support` ? "Saving..." : "Hold Support"}
                      </Text>
                    </Pressable>

                    <Pressable
                      style={[styles.actionBtn, styles.actionCool]}
                      onPress={() =>
                        applyOverride({
                          routineId: step.routineId,
                          stepId: step.stepId,
                          stepTitle: step.stepTitle,
                          mode: "fade_now",
                          promptLevel: step.plan.recommendedPromptLevel,
                          caregiverNote: noteDraft,
                          observedContexts,
                          observedSchoolExamples: schoolExamples,
                          observedCommunityExamples: communityExamples,
                          generalizationOutcome: generalizationOutcome || undefined,
                        })
                      }
                    >
                      <Text style={styles.actionCoolText}>
                        {savingKey === `${step.routineId}::${step.stepId}::fade_now` ? "Saving..." : "Fade Now"}
                      </Text>
                    </Pressable>

                    <Pressable
                      style={[styles.actionBtn, styles.actionDone]}
                      onPress={() =>
                        applyOverride({
                          routineId: step.routineId,
                          stepId: step.stepId,
                          stepTitle: step.stepTitle,
                          mode: "independent_now",
                          promptLevel: "independent",
                          caregiverNote: noteDraft,
                          observedContexts,
                          observedSchoolExamples: schoolExamples,
                          observedCommunityExamples: communityExamples,
                          generalizationOutcome: generalizationOutcome || undefined,
                        })
                      }
                    >
                      <Text style={styles.actionDoneText}>
                        {savingKey === `${step.routineId}::${step.stepId}::independent_now` ? "Saving..." : "Independent"}
                      </Text>
                    </Pressable>

                    <Pressable
                      style={[styles.actionBtn, styles.actionRemembered]}
                      onPress={() =>
                        applyOverride({
                          routineId: step.routineId,
                          stepId: step.stepId,
                          stepTitle: step.stepTitle,
                          mode: "remembered_now",
                          promptLevel: "independent",
                          caregiverNote: noteDraft,
                          observedContexts,
                          observedSchoolExamples: schoolExamples,
                          observedCommunityExamples: communityExamples,
                          generalizationOutcome: generalizationOutcome || undefined,
                        })
                      }
                    >
                      <Text style={styles.actionRememberedText}>
                        {savingKey === `${step.routineId}::${step.stepId}::remembered_now`
                          ? "Saving..."
                          : selectedEntry?.supportTags.includes("remembered_refreshing") ||
                              selectedEntry?.supportTags.includes("remembered_removed")
                            ? "Re-approve remembered"
                            : "Remembered"}
                      </Text>
                    </Pressable>
                  </View>
                </View>
              );
            })}
          </View>
        </View>
      ))}

      <Pressable style={styles.backBtn} onPress={() => router.replace("/caregiver/progress" as never)}>
        <Text style={styles.backTxt}>Back to Progress &amp; Insights</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 16,
    backgroundColor: "#F8FAFC",
    gap: 12,
  },
  header: {
    gap: 6,
  },
  focusBanner: {
    marginTop: 6,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#BFDBFE",
    backgroundColor: "#EFF6FF",
    padding: 10,
    gap: 4,
  },
  focusBannerTitle: {
    color: "#1D4ED8",
    fontSize: 12,
    fontWeight: "900",
  },
  focusBannerText: {
    color: "#1E3A8A",
    fontSize: 12,
    lineHeight: 17,
  },
  title: {
    fontSize: 24,
    fontWeight: "900",
    color: "#111827",
  },
  sub: {
    color: "#475569",
    fontWeight: "700",
    lineHeight: 20,
  },
  summaryCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    padding: 16,
    gap: 6,
  },
  summaryLabel: {
    fontSize: 12,
    fontWeight: "900",
    color: "#64748B",
    textTransform: "uppercase",
  },
  summaryValue: {
    fontSize: 28,
    fontWeight: "900",
    color: "#0F172A",
  },
  summaryHint: {
    color: "#475569",
    lineHeight: 18,
  },
  summaryRememberedBox: {
    marginTop: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#D1FAE5",
    backgroundColor: "#ECFDF5",
    padding: 10,
    gap: 4,
  },
  summaryRememberedTitle: {
    color: "#065F46",
    fontSize: 12,
    fontWeight: "900",
  },
  summaryRememberedBody: {
    color: "#047857",
    fontSize: 12,
    lineHeight: 17,
  },
  routineCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    padding: 16,
    gap: 12,
  },
  routineCardFocused: {
    borderColor: "#60A5FA",
    shadowColor: "#2563EB",
    shadowOpacity: 0.12,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  routineTitle: {
    fontSize: 18,
    fontWeight: "900",
    color: "#111827",
  },
  routineSub: {
    color: "#64748B",
    fontWeight: "700",
  },
  rememberedBox: {
    gap: 8,
    backgroundColor: "#F8FAFC",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    padding: 10,
  },
  rememberedRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  rememberedPill: {
    minWidth: 160,
    flexGrow: 1,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#C7D2FE",
    backgroundColor: "#EEF2FF",
    paddingVertical: 8,
    paddingHorizontal: 10,
    gap: 4,
  },
  rememberedPillTitle: {
    color: "#312E81",
    fontSize: 12,
    fontWeight: "900",
  },
  rememberedPillBody: {
    color: "#4338CA",
    fontSize: 11,
    lineHeight: 16,
  },
  rememberedPillMeta: {
    color: "#1D4ED8",
    fontSize: 10,
    fontWeight: "800",
  },
  stepList: {
    gap: 12,
  },
  stepCard: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#F8FAFC",
    padding: 12,
    gap: 8,
  },
  stepCardFocused: {
    borderColor: "#60A5FA",
    backgroundColor: "#EFF6FF",
  },
  focusedStepPill: {
    alignSelf: "flex-start",
    backgroundColor: "#DBEAFE",
    borderColor: "#93C5FD",
    borderWidth: 1,
    borderRadius: 999,
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  focusedStepPillText: {
    color: "#1D4ED8",
    fontSize: 11,
    fontWeight: "900",
  },
  stepTitle: {
    fontSize: 15,
    fontWeight: "900",
    color: "#0F172A",
  },
  stepMeta: {
    color: "#334155",
    fontWeight: "700",
  },
  stepWhy: {
    color: "#475569",
    lineHeight: 18,
  },
  generalizationNudge: {
    color: "#1D4ED8",
    fontSize: 12,
    lineHeight: 18,
    fontWeight: "700",
  },
  overridePill: {
    alignSelf: "flex-start",
    backgroundColor: "#FEF3C7",
    borderColor: "#FDE68A",
    borderWidth: 1,
    borderRadius: 999,
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  overridePillText: {
    color: "#92400E",
    fontSize: 11,
    fontWeight: "900",
  },
  overrideNote: {
    color: "#92400E",
    fontSize: 12,
    lineHeight: 17,
  },
  graphBox: {
    gap: 8,
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    padding: 10,
  },
  graphRow: {
    minHeight: 72,
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 6,
  },
  graphBarWrap: {
    width: 16,
    height: 64,
    justifyContent: "flex-end",
  },
  graphBar: {
    width: 16,
    borderRadius: 999,
  },
  graphDetailBox: {
    marginTop: 4,
    borderRadius: 10,
    backgroundColor: "#EFF6FF",
    borderWidth: 1,
    borderColor: "#BFDBFE",
    padding: 8,
    gap: 4,
  },
  graphDetailBoxFocused: {
    borderColor: "#60A5FA",
    backgroundColor: "#DBEAFE",
    shadowColor: "#60A5FA",
    shadowOpacity: 0.16,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  graphDetailTitle: {
    color: "#1D4ED8",
    fontWeight: "900",
    fontSize: 12,
  },
  graphDetailBody: {
    color: "#1E3A8A",
    fontSize: 12,
    lineHeight: 16,
  },
  timelineBox: {
    gap: 8,
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    padding: 10,
  },
  timelineTitle: {
    color: "#0F172A",
    fontWeight: "900",
    fontSize: 12,
  },
  timelineRow: {
    flexDirection: "row",
    gap: 10,
    alignItems: "flex-start",
  },
  timelineDate: {
    width: 64,
    color: "#64748B",
    fontWeight: "800",
    fontSize: 12,
  },
  timelinePrompt: {
    color: "#111827",
    fontWeight: "900",
    fontSize: 12,
  },
  timelineReason: {
    color: "#475569",
    fontSize: 12,
    lineHeight: 16,
    marginTop: 2,
  },
  noteBox: {
    gap: 8,
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    padding: 10,
  },
  noteBoxPulse: {
    borderColor: "#60A5FA",
    backgroundColor: "#EFF6FF",
  },
  noteInput: {
    minHeight: 54,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    backgroundColor: "#F8FAFC",
    paddingHorizontal: 10,
    paddingVertical: 10,
    color: "#0F172A",
    textAlignVertical: "top",
  },
  contextRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  contextChip: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    backgroundColor: "#F8FAFC",
    paddingVertical: 6,
    paddingHorizontal: 10,
  },
  contextChipActive: {
    borderColor: "#93C5FD",
    backgroundColor: "#DBEAFE",
  },
  contextChipHeld: {
    borderColor: "#86EFAC",
    backgroundColor: "#ECFDF5",
  },
  contextChipSupport: {
    borderColor: "#FCD34D",
    backgroundColor: "#FEF3C7",
  },
  contextChipText: {
    color: "#475569",
    fontSize: 11,
    fontWeight: "800",
  },
  contextChipTextActive: {
    color: "#1D4ED8",
  },
  contextChipHeldText: {
    color: "#047857",
  },
  contextChipSupportText: {
    color: "#92400E",
  },
  actions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  actionBtn: {
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 999,
    borderWidth: 1,
  },
  actionNeutral: {
    backgroundColor: "#F8FAFC",
    borderColor: "#CBD5E1",
  },
  actionNeutralText: {
    color: "#475569",
    fontWeight: "900",
    fontSize: 12,
  },
  actionWarm: {
    backgroundColor: "#FFF7ED",
    borderColor: "#FED7AA",
  },
  actionWarmText: {
    color: "#C2410C",
    fontWeight: "900",
    fontSize: 12,
  },
  actionCool: {
    backgroundColor: "#EEF2FF",
    borderColor: "#C7D2FE",
  },
  actionCoolText: {
    color: "#4338CA",
    fontWeight: "900",
    fontSize: 12,
  },
  actionDone: {
    backgroundColor: "#ECFDF5",
    borderColor: "#A7F3D0",
  },
  actionDoneText: {
    color: "#047857",
    fontWeight: "900",
    fontSize: 12,
  },
  actionRemembered: {
    backgroundColor: "#EFF6FF",
    borderColor: "#BFDBFE",
  },
  actionRememberedText: {
    color: "#1D4ED8",
    fontWeight: "900",
    fontSize: 12,
  },
  empty: {
    color: "#64748B",
    lineHeight: 18,
  },
  backBtn: {
    marginTop: 8,
    backgroundColor: "#111827",
    borderRadius: 16,
    paddingVertical: 14,
    alignItems: "center",
  },
  backTxt: {
    color: "#FFFFFF",
    fontWeight: "900",
  },
});
