import type { Storyboard, StoryboardScene } from "../types/storyboard";
import type { SceneScript, SceneScriptScene } from "../types/scene-script";

function uid(prefix: string) {
  return `${prefix}_${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36)}`;
}

function cleanText(value: string, max = 160) {
  return String(value || "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

function buildNarration(scene: StoryboardScene) {
  const focus = cleanText(scene.childFocus, 80);
  const goal = cleanText(scene.teachingGoal, 80);

  if (focus) {
    return `Let's ${focus.charAt(0).toLowerCase()}${focus.slice(1)}.`;
  }

  return `Let's ${goal.charAt(0).toLowerCase()}${goal.slice(1)}.`;
}

function buildCaregiverPrompt(scene: StoryboardScene) {
  const cue = cleanText(scene.visualCue, 120);
  if (cue) {
    return `${cue} Then wait and watch the child.`;
  }
  return "Model the step, then pause and wait.";
}

function buildEmotionalTone(scene: StoryboardScene): SceneScriptScene["emotionalTone"] {
  const title = cleanText(scene.sceneTitle, 80).toLowerCase();
  const reinforcement = cleanText(scene.reinforcement, 120).toLowerCase();

  if (
    title.includes("celebrate") ||
    title.includes("check") ||
    reinforcement.includes("mission complete") ||
    reinforcement.includes("all done")
  ) {
    return "celebratory";
  }

  if (
    title.includes("find") ||
    title.includes("pick up") ||
    title.includes("put") ||
    title.includes("brush") ||
    title.includes("wash")
  ) {
    return "focused";
  }

  if (reinforcement.includes("nice") || reinforcement.includes("good")) {
    return "encouraging";
  }

  return "calm";
}

function buildEstimatedDurationSeconds(scene: StoryboardScene) {
  const title = cleanText(scene.sceneTitle, 80).toLowerCase();

  if (title.includes("celebrate") || title.includes("check")) return 5;
  if (title.includes("find") || title.includes("pick up")) return 5;
  if (title.includes("brush") || title.includes("wash") || title.includes("put")) return 10;
  return 8;
}

function mapStoryboardSceneToSceneScriptScene(scene: StoryboardScene): SceneScriptScene {
  return {
    id: uid(`script_scene${scene.order}`),
    order: scene.order,
    sceneTitle: cleanText(scene.sceneTitle, 120),
    environment: cleanText(scene.environment, 120),
    narration: cleanText(buildNarration(scene), 120),
    mascotAction: cleanText(scene.mascotAction, 180),
    childFocus: cleanText(scene.childFocus, 180),
    teachingGoal: cleanText(scene.teachingGoal, 180),
    visualCue: cleanText(scene.visualCue, 180),
    reinforcement: cleanText(scene.reinforcement, 180),
    caregiverPrompt: cleanText(buildCaregiverPrompt(scene), 160),
    emotionalTone: buildEmotionalTone(scene),
    estimatedDurationSeconds: buildEstimatedDurationSeconds(scene),
  };
}

export function generateSceneScriptFromStoryboard(storyboard: Storyboard): SceneScript {
  return {
    id: uid("scene_script"),
    storyboardId: storyboard.id,
    missionId: storyboard.missionId,
    title: `${cleanText(storyboard.title, 100) || "Storyboard"} Scene Script`,
    environment: cleanText(storyboard.environment, 120),
    scenes: storyboard.scenes
      .slice()
      .sort((a, b) => a.order - b.order)
      .map((scene) => mapStoryboardSceneToSceneScriptScene(scene)),
  };
}
