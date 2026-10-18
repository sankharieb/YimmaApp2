"use strict";

const { TEACHING_STRATEGIES, COGNITIVE_COMPLEXITY } = require("../constants");
const { validateLearningGoal, validateLearnerSkillState, validateTeachingStrategyPlan, assertValidContract } = require("../validators");
const { assertValidEvidenceForRepository } = require("../evidence/evidenceValidators");
const { canonicalSha256 } = require("../canonicalSerialization");
const { deepFreeze } = require("../contracts");
const { STRATEGY_RECOMMENDATION_VERSION, STRATEGY_OUTCOMES } = require("./strategyConstants");
const { normalizeDomain, modalitiesFor, validStrategy, uniqueStrategies, collectErrorSignals, preserveAccessibilityConstraints } = require("./strategyRules");

function reject(code, detail = "") { const error = new Error(`${code}${detail ? `:${detail}` : ""}`); error.code = code; throw error; }
function add(values, value) { if (!values.includes(value)) values.push(value); }
function alternativeFor(strategy, domain) {
  const alternatives = { DEMONSTRATION: "MODELING", MODELING: "GUIDED_PRACTICE", GUIDED_PRACTICE: domain.startsWith("ACADEMIC") ? "CONCRETE_EXAMPLE" : "IMITATION", WORKED_EXAMPLE: "GUIDED_PRACTICE", ROLE_PLAY: "SOCIAL_SIMULATION", SCENARIO_REASONING: "ROLE_PLAY", RETRIEVAL_PRACTICE: "GUIDED_PRACTICE", CONCRETE_EXAMPLE: "VISUAL_EXPLANATION" };
  return alternatives[strategy] || "GUIDED_PRACTICE";
}

function recommendTeachingStrategy(input) {
  if (!input?.learningGoal || !input?.learnerSkillState || !input?.derivationReport || !input?.scaffoldingRecommendation || !Array.isArray(input.recentEvidence)) reject("INVALID_STRATEGY_RECOMMENDATION_INPUT");
  if (!validateLearningGoal(input.learningGoal).valid) assertValidContract(input.learningGoal);
  if (!validateLearnerSkillState(input.learnerSkillState).valid) assertValidContract(input.learnerSkillState);
  if (input.priorStrategyPlan && !validateTeachingStrategyPlan(input.priorStrategyPlan).valid) assertValidContract(input.priorStrategyPlan);
  const { learningGoal, learnerSkillState, derivationReport, scaffoldingRecommendation } = input;
  const learnerId = learnerSkillState.learnerId;
  const skillId = learnerSkillState.skillId;
  if (learningGoal.learnerId !== learnerId || derivationReport.learnerId !== learnerId || scaffoldingRecommendation.learnerId !== learnerId) reject("CROSS_LEARNER_STRATEGY_INPUT");
  if (!learningGoal.targetSkillIds.includes(skillId) || derivationReport.skillId !== skillId || scaffoldingRecommendation.skillId !== skillId) reject("CROSS_SKILL_STRATEGY_INPUT");
  if (input.priorStrategyPlan && input.priorStrategyPlan.learningGoalId !== learningGoal.learningGoalId) reject("CROSS_GOAL_STRATEGY_PLAN");
  const evidence = [...input.recentEvidence].sort((a, b) => a.timestamp.localeCompare(b.timestamp) || a.evidenceId.localeCompare(b.evidenceId));
  evidence.forEach((item) => { assertValidEvidenceForRepository(item); if (item.learnerId !== learnerId) reject("CROSS_LEARNER_EVIDENCE", item.evidenceId); if (item.skillId !== skillId) reject("CROSS_SKILL_EVIDENCE", item.evidenceId); });
  if (!COGNITIVE_COMPLEXITY.includes(learnerSkillState.cognitiveComplexityDemonstrated)) reject("INVALID_COGNITIVE_COMPLEXITY");
  if (scaffoldingRecommendation.productionActive !== false || scaffoldingRecommendation.persistencePerformed !== false) reject("ACTIVE_SCAFFOLDING_RECOMMENDATION_FORBIDDEN");
  const priorOutcome = input.priorStrategyOutcome;
  if (priorOutcome && (!validStrategy(priorOutcome.strategy) || !STRATEGY_OUTCOMES.includes(priorOutcome.outcome) || (priorOutcome.observationCount != null && (!Number.isInteger(priorOutcome.observationCount) || priorOutcome.observationCount < 1)))) reject("INVALID_PRIOR_STRATEGY_OUTCOME");

  const complexity = learnerSkillState.cognitiveComplexityDemonstrated;
  const acquisition = learnerSkillState.acquisitionState;
  const domainCategory = normalizeDomain(learningGoal.domain, complexity, input.domainMetadata);
  const prerequisiteStatus = derivationReport.prerequisiteStatus || learnerSkillState.prerequisiteState?.status || "UNKNOWN";
  const errors = collectErrorSignals(derivationReport, evidence);
  const accessibility = preserveAccessibilityConstraints(scaffoldingRecommendation, input.learnerPreferences, input.accessibilityConstraints);
  const reasons = [];
  const rulesApplied = ["PEDAGOGY_PRECEDES_MODALITY", "CANONICAL_STRATEGY_VOCABULARY_ONLY", "NO_AUTOMATIC_PLAN_APPLICATION"];
  const uncertainties = [];
  let status = "RECOMMENDATION_READY";
  let blockedByPrerequisite = false;
  let prerequisiteAction = prerequisiteStatus === "UNSTABLE" ? "CAUTION_AND_STABILIZE" : "NONE";
  let primaryStrategy = null;
  let supportingStrategies = [];
  let assessmentStrategy = null;
  let generalizationStrategy = null;

  if (prerequisiteStatus === "MISSING") {
    status = "TARGET_STRATEGY_BLOCKED_BY_PREREQUISITE";
    blockedByPrerequisite = true;
    prerequisiteAction = "REVIEW_OR_TEACH_PREREQUISITE";
    add(reasons, "PREREQUISITE_MISSING");
    uncertainties.push("No target-skill strategy is recommended until the explicit prerequisite state is reviewed.");
  } else {
    const regression = derivationReport.regressionSignal === "PRESENT" || scaffoldingRecommendation.action === "RESTORE";
    const misconception = errors.includes("CONCEPT_MISUNDERSTANDING") || errors.includes("INCORRECT_RESPONSE") && derivationReport.errorPatternSummary?.length >= 2;
    const sequenceDifficulty = errors.includes("SEQUENCE_ERROR") || errors.includes("SEQUENCE_DIFFICULTY");
    const uncertainty = errors.includes("UNCERTAINTY");
    const noResponse = errors.includes("NO_RESPONSE");
    if (regression) {
      primaryStrategy = domainCategory === "ACADEMIC_ADVANCED" ? "WORKED_EXAMPLE" : "MODELING";
      supportingStrategies = ["ERROR_CORRECTION", "GUIDED_PRACTICE"];
      add(reasons, "PROMPT_SUPPORT_RESTORED"); add(reasons, "ERROR_CORRECTION_NEEDED");
    } else if (misconception) {
      primaryStrategy = "WORKED_EXAMPLE";
      supportingStrategies = ["ERROR_CORRECTION", "GUIDED_PRACTICE"];
      add(reasons, "REPEATED_MISCONCEPTION"); add(reasons, "ERROR_CORRECTION_NEEDED");
    } else if (["UNKNOWN", "INTRODUCED"].includes(acquisition)) {
      if (domainCategory === "DAILY_LIVING") { primaryStrategy = "DEMONSTRATION"; supportingStrategies = ["MODELING", "SEQUENCING", "IMITATION"]; }
      else if (domainCategory === "ACADEMIC_FOUNDATIONAL") { primaryStrategy = "CONCRETE_EXAMPLE"; supportingStrategies = ["VISUAL_EXPLANATION", "GUIDED_PRACTICE"]; }
      else if (domainCategory === "SOCIAL_RELATIONSHIP") { primaryStrategy = "SCENARIO_REASONING"; supportingStrategies = ["MODELING", "CONVERSATION_PRACTICE"]; }
      else { primaryStrategy = "MODELING"; supportingStrategies = ["DEMONSTRATION", "GUIDED_PRACTICE"]; }
      add(reasons, "NEW_SKILL_NEEDS_MODEL");
    } else if (domainCategory === "ACADEMIC_FOUNDATIONAL" && ["ASSOCIATION", "APPLICATION"].includes(complexity) && acquisition !== "INDEPENDENT") {
      primaryStrategy = "CONCRETE_EXAMPLE";
      supportingStrategies = ["VISUAL_EXPLANATION", "GUIDED_PRACTICE"];
      add(reasons, "CONCRETE_SUPPORT_NEEDED");
    } else if (domainCategory === "ACADEMIC_ADVANCED") {
      primaryStrategy = "WORKED_EXAMPLE";
      supportingStrategies = ["GUIDED_PRACTICE", "ERROR_CORRECTION"];
    } else if (domainCategory === "VOCATIONAL") {
      primaryStrategy = acquisition === "INDEPENDENT" ? "ROLE_PLAY" : "MODELING";
      supportingStrategies = acquisition === "INDEPENDENT" ? ["SOCIAL_SIMULATION", "CONVERSATION_PRACTICE"] : ["ROLE_PLAY", "CONVERSATION_PRACTICE"];
    } else if (domainCategory === "SOCIAL_RELATIONSHIP" || complexity === "JUDGMENT") {
      primaryStrategy = "SCENARIO_REASONING";
      supportingStrategies = ["ROLE_PLAY", "CONVERSATION_PRACTICE"];
      add(reasons, "JUDGMENT_PRACTICE_NEEDED");
    } else if (acquisition === "INDEPENDENT" && derivationReport.retentionSignal === "NOT_TESTED") {
      primaryStrategy = "RETRIEVAL_PRACTICE";
      supportingStrategies = ["GUIDED_PRACTICE"];
      add(reasons, "RETENTION_UNTESTED");
    } else if (scaffoldingRecommendation.action === "FADE" || acquisition === "FUNCTIONAL_WITH_SUPPORT") {
      primaryStrategy = "GUIDED_PRACTICE";
      supportingStrategies = complexity === "SEQUENCING" ? ["SEQUENCING", "RETRIEVAL_PRACTICE"] : ["RETRIEVAL_PRACTICE", "CONCRETE_EXAMPLE"];
      add(reasons, "PROMPT_SUPPORT_FADING");
    } else {
      const byComplexity = { RECOGNITION: "VISUAL_EXPLANATION", ASSOCIATION: "CONCRETE_EXAMPLE", IMITATION: "MODELING", SEQUENCING: "SEQUENCING", RECALL: "RETRIEVAL_PRACTICE", APPLICATION: "GUIDED_PRACTICE", REASONING: "WORKED_EXAMPLE", JUDGMENT: "SCENARIO_REASONING", GENERALIZATION: "GENERALIZATION_PROBE" };
      primaryStrategy = byComplexity[complexity];
      supportingStrategies = ["GUIDED_PRACTICE"];
    }
    if (sequenceDifficulty) { supportingStrategies.push("SEQUENCING", "GUIDED_PRACTICE"); add(reasons, "SEQUENCING_DIFFICULTY"); }
    if (uncertainty) { supportingStrategies.push(domainCategory === "SOCIAL_RELATIONSHIP" ? "CONVERSATION_PRACTICE" : "MODELING"); add(reasons, "INCONSISTENT_PERFORMANCE"); }
    if (noResponse) { supportingStrategies.push("MODELING", "GUIDED_PRACTICE"); add(reasons, "NO_RESPONSE_OBSERVED"); uncertainties.push("Observed no-response evidence does not identify its cause."); }
    if (derivationReport.consistency === "CONSISTENT") add(reasons, "CONSISTENT_PERFORMANCE");
    if (derivationReport.consistency === "INCONSISTENT") add(reasons, "INCONSISTENT_PERFORMANCE");
    if (scaffoldingRecommendation.action === "INSUFFICIENT_EVIDENCE") { add(reasons, "EVIDENCE_INSUFFICIENT"); add(reasons, "OBSERVABLE_PERFORMANCE_NEEDED"); assessmentStrategy = "GUIDED_PRACTICE"; }
    if (prerequisiteStatus === "UNSTABLE") { supportingStrategies.unshift("GUIDED_PRACTICE", "CONCRETE_EXAMPLE"); add(reasons, "PREREQUISITE_UNSTABLE"); }

    const generalizationSignal = derivationReport.generalizationSummary?.generalizationEvidenceSignal || "NOT_TESTED";
    if (generalizationSignal === "FAILED_TYPED_TRANSFER") { generalizationStrategy = "GENERALIZATION_PROBE"; supportingStrategies.push("MODELING", "GUIDED_PRACTICE"); add(reasons, "GENERALIZATION_FAILED"); }
    else if (generalizationSignal.startsWith("LIMITED") && ["FUNCTIONAL_WITH_SUPPORT", "INDEPENDENT", "MASTERED_CANDIDATE", "MAINTENANCE"].includes(acquisition)) { generalizationStrategy = "GENERALIZATION_PROBE"; add(reasons, "GENERALIZATION_LIMITED"); }
    if (acquisition === "INDEPENDENT" && derivationReport.retentionSignal === "NOT_TESTED") { primaryStrategy = "RETRIEVAL_PRACTICE"; add(reasons, "RETENTION_UNTESTED"); }
    else if (["EMERGING_RETENTION", "RETAINED"].includes(derivationReport.retentionSignal)) add(reasons, "RETENTION_OBSERVED");

    if (priorOutcome?.outcome === "IMPROVEMENT") { supportingStrategies.unshift(priorOutcome.strategy); add(reasons, "STRATEGY_PRIOR_SUCCESS"); }
    if (priorOutcome?.outcome === "NO_CHANGE" && (priorOutcome.observationCount || 1) >= 2) {
      if (primaryStrategy === priorOutcome.strategy) primaryStrategy = alternativeFor(primaryStrategy, domainCategory);
      supportingStrategies = supportingStrategies.filter((strategy) => strategy !== priorOutcome.strategy);
      add(reasons, "STRATEGY_NO_CHANGE");
    }
    if (priorOutcome?.outcome === "WORSENING") {
      if (primaryStrategy === priorOutcome.strategy) primaryStrategy = alternativeFor(primaryStrategy, domainCategory);
      supportingStrategies = supportingStrategies.filter((strategy) => strategy !== priorOutcome.strategy);
      add(reasons, "STRATEGY_WORSENING");
    }
    if (priorOutcome?.outcome === "INSUFFICIENT_EVIDENCE") {
      add(reasons, "STRATEGY_OUTCOME_INSUFFICIENT");
      uncertainties.push("The supplied prior strategy outcome is explicitly insufficient for an effectiveness conclusion.");
    }
    if (input.priorStrategyPlan && !priorOutcome) uncertainties.push("A prior strategy plan was supplied without explicit strategy-outcome evidence; effectiveness was not inferred.");
    assessmentStrategy ||= ["INDEPENDENT", "MASTERED_CANDIDATE", "MAINTENANCE"].includes(acquisition) ? "RETRIEVAL_PRACTICE" : domainCategory === "SOCIAL_RELATIONSHIP" ? "SCENARIO_REASONING" : "GUIDED_PRACTICE";
  }

  let acceptableExperienceModalities = blockedByPrerequisite ? [] : modalitiesFor(domainCategory);
  const safetyCritical = learningGoal.safetyCritical === true || learningGoal.presentationConstraints?.safetyCritical === true || input.domainMetadata?.safetyCritical === true;
  const explicitReview = learningGoal.requiresHumanReview === true || input.domainMetadata?.requiresHumanReview === true;
  const uncertainSource = (derivationReport.sourceQualitySummary || []).some((item) => item.mappingConfidence !== "EXACT" || item.sourceQualityClass === "ADAPTER_APPROXIMATION");
  let requiresHumanReview = blockedByPrerequisite || safetyCritical || explicitReview || uncertainSource || priorOutcome?.outcome === "WORSENING" || scaffoldingRecommendation.requiresHumanReview === true;
  let humanReviewReason = null;
  if (safetyCritical && !blockedByPrerequisite) {
    primaryStrategy = "MODELING";
    supportingStrategies.unshift("GUIDED_PRACTICE", "DEMONSTRATION");
    assessmentStrategy = "GUIDED_PRACTICE";
    generalizationStrategy = null;
    add(reasons, "SAFETY_CRITICAL_CONSERVATIVE");
    humanReviewReason = "Safety-critical metadata requires review before applying the recommendation.";
  }
  if (explicitReview) humanReviewReason ||= "Explicit goal or domain metadata requires human review.";
  if (priorOutcome?.outcome === "WORSENING") humanReviewReason ||= "Explicit prior strategy outcome reports worsening and requires review before application.";
  if (uncertainSource) { add(reasons, "UNCERTAIN_SOURCE_MAPPING"); humanReviewReason ||= "Evidence includes approximate or uncertain source mapping."; }
  if (requiresHumanReview) add(reasons, "HUMAN_REVIEW_REQUIRED");
  if (accessibility.length) add(reasons, "ACCESSIBILITY_CONSTRAINT_PRESERVED");
  supportingStrategies = uniqueStrategies(supportingStrategies.filter((strategy) => strategy !== primaryStrategy));
  if (!validStrategy(primaryStrategy) || !supportingStrategies.every(validStrategy) || !validStrategy(assessmentStrategy) || !validStrategy(generalizationStrategy)) reject("NON_CANONICAL_STRATEGY_OUTPUT");
  const evidenceIds = evidence.map((item) => item.evidenceId);
  const createdAt = evidence.length ? evidence[evidence.length - 1].timestamp : learningGoal.createdAt;
  const body = { contractName: "TeachingStrategyRecommendation", contractVersion: STRATEGY_RECOMMENDATION_VERSION, status, learnerId, learningGoalId: learningGoal.learningGoalId, skillId, primaryStrategy, supportingStrategies, assessmentStrategy, generalizationStrategy, blockedByPrerequisite, prerequisiteAction, scaffoldingAction: scaffoldingRecommendation.action, cognitiveComplexity: complexity, domainCategory, reasonCodes: reasons, evidenceIds, derivationReportId: derivationReport.derivationReportId, scaffoldingRecommendationId: scaffoldingRecommendation.recommendationId, priorStrategyPlanId: input.priorStrategyPlan?.strategyPlanId || null, acceptableExperienceModalities, accessibilityConstraintsPreserved: accessibility, requiresHumanReview, humanReviewReason, rulesApplied, uncertainties, planChangeCommitted: false, persistencePerformed: false, productionActive: false, createdAt };
  return deepFreeze({ recommendationId: `teaching_strategy_recommendation_${canonicalSha256(body).slice(0, 24)}`, ...body });
}

module.exports = { recommendTeachingStrategy };
