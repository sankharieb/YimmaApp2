"use strict";

const { LESSON_SEQUENCE_STATUS } = require("./lessonProductionTypes");

function buildLessonSequenceManifest({ lessonVisualSequence }) {
  const allGenerated = lessonVisualSequence.sceneAssets.every((entry) => entry.status === "generated");
  return {
    lessonPackageId: lessonVisualSequence.lessonPackageId,
    lessonProductionId: lessonVisualSequence.lessonProductionId,
    sceneCount: lessonVisualSequence.sceneCount,
    status: allGenerated ? LESSON_SEQUENCE_STATUS.COMPLETE : LESSON_SEQUENCE_STATUS.PARTIAL,
    sceneOrder: lessonVisualSequence.sceneAssets.map((entry) => ({
      sceneAssetId: entry.sceneAssetId,
      sceneId: entry.sceneId,
      sceneIndex: entry.sceneIndex,
      title: entry.title,
      purpose: entry.purpose,
    })),
    continuityDigest: {
      characterAssetVersion: lessonVisualSequence.continuityContext.characterAssetVersion,
      environmentLayoutVersion: lessonVisualSequence.continuityContext.environmentLayoutVersion,
      hairbrushAssetId: lessonVisualSequence.continuityContext.hairbrushAssetId,
      visualStyle: lessonVisualSequence.continuityContext.visualStyle,
    },
    createdAt: lessonVisualSequence.createdAt,
  };
}

module.exports = {
  buildLessonSequenceManifest,
};
