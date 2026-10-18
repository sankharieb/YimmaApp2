"use strict";

const { deepFreeze } = require("../contracts");

const rows = [
  ["lessonIntentId", null, "MUST_REMAIN_UPSTREAM", "Intent identity is not a LessonBlueprint identity."],
  ["contractName", null, "MUST_REMAIN_UPSTREAM", "The bridge contract identity remains upstream of LessonBlueprint."],
  ["contractVersion", "contractVersion", "ADAPTER_REQUIRED", "Contracts version independently."],
  ["learnerId", "childId", "ADAPTER_REQUIRED", "Identity naming must be translated without inventing a learner."],
  ["learningGoalId", null, "NO_EXISTING_EQUIVALENT", "Current LessonBlueprint has no LearningGoal reference."],
  ["targetSkillId", "targetSkillId/objective.skillId", "DIRECTLY_COMPATIBLE", "Canonical lesson target."],
  ["originalTargetSkillId", "prerequisiteStatus.targetSkillId", "ADAPTER_REQUIRED", "Required when remediation temporarily changes the target."],
  ["sourceAdaptiveLearningPlanId", null, "MUST_REMAIN_UPSTREAM", "Full adaptive-plan lineage stays upstream."],
  ["lessonPurpose", "objective.todaysGoal/lessonStructure", "ADAPTER_REQUIRED", "Purpose must inform construction without becoming scenes."],
  ["targetOutcome", "objective.todaysGoal", "DIRECTLY_COMPATIBLE", "Semantic objective text."],
  ["instructionalFunctions", "instructionalStrategy/lessonStructure", "ADAPTER_REQUIRED", "Current blueprint has strategies but no instructional-function field."],
  ["primaryStrategy", "teachingStrategy.primaryStrategyId", "ADAPTER_REQUIRED", "Adaptive vocabulary must resolve to Knowledge Graph strategy IDs."],
  ["supportingStrategies", "teachingStrategy.secondaryStrategyIds", "ADAPTER_REQUIRED", "Adaptive vocabulary must resolve to Knowledge Graph strategy IDs."],
  ["assessmentStrategy", "assessmentPlan.assessmentMethodIds", "ADAPTER_REQUIRED", "Strategy is not the same as an assessment method ID."],
  ["generalizationStrategy", null, "NO_EXISTING_EQUIVALENT", "Current blueprint has no typed generalization strategy field."],
  ["trialScaffoldingLevel", "adaptationRules", "NO_EXISTING_EQUIVALENT", "Current blueprint cannot distinguish trial support from committed state."],
  ["accessibilityConstraints", null, "NO_EXISTING_EQUIVALENT", "Current blueprint lacks a first-class preserved-accessibility field."],
  ["presentationConstraints", null, "NO_EXISTING_EQUIVALENT", "Current blueprint lacks audience-maturity constraints."],
  ["practiceIntent", "lessonStructure.practiceOpportunities", "ADAPTER_REQUIRED", "Intent must be converted without generating scenes at this boundary."],
  ["assessmentIntent", "assessmentPlan/completionCriteria", "ADAPTER_REQUIRED", "Canonical evidence requirements need translation."],
  ["generalizationIntent", null, "NO_EXISTING_EQUIVALENT", "Typed one-variable transfer has no current destination."],
  ["reinforcementIntent", "reinforcementPlan", "ADAPTER_REQUIRED", "Semantic reinforcement intent needs Lesson Brain shaping."],
  ["evidenceToCollect", "assessmentPlan.evidenceTypes/successCriteria", "ADAPTER_REQUIRED", "Evidence contract vocabularies differ."],
  ["difficultySignalsToObserve", "adaptationRules", "ADAPTER_REQUIRED", "Signals must map to supported trigger types without diagnosis."],
  ["acceptableExperienceModalities", null, "NO_EXISTING_EQUIVALENT", "Current LessonBlueprint does not preserve allowed modality constraints."],
  ["prerequisiteMode", "prerequisiteStatus/objective", "ADAPTER_REQUIRED", "Selected remediation target must not be reselected by Lesson Brain."],
  ["blockingConditions", "reviewRecommendation", "ADAPTER_REQUIRED", "Structured blockers exceed the existing boolean review recommendation."],
  ["requiresHumanReview", "reviewRecommendation.recommended", "DIRECTLY_COMPATIBLE", "Review gate maps directly."],
  ["reviewReasons", "reviewRecommendation.reason", "ADAPTER_REQUIRED", "Multiple structured reasons cannot be flattened without an adapter."],
  ["uncertainties", null, "MUST_REMAIN_UPSTREAM", "Full uncertainty reasoning remains owned by adaptive learning."],
  ["lessonExecutionAllowed", null, "MUST_REMAIN_UPSTREAM", "Execution gate must be enforced before Lesson Brain is invoked."],
  ["compatibilityMetadata", null, "MUST_REMAIN_UPSTREAM", "Compatibility audit is bridge metadata."],
  ["createdAt", "generatedAt/producedAt", "ADAPTER_REQUIRED", "Intent time is provenance, not blueprint generation time."],
  ["productionActive", null, "MUST_REMAIN_UPSTREAM", "Inactive boundary state."],
  ["missionCreated", null, "MUST_REMAIN_UPSTREAM", "No production command belongs in LessonBlueprint."],
  ["lessonBlueprintCreated", null, "MUST_REMAIN_UPSTREAM", "No production command belongs in LessonBlueprint."],
  ["sceneGenerationPerformed", null, "MUST_REMAIN_UPSTREAM", "Rendering state is forbidden here."],
  ["providerCallPerformed", null, "MUST_REMAIN_UPSTREAM", "Provider state is forbidden here."],
  ["persistencePerformed", null, "MUST_REMAIN_UPSTREAM", "Persistence state is forbidden here."],
];

const LESSON_BLUEPRINT_COMPATIBILITY_MAPPING = deepFreeze(rows.map(([intentField, lessonBlueprintField, classification, rationale]) => ({ intentField, lessonBlueprintField, classification, rationale })));
function getLessonBlueprintCompatibilityMapping() { return LESSON_BLUEPRINT_COMPATIBILITY_MAPPING; }

module.exports = { LESSON_BLUEPRINT_COMPATIBILITY_MAPPING, getLessonBlueprintCompatibilityMapping };
