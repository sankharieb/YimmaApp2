import type { CompanionTeachingPattern, CompanionTeachingToolPlan } from "./companionTool";
import { buildCompanionTeachingTool } from "./companionTool";
import type {
  YimmaChildProfile,
  YimmaInstructionStyle,
  YimmaSensoryMode,
  YimmaVoiceLanguage,
} from "../domain/coreSpine";

export type CompanionPlannerMode = "local_structured" | "cloud_structured";

export type CompanionPlannerArgs = {
  stepTitle?: string;
  stepTip?: string;
  actionId?: string;
  microLabel?: string;
  microSay?: string;
  objectLabel?: string;
  voiceLanguage?: YimmaVoiceLanguage;
  profile?: YimmaChildProfile | null;
  sensoryMode?: YimmaSensoryMode;
  instructionStyle?: YimmaInstructionStyle;
  plannerMode?: CompanionPlannerMode;
};

const ACTION_FAMILIES = new Set<CompanionTeachingToolPlan["actionFamily"]>([
  "body_care",
  "classroom",
  "social",
  "transition",
  "dressing",
  "schoolwork",
  "everyday",
]);

const TEACHING_PATTERNS = new Set<CompanionTeachingPattern>([
  "pick_up_object",
  "put_away_object",
  "move_body_to_place",
  "repeat_motion_on_body_part",
  "activate_object",
  "wait_and_hold",
  "ask_for_help",
  "classroom_social_signal",
  "put_on_clothing",
  "transition_step",
  "generic_small_step",
]);

const SUPPORT_STYLES = new Set<CompanionTeachingToolPlan["supportStyle"]>([
  "body_teaching",
  "visual_first",
  "reassurance_first",
  "social_translation",
]);

function cleanText(value: unknown, max = 220) {
  return String(value ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

function buildLocalPlan(args: CompanionPlannerArgs): CompanionTeachingToolPlan {
  return {
    ...buildCompanionTeachingTool(args),
    plannerMode: "local_structured",
  };
}

function getCompanionPlannerUrl() {
  const raw =
    (typeof process !== "undefined" &&
      ((process as any)?.env?.EXPO_PUBLIC_YIMMA_COMPANION_PLANNER_URL ||
        (process as any)?.env?.EXPO_PUBLIC_YIMMA_SERVER_URL ||
        (process as any)?.env?.EXPO_PUBLIC_SERVER_URL)) ||
    "";
  const base = String(raw || "").trim().replace(/\/+$/, "");
  if (!base) return "";
  if (base.includes("/v1/companion/plan")) return base;
  return `${base}/v1/companion/plan`;
}

async function postJsonWithTimeout(url: string, body: unknown, timeoutMs = 8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body ?? {}),
      signal: controller.signal,
    });

    const text = await response.text();
    let parsed: any = null;
    try {
      parsed = text ? JSON.parse(text) : null;
    } catch {
      parsed = null;
    }

    if (!response.ok) {
      throw new Error(cleanText((parsed as any)?.error || text || `HTTP ${response.status}`, 160));
    }

    return parsed;
  } finally {
    clearTimeout(timer);
  }
}

function validateStructuredPlan(raw: any): CompanionTeachingToolPlan | null {
  if (!raw || typeof raw !== "object") return null;

  const actionFamily = cleanText(raw.actionFamily, 40) as CompanionTeachingToolPlan["actionFamily"];
  const primaryPattern = cleanText(raw.primaryPattern, 40) as CompanionTeachingPattern;
  const supportStyle = cleanText(raw.supportStyle, 40) as CompanionTeachingToolPlan["supportStyle"];

  if (!ACTION_FAMILIES.has(actionFamily)) return null;
  if (!TEACHING_PATTERNS.has(primaryPattern)) return null;
  if (!SUPPORT_STYLES.has(supportStyle)) return null;

  const teachingPatterns = Array.isArray(raw.teachingPatterns)
    ? raw.teachingPatterns
        .map((value: unknown) => cleanText(value, 40) as CompanionTeachingPattern)
        .filter((value: CompanionTeachingPattern) => TEACHING_PATTERNS.has(value))
    : [];

  const uniquePatterns = Array.from(
    new Set<CompanionTeachingPattern>([primaryPattern, ...teachingPatterns])
  );

  const microGoal = cleanText(raw.microGoal, 140);
  const teachLine = cleanText(raw.teachLine, 260);
  const bodyCue = cleanText(raw.bodyCue, 220);
  const completionCue = cleanText(raw.completionCue, 180);
  const whyLine = cleanText(raw.whyLine, 220);
  const fallbackCue = cleanText(raw.fallbackCue, 220);

  if (!microGoal || !teachLine || !bodyCue || !completionCue || !whyLine || !fallbackCue) {
    return null;
  }

  return {
    actionFamily,
    primaryPattern,
    teachingPatterns: uniquePatterns,
    supportStyle,
    microGoal,
    teachLine,
    bodyCue,
    completionCue,
    whyLine,
    fallbackCue,
    plannerMode: "cloud_structured",
    locked: Boolean(raw.locked),
    caregiverEdited: Boolean(raw.caregiverEdited),
  };
}

export function buildStructuredCompanionPlan(
  args: CompanionPlannerArgs
): CompanionTeachingToolPlan {
  return buildLocalPlan(args);
}

export async function buildStructuredCompanionPlanAsync(
  args: CompanionPlannerArgs
): Promise<CompanionTeachingToolPlan> {
  if ((args.plannerMode || "local_structured") !== "cloud_structured") {
    return buildLocalPlan(args);
  }

  const plannerUrl = getCompanionPlannerUrl();
  if (!plannerUrl) {
    return buildLocalPlan(args);
  }

  try {
    const response = await postJsonWithTimeout(
      plannerUrl,
      {
        stepTitle: cleanText(args.stepTitle, 120),
        stepTip: cleanText(args.stepTip, 180),
        actionId: cleanText(args.actionId, 40),
        microLabel: cleanText(args.microLabel, 120),
        microSay: cleanText(args.microSay, 220),
        objectLabel: cleanText(args.objectLabel, 80),
        voiceLanguage: args.voiceLanguage || "en-US",
        sensoryMode: args.sensoryMode,
        instructionStyle: args.instructionStyle,
        profile: args.profile || null,
      },
      8000
    );

    const validated = validateStructuredPlan((response as any)?.plan ?? response);
    if (validated) return validated;
  } catch {
    // Fall back locally on any network or validation problem.
  }

  return buildLocalPlan(args);
}
