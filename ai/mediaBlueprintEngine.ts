import type { MediaBlueprint, MediaBlueprintScene } from "../types/media-blueprint";
import type { SceneScript, SceneScriptScene } from "../types/scene-script";

function uid(prefix: string) {
  return `${prefix}_${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36)}`;
}

function cleanText(value: string, max = 180) {
  return String(value || "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

function lower(value: string, max = 100) {
  const text = cleanText(value, max);
  return text ? text.charAt(0).toLowerCase() + text.slice(1) : "";
}

function buildCameraShot(scene: SceneScriptScene): MediaBlueprintScene["cameraShot"] {
  const title = cleanText(scene.sceneTitle, 80).toLowerCase();
  const tone = scene.emotionalTone;

  if (title.includes("celebrate") || title.includes("check") || tone === "celebratory") {
    return "wide";
  }

  if (
    title.includes("brush") ||
    title.includes("wash") ||
    title.includes("put") ||
    title.includes("pick up")
  ) {
    return "close";
  }

  return "medium";
}

function buildFocusObject(scene: SceneScriptScene) {
  const combined = `${scene.sceneTitle} ${scene.childFocus} ${scene.teachingGoal}`.toLowerCase();

  if (combined.includes("hair") || combined.includes("brush")) return "hairbrush";
  if (combined.includes("teeth") || combined.includes("tooth")) return "toothbrush";
  if (combined.includes("hands") || combined.includes("soap")) return "hands";
  return "learning action";
}

function buildBackgroundElements(scene: SceneScriptScene) {
  const environment = cleanText(scene.environment, 120).toLowerCase();
  const elements = new Set<string>();

  if (environment.includes("bathroom")) {
    elements.add("sink");
  }
  if (environment.includes("mirror")) {
    elements.add("mirror");
  }
  if (environment.includes("bedroom")) {
    elements.add("bedroom wall");
  }

  const combined = `${scene.sceneTitle} ${scene.childFocus} ${scene.visualCue}`.toLowerCase();
  if (combined.includes("brush")) elements.add("brush area");
  if (combined.includes("tooth")) elements.add("toothbrush holder");
  if (combined.includes("towel")) elements.add("towel");
  if (combined.includes("soap")) elements.add("soap");
  if (combined.includes("water")) elements.add("running water");

  return Array.from(elements).slice(0, 4);
}

function buildAnimationIntent(scene: SceneScriptScene) {
  return `Show Yimma modeling ${lower(scene.teachingGoal, 100)} with a simple clear action.`;
}

function buildChildLearningFocus(scene: SceneScriptScene) {
  return `Child learns to ${lower(scene.childFocus || scene.teachingGoal, 120)} by watching the scene.`;
}

function buildQualityGuardrails() {
  return [
    "keep Yimma mascot consistent",
    "keep scene simple",
    "avoid overstimulation",
    "action must match teaching goal",
    "child should understand the skill by watching",
    "do not add unrelated objects",
    "do not change environment randomly",
  ];
}

function mapSceneScriptSceneToMediaBlueprintScene(
  scene: SceneScriptScene
): MediaBlueprintScene {
  return {
    id: uid(`media_scene${scene.order}`),
    order: scene.order,
    sceneTitle: cleanText(scene.sceneTitle, 120),
    environment: cleanText(scene.environment, 120),
    narration: cleanText(scene.narration, 120),
    mascot: "Yimma",
    mascotAction: cleanText(scene.mascotAction, 180),
    cameraShot: buildCameraShot(scene),
    focusObject: buildFocusObject(scene),
    backgroundElements: buildBackgroundElements(scene),
    animationIntent: cleanText(buildAnimationIntent(scene), 160),
    childLearningFocus: cleanText(buildChildLearningFocus(scene), 160),
    emotionalTone: scene.emotionalTone,
    durationSeconds: Math.max(1, Number(scene.estimatedDurationSeconds) || 8),
    qualityGuardrails: buildQualityGuardrails(),
  };
}

export function generateMediaBlueprintFromSceneScript(
  sceneScript: SceneScript
): MediaBlueprint {
  return {
    id: uid("media_blueprint"),
    sceneScriptId: sceneScript.id,
    storyboardId: sceneScript.storyboardId,
    missionId: sceneScript.missionId,
    title: `${cleanText(sceneScript.title, 100) || "Scene Script"} Media Blueprint`,
    environment: cleanText(sceneScript.environment, 120),
    scenes: sceneScript.scenes
      .slice()
      .sort((a, b) => a.order - b.order)
      .map((scene) => mapSceneScriptSceneToMediaBlueprintScene(scene)),
  };
}
