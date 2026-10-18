"use strict";

const {
  FORBIDDEN_GROWTH_PLAN_TERMS,
  GROWTH_PLAN_CONTRACT_NAME,
  GROWTH_PLAN_CONTRACT_PRODUCER,
  GROWTH_PLAN_CONTRACT_VERSION,
} = (() => {
  const types = require("./types");
  return {
    FORBIDDEN_GROWTH_PLAN_TERMS: types.FORBIDDEN_GROWTH_PLAN_TERMS,
    GROWTH_PLAN_CONTRACT_NAME: types.GROWTH_PLAN_CONTRACT_NAME,
    GROWTH_PLAN_CONTRACT_PRODUCER: types.GROWTH_PLAN_PRODUCER,
    GROWTH_PLAN_CONTRACT_VERSION: types.GROWTH_PLAN_CONTRACT_VERSION,
  };
})();

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function assertPlainObject(value, label) {
  assert(isPlainObject(value), `${label} must be a plain object`);
}

function assertIsoDateString(value, label) {
  assert(typeof value === "string" && !Number.isNaN(Date.parse(value)), `${label} must be an ISO-compatible date string`);
}

function assertBoundedNumber(value, label, min = 0, max = 1) {
  assert(typeof value === "number" && Number.isFinite(value), `${label} must be a finite number`);
  assert(value >= min && value <= max, `${label} must be between ${min} and ${max}`);
}

function validateDevelopmentSnapshot(snapshot, knowledgeGraphService) {
  assertPlainObject(snapshot, "developmentSnapshot");
  assert(snapshot.contractName === "DevelopmentSnapshot", "DevelopmentSnapshot.contractName must be DevelopmentSnapshot");
  assert(snapshot.contractVersion === "1.0.0", "DevelopmentSnapshot.contractVersion must be 1.0.0");
  assert(snapshot.producer === "development_brain", "DevelopmentSnapshot.producer must be development_brain");
  assertIsoDateString(snapshot.producedAt, "DevelopmentSnapshot.producedAt");
  assert(typeof snapshot.childId === "string" && snapshot.childId.trim(), "DevelopmentSnapshot.childId is required");
  assert(typeof snapshot.snapshotId === "string" && snapshot.snapshotId.trim(), "DevelopmentSnapshot.snapshotId is required");
  assertPlainObject(snapshot.developmentState, "DevelopmentSnapshot.developmentState");
  assertPlainObject(snapshot.communicationProfile, "DevelopmentSnapshot.communicationProfile");
  assertPlainObject(snapshot.sensoryProfile, "DevelopmentSnapshot.sensoryProfile");
  assertPlainObject(snapshot.engagementProfile, "DevelopmentSnapshot.engagementProfile");
  assert(Array.isArray(snapshot.skillProgressSummary), "DevelopmentSnapshot.skillProgressSummary must be an array");

  const normalizedProgress = snapshot.skillProgressSummary.map((entry) => {
    assertPlainObject(entry, "DevelopmentSnapshot.skillProgressSummary entry");
    assert(typeof entry.skillId === "string" && entry.skillId.trim(), "skillProgressSummary.skillId is required");
    const canonicalSkillId = normalizeSkillId(entry.skillId, knowledgeGraphService);
    assert(typeof entry.status === "string" && entry.status.trim(), "skillProgressSummary.status is required");
    assertBoundedNumber(entry.masteryScore, "skillProgressSummary.masteryScore");
    assertBoundedNumber(entry.confidenceScore, "skillProgressSummary.confidenceScore");
    return {
      skillId: canonicalSkillId,
      status: entry.status,
      masteryScore: entry.masteryScore,
      confidenceScore: entry.confidenceScore,
    };
  });

  return {
    ...clone(snapshot),
    skillProgressSummary: normalizedProgress,
  };
}

function normalizeSkillId(skillId, knowledgeGraphService) {
  assert(typeof skillId === "string" && skillId.trim(), "skillId is required");
  const canonicalId = knowledgeGraphService.resolveCanonicalId(skillId.trim());
  if (!canonicalId) {
    throw new Error(`Unknown canonical skill ID: ${skillId}`);
  }
  return canonicalId;
}

function validateTargetDomain(targetDomain, knowledgeGraphService) {
  if (targetDomain == null) {
    return null;
  }
  assert(typeof targetDomain === "string" && targetDomain.trim(), "targetDomain must be a non-empty string");
  const node = knowledgeGraphService.getNode(targetDomain.trim());
  assert(node.nodeType === "domain", `targetDomain must resolve to a domain node: ${targetDomain}`);
  return node.id;
}

function validateGrowthPlan(plan, knowledgeGraphService) {
  assertPlainObject(plan, "growthPlan");
  assert(plan.contractName === GROWTH_PLAN_CONTRACT_NAME, `GrowthPlan.contractName must be ${GROWTH_PLAN_CONTRACT_NAME}`);
  assert(plan.contractVersion === GROWTH_PLAN_CONTRACT_VERSION, `GrowthPlan.contractVersion must be ${GROWTH_PLAN_CONTRACT_VERSION}`);
  assert(plan.producer === GROWTH_PLAN_CONTRACT_PRODUCER, `GrowthPlan.producer must be ${GROWTH_PLAN_CONTRACT_PRODUCER}`);
  assert(typeof plan.childId === "string" && plan.childId.trim(), "GrowthPlan.childId is required");
  assert(typeof plan.planId === "string" && plan.planId.trim(), "GrowthPlan.planId is required");
  assert(typeof plan.growthPlanId === "string" && plan.growthPlanId.trim(), "GrowthPlan.growthPlanId is required");
  assert(typeof plan.basedOnDevelopmentSnapshotId === "string" && plan.basedOnDevelopmentSnapshotId.trim(), "GrowthPlan.basedOnDevelopmentSnapshotId is required");
  assertIsoDateString(plan.generatedAt, "GrowthPlan.generatedAt");
  assertIsoDateString(plan.producedAt, "GrowthPlan.producedAt");
  assert(typeof plan.graphVersion === "string" && plan.graphVersion.trim(), "GrowthPlan.graphVersion is required");
  assert(Array.isArray(plan.currentFocus), "GrowthPlan.currentFocus must be an array");
  assert(Array.isArray(plan.nextRecommendedSkills), "GrowthPlan.nextRecommendedSkills must be an array");
  assertPlainObject(plan.reviewSchedule, "GrowthPlan.reviewSchedule");
  assert(Array.isArray(plan.readinessAssessments), "GrowthPlan.readinessAssessments must be an array");
  assert(Array.isArray(plan.regressionRisks), "GrowthPlan.regressionRisks must be an array");
  assert(Array.isArray(plan.adaptiveDifficulty), "GrowthPlan.adaptiveDifficulty must be an array");
  assertPlainObject(plan.developmentForecast, "GrowthPlan.developmentForecast");
  assertPlainObject(plan.confidenceSummary, "GrowthPlan.confidenceSummary");
  assertPlainObject(plan.explanation, "GrowthPlan.explanation");

  const skillCollections = [
    plan.currentFocus,
    plan.nextRecommendedSkills,
    plan.readinessAssessments,
    plan.regressionRisks,
    plan.adaptiveDifficulty,
    Array.isArray(plan.reviewSchedule.items) ? plan.reviewSchedule.items : [],
  ];
  for (const collection of skillCollections) {
    for (const entry of collection) {
      if (entry && entry.skillId) {
        normalizeSkillId(entry.skillId, knowledgeGraphService);
      }
    }
  }

  const contaminationHits = [];
  scanForForbiddenTerms(plan, contaminationHits);
  assert(contaminationHits.length === 0, `GrowthPlan contains provider-specific contamination: ${contaminationHits.join(", ")}`);

  return clone(plan);
}

function scanForForbiddenTerms(value, hits) {
  if (typeof value === "string") {
    const lower = value.toLowerCase();
    for (const term of FORBIDDEN_GROWTH_PLAN_TERMS) {
      const matched =
        term === "prompt"
          ? /\bprompt\b/.test(lower)
          : lower.includes(term);
      if (matched) {
        hits.push(term);
      }
    }
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((entry) => scanForForbiddenTerms(entry, hits));
    return;
  }
  if (isPlainObject(value)) {
    Object.values(value).forEach((entry) => scanForForbiddenTerms(entry, hits));
  }
}

module.exports = {
  clone,
  assert,
  assertPlainObject,
  assertIsoDateString,
  assertBoundedNumber,
  validateDevelopmentSnapshot,
  validateTargetDomain,
  normalizeSkillId,
  validateGrowthPlan,
};
