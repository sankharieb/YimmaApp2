// ai/dailyBrain.ts
// Daily Brain v2 – turns raw events + practice reps into a
// human-sounding summary Yimma can show on the home screen.

import { listEvents, type EventRecord } from "../data/events";
import { loadProfile } from "../data/profile";
import { getWeeklyReps, loadSkills } from "./recommender";

export type DailyBrainInsight = {
  noticed: string;
  next: string;
  confidence: number; // 0–1
};

type EmotionBucket = "positive" | "stressed" | "mixed" | "none";

function bucketEmotions(values: string[]): EmotionBucket {
  if (!values.length) return "none";
  const positive = ["happy", "calm", "proud", "excited", "okay"];
  const stressed = ["sad", "angry", "worried", "scared", "tired", "overwhelmed"];
  let pos = 0, neg = 0;
  for (const v of values) {
    const t = String(v || "").toLowerCase();
    if (positive.includes(t)) pos++;
    if (stressed.includes(t)) neg++;
  }
  if (pos === 0 && neg === 0) return "none";
  if (pos >= neg * 2) return "positive";
  if (neg >= pos * 2) return "stressed";
  return "mixed";
}

export async function generateDailyBrain(): Promise<DailyBrainInsight> {
  // Pull core signals (defensive)
  const [profile, recentRaw, weeklyReps, skills] = await Promise.all([
    loadProfile().catch(() => null),
    listEvents(20).catch(() => [] as EventRecord[]), // fetch a few to classify emotions
    getWeeklyReps().catch(() => ({} as Record<string, number>)),
    loadSkills().catch(() => [] as { id: string; name: string }[]),
  ]);

  const childName = profile?.name?.trim() || "your child";

  // ===== 1) Emotion pattern over last few events =====
  const emotionEvents = (recentRaw || []).filter(
    (e) => e?.type === "EMOTION" && typeof e?.value === "string"
  );
  const emotionValues = emotionEvents.map((e) => String(e.value));
  const bucket = bucketEmotions(emotionValues);

  let noticedEmotion: string;
  switch (bucket) {
    case "positive":
      noticedEmotion = `${childName} has shown mostly calm or happy check-ins recently.`;
      break;
    case "stressed":
      noticedEmotion = `Yimma noticed more stressed feelings than calm ones lately.`;
      break;
    case "mixed":
      noticedEmotion = `Feelings have been up and down with a mix of calm and stressed check-ins.`;
      break;
    default:
      noticedEmotion = `Yimma doesn’t have enough recent emotion check-ins yet to see a pattern.`;
      break;
  }

  // ===== 2) Practice reps across skills =====
  const entries = Object.entries(weeklyReps || {});
  const totalReps = entries.reduce((sum, [, reps]) => sum + (Number(reps) || 0), 0);

  let practiceLine: string;
  if (!entries.length) {
    practiceLine = `No skill practice has been logged this week yet.`;
  } else {
    entries.sort((a, b) => (Number(b[1]) || 0) - (Number(a[1]) || 0));
    const [topId, topReps] = entries[0];
    const topSkill = skills.find((s) => s.id === topId)?.name ?? "one routine";

    if (totalReps >= 15) {
      practiceLine = `${childName} has been practicing a lot this week — especially “${topSkill}” (about ${topReps} reps).`;
    } else if (totalReps >= 5) {
      practiceLine = `There’s a steady amount of practice happening, with “${topSkill}” getting the most reps so far.`;
    } else {
      practiceLine = `Practice is just getting started. “${topSkill}” has a few reps; there’s room to build a simple daily rhythm.`;
    }
  }

  // ===== 3) Suggest one concrete next step =====
  let nextStep: string;
  if (bucket === "stressed") {
    nextStep =
      `Pick **one calm moment** today and practice a simple communication routine like “I need help.” ` +
      `Use Emotion Mirror or Safe Chat. Keep it short and celebrate any attempt.`;
  } else if (totalReps === 0) {
    nextStep =
      `Choose **one tiny life skill** (e.g., “Brush teeth” or “Pack backpack”) and complete it once together ` +
      `using the checklist view.`;
  } else if (totalReps < 10) {
    nextStep =
      `Keep going with the strongest routine and add **one more rep** today. Use Rewards to mark it as a win.`;
  } else {
    nextStep =
      `${childName} is ready for a gentle stretch: add **one small social/community skill** (say hello, ` +
      `order food, greet a neighbor) and turn it into a new Life Skill task.`;
  }

  // ===== 4) Confidence score (how much data Yimma has) =====
  const emotionWeight = Math.min(emotionEvents.length / 10, 1); // up to 10 events
  const practiceWeight = Math.min(totalReps / 20, 1);           // up to 20 reps
  const confidence = Math.max(0.2, (emotionWeight + practiceWeight) / 2); // never below 0.2

  return {
    noticed: `${noticedEmotion} ${practiceLine}`,
    next: nextStep,
    confidence,
  };
}
