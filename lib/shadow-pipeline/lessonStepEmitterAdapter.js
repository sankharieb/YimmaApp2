"use strict";

function createLessonStepEmitterAdapter(lessonRepository) {
  if (!lessonRepository || typeof lessonRepository.loadLesson !== "function") throw new Error("SHADOW_LESSON_REPOSITORY_REQUIRED");

  function emitLesson(lessonKey) {
    const lesson = lessonRepository.loadLesson(lessonKey);
    return {
      lesson,
      evidence: {
        contractName: "ShadowLessonStepEmissionEvidence",
        schemaVersion: "1.0.0",
        producedBy: "lesson_brain_shadow_contract_adapter",
        sourceProvenance: lesson.sourceProvenance,
        orderedLessonStepIds: lesson.scenes.map((scene) => scene.lessonStep.stepId),
      },
    };
  }

  return { emitLesson };
}

module.exports = { createLessonStepEmitterAdapter };
