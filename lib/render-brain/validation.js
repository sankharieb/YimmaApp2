"use strict";

const { createKnowledgeGraphService } = require("../knowledge-graph/knowledgeGraphService");
const { createCharacterBibleLoader } = require("../character-brain/characterBibleLoader");
const { validateDirectionBlueprint } = require("../director-brain/validation");
const { validateCharacterPerformance } = require("../character-brain/validation");
const {
  RENDER_PLAN_CONTRACT_NAME,
  RENDER_PLAN_CONTRACT_VERSION,
  RENDER_REQUEST_CONTRACT_NAME,
  RENDER_REQUEST_CONTRACT_VERSION,
  QUALITY_REPORT_CONTRACT_NAME,
  QUALITY_REPORT_CONTRACT_VERSION,
  MEDIA_ASSET_RECORD_CONTRACT_NAME,
  MEDIA_ASSET_RECORD_CONTRACT_VERSION,
  RENDER_BRAIN_PRODUCER,
  MEDIA_TYPES,
  REQUEST_MEDIA_TYPES,
  QUALITY_STATUS,
  ASSET_STATUS,
  FORBIDDEN_RENDER_TERMS,
} = require("./types");
const {
  validateLearnerVisualIdentityContract,
} = require("../learner-identity/learnerVisualIdentityContract");

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function assertPlainObject(value, label) {
  assert(isPlainObject(value), `${label} must be a plain object`);
}

function assertArray(value, label) {
  assert(Array.isArray(value), `${label} must be an array`);
}

function assertNonEmptyString(value, label) {
  assert(typeof value === "string" && value.trim().length > 0, `${label} must be a non-empty string`);
}

function assertIsoDateString(value, label) {
  assert(typeof value === "string" && !Number.isNaN(Date.parse(value)), `${label} must be an ISO-compatible date string`);
}

function scanForForbiddenTerms(value, hits, context = { allowUri: false }) {
  if (typeof value === "string") {
    const lower = value.toLowerCase();
    for (const term of FORBIDDEN_RENDER_TERMS) {
      if (lower.includes(term)) {
        hits.push(term);
      }
    }
    if (lower.includes("http://") || lower.includes("https://")) {
      hits.push("url");
    }
    if (/([a-z]:\\|\/).+\.(png|jpg|jpeg|webp|mp4|mov|wav)/i.test(value)) {
      hits.push("asset_path");
    }
    return;
  }

  if (Array.isArray(value)) {
    value.forEach((entry) => scanForForbiddenTerms(entry, hits, context));
    return;
  }

  if (isPlainObject(value)) {
    for (const [key, entry] of Object.entries(value)) {
      const lowerKey = key.toLowerCase();
      assert(!lowerKey.includes("providerpayload"), `Render Brain output must not include provider payload fields: ${key}`);
      assert(!lowerKey.includes("apikey"), `Render Brain output must not include secret-bearing fields: ${key}`);
      assert(!lowerKey.includes("prompt"), `Render Brain output must not include prompt fields: ${key}`);
      if (!context.allowUri) {
        const allowlistedProviderKeys = new Set(["providerselectioncriteria", "providerneutraloutputrequirements"]);
        const looksProviderSpecific =
          lowerKey.includes("provider") && !allowlistedProviderKeys.has(lowerKey);
        assert(!looksProviderSpecific, `Render Brain output must not include provider fields: ${key}`);
      }
      scanForForbiddenTerms(entry, hits, { allowUri: context.allowUri || lowerKey === "uri" });
    }
  }
}

function validateRenderBrainDependencies({ directionBlueprint, characterPerformance, knowledgeGraphService, characterBibleLoader }) {
  const validatedDirectionBlueprint = validateDirectionBlueprint(directionBlueprint, knowledgeGraphService);
  const validatedCharacterPerformance = validateCharacterPerformance(
    characterPerformance,
    knowledgeGraphService,
    characterBibleLoader
  );
  assert(
    validatedDirectionBlueprint.directionBlueprintId === validatedCharacterPerformance.directionBlueprintId,
    `DirectionBlueprint mismatch: ${validatedDirectionBlueprint.directionBlueprintId} vs ${validatedCharacterPerformance.directionBlueprintId}`
  );
  assert(
    validatedDirectionBlueprint.childId === validatedCharacterPerformance.childId,
    `Render Brain childId mismatch: ${validatedDirectionBlueprint.childId} vs ${validatedCharacterPerformance.childId}`
  );
  return {
    directionBlueprint: validatedDirectionBlueprint,
    characterPerformance: validatedCharacterPerformance,
  };
}

function validateRenderBrainOptions(options = {}) {
  assertPlainObject(options, "options");
  if (options.runtimeConstraints != null) {
    assertPlainObject(options.runtimeConstraints, "options.runtimeConstraints");
  }
  if (options.availableCapabilityIds != null) {
    assertArray(options.availableCapabilityIds, "options.availableCapabilityIds");
  }
  return clone(options);
}

function validateMediaTypeDecision(decision) {
  assertPlainObject(decision, "mediaTypeDecision");
  assert(Object.values(MEDIA_TYPES).includes(decision.mediaType), `Unknown media type: ${decision.mediaType}`);
  assertArray(decision.reason, "mediaTypeDecision.reason");
  return clone(decision);
}

function validateCapabilityMatch(match) {
  assertPlainObject(match, "capabilityMatch");
  assertArray(match.requiredCapabilities, "capabilityMatch.requiredCapabilities");
  assertArray(match.optionalCapabilities, "capabilityMatch.optionalCapabilities");
  assertArray(match.availableCapabilities, "capabilityMatch.availableCapabilities");
  assertArray(match.missingRequiredCapabilities, "capabilityMatch.missingRequiredCapabilities");
  assertArray(match.missingOptionalCapabilities, "capabilityMatch.missingOptionalCapabilities");
  assert(typeof match.matchConfidence === "number", "capabilityMatch.matchConfidence must be numeric");
  assertNonEmptyString(match.matchReason, "capabilityMatch.matchReason");
  return clone(match);
}

function validateRenderPlan(renderPlan) {
  assertPlainObject(renderPlan, "renderPlan");
  assert(renderPlan.contractName === RENDER_PLAN_CONTRACT_NAME, `RenderPlan.contractName must be ${RENDER_PLAN_CONTRACT_NAME}`);
  assert(renderPlan.contractVersion === RENDER_PLAN_CONTRACT_VERSION, `RenderPlan.contractVersion must be ${RENDER_PLAN_CONTRACT_VERSION}`);
  assert(renderPlan.producer === RENDER_BRAIN_PRODUCER, `RenderPlan.producer must be ${RENDER_BRAIN_PRODUCER}`);
  assertNonEmptyString(renderPlan.renderPlanId, "renderPlan.renderPlanId");
  assertNonEmptyString(renderPlan.directionBlueprintId, "renderPlan.directionBlueprintId");
  assertNonEmptyString(renderPlan.characterPerformanceId, "renderPlan.characterPerformanceId");
  assertNonEmptyString(renderPlan.characterBibleVersion, "renderPlan.characterBibleVersion");
  assertNonEmptyString(renderPlan.childId, "renderPlan.childId");
  if (renderPlan.targetSkillId != null) {
    assertNonEmptyString(renderPlan.targetSkillId, "renderPlan.targetSkillId");
  }
  assertNonEmptyString(renderPlan.lessonId, "renderPlan.lessonId");
  assertNonEmptyString(renderPlan.performanceId, "renderPlan.performanceId");
  assertIsoDateString(renderPlan.producedAt, "renderPlan.producedAt");
  assertIsoDateString(renderPlan.generatedAt, "renderPlan.generatedAt");
  assert(Object.values(MEDIA_TYPES).includes(renderPlan.selectedMediaType), `Unknown RenderPlan media type: ${renderPlan.selectedMediaType}`);
  validateMediaTypeDecision(renderPlan.mediaTypeDecision);
  validateCapabilityMatch(renderPlan.capabilityRequirements);
  assertPlainObject(renderPlan.providerSelectionCriteria, "renderPlan.providerSelectionCriteria");
  assertArray(renderPlan.renderSteps, "renderPlan.renderSteps");
  assertPlainObject(renderPlan.qualityRequirements, "renderPlan.qualityRequirements");
  assertPlainObject(renderPlan.fallbackPlan, "renderPlan.fallbackPlan");
  assertPlainObject(renderPlan.provenanceRequirements, "renderPlan.provenanceRequirements");
  assertPlainObject(renderPlan.explanation, "renderPlan.explanation");
  const contaminationHits = [];
  scanForForbiddenTerms(renderPlan, contaminationHits);
  assert(contaminationHits.length === 0, `RenderPlan contains forbidden contamination: ${[...new Set(contaminationHits)].join(", ")}`);
  return clone(renderPlan);
}

function validateInstructionalDemonstration(instruction, sceneRequest) {
  if (instruction == null) return;
  assertPlainObject(instruction, "sceneRequest.instructionalDemonstration");
  const yimmaLed = instruction.implementationVersion === "phase_2_18a_yimma_led_teaching_episode_v1";
  assert(yimmaLed || instruction.implementationVersion === "phase_2_15_yimma_instructor_helper_v1", "sceneRequest.instructionalDemonstration.implementationVersion is unsupported");
  if (yimmaLed) {
    assert(instruction.episodeModel === "yimma_led", "YIMMA-led episode model is required");
    assert(instruction.primaryTeachingCharacter === "yimma" && instruction.demonstrator === "yimma", "Yimma must teach and demonstrate");
    assert(instruction.helperRequired === false && instruction.learnerOnScreenRequired === false, "YIMMA-led scene cannot require helper or learner on screen");
    assert(instruction.visualIdentityBindings?.yimma === "canonical_yimma" && Object.keys(instruction.visualIdentityBindings).length === 1, "YIMMA must be the sole visual identity binding");
    assert(instruction.actionOwner === "yimma", "Yimma must own the teaching action");
    assert(["hairbrush", "yimma_head", "mirror"].includes(instruction.demonstrationTarget), "YIMMA-led instructional target is invalid");
    if (["PLACE", "BRUSH"].includes(instruction.beatId)) {
      assert(instruction.objectRelationships?.hairbrush?.owner === "yimma" && instruction.objectRelationships?.hairbrush?.target === "yimma_head", "Yimma brush ownership and head target are required");
    }
    assert(instruction.narration?.narrator === "yimma", "instructional narrator must be Yimma");
    assertNonEmptyString(instruction.narration.text, "sceneRequest.instructionalDemonstration.narration.text");
    return;
  }
  assertPlainObject(instruction.instructionalRoles, "sceneRequest.instructionalDemonstration.instructionalRoles");
  assert(instruction.instructionalRoles.yimma === "instructor", "Yimma instructional role must be instructor");
  assert(instruction.instructionalRoles.helper === "demonstrator", "helper instructional role must be demonstrator");
  assertPlainObject(instruction.visualIdentityBindings, "sceneRequest.instructionalDemonstration.visualIdentityBindings");
  assert(instruction.visualIdentityBindings.helper === "learner", "helper must retain the learner visual identity binding");
  assert(["yimma", "helper"].includes(instruction.actionOwner), "instructional action owner is invalid");
  assert(["hairbrush", "helper_hair", "mirror"].includes(instruction.demonstrationTarget), "instructional target is invalid");
  assert(
    instruction.demonstrationRegion == null || ["front", "left_side", "right_side"].includes(instruction.demonstrationRegion),
    "instructional demonstration region is invalid"
  );
  assertPlainObject(instruction.objectRelationships, "sceneRequest.instructionalDemonstration.objectRelationships");
  const relationships = instruction.objectRelationships;
  assert(relationships.yimma?.role === "instructor", "Yimma relationship role must be instructor");
  assert(relationships.yimma?.holdsHairbrush === false, "Yimma must not hold the hairbrush");
  assert(relationships.yimma?.usesHairbrush === false, "Yimma must not use the hairbrush");
  assert(relationships.yimma?.brushesSelf === false, "Yimma self-brushing must be prohibited");
  assert(relationships.yimma?.brushesHelper === false, "Yimma brushing the helper must be prohibited");
  assert(relationships.helper?.role === "demonstrator", "helper relationship role must be demonstrator");
  assert(relationships.helper?.identityBinding === "learner", "helper must use the learner identity binding");
  if (instruction.demonstrationTarget === "helper_hair") {
    assert(sceneRequest.actionSemantic === "brush_hair", "helper hair demonstration requires brush_hair actionSemantic");
    assert(instruction.actionOwner === "helper", "helper must own the brushing action");
    assert(relationships.hairbrush?.active === true, "hairbrush must be active during brushing");
    assert(relationships.hairbrush?.owner === "helper", "hairbrush owner must be helper");
    assert(relationships.hairbrush?.usedBy === "helper", "hairbrush user must be helper");
    assert(relationships.hairbrush?.target === "helper_hair", "hairbrush target must be helper_hair");
    assert(relationships.helper?.holdsHairbrush === true, "helper must hold the hairbrush");
    assert(relationships.helper?.usesHairbrush === true, "helper must use the hairbrush");
    assert(relationships.helper?.brushesOwnHair === true, "helper must brush their own hair");
  } else {
    assert(relationships.hairbrush?.active === false, "hairbrush must be inactive outside brushing scenes");
    assert(relationships.hairbrush?.owner === null, "inactive hairbrush must not have an owner");
    assert(relationships.hairbrush?.usedBy === null, "inactive hairbrush must not have a user");
    assert(relationships.helper?.holdsHairbrush === false, "helper must not hold the inactive hairbrush");
    assert(relationships.helper?.usesHairbrush === false, "helper must not use the inactive hairbrush");
  }
  assertPlainObject(instruction.narration, "sceneRequest.instructionalDemonstration.narration");
  assert(instruction.narration.narrator === "yimma", "instructional narrator must be Yimma");
  assertNonEmptyString(instruction.narration.text, "sceneRequest.instructionalDemonstration.narration.text");
  assertNonEmptyString(instruction.narration.source, "sceneRequest.instructionalDemonstration.narration.source");
  assertArray(instruction.activeInstructionalObjects, "sceneRequest.instructionalDemonstration.activeInstructionalObjects");
  assert(!instruction.activeInstructionalObjects.includes("hair_practice_model"), "active instructional objects must not include hair_practice_model");
  assertNonEmptyString(instruction.attentionTarget, "sceneRequest.instructionalDemonstration.attentionTarget");
  assertNonEmptyString(instruction.compositionTarget, "sceneRequest.instructionalDemonstration.compositionTarget");
}

function validateRenderRequest(renderRequest) {
  assertPlainObject(renderRequest, "renderRequest");
  assert(renderRequest.contractName === RENDER_REQUEST_CONTRACT_NAME, `RenderRequest.contractName must be ${RENDER_REQUEST_CONTRACT_NAME}`);
  assert(renderRequest.contractVersion === RENDER_REQUEST_CONTRACT_VERSION, `RenderRequest.contractVersion must be ${RENDER_REQUEST_CONTRACT_VERSION}`);
  assert(renderRequest.producer === RENDER_BRAIN_PRODUCER, `RenderRequest.producer must be ${RENDER_BRAIN_PRODUCER}`);
  assertNonEmptyString(renderRequest.requestId, "renderRequest.requestId");
  assertNonEmptyString(renderRequest.renderPlanId, "renderRequest.renderPlanId");
  assertNonEmptyString(renderRequest.lessonId, "renderRequest.lessonId");
  assertNonEmptyString(renderRequest.performanceId, "renderRequest.performanceId");
  const learnerVisualIdentity = renderRequest.learnerVisualIdentity
    ? validateLearnerVisualIdentityContract(renderRequest.learnerVisualIdentity, renderRequest.childId)
    : null;
  if (renderRequest.targetSkillId != null) {
    assertNonEmptyString(renderRequest.targetSkillId, "renderRequest.targetSkillId");
  }
  assert(Object.values(REQUEST_MEDIA_TYPES).includes(renderRequest.mediaType), `Unknown request media type: ${renderRequest.mediaType}`);
  assertArray(renderRequest.sceneRequests, "renderRequest.sceneRequests");
  assertPlainObject(renderRequest.qualityRequirements, "renderRequest.qualityRequirements");
  assertPlainObject(renderRequest.providerNeutralOutputRequirements, "renderRequest.providerNeutralOutputRequirements");
  for (const sceneRequest of renderRequest.sceneRequests) {
    assertPlainObject(sceneRequest, "renderRequest.sceneRequests[]");
    assertNonEmptyString(sceneRequest.sceneId, "sceneRequest.sceneId");
    assertNonEmptyString(sceneRequest.renderGoal, "sceneRequest.renderGoal");
    assertNonEmptyString(sceneRequest.characterPerformanceRef, "sceneRequest.characterPerformanceRef");
    assertNonEmptyString(sceneRequest.sceneTemplateId, "sceneRequest.sceneTemplateId");
    if (learnerVisualIdentity && sceneRequest.learnerOnScreenRequired !== false) {
      const sceneLearnerIdentity = validateLearnerVisualIdentityContract(
        sceneRequest.learnerVisualIdentity,
        renderRequest.childId
      );
      for (const field of [
        "canonicalLearnerAssetId",
        "canonicalLearnerSha256",
        "learnerContinuityId",
        "appearanceFingerprint",
        "clothingContinuityId",
      ]) {
        assert(
          sceneLearnerIdentity[field] === learnerVisualIdentity[field],
          `sceneRequest.learnerVisualIdentity.${field} must match RenderRequest learner identity`
        );
      }
    }
    const semanticTraceFields = ["sourcePoseId", "sourceExpressionId", "semanticTranslationVersion"];
    if (semanticTraceFields.some((field) => sceneRequest[field] != null)) {
      for (const field of semanticTraceFields) {
        assertNonEmptyString(sceneRequest[field], `sceneRequest.${field}`);
      }
    }
    for (const field of ["poseSemantic", "actionSemantic", "expressionSemantic"]) {
      assert(
        sceneRequest[field] == null || (typeof sceneRequest[field] === "string" && sceneRequest[field].trim()),
        `sceneRequest.${field} must be null or a non-empty string`
      );
    }
    validateInstructionalDemonstration(sceneRequest.instructionalDemonstration, sceneRequest);
    assertArray(sceneRequest.objectIds, "sceneRequest.objectIds");
    assertArray(sceneRequest.constraints, "sceneRequest.constraints");
  }
  const contaminationHits = [];
  scanForForbiddenTerms(renderRequest, contaminationHits);
  assert(contaminationHits.length === 0, `RenderRequest contains forbidden contamination: ${[...new Set(contaminationHits)].join(", ")}`);
  return clone(renderRequest);
}

function validateQualityReport(qualityReport) {
  assertPlainObject(qualityReport, "qualityReport");
  assert(qualityReport.contractName === QUALITY_REPORT_CONTRACT_NAME, `QualityReport.contractName must be ${QUALITY_REPORT_CONTRACT_NAME}`);
  assert(qualityReport.contractVersion === QUALITY_REPORT_CONTRACT_VERSION, `QualityReport.contractVersion must be ${QUALITY_REPORT_CONTRACT_VERSION}`);
  assert(qualityReport.producer === RENDER_BRAIN_PRODUCER, `QualityReport.producer must be ${RENDER_BRAIN_PRODUCER}`);
  assertNonEmptyString(qualityReport.qualityReportId, "qualityReport.qualityReportId");
  assertNonEmptyString(qualityReport.renderPlanId, "qualityReport.renderPlanId");
  assertNonEmptyString(qualityReport.renderRequestId, "qualityReport.renderRequestId");
  assert(Object.values(QUALITY_STATUS).includes(qualityReport.status), `Invalid quality status: ${qualityReport.status}`);
  assertPlainObject(qualityReport.categoryResults, "qualityReport.categoryResults");
  assertArray(qualityReport.flags, "qualityReport.flags");
  assertPlainObject(qualityReport.explanation, "qualityReport.explanation");
  assertIsoDateString(qualityReport.generatedAt, "qualityReport.generatedAt");
  return clone(qualityReport);
}

function validateMediaAssetRecord(assetRecord) {
  assertPlainObject(assetRecord, "mediaAssetRecord");
  assert(assetRecord.contractName === MEDIA_ASSET_RECORD_CONTRACT_NAME, `MediaAssetRecord.contractName must be ${MEDIA_ASSET_RECORD_CONTRACT_NAME}`);
  assert(assetRecord.contractVersion === MEDIA_ASSET_RECORD_CONTRACT_VERSION, `MediaAssetRecord.contractVersion must be ${MEDIA_ASSET_RECORD_CONTRACT_VERSION}`);
  assert(assetRecord.producer === RENDER_BRAIN_PRODUCER, `MediaAssetRecord.producer must be ${RENDER_BRAIN_PRODUCER}`);
  assertNonEmptyString(assetRecord.assetId, "mediaAssetRecord.assetId");
  assertNonEmptyString(assetRecord.renderPlanId, "mediaAssetRecord.renderPlanId");
  assertNonEmptyString(assetRecord.renderRequestId, "mediaAssetRecord.renderRequestId");
  assert(assetRecord.uri === null || typeof assetRecord.uri === "string", "mediaAssetRecord.uri must be null or string");
  assert(assetRecord.format === null || typeof assetRecord.format === "string", "mediaAssetRecord.format must be null or string");
  assert(assetRecord.duration === null || typeof assetRecord.duration === "number", "mediaAssetRecord.duration must be null or number");
  assert(assetRecord.dimensions === null || isPlainObject(assetRecord.dimensions), "mediaAssetRecord.dimensions must be null or object");
  assert(Object.values(ASSET_STATUS).includes(assetRecord.status), `Invalid asset status: ${assetRecord.status}`);
  assertPlainObject(assetRecord.provenance, "mediaAssetRecord.provenance");
  assertIsoDateString(assetRecord.createdAt, "mediaAssetRecord.createdAt");
  return clone(assetRecord);
}

function createValidationDependencies(options = {}) {
  return {
    knowledgeGraphService: options.knowledgeGraphService || createKnowledgeGraphService(),
    characterBibleLoader: options.characterBibleLoader || createCharacterBibleLoader(),
  };
}

module.exports = {
  clone,
  assert,
  isPlainObject,
  assertPlainObject,
  assertArray,
  assertNonEmptyString,
  assertIsoDateString,
  scanForForbiddenTerms,
  validateRenderBrainDependencies,
  validateRenderBrainOptions,
  validateMediaTypeDecision,
  validateCapabilityMatch,
  validateRenderPlan,
  validateInstructionalDemonstration,
  validateRenderRequest,
  validateQualityReport,
  validateMediaAssetRecord,
  createValidationDependencies,
};
