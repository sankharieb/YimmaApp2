"use strict";

const {
  validateStudioResolvedReference,
  validateProductionSceneReferencePackage,
} = require("../../lib/production-scene-renderer");
const { clone, buildReference, buildReferencePackage } = require("./fixtures");
const { assertValid, assertInvalid } = require("./testAssertions");

function runReferenceValidationTests() {
  assertValid(validateStudioResolvedReference(buildReference()), "valid production reference");

  const absolute = buildReference({ repositoryRelativePath: "/Users/private/pose.png" });
  assertInvalid(validateStudioResolvedReference(absolute), "ASSET_PATH_NOT_REPOSITORY_RELATIVE", "absolute Studio path");

  const ineligibleTracked = buildReference({ productionEligible: false });
  assertValid(validateStudioResolvedReference(ineligibleTracked), "ineligible status is a valid normalized Studio fact");

  assertValid(validateProductionSceneReferencePackage(buildReferencePackage()), "valid reference package");

  const missingEnvironment = buildReferencePackage();
  missingEnvironment.environment = null;
  missingEnvironment.allRequiredReferencesResolved = false;
  missingEnvironment.allRequiredReferencesProductionEligible = false;
  assertInvalid(validateProductionSceneReferencePackage(missingEnvironment), "REQUIRED_REFERENCE_MISSING", "missing environment");

  const nonProductionPose = buildReferencePackage();
  nonProductionPose.yimma.pose.productionEligible = false;
  nonProductionPose.allRequiredReferencesProductionEligible = false;
  assertInvalid(validateProductionSceneReferencePackage(nonProductionPose), "REFERENCE_NOT_PRODUCTION_ELIGIBLE", "non-production pose");

  const unusableObject = buildReferencePackage();
  unusableObject.objects[0].technicallyUsable = false;
  unusableObject.objects[0].productionEligible = false;
  unusableObject.allRequiredReferencesProductionEligible = false;
  assertInvalid(validateProductionSceneReferencePackage(unusableObject), "REFERENCE_NOT_TECHNICALLY_USABLE", "technically unusable object");

  const unresolved = buildReferencePackage();
  unresolved.learner.poseReferences = [];
  unresolved.allRequiredReferencesResolved = false;
  unresolved.allRequiredReferencesProductionEligible = false;
  assertInvalid(validateProductionSceneReferencePackage(unresolved), "UNRESOLVED_REQUIRED_REFERENCE", "unresolved required reference");

  const missingHash = buildReferencePackage();
  missingHash.yimma.pose.sha256 = "";
  missingHash.allRequiredReferencesProductionEligible = false;
  assertInvalid(validateProductionSceneReferencePackage(missingHash), "INVALID_SHA256", "missing reference hash");

  const falseSummary = buildReferencePackage();
  falseSummary.allRequiredReferencesProductionEligible = false;
  assertInvalid(validateProductionSceneReferencePackage(falseSummary), "UNTRUTHFUL_ELIGIBILITY_SUMMARY", "false eligibility summary");

  const invalidChildWithTrueSummary = clone(buildReferencePackage());
  invalidChildWithTrueSummary.learner.canonicalReferences[0].productionEligible = false;
  assertInvalid(validateProductionSceneReferencePackage(invalidChildWithTrueSummary), "UNTRUTHFUL_ELIGIBILITY_SUMMARY", "true summary with invalid child reference");
}

module.exports = { runReferenceValidationTests };
