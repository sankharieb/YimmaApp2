"use strict";

const crypto = require("crypto");
const { validateMotionPlan } = require("./motionPlanValidator");
const { planRepetition, planTiming, applySensoryPolicy, planParticipantMotions, planObjectMotions, planCoordinatedMotionGroups, planContactEvents, attachContactConstraints, planAttentionIntent } = require("./motionPlanning");

function stableStringify(value) {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  if (value && typeof value === "object") return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(",")}}`;
  return JSON.stringify(value);
}

function translateResolvedGuideMotion(characterLayer, timing) {
  if (!characterLayer) return [];
  if (characterLayer.contractName !== "ProductionYimmaCharacterLayer" || !characterLayer.resolvedState) throw new Error("MOTION_CHARACTER_LAYER_INVALID");
  const transition = characterLayer.incomingTransition || characterLayer.motionTransitionMetadata;
  return [{
    participantId: characterLayer.characterId,
    participantType: "YIMMA",
    bodyPart: "whole_character",
    motionIntent: transition?.motionIntent || "HOLD_RESOLVED_STATE",
    startStateId: transition?.startStateId || characterLayer.resolvedState.stateId,
    endStateId: transition?.endStateId || characterLayer.resolvedState.stateId,
    startOffsetMs: timing.preActionHoldMs,
    durationMs: timing.actionDurationMs,
    continuityId: characterLayer.resolvedState.continuityId,
    canonicalFingerprint: characterLayer.resolvedState.canonicalFingerprint,
    motionSynthesisRequired: transition?.motionSynthesisRequired === true,
    stateAuthority: "YIMMA_CHARACTER_ENGINE",
  }];
}

function generateMotionPlan(teachingAction, options = {}) {
  const repetitionPlan = planRepetition(teachingAction);
  const timing = planTiming(teachingAction, repetitionPlan);
  const sensory = applySensoryPolicy(teachingAction);
  const participantMotions = [...planParticipantMotions(sensory.components), ...translateResolvedGuideMotion(options.yimmaCharacterLayer || null, timing)];
  const objectMotions = planObjectMotions(sensory.components);
  const groups = attachContactConstraints(planCoordinatedMotionGroups(sensory.components), teachingAction);
  const contactEvents = planContactEvents(teachingAction, timing);
  const body = {
    contractName: "MotionPlan",
    schemaVersion: "1.0.0",
    producedBy: "motion_brain",
    lessonStepId: teachingAction.lessonStepId,
    actionDefinitionId: teachingAction.actionDefinitionId,
    actionSemantic: teachingAction.actionSemantic,
    skillId: teachingAction.skillId,
    totalDurationMs: timing.totalDurationMs,
    participantMotions,
    objectMotions,
    coordinatedMotionGroups: groups,
    contactEvents,
    attentionIntent: planAttentionIntent(teachingAction, timing),
    repetitionPlan,
    sensoryMotionPolicy: sensory.policy,
    transitionIntent: contactEvents.some((event) => event.eventType === "MAINTAIN") ? "CONTINUOUS_ACTION" : "MATCH_ACTION",
    startState: teachingAction.startState,
    endState: teachingAction.targetState,
    timing,
    decisionLog: [
      ...sensory.components.map((component, index) => ({ code: "MOTION_SPEED_FROM_ONTOLOGY", source: `teachingAction.motorComponents[${index}].speed`, value: component.speed })),
      ...teachingAction.contactRelationships.filter((contact) => contact.maintained).map((contact, index) => ({ code: "CONTACT_MAINTENANCE_REQUIRED", source: `teachingAction.contactRelationships[${index}]`, value: contact.contactId })),
      { code: "REPETITION_STRATEGY_FROM_LESSON_STEP", source: "teachingAction.teachingStrategy", value: teachingAction.teachingStrategy },
    ],
    ontologyVersion: teachingAction.ontologyVersion,
    networkCalls: 0,
    imageGeneration: false,
    videoGeneration: false,
  };
  const digest = crypto.createHash("sha256").update(stableStringify(body)).digest("hex");
  const plan = { ...body, planId: `motion_plan_${digest.slice(0, 20)}`, specificationSha256: digest };
  const validation = validateMotionPlan(plan);
  if (!validation.valid) {
    const error = new Error(validation.errors.join(", "));
    error.code = "MOTION_PLAN_INVALID";
    error.diagnostics = validation.errors;
    throw error;
  }
  return plan;
}

module.exports = { stableStringify, translateResolvedGuideMotion, generateMotionPlan };
