// ai/assessment.ts
import { getRecentCheckins } from "../data/checkins";
import { listEvents } from "../data/events";
import { getWeeklyReps } from "./recommender";

// --- Optional screening (kept simple, expandable later) ---
export const screeningQuestions = [
  { id: "regulation",  prompt: "How often do big feelings disrupt the day?" },   // 1–5
  { id: "independence",prompt: "How independent is the child with daily tasks?" }, // 1–5
  { id: "communication",prompt: "How often are needs expressed clearly?" },       // 1–5
];

export function scoreScreening(answers: Record<string, number>) {
  // Higher is better on independence/communication, lower is better on dysregulation
  const regulation = Number(answers.regulation ?? 3);      // invert
  const independence = Number(answers.independence ?? 3);  // direct
  const communication = Number(answers.communication ?? 3);// direct

  const norm = (v: number) => Math.max(1, Math.min(5, Math.round(v)));
  const regScore = 6 - norm(regulation);      // 1→5, 5→1
  const indScore = norm(independence);
  const comScore = norm(communication);

  const total = regScore + indScore + comScore; // 3..15
  return { regScore, indScore, comScore, total };
}

// --- Assessment summary used by Insights/Reports ---
export async function generateAssessmentSummary() {
  const checkins = await getRecentCheckins(14);   // 2 weeks
  const events   = await listEvents(20);          // last 20 events
  const reps     = await getWeeklyReps();

  // Mood
  const happy = checkins.filter((c: any) => c.mood === "happy").length;
  const stressed = checkins.filter((c: any) => c.mood === "stressed").length;
  const moodSummary =
    stressed > happy
      ? "Child shows more stressed days than happy ones. Consider increasing calming routines."
      : happy > stressed
      ? "Child shows mostly positive emotional days."
      : "Emotional pattern appears mixed.";

  // Regulation
  const avgReg =
    checkins.length > 0
      ? checkins.reduce((a: number, c: any) => a + Number(c.regulation || 2), 0) / checkins.length
      : 2;
  const regSummary =
    avgReg < 1.6 ? "Frequent dysregulation indicates difficulty with emotional control."
    : avgReg < 2.4 ? "Moderate regulation—some days harder than others."
    : "Mostly well-regulated across days.";

  // Independence
  const avgInd =
    checkins.length > 0
      ? checkins.reduce((a: number, c: any) => a + Number(c.independence || 2), 0) / checkins.length
      : 2;
  const indSummary =
    avgInd < 1.6 ? "Child needs frequent assistance with daily tasks."
    : avgInd < 2.4 ? "Child shows developing independence."
    : "Child is becoming more independent.";

  // Skills
  const topSkills = Object.entries(reps || {})
    .sort((a, b) => Number(b[1]) - Number(a[1]))
    .slice(0, 2)
    .map(([skill, n]) => `${skill} (${n as number} reps)`);
  const skillsSummary =
    topSkills.length ? `Most practiced skills: ${topSkills.join(", ")}.` : "No skill practice recorded this week.";

  return {
    moodSummary,
    regSummary,
    indSummary,
    skillsSummary,
    recommendations: buildRecommendations(avgReg, avgInd, events as any[]),
  };
}

function buildRecommendations(avgReg: number, avgInd: number, events: any[]) {
  const out: string[] = [];
  if (avgReg < 2) out.push("Try 3–5 minutes of Calm Kit before transitions (car, store, school).");
  if (avgInd < 2) out.push("Introduce small independent responsibilities (put dish in sink, pick outfit).");
  if (events.some((e) => e.type === "EMOTION")) out.push("Child benefits from emotion labeling — keep using Emotion Mirror.");
  if (events.some((e) => e.type === "SPEECH")) out.push("Practice short speech imitation 3–4 times/week.");
  if (!out.length) out.push("Child is progressing well—keep routines consistent.");
  return out;
}
