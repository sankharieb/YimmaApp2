"use strict";

const CAPABILITY_IMPLEMENTATION_STATUS = Object.freeze({
  IMPLEMENTED: "IMPLEMENTED_TODAY",
  POSSIBLE: "ARCHITECTURALLY_POSSIBLE_NOT_IMPLEMENTED",
  UNSUPPORTED: "UNSUPPORTED",
  PROFILE_ONLY: "PROFILE_ONLY_NO_EXECUTABLE_ADAPTER",
});

function auditCurrentProviderSystem() {
  const S = CAPABILITY_IMPLEMENTATION_STATUS;
  return {
    auditedAt: "2026-08-08",
    productionIntegratedSceneAdapter: {
      integratedSceneGeneration: S.IMPLEMENTED,
      subjectSpecificEdit: S.POSSIBLE,
      maskedImageEdit: S.POSSIBLE,
      regionEdit: S.POSSIBLE,
      referenceStrengthControl: S.UNSUPPORTED,
      strongCharacterConsistency: S.UNSUPPORTED,
      imageToVideo: S.UNSUPPORTED,
      firstFrameConditioning: S.UNSUPPORTED,
      lastFrameConditioning: S.UNSUPPORTED,
      motionControl: S.UNSUPPORTED,
    },
    generalImageAdapter: {
      integratedSceneGeneration: S.IMPLEMENTED,
      subjectSpecificEdit: S.UNSUPPORTED,
      maskedImageEdit: S.UNSUPPORTED,
      referenceStrengthControl: S.UNSUPPORTED,
      imageToVideo: S.UNSUPPORTED,
      motionControl: S.UNSUPPORTED,
    },
    localMockAdapter: { contractValidationOnly: S.IMPLEMENTED, realMediaGeneration: S.UNSUPPORTED },
    animationProfile: { status: S.PROFILE_ONLY },
    videoProfile: { status: S.PROFILE_ONLY },
  };
}

module.exports = { CAPABILITY_IMPLEMENTATION_STATUS, auditCurrentProviderSystem };
