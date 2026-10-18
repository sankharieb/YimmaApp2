import { loadLogs, type SessionLog } from "../data/sessionLogs";
import type { YimmaPromptLevel, YimmaRoutine } from "./coreSpine";
import {
  loadAllStepSupportOverrides,
  type ObservedContext,
  type StepSupportOverride,
} from "./independenceOverrides";

const PROMPT_ORDER: YimmaPromptLevel[] = [
  "independent",
  "visual",
  "verbal",
  "gesture",
  "partial_physical",
  "full_physical",
];

function normalizeText(value: unknown) {
  return String(value || "").trim();
}

function stepMatches(log: SessionLog, routineId: string, stepId?: string, stepTitle?: string) {
  if (log.eventType !== "routine_step_completed") return false;
  if (normalizeText(log.routineId) !== normalizeText(routineId)) return false;

  const wantedStepId = normalizeText(stepId);
  if (wantedStepId && normalizeText(log.stepId) === wantedStepId) return true;

  const wantedTitle = normalizeText(stepTitle).toLowerCase();
  if (!wantedTitle) return false;
  return normalizeText(log.note).toLowerCase().includes(wantedTitle);
}

function countTrailing<T>(values: T[], predicate: (value: T) => boolean) {
  let total = 0;
  for (let idx = values.length - 1; idx >= 0; idx -= 1) {
    if (!predicate(values[idx])) break;
    total += 1;
  }
  return total;
}

function getPromptIndex(level: YimmaPromptLevel) {
  const idx = PROMPT_ORDER.indexOf(level);
  return idx >= 0 ? idx : 0;
}

function saferPromptTowardIndependence(level: YimmaPromptLevel) {
  const idx = getPromptIndex(level);
  return PROMPT_ORDER[Math.max(0, idx - 1)];
}

function saferPromptTowardSupport(level: YimmaPromptLevel) {
  const idx = getPromptIndex(level);
  return PROMPT_ORDER[Math.min(PROMPT_ORDER.length - 1, idx + 1)];
}

function deriveSupportPromptFromTags(tags: string[], fallback: YimmaPromptLevel) {
  if (tags.includes("visual_cue")) return "visual";
  if (tags.includes("modeled_first")) return "verbal";
  if (tags.includes("transition_hard")) return "gesture";
  if (tags.includes("calming_helped")) return "gesture";
  if (tags.includes("extra_time")) return fallback;
  if (tags.includes("break_needed")) return saferPromptTowardSupport(fallback);
  return saferPromptTowardSupport(fallback);
}

export type StepIndependencePlan = {
  totalAttempts: number;
  independentAttempts: number;
  supportedAttempts: number;
  recentPromptLevel: YimmaPromptLevel;
  recommendedPromptLevel: YimmaPromptLevel;
  consecutiveIndependent: number;
  consecutiveSupported: number;
  strongestSupportTag?: string;
  supportTags: string[];
  mode: "build_support" | "steady" | "fade_support" | "independent_ready";
  summaryTitle: string;
  summaryBody: string;
};

export type StepTimelineEntry = {
  id: string;
  timestamp: number;
  promptLevel: YimmaPromptLevel;
  reason: string;
  supportTags: string[];
};

export type CaregiverStepInsight = {
  routineId: string;
  routineTitle: string;
  stepId: string;
  stepTitle: string;
  currentPromptLevel: YimmaPromptLevel;
  plan: StepIndependencePlan;
  override: StepSupportOverride | null;
  whyChanged: string;
  timeline: StepTimelineEntry[];
  rememberedContext?:
    | "home_only"
    | "school_only"
    | "community_only"
    | "generalizing_now"
    | "generalized";
};

export type CaregiverRoutineInsightGroup = {
  routineId: string;
  routineTitle: string;
  steps: CaregiverStepInsight[];
};

export type RememberedSkillShelfItem = {
  id: string;
  routineId: string;
  stepId: string;
  stepTitle: string;
  routineTitle: string;
  mode: StepIndependencePlan["mode"];
  level: 1 | 2 | 3 | 4;
  lastPracticedAt: number;
  caregiverRemembered?: boolean;
  rememberedContext?:
    | "home_only"
    | "school_only"
    | "community_only"
    | "generalizing_now"
    | "generalized";
  generalizedRecently?: boolean;
};

function tagToObservedContext(tag: string): ObservedContext | null {
  if (tag === "remembered_context_home") return "home";
  if (tag === "remembered_context_school") return "school";
  if (tag === "remembered_context_community") return "community";
  return null;
}

function deriveRememberedContext(tags: string[], observedContexts: ObservedContext[] = []) {
  const normalized = tags.map((tag) => normalizeText(tag));
  const practicedContexts = new Set<ObservedContext>();
  normalized.forEach((tag) => {
    const mapped = tagToObservedContext(tag);
    if (mapped) practicedContexts.add(mapped);
  });
  const combinedContexts = new Set<ObservedContext>([...practicedContexts, ...observedContexts]);
  if (practicedContexts.size >= 2) return "generalized" as const;
  if (combinedContexts.size >= 2) return "generalizing_now" as const;
  if (combinedContexts.has("school")) return "school_only" as const;
  if (combinedContexts.has("community")) return "community_only" as const;
  if (combinedContexts.has("home")) return "home_only" as const;
  return undefined;
}

export function formatRememberedContext(
  context?:
    | "home_only"
    | "school_only"
    | "community_only"
    | "generalizing_now"
    | "generalized"
) {
  switch (context) {
    case "home_only":
      return "Home only";
    case "school_only":
      return "School only";
    case "community_only":
      return "Community only";
    case "generalizing_now":
      return "Generalizing now";
    case "generalized":
      return "Generalized across places";
    default:
      return "";
  }
}

function formatSupportTag(tag: string) {
  switch (tag) {
    case "visual_cue":
      return "visual cue";
    case "extra_time":
      return "extra time";
    case "break_needed":
      return "a break";
    case "modeled_first":
      return "modeling first";
    case "transition_hard":
      return "a slower transition";
    case "calming_helped":
      return "calming support";
    case "fade_support":
      return "lighter prompting";
    case "build_support":
      return "bringing support back";
    case "independent_ready":
      return "independent success";
    default:
      return tag.replace(/_/g, " ");
  }
}

function buildTimelineReason(log: SessionLog) {
  const tags = (Array.isArray(log.noteTags) ? log.noteTags : [])
    .map((tag) => normalizeText(tag))
    .filter(Boolean);
  if (tags.length) {
    return `Reason: ${tags.map(formatSupportTag).join(", ")}.`;
  }
  if (log.promptLevelUsed === "independent") {
    return "Completed independently.";
  }
  return "Completed with support.";
}

function buildStepIndependencePlanFromLogs(
  logs: SessionLog[],
  args: {
    routineId: string;
    stepId?: string;
    stepTitle?: string;
    currentPromptLevel: YimmaPromptLevel;
    fadeAfterIndependentSteps?: number;
    restoreSupportAfterStruggles?: number;
  }
): StepIndependencePlan {
  const relevant = logs
    .filter((log) => stepMatches(log, args.routineId, args.stepId, args.stepTitle))
    .sort((a, b) => a.timestamp - b.timestamp);

  const recent = relevant.slice(-8);
  const recentLevels = recent
    .map((log) => log.promptLevelUsed)
    .filter(Boolean) as YimmaPromptLevel[];
  const recentPromptLevel =
    recentLevels[recentLevels.length - 1] ?? args.currentPromptLevel ?? "independent";
  const independentAttempts = recent.filter((log) => log.promptLevelUsed === "independent").length;
  const supportedAttempts = recent.filter((log) => log.promptLevelUsed && log.promptLevelUsed !== "independent").length;
  const consecutiveIndependent = countTrailing(
    recent,
    (log) => log.promptLevelUsed === "independent"
  );
  const consecutiveSupported = countTrailing(
    recent,
    (log) => Boolean(log.promptLevelUsed) && log.promptLevelUsed !== "independent"
  );

  const supportTagCounts = new Map<string, number>();
  recent.forEach((log) => {
    (Array.isArray(log.noteTags) ? log.noteTags : []).forEach((tag) => {
      const key = normalizeText(tag);
      if (!key) return;
      supportTagCounts.set(key, (supportTagCounts.get(key) ?? 0) + 1);
    });
  });
  const supportTags = Array.from(supportTagCounts.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([tag]) => tag);
  const strongestSupportTag = supportTags[0];

  const fadeThreshold = Math.max(2, Math.min(5, Number(args.fadeAfterIndependentSteps || 3)));
  const restoreThreshold = Math.max(2, Math.min(5, Number(args.restoreSupportAfterStruggles || 2)));

  let recommendedPromptLevel = recentPromptLevel;
  let mode: StepIndependencePlan["mode"] = "steady";
  let summaryTitle = "Keep support steady";
  let summaryBody = "Yimma will keep the current amount of help while this step keeps growing.";

  if (consecutiveIndependent >= fadeThreshold) {
    recommendedPromptLevel =
      recentPromptLevel === "independent"
        ? "independent"
        : saferPromptTowardIndependence(recentPromptLevel);
    mode = recommendedPromptLevel === "independent" ? "independent_ready" : "fade_support";
    summaryTitle =
      mode === "independent_ready" ? "Ready for more independence" : "Fade support gently";
    summaryBody =
      mode === "independent_ready"
        ? `This step has stayed independent for ${consecutiveIndependent} tries. Yimma can try letting the child lead it.`
        : `This step has stayed strong for ${consecutiveIndependent} tries. Yimma can try one lighter prompt level next time.`;
  } else if (consecutiveSupported >= restoreThreshold) {
    recommendedPromptLevel = deriveSupportPromptFromTags(supportTags, saferPromptTowardSupport(recentPromptLevel));
    mode = "build_support";
    summaryTitle = "Bring support back in";
    summaryBody = strongestSupportTag
      ? `This step has needed help for ${consecutiveSupported} tries. Yimma should lean on ${strongestSupportTag.replace(/_/g, " ")} support again for now.`
      : `This step has needed more help for ${consecutiveSupported} tries. Yimma should bring support back in for now.`;
  } else if (!recent.length) {
    recommendedPromptLevel = args.currentPromptLevel;
    summaryTitle = "Learning this step";
    summaryBody = "This is a newer step, so Yimma will start with the current support plan and learn from a few tries first.";
  }

  return {
    totalAttempts: recent.length,
    independentAttempts,
    supportedAttempts,
    recentPromptLevel,
    recommendedPromptLevel,
    consecutiveIndependent,
    consecutiveSupported,
    strongestSupportTag,
    supportTags,
    mode,
    summaryTitle,
    summaryBody,
  };
}

export async function buildStepIndependencePlan(args: {
  routineId: string;
  stepId?: string;
  stepTitle?: string;
  currentPromptLevel: YimmaPromptLevel;
  fadeAfterIndependentSteps?: number;
  restoreSupportAfterStruggles?: number;
}): Promise<StepIndependencePlan> {
  const logs = await loadLogs();
  return buildStepIndependencePlanFromLogs(logs, args);
}

function rememberedSkillScore(plan: StepIndependencePlan) {
  if (plan.mode === "independent_ready") return 4;
  if (plan.mode === "fade_support") return 3;
  if (plan.consecutiveIndependent >= 2) return 2;
  if (plan.independentAttempts >= 1) return 1;
  return 0;
}

export async function buildRememberedSkillShelf(
  routines: YimmaRoutine[]
): Promise<RememberedSkillShelfItem[]> {
  const [logs, overrides] = await Promise.all([loadLogs(), loadAllStepSupportOverrides()]);
  const overrideMap = new Map(
    overrides.map((override) => [`${override.routineId}::${override.stepId}`, override])
  );
  const items: RememberedSkillShelfItem[] = [];

  routines.forEach((routine) => {
    (routine.steps || []).forEach((step) => {
      const plan = buildStepIndependencePlanFromLogs(logs, {
        routineId: routine.id,
        stepId: step.id,
        stepTitle: step.title,
        currentPromptLevel: step.promptLevel || "verbal",
      });

      const relevantLogs = logs
        .filter((log) => stepMatches(log, routine.id, step.id, step.title))
        .sort((a, b) => b.timestamp - a.timestamp);

      const lastPracticedAt = relevantLogs[0]?.timestamp ?? 0;
      const score = rememberedSkillScore(plan);
      const override = overrideMap.get(`${routine.id}::${step.id}`) ?? null;
      const caregiverRemembered = override?.mode === "remembered_now";
      const rememberedContext = deriveRememberedContext(
        relevantLogs.flatMap((log) =>
          Array.isArray(log.noteTags) ? log.noteTags.map((tag) => normalizeText(tag)).filter(Boolean) : []
        ),
        Array.isArray(override?.observedContexts) ? override.observedContexts : []
      );
      if ((!lastPracticedAt && !caregiverRemembered) || (score <= 0 && !caregiverRemembered)) return;

      items.push({
        id: `${routine.id}::${step.id}`,
        routineId: routine.id,
        stepId: step.id,
        stepTitle: step.title,
        routineTitle: routine.title,
        mode: caregiverRemembered ? "independent_ready" : plan.mode,
        level:
          caregiverRemembered
            ? 4
            : plan.mode === "independent_ready"
              ? 4
              : plan.mode === "fade_support"
                ? 3
                : plan.consecutiveIndependent >= 2
                  ? 2
                  : 1,
        lastPracticedAt: caregiverRemembered ? Math.max(lastPracticedAt, override?.updatedAt || 0) : lastPracticedAt,
        caregiverRemembered,
        rememberedContext,
        generalizedRecently:
          rememberedContext === "generalized" &&
          (caregiverRemembered ? Math.max(lastPracticedAt, override?.updatedAt || 0) : lastPracticedAt) >
            Date.now() - 7 * 24 * 60 * 60 * 1000,
      });
    });
  });

  return items
    .sort((a, b) => {
      const modeDelta = rememberedSkillScore({
        totalAttempts: 0,
        independentAttempts: 0,
        supportedAttempts: 0,
        recentPromptLevel: "independent",
        recommendedPromptLevel: "independent",
        consecutiveIndependent: a.level >= 2 ? 2 : 0,
        consecutiveSupported: 0,
        strongestSupportTag: undefined,
        supportTags: [],
        mode: a.mode,
        summaryTitle: "",
        summaryBody: "",
      }) - rememberedSkillScore({
        totalAttempts: 0,
        independentAttempts: 0,
        supportedAttempts: 0,
        recentPromptLevel: "independent",
        recommendedPromptLevel: "independent",
        consecutiveIndependent: b.level >= 2 ? 2 : 0,
        consecutiveSupported: 0,
        strongestSupportTag: undefined,
        supportTags: [],
        mode: b.mode,
        summaryTitle: "",
        summaryBody: "",
      });
      if (modeDelta !== 0) return modeDelta > 0 ? -1 : 1;
      return b.lastPracticedAt - a.lastPracticedAt || a.stepTitle.localeCompare(b.stepTitle);
    })
    .slice(0, 3);
}

export async function buildCaregiverStepInsights(
  routines: YimmaRoutine[]
): Promise<CaregiverRoutineInsightGroup[]> {
  const [logs, overrides] = await Promise.all([
    loadLogs(),
    loadAllStepSupportOverrides(),
  ]);
  const overrideMap = new Map(
    overrides.map((override) => [`${override.routineId}::${override.stepId}`, override])
  );

  const groups = await Promise.all(
    routines.map(async (routine) => {
      const steps = await Promise.all(
        (routine.steps || []).map(async (step) => {
          const currentPromptLevel = step.promptLevel || "verbal";
          const plan = await buildStepIndependencePlan({
            routineId: routine.id,
            stepId: step.id,
            stepTitle: step.title,
            currentPromptLevel,
          });

          const relevantLogs = logs
            .filter((log) => stepMatches(log, routine.id, step.id, step.title))
            .sort((a, b) => b.timestamp - a.timestamp)
            .slice(0, 6);

          const timeline: StepTimelineEntry[] = relevantLogs.map((log) => ({
            id: log.id,
            timestamp: log.timestamp,
            promptLevel: (log.promptLevelUsed || currentPromptLevel) as YimmaPromptLevel,
            reason: buildTimelineReason(log),
            supportTags: Array.isArray(log.noteTags)
              ? log.noteTags.map((tag) => normalizeText(tag)).filter(Boolean)
              : [],
          }));

          const override = overrideMap.get(`${routine.id}::${step.id}`) ?? null;
          const rememberedContext = deriveRememberedContext(
            timeline.flatMap((entry) => entry.supportTags),
            Array.isArray(override?.observedContexts) ? override.observedContexts : []
          );
          const whyChanged = plan.strongestSupportTag
            ? `${plan.summaryBody} Most common recent reason: ${formatSupportTag(plan.strongestSupportTag)}.`
            : plan.summaryBody;

          return {
            routineId: routine.id,
            routineTitle: routine.title,
            stepId: step.id,
            stepTitle: step.title,
            currentPromptLevel,
            plan,
            override,
            whyChanged,
            timeline,
            rememberedContext,
          } satisfies CaregiverStepInsight;
        })
      );

      return {
        routineId: routine.id,
        routineTitle: routine.title,
        steps,
      } satisfies CaregiverRoutineInsightGroup;
    })
  );

  return groups
    .filter((group) => group.steps.length > 0)
    .sort((a, b) => a.routineTitle.localeCompare(b.routineTitle));
}
