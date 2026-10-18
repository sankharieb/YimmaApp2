"use strict";

const { buildProductionSceneMotionBlueprint } = require("./productionSceneMotionBlueprint");
const { createProductionSceneTransitionIntent } = require("./productionSceneTransitionIntent");

function motionPlanToProductionBlueprint(motionPlan, context) {
  if (motionPlan?.contractName !== "MotionPlan") throw new Error("MOTION_PLAN_REQUIRED");
  if (!context?.visualDirection?.cameraIntent) throw new Error("VISUAL_DIRECTION_REQUIRED");
  const timing = motionPlan.timing;
  const transition = createProductionSceneTransitionIntent({
    transitionId: `${motionPlan.planId}_transition`,
    fromSceneId: context.sceneId,
    toSceneId: context.nextSceneId || null,
    intent: context.transitionIntent || motionPlan.transitionIntent,
    durationMs: timing.transitionDurationMs,
    continuityRequirements: [...(context.continuityRequirements || [])],
    actionBridge: motionPlan.actionSemantic,
    terminal: !context.nextSceneId,
  });
  return buildProductionSceneMotionBlueprint({
    lessonProductionId: context.lessonProductionId,
    sceneId: context.sceneId,
    sceneIndex: context.sceneIndex,
    educationalGoal: context.educationalGoal,
    durationIntent: { source: "MOTION_PLAN", totalDurationMs: motionPlan.totalDurationMs },
    characters: motionPlan.participantMotions.map((motion) => ({ ...motion })),
    objects: motionPlan.objectMotions.map((motion) => ({ ...motion })),
    camera: {
      intent: context.visualDirection.cameraIntent,
      framing: context.visualDirection.framing,
      educationalFocus: context.visualDirection.educationalFocus,
      restrainedMotionRequired: context.visualDirection.restrainedMotionRequired !== false,
    },
    teachingAction: {
      actionDefinitionId: motionPlan.actionDefinitionId,
      actionSemantic: motionPlan.actionSemantic,
      startState: motionPlan.startState,
      targetState: motionPlan.endState,
    },
    continuity: context.continuity || { input: null, output: null, lockedIds: {} },
    timing: {
      sceneDurationMs: motionPlan.totalDurationMs,
      introHoldMs: timing.preActionHoldMs,
      actionStartMs: timing.preActionHoldMs,
      actionDurationMs: timing.actionDurationMs,
      reinforcementHoldMs: timing.observationHoldMs,
      transitionDurationMs: timing.transitionDurationMs,
    },
    narrationWindow: context.narrationWindow || {
      narrationIntent: "STRUCTURED_NARRATION_PENDING",
      narrationStartMs: 0,
      narrationEndMs: Math.max(1, timing.preActionHoldMs + Math.floor(timing.actionDurationMs / 2)),
      actionNarrationRelationship: "BEFORE_AND_DURING",
    },
    holds: { startHoldMs: timing.preActionHoldMs, reinforcementHoldMs: timing.observationHoldMs },
    transitions: { incoming: context.incomingTransition || null, outgoing: transition },
    constraints: ["PRESERVE_MOTION_PLAN_SEMANTICS", "PRESERVE_CONTACT_EVENTS", "PRESERVE_COORDINATED_MOTION", "APPROVED_FRAME_REQUIRED_FOR_EXECUTION"],
    qualityRequirements: { teachingActionReadable: true, contactAreaVisible: motionPlan.contactEvents.length > 0, lowSensoryLoad: true, continuityValidated: context.continuityValidated === true },
    approvedProductionFrame: context.approvedProductionFrame || null,
  });
}

module.exports = { motionPlanToProductionBlueprint };
