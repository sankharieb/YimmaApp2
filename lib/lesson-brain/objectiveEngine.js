"use strict";

const { LEARNER_STATE_TARGETS, PREREQUISITE_OVERALL_STATUS } = require("./types");

function buildPrerequisiteStatus(targetSkillId, developmentSnapshot, knowledgeGraphService) {
  const progressIndex = Object.fromEntries(
    (developmentSnapshot.skillProgressSummary || []).map((entry) => [entry.skillId, entry])
  );
  const prerequisites = knowledgeGraphService.getPrerequisites(targetSkillId);
  const satisfied = [];
  const unstable = [];
  const missing = [];
  const rationale = [];

  for (const prerequisite of prerequisites) {
    const progress = progressIndex[prerequisite.id];
    if (!progress) {
      missing.push(prerequisite.id);
      rationale.push(`${prerequisite.id} has no recorded progress yet.`);
      continue;
    }

    if (["functional", "mastered", "generalized", "maintenance"].includes(progress.status) || progress.masteryScore >= 0.7) {
      satisfied.push(prerequisite.id);
      rationale.push(`${prerequisite.id} is stable enough to support the target lesson.`);
    } else if (["emerging", "learning", "introduced"].includes(progress.status) || progress.masteryScore >= 0.35) {
      unstable.push(prerequisite.id);
      rationale.push(`${prerequisite.id} is present but still needs review support.`);
    } else {
      missing.push(prerequisite.id);
      rationale.push(`${prerequisite.id} is not ready yet for independent lesson progression.`);
    }
  }

  let overallStatus = PREREQUISITE_OVERALL_STATUS.CLEAR;
  if (missing.length > 0) {
    overallStatus = PREREQUISITE_OVERALL_STATUS.BLOCKED;
  } else if (unstable.length > 0) {
    overallStatus = PREREQUISITE_OVERALL_STATUS.PARTIAL;
  }

  return {
    targetSkillId,
    satisfied,
    unstable,
    missing,
    overallStatus,
    rationale,
  };
}

function deriveLearnerStateTarget(readinessStatus, prerequisiteStatus) {
  if (readinessStatus === "not_ready") {
    return LEARNER_STATE_TARGETS.REVIEW;
  }
  if (readinessStatus === "review_first" || prerequisiteStatus.overallStatus === PREREQUISITE_OVERALL_STATUS.PARTIAL) {
    return LEARNER_STATE_TARGETS.PRACTICING;
  }
  if (readinessStatus === "needs_support") {
    return LEARNER_STATE_TARGETS.EMERGING;
  }
  return LEARNER_STATE_TARGETS.MAINTENANCE;
}

function pickRequestedOrFallbackSkill(context, prerequisiteStatus) {
  if (context.sessionConstraints?.requireRequestedSkill === true) {
    return context.targetSkill.id;
  }

  if (prerequisiteStatus.overallStatus !== PREREQUISITE_OVERALL_STATUS.BLOCKED) {
    return context.targetSkill.id;
  }

  if (prerequisiteStatus.unstable.length > 0) {
    return prerequisiteStatus.unstable[0];
  }

  if (prerequisiteStatus.missing.length > 0) {
    return prerequisiteStatus.missing[0];
  }

  return context.targetSkill.id;
}

function calculateObjectiveConfidence(readinessAssessment, prerequisiteStatus, growthPriorityBoost) {
  const readinessScore = typeof readinessAssessment?.score === "number" ? readinessAssessment.score : 0.4;
  const prerequisiteScore =
    prerequisiteStatus.overallStatus === PREREQUISITE_OVERALL_STATUS.CLEAR
      ? 0.9
      : prerequisiteStatus.overallStatus === PREREQUISITE_OVERALL_STATUS.PARTIAL
        ? 0.65
        : 0.35;
  const confidence = (readinessScore * 0.55) + (prerequisiteScore * 0.3) + (growthPriorityBoost * 0.15);
  return Number(Math.max(0.2, Math.min(0.98, confidence)).toFixed(4));
}

function selectObjective(context) {
  const prerequisiteStatus = buildPrerequisiteStatus(
    context.targetSkill.id,
    context.developmentSnapshot,
    context.knowledgeGraphService
  );
  const readinessAssessment = context.readinessAssessment || null;
  const selectedSkillId = pickRequestedOrFallbackSkill(context, prerequisiteStatus);
  const selectedSkillNode = context.knowledgeGraphService.getSkill(selectedSkillId);
  const isRequestedSkill = selectedSkillId === context.targetSkill.id;
  const growthPriorityBoost = context.growthPriorityBoost ?? (isRequestedSkill ? 0.85 : 0.55);
  const learnerStateTarget = deriveLearnerStateTarget(readinessAssessment?.status, prerequisiteStatus);
  const confidence = calculateObjectiveConfidence(readinessAssessment, prerequisiteStatus, growthPriorityBoost);

  let todaysGoal;
  let reason;

  if (isRequestedSkill) {
    todaysGoal = `Practice ${selectedSkillNode.displayName.toLowerCase()} with supports matched to today's readiness level.`;
    reason = `Selected ${selectedSkillId} because it is the requested target skill and prerequisite status is ${prerequisiteStatus.overallStatus}.`;
  } else {
    todaysGoal = `Review ${selectedSkillNode.displayName.toLowerCase()} so the learner can return safely to ${context.targetSkill.displayName.toLowerCase()}.`;
    reason = `Shifted lesson objective to ${selectedSkillId} because ${context.targetSkill.id} is blocked by prerequisite instability.`;
  }

  return {
    objective: {
      selectedSkillId,
      skillId: selectedSkillId,
      todaysGoal,
      learnerStateTarget,
      reason,
      confidence,
    },
    reason,
    confidence,
    prerequisiteStatus,
  };
}

module.exports = {
  buildPrerequisiteStatus,
  selectObjective,
};
