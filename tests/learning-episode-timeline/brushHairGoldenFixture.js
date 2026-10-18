"use strict";

const { buildInstructorHelperDemonstration } = require("../../lib/instructional-models/instructorHelperDemonstration");
const { createLearningEpisodeTimeline } = require("../../lib/learning-episode-timeline");

const SCENES = Object.freeze([
  { id: "brush_hair_scene_1", purpose: "Find Hairbrush", yimmaAction: "direct_attention", pose: "point_right", helperAction: "finds_and_looks_toward_hairbrush" },
  { id: "brush_hair_scene_2", purpose: "Brush Front", yimmaAction: "observe", pose: "brush_hair", helperAction: "brushes_own_hair" },
  { id: "brush_hair_scene_3", purpose: "Brush Left Side", yimmaAction: "encourage", pose: "brush_hair", helperAction: "brushes_own_hair" },
  { id: "brush_hair_scene_4", purpose: "Brush Right Side", yimmaAction: "encourage", pose: "brush_hair", helperAction: "brushes_own_hair" },
  { id: "brush_hair_scene_5", purpose: "Check Mirror", yimmaAction: "direct_attention", pose: "point_right", helperAction: "checks_own_hair_in_mirror" },
]);

function buildBrushHairSourceContracts() {
  const performanceBlueprintId = "performance_brush_hair_golden_v1";
  const scenePerformances = SCENES.map((scene) => ({
    sceneId: scene.id,
    purpose: scene.purpose,
    timing: { estimatedDuration: 12, waitTime: 4, repeatLimit: 1, transitionTiming: 2 },
    instructionalDemonstration: buildInstructorHelperDemonstration({ targetSkillId: "brush_hair", purpose: scene.purpose }),
  }));
  const performanceBlueprint = {
    contractName: "PerformanceBlueprint", contractVersion: "1.0.0", performanceBlueprintId,
    childId: "child_timeline_fixture", sceneOrder: SCENES.map((scene, index) => ({ sceneId: scene.id, order: index + 1 })), scenePerformances,
    timingPlan: { perSceneTiming: SCENES.map((scene) => ({ sceneId: scene.id, estimatedDurationSeconds: 12, waitTimeSeconds: 4, transitionDelaySeconds: 2, repeatLimit: 1 })) },
  };
  const renderRequest = {
    contractName: "RenderRequest", contractVersion: "1.0.0", renderRequestId: "render_request_brush_hair_golden_v1",
    lessonId: performanceBlueprintId, childId: "child_timeline_fixture", targetSkillId: "brush_hair",
    sceneRequests: SCENES.map((scene, index) => {
      const instructionalDemonstration = buildInstructorHelperDemonstration({ targetSkillId: "brush_hair", purpose: scene.purpose });
      return {
        sceneId: scene.id, order: index + 1, actionSemantic: scene.pose, expressionSemantic: "encouraging", instructionalDemonstration,
        renderGoal: `Teach ${scene.purpose.toLowerCase()}.`,
        teachingIntent: { purpose: scene.purpose, yimmaAction: scene.yimmaAction, narrator: "yimma", narrationText: instructionalDemonstration.narration.text, narrationSource: instructionalDemonstration.narration.source },
        direction: {
          camera: { framing: index >= 1 && index <= 3 ? "detail" : "medium", shotSize: index >= 1 && index <= 3 ? "close" : "medium", angle: "eye_level", movement: "static" },
          attention: { target: instructionalDemonstration.attentionTarget }, pacing: { motionIntensity: "low" },
          sensorySafety: { motionDensity: "low", simultaneousStimuliLimit: 2, backgroundComplexity: "low", cameraMotionLimit: "static_or_gentle_only" },
        },
      };
    }),
  };
  return { renderRequest, performanceBlueprint };
}

function buildBrushHairGoldenTimeline(overrides = {}) {
  const source = buildBrushHairSourceContracts();
  return createLearningEpisodeTimeline({ ...source, missionId: "mission_brush_hair_golden_v1", ...overrides });
}

module.exports = { SCENES, buildBrushHairSourceContracts, buildBrushHairGoldenTimeline };
