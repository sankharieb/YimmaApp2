// ai/mascotPoseEngine.ts
// ✅ FULL FILE — Yimma Mission Pose Engine (v1.0)
// Goal:
// - Convert routine / mission step text into the correct Yimma pose
// - Keep logic centralized so RoutineScene, RoutinePlayer, and future MissionPlayer all use the same rules
// - Built for Stage A (ages 2–8), scalable later for Stage B (8–15)

import type { MascotPose } from "../components/ui/mascotPoses";

type StepLike = {
  title?: string;
  tip?: string;
  narration?: string;
};

function textBlob(step?: StepLike | null) {
  return [
    String(step?.title ?? ""),
    String(step?.tip ?? ""),
    String(step?.narration ?? ""),
  ]
    .join(" ")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function includesAny(text: string, words: string[]) {
  return words.some((word) => text.includes(word));
}

export function getMascotPoseForStep(step?: StepLike | null): MascotPose {
  const text = textBlob(step);
  if (!text) return "idle";

  // celebrate / success
  if (
    includesAny(text, [
      "great job",
      "you did it",
      "finished",
      "all done",
      "success",
      "yay",
      "celebrate",
      "good job",
    ])
  ) {
    return "celebrate";
  }

  // breathing / calm / regulation
  if (
    includesAny(text, [
      "breathe",
      "breathing",
      "calm",
      "quiet",
      "relax",
      "slow down",
      "sensory",
      "regulate",
    ])
  ) {
    return "breathe";
  }

  // washing / bathroom / hygiene
  if (
    includesAny(text, [
      "wash hands",
      "wash",
      "soap",
      "rinse",
      "dry hands",
      "bathroom",
      "toilet",
      "flush",
      "wipe",
      "sink",
    ])
  ) {
    return "wash";
  }

  // brushing
  if (
    includesAny(text, [
      "brush teeth",
      "brush your teeth",
      "toothbrush",
      "toothpaste",
      "teeth",
      "brush top teeth",
      "brush bottom teeth",
    ])
  ) {
    return "brush";
  }

  // support / help / guidance
  if (
    includesAny(text, [
      "help",
      "need help",
      "let's do it together",
      "together",
      "try with me",
      "caregiver",
      "guided",
    ])
  ) {
    return "help";
  }

  // thinking / checking / finding / planning
  if (
    includesAny(text, [
      "check",
      "look",
      "find",
      "thinking",
      "think",
      "choose",
      "pick",
      "what comes next",
      "remember",
    ])
  ) {
    return "think";
  }

  // waving / greeting / transition
  if (
    includesAny(text, [
      "hello",
      "hi",
      "wave",
      "goodbye",
      "bye",
      "transition",
    ])
  ) {
    return "wave";
  }

  // pointing / showing / directing / action start
  if (
    includesAny(text, [
      "put on",
      "get dressed",
      "shirt",
      "pants",
      "socks",
      "shoes",
      "backpack",
      "put away",
      "clean up",
      "pick up",
      "snack",
      "drink water",
      "grab",
      "go to",
      "start",
      "next",
    ])
  ) {
    return "point";
  }

  return "idle";
}

export function getMascotPoseForStepState(args: {
  step?: StepLike | null;
  isRunning?: boolean;
  praiseOpen?: boolean;
}): MascotPose {
  const { step, isRunning = false, praiseOpen = false } = args;

  if (praiseOpen) return "celebrate";

  const basePose = getMascotPoseForStep(step);

  // During active action, prefer more guiding energy for neutral poses
  if (isRunning && basePose === "idle") return "point";

  return basePose;
}