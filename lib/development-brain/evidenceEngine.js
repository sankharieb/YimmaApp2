"use strict";

const { EVIDENCE_TYPES } = require("./types");

const SOURCE_RELIABILITY = Object.freeze({
  caregiver: 0.8,
  therapist: 0.95,
  teacher: 0.85,
  yimma: 0.78,
  system: 0.75,
});

const BASE_EVIDENCE_WEIGHTS = Object.freeze({
  [EVIDENCE_TYPES.INDEPENDENT_SUCCESS]: 1.0,
  [EVIDENCE_TYPES.PROMPTED_SUCCESS]: 0.72,
  [EVIDENCE_TYPES.PARTIAL_SUCCESS]: 0.5,
  [EVIDENCE_TYPES.REFUSAL]: -0.62,
  [EVIDENCE_TYPES.NO_RESPONSE]: -0.3,
  [EVIDENCE_TYPES.CAREGIVER_OBSERVATION]: 0.4,
  [EVIDENCE_TYPES.THERAPIST_OBSERVATION]: 0.55,
  [EVIDENCE_TYPES.TEACHER_OBSERVATION]: 0.48,
  [EVIDENCE_TYPES.REGRESSION_SIGNAL]: -0.82,
  [EVIDENCE_TYPES.ENGAGEMENT_SIGNAL]: 0.2,
});

function clamp(value, min = 0, max = 1) {
  return Math.max(min, Math.min(max, value));
}

function daysSince(timestamp, now = new Date()) {
  const deltaMs = Math.max(0, now.getTime() - new Date(timestamp).getTime());
  return deltaMs / (1000 * 60 * 60 * 24);
}

function getRecencyMultiplier(evidenceType, daysOld) {
  const decayDays = {
    [EVIDENCE_TYPES.INDEPENDENT_SUCCESS]: 60,
    [EVIDENCE_TYPES.PROMPTED_SUCCESS]: 35,
    [EVIDENCE_TYPES.PARTIAL_SUCCESS]: 28,
    [EVIDENCE_TYPES.REFUSAL]: 21,
    [EVIDENCE_TYPES.NO_RESPONSE]: 14,
    [EVIDENCE_TYPES.CAREGIVER_OBSERVATION]: 45,
    [EVIDENCE_TYPES.THERAPIST_OBSERVATION]: 50,
    [EVIDENCE_TYPES.TEACHER_OBSERVATION]: 40,
    [EVIDENCE_TYPES.REGRESSION_SIGNAL]: 30,
    [EVIDENCE_TYPES.ENGAGEMENT_SIGNAL]: 12,
  }[evidenceType] || 30;

  return clamp(1 - daysOld / decayDays, 0.1, 1);
}

function getEvidenceDirection(observation) {
  if (observation.evidenceType === EVIDENCE_TYPES.ENGAGEMENT_SIGNAL) {
    const engagementLevel = String(observation.engagementLevel || "unknown").toLowerCase();
    if (engagementLevel === "negative") {
      return -1;
    }
    if (engagementLevel === "mixed") {
      return -0.2;
    }
    if (engagementLevel === "neutral" || engagementLevel === "unknown") {
      return 0;
    }
    return 1;
  }

  const baseWeight = BASE_EVIDENCE_WEIGHTS[observation.evidenceType] || 0;
  if (baseWeight > 0) {
    return 1;
  }
  if (baseWeight < 0) {
    return -1;
  }
  return 0;
}

function getPromptScore(independenceLevel) {
  switch (independenceLevel) {
    case "independent":
      return 1;
    case "gestural_prompt":
      return 0.75;
    case "verbal_prompt":
      return 0.55;
    case "modeled":
      return 0.45;
    case "physical_prompt":
      return 0.25;
    default:
      return 0.5;
  }
}

function buildWeightedEvidence(observations, options = {}) {
  const now = options.now ? new Date(options.now) : new Date();
  const skillId = options.skillId || null;

  return observations
    .filter((observation) => !skillId || (observation.relatedSkillIds || []).includes(skillId))
    .map((observation) => {
      const daysOld = daysSince(observation.observedAt, now);
      const recencyMultiplier = getRecencyMultiplier(observation.evidenceType, daysOld);
      const sourceReliability = SOURCE_RELIABILITY[observation.observerType] || SOURCE_RELIABILITY.system;
      const baseWeight = BASE_EVIDENCE_WEIGHTS[observation.evidenceType] || 0;
      const observationConfidence = typeof observation.confidence === "number" ? observation.confidence : 0.7;
      const direction = getEvidenceDirection(observation);
      const promptScore = getPromptScore(observation.independenceLevel);
      const weightMagnitude = Math.abs(baseWeight) * recencyMultiplier * sourceReliability * observationConfidence;
      const weight = direction === 0 ? 0 : weightMagnitude * direction;

      return {
        evidenceId: observation.id,
        childId: observation.childId,
        skillId,
        evidenceType: observation.evidenceType,
        source: observation.observerType,
        recordedAt: observation.observedAt,
        daysOld,
        recencyMultiplier,
        sourceReliability,
        baseWeight,
        promptScore,
        observationConfidence,
        weight,
        positiveContribution: weight > 0 ? weight : 0,
        negativeContribution: weight < 0 ? Math.abs(weight) : 0,
        direction,
        contextTags: observation.contextTags || [],
        summary: observation.summary || "",
      };
    });
}

function summarizeEvidence(weightedEvidence) {
  const totals = weightedEvidence.reduce(
    (accumulator, evidence) => {
      accumulator.positive += evidence.positiveContribution;
      accumulator.negative += evidence.negativeContribution;
      accumulator.total += evidence.weight;
      if (evidence.direction > 0) {
        accumulator.positiveCount += 1;
      } else if (evidence.direction < 0) {
        accumulator.negativeCount += 1;
      } else {
        accumulator.neutralCount += 1;
      }
      return accumulator;
    },
    {
      positive: 0,
      negative: 0,
      total: 0,
      positiveCount: 0,
      negativeCount: 0,
      neutralCount: 0,
    }
  );

  return {
    count: weightedEvidence.length,
    totalWeight: totals.total,
    positiveWeight: totals.positive,
    negativeWeight: totals.negative,
    positiveCount: totals.positiveCount,
    negativeCount: totals.negativeCount,
    neutralCount: totals.neutralCount,
  };
}

module.exports = {
  buildWeightedEvidence,
  summarizeEvidence,
};
