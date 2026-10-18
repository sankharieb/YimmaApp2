"use strict";

const {
  CONTRACT_VERSION, CONTRACT_NAMES, INSTRUCTIONAL_FUNCTIONS, COGNITIVE_COMPLEXITY,
  TEACHING_STRATEGIES, EXPERIENCE_MODALITIES, SCAFFOLDING_LEVELS, MASTERY_STATUSES,
  GENERALIZATION_STATUSES, GENERALIZATION_DIMENSIONS, ERROR_DIFFICULTY_SIGNALS, EVIDENCE_TYPES, EVIDENCE_ERROR_SIGNALS,
} = require("./constants");

const ERROR_CODES = Object.freeze({
  INVALID_CONTRACT: "INVALID_CONTRACT", UNKNOWN_CONTRACT_VERSION: "UNKNOWN_CONTRACT_VERSION",
  REQUIRED_FIELD: "REQUIRED_FIELD", INVALID_VALUE: "INVALID_VALUE", INVALID_REFERENCE: "INVALID_REFERENCE",
  PROVIDER_CONTAMINATION: "PROVIDER_CONTAMINATION", MEDIA_CONTAMINATION: "MEDIA_CONTAMINATION",
  SCENE_DEPENDENCE: "SCENE_DEPENDENCE", CHARACTER_DEPENDENCE: "CHARACTER_DEPENDENCE",
  MASTERY_IN_RAW_EVIDENCE: "MASTERY_IN_RAW_EVIDENCE", UNTYPED_GENERALIZATION: "UNTYPED_GENERALIZATION",
});

class AdaptiveLearningValidationError extends Error {
  constructor(errors) { super(`ADAPTIVE_LEARNING_VALIDATION_FAILED:${errors.map((item) => item.code).join(",")}`); this.name = "AdaptiveLearningValidationError"; this.code = "ADAPTIVE_LEARNING_VALIDATION_FAILED"; this.errors = errors; }
}

function issue(errors, code, path, message) { errors.push({ code, path, message }); }
function isObject(value) { return Boolean(value) && typeof value === "object" && !Array.isArray(value); }
function requiredString(errors, value, path) { if (typeof value !== "string" || !value.trim()) issue(errors, ERROR_CODES.REQUIRED_FIELD, path, `${path} must be a non-empty string`); }
function requiredArray(errors, value, path, nonEmpty = false) { if (!Array.isArray(value) || (nonEmpty && value.length === 0)) issue(errors, ERROR_CODES.REQUIRED_FIELD, path, `${path} must be ${nonEmpty ? "a non-empty" : "an"} array`); }
function requiredObject(errors, value, path) { if (!isObject(value)) issue(errors, ERROR_CODES.REQUIRED_FIELD, path, `${path} must be an object`); }
function optionalIso(errors, value, path) { if (value != null && (typeof value !== "string" || Number.isNaN(Date.parse(value)))) issue(errors, ERROR_CODES.INVALID_VALUE, path, `${path} must be an ISO date or null`); }
function enumValue(errors, value, allowed, path) { if (!allowed.includes(value)) issue(errors, ERROR_CODES.INVALID_VALUE, path, `${path} is unsupported`); }
function enumArray(errors, values, allowed, path, nonEmpty = false) { requiredArray(errors, values, path, nonEmpty); if (Array.isArray(values)) values.forEach((value, index) => enumValue(errors, value, allowed, `${path}[${index}]`)); }
function walk(value, visit, path = "$") { if (!value || typeof value !== "object") return; for (const [key, child] of Object.entries(value)) { const childPath = `${path}.${key}`; visit(key, child, childPath); if (child && typeof child === "object") walk(child, visit, childPath); } }
function contamination(errors, value, rules) { walk(value, (key, child, path) => { for (const rule of rules) { if (rule.pattern.test(key)) issue(errors, rule.code, path, rule.message); } if (typeof child === "string" && /\bopenai\b/i.test(child)) issue(errors, ERROR_CODES.PROVIDER_CONTAMINATION, path, "Provider-specific value is forbidden"); }); }

function base(contract, expectedName, idField, errors) {
  if (!isObject(contract)) { issue(errors, ERROR_CODES.INVALID_CONTRACT, "$", "Contract must be an object"); return false; }
  if (contract.contractName !== expectedName) issue(errors, ERROR_CODES.INVALID_CONTRACT, "$.contractName", `Expected ${expectedName}`);
  if (contract.contractVersion !== CONTRACT_VERSION) issue(errors, ERROR_CODES.UNKNOWN_CONTRACT_VERSION, "$.contractVersion", `Expected ${CONTRACT_VERSION}`);
  requiredString(errors, contract[idField], `$.${idField}`);
  return true;
}

const PEDAGOGY_FORBIDDEN = [
  { pattern: /provider|openai|modelId|apiKey/i, code: ERROR_CODES.PROVIDER_CONTAMINATION, message: "Provider fields are forbidden" },
  { pattern: /render/i, code: ERROR_CODES.MEDIA_CONTAMINATION, message: "Render fields are forbidden" },
  { pattern: /scene/i, code: ERROR_CODES.SCENE_DEPENDENCE, message: "Scenes cannot define pedagogy" },
  { pattern: /character|mascot|yimma|helper/i, code: ERROR_CODES.CHARACTER_DEPENDENCE, message: "Character identity is forbidden" },
];

function validateLearningGoal(value) {
  const errors = []; if (!base(value, CONTRACT_NAMES.LEARNING_GOAL, "learningGoalId", errors)) return result(value, errors);
  ["learnerId", "goalStatement", "domain", "desiredFunctionalOutcome", "priority", "status", "requester", "successDefinition", "createdAt"].forEach((key) => requiredString(errors, value[key], `$.${key}`));
  requiredObject(errors, value.provenance, "$.provenance"); requiredObject(errors, value.generalizationRequirements, "$.generalizationRequirements"); requiredObject(errors, value.presentationConstraints, "$.presentationConstraints");
  requiredArray(errors, value.targetSkillIds, "$.targetSkillIds"); requiredArray(errors, value.targetConceptIds, "$.targetConceptIds");
  if ((!value.targetSkillIds || value.targetSkillIds.length === 0) && (!value.targetConceptIds || value.targetConceptIds.length === 0)) issue(errors, ERROR_CODES.REQUIRED_FIELD, "$.targetSkillIds", "At least one target skill or concept is required");
  ["prerequisiteGoalIds", "prerequisiteSkillIds", "subgoalIds", "associatedMissionIds"].forEach((key) => requiredArray(errors, value[key], `$.${key}`));
  optionalIso(errors, value.createdAt, "$.createdAt"); optionalIso(errors, value.reviewAt, "$.reviewAt"); contamination(errors, value, [...PEDAGOGY_FORBIDDEN, { pattern: /^media|mediaType|selectedModality/i, code: ERROR_CODES.MEDIA_CONTAMINATION, message: "Media selection is forbidden in LearningGoal" }]);
  return result(value, errors);
}

function validateLearnerSkillState(value) {
  const errors = []; if (!base(value, CONTRACT_NAMES.LEARNER_SKILL_STATE, "learnerSkillStateId", errors)) return result(value, errors);
  ["learnerId", "skillId", "acquisitionState", "readinessState", "scaffoldingStateId", "masteryStateId", "generalizationStateId", "regressionState", "maintenanceState", "confidenceProvenance"].forEach((key) => requiredString(errors, value[key], `$.${key}`));
  enumValue(errors, value.cognitiveComplexityDemonstrated, COGNITIVE_COMPLEXITY, "$.cognitiveComplexityDemonstrated"); requiredObject(errors, value.prerequisiteState, "$.prerequisiteState"); requiredArray(errors, value.evidenceIds, "$.evidenceIds");
  if (typeof value.confidence !== "number" || value.confidence < 0 || value.confidence > 1) issue(errors, ERROR_CODES.INVALID_VALUE, "$.confidence", "confidence must be between 0 and 1");
  if (!Number.isInteger(value.version) || value.version < 1) issue(errors, ERROR_CODES.INVALID_VALUE, "$.version", "version must be a positive integer");
  ["lastPracticedAt", "lastAssessedAt", "lastIndependentSuccessAt"].forEach((key) => optionalIso(errors, value[key], `$.${key}`)); contamination(errors, value, PEDAGOGY_FORBIDDEN);
  return result(value, errors);
}

function validateTeachingStrategyPlan(value) {
  const errors = []; if (!base(value, CONTRACT_NAMES.TEACHING_STRATEGY_PLAN, "strategyPlanId", errors)) return result(value, errors);
  ["learningGoalId", "learnerSkillStateSnapshotRef", "selectionRationale", "prerequisiteResponse", "practiceMode", "assessmentMethod", "errorCorrectionApproach", "reinforcementApproach"].forEach((key) => requiredString(errors, value[key], `$.${key}`));
  enumValue(errors, value.cognitiveDemand, COGNITIVE_COMPLEXITY, "$.cognitiveDemand");
  requiredArray(errors, value.targetSkillIds, "$.targetSkillIds", true); enumArray(errors, value.selectedStrategyTypes, TEACHING_STRATEGIES, "$.selectedStrategyTypes", true); enumArray(errors, value.instructionalFunctions, INSTRUCTIONAL_FUNCTIONS, "$.instructionalFunctions", true); enumArray(errors, value.acceptableExperienceModalities, EXPERIENCE_MODALITIES, "$.acceptableExperienceModalities", true);
  requiredObject(errors, value.generalizationProbe, "$.generalizationProbe"); requiredArray(errors, value.exitConditions, "$.exitConditions", true); requiredArray(errors, value.reviewConditions, "$.reviewConditions", true);
  if (!Number.isInteger(value.version) || value.version < 1) issue(errors, ERROR_CODES.INVALID_VALUE, "$.version", "version must be a positive integer"); contamination(errors, value, PEDAGOGY_FORBIDDEN);
  return result(value, errors);
}

function validateScaffoldingState(value) {
  const errors = []; if (!base(value, CONTRACT_NAMES.SCAFFOLDING_STATE, "scaffoldingStateId", errors)) return result(value, errors);
  ["learnerId", "skillId", "contextSpecificity", "fadeRecommendation", "restoreRecommendation", "lastChangedAt", "decisionProvenance"].forEach((key) => requiredString(errors, value[key], `$.${key}`));
  enumValue(errors, value.currentLevel, SCAFFOLDING_LEVELS, "$.currentLevel"); if (value.previousLevel != null) enumValue(errors, value.previousLevel, SCAFFOLDING_LEVELS, "$.previousLevel"); requiredArray(errors, value.supportingEvidenceIds, "$.supportingEvidenceIds"); optionalIso(errors, value.lastChangedAt, "$.lastChangedAt");
  if (!Number.isInteger(value.version) || value.version < 1) issue(errors, ERROR_CODES.INVALID_VALUE, "$.version", "version must be a positive integer"); contamination(errors, value, PEDAGOGY_FORBIDDEN); return result(value, errors);
}

function validateLearningEvidence(value) {
  const errors = []; if (!base(value, CONTRACT_NAMES.LEARNING_EVIDENCE, "evidenceId", errors)) return result(value, errors);
  ["learnerId", "learningGoalId", "skillId", "attemptId", "sessionId", "timestamp", "environment", "context", "taskVariant", "response", "correctness", "completionQuality", "independenceLevel", "promptLevel"].forEach((key) => requiredString(errors, value[key], `$.${key}`));
  enumValue(errors, value.evidenceType, EVIDENCE_TYPES, "$.evidenceType");
  ["missionId", "episodeId", "subskillId"].forEach((key) => { if (value[key] != null) requiredString(errors, value[key], `$.${key}`); });
  requiredObject(errors, value.observer, "$.observer"); requiredObject(errors, value.sequenceDetails, "$.sequenceDetails"); requiredObject(errors, value.errorDetails, "$.errorDetails"); requiredArray(errors, value.engagementSignals, "$.engagementSignals"); requiredArray(errors, value.regulationSignals, "$.regulationSignals"); requiredObject(errors, value.sourceArtifact, "$.sourceArtifact"); requiredObject(errors, value.provenance, "$.provenance"); requiredObject(errors, value.privacyMetadata, "$.privacyMetadata"); optionalIso(errors, value.timestamp, "$.timestamp");
  enumValue(errors, value.promptLevel, [...SCAFFOLDING_LEVELS, "NOT_APPLICABLE"], "$.promptLevel");
  if (isObject(value.errorDetails) && Array.isArray(value.errorDetails.observedSignals)) enumArray(errors, value.errorDetails.observedSignals, [...ERROR_DIFFICULTY_SIGNALS, ...EVIDENCE_ERROR_SIGNALS], "$.errorDetails.observedSignals");
  requiredArray(errors, value.generalizationDimensions, "$.generalizationDimensions");
  if (Array.isArray(value.generalizationDimensions)) value.generalizationDimensions.forEach((entry, index) => { if (!isObject(entry)) return issue(errors, ERROR_CODES.INVALID_VALUE, `$.generalizationDimensions[${index}]`, "Typed generalization dimension must be an object"); enumValue(errors, entry.dimension, GENERALIZATION_DIMENSIONS, `$.generalizationDimensions[${index}].dimension`); requiredString(errors, entry.value, `$.generalizationDimensions[${index}].value`); if (typeof entry.isNovel !== "boolean") issue(errors, ERROR_CODES.INVALID_VALUE, `$.generalizationDimensions[${index}].isNovel`, "isNovel must be boolean"); if (/^session(?:_|$)/i.test(String(entry.value || ""))) issue(errors, ERROR_CODES.UNTYPED_GENERALIZATION, `$.generalizationDimensions[${index}].value`, "Session IDs cannot be generalization contexts"); });
  if (isObject(value.provenance) && !["OBSERVED_FACT", "DERIVED_INTERPRETATION"].includes(value.provenance.factType)) issue(errors, ERROR_CODES.INVALID_VALUE, "$.provenance.factType", "Evidence must identify observed fact versus derived interpretation");
  if (typeof value.confidence !== "number" || value.confidence < 0 || value.confidence > 1) issue(errors, ERROR_CODES.INVALID_VALUE, "$.confidence", "confidence must be between 0 and 1"); if (typeof value.caregiverConfirmed !== "boolean") issue(errors, ERROR_CODES.INVALID_VALUE, "$.caregiverConfirmed", "caregiverConfirmed must be boolean");
  walk(value, (key, child, path) => { if (/mastery|mastered|generalizedStatus/i.test(key) || (typeof child === "string" && /^(MASTERED|GENERALIZED)$/i.test(child))) issue(errors, ERROR_CODES.MASTERY_IN_RAW_EVIDENCE, path, "Raw evidence cannot contain mastery/generalization conclusions"); });
  contamination(errors, value, PEDAGOGY_FORBIDDEN); return result(value, errors);
}

function validateMasteryState(value) {
  const errors = []; if (!base(value, CONTRACT_NAMES.MASTERY_STATE, "masteryStateId", errors)) return result(value, errors);
  ["learnerId", "skillId", "acquisition", "consistency", "independence", "retention", "prerequisiteIntegrity", "evidenceSufficiency", "maintenanceNeed", "conclusionProvenance"].forEach((key) => requiredString(errors, value[key], `$.${key}`));
  enumValue(errors, value.status, MASTERY_STATUSES, "$.status"); requiredArray(errors, value.evidenceIds, "$.evidenceIds"); if (!Number.isInteger(value.version) || value.version < 1) issue(errors, ERROR_CODES.INVALID_VALUE, "$.version", "version must be a positive integer"); contamination(errors, value, PEDAGOGY_FORBIDDEN); return result(value, errors);
}

function validateGeneralizationState(value) {
  const errors = []; if (!base(value, CONTRACT_NAMES.GENERALIZATION_STATE, "generalizationStateId", errors)) return result(value, errors);
  ["learnerId", "skillId"].forEach((key) => requiredString(errors, value[key], `$.${key}`)); enumArray(errors, value.plannedProbeDimensions, GENERALIZATION_DIMENSIONS, "$.plannedProbeDimensions"); requiredArray(errors, value.attemptedProbeIds, "$.attemptedProbeIds"); enumArray(errors, value.successfulDimensions, GENERALIZATION_DIMENSIONS, "$.successfulDimensions"); enumArray(errors, value.unsuccessfulDimensions, GENERALIZATION_DIMENSIONS, "$.unsuccessfulDimensions"); requiredArray(errors, value.evidenceIds, "$.evidenceIds"); enumValue(errors, value.status, GENERALIZATION_STATUSES, "$.status");
  if (value.contextTags || value.sessionIds || value.contextIds) issue(errors, ERROR_CODES.UNTYPED_GENERALIZATION, "$", "Untyped context/session IDs cannot prove generalization");
  if (Array.isArray(value.attemptedProbeIds) && value.attemptedProbeIds.some((id) => /^session(?:_|$)/i.test(String(id)))) issue(errors, ERROR_CODES.UNTYPED_GENERALIZATION, "$.attemptedProbeIds", "Session IDs are not typed generalization probes");
  if (["EMERGING_TRANSFER", "GENERALIZED", "MAINTENANCE_NEEDED"].includes(value.status) && (value.attemptedProbeIds.length === 0 || value.evidenceIds.length === 0)) issue(errors, ERROR_CODES.UNTYPED_GENERALIZATION, "$.status", "Transfer conclusions require typed probes and evidence");
  if (!Number.isInteger(value.version) || value.version < 1) issue(errors, ERROR_CODES.INVALID_VALUE, "$.version", "version must be a positive integer"); contamination(errors, value, PEDAGOGY_FORBIDDEN); return result(value, errors);
}

function result(value, errors) { return { valid: errors.length === 0, errors, value }; }
const VALIDATORS = Object.freeze({ LearningGoal: validateLearningGoal, LearnerSkillState: validateLearnerSkillState, TeachingStrategyPlan: validateTeachingStrategyPlan, ScaffoldingState: validateScaffoldingState, LearningEvidence: validateLearningEvidence, MasteryState: validateMasteryState, GeneralizationState: validateGeneralizationState });
function validateContract(value) { if (!isObject(value) || !VALIDATORS[value.contractName]) return result(value, [{ code: ERROR_CODES.INVALID_CONTRACT, path: "$.contractName", message: "Unknown adaptive-learning contract" }]); return VALIDATORS[value.contractName](value); }
function assertValidContract(value) { const checked = validateContract(value); if (!checked.valid) throw new AdaptiveLearningValidationError(checked.errors); return value; }

function validateFixtureBundle(bundle) {
  const errors = []; if (!isObject(bundle)) return result(bundle, [{ code: ERROR_CODES.INVALID_CONTRACT, path: "$", message: "Fixture bundle must be an object" }]);
  const contracts = [bundle.learningGoal, ...(bundle.learnerSkillStates || []), ...(bundle.strategyPlans || []), ...(bundle.scaffoldingStates || []), ...(bundle.evidence || []), ...(bundle.masteryStates || []), ...(bundle.generalizationStates || [])];
  contracts.forEach((contract, index) => validateContract(contract).errors.forEach((error) => errors.push({ ...error, path: `$.contracts[${index}]${error.path.slice(1)}` })));
  const identityFieldByContract = { LearningGoal: "learningGoalId", LearnerSkillState: "learnerSkillStateId", TeachingStrategyPlan: "strategyPlanId", ScaffoldingState: "scaffoldingStateId", LearningEvidence: "evidenceId", MasteryState: "masteryStateId", GeneralizationState: "generalizationStateId" };
  const ids = new Set(); contracts.forEach((item) => { const identityField = item && identityFieldByContract[item.contractName]; if (identityField && typeof item[identityField] === "string") ids.add(item[identityField]); });
  const refs = [];
  (bundle.learnerSkillStates || []).forEach((state) => refs.push([state.scaffoldingStateId, "scaffoldingStateId"], [state.masteryStateId, "masteryStateId"], [state.generalizationStateId, "generalizationStateId"], ...(state.evidenceIds || []).map((id) => [id, "evidenceIds"])));
  (bundle.strategyPlans || []).forEach((plan) => refs.push([plan.learningGoalId, "learningGoalId"], [plan.learnerSkillStateSnapshotRef, "learnerSkillStateSnapshotRef"]));
  [...(bundle.masteryStates || []), ...(bundle.generalizationStates || [])].forEach((state) => (state.evidenceIds || []).forEach((id) => refs.push([id, "evidenceIds"])));
  refs.forEach(([id, field]) => { if (!ids.has(id)) issue(errors, ERROR_CODES.INVALID_REFERENCE, `$.${field}`, `Missing referenced contract ${id}`); });
  const goal = bundle.learningGoal;
  if (goal) {
    const allowedGoalSkills = new Set([...(goal.targetSkillIds || []), ...(goal.prerequisiteSkillIds || [])]);
    [...(bundle.learnerSkillStates || []), ...(bundle.scaffoldingStates || []), ...(bundle.evidence || []), ...(bundle.masteryStates || []), ...(bundle.generalizationStates || [])].forEach((contract) => {
      if (contract.learnerId !== goal.learnerId) issue(errors, ERROR_CODES.INVALID_REFERENCE, "$.learnerId", `${contract.contractName} learner does not match LearningGoal`);
      if (contract.skillId && !allowedGoalSkills.has(contract.skillId)) issue(errors, ERROR_CODES.INVALID_REFERENCE, "$.skillId", `${contract.skillId} is not declared by LearningGoal`);
    });
    (bundle.evidence || []).forEach((item) => { if (item.learningGoalId !== goal.learningGoalId) issue(errors, ERROR_CODES.INVALID_REFERENCE, "$.evidence.learningGoalId", "Evidence references another LearningGoal"); });
    (bundle.strategyPlans || []).forEach((plan) => { if ((plan.targetSkillIds || []).some((id) => !(goal.targetSkillIds || []).includes(id))) issue(errors, ERROR_CODES.INVALID_REFERENCE, "$.strategyPlans.targetSkillIds", "Strategy targets must be declared by LearningGoal"); });
  }
  const byId = new Map(contracts.flatMap((item) => { const field = item && identityFieldByContract[item.contractName]; return field ? [[item[field], item]] : []; }));
  (bundle.learnerSkillStates || []).forEach((state) => {
    [state.scaffoldingStateId, state.masteryStateId, state.generalizationStateId].forEach((id) => { const linked = byId.get(id); if (linked && (linked.learnerId !== state.learnerId || linked.skillId !== state.skillId)) issue(errors, ERROR_CODES.INVALID_REFERENCE, "$.learnerSkillStates", `Linked state ${id} has a different learner or skill`); });
  });
  return result(bundle, errors);
}
function assertValidFixtureBundle(bundle) { const checked = validateFixtureBundle(bundle); if (!checked.valid) throw new AdaptiveLearningValidationError(checked.errors); return bundle; }

module.exports = { ERROR_CODES, ERROR_DIFFICULTY_SIGNALS, AdaptiveLearningValidationError, validateLearningGoal, validateLearnerSkillState, validateTeachingStrategyPlan, validateScaffoldingState, validateLearningEvidence, validateMasteryState, validateGeneralizationState, validateContract, assertValidContract, validateFixtureBundle, assertValidFixtureBundle };
