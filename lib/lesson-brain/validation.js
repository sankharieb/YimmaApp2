"use strict";

const {
  LESSON_BLUEPRINT_CONTRACT_NAME,
  LESSON_BLUEPRINT_CONTRACT_VERSION,
  LESSON_BLUEPRINT_PRODUCER,
  PREREQUISITE_OVERALL_STATUS,
  LEARNER_STATE_TARGETS,
  REINFORCEMENT_TYPES,
  REINFORCEMENT_TIMING,
  ADAPTATION_TRIGGERS,
  ADAPTATION_RESPONSES,
  FORBIDDEN_LESSON_BLUEPRINT_TERMS,
} = require("./types");
const {
  validateDevelopmentSnapshot,
  validateGrowthPlan,
  normalizeSkillId,
  clone,
} = require("../growth-brain/validation");
const { validateYimmaLedTeachingEpisode } = require("../instructional-models/yimmaLedTeachingEpisode");

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function assertPlainObject(value, label) {
  assert(isPlainObject(value), `${label} must be a plain object`);
}

function assertArray(value, label) {
  assert(Array.isArray(value), `${label} must be an array`);
}

function assertNonEmptyString(value, label) {
  assert(typeof value === "string" && value.trim().length > 0, `${label} must be a non-empty string`);
}

function assertIsoDateString(value, label) {
  assert(typeof value === "string" && !Number.isNaN(Date.parse(value)), `${label} must be an ISO-compatible date string`);
}

function assertBoundedNumber(value, label, min = 0, max = 1) {
  assert(typeof value === "number" && Number.isFinite(value), `${label} must be a finite number`);
  assert(value >= min && value <= max, `${label} must be between ${min} and ${max}`);
}

function scanForForbiddenTerms(value, hits) {
  if (typeof value === "string") {
    const lower = value.toLowerCase();
    for (const term of FORBIDDEN_LESSON_BLUEPRINT_TERMS) {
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

function validateGraphVersionCompatibility(snapshot, growthPlan, knowledgeGraphService) {
  const graphVersion = knowledgeGraphService.getGraphVersion();
  const snapshotGraphVersion = snapshot.graphVersion || graphVersion;
  const growthGraphVersion = growthPlan.graphVersion || graphVersion;
  assert(
    snapshotGraphVersion === graphVersion,
    `DevelopmentSnapshot graphVersion mismatch: expected ${graphVersion}, received ${snapshotGraphVersion}`
  );
  assert(
    growthGraphVersion === graphVersion,
    `GrowthPlan graphVersion mismatch: expected ${graphVersion}, received ${growthGraphVersion}`
  );
  return graphVersion;
}

function validateLessonBrainOptions(options = {}) {
  assertPlainObject(options, "options");

  if (options.requestedDurationMinutes != null) {
    assert(
      typeof options.requestedDurationMinutes === "number" &&
        Number.isFinite(options.requestedDurationMinutes) &&
        options.requestedDurationMinutes > 0,
      "options.requestedDurationMinutes must be a positive number when provided"
    );
  }

  if (options.sessionConstraints != null) {
    assertPlainObject(options.sessionConstraints, "options.sessionConstraints");
  }

  if (options.environmentContext != null) {
    assertPlainObject(options.environmentContext, "options.environmentContext");
  }

  if (options.caregiverContext != null) {
    assertPlainObject(options.caregiverContext, "options.caregiverContext");
  }

  return clone(options);
}

function validatePrerequisiteStatus(status) {
  assertPlainObject(status, "prerequisiteStatus");
  assertArray(status.satisfied, "prerequisiteStatus.satisfied");
  assertArray(status.unstable, "prerequisiteStatus.unstable");
  assertArray(status.missing, "prerequisiteStatus.missing");
  assert(
    Object.values(PREREQUISITE_OVERALL_STATUS).includes(status.overallStatus),
    "prerequisiteStatus.overallStatus is invalid"
  );
  assertArray(status.rationale, "prerequisiteStatus.rationale");
}

function validateObjective(objective, knowledgeGraphService) {
  assertPlainObject(objective, "objective");
  const canonicalSkillId = normalizeSkillId(objective.skillId || objective.selectedSkillId, knowledgeGraphService);
  assertNonEmptyString(objective.todaysGoal, "objective.todaysGoal");
  assert(
    Object.values(LEARNER_STATE_TARGETS).includes(objective.learnerStateTarget),
    "objective.learnerStateTarget is invalid"
  );
  assertNonEmptyString(objective.reason, "objective.reason");
  assertBoundedNumber(objective.confidence, "objective.confidence");
  return {
    ...clone(objective),
    skillId: canonicalSkillId,
    selectedSkillId: canonicalSkillId,
  };
}

function validateTeachingStrategy(strategy, knowledgeGraphService) {
  assertPlainObject(strategy, "teachingStrategy");
  const primaryStrategyId = normalizeSkillIdLike(strategy.primaryStrategyId, "strategy", knowledgeGraphService);
  assertArray(strategy.secondaryStrategyIds, "teachingStrategy.secondaryStrategyIds");
  strategy.secondaryStrategyIds.forEach((strategyId, index) => {
    normalizeSkillIdLike(strategyId, `teachingStrategy.secondaryStrategyIds[${index}]`, knowledgeGraphService);
  });
  assertArray(strategy.reasons, "teachingStrategy.reasons");
  assertArray(strategy.graphReferences, "teachingStrategy.graphReferences");
  return clone(strategy);
}

function normalizeSkillIdLike(nodeId, label, knowledgeGraphService) {
  assertNonEmptyString(nodeId, label);
  const canonicalId = knowledgeGraphService.resolveCanonicalId(nodeId);
  assert(canonicalId, `${label} must resolve through the Knowledge Graph service`);
  return canonicalId;
}

function validateAssessmentPlan(plan, knowledgeGraphService) {
  assertPlainObject(plan, "assessmentPlan");
  assertArray(plan.assessmentMethodIds, "assessmentPlan.assessmentMethodIds");
  plan.assessmentMethodIds.forEach((id, index) =>
    normalizeSkillIdLike(id, `assessmentPlan.assessmentMethodIds[${index}]`, knowledgeGraphService)
  );
  assertArray(plan.assessmentMoments, "assessmentPlan.assessmentMoments");
  assertArray(plan.evidenceTypes, "assessmentPlan.evidenceTypes");
  assertArray(plan.recordableOutcomes, "assessmentPlan.recordableOutcomes");
  assertArray(plan.successCriteria, "assessmentPlan.successCriteria");
  assertArray(plan.partialSuccessCriteria, "assessmentPlan.partialSuccessCriteria");
}

function validateAdaptationRules(rules) {
  assertArray(rules, "adaptationRules");
  rules.forEach((rule, index) => {
    assertPlainObject(rule, `adaptationRules[${index}]`);
    assertNonEmptyString(rule.ruleId, `adaptationRules[${index}].ruleId`);
    assert(
      Object.values(ADAPTATION_TRIGGERS).includes(rule.triggerType),
      `adaptationRules[${index}].triggerType is invalid`
    );
    assert(
      Object.values(ADAPTATION_RESPONSES).includes(rule.response),
      `adaptationRules[${index}].response is invalid`
    );
    assertNonEmptyString(rule.rationale, `adaptationRules[${index}].rationale`);
  });
}

function validateLessonBlueprint(blueprint, knowledgeGraphService) {
  assertPlainObject(blueprint, "lessonBlueprint");
  assert(
    blueprint.contractName === LESSON_BLUEPRINT_CONTRACT_NAME,
    `LessonBlueprint.contractName must be ${LESSON_BLUEPRINT_CONTRACT_NAME}`
  );
  assert(
    blueprint.contractVersion === LESSON_BLUEPRINT_CONTRACT_VERSION,
    `LessonBlueprint.contractVersion must be ${LESSON_BLUEPRINT_CONTRACT_VERSION}`
  );
  assert(
    blueprint.producer === LESSON_BLUEPRINT_PRODUCER,
    `LessonBlueprint.producer must be ${LESSON_BLUEPRINT_PRODUCER}`
  );
  assertNonEmptyString(blueprint.childId, "lessonBlueprint.childId");
  assertNonEmptyString(blueprint.lessonBlueprintId, "lessonBlueprint.lessonBlueprintId");
  assertNonEmptyString(blueprint.lessonId, "lessonBlueprint.lessonId");
  assertNonEmptyString(blueprint.targetSkillId, "lessonBlueprint.targetSkillId");
  normalizeSkillId(blueprint.targetSkillId, knowledgeGraphService);
  assertIsoDateString(blueprint.generatedAt, "lessonBlueprint.generatedAt");
  assertIsoDateString(blueprint.producedAt, "lessonBlueprint.producedAt");
  assertNonEmptyString(blueprint.graphVersion, "lessonBlueprint.graphVersion");
  validateObjective(blueprint.objective, knowledgeGraphService);
  validatePrerequisiteStatus(blueprint.prerequisiteStatus);
  validateTeachingStrategy(blueprint.teachingStrategy, knowledgeGraphService);
  validateLessonStructure(blueprint.lessonStructure);
  validateReinforcementPlan(blueprint.reinforcementPlan);
  validateAssessmentPlan(blueprint.assessmentPlan, knowledgeGraphService);
  validateAdaptationRules(blueprint.adaptationRules || []);
  validateCaregiverRole(blueprint.caregiverRole || blueprint.caregiverParticipation);
  validateCompletionCriteria(blueprint.completionCriteria);
  validateExplanation(blueprint.explanation);
  assertArray(blueprint.instructionalStrategy, "lessonBlueprint.instructionalStrategy");
  assertArray(blueprint.sceneRequirements, "lessonBlueprint.sceneRequirements");
  if (blueprint.episodeBeatPlan != null) validateYimmaLedTeachingEpisode(blueprint.episodeBeatPlan);

  const contaminationHits = [];
  scanForForbiddenTerms(blueprint, contaminationHits);
  assert(contaminationHits.length === 0, `LessonBlueprint contains provider-specific contamination: ${contaminationHits.join(", ")}`);

  return clone(blueprint);
}

function validateLessonStructure(structure) {
  assertPlainObject(structure, "lessonStructure");
  assert(typeof structure.estimatedDurationMinutes === "number", "lessonStructure.estimatedDurationMinutes must be a number");
  assert(typeof structure.maxSteps === "number", "lessonStructure.maxSteps must be a number");
  assert(typeof structure.stepCount === "number", "lessonStructure.stepCount must be a number");
  assertArray(structure.scenePlans, "lessonStructure.scenePlans");
  assertArray(structure.reviewMoments, "lessonStructure.reviewMoments");
  assertArray(structure.practiceOpportunities, "lessonStructure.practiceOpportunities");
  assertPlainObject(structure.cognitiveLoadProfile, "lessonStructure.cognitiveLoadProfile");
}

function validateReinforcementPlan(plan) {
  assertPlainObject(plan, "reinforcementPlan");
  assert(Object.values(REINFORCEMENT_TYPES).includes(plan.reinforcementType), "reinforcementPlan.reinforcementType is invalid");
  assert(Object.values(REINFORCEMENT_TIMING).includes(plan.timing), "reinforcementPlan.timing is invalid");
  assertNonEmptyString(plan.frequency, "reinforcementPlan.frequency");
  assertArray(plan.fadingPlan, "reinforcementPlan.fadingPlan");
  assertArray(plan.rationale || plan.reason, "reinforcementPlan.rationale");
}

function validateCaregiverRole(role) {
  assertPlainObject(role, "caregiverRole");
  assertNonEmptyString(role.expectedParticipation, "caregiverRole.expectedParticipation");
  assertArray(role.responsibilities, "caregiverRole.responsibilities");
  assertArray(role.supportPrompts, "caregiverRole.supportPrompts");
}

function validateCompletionCriteria(criteria) {
  assertPlainObject(criteria, "completionCriteria");
  assertArray(criteria.fullSuccess, "completionCriteria.fullSuccess");
  assertArray(criteria.partialSuccess, "completionCriteria.partialSuccess");
  assertArray(criteria.stopConditions, "completionCriteria.stopConditions");
  assertArray(criteria.masteryEvidenceThreshold, "completionCriteria.masteryEvidenceThreshold");
}

function validateExplanation(explanation) {
  assertPlainObject(explanation, "explanation");
  assertNonEmptyString(explanation.summary, "explanation.summary");
  assertArray(explanation.objectiveReason, "explanation.objectiveReason");
  assertArray(explanation.strategyReason, "explanation.strategyReason");
  assertArray(explanation.pacingReason, "explanation.pacingReason");
  assertArray(explanation.reinforcementReason, "explanation.reinforcementReason");
  assertArray(explanation.assessmentReason, "explanation.assessmentReason");
  assertPlainObject(explanation.sourceReferences, "explanation.sourceReferences");
}

function validateLessonDependencies({ childId, targetSkillId, developmentSnapshot, growthPlan, knowledgeGraphService }) {
  assertNonEmptyString(childId, "childId");
  const validatedSnapshot = validateDevelopmentSnapshot(developmentSnapshot, knowledgeGraphService);
  assert(validatedSnapshot.childId === childId, `DevelopmentSnapshot childId mismatch: expected ${childId}, received ${validatedSnapshot.childId}`);
  const validatedGrowthPlan = validateGrowthPlan(growthPlan, knowledgeGraphService);
  assert(validatedGrowthPlan.childId === childId, `GrowthPlan childId mismatch: expected ${childId}, received ${validatedGrowthPlan.childId}`);
  const canonicalTargetSkillId = normalizeSkillId(targetSkillId, knowledgeGraphService);
  const graphVersion = validateGraphVersionCompatibility(validatedSnapshot, validatedGrowthPlan, knowledgeGraphService);
  return {
    childId,
    targetSkillId: canonicalTargetSkillId,
    developmentSnapshot: validatedSnapshot,
    growthPlan: validatedGrowthPlan,
    graphVersion,
  };
}

module.exports = {
  clone,
  assert,
  isPlainObject,
  assertPlainObject,
  assertArray,
  assertNonEmptyString,
  assertIsoDateString,
  assertBoundedNumber,
  validateLessonBrainOptions,
  validateLessonDependencies,
  validateLessonBlueprint,
  validateObjective,
  validateTeachingStrategy,
  validateAssessmentPlan,
  validateAdaptationRules,
  validateGraphVersionCompatibility,
  scanForForbiddenTerms,
};
