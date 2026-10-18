// ai/storygen.ts
// ✅ FULL FILE — Mission + Story Engine (v6.5)
// ✅ Keeps ALL existing mission exports intact
// ✅ Adds stronger drawing-aware story generation
// ✅ Compile-safe upgrade
// ✅ FIX: story output now uses subject + intent + background more intelligently
// ✅ NEW: drawingBrain is used directly inside story generation
// ✅ NEW: mission bridge and meaning tags now influence intro / middle / ending
// ✅ NEW: subject continuity is stronger and less generic
// ✅ FIX: safer string normalization helpers
// ✅ FIX: cleaner mission-aware fallback wording

import { analyzeDrawing } from "./drawingBrain";
import { generateMissionSteps, generateMissionTeach } from "./missionEngine";
import { pickMusicTrack, type ServerMode } from "./musicPicker";
import { composeSceneAssets } from "./storyAssetRegistry";

export type MissionMode =
  | "routine"
  | "selfcare"
  | "calm"
  | "help"
  | "move"
  | "objects";

export type KidProfile = {
  name: string;
  age: number;
};

// ✅ Micro-step interaction fields (autism-friendly pacing)
export type WaitMode = "confirm" | "timer";

export type MissionStep = {
  id: string;
  caption: string;
  say: string;

  motion:
    | "tap"
    | "point"
    | "wave"
    | "breathe"
    | "inout"
    | "brushUpDown"
    | "brushCircles"
    | "rinse"
    | "spit"
    | "smile"
    | "celebrate"
    | "step"
    | "reach"
    | "hold";

  props?: string[];
  durationMs: number;

  chant?: string;
  praise?: string;
  helpSay?: string;
  waitMode?: WaitMode;
};

export type MissionScript = {
  title: string;
  steps: MissionStep[];
  autoSpeak?: boolean;
  from?: "server" | "fallback";

  why?: string;
  impact?: string;
  identity?: string;
  caregiverTip?: string;

  musicTrackId?: string;
};

// -----------------------------
// ✅ STORY ENGINE
// -----------------------------

export type StorySceneInput = {
  title?: string;
  subtitle?: string;
  prompt?: string;
  description?: string;
  labels?: string[];
  preferredBackgroundId?: any;
  preferredPoseId?: any;
  objectLimit?: number;
  goal?: string;
  missionTitle?: string;
};

export type StoryOutput = {
  title: string;
  intro: string;
  middle: string;
  ending: string;
  full: string;
  backgroundLabel: string;
  mascotLabel: string;
  objectLabels: string[];
  detectedIntent: string;
  inferredSubject: string;
};

function cleanText(v: unknown, max = 140) {
  return String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
}

function cap(s: string) {
  const text = cleanText(s, 80);
  if (!text) return "";
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function safeString(value: unknown) {
  if (typeof value === "string") return value;
  if (value === null || value === undefined) return "";
  return String(value);
}

function humanizeSubject(value: string): string {
  const text = cleanText(value, 60).toLowerCase().trim();
  if (!text || text === "unknown") return "something special";

  return text
    .split(/[\s_-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function lowerSubject(value: string): string {
  const text = humanizeSubject(value);
  return text ? text.charAt(0).toLowerCase() + text.slice(1) : "something special";
}

function joinLabels(items: string[]): string {
  const clean = items.map((x) => cleanText(x, 40)).filter(Boolean);
  if (clean.length === 0) return "";
  if (clean.length === 1) return clean[0];
  if (clean.length === 2) return `${clean[0]} and ${clean[1]}`;
  return `${clean.slice(0, -1).join(", ")}, and ${clean[clean.length - 1]}`;
}

function normalizeBackgroundLabel(value: string): string {
  const text = cleanText(value, 60).toLowerCase();
  if (!text) return "a calm place";
  return text;
}

function uniqueStrings(values: Array<string | undefined | null>): string[] {
  return Array.from(
    new Set(
      values
        .map((value) => cleanText(value, 80))
        .filter(Boolean)
    )
  );
}

function buildIntentMiddle(
  detectedIntent: string,
  mascot: string,
  subject: string,
  background: string,
  objectsText: string,
  meaningText: string,
  missionText: string
): string {
  switch (detectedIntent) {
    case "routine_sleep":
      return `${mascot} stayed close to the ${subject} in ${background}. Everything slowed down, and the moment became soft, sleepy, and safe${objectsText ? ` with ${objectsText} nearby` : ""}${meaningText}${missionText}.`;

    case "routine_brush":
      return `${mascot} gently showed how to care for the ${subject}. Step by step, the scene became cleaner and clearer${objectsText ? ` with ${objectsText} helping the routine` : ""}${meaningText}${missionText}.`;

    case "routine_wash":
      return `${mascot} helped the ${subject} feel fresh and cared for. The scene felt steady and calm${objectsText ? ` as ${objectsText} became part of the moment` : ""}${meaningText}${missionText}.`;

    case "routine_play":
      return `${mascot} turned the ${subject} into a playful moment. There was movement, joy, and curiosity${objectsText ? ` around ${objectsText}` : ""}${meaningText}${missionText}.`;

    case "routine_learn":
      return `${mascot} helped the ${subject} become part of learning. The scene invited focus and discovery${objectsText ? ` with ${objectsText} supporting the lesson` : ""}${meaningText}${missionText}.`;

    case "routine_eat":
      return `${mascot} welcomed the ${subject} into a warm mealtime scene. Everything felt gentle and organized${objectsText ? ` with ${objectsText} nearby` : ""}${meaningText}${missionText}.`;

    case "calm_breathe":
      return `${mascot} slowed everything down around the ${subject}. The moment became peaceful, easy to follow, and calm${objectsText ? ` beside ${objectsText}` : ""}${meaningText}${missionText}.`;

    case "feelings_support":
      return `${mascot} stayed near the ${subject} and helped it feel understood. The scene felt safe, warm, and reassuring${objectsText ? ` with ${objectsText} in the world around it` : ""}${meaningText}${missionText}.`;

    case "outside_explore":
      return `${mascot} explored the world around the ${subject}. The scene opened up with wonder and discovery${objectsText ? ` alongside ${objectsText}` : ""}${meaningText}${missionText}.`;

    case "friendship":
      return `${mascot} welcomed the ${subject} into a kind moment of connection. The scene felt warm and friendly${objectsText ? ` with ${objectsText} nearby` : ""}${meaningText}${missionText}.`;

    case "storytelling":
      return `${mascot} helped the ${subject} become the center of a little story world. Everything around it started to feel meaningful${objectsText ? `, including ${objectsText}` : ""}${meaningText}${missionText}.`;

    default:
      return `${mascot} stayed close to the ${subject} and discovered what it could become. The scene felt clear and intentional${objectsText ? ` with ${objectsText} nearby` : ""}${meaningText}${missionText}.`;
  }
}

function buildStoryText(input: StorySceneInput): StoryOutput {
  const scene = composeSceneAssets(input);

  const brain = analyzeDrawing({
    title: cleanText(input.title, 80) || undefined,
    subtitle: cleanText(input.subtitle, 140) || undefined,
    prompt: cleanText(input.prompt, 180) || undefined,
    description: cleanText(input.description, 180) || undefined,
    labels: Array.isArray(input.labels) ? input.labels : undefined,
    subjectGuess: cleanText(scene.inferredSubject, 60) || undefined,
    missionTitle: cleanText(input.missionTitle, 80) || undefined,
    missionGoal: cleanText(input.goal, 120) || undefined,
  });

  const mascot = "Yimma";
  const inferredSubject =
    cleanText(brain.displayName, 60) ||
    cleanText(scene.inferredSubject, 60) ||
    "unknown";

  const subject = lowerSubject(inferredSubject);
  const subjectTitle = humanizeSubject(inferredSubject);
  const background = normalizeBackgroundLabel(
    cleanText(scene?.background?.label, 60) ||
      cleanText(brain.suggestedSetting, 60) ||
      "a calm place"
  );

  const objectLabels = uniqueStrings([
    ...(Array.isArray(scene?.supportingObjects)
      ? scene.supportingObjects.map((o) => cleanText(o?.label, 40))
      : []),
    ...(Array.isArray(input.labels) ? input.labels.map((x) => cleanText(x, 40)) : []),
  ]);

  const objectsText = joinLabels(objectLabels);
  const titleBase = cleanText(input.title, 80);
  const scenePrompt = cleanText(input.prompt || input.description || input.subtitle, 180);
  const goalText = cleanText(input.goal, 120);

  const firstMeaning = cleanText(brain.meaningTags?.[0], 40);
  const secondMeaning = cleanText(brain.meaningTags?.[1], 40);
  const meaningText = firstMeaning
    ? ` while carrying ideas of ${firstMeaning}${secondMeaning ? ` and ${secondMeaning}` : ""}`
    : "";

  const missionExplanation = cleanText(brain.missionBridge?.explanation, 140).toLowerCase();

  const missionText =
    brain.missionBridge.relevance !== "none"
      ? ` and gently connected to ${goalText || "the child's mission"} through ${
          missionExplanation || "a meaningful bridge"
        }`
      : goalText
      ? ` and gently moved toward ${goalText}`
      : "";

  const intro =
    titleBase && titleBase.toLowerCase() !== `the ${subject} story`
      ? `In ${background}, ${mascot} noticed ${subject} and understood that this scene was about ${cleanText(titleBase, 80).toLowerCase()}.`
      : `In ${background}, ${mascot} noticed ${subject}. The ${subject} became the clear center of the story.`;

  const middle = buildIntentMiddle(
    cleanText(scene?.detectedIntent, 60) || "unknown",
    mascot,
    subject,
    background,
    objectsText,
    meaningText,
    missionText
  );

  const ending =
    scenePrompt
      ? `By the end, the ${subject} felt more understood. ${mascot} helped turn the drawing into a real story moment inspired by ${scenePrompt.toLowerCase()}${goalText ? ` and gently guided it toward ${goalText}` : ""}.`
      : `By the end, the ${subject} felt safe, understood, and important. ${mascot} helped turn the drawing into a real story moment${goalText ? ` that gently moved toward ${goalText}` : ""}.`;

  const full = `${intro} ${middle} ${ending}`.replace(/\s+/g, " ").trim();

  return {
    title: titleBase || `The ${cap(subjectTitle)} Story`,
    intro,
    middle,
    ending,
    full,
    backgroundLabel: cleanText(scene?.background?.label, 60) || "calm space",
    mascotLabel: cleanText(scene?.mascotPose?.label, 60) || "gentle pose",
    objectLabels,
    detectedIntent: cleanText(scene?.detectedIntent, 60) || "unknown",
    inferredSubject,
  };
}

export function generateStoryFromScene(input: StorySceneInput): StoryOutput {
  return buildStoryText(input);
}

// -----------------------
// helpers
// -----------------------
function clamp(n: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, n));
}

function normalizeMode(mode: any): MissionMode {
  const m = String(mode ?? "routine").toLowerCase().trim();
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
  if (m === "active") return "move";
  if (m === "creative") return "objects";
  return "routine";
}

function normalizeMusicMode(mode: MissionMode): string {
  switch (mode) {
    case "selfcare":
      return "routine";
    case "help":
      return "calm";
    case "objects":
      return "routine";
    case "move":
      return "move";
    case "calm":
      return "calm";
    case "routine":
    default:
      return "routine";
  }
}

function pickMissionMusicTrack(
  mode: MissionMode,
  serverMode?: ServerMode | "fallback"
): string | undefined {
  const safeMode = normalizeMusicMode(mode);
  const picker: any = pickMusicTrack;
  return picker({
    mode: safeMode,
    serverMode,
  });
}

const MOTIONS: MissionStep["motion"][] = [
  "tap",
  "point",
  "wave",
  "breathe",
  "inout",
  "brushUpDown",
  "brushCircles",
  "rinse",
  "spit",
  "smile",
  "celebrate",
  "step",
  "reach",
  "hold",
];

function normalizeMotion(
  v: any,
  fallback: MissionStep["motion"] = "hold"
): MissionStep["motion"] {
  const m = String(v ?? "").trim();
  return (MOTIONS as string[]).includes(m) ? (m as MissionStep["motion"]) : fallback;
}

function normalizeProps(v: any): string[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const out = v
    .map((p) => cleanText(p, 24))
    .filter(Boolean)
    .slice(0, 6);
  return out.length ? out : undefined;
}

/**
 * ✅ Canonical step normalizer
 * Accepts either server step shape OR missionEngine step shape and returns MissionStep.
 */
function normalizeStep(input: any, idx: number, taskTitle: string): MissionStep | null {
  const id = cleanText(input?.id, 40) || `st_${idx}`;

  const caption =
    cleanText(input?.caption, 80) ||
    cleanText(input?.title, 80) ||
    cleanText(input?.text, 80) ||
    `Step ${idx + 1}`;

  const say =
    cleanText(input?.say, 240) ||
    cleanText(input?.narration, 240) ||
    cleanText(input?.helpSay, 240) ||
    cleanText(caption, 240) ||
    cleanText(taskTitle, 240) ||
    "Next step.";

  const rawMs =
    Number(input?.durationMs) > 0
      ? Number(input.durationMs)
      : Number(input?.durationSec) > 0
      ? Number(input.durationSec) * 1000
      : 3500;

  const durationMs = clamp(Math.round(rawMs), 900, 12000);

  const motion = normalizeMotion(input?.motion ?? input?.animationId, "hold");

  const chant = cleanText(input?.chant, 90) || undefined;
  const praise = cleanText(input?.praise, 120) || undefined;
  const helpSay = cleanText(input?.helpSay, 240) || undefined;
  const waitMode: WaitMode | undefined =
    input?.waitMode === "timer"
      ? "timer"
      : input?.waitMode === "confirm"
      ? "confirm"
      : undefined;

  return {
    id,
    caption,
    say,
    motion,
    props: normalizeProps(input?.props),
    durationMs,
    chant,
    praise,
    helpSay,
    waitMode,
  };
}

function ensureMinSteps(steps: MissionStep[]): MissionStep[] {
  if (steps.length >= 5) return steps;
  if (steps.length === 0) {
    return [
      {
        id: "st_0",
        caption: "Begin",
        say: "Let’s begin.",
        motion: "hold",
        durationMs: 3500,
      },
      {
        id: "st_1",
        caption: "Try the first step",
        say: "Try the first small step.",
        motion: "point",
        durationMs: 3500,
      },
      {
        id: "st_2",
        caption: "Keep going",
        say: "Keep going one small step at a time.",
        motion: "step",
        durationMs: 3500,
      },
      {
        id: "st_3",
        caption: "Check your work",
        say: "Check if it feels better than before.",
        motion: "hold",
        durationMs: 3500,
      },
      {
        id: "st_4",
        caption: "Finish",
        say: "You did it.",
        motion: "celebrate",
        durationMs: 3500,
      },
    ];
  }

  const extraNeeded = 5 - steps.length;
  const base = steps.slice();
  for (let i = 0; i < extraNeeded; i++) {
    const src = steps[Math.min(i, steps.length - 1)];
    base.push({
      ...src,
      id: `${src.id}_x${i + 1}`,
      caption: src.caption,
      say: src.say,
      motion: src.motion,
      durationMs: clamp(src.durationMs, 900, 8000),
    });
  }
  return base;
}

function getServerUrl() {
  const envUrl =
    (typeof process !== "undefined" &&
      (process as any)?.env?.EXPO_PUBLIC_YIMMA_SERVER_URL) ||
    (typeof process !== "undefined" &&
      (process as any)?.env?.EXPO_PUBLIC_SERVER_URL);
  const runtimeUrl = (globalThis as any)?.__YIMMA_SERVER_URL__;
  const url = String(runtimeUrl || envUrl || "http://10.0.0.205:3333").trim();
  return url || "http://10.0.0.205:3333";
}

// -----------------------
// SERVER (optional)
// -----------------------
async function postJsonWithTimeout(url: string, body: any, ms = 12000) {
  const controller = new AbortController();
  const t = setTimeout(() => controller.abort(), ms);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const text = await res.text();
    let parsed: any = text;
    try {
      parsed = JSON.parse(text);
    } catch {}
    if (!res.ok) return { ok: false as const, status: res.status, body: parsed };
    return { ok: true as const, status: res.status, body: parsed };
  } finally {
    clearTimeout(t);
  }
}

export type MissionPlan = {
  version: 1;
  title: string;
  mode: MissionMode;
  totalDurationSec: number;
  steps: Array<{
    id: string;
    caption: string;
    say: string;
    durationSec: number;
    motion?: MissionStep["motion"];
    animationId?: string;
    props?: string[];
    chant?: string;
    praise?: string;
    helpSay?: string;
    waitMode?: WaitMode;
  }>;
};

export async function fetchMissionPlanFromServer(args: {
  task: string;
  mode: MissionMode;
  kid: KidProfile;
  locale?: string;
  durationSecHint?: number;
}) {
  const base = getServerUrl().replace(/\/+$/, "");
  const url = `${base}/v1/mission/plan`;
  return postJsonWithTimeout(url, args, 12000);
}

function planToScript(plan: MissionPlan): MissionScript | null {
  const title = cleanText(plan?.title, 80) || "Mission";
  const rawSteps = Array.isArray(plan?.steps) ? plan.steps : [];
  if (!rawSteps.length) return null;

  const steps = rawSteps
    .slice(0, 16)
    .map((s, idx) => normalizeStep(s, idx, title))
    .filter(Boolean) as MissionStep[];

  const safeSteps = ensureMinSteps(steps);
  if (safeSteps.length < 3) return null;

  return {
    title,
    steps: safeSteps,
    autoSpeak: true,
    from: "server",
  };
}

// -----------------------
// FALLBACK ENGINE
// -----------------------
export function buildMissionScript(
  task: string,
  mode: MissionMode,
  kid: KidProfile
): MissionScript {
  const cleanTask = cleanText(task, 140);
  const m = normalizeMode(mode);

  const safeKid: KidProfile = {
    name: cleanText(kid?.name || "Kid", 24),
    age: clamp(Number(kid?.age ?? 6), 2, 14),
  };

  const teach = generateMissionTeach(cleanTask, m, safeKid);

  const rawSteps = generateMissionSteps(cleanTask, m, safeKid) as any[];

  const normalized = (Array.isArray(rawSteps) ? rawSteps : [])
    .slice(0, 16)
    .map((s, idx) => normalizeStep(s, idx, cleanTask || "Mission"))
    .filter(Boolean) as MissionStep[];

  const steps = ensureMinSteps(normalized);

  return {
    title: cleanTask || "Mission",
    steps,
    autoSpeak: true,
    from: "fallback",
    why: teach.why,
    impact: teach.impact,
    identity: teach.identity,
    caregiverTip: teach.caregiverTip,
    musicTrackId: pickMissionMusicTrack(m, "fallback"),
  };
}

// -----------------------
// SERVER-FIRST
// -----------------------
export async function buildMissionScriptServerFirst(
  task: string,
  mode: MissionMode,
  kid: KidProfile,
  opts?: { durationSecHint?: number; locale?: string; serverMode?: ServerMode }
): Promise<MissionScript> {
  const cleanTask = cleanText(task, 140);
  const m = normalizeMode(mode);

  const safeKid: KidProfile = {
    name: cleanText(kid?.name || "Kid", 24),
    age: clamp(Number(kid?.age ?? 6), 2, 14),
  };

  const fallback = buildMissionScript(cleanTask, m, safeKid);
  if (!cleanTask) return fallback;

  const serverMode = opts?.serverMode;

  try {
    const res = await fetchMissionPlanFromServer({
      task: cleanTask,
      mode: m,
      kid: safeKid,
      locale: opts?.locale,
      durationSecHint: opts?.durationSecHint,
    });

    if (res.ok) {
      const raw = (res.body as any)?.plan ?? res.body;

      const plan: MissionPlan = {
        version: 1,
        title: cleanText(raw?.title, 80) || fallback.title,
        mode: normalizeMode(raw?.mode ?? m),
        totalDurationSec: clamp(Number(raw?.totalDurationSec ?? 30), 10, 600),
        steps: Array.isArray(raw?.steps) ? raw.steps : [],
      };

      const serverScript = planToScript(plan);
      if (serverScript) {
        return {
          ...serverScript,
          why: fallback.why,
          impact: fallback.impact,
          identity: fallback.identity,
          caregiverTip: fallback.caregiverTip,
          musicTrackId: pickMissionMusicTrack(m, serverMode),
        };
      }
    }
  } catch {
    // ignore and fallback
  }

  return fallback;
}

// -----------------------------------------------------------------------------
// ✅ Back-compat export: buildCaregiverMission
// -----------------------------------------------------------------------------
export type CaregiverMissionInput = {
  task: string;
  mode?: string;
  kid?: any;
};

export type CaregiverMissionOutput = {
  teach: { why: string; impact: string; identity: string };
  steps: Array<{ id: string; caption: string; say: string; durationMs: number }>;
};

export async function buildCaregiverMission(
  taskOrInput: string | CaregiverMissionInput,
  modeArg?: string,
  kidArg?: any
): Promise<CaregiverMissionOutput> {
  const task = typeof taskOrInput === "string" ? taskOrInput : taskOrInput.task;
  const mode =
    typeof taskOrInput === "string"
      ? modeArg || "routine"
      : taskOrInput.mode || "routine";
  const kid = typeof taskOrInput === "string" ? kidArg : taskOrInput.kid;

  const teach = generateMissionTeach(task, mode as any, kid);
  const stepsRaw = generateMissionSteps(task, mode as any, kid) as any[];

  const safe = (Array.isArray(stepsRaw) ? stepsRaw : [])
    .slice(0, 16)
    .map((s, i) => normalizeStep(s, i, cleanText(task, 140) || "Mission"))
    .filter(Boolean) as MissionStep[];

  const steps = ensureMinSteps(safe).map((s, i) => ({
    id: s.id || `step_${i + 1}`,
    caption: s.caption || `Step ${i + 1}`,
    say: s.say || s.caption || `Do: ${s.caption || task}`,
    durationMs: clamp(Number(s.durationMs || 3500), 900, 12000),
  }));

  return {
    teach: {
      why: teach?.why || "Let’s do this step by step.",
      impact: teach?.impact || "You’re building confidence and independence.",
      identity: teach?.identity || "I can do hard things.",
    },
    steps: steps.length
      ? steps
      : [
          {
            id: "step_1",
            caption: cleanText(task, 80) || "Mission",
            say: cleanText(task, 200) || "Let’s begin.",
            durationMs: 3500,
          },
        ],
  };
}