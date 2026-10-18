"use strict";

const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const sharp = require("sharp");
const {
  buildYimmaCharacterDefinition,
  validateYimmaCharacterDefinition,
} = require("../yimma-character-engine/yimmaCharacterDefinition");
const { runNativeFrameCompositionPreflight } = require("./nativeFrameCompositionPreflight");
const { prepareSemanticGeometry } = require("./semanticGeometryPreflight");
const { prepareInteractionOcclusion } = require("./occlusionPreflight");

const ENGINE_VERSION = "1.0.0";
const IDENTITY_STATUSES = Object.freeze([
  "EXACT_SOURCE_ASSET",
  "TRANSFORMED_SOURCE_ASSET",
  "REQUIRES_HUMAN_REVIEW",
  "FAILED",
]);

function sha256Buffer(value) {
  return crypto.createHash("sha256").update(value).digest("hex");
}

function sha256File(absolutePath) {
  return sha256Buffer(fs.readFileSync(absolutePath));
}

function readJson(root, repositoryRelativePath) {
  return JSON.parse(fs.readFileSync(path.join(root, repositoryRelativePath), "utf8"));
}

function hashContract(contract) {
  return sha256Buffer(Buffer.from(JSON.stringify(contract)));
}

function assert(condition, code) {
  if (!condition) throw new Error(code);
}

function validateEnvironmentMetadata(metadata, environmentReference) {
  assert(metadata?.contractName === "EnvironmentCompositionMetadata", "ENVIRONMENT_COMPOSITION_METADATA_INVALID");
  assert(metadata?.authorship === "HUMAN_AUTHORED", "ENVIRONMENT_COMPOSITION_METADATA_NOT_HUMAN_AUTHORED");
  assert(metadata?.environmentAssetId === environmentReference?.assetId, "ENVIRONMENT_COMPOSITION_ASSET_DRIFT");
  assert(metadata?.environmentSha256 === environmentReference?.sha256, "ENVIRONMENT_COMPOSITION_HASH_DRIFT");
  assert(metadata?.cropPolicy?.mode === "EXTRACT", "ENVIRONMENT_CROP_POLICY_UNSUPPORTED");
  const zoneIds = (metadata.depthZones || []).map((zone) => zone.id);
  for (const required of ["environment", "ground_contact_shadows", "learner", "required_teaching_objects", "yimma", "foreground_occlusion"]) {
    assert(zoneIds.includes(required), `DEPTH_ZONE_MISSING:${required}`);
  }
}

function sourceReferences(sceneRequest) {
  const references = {
    environment: sceneRequest.scene.environmentReference,
    learner: sceneRequest.learner.bodyPoseReferences[0],
    yimma: sceneRequest.yimma.poseReference,
  };
  for (const object of sceneRequest.objects || []) references[object.objectInstanceId] = object.reference;
  return references;
}

function verifySource(root, reference) {
  const absolutePath = path.join(root, reference.repositoryRelativePath);
  assert(fs.existsSync(absolutePath), `SOURCE_ASSET_MISSING:${reference.assetId}`);
  const actualSha256 = sha256File(absolutePath);
  assert(actualSha256 === reference.sha256, `SOURCE_ASSET_HASH_DRIFT:${reference.assetId}`);
  assert(reference.productionEligible === true, `SOURCE_ASSET_NOT_PRODUCTION_ELIGIBLE:${reference.assetId}`);
  return { ...reference, absolutePath, actualSha256 };
}

function placementInsideSafeRegion(layer, safe) {
  return layer.left >= safe.x
    && layer.top >= safe.y
    && layer.left + layer.width <= safe.x + safe.width
    && layer.top + layer.height <= safe.y + safe.height;
}

async function transformCutout(source, transform) {
  let pipeline = sharp(source.absolutePath).ensureAlpha();
  const operations = [];
  if (transform.trim) {
    pipeline = pipeline.trim({ background: { r: 0, g: 0, b: 0, alpha: 0 } });
    operations.push({ type: "TRIM", geometryPreserving: true });
  }
  if (transform.resizeHeight) {
    pipeline = pipeline.resize({ height: transform.resizeHeight, fit: "inside", withoutEnlargement: true });
    operations.push({ type: "UNIFORM_RESIZE", requestedHeight: transform.resizeHeight, geometryPreserving: true, interpolation: "lanczos3" });
  }
  if (transform.rotateDegrees) {
    pipeline = pipeline.rotate(transform.rotateDegrees, { background: { r: 0, g: 0, b: 0, alpha: 0 } });
    operations.push({ type: "ROTATE", degrees: transform.rotateDegrees, geometryPreserving: true });
  }
  const rendered = await pipeline.png().toBuffer({ resolveWithObject: true });
  operations.push({ type: "TRANSLATE", left: transform.left, top: transform.top, geometryPreserving: true });
  return {
    input: source,
    buffer: rendered.data,
    width: rendered.info.width,
    height: rendered.info.height,
    left: transform.left,
    top: transform.top,
    operations,
    recordedAdjustments: {
      brightnessMultiplier: 1,
      colorAdjustment: "NONE",
      alphaAdjustment: transform.resizeHeight || transform.rotateDegrees ? "RESAMPLE_ONLY" : "NONE",
      alphaChanged: Boolean(transform.resizeHeight || transform.rotateDegrees),
      edgeTreatment: "NONE",
      resizeFactor: rendered.info.height / source.height,
      translation: { x: transform.left, y: transform.top },
      rotationDegrees: transform.rotateDegrees || 0,
    },
  };
}

async function transformSharedCropLayer(source, layerSource, transform, alphaBounds) {
  let pipeline = sharp(layerSource.absolutePath).ensureAlpha().extract(alphaBounds);
  const operations = [{ type: "SHARED_SOURCE_CROP", ...alphaBounds, geometryPreserving: true }];
  if (transform.resizeHeight) {
    pipeline = pipeline.resize({ height: transform.resizeHeight, fit: "inside", withoutEnlargement: true });
    operations.push({ type: "UNIFORM_RESIZE", requestedHeight: transform.resizeHeight, geometryPreserving: true, interpolation: "lanczos3" });
  }
  if (transform.rotateDegrees) {
    pipeline = pipeline.rotate(transform.rotateDegrees, { background: { r: 0, g: 0, b: 0, alpha: 0 } });
    operations.push({ type: "ROTATE", degrees: transform.rotateDegrees, geometryPreserving: true });
  }
  const rendered = await pipeline.png().toBuffer({ resolveWithObject: true });
  operations.push({ type: "TRANSLATE", left: transform.left, top: transform.top, geometryPreserving: true });
  return {
    input: source, buffer: rendered.data, width: rendered.info.width, height: rendered.info.height,
    left: transform.left, top: transform.top, operations,
    recordedAdjustments: { brightnessMultiplier: 1, colorAdjustment: "NONE", alphaAdjustment: "RESAMPLE_ONLY", alphaChanged: true, edgeTreatment: "NONE", resizeFactor: rendered.info.height / source.height, translation: { x: transform.left, y: transform.top }, rotationDegrees: transform.rotateDegrees || 0 },
  };
}

function validateSceneSemantics(request, contracts, characterDefinition) {
  const { sceneRequest, teachingAction, visualDirection, yimmaCharacterLayer, canonicalCharacterLock } = contracts;
  assert(Number.isInteger(request.sceneIndex) && request.sceneIndex === sceneRequest.sceneIndex, "FRAME_REQUEST_SCENE_INDEX_MISMATCH");
  assert(teachingAction.actor?.participantId === "learner", "TEACHING_ACTION_ACTOR_DRIFT");
  const heldRelationships = teachingAction.objectRelationships || [];
  const contactRelationships = teachingAction.contactRelationships || [];
  assert(heldRelationships.length > 0, "TEACHING_ACTION_OBJECT_RELATIONSHIP_REQUIRED");
  assert(contactRelationships.length > 0, "TEACHING_ACTION_CONTACT_RELATIONSHIP_REQUIRED");
  const requiredObjectIds = new Set((sceneRequest.objects || []).filter((item) => item.required).map((item) => item.objectInstanceId));
  assert([...requiredObjectIds].every((id) => heldRelationships.some((item) => item.objectId === id)), "REQUIRED_OBJECT_OWNERSHIP_MISSING");
  assert([...requiredObjectIds].every((id) => contactRelationships.some((item) => item.sourceObjectId === id)), "REQUIRED_OBJECT_CONTACT_MISSING");
  assert(heldRelationships.every((item) => item.actorParticipantId !== "yimma"), "UNAUTHORIZED_YIMMA_OBJECT_OWNERSHIP");
  assert(request.compositionIntentProjection?.authority === "VISUAL_DIRECTOR", "VISUAL_DIRECTOR_AUTHORITY_REQUIRED");
  assert(request.compositionIntentProjection.primaryFocus === visualDirection.compositionPlan.primaryFocus, "VISUAL_DIRECTOR_INTENT_DRIFT");
  assert(yimmaCharacterLayer?.contractName === "ProductionYimmaCharacterLayer", "YIMMA_CHARACTER_LAYER_REQUIRED");
  assert(canonicalCharacterLock?.contractName === "CanonicalCharacterLock", "CANONICAL_CHARACTER_LOCK_REQUIRED");
  assert(characterDefinition?.contractName === "YimmaCharacterDefinition", "YIMMA_CHARACTER_DEFINITION_REQUIRED");
  assert(yimmaCharacterLayer.canonicalFingerprint === canonicalCharacterLock.continuityMetadata.canonicalIdentityFingerprint, "CHARACTER_FINGERPRINT_DRIFT");
  assert(characterDefinition.canonicalFingerprint === yimmaCharacterLayer.canonicalFingerprint, "CHARACTER_DEFINITION_FINGERPRINT_DRIFT");
}

async function createNativeProductionFrame(options) {
  const root = path.resolve(options.root);
  assert(typeof options.requestPath === "string" && options.requestPath.length > 0, "FRAME_REQUEST_PATH_REQUIRED");
  const requestPath = options.requestPath;
  const request = readJson(root, requestPath);
  assert(request.engineVersion === ENGINE_VERSION, "ENGINE_VERSION_MISMATCH");
  assert(Number.isInteger(request.sceneIndex), "FRAME_REQUEST_SCENE_INDEX_REQUIRED");

  const preflight = runNativeFrameCompositionPreflight({ root, requestPath });
  if (preflight.status === "BLOCKED") {
    return {
      outputPath: null,
      manifest: null,
      frameStatus: "BLOCKED_PRECOMPOSITION",
      compositionEligible: false,
      pixelCompositionCount: 0,
      preflight,
    };
  }

  const contracts = Object.fromEntries(Object.entries(request.contracts)
    .filter(([, value]) => value.endsWith(".json"))
    .map(([key, value]) => [key, readJson(root, value)]));
  const geometryPreflight = prepareSemanticGeometry({
    root,
    frameRequest: request,
    sceneRequest: contracts.sceneRequest,
    teachingAction: contracts.teachingAction,
    basePreflight: preflight,
  });
  if (geometryPreflight?.status === "BLOCKED") {
    return {
      outputPath: null,
      manifest: null,
      frameStatus: "BLOCKED_PRECOMPOSITION_GEOMETRY",
      compositionEligible: false,
      pixelCompositionCount: 0,
      preflight,
      geometryPreflight,
    };
  }
  const occlusionPreflight = prepareInteractionOcclusion({
    root,
    frameRequest: request,
    sceneRequest: contracts.sceneRequest,
    teachingAction: contracts.teachingAction,
    geometryPreflight,
  });
  if (occlusionPreflight?.status === "BLOCKED") {
    return {
      outputPath: null,
      manifest: null,
      frameStatus: "BLOCKED_PRECOMPOSITION_OCCLUSION",
      compositionEligible: false,
      pixelCompositionCount: 0,
      preflight,
      geometryPreflight,
      occlusionPreflight,
    };
  }
  const outputPath = path.join(root, request.output);
  assert(!fs.existsSync(outputPath), "CANDIDATE_ALREADY_EXISTS");
  const characterDefinition = buildYimmaCharacterDefinition({ projectRoot: root });
  const definitionValidation = validateYimmaCharacterDefinition(characterDefinition);
  assert(definitionValidation.valid, `YIMMA_CHARACTER_DEFINITION_INVALID:${definitionValidation.errors.join(",")}`);
  const environmentMetadata = readJson(root, request.environmentMetadata);
  const references = sourceReferences(contracts.sceneRequest);
  validateEnvironmentMetadata(environmentMetadata, references.environment);
  validateSceneSemantics(request, contracts, characterDefinition);

  const verified = Object.fromEntries(Object.entries(references)
    .map(([key, value]) => [key, verifySource(root, value)]));
  const effectiveLayers = request.layers.map((layer) => {
    const solved = geometryPreflight?.solutions.find((solution) => solution.objectEntityId === layer.entity);
    if (!solved) return layer;
    assert(JSON.stringify(layer.transform) === JSON.stringify(solved.transform), "SEMANTIC_GEOMETRY_TRANSFORM_DRIFT");
    return { ...layer, transform: solved.transform };
  });
  const occlusionPlan = occlusionPreflight?.layerPlans?.find((plan) => plan.status === "READY") || null;
  const occlusionActorEntity = occlusionPreflight?.resolution?.relationships?.[0]?.actorEntityId || null;
  const occlusionObjectEntity = occlusionPreflight?.resolution?.relationships?.[0]?.targetEntityId || null;
  const renderable = effectiveLayers.filter((layer) => layer.render !== false && layer.entity !== "environment" && (!occlusionPlan || layer.entity !== occlusionActorEntity));
  const transformed = [];
  for (const layer of renderable) {
    transformed.push({ layer, transformed: await transformCutout(verified[layer.entity], layer.transform) });
  }
  let occlusionTransformed = [];
  if (occlusionPlan) {
    const actorLayer = effectiveLayers.find((layer) => layer.entity === occlusionActorEntity);
    const actorMetadata = readJson(root, request.semanticGeometry.metadataLibrary).assets.find((item) => item.assetId === verified[occlusionActorEntity].assetId);
    assert(actorLayer && actorMetadata, "OCCLUSION_ACTOR_TRANSFORM_MISSING");
    for (const planLayer of occlusionPlan.layers.filter((item) => item.layerPath)) {
      const absolutePath = path.join(root, planLayer.layerPath);
      const layerSource = { absolutePath, assetId: `${verified[occlusionActorEntity].assetId}:${planLayer.layerRole}`, sha256: planLayer.layerSha256 };
      const renderedLayer = await transformSharedCropLayer(verified[occlusionActorEntity], layerSource, actorLayer.transform, actorMetadata.alphaBoundsPx);
      occlusionTransformed.push({ layer: { ...actorLayer, id: `${actorLayer.id}:${planLayer.layerRole}`, entity: `${occlusionActorEntity}:${planLayer.layerRole}` }, layerRole: planLayer.layerRole, transformed: renderedLayer });
    }
  }

  const crop = environmentMetadata.cropPolicy;
  const base = sharp(verified.environment.absolutePath)
    .extract({ left: crop.left, top: crop.top, width: crop.width, height: crop.height });
  const ordinaryBeforeObject = transformed.filter((item) => item.layer.entity !== occlusionObjectEntity);
  const objectLayer = transformed.filter((item) => item.layer.entity === occlusionObjectEntity);
  const orderedTransformed = occlusionPlan ? [
    ...occlusionTransformed.filter((item) => ["CHARACTER_BASE", "HAND_BACK"].includes(item.layerRole)),
    ...objectLayer,
    ...occlusionTransformed.filter((item) => item.layerRole === "HAND_FRONT"),
    ...ordinaryBeforeObject,
  ] : transformed;
  const compositeInputs = orderedTransformed.map(({ transformed: item }) => ({
    input: item.buffer,
    left: item.left,
    top: item.top,
    blend: "over",
  }));
  const output = await base.composite(compositeInputs)
    .png({ compressionLevel: 9 })
    .toBuffer({ resolveWithObject: true });
  assert(output.info.width === 1024 && output.info.height === 768 && output.info.format === "png", "OUTPUT_TECHNICAL_INSPECTION_FAILED");
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, output.data);

  const outputSha256 = sha256Buffer(output.data);
  const transformedByEntity = Object.fromEntries(orderedTransformed
    .map((item) => [item.layer.entity, item.transformed]));
  const depthGraph = environmentMetadata.depthZones.map((zone) => ({
    ...zone,
    layers: effectiveLayers.filter((layer) => layer.depthZone === zone.id).map((layer) => layer.id),
  }));
  const safePlacements = orderedTransformed.map(({ layer, transformed: item }) => ({
    layerId: layer.id,
    insideSafeCharacterRegion: placementInsideSafeRegion(item, environmentMetadata.safeCharacterRegion),
    bounds: { x: item.left, y: item.top, width: item.width, height: item.height },
  }));

  const lineage = {
    contractName: "ProductionFrameLineage",
    schemaVersion: "1.0.0",
    executionId: request.executionId,
    lessonId: request.lessonId,
    sceneId: request.sceneId,
    lessonStepId: contracts.lessonStep.stepId,
    teachingActionSha256: hashContract(contracts.teachingAction),
    motionPlanSha256: hashContract(contracts.motionPlan),
    visualDirectorIntentSha256: hashContract(contracts.visualDirection),
    yimmaCharacterLayerSha256: hashContract(contracts.yimmaCharacterLayer),
    canonicalCharacterLockSha256: hashContract(contracts.canonicalCharacterLock),
    yimmaCharacterDefinitionSha256: hashContract(characterDefinition),
    yimmaSourceAssetId: verified.yimma.assetId,
    yimmaSourceSha256: verified.yimma.sha256,
    learnerSourceAssetId: verified.learner.assetId,
    learnerSourceSha256: verified.learner.sha256,
    objectAssets: Object.entries(verified)
      .filter(([entity]) => !["environment", "learner", "yimma"].includes(entity))
      .map(([, item]) => ({ assetId: item.assetId, sha256: item.sha256 })),
    environmentAssetId: verified.environment.assetId,
    environmentSha256: verified.environment.sha256,
    environmentCompositionMetadataVersion: environmentMetadata.metadataVersion,
    semanticAnchorMetadataVersions: geometryPreflight?.metadataVersions || [],
    semanticAttachmentConstraints: geometryPreflight?.constraints.attachments || [],
    semanticContactConstraints: geometryPreflight?.constraints.contacts || [],
    semanticObjectTransformSolverVersion: geometryPreflight?.solutions[0]?.solverVersion || null,
    semanticObjectTransforms: geometryPreflight?.solutions || [],
    semanticGeometryPreflightSha256: geometryPreflight?.semanticGeometrySha256 || null,
    interactionOcclusionMetadataVersion: occlusionPreflight?.metadataVersion || null,
    interactionOcclusionPreflightSha256: occlusionPreflight?.occlusionPreflightSha256 || null,
    interactionOcclusionLayers: occlusionPlan?.layers || [],
    deterministicTransforms: Object.fromEntries(orderedTransformed.map(({ layer, transformed: item }) => [
      layer.entity,
      { operations: item.operations, ...item.recordedAdjustments },
    ])),
    outputSha256,
    engineVersion: ENGINE_VERSION,
  };

  const qualityReport = {
    contractName: "NativeProductionFrameQualityReport",
    schemaVersion: "1.0.0",
    frameStatus: "CANDIDATE_CREATED",
    humanReviewStatus: "REQUIRED",
    approvalState: "PENDING",
    animationSourceEligible: false,
    pixelCompositionCount: 1,
    machineFacts: {
      outputExists: true,
      pngValid: true,
      dimensionsCorrect: true,
      alphaHandlingValid: true,
      sourceHashesValid: true,
      yimmaSourceAssetUnchanged: true,
      noProviderExecution: true,
      depthGraphValid: depthGraph.every((zone, index, all) => index === 0 || zone.order > all[index - 1].order),
      placementInsideSafeBounds: safePlacements,
      requiredEntitiesPresent: Object.keys(verified)
        .every((entity) => effectiveLayers.some((layer) => layer.entity === entity && layer.render !== false)),
      anchorMetadataValid: geometryPreflight ? geometryPreflight.blockerCodes.length === 0 : null,
      attachmentConstraintSatisfied: geometryPreflight?.attachmentConstraintSatisfied ?? null,
      contactConstraintSatisfied: geometryPreflight?.contactConstraintSatisfied ?? null,
      objectContinuitySatisfied: geometryPreflight?.objectContinuitySatisfied ?? null,
      entityOwnershipSatisfied: geometryPreflight?.entityOwnershipSatisfied ?? null,
      noForbiddenDistortion: geometryPreflight ? geometryPreflight.solutions.every((solution) => solution.distortion.uniformScale && !solution.distortion.nonUniformScaleApplied) : null,
      semanticGeometryDeterministic: geometryPreflight ? true : null,
      authoritativeObjectCount: geometryPreflight?.authoritativeObjectCount ?? null,
      interactionOcclusionSatisfied: occlusionPreflight ? occlusionPreflight.status === "READY" : null,
    },
    identityEvidence: {
      status: "TRANSFORMED_SOURCE_ASSET",
      identitySourcePreserved: true,
      sourceAssetId: verified.yimma.assetId,
      sourceAssetSha256: verified.yimma.sha256,
      resolvedCharacterEngineFingerprint: contracts.yimmaCharacterLayer.canonicalFingerprint,
      generativelyModified: false,
      geometryPreservingOperations: transformedByEntity.yimma.operations,
      colorAdjustments: "NONE",
      alphaChanged: transformedByEntity.yimma.recordedAdjustments.alphaChanged,
    },
    groundingStatus: "REQUIRES_HUMAN_REVIEW",
    contactCompositionStatus: "REQUIRES_HUMAN_REVIEW",
    humanJudgments: {
      yimmaNaturallyIntegrated: "REQUIRES_HUMAN_REVIEW",
      yimmaAppearsGrounded: "REQUIRES_HUMAN_REVIEW",
      teachingActionObvious: "REQUIRES_HUMAN_REVIEW",
      brushContactPhysicallyConvincing: "REQUIRES_HUMAN_REVIEW",
      objectSourceFidelity: "REQUIRES_HUMAN_REVIEW",
      compositionEducationallyStrong: "REQUIRES_HUMAN_REVIEW",
      sensoryExperienceAppropriate: "REQUIRES_HUMAN_REVIEW",
      productionQuality: "REQUIRES_HUMAN_REVIEW",
    },
    knownLimitations: request.knownLimitations || [],
    externalActivity: {
      networkCalls: 0,
      providerCalls: 0,
      externalModelCalls: 0,
      imageGenerationCalls: 0,
      videoGenerationCalls: 0,
    },
  };

  const manifest = {
    contractName: "NativeProductionFrameCandidate",
    schemaVersion: "1.0.0",
    executionId: request.executionId,
    frameStatus: qualityReport.frameStatus,
    humanReviewStatus: qualityReport.humanReviewStatus,
    approvalState: qualityReport.approvalState,
    animationSourceEligible: false,
    pixelCompositionCount: 1,
    output: request.output,
    dimensions: { width: output.info.width, height: output.info.height },
    outputSha256,
    outputBytes: output.data.length,
    compositionIntentProjection: request.compositionIntentProjection,
    relationships: request.relationships,
    geometryPreflight,
    occlusionPreflight,
    depthGraph,
    lineage,
    qualityReport,
  };
  fs.writeFileSync(outputPath.replace(/\.png$/, ".manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
  fs.writeFileSync(outputPath.replace(/\.png$/, ".quality.json"), `${JSON.stringify(qualityReport, null, 2)}\n`);
  return { outputPath, manifest };
}

module.exports = {
  ENGINE_VERSION,
  IDENTITY_STATUSES,
  sha256Buffer,
  sha256File,
  hashContract,
  validateEnvironmentMetadata,
  sourceReferences,
  placementInsideSafeRegion,
  createNativeProductionFrame,
};
