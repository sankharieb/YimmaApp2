"use strict";

const { CONTRACT_NAMES, PRODUCTION_SCENE_RENDERER_SCHEMA_VERSION } = require("./types");
const {
  createCollector,
  isPlainObject,
  isRepositoryRelativePath,
  isSha256,
  requireArray,
  requireBoolean,
  requireIsoTimestamp,
  requireObject,
  requirePositiveInteger,
  requireString,
  requireStringArray,
} = require("./validationUtils");

function appendErrors(collector, result, prefix) {
  result.errors.forEach((error) => {
    const suffix = error.path.startsWith("reference") ? error.path.slice("reference".length) : `.${error.path}`;
    collector.add(`${prefix}${suffix}`, error.code, error.message.replace(/^reference/, prefix));
  });
}

function validateStudioResolvedReference(reference) {
  const collector = createCollector();
  if (!requireObject(collector, reference, "reference")) return collector.result();
  collector.require(
    reference.contractName === CONTRACT_NAMES.STUDIO_REFERENCE,
    "reference.contractName",
    "INVALID_CONTRACT_NAME",
    `reference.contractName must be ${CONTRACT_NAMES.STUDIO_REFERENCE}`
  );
  collector.require(
    reference.schemaVersion === PRODUCTION_SCENE_RENDERER_SCHEMA_VERSION,
    "reference.schemaVersion",
    "INVALID_SCHEMA_VERSION",
    `reference.schemaVersion must be ${PRODUCTION_SCENE_RENDERER_SCHEMA_VERSION}`
  );
  collector.require(
    reference.producer === "yimma_studio",
    "reference.producer",
    "INVALID_REFERENCE_PROVENANCE",
    "reference.producer must be yimma_studio"
  );
  for (const field of [
    "assetId",
    "category",
    "semanticName",
    "semanticMeaning",
    "detectedMimeType",
    "detectedFormat",
    "repositoryRelativePath",
    "referenceRole",
  ]) {
    requireString(collector, reference[field], `reference.${field}`);
  }
  requirePositiveInteger(collector, reference.version, "reference.version");
  requirePositiveInteger(collector, reference.width, "reference.width");
  requirePositiveInteger(collector, reference.height, "reference.height");
  for (const field of [
    "hasAlpha",
    "hasTransparentPixels",
    "editoriallyApproved",
    "technicallyUsable",
    "productionEligible",
    "preferred",
    "canonical",
  ]) {
    requireBoolean(collector, reference[field], `reference.${field}`);
  }
  collector.require(
    isRepositoryRelativePath(reference.repositoryRelativePath),
    "reference.repositoryRelativePath",
    "ASSET_PATH_NOT_REPOSITORY_RELATIVE",
    "reference.repositoryRelativePath must be a repository-relative path"
  );
  collector.require(isSha256(reference.sha256), "reference.sha256", "INVALID_SHA256", "reference.sha256 must be a 64-character hex digest");
  requireStringArray(collector, reference.tags, "reference.tags");
  requireStringArray(collector, reference.usage, "reference.usage");
  return collector.result();
}

function collectReference(reference, path, required, entries, collector) {
  if (reference === null || reference === undefined) {
    if (required) collector.add(path, "REQUIRED_REFERENCE_MISSING", `${path} is required`);
    return;
  }
  if (!isPlainObject(reference)) {
    collector.add(path, "INVALID_REFERENCE", `${path} must be a StudioResolvedReference`);
    return;
  }
  entries.push({ reference, path, required });
  appendErrors(collector, validateStudioResolvedReference(reference), path);
}

function collectReferenceArray(value, path, requiredNonEmpty, entries, collector) {
  if (!requireArray(collector, value, path)) return;
  if (requiredNonEmpty) {
    collector.require(value.length > 0, path, "REQUIRED_REFERENCE_ARRAY_EMPTY", `${path} must contain at least one reference`);
  }
  value.forEach((reference, index) => collectReference(reference, `${path}[${index}]`, true, entries, collector));
}

function validateProductionSceneReferencePackage(referencePackage) {
  const collector = createCollector();
  if (!requireObject(collector, referencePackage, "referencePackage")) return collector.result();
  collector.require(
    referencePackage.contractName === CONTRACT_NAMES.REFERENCE_PACKAGE,
    "referencePackage.contractName",
    "INVALID_CONTRACT_NAME",
    `referencePackage.contractName must be ${CONTRACT_NAMES.REFERENCE_PACKAGE}`
  );
  collector.require(
    referencePackage.schemaVersion === PRODUCTION_SCENE_RENDERER_SCHEMA_VERSION,
    "referencePackage.schemaVersion",
    "INVALID_SCHEMA_VERSION",
    `referencePackage.schemaVersion must be ${PRODUCTION_SCENE_RENDERER_SCHEMA_VERSION}`
  );
  for (const field of ["referencePackageId", "sceneRenderRequestId", "registryVersion"]) {
    requireString(collector, referencePackage[field], `referencePackage.${field}`);
  }
  requireIsoTimestamp(collector, referencePackage.registryGeneratedAt, "referencePackage.registryGeneratedAt");
  requireIsoTimestamp(collector, referencePackage.resolvedAt, "referencePackage.resolvedAt");
  requireBoolean(collector, referencePackage.allRequiredReferencesResolved, "referencePackage.allRequiredReferencesResolved");
  requireBoolean(
    collector,
    referencePackage.allRequiredReferencesProductionEligible,
    "referencePackage.allRequiredReferencesProductionEligible"
  );
  collector.require(
    isSha256(referencePackage.packageSha256),
    "referencePackage.packageSha256",
    "INVALID_SHA256",
    "referencePackage.packageSha256 must be a 64-character hex digest"
  );
  requireArray(collector, referencePackage.resolutionDiagnostics, "referencePackage.resolutionDiagnostics");

  const entries = [];
  collectReference(referencePackage.environment, "referencePackage.environment", true, entries, collector);
  if (requireObject(collector, referencePackage.yimma, "referencePackage.yimma")) {
    collectReference(referencePackage.yimma.canonicalIdentity, "referencePackage.yimma.canonicalIdentity", true, entries, collector);
    collectReference(referencePackage.yimma.pose, "referencePackage.yimma.pose", true, entries, collector);
    collectReference(referencePackage.yimma.expression, "referencePackage.yimma.expression", false, entries, collector);
    collectReferenceArray(
      referencePackage.yimma.canonicalReferences,
      "referencePackage.yimma.canonicalReferences",
      true,
      entries,
      collector
    );
    collectReferenceArray(
      referencePackage.yimma.materialReferences,
      "referencePackage.yimma.materialReferences",
      false,
      entries,
      collector
    );
  }
  if (requireObject(collector, referencePackage.learner, "referencePackage.learner")) {
    collectReferenceArray(
      referencePackage.learner.canonicalReferences,
      "referencePackage.learner.canonicalReferences",
      true,
      entries,
      collector
    );
    collectReferenceArray(
      referencePackage.learner.poseReferences,
      "referencePackage.learner.poseReferences",
      true,
      entries,
      collector
    );
  }
  collectReferenceArray(referencePackage.objects, "referencePackage.objects", false, entries, collector);
  collectReference(referencePackage.companion, "referencePackage.companion", false, entries, collector);

  const requiredEntries = entries.filter((entry) => entry.required);
  const requiredReferenceShapesValid = requiredEntries.every(
    ({ reference }) => validateStudioResolvedReference(reference).valid
  );
  const referencesResolved =
    referencePackage.environment != null &&
    isPlainObject(referencePackage.yimma?.canonicalIdentity) &&
    isPlainObject(referencePackage.yimma?.pose) &&
    Array.isArray(referencePackage.yimma?.canonicalReferences) &&
    referencePackage.yimma.canonicalReferences.length > 0 &&
    Array.isArray(referencePackage.learner?.canonicalReferences) &&
    referencePackage.learner.canonicalReferences.length > 0 &&
    Array.isArray(referencePackage.learner?.poseReferences) &&
    referencePackage.learner.poseReferences.length > 0 &&
    Array.isArray(referencePackage.objects) &&
    referencePackage.objects.every(isPlainObject) &&
    requiredReferenceShapesValid;
  const referencesEligible =
    referencesResolved &&
    requiredEntries.every(
      ({ reference }) =>
        reference.editoriallyApproved === true &&
        reference.technicallyUsable === true &&
        reference.productionEligible === true &&
        isSha256(reference.sha256)
    );

  collector.require(
    referencePackage.allRequiredReferencesResolved === referencesResolved,
    "referencePackage.allRequiredReferencesResolved",
    "UNTRUTHFUL_RESOLUTION_SUMMARY",
    "allRequiredReferencesResolved must match the resolved reference content"
  );
  collector.require(
    referencePackage.allRequiredReferencesProductionEligible === referencesEligible,
    "referencePackage.allRequiredReferencesProductionEligible",
    "UNTRUTHFUL_ELIGIBILITY_SUMMARY",
    "allRequiredReferencesProductionEligible must match the required reference content"
  );
  collector.require(
    referencePackage.allRequiredReferencesResolved === true,
    "referencePackage.allRequiredReferencesResolved",
    "UNRESOLVED_REQUIRED_REFERENCE",
    "all required references must be resolved"
  );
  collector.require(
    referencePackage.allRequiredReferencesProductionEligible === true,
    "referencePackage.allRequiredReferencesProductionEligible",
    "NON_PRODUCTION_REFERENCE",
    "all required references must be production eligible"
  );

  requiredEntries.forEach(({ reference, path }) => {
    collector.require(reference.editoriallyApproved === true, `${path}.editoriallyApproved`, "REFERENCE_NOT_APPROVED", `${path} must be editorially approved`);
    collector.require(reference.technicallyUsable === true, `${path}.technicallyUsable`, "REFERENCE_NOT_TECHNICALLY_USABLE", `${path} must be technically usable`);
    collector.require(reference.productionEligible === true, `${path}.productionEligible`, "REFERENCE_NOT_PRODUCTION_ELIGIBLE", `${path} must be production eligible`);
    collector.require(isSha256(reference.sha256), `${path}.sha256`, "REFERENCE_HASH_REQUIRED", `${path} must include a sha256 digest`);
  });
  return collector.result();
}

module.exports = {
  validateStudioResolvedReference,
  validateProductionSceneReferencePackage,
};
