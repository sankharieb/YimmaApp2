"use strict";

const { createYimmaCharacterState } = require("./yimmaCharacterState");
const { createYimmaCharacterEngine } = require("./yimmaCharacterEngine");

const CONTINUITY_ID = "yimma_continuity_brush_hair_v1";

const BRUSH_HAIR_STATE_SPECS = Object.freeze([
  { key: "INTRO", role: "GUIDE", action: "IDLE", actionPhase: "WELCOME", pose: "idle", expression: "calm", orientation: "FRONT", attentionTarget: "learner", interactionTarget: "learner", screenPosition: { anchor: "RIGHT", x: 0.78, y: 0.68 }, scale: 0.34 },
  { key: "FIND_BRUSH", role: "ATTENTION_DIRECTOR", action: "GUIDE_ATTENTION", actionPhase: "LOCATE_OBJECT", pose: "point_right", expression: "focused", orientation: "RIGHT", attentionTarget: "hairbrush", interactionTarget: "hairbrush", screenPosition: { anchor: "RIGHT", x: 0.8, y: 0.68 }, scale: 0.32 },
  { key: "BRUSH_START", role: "DEMONSTRATOR", action: "BRUSH_HAIR", actionPhase: "START_CONTACT", pose: "brush_hair", expression: "encouraging", orientation: "THREE_QUARTER_RIGHT", attentionTarget: "learner_hair", interactionTarget: "hairbrush_contact", screenPosition: { anchor: "RIGHT", x: 0.82, y: 0.68 }, scale: 0.3 },
  { key: "BRUSH_DOWNWARD", role: "DEMONSTRATOR", action: "BRUSH_HAIR", actionPhase: "DOWNWARD_STROKE", pose: "brush_hair", expression: "encouraging", orientation: "THREE_QUARTER_RIGHT", attentionTarget: "learner_hair", interactionTarget: "hairbrush_contact", screenPosition: { anchor: "RIGHT", x: 0.82, y: 0.68 }, scale: 0.3 },
  { key: "CHECK_MIRROR", role: "ATTENTION_DIRECTOR", action: "GUIDE_ATTENTION", actionPhase: "CHECK_RESULT", pose: "point_right", expression: "focused", orientation: "RIGHT", attentionTarget: "mirror", interactionTarget: "mirror", screenPosition: { anchor: "RIGHT", x: 0.8, y: 0.67 }, scale: 0.32 },
  { key: "CELEBRATE", role: "ENCOURAGER", action: "CELEBRATE", actionPhase: "REINFORCEMENT", pose: "celebrate", expression: "celebrating", orientation: "FRONT", attentionTarget: "learner", interactionTarget: "learner", screenPosition: { anchor: "RIGHT", x: 0.8, y: 0.66 }, scale: 0.34 },
]);

function buildBrushHairYimmaCharacterPlan(options = {}) {
  const engine = options.engine || createYimmaCharacterEngine(options);
  const definition = engine.loadCharacterDefinition();
  const states = [];
  let previous = null;
  for (const spec of BRUSH_HAIR_STATE_SPECS) {
    const requested = createYimmaCharacterState({
      stateId: `brush_hair_yimma_${spec.key.toLowerCase()}`,
      continuityId: CONTINUITY_ID,
      ...spec,
    });
    const resolution = engine.resolveSceneCharacterLayer(requested, previous);
    const transition = resolution.transition;
    const motionRequirement = !previous ? "NONE" : transition?.motionSynthesisRequired ? "MOTION_SYNTHESIS_REQUIRED" : transition?.transitionType === "APPROVED_ANIMATION" ? "SUPPORTED_BY_ANIMATION" : "NONE";
    states.push({
      sceneState: spec.key,
      stateId: requested.stateId,
      semanticRole: requested.role,
      requestedAction: requested.action,
      actionPhase: requested.actionPhase,
      resolvedPose: resolution.state?.selectedPose || null,
      resolvedExpression: resolution.state?.selectedExpression || null,
      identityFingerprint: resolution.state?.canonicalFingerprint || definition.canonicalFingerprint,
      continuityId: CONTINUITY_ID,
      productionReadiness: resolution.state?.productionReadiness || "BLOCKED",
      motionRequirement,
      diagnostics: resolution.diagnostics || [],
      warnings: resolution.state?.warnings || [],
      transition,
      resolvedState: resolution.state,
      sceneLayer: resolution.layer,
    });
    if (resolution.resolved) previous = resolution.state;
  }
  return {
    contractName: "BrushHairYimmaCharacterPlan",
    schemaVersion: "1.0.0",
    lessonId: "brush_hair",
    characterId: "yimma",
    characterDefinitionVersion: definition.characterDefinitionVersion,
    canonicalFingerprint: definition.canonicalFingerprint,
    continuityId: CONTINUITY_ID,
    states,
    readyStates: states.filter((state) => state.productionReadiness === "READY").map((state) => state.sceneState),
    motionSynthesisRequiredStates: states.filter((state) => state.motionRequirement === "MOTION_SYNTHESIS_REQUIRED").map((state) => state.sceneState),
    blockedStates: states.filter((state) => state.productionReadiness === "BLOCKED").map((state) => state.sceneState),
    blockers: [...new Set(states.flatMap((state) => state.diagnostics))],
    providerExecution: false,
    networkCalls: 0,
    imageGeneration: false,
    videoGeneration: false,
  };
}

module.exports = { CONTINUITY_ID, BRUSH_HAIR_STATE_SPECS, buildBrushHairYimmaCharacterPlan };
