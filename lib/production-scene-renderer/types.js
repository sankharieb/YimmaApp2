"use strict";

const PRODUCTION_SCENE_RENDERER_SCHEMA_VERSION = "1.0.0";

const CONTRACT_NAMES = Object.freeze({
  RENDER_REQUEST: "ProductionSceneRenderRequest",
  RENDER_RESULT: "ProductionSceneRenderResult",
  REFERENCE_PACKAGE: "ProductionSceneReferencePackage",
  STUDIO_REFERENCE: "StudioResolvedReference",
  TEACHING_ACTION: "TeachingAction",
  CONTINUITY_STATE: "SceneContinuityState",
});

const REQUEST_PRODUCER = "lesson_production";
const RESOLUTION_STATES = Object.freeze(["DRAFT", "RESOLVED"]);
const ACTION_PHASES = Object.freeze(["ORIENT", "IDENTIFY", "START", "MOVE", "PRACTICE", "REINFORCE"]);
const CAMERA_FRAMINGS = Object.freeze(["CLOSE", "MEDIUM", "MEDIUM_WIDE", "WIDE"]);
const CAMERA_ANGLES = Object.freeze(["EYE_LEVEL", "SLIGHT_HIGH", "SLIGHT_LOW"]);
const CLUTTER_LIMITS = Object.freeze(["MINIMAL", "LOW", "MODERATE"]);
const AGE_BANDS = Object.freeze(["EARLY_CHILDHOOD", "MIDDLE_CHILDHOOD"]);
const REPRESENTATION_STYLES = Object.freeze(["GENERIC_STYLIZED_CHILD"]);
const DOMINANT_HANDS = Object.freeze(["LEFT", "RIGHT", "UNSPECIFIED"]);
const OBJECT_ROLES = Object.freeze(["TEACHING_OBJECT", "CONTEXT_OBJECT", "SAFETY_OBJECT"]);
const DUPLICATE_POLICIES = Object.freeze(["FORBID", "ALLOW"]);
const RENDER_RESULT_STATUSES = Object.freeze([
  "PENDING", "RENDERING", "COMPLETED", "FAILED", "REJECTED_BY_RENDERER", "REJECTED_BY_QUALITY_GATE",
]);
const TERMINAL_RENDER_RESULT_STATUSES = Object.freeze([
  "COMPLETED", "FAILED", "REJECTED_BY_RENDERER", "REJECTED_BY_QUALITY_GATE",
]);
const PARTICIPANT_TYPES = Object.freeze([
  "YIMMA", "LEARNER", "OBJECT", "BODY_REGION", "ENVIRONMENT_FEATURE",
]);
const EFFECTORS = Object.freeze(["LEFT_HAND", "RIGHT_HAND", "BOTH_HANDS", "FOOT", "MOUTH", "BODY"]);
const CONTACT_TYPES = Object.freeze([
  "HOLDS", "TOUCHES", "BRISTLES_CONTACT", "RESTS_ON", "INSERTS_INTO", "WRAPS_AROUND", "POURS_INTO",
]);
const VISIBILITY_REQUIREMENTS = Object.freeze(["CLEAR", "PARTIAL_ALLOWED", "INFERRED_ALLOWED"]);
const PRODUCTION_QUALITY_REQUIREMENTS = Object.freeze({
  targetQualityTier: "PRODUCTION",
  realismStyle: "INTEGRATED_STYLIZED_EDUCATIONAL_ILLUSTRATION",
  integratedSceneRequired: true,
  noPosterLayout: true,
  noFlashcardLayout: true,
  noFloatingObjects: true,
  noDisconnectedBodyParts: true,
  noDuplicateTeachingObjects: true,
  noTextInImageUnlessRequested: true,
  identityFidelityRequired: true,
  actionClarityRequired: true,
  completeLearnerAnatomyRequired: true,
  humanReviewRequired: true,
});
const PROVIDER_CONTAMINATION_FIELDS = Object.freeze([
  "provider", "providerid", "providerprofileid", "model", "modelname", "prompt", "rawprompt", "apikey",
  "endpoint", "url", "credentials", "requestpayload", "providerpayload",
]);

module.exports = {
  PRODUCTION_SCENE_RENDERER_SCHEMA_VERSION,
  CONTRACT_NAMES,
  REQUEST_PRODUCER,
  RESOLUTION_STATES,
  ACTION_PHASES,
  CAMERA_FRAMINGS,
  CAMERA_ANGLES,
  CLUTTER_LIMITS,
  AGE_BANDS,
  REPRESENTATION_STYLES,
  DOMINANT_HANDS,
  OBJECT_ROLES,
  DUPLICATE_POLICIES,
  RENDER_RESULT_STATUSES,
  TERMINAL_RENDER_RESULT_STATUSES,
  PARTICIPANT_TYPES,
  EFFECTORS,
  CONTACT_TYPES,
  VISIBILITY_REQUIREMENTS,
  PRODUCTION_QUALITY_REQUIREMENTS,
  PROVIDER_CONTAMINATION_FIELDS,
};
