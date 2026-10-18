// ai/missionClient.ts
// ✅ FULL FILE — Mission Plan client (Server AI-first, safe fallback)
// Used by:
// - app/(tabs)/lifeskills.tsx  -> missionToMovie() -> fetchMissionPlan()
//
// What this does:
// - Calls your AI server for a kid-friendly "mission plan" (narration + frames + music)
// - Works on:
//    ✅ iOS simulator
//    ✅ Android emulator
//    ✅ Real device on Wi-Fi (LAN IP)
// - Has a deterministic fallback (so the app NEVER breaks if server is down)
//
// IMPORTANT:
// 1) Set your server URL via env when possible:
//    EXPO_PUBLIC_YIMMA_AI_URL=http://192.168.1.20:3333
// 2) If you don't set it, this file will try sensible defaults.

import { Platform } from "react-native";

// If you already export MissionMode from ai/storygen.ts, you can import it here.
// Otherwise keep this local union in sync with your app.
export type MissionMode = "routine" | "selfcare" | "calm" | "help" | "move" | "objects";

export type FetchMissionPlanInput = {
  task: string;
  mode: MissionMode;
  age?: number; // default 6
  name?: string; // default "friend"
  kidKey?: string; // optional profile key if you maintain one
  seed?: string; // optional deterministic seed
};

export type MissionPlan = {
  title: string;
  narration: string[]; // step-by-step lines (kid-friendly)
  frames: any[]; // AnimPlayer-compatible frames (server decides the schema)
  fps?: number;
  musicTrackId?: string; // must match your MUSIC_TRACKS keys ("calm","focus","happy",etc.)
  visualSteps?: Array<{ icon: string; motion: string; label: string; hint?: string }>;
  meta?: Record<string, any>;
};

const DEFAULT_TIMEOUT_MS = 12000;

/**
 * Resolve server base URL in a way that works across:
 * - iOS sim: localhost
 * - Android emulator: 10.0.2.2
 * - Real device: must use LAN IP (e.g., 192.168.x.x)
 */
export function resolveAiServerBaseUrl(): string {
  // Best: set EXPO_PUBLIC_YIMMA_AI_URL in .env (or app config)
  const envUrl =
    (process.env.EXPO_PUBLIC_YIMMA_AI_URL as string | undefined) ||
    (process.env.EXPO_PUBLIC_AI_SERVER_URL as string | undefined);

  if (envUrl && typeof envUrl === "string" && envUrl.trim()) {
    return envUrl.trim().replace(/\/+$/, "");
  }

  // Fallbacks:
  // - Android emulator can't reach localhost on your machine; use 10.0.2.2
  // - iOS simulator can use localhost
  if (Platform.OS === "android") {
    return "http://10.0.2.2:3333";
  }
  return "http://localhost:3333";
}

function cleanTask(task: string) {
  return String(task ?? "").trim().replace(/\s+/g, " ").slice(0, 160);
}

function normalizeMode(mode: any): MissionMode {
  const m = String(mode ?? "routine").toLowerCase().trim();
  if (m === "routine" || m === "selfcare" || m === "calm" || m === "help" || m === "move" || m === "objects") return m;
  return "routine";
}

function clampAge(age: any) {
  const n = Number(age);
  if (!Number.isFinite(n)) return 6;
  return Math.max(2, Math.min(14, Math.round(n)));
}

async function fetchJson(url: string, body: any, timeoutMs = DEFAULT_TIMEOUT_MS) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body ?? {}),
      signal: ctrl.signal,
    });

    const text = await res.text();
    let data: any = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = { ok: false, error: "Non-JSON response from server." };
    }

    if (!res.ok) {
      const msg = data?.error || `HTTP ${res.status}`;
      throw new Error(msg);
    }

    return data;
  } finally {
    clearTimeout(t);
  }
}

/**
 * ✅ Server-first mission plan
 * Your server currently has /v1/story for drawing-based stories.
 * For missions, this client tries (in order):
 *  1) POST /v1/mission/plan
 *  2) POST /v1/mission
 *  3) POST /v1/story  (as a last resort, then converts story->mission-ish output)
 *
 * If server is unreachable, returns a safe deterministic fallback plan.
 */
export async function fetchMissionPlan(input: FetchMissionPlanInput): Promise<MissionPlan> {
  const baseUrl = resolveAiServerBaseUrl();

  const task = cleanTask(input?.task);
  const mode = normalizeMode(input?.mode);
  const age = clampAge(input?.age);
  const name = String(input?.name ?? "friend").slice(0, 24);
  const seed = (input?.seed ? String(input.seed) : "") || `mission:${mode}:${task}:${age}`;

  if (!task) {
    // Never throw on empty task; return a safe plan.
    return fallbackMissionPlan({ task: "a small mission", mode, age, name, seed });
  }

  const payload = {
    task,
    mode,
    age,
    name,
    kidKey: input?.kidKey,
    seed,
  };

  // ---- Try dedicated mission endpoints first ----
  const candidates = [`${baseUrl}/v1/mission/plan`, `${baseUrl}/v1/mission`];

  for (const url of candidates) {
    try {
      const data = await fetchJson(url, payload);

      // Accept either { ok:true, output:{...} } OR direct plan shape
      const plan = data?.output ?? data;

      const normalized = normalizePlan(plan, { task, mode, age, name, seed });
      if (normalized) return normalized;
    } catch {
      // try next endpoint
    }
  }

  // ---- Last resort: reuse /v1/story and convert output to a mission plan ----
  try {
    const storyData = await fetchJson(`${baseUrl}/v1/story`, {
      name,
      age,
      mode: "calm", // server story uses vibe/mode; keep calm
      vibe: "soft",
      theme: mode === "selfcare" ? "confidence" : "kindness",
      sceneId: "",
      seed,
      // if your server expects sketch/meta/actors, they can be omitted
    });

    const out = storyData?.output;
    const title = out?.title ? String(out.title) : `Mission: ${capitalize(task)}`;
    const storyText = out?.story ? String(out.story) : "";

    const narration = storyText
      ? storyText
          .split("\n")
          .map((s: string) => s.trim())
          .filter(Boolean)
          .slice(0, 8)
      : buildDefaultNarration(task);

    return {
      title,
      narration,
      frames: [], // without a true mission renderer on server, keep empty frames (still playable with narration + music)
      fps: 18,
      musicTrackId: modeToMusic(mode),
      visualSteps: buildDefaultVisualSteps(task, mode),
      meta: { source: "server:/v1/story->converted", baseUrl },
    };
  } catch {
    // ---- Fallback if server isn't reachable ----
    return fallbackMissionPlan({ task, mode, age, name, seed, baseUrl });
  }
}

/* ============================================================
   Helpers
   ============================================================ */

function normalizePlan(plan: any, ctx: { task: string; mode: MissionMode; age: number; name: string; seed: string }): MissionPlan | null {
  if (!plan || typeof plan !== "object") return null;

  const title = typeof plan.title === "string" && plan.title.trim() ? plan.title.trim() : `Mission: ${capitalize(ctx.task)}`;

  // narration can be string[] or string; normalize to string[]
  let narration: string[] = [];
  if (Array.isArray(plan.narration)) {
    narration = plan.narration.map((x: any) => String(x).trim()).filter(Boolean);
  } else if (typeof plan.narration === "string") {
    narration = plan.narration
      .split("\n")
      .map((s: string) => s.trim())
      .filter(Boolean);
  } else if (Array.isArray(plan.steps)) {
    // sometimes servers return steps
    narration = plan.steps.map((x: any) => String(x).trim()).filter(Boolean);
  }

  if (!narration.length) narration = buildDefaultNarration(ctx.task);

  const frames = Array.isArray(plan.frames) ? plan.frames : [];
  const fps = typeof plan.fps === "number" ? plan.fps : 18;

  const musicTrackId =
    (typeof plan.musicTrackId === "string" && plan.musicTrackId.trim()) ||
    (typeof plan.loop === "string" && plan.loop.trim()) ||
    modeToMusic(ctx.mode);

  const visualSteps = Array.isArray(plan.visualSteps) ? plan.visualSteps : buildDefaultVisualSteps(ctx.task, ctx.mode);

  return {
    title,
    narration: narration.slice(0, 12),
    frames,
    fps,
    musicTrackId,
    visualSteps,
    meta: {
      ...(plan.meta && typeof plan.meta === "object" ? plan.meta : {}),
      source: plan.meta?.source ?? "server:mission",
      seed: plan.seed ?? ctx.seed,
    },
  };
}

function modeToMusic(mode: MissionMode): string {
  // Must match your AnimPlayer MUSIC_TRACKS keys.
  switch (mode) {
    case "calm":
      return "calm";
    case "selfcare":
      return "focus";
    case "help":
      return "happy";
    case "move":
      return "bounce";
    case "objects":
      return "sparkle";
    case "routine":
    default:
      return "calm";
  }
}

function buildDefaultNarration(task: string): string[] {
  const t = cleanTask(task) || "your mission";
  return [
    `Okay! Mission time: ${t}.`,
    "Step 1: Get ready and look at what you need.",
    "Step 2: Do the next small step—slow is smart.",
    "Step 3: Check: is it better than before? Better is enough.",
    "If you get stuck, pause and ask your helper for one small step.",
    "Nice work. Mission complete!",
  ];
}

function buildDefaultVisualSteps(task: string, mode: MissionMode) {
  const t = cleanTask(task) || "your mission";
  const common = [
    { icon: "start", motion: "tap", label: "Start with one small step", hint: "Only the next step—not all of it." },
    { icon: "pause", motion: "breathe", label: "Tiny break", hint: "One calm breath." },
    { icon: "check", motion: "hold", label: "Check your work", hint: "Better is enough." },
    { icon: "helper", motion: "wave", label: "Ask your helper", hint: "Helpers make hard things smaller." },
  ];

  const modeTop: Record<MissionMode, { icon: string; motion: string; label: string; hint?: string }> = {
    routine: { icon: "list", motion: "scroll", label: `Do: ${t}`, hint: "Slow and steady." },
    selfcare: { icon: "heart", motion: "pulse", label: "Care for your body", hint: "Water, breath, or rest." },
    calm: { icon: "breath", motion: "inout", label: "Breathe in… breathe out…", hint: "Count 1…2…3." },
    help: { icon: "talk", motion: "say", label: "Use helper words", hint: "Short words are okay." },
    move: { icon: "feet", motion: "step", label: "Move your body gently", hint: "Small steps first." },
    objects: { icon: "sparkle", motion: "shine", label: "Make it fun", hint: "Add one tiny detail." },
  };

  return [modeTop[mode], ...common];
}

function fallbackMissionPlan(ctx: { task: string; mode: MissionMode; age: number; name: string; seed: string; baseUrl?: string }): MissionPlan {
  const title = `Mission: ${capitalize(ctx.task)}`;
  const narration = buildDefaultNarration(ctx.task);
  return {
    title,
    narration,
    frames: [],
    fps: 18,
    musicTrackId: modeToMusic(ctx.mode),
    visualSteps: buildDefaultVisualSteps(ctx.task, ctx.mode),
    meta: { source: "fallback", seed: ctx.seed, serverBaseUrl: ctx.baseUrl ?? null },
  };
}

function capitalize(s: string) {
  const t = String(s ?? "").trim();
  if (!t) return t;
  return t.charAt(0).toUpperCase() + t.slice(1);
}
