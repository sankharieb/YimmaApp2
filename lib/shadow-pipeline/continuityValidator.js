"use strict";

const { stableStringify } = require("../motion-brain/motionPlanGenerator");

function allSame(values) {
  return values.length > 0 && values.every((value) => stableStringify(value) === stableStringify(values[0]));
}

function validateLessonContinuity(lesson, scenes) {
  const errors = [];
  if (!scenes.length || scenes.some((scene, index) => scene.sceneIndex !== index + 1)) errors.push("LESSON_SCENE_ORDER_DRIFT");
  const fingerprints = scenes.map((scene) => scene.characterLayer?.canonicalFingerprint);
  const yimmaContinuityIds = scenes.map((scene) => scene.characterLayer?.continuityId);
  if (!allSame(fingerprints)) errors.push("YIMMA_CANONICAL_FINGERPRINT_DRIFT");
  if (!allSame(yimmaContinuityIds)) errors.push("YIMMA_CONTINUITY_ID_DRIFT");

  for (const [label, field] of [["LEARNER", "learner"], ["ENVIRONMENT", "environment"], ["OBJECT", "primaryObject"]]) {
    if (!allSame(scenes.map((scene) => scene.continuity[field]))) errors.push(`${label}_CONTINUITY_DRIFT`);
  }
  const stages = scenes.map((scene) => scene.progressionStage);
  if (new Set(stages).size !== stages.length) errors.push("TEACHING_PROGRESSION_DUPLICATE_STAGE");

  let contactContinuity = { applicable: false, valid: true, fromSceneId: null, toSceneId: null };
  const requirement = lesson.continuityRequirement;
  if (requirement?.type === "MAINTAIN_CONTACT_BETWEEN_SCENES") {
    const from = scenes.find((scene) => scene.sceneIndex === requirement.fromSceneIndex);
    const to = scenes.find((scene) => scene.sceneIndex === requirement.toSceneIndex);
    const fromContact = from?.motionPlan?.contactEvents?.some((event) => event.eventType === "MAINTAIN" && event.spatialIntent.includes(requirement.contactTarget));
    const toContact = to?.motionPlan?.contactEvents?.some((event) => event.eventType === "START" && event.spatialIntent === requirement.contactTarget);
    const stateBridge = from?.lessonStep?.targetState?.contact === "established" && to?.lessonStep?.startState?.contact === "established";
    contactContinuity = { applicable: true, valid: Boolean(fromContact && toContact && stateBridge), fromSceneId: from?.sceneId || null, toSceneId: to?.sceneId || null };
    if (!contactContinuity.valid) errors.push("REQUIRED_CONTACT_CONTINUITY_BROKEN");
  }

  return {
    valid: errors.length === 0,
    status: errors.length === 0 ? "READY" : "BLOCKED",
    errors,
    yimma: { valid: allSame(fingerprints) && allSame(yimmaContinuityIds), canonicalFingerprint: fingerprints[0] || null, continuityId: yimmaContinuityIds[0] || null },
    learner: { valid: allSame(scenes.map((scene) => scene.continuity.learner)), ...lesson.continuityProfile.learner },
    object: { valid: allSame(scenes.map((scene) => scene.continuity.primaryObject)), ...lesson.continuityProfile.primaryObject },
    environment: { valid: allSame(scenes.map((scene) => scene.continuity.environment)), ...lesson.continuityProfile.environment },
    contactContinuity,
    progression: stages,
  };
}

module.exports = { allSame, validateLessonContinuity };
