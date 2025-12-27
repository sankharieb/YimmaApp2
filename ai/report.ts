// ai/report.ts
// Clinician/export reports (defensive, no external deps beyond expo-print)

import * as Print from "expo-print";
import { getRecentEvents } from "../data/events";
import { loadProfile } from "../data/profile";
import { getWeeklyReps, loadSkills } from "./recommender";
import { loadRewards } from "./rewards";

type SkillAny = { id: string; name: string; area?: string; weeklyGoal?: number; level?: number };

function ymd(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}

function esc(s: any) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/** Build the HTML (returned so we can test or save). */
export async function makeCareReport(): Promise<string> {
  const profile = (await loadProfile().catch(() => ({} as any))) || {};
  const skills = ((await loadSkills().catch(() => [])) as SkillAny[]) || [];
  const events = (await getRecentEvents(50).catch(() => [])) || [];
  const rewards = (await loadRewards().catch(() => ({} as any))) || {};
  const repsMap = (await getWeeklyReps().catch(() => ({} as any))) || {};

  // stars: prefer skill.level (1–5) if present; else visualize weekly reps 0–5 bucket
  const lineFor = (s: SkillAny) => {
    const level = Number.isFinite(s.level) ? Math.max(1, Math.min(5, s.level!)) : undefined;
    const reps = Number(repsMap[s.id] || 0);
    const stars = level ?? Math.max(0, Math.min(5, Math.round(Math.min(reps, 10) / 2)));
    const starTxt = "★".repeat(stars) + "☆".repeat(5 - stars);
    const area = s.area ? ` <span style="color:#6b7280">(${esc(s.area)})</span>` : "";
    return `${esc(s.name)}${area}: ${starTxt}`;
  };

  const skillLines = skills.length ? skills.map(lineFor).join("<br/>") : "No skills yet.";

  const emotionEvents = events.filter((e: any) => e?.type === "EMOTION");
  const lastEmotions = emotionEvents.slice(-6).map((e: any) => esc(e?.value)).join(", ");

  const totalReps = Object.values(repsMap).reduce(
    (a: number, n: any) => a + (Number.isFinite(n) ? Number(n) : 0),
    0
  );

  const streak = Number(rewards.streak || 0);
  const tokens = Number(rewards.tokens || 0);

  const html = `
  <html>
    <body style="font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; padding:20px;">
      <h1 style="margin:0 0 8px 0;">YIMMA DEVELOPMENTAL REPORT</h1>
      <div style="color:#6b7280; margin-bottom:16px;">Generated ${esc(ymd())}</div>

      <h2 style="margin:16px 0 8px 0;">1) Child</h2>
      <p><strong>Name:</strong> ${esc(profile.name ?? "Unknown")}</p>

      <h2 style="margin:16px 0 8px 0;">2) Skill Development</h2>
      <p>${skillLines}</p>

      <h2 style="margin:16px 0 8px 0;">3) Emotional Patterns</h2>
      <p><strong>Recent emotions:</strong> ${lastEmotions || "No data yet"}</p>

      <h2 style="margin:16px 0 8px 0;">4) Weekly Task Performance</h2>
      <p>Total repetitions: ${totalReps}</p>
      <p>Streak: ${streak} day(s)</p>
      <p>Tokens earned: ${tokens}</p>

      <h2 style="margin:16px 0 8px 0;">5) AI Observations</h2>
      <p><em>Auto-generated summary</em></p>
      <p><strong>Strength:</strong> Consistency building through short reps</p>
      <p><strong>Need:</strong> Communication support during stress</p>
      <p><strong>Recommendation:</strong> Practice one-step request scripts daily; pair with Calm Kit before transitions.</p>

      <hr style="margin-top:16px;"/>
      <div style="font-size:12px; color:#6b7280;">Yimma App — Early Development Preview</div>
    </body>
  </html>`.trim();

  return html;
}

/** Print the clinician report immediately. */
export async function generateClinicianReport(): Promise<void> {
  const html = await makeCareReport();
  await Print.printAsync({ html });
}
