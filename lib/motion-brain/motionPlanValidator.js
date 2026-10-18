"use strict";

const { CONTACT_EVENT_TYPES, TEACHING_STRATEGIES } = require("./types");

function validateMotionPlan(plan) {
  const errors = [];
  if (plan?.contractName !== "MotionPlan" || plan?.schemaVersion !== "1.0.0" || plan?.producedBy !== "motion_brain") errors.push("MOTION_PLAN_CONTRACT_INVALID");
  for (const field of ["planId", "lessonStepId", "actionDefinitionId", "actionSemantic", "skillId", "transitionIntent", "ontologyVersion"]) if (typeof plan?.[field] !== "string" || !plan[field]) errors.push(`MOTION_PLAN_FIELD_REQUIRED:${field}`);
  if (!Number.isInteger(plan?.totalDurationMs) || plan.totalDurationMs <= 0) errors.push("MOTION_PLAN_DURATION_INVALID");
  for (const field of ["participantMotions", "objectMotions", "coordinatedMotionGroups", "contactEvents", "decisionLog"]) if (!Array.isArray(plan?.[field])) errors.push(`MOTION_PLAN_ARRAY_REQUIRED:${field}`);
  if (!TEACHING_STRATEGIES.includes(plan?.repetitionPlan?.strategy)) errors.push("MOTION_PLAN_REPETITION_INVALID");
  for (const [index, event] of (plan?.contactEvents || []).entries()) if (!CONTACT_EVENT_TYPES.includes(event.eventType)) errors.push(`MOTION_PLAN_CONTACT_EVENT_INVALID:${index}`);
  if (!plan?.attentionIntent || !Array.isArray(plan.attentionIntent.targets)) errors.push("MOTION_PLAN_ATTENTION_INVALID");
  if (plan?.sensoryMotionPolicy?.maximumSpeedMultiplier > 1 || plan?.sensoryMotionPolicy?.requiredCoordinatedMotionAllowed !== true) errors.push("MOTION_PLAN_SENSORY_POLICY_INVALID");
  return { valid: errors.length === 0, errors };
}

module.exports = { validateMotionPlan };
