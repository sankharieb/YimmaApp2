// ai/missionPlanner.ts
// ✅ FULL FILE — Server-first Mission Script generator for Life Skills
// ✅ Compatible with BOTH call styles:
//    1) buildMissionScriptServerFirst(task, mode, kid) -> MissionScript
//    2) buildMissionScriptServerFirst({ task, mode, kid, ... }) -> { script, from }
// Produces step-by-step script with narration + matching animationId.

import { DEFAULT_CHILD_NAME } from "../domain/childProfileSpine";

export type MissionMode = "routine" | "selfcare" | "calm" | "help" | "move" | "objects";

export type KidProfile = { name: string; age: number };

export type MissionStep = {
  id: string;
  caption: string; // short on-screen
  say: string; // what voice says
  durationSec: number; // how long to show this step
  animationId: string; // maps to a Lottie or an internal animation key in MissionPlayer
};

export type MissionScript = {
  title: string;
  mode: MissionMode;
  musicTrackId: string; // "calm" etc
  steps: MissionStep[];
};

const DEFAULT_SERVER_URL = "http://10.0.0.205:3333";

function getServerUrl() {
  // Expo supports EXPO_PUBLIC_* env vars at build time.
  // We avoid assumptions about your config system, but allow an override if present.
  const envUrl =
    (typeof process !== "undefined" && (process as any)?.env?.EXPO_PUBLIC_YIMMA_SERVER_URL) ||
    (typeof process !== "undefined" && (process as any)?.env?.EXPO_PUBLIC_SERVER_URL);
  const runtimeUrl = (globalThis as any)?.__YIMMA_SERVER_URL__;
  const url = String(runtimeUrl || envUrl || DEFAULT_SERVER_URL).trim();
  return url || DEFAULT_SERVER_URL;
}

function cleanText(s: any, max = 120) {
  return String(s ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

function clamp(n: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, n));
}

function normalizeMode(mode: any): MissionMode {
  const m = String(mode ?? "routine").toLowerCase().trim();
  if (m === "routine" || m === "selfcare" || m === "calm" || m === "help" || m === "move" || m === "objects") return m;
  if (m === "active") return "move";
  return "routine";
}

function safeMusicTrackId(raw: any) {
  const v = String(raw ?? "").toLowerCase().trim();
  const ok = new Set(["calm", "focus", "happy", "sparkle", "bounce", "dream", "mystery", "soft", "magic"]);
  return ok.has(v) ? v : "calm";
}

// We keep animationIds simple and deterministic.
// Later: server can return explicit animationId per step.
function animationForCaption(caption: string) {
  const c = caption.toLowerCase();
  if (c.includes("check") || c.includes("done") || c.includes("better") || c.includes("finish")) return "check";
  if (c.includes("wash") || c.includes("clean")) return "clean";
  if (c.includes("breathe") || c.includes("calm")) return "calm";
  return "pulse";
}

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

export type BuildMissionArgs = {
  task: string;
  mode: MissionMode;
  kid: KidProfile;
  durationSecHint?: number;
  locale?: string;
};

/**
 * Core builder that returns both the script and whether it came from server or fallback.
 */
async function buildMissionScriptServerFirstDetailed(
  args: BuildMissionArgs
): Promise<{ script: MissionScript; from: "server" | "fallback" }> {
  const task = cleanText(args.task, 80);
  const mode = normalizeMode(args.mode);
  const kid = args.kid;

  // --------------------
  // Try server
  // --------------------
  try {
    const base = getServerUrl();
    const url = `${base.replace(/\/+$/, "")}/v1/mission/plan`;

    const res = await postJsonWithTimeout(
      url,
      { task, mode, kid, durationSecHint: args.durationSecHint, locale: args.locale },
      12000
    );

    if (res.ok) {
      const planRaw = (res.body as any)?.plan ?? res.body;
      const title = cleanText(planRaw?.title, 80) || task || "Mission";
      const musicTrackId = safeMusicTrackId(planRaw?.musicTrackId);

      const stepsRaw = Array.isArray(planRaw?.steps) ? planRaw.steps : [];
      const steps: MissionStep[] = stepsRaw.slice(0, 10).map((s: any, idx: number) => {
        const caption = cleanText(s?.caption ?? s?.say, 70) || `Step ${idx + 1}`;
        const say = cleanText(s?.say ?? caption, 220) || caption;

        return {
          id: cleanText(s?.id, 32) || `st_${idx}`,
          caption,
          say,
          durationSec: clamp(Number(s?.durationSec ?? 3), 2, 25),
          animationId: cleanText(s?.animationId, 40) || animationForCaption(caption),
        };
      });

      // If server gave us at least 3 usable steps, use it
      if (steps.length >= 3) {
        return { script: { title, mode, musicTrackId, steps }, from: "server" };
      }
    }
  } catch {
    // ignore and fallback
  }

  // --------------------
  // Fallback (deterministic short “story-like” steps)
  // --------------------
  const title = task ? `Mission: ${task}` : "Mission";
  const steps: MissionStep[] = [
    {
      id: "s1",
      caption: "Get ready",
      say: `Okay. Mission time: ${task || "your task"}. Step one: get ready and look at what you need.`,
      durationSec: 5,
      animationId: "pulse",
    },
    {
      id: "s2",
      caption: "Do the next tiny step",
      say: "Step two: do the next small step. Slow is smart.",
      durationSec: 6,
      animationId: "pulse",
    },
    {
      id: "s3",
      caption: "Check your progress",
      say: "Step three: check. Is it better than before? Better is enough.",
      durationSec: 6,
      animationId: "check",
    },
    {
      id: "s4",
      caption: "Great job",
      say: "You did it. That was brave.",
      durationSec: 4,
      animationId: "check",
    },
  ];

  return { script: { title, mode, musicTrackId: "calm", steps }, from: "fallback" };
}

/**
 * ✅ Public API (overloaded) to avoid breaking existing callers.
 * - If called with (task, mode, kid) -> returns MissionScript (simple)
 * - If called with (args) -> returns { script, from } (detailed)
 */
export async function buildMissionScriptServerFirst(task: string, mode: MissionMode, kid: KidProfile): Promise<MissionScript>;
export async function buildMissionScriptServerFirst(
  args: BuildMissionArgs
): Promise<{ script: MissionScript; from: "server" | "fallback" }>;
export async function buildMissionScriptServerFirst(
  a: string | BuildMissionArgs,
  b?: MissionMode,
  c?: KidProfile
): Promise<MissionScript | { script: MissionScript; from: "server" | "fallback" }> {
  // Object form
  if (typeof a === "object" && a && "task" in a) {
    return await buildMissionScriptServerFirstDetailed(a as BuildMissionArgs);
  }

  // Positional form
  const task = String(a ?? "");
  const mode = normalizeMode(b);
  const kid = c || { name: DEFAULT_CHILD_NAME, age: 6 };
  const res = await buildMissionScriptServerFirstDetailed({ task, mode, kid });
  return res.script;
}
