import { buildRenderActions } from "./renderActionRegistry";
import { resolveMascotAsset, resolvePropAsset } from "./renderAssetRegistry";
import { resolveRenderBackground } from "./renderEnvironmentRegistry";
import type { MediaBlueprint, MediaBlueprintScene } from "../types/media-blueprint";
import type { YimmaRenderPlan, RenderPlanScene, RenderProp } from "../types/yimma-render-plan";

function uid(prefix: string) {
  return `${prefix}_${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36)}`;
}

function cleanText(value: string, max = 180) {
  return String(value || "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

function isBrushHairBlueprint(mediaBlueprint: MediaBlueprint) {
  const text = `${mediaBlueprint.title} ${mediaBlueprint.environment}`.toLowerCase();
  return text.includes("brush hair") || mediaBlueprint.scenes.some((scene) => scene.focusObject === "hairbrush");
}

function buildSceneProps(scene: MediaBlueprintScene): RenderProp[] {
  const props: RenderProp[] = [];
  const sceneText =
    `${scene.sceneTitle} ${scene.focusObject} ${scene.backgroundElements.join(" ")}`.toLowerCase();

  if (sceneText.includes("hairbrush") || sceneText.includes("brush")) {
    props.push(resolvePropAsset("hairbrush", "center", "high"));
  }
  if (sceneText.includes("mirror")) {
    props.push(resolvePropAsset("mirror", "right", "medium"));
  }
  if (sceneText.includes("sink") || scene.backgroundElements.some((item) => item.includes("sink"))) {
    props.push(resolvePropAsset("sink", "left", "low"));
  }

  return props;
}

function buildScene(scene: MediaBlueprintScene): RenderPlanScene {
  const durationMs = Math.max(1000, scene.durationSeconds * 1000);
  const focusObject = cleanText(scene.focusObject, 80);
  const props = buildSceneProps(scene);

  return {
    id: uid(`render_scene_${scene.order}`),
    order: scene.order,
    sceneTitle: cleanText(scene.sceneTitle, 120),
    durationMs,
    background: resolveRenderBackground(scene.environment),
    camera: {
      shot: scene.cameraShot,
      focusObject,
    },
    mascot: resolveMascotAsset(scene.mascotAction, scene.emotionalTone, "left"),
    props,
    actions: buildRenderActions(scene.mascotAction, durationMs),
    narration: {
      text: cleanText(scene.narration, 160),
      startMs: 0,
      endMs: durationMs,
    },
    captionText: cleanText(scene.narration, 160),
    transition: {
      type: scene.order === 1 ? "hold" : "fade",
      durationMs: 300,
    },
    teachingGoal: cleanText(scene.childLearningFocus, 160),
    emotionalTone: scene.emotionalTone,
    qualityChecks: [...scene.qualityGuardrails],
  };
}

export function generateYimmaRenderPlan(
  mediaBlueprint: MediaBlueprint
): YimmaRenderPlan | null {
  if (!isBrushHairBlueprint(mediaBlueprint)) {
    return null;
  }

  return {
    id: uid("render_plan"),
    missionId: mediaBlueprint.missionId,
    storyboardId: mediaBlueprint.storyboardId,
    sceneScriptId: mediaBlueprint.sceneScriptId,
    mediaBlueprintId: mediaBlueprint.id,
    title: `${cleanText(mediaBlueprint.title, 100)} Native Render Plan`,
    environment: cleanText(mediaBlueprint.environment, 120),
    renderVersion: "v1",
    scenes: mediaBlueprint.scenes
      .slice()
      .sort((a, b) => a.order - b.order)
      .map((scene) => buildScene(scene)),
    globalGuardrails: [
      "keep Yimma mascot consistent",
      "keep scene visually simple",
      "avoid overstimulation",
      "show one learning action at a time",
      "preserve a predictable environment",
      "use calm step-by-step narration",
    ],
  };
}
