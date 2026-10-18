"use strict";

const { EVIDENCE_TYPES } = require("../development-brain/types");

function generateAssessmentPlan(context) {
  const assessmentMethods = context.knowledgeGraphService.getAssessmentMethods(context.objective.skillId);
  if (assessmentMethods.length === 0) {
    throw new Error(`No assessment methods found in Knowledge Graph for ${context.objective.skillId}`);
  }

  const assessmentMethodIds = assessmentMethods.map((method) => method.id);
  const evidenceTypes = [
    EVIDENCE_TYPES.INDEPENDENT_SUCCESS,
    EVIDENCE_TYPES.PROMPTED_SUCCESS,
    EVIDENCE_TYPES.PARTIAL_SUCCESS,
  ];
  const recordableOutcomes = [
    "independent_success",
    "prompted_success",
    "partial_success",
    "needs_more_support",
  ];
  const successCriteria = [
    `Learner completes the lesson objective for ${context.objective.skillId} with supports matched to readiness.`,
    "At least one assessment moment captures whether the learner succeeded independently or with prompts.",
  ];
  const partialSuccessCriteria = [
    "Learner completes part of the target routine or completes it only with higher support.",
    "Caregiver can identify one stable skill to keep and one step to review next time.",
  ];
  const assessmentMoments = [
    {
      momentId: `${context.objective.skillId}_assessment_mid`,
      purpose: "Capture supported performance during guided practice.",
      evidenceTypes: [EVIDENCE_TYPES.PROMPTED_SUCCESS, EVIDENCE_TYPES.PARTIAL_SUCCESS],
      recordableOutcomes: ["prompted_success", "partial_success"],
    },
    {
      momentId: `${context.objective.skillId}_assessment_end`,
      purpose: "Capture final lesson performance and independence level.",
      evidenceTypes,
      recordableOutcomes,
    },
  ];
  const rationale = [
    `Assessment methods came from Knowledge Graph node(s): ${assessmentMethodIds.join(", ")}.`,
    "Assessment captures independent, prompted, and partial outcomes so Development Brain can reuse the evidence.",
  ];

  return {
    assessmentMethodIds,
    assessmentMoments,
    evidenceTypes,
    recordableOutcomes,
    successCriteria,
    partialSuccessCriteria,
    rationale,
  };
}

module.exports = {
  generateAssessmentPlan,
};
