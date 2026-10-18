"use strict";

const { PROMPT_DEPENDENCE_LEVELS, SKILL_STATUSES, EVIDENCE_TYPES } = require("./types");

function clamp(value, min = 0, max = 1) {
  return Math.max(min, Math.min(max, value));
}

function average(values) {
  if (values.length === 0) {
    return 0;
  }
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function uniqueCount(values) {
  return new Set(values.filter(Boolean)).size;
}

function calculatePromptDependenceLevel(weightedEvidence) {
  const promptScores = weightedEvidence
    .filter((entry) => entry.direction > 0)
    .map((entry) => entry.promptScore);

  if (promptScores.length === 0) {
    return PROMPT_DEPENDENCE_LEVELS.UNKNOWN;
  }

  const mean = average(promptScores);
  if (mean >= 0.9) {
    return PROMPT_DEPENDENCE_LEVELS.NONE;
  }
  if (mean >= 0.7) {
    return PROMPT_DEPENDENCE_LEVELS.MINIMAL;
  }
  if (mean >= 0.45) {
    return PROMPT_DEPENDENCE_LEVELS.MODERATE;
  }
  return PROMPT_DEPENDENCE_LEVELS.HIGH;
}

function mapStatus(mastery, confidence, context) {
  const {
    regressionPenalty,
    positiveIndependentCount,
    hasGeneralization,
    lastPositiveDaysOld,
  } = context;

  if (confidence < 0.25) {
    return SKILL_STATUSES.UNKNOWN;
  }
  if (regressionPenalty >= 0.55 && mastery < 0.8) {
    return SKILL_STATUSES.REGRESSION;
  }
  if (mastery < 0.25) {
    return SKILL_STATUSES.INTRODUCED;
  }
  if (mastery < 0.45) {
    return SKILL_STATUSES.LEARNING;
  }
  if (mastery < 0.65) {
    return SKILL_STATUSES.EMERGING;
  }
  if (mastery < 0.8) {
    return SKILL_STATUSES.FUNCTIONAL;
  }
  if (hasGeneralization && positiveIndependentCount >= 2) {
    return SKILL_STATUSES.GENERALIZED;
  }
  if (positiveIndependentCount >= 3 && mastery >= 0.8) {
    return SKILL_STATUSES.MASTERED;
  }
  if (lastPositiveDaysOld != null && lastPositiveDaysOld > 45 && mastery >= 0.65) {
    return SKILL_STATUSES.MAINTENANCE;
  }
  return SKILL_STATUSES.FUNCTIONAL;
}

function calculateSkillConfidence(weightedEvidence, context = {}) {
  const prerequisiteProgress = context.prerequisiteProgress || [];
  const subskillProgress = context.subskillProgress || [];
  const skillNode = context.skillNode || null;

  const positiveEvidence = weightedEvidence.filter((entry) => entry.direction > 0);
  const negativeEvidence = weightedEvidence.filter((entry) => entry.direction < 0);
  const independentEvidence = positiveEvidence.filter((entry) => entry.evidenceType === EVIDENCE_TYPES.INDEPENDENT_SUCCESS);
  const regressionEvidence = weightedEvidence.filter(
    (entry) => entry.evidenceType === EVIDENCE_TYPES.REGRESSION_SIGNAL || entry.evidenceType === EVIDENCE_TYPES.REFUSAL
  );

  const evidenceStrengthScore = clamp(
    positiveEvidence.reduce((sum, entry) => sum + entry.positiveContribution, 0) /
      Math.max(1, positiveEvidence.length * 0.75),
    0,
    1
  );
  const recencyScore = weightedEvidence.length === 0 ? 0 : average(weightedEvidence.map((entry) => entry.recencyMultiplier));
  const frequencyScore = clamp(weightedEvidence.length / 8, 0, 1);
  const sourceReliabilityScore = weightedEvidence.length === 0 ? 0 : average(weightedEvidence.map((entry) => entry.sourceReliability));
  const positiveWeight = positiveEvidence.reduce((sum, entry) => sum + entry.positiveContribution, 0);
  const negativeWeight = negativeEvidence.reduce((sum, entry) => sum + entry.negativeContribution, 0);
  const consistencyScore = positiveWeight + negativeWeight === 0 ? 0 : clamp(positiveWeight / (positiveWeight + negativeWeight), 0, 1);
  const crossSourceAgreementScore = clamp(uniqueCount(positiveEvidence.map((entry) => entry.source)) / 3, 0, 1);
  const conflictingEvidencePenalty = clamp(uniqueCount(negativeEvidence.map((entry) => entry.source)) / 3, 0, 1);
  const generalizationContextCount = uniqueCount(positiveEvidence.flatMap((entry) => entry.contextTags || []));
  const hasGeneralizationMetadata = Array.isArray(skillNode?.metadata?.generalizationContexts)
    ? skillNode.metadata.generalizationContexts.length
    : 0;
  const generalizationScore = clamp(
    Math.max(generalizationContextCount, crossSourceAgreementScore * hasGeneralizationMetadata) / Math.max(1, hasGeneralizationMetadata || 2),
    0,
    1
  );
  const regressionPenalty = clamp(
    regressionEvidence.reduce((sum, entry) => sum + entry.negativeContribution, 0) / Math.max(1, regressionEvidence.length * 0.7),
    0,
    1
  );
  const prerequisiteReadiness = prerequisiteProgress.length === 0 ? 1 : average(prerequisiteProgress.map((entry) => entry.mastery || 0));
  const subskillMastery = subskillProgress.length === 0 ? 0 : average(subskillProgress.map((entry) => entry.mastery || 0));

  const directMastery = clamp(
    0.30 * evidenceStrengthScore +
      0.20 * frequencyScore +
      0.20 * consistencyScore +
      0.15 * recencyScore +
      0.15 * generalizationScore -
      0.20 * regressionPenalty,
    0,
    1
  );

  const mastery = clamp(
    directMastery * 0.7 +
      prerequisiteReadiness * 0.15 +
      subskillMastery * 0.15,
    0,
    1
  );

  const confidence = clamp(
    0.25 * recencyScore +
      0.20 * frequencyScore +
      0.20 * sourceReliabilityScore +
      0.20 * consistencyScore +
      0.15 * crossSourceAgreementScore -
      0.10 * conflictingEvidencePenalty,
    0,
    1
  );

  const promptDependenceLevel = calculatePromptDependenceLevel(weightedEvidence);
  const lastObservedAt = weightedEvidence.length === 0 ? null : weightedEvidence.slice().sort((a, b) => String(b.recordedAt).localeCompare(String(a.recordedAt)))[0].recordedAt;
  const firstObservedAt = weightedEvidence.length === 0 ? null : weightedEvidence.slice().sort((a, b) => String(a.recordedAt).localeCompare(String(b.recordedAt)))[0].recordedAt;
  const lastPositiveEvidence = positiveEvidence.slice().sort((a, b) => a.daysOld - b.daysOld)[0] || null;
  const status = mapStatus(mastery, confidence, {
    regressionPenalty,
    positiveIndependentCount: independentEvidence.length,
    hasGeneralization: generalizationScore >= 0.65,
    lastPositiveDaysOld: lastPositiveEvidence ? lastPositiveEvidence.daysOld : null,
  });

  const evidenceSummary = [];
  if (independentEvidence.length > 0) {
    evidenceSummary.push(`${independentEvidence.length} independent success evidence point(s)`);
  }
  if (positiveEvidence.length - independentEvidence.length > 0) {
    evidenceSummary.push(`${positiveEvidence.length - independentEvidence.length} supported success evidence point(s)`);
  }
  if (negativeEvidence.length > 0) {
    evidenceSummary.push(`${negativeEvidence.length} challenge or regression signal(s)`);
  }
  if (subskillProgress.length > 0) {
    evidenceSummary.push(`subskill mastery average ${subskillMastery.toFixed(2)}`);
  }
  if (prerequisiteProgress.length > 0) {
    evidenceSummary.push(`prerequisite readiness average ${prerequisiteReadiness.toFixed(2)}`);
  }

  return {
    confidence: Number(confidence.toFixed(4)),
    mastery: Number(mastery.toFixed(4)),
    status,
    promptDependenceLevel,
    evidenceSummary,
    lastObservedAt,
    firstObservedAt,
    evidenceFactors: {
      evidenceStrengthScore: Number(evidenceStrengthScore.toFixed(4)),
      recencyScore: Number(recencyScore.toFixed(4)),
      frequencyScore: Number(frequencyScore.toFixed(4)),
      sourceReliabilityScore: Number(sourceReliabilityScore.toFixed(4)),
      consistencyScore: Number(consistencyScore.toFixed(4)),
      crossSourceAgreementScore: Number(crossSourceAgreementScore.toFixed(4)),
      generalizationScore: Number(generalizationScore.toFixed(4)),
      regressionPenalty: Number(regressionPenalty.toFixed(4)),
      prerequisiteReadiness: Number(prerequisiteReadiness.toFixed(4)),
      subskillMastery: Number(subskillMastery.toFixed(4)),
    },
    conflictingEvidenceCount: negativeEvidence.length,
    regressionSignals: regressionEvidence.map((entry) => entry.summary).filter(Boolean),
  };
}

module.exports = {
  calculateSkillConfidence,
};
