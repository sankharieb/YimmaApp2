"use strict";

const {
  LESSON_COMPOSER_CONTRACT_TYPE,
  LESSON_COMPOSER_CONTRACT_VERSION,
  LESSON_COMPOSER_SUPPORTED_SKILLS,
  FORBIDDEN_PROVIDER_TERMS,
  FORBIDDEN_VISUAL_TERMS,
  FORBIDDEN_RAW_FIELDS,
} = require("./lessonComposerTypes");

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function assertNonEmptyString(value, label) {
  assert(typeof value === "string" && value.trim().length > 0, `${label} must be a non-empty string`);
}

function assertArray(value, label) {
  assert(Array.isArray(value), `${label} must be an array`);
}

function normalizeLessonComposerInput(input, knowledgeGraphService) {
  assert(input && typeof input === "object", "Lesson Composer input must be an object");
  assertNonEmptyString(input.childId, "lessonComposerInput.childId");
  assertNonEmptyString(input.skillId || input.targetSkillId, "lessonComposerInput.skillId");
  const rawSkillId = input.skillId || input.targetSkillId;
  const canonicalSkillId = knowledgeGraphService.resolveCanonicalId(rawSkillId);
  assert(canonicalSkillId, `Unknown canonical skill ID: ${rawSkillId}`);
  assert(
    LESSON_COMPOSER_SUPPORTED_SKILLS.includes(canonicalSkillId),
    `Lesson Composer does not support skill: ${canonicalSkillId}`
  );

  return {
    childId: input.childId.trim(),
    skillId: canonicalSkillId,
    caregiverContext: clone(input.caregiverContext || {}),
    sessionConstraints: clone(input.sessionConstraints || {}),
    runtimeContext: clone(input.runtimeContext || {}),
    developmentSnapshot: input.developmentSnapshot ? clone(input.developmentSnapshot) : null,
    growthPlan: input.growthPlan ? clone(input.growthPlan) : null,
    options: clone(input.options || {}),
  };
}

function scanForForbiddenFields(value, pathName = "lessonPackage", findings = []) {
  if (Array.isArray(value)) {
    value.forEach((entry, index) => scanForForbiddenFields(entry, `${pathName}[${index}]`, findings));
    return findings;
  }
  if (!value || typeof value !== "object") {
    if (typeof value === "string") {
      const lower = value.toLowerCase();
      for (const term of FORBIDDEN_PROVIDER_TERMS) {
        if (lower.includes(term)) {
          findings.push(`${pathName} contains forbidden provider term: ${term}`);
        }
      }
    }
    return findings;
  }

  for (const [key, child] of Object.entries(value)) {
    if (FORBIDDEN_RAW_FIELDS.some((entry) => entry.toLowerCase() === key.toLowerCase())) {
      findings.push(`${pathName}.${key} uses a forbidden raw prompt/provider field`);
    }
    scanForForbiddenFields(child, `${pathName}.${key}`, findings);
  }

  return findings;
}

function validateSceneBlueprint(sceneBlueprint, index) {
  const label = `lessonPackage.sceneBlueprints[${index}]`;
  assertNonEmptyString(sceneBlueprint.sceneId, `${label}.sceneId`);
  assert(Number.isInteger(sceneBlueprint.sceneIndex) && sceneBlueprint.sceneIndex >= 1, `${label}.sceneIndex must be >= 1`);
  assertNonEmptyString(sceneBlueprint.title, `${label}.title`);
  assertNonEmptyString(sceneBlueprint.purpose, `${label}.purpose`);
  assertNonEmptyString(sceneBlueprint.educationalObjective, `${label}.educationalObjective`);
  assert(Number.isFinite(sceneBlueprint.estimatedDurationSeconds), `${label}.estimatedDurationSeconds must be numeric`);
  assert(sceneBlueprint.estimatedDurationSeconds > 0, `${label}.estimatedDurationSeconds must be > 0`);
  assert(sceneBlueprint.environment && typeof sceneBlueprint.environment === "object", `${label}.environment is required`);
  assertArray(sceneBlueprint.characters, `${label}.characters`);
  assert(sceneBlueprint.characters.length >= 1, `${label}.characters must include Yimma`);
  assert(sceneBlueprint.characterBlocking && typeof sceneBlueprint.characterBlocking === "object", `${label}.characterBlocking is required`);
  assert(sceneBlueprint.teachingAction && typeof sceneBlueprint.teachingAction === "object", `${label}.teachingAction is required`);
  assert(sceneBlueprint.learnerAction && typeof sceneBlueprint.learnerAction === "object", `${label}.learnerAction is required`);
  assert(sceneBlueprint.cameraPlan && typeof sceneBlueprint.cameraPlan === "object", `${label}.cameraPlan is required`);
  assert(sceneBlueprint.composition && typeof sceneBlueprint.composition === "object", `${label}.composition is required`);
  assertNonEmptyString(sceneBlueprint.attentionTarget, `${label}.attentionTarget`);
  assertNonEmptyString(sceneBlueprint.emotionalTone, `${label}.emotionalTone`);
  assertArray(sceneBlueprint.sensoryConstraints, `${label}.sensoryConstraints`);
  assert(sceneBlueprint.sensoryConstraints.length > 0, `${label}.sensoryConstraints must not be empty`);
  assertNonEmptyString(sceneBlueprint.spokenIntent, `${label}.spokenIntent`);
  assertNonEmptyString(sceneBlueprint.soundIntent, `${label}.soundIntent`);
  assertNonEmptyString(sceneBlueprint.transitionIn, `${label}.transitionIn`);
  assertNonEmptyString(sceneBlueprint.transitionOut, `${label}.transitionOut`);
  assert(sceneBlueprint.reinforcement && typeof sceneBlueprint.reinforcement === "object", `${label}.reinforcement is required`);
  assert(sceneBlueprint.assessmentMoment && typeof sceneBlueprint.assessmentMoment === "object", `${label}.assessmentMoment is required`);
  assertArray(sceneBlueprint.successCriteria, `${label}.successCriteria`);
  assert(sceneBlueprint.successCriteria.length > 0, `${label}.successCriteria must not be empty`);
  assert(sceneBlueprint.fallbackBehavior && typeof sceneBlueprint.fallbackBehavior === "object", `${label}.fallbackBehavior is required`);
  assertArray(sceneBlueprint.productionNotes, `${label}.productionNotes`);
  const sceneText = JSON.stringify({
    title: sceneBlueprint.title,
    purpose: sceneBlueprint.purpose,
    educationalObjective: sceneBlueprint.educationalObjective,
    productionNotes: sceneBlueprint.productionNotes,
  }).toLowerCase();

  for (const term of FORBIDDEN_VISUAL_TERMS) {
    if (sceneText.includes(term)) {
      throw new Error(`${label} contains forbidden visual term: ${term}`);
    }
  }

  const yimmaCharacter = sceneBlueprint.characters.find((entry) => entry.characterId === "yimma");
  assert(yimmaCharacter, `${label} must include canonical Yimma character`);
  assert(yimmaCharacter.identityLockRequired === true, `${label} must require identity lock for Yimma`);
}

function validateLessonPackage(lessonPackage) {
  assert(lessonPackage && typeof lessonPackage === "object", "lessonPackage is required");
  assert(
    lessonPackage.contractType === LESSON_COMPOSER_CONTRACT_TYPE,
    `lessonPackage.contractType must be ${LESSON_COMPOSER_CONTRACT_TYPE}`
  );
  assert(
    lessonPackage.contractVersion === LESSON_COMPOSER_CONTRACT_VERSION,
    `lessonPackage.contractVersion must be ${LESSON_COMPOSER_CONTRACT_VERSION}`
  );
  assertNonEmptyString(lessonPackage.lessonPackageId, "lessonPackage.lessonPackageId");
  assertNonEmptyString(lessonPackage.childId, "lessonPackage.childId");
  assertNonEmptyString(lessonPackage.skillId, "lessonPackage.skillId");
  assert(lessonPackage.skillId === "brush_hair", "lessonPackage.skillId must be brush_hair");
  assertNonEmptyString(lessonPackage.lessonTitle, "lessonPackage.lessonTitle");
  assert(lessonPackage.lessonGoal && typeof lessonPackage.lessonGoal === "object", "lessonPackage.lessonGoal is required");
  assert(lessonPackage.learningOutcome && typeof lessonPackage.learningOutcome === "object", "lessonPackage.learningOutcome is required");
  assertNonEmptyString(lessonPackage.difficultyLevel, "lessonPackage.difficultyLevel");
  assert(Number.isFinite(lessonPackage.estimatedDurationSeconds), "lessonPackage.estimatedDurationSeconds must be numeric");
  assert(Number.isInteger(lessonPackage.sceneCount), "lessonPackage.sceneCount must be an integer");
  assert(lessonPackage.sceneCount >= 6, "lessonPackage.sceneCount must be at least 6");
  assertNonEmptyString(lessonPackage.teachingMethod, "lessonPackage.teachingMethod");
  assert(lessonPackage.learnerProfileSummary && typeof lessonPackage.learnerProfileSummary === "object", "lessonPackage.learnerProfileSummary is required");
  assertArray(lessonPackage.sensoryAdaptations, "lessonPackage.sensoryAdaptations");
  assertArray(lessonPackage.sceneBlueprints, "lessonPackage.sceneBlueprints");
  assert(lessonPackage.sceneBlueprints.length >= 6, "lessonPackage.sceneBlueprints must include at least six scenes");
  lessonPackage.sceneBlueprints.forEach(validateSceneBlueprint);
  assertArray(lessonPackage.reinforcementSequence, "lessonPackage.reinforcementSequence");
  assert(lessonPackage.reinforcementSequence.length > 0, "lessonPackage.reinforcementSequence must not be empty");
  assertArray(lessonPackage.assessmentSequence, "lessonPackage.assessmentSequence");
  assert(lessonPackage.assessmentSequence.length > 0, "lessonPackage.assessmentSequence must not be empty");
  assert(
    lessonPackage.productionRequirements && typeof lessonPackage.productionRequirements === "object",
    "lessonPackage.productionRequirements is required"
  );
  assert(lessonPackage.explanation && typeof lessonPackage.explanation === "object", "lessonPackage.explanation is required");
  assertNonEmptyString(lessonPackage.createdAt, "lessonPackage.createdAt");

  const loweredPackage = JSON.stringify(lessonPackage).toLowerCase();
  assert(loweredPackage.includes("brush moves down"), "lessonPackage must include downward brushing motion");
  assert(loweredPackage.includes("child practice"), "lessonPackage must include child practice");
  assert(loweredPackage.includes("reinforcement"), "lessonPackage must include reinforcement");
  assert(loweredPackage.includes("identitylockrequired"), "lessonPackage must include identity lock requirement");

  const hasChildPracticeScene = lessonPackage.sceneBlueprints.some((scene) =>
    `${scene.title} ${scene.purpose} ${scene.educationalObjective}`.toLowerCase().includes("practice")
  );
  assert(hasChildPracticeScene, "lessonPackage must include a child practice scene");

  const hasReinforcementScene = lessonPackage.sceneBlueprints.some((scene) =>
    `${scene.title} ${scene.purpose}`.toLowerCase().includes("reinforcement") ||
    `${scene.title} ${scene.purpose}`.toLowerCase().includes("review")
  );
  assert(hasReinforcementScene, "lessonPackage must include a reinforcement/review scene");

  const forbiddenFindings = scanForForbiddenFields(lessonPackage);
  assert(forbiddenFindings.length === 0, forbiddenFindings[0]);

  return clone(lessonPackage);
}

module.exports = {
  clone,
  assert,
  assertNonEmptyString,
  assertArray,
  normalizeLessonComposerInput,
  validateLessonPackage,
};
