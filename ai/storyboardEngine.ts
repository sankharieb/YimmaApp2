import type { Mission, MissionStep } from "../types/mission-brain";
import type { Storyboard, StoryboardScene } from "../types/storyboard";

function uid(prefix: string) {
  return `${prefix}_${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36)}`;
}

function cleanText(value: string, max = 120) {
  return String(value || "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

function buildSceneTitle(step: MissionStep) {
  const label = cleanText(step.instruction, 80);
  return `Scene ${step.order}: ${label || `Step ${step.order}`}`;
}

function buildTeachingGoal(step: MissionStep) {
  const instruction = cleanText(step.instruction, 140);
  return instruction || `Practice step ${step.order}.`;
}

function mapMissionStepToScene(mission: Mission, step: MissionStep): StoryboardScene {
  return {
    id: uid(`scene${step.order}`),
    order: step.order,
    sceneTitle: buildSceneTitle(step),
    environment: cleanText(mission.environment, 120) || "Learning environment",
    mascotAction: cleanText(step.mascotAction, 180),
    childFocus: cleanText(step.childAction, 180),
    teachingGoal: buildTeachingGoal(step),
    visualCue: cleanText(step.visualCue, 180),
    reinforcement: cleanText(step.encouragement, 180),
  };
}

export function generateStoryboardFromMission(mission: Mission): Storyboard {
  return {
    id: uid("storyboard"),
    missionId: mission.id,
    title: `${cleanText(mission.title, 80) || "Mission"} Storyboard`,
    environment: cleanText(mission.environment, 120) || "Learning environment",
    scenes: mission.steps
      .slice()
      .sort((a, b) => a.order - b.order)
      .map((step) => mapMissionStepToScene(mission, step)),
  };
}
