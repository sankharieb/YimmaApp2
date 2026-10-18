"use strict";

const crypto = require("crypto");
const { createStudioAssetRegistry } = require("../yimma-studio/asset-registry");
const { createStudioAssetQueryService } = require("../yimma-studio/asset-query");
const { CONTRACT_NAMES, PRODUCTION_SCENE_RENDERER_SCHEMA_VERSION } = require("./types");
const { validateProductionSceneRenderRequest } = require("./productionSceneRequestValidation");
const { validateProductionSceneReferencePackage } = require("./productionSceneReferenceValidation");
const { validateLearnerAssetSafety } = require("../yimma-studio/learner-reference-pack");

const DIAGNOSTIC_CODES = Object.freeze({
  NOT_FOUND: "PRODUCTION_REFERENCE_NOT_FOUND",
  NOT_APPROVED: "PRODUCTION_REFERENCE_NOT_APPROVED",
  NOT_TECHNICALLY_USABLE: "PRODUCTION_REFERENCE_NOT_TECHNICALLY_USABLE",
  NOT_ELIGIBLE: "PRODUCTION_REFERENCE_NOT_ELIGIBLE",
  STALE: "PRODUCTION_REFERENCE_STALE",
  HASH_MISMATCH: "PRODUCTION_REFERENCE_HASH_MISMATCH",
  CATEGORY_MISMATCH: "PRODUCTION_REFERENCE_CATEGORY_MISMATCH",
  CHARACTER_MISMATCH: "PRODUCTION_REFERENCE_CHARACTER_MISMATCH",
  DUPLICATE_CONFLICT: "PRODUCTION_REFERENCE_DUPLICATE_CONFLICT",
  LEARNER_NOT_AVAILABLE: "PRODUCTION_LEARNER_REFERENCE_NOT_AVAILABLE",
  ENVIRONMENT_OBJECT_DUPLICATE: "PRODUCTION_ENVIRONMENT_OBJECT_DUPLICATE",
  PACKAGE_INVALID: "PRODUCTION_REFERENCE_PACKAGE_INVALID",
  RESOLVED: "PRODUCTION_REFERENCE_RESOLVED",
});

const LEGACY_YIMMA_FILENAMES = Object.freeze([
  "mascot_idle.png",
  "mascot_brush.png",
  "mascot_celebrate.png",
  "mascot_look_right.png",
  "mascot_point_right.png",
]);

function clone(value) {
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
}

function normalizeText(value) {
  return String(value || "").trim().toLowerCase().replace(/[-\s]+/g, "_");
}

function canonicalize(value) {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (value && typeof value === "object") {
    return Object.keys(value)
      .sort()
      .reduce((result, key) => {
        result[key] = canonicalize(value[key]);
        return result;
      }, {});
  }
  return value;
}

function stableStringify(value) {
  return JSON.stringify(canonicalize(value));
}

function sha256(value) {
  return crypto.createHash("sha256").update(stableStringify(value)).digest("hex");
}

function detectedMimeType(asset) {
  if (asset.detectedMimeType) return asset.detectedMimeType;
  const format = normalizeText(asset.format);
  if (format === "jpg" || format === "jpeg") return "image/jpeg";
  if (format === "png") return "image/png";
  if (format === "webp") return "image/webp";
  if (format === "mp3") return "audio/mpeg";
  if (format === "mp4") return "video/mp4";
  return `application/${format || "octet-stream"}`;
}

function toStudioResolvedReference(asset, referenceRole) {
  return {
    contractName: CONTRACT_NAMES.STUDIO_REFERENCE,
    schemaVersion: PRODUCTION_SCENE_RENDERER_SCHEMA_VERSION,
    producer: "yimma_studio",
    assetId: asset.assetId,
    category: asset.category,
    semanticName: asset.semanticName,
    semanticMeaning: asset.semanticMeaning,
    version: asset.version,
    repositoryRelativePath: asset.path,
    detectedMimeType: detectedMimeType(asset),
    detectedFormat: asset.format,
    width: asset.width,
    height: asset.height,
    hasAlpha: asset.hasAlpha === true,
    hasTransparentPixels: asset.hasTransparentPixels === true,
    editoriallyApproved: asset.editoriallyApproved === true,
    technicallyUsable: asset.technicallyUsable === true,
    productionEligible: asset.productionEligible === true,
    preferred: asset.preferred === true,
    canonical: asset.canonical === true || asset.category === "canonical",
    sha256: asset.sha256,
    tags: Array.isArray(asset.tags) ? [...asset.tags] : [],
    usage: Array.isArray(asset.usage) ? [...asset.usage] : [],
    referenceRole,
  };
}

function diagnostic(input) {
  return {
    code: input.code,
    slot: input.slot,
    semanticName: input.semanticName || null,
    category: input.category || null,
    assetId: input.assetId || null,
    required: input.required === true,
    message: input.message,
    candidatesSearched: input.candidatesSearched || [],
  };
}

function isLegacyYimmaAsset(asset) {
  const fileName = String(asset.path || "").replace(/\\/g, "/").split("/").pop().toLowerCase();
  return LEGACY_YIMMA_FILENAMES.includes(fileName);
}

function candidateSummary(asset, rejectionReasons = []) {
  return {
    assetId: asset.assetId,
    category: asset.category,
    semanticName: asset.semanticName,
    version: asset.version,
    preferred: asset.preferred === true,
    editoriallyApproved: asset.editoriallyApproved === true,
    technicallyUsable: asset.technicallyUsable === true,
    productionEligible: asset.productionEligible === true,
    rejectionReasons,
  };
}

function createProductionSceneReferenceResolver(options = {}) {
  const assetRegistry = options.assetRegistry || createStudioAssetRegistry(options);
  const assetQueryService = options.assetQueryService || createStudioAssetQueryService({ ...options, assetRegistry });

  function registrySnapshot() {
    return assetRegistry.loadRegistry();
  }

  function candidatesForSemantic(semanticName, categories) {
    const exact = [];
    for (const category of categories) {
      exact.push(
        ...assetQueryService.queryAssets({
          category,
          semanticName,
          exactSemanticNameOnly: true,
          preferPreferredVersion: true,
          rankByVersion: false,
        })
      );
    }
    const dedupe = (values) => [...new Map(values.map((asset) => [asset.assetId, asset])).values()];
    const exactUnique = dedupe(exact);
    if (exactUnique.length > 0) return exactUnique;

    const aliases = [];
    for (const category of categories) {
      const queried = assetQueryService.queryAssets({
        category,
        semanticName,
        preferPreferredVersion: true,
        rankByVersion: false,
      });
      aliases.push(
        ...queried.filter((asset) =>
          (asset.aliases || []).map(normalizeText).includes(normalizeText(semanticName))
        )
      );
    }
    return dedupe(aliases).sort((left, right) => {
      if (Boolean(left.preferred) !== Boolean(right.preferred)) return left.preferred ? -1 : 1;
      return left.assetId.localeCompare(right.assetId);
    });
  }

  function evaluateCandidate(asset, specification) {
    const reasons = [];
    if (!specification.categories.includes(asset.category)) reasons.push("category_mismatch");
    if (specification.characterId && asset.characterId !== specification.characterId) reasons.push("character_mismatch");
    if (specification.companionId && asset.companionId !== specification.companionId) reasons.push("character_mismatch");
    if (specification.forbidLegacyYimma && isLegacyYimmaAsset(asset)) reasons.push("legacy_alias_forbidden");
    if (asset.editoriallyApproved !== true) reasons.push("not_editorially_approved");
    if (asset.technicallyUsable !== true) reasons.push("not_technically_usable");
    if (asset.productionEligible !== true) reasons.push("not_production_eligible");
    if (specification.learnerAsset && !validateLearnerAssetSafety(asset).valid) reasons.push("learner_safety_requirements_unmet");
    return reasons;
  }

  function codeForRejections(rejections, fallbackCode) {
    if (rejections.includes("category_mismatch")) return DIAGNOSTIC_CODES.CATEGORY_MISMATCH;
    if (rejections.includes("character_mismatch")) return DIAGNOSTIC_CODES.CHARACTER_MISMATCH;
    if (rejections.includes("not_editorially_approved")) return DIAGNOSTIC_CODES.NOT_APPROVED;
    if (rejections.includes("not_technically_usable")) return DIAGNOSTIC_CODES.NOT_TECHNICALLY_USABLE;
    if (rejections.includes("not_production_eligible")) return DIAGNOSTIC_CODES.NOT_ELIGIBLE;
    return fallbackCode || DIAGNOSTIC_CODES.NOT_FOUND;
  }

  function resolveSlot(specification, requestState) {
    const snapshot = registrySnapshot();
    const requestedAssetId = specification.assetId || specification.existingReference?.assetId || null;
    let candidates;
    if (requestedAssetId) {
      const asset = snapshot.assets.find((entry) => entry.assetId === requestedAssetId);
      if (!asset) {
        return {
          ok: false,
          reference: null,
          diagnostic: diagnostic({
            ...specification,
            code: DIAGNOSTIC_CODES.STALE,
            assetId: requestedAssetId,
            category: specification.categories[0],
            message: `Studio asset ${requestedAssetId} no longer exists.`,
          }),
        };
      }
      candidates = [asset];
    } else {
      candidates = candidatesForSemantic(specification.semanticName, specification.categories);
    }

    if (candidates.length === 0) {
      return {
        ok: false,
        reference: null,
        diagnostic: diagnostic({
          ...specification,
          code: specification.missingCode || DIAGNOSTIC_CODES.NOT_FOUND,
          category: specification.categories.join("|"),
          message: specification.missingMessage || `No Studio candidate matched ${specification.slot}.`,
        }),
      };
    }

    const evaluated = candidates.map((asset) => ({ asset, rejections: evaluateCandidate(asset, specification) }));
    const selectable = evaluated.filter((entry) => entry.rejections.length === 0);
    if (selectable.length === 0) {
      const leadingCandidateRejections = evaluated[0].rejections;
      return {
        ok: false,
        reference: null,
        diagnostic: diagnostic({
          ...specification,
          code: specification.missingCode === DIAGNOSTIC_CODES.LEARNER_NOT_AVAILABLE
            ? DIAGNOSTIC_CODES.LEARNER_NOT_AVAILABLE
            : codeForRejections(leadingCandidateRejections),
          category: specification.categories.join("|"),
          assetId: requestedAssetId,
          message: specification.missingCode === DIAGNOSTIC_CODES.LEARNER_NOT_AVAILABLE
            ? "No approved production-eligible generic learner reference is available in YIMMA Studio."
            : `Studio candidates for ${specification.slot} failed production requirements.`,
          candidatesSearched: evaluated.map(({ asset, rejections }) => candidateSummary(asset, rejections)),
        }),
      };
    }

    selectable.sort((left, right) => {
      if (Boolean(left.asset.preferred) !== Boolean(right.asset.preferred)) return left.asset.preferred ? -1 : 1;
      return left.asset.assetId.localeCompare(right.asset.assetId);
    });
    const selected = selectable[0].asset;
    if (requestState === "RESOLVED" && specification.existingReference) {
      if (specification.existingReference.sha256 !== selected.sha256) {
        return {
          ok: false,
          reference: null,
          diagnostic: diagnostic({
            ...specification,
            code: DIAGNOSTIC_CODES.HASH_MISMATCH,
            category: selected.category,
            assetId: selected.assetId,
            message: `Studio hash no longer matches the resolved reference for ${specification.slot}.`,
            candidatesSearched: [candidateSummary(selected)],
          }),
        };
      }
      if (
        specification.existingReference.category !== selected.category ||
        specification.existingReference.semanticName !== selected.semanticName
      ) {
        return {
          ok: false,
          reference: null,
          diagnostic: diagnostic({
            ...specification,
            code: DIAGNOSTIC_CODES.STALE,
            category: selected.category,
            assetId: selected.assetId,
            message: `Resolved reference metadata is stale for ${specification.slot}.`,
            candidatesSearched: [candidateSummary(selected)],
          }),
        };
      }
    }

    const reference = toStudioResolvedReference(selected, specification.referenceRole);
    return {
      ok: true,
      reference,
      diagnostic: diagnostic({
        ...specification,
        code: DIAGNOSTIC_CODES.RESOLVED,
        category: selected.category,
        assetId: selected.assetId,
        message: `Resolved ${specification.slot} to ${selected.assetId}.`,
        candidatesSearched: evaluated.map(({ asset, rejections }) => candidateSummary(asset, rejections)),
      }),
    };
  }

  function duplicatePolicyDiagnostics(request) {
    const diagnostics = [];
    const policy = request.scene.environmentObjectPolicy;
    const integrated = new Set(policy.integratedObjects.map(normalizeText));
    const separate = new Set(policy.separatelyRenderedObjects.map(normalizeText));
    const forbidden = new Set(policy.forbiddenDuplicates.map(normalizeText));
    for (const semanticName of integrated) {
      if (separate.has(semanticName)) {
        diagnostics.push(diagnostic({
          code: DIAGNOSTIC_CODES.ENVIRONMENT_OBJECT_DUPLICATE,
          slot: "scene.environmentObjectPolicy",
          semanticName,
          category: "object",
          required: true,
          message: `${semanticName} cannot be both integrated and separately rendered.`,
        }));
      }
    }
    const seen = new Map();
    request.objects.forEach((object, index) => {
      const semanticName = normalizeText(object.semanticName);
      if (integrated.has(semanticName)) {
        diagnostics.push(diagnostic({
          code: DIAGNOSTIC_CODES.ENVIRONMENT_OBJECT_DUPLICATE,
          slot: `objects[${index}]`,
          semanticName: object.semanticName,
          category: "object",
          assetId: object.assetId,
          required: object.required,
          message: `${object.semanticName} is already integrated into the selected environment intent.`,
        }));
      }
      const prior = seen.get(semanticName);
      if (prior !== undefined && (object.duplicatePolicy === "FORBID" || forbidden.has(semanticName))) {
        diagnostics.push(diagnostic({
          code: DIAGNOSTIC_CODES.DUPLICATE_CONFLICT,
          slot: `objects[${index}]`,
          semanticName: object.semanticName,
          category: "object",
          assetId: object.assetId,
          required: object.required,
          message: `${object.semanticName} violates the request duplicate policy.`,
        }));
      }
      seen.set(semanticName, index);
    });
    return diagnostics;
  }

  function sealPackage(request, references, diagnostics, resolvedAt) {
    const snapshot = registrySnapshot();
    const hashPayload = {
      contractName: CONTRACT_NAMES.REFERENCE_PACKAGE,
      schemaVersion: PRODUCTION_SCENE_RENDERER_SCHEMA_VERSION,
      sceneRenderRequestId: request.sceneRenderRequestId,
      registryVersion: snapshot.registryVersion,
      registryGeneratedAt: snapshot.generatedAt,
      environment: references.environment,
      yimma: references.yimma,
      learner: references.learner,
      objects: references.objects,
      companion: references.companion,
      allRequiredReferencesResolved: true,
      allRequiredReferencesProductionEligible: true,
    };
    const packageSha256 = sha256(hashPayload);
    return {
      contractName: CONTRACT_NAMES.REFERENCE_PACKAGE,
      schemaVersion: PRODUCTION_SCENE_RENDERER_SCHEMA_VERSION,
      referencePackageId: `${request.sceneRenderRequestId}_references_${packageSha256.slice(0, 16)}`,
      sceneRenderRequestId: request.sceneRenderRequestId,
      registryVersion: snapshot.registryVersion,
      registryGeneratedAt: snapshot.generatedAt,
      resolvedAt,
      environment: references.environment,
      yimma: references.yimma,
      learner: references.learner,
      objects: references.objects,
      companion: references.companion,
      resolutionDiagnostics: diagnostics,
      allRequiredReferencesResolved: true,
      allRequiredReferencesProductionEligible: true,
      packageSha256,
    };
  }

  function resolveProductionSceneReferences(request, resolveOptions = {}) {
    const originalSnapshot = stableStringify(request);
    const validation = validateProductionSceneRenderRequest(request);
    if (!validation.valid) {
      return {
        ok: false,
        requestId: request?.sceneRenderRequestId || null,
        referencePackage: null,
        resolvedRequest: null,
        diagnostics: [diagnostic({
          code: DIAGNOSTIC_CODES.PACKAGE_INVALID,
          slot: "request",
          semanticName: null,
          category: null,
          required: true,
          message: `ProductionSceneRenderRequest is invalid: ${validation.errors.map((error) => `${error.path}:${error.code}`).join(", ")}`,
        })],
      };
    }

    const state = request.resolutionState;
    const diagnostics = duplicatePolicyDiagnostics(request);
    const resolvedRequest = clone(request);
    const references = {
      environment: null,
      yimma: { canonicalIdentity: null, pose: null, expression: null, canonicalReferences: [], materialReferences: [] },
      learner: { canonicalReferences: [], poseReferences: [] },
      objects: [],
      companion: null,
    };
    const run = (specification) => {
      const result = resolveSlot(specification, state);
      diagnostics.push(result.diagnostic);
      return result;
    };

    const environment = run({
      slot: "environment",
      semanticName: request.scene.environmentSemanticName,
      categories: ["environment"],
      category: "environment",
      assetId: request.scene.environmentAssetId,
      existingReference: request.scene.environmentReference,
      required: true,
      referenceRole: "environment",
    });
    if (environment.ok) {
      references.environment = environment.reference;
      resolvedRequest.scene.environmentAssetId = environment.reference.assetId;
      resolvedRequest.scene.environmentReference = environment.reference;
      resolvedRequest.continuity.environment.environmentAssetId = environment.reference.assetId;
    }

    const requestedCanonicalReference = request.yimma.canonicalReferences?.[0] || null;
    const canonicalIdentity = run({
      slot: "yimma.canonicalIdentity",
      semanticName: requestedCanonicalReference?.semanticName || request.yimma.canonicalIdentityId,
      categories: ["canonical"],
      category: "canonical",
      characterId: "yimma",
      assetId: requestedCanonicalReference?.assetId || request.yimma.canonicalReferenceIds?.[0] || null,
      existingReference: requestedCanonicalReference,
      required: true,
      referenceRole: "canonical_identity",
      forbidLegacyYimma: true,
    });
    if (canonicalIdentity.ok) {
      references.yimma.canonicalIdentity = canonicalIdentity.reference;
      references.yimma.canonicalReferences.push(canonicalIdentity.reference);
      resolvedRequest.yimma.canonicalReferenceIds = [canonicalIdentity.reference.assetId];
      resolvedRequest.yimma.canonicalReferences = [canonicalIdentity.reference];
    }

    const pose = run({
      slot: "yimma.pose",
      semanticName: request.yimma.requiredPoseSemantic,
      categories: ["pose"],
      category: "pose",
      characterId: "yimma",
      assetId: request.yimma.poseAssetId,
      existingReference: request.yimma.poseReference,
      required: true,
      referenceRole: "yimma_pose",
      forbidLegacyYimma: true,
    });
    if (pose.ok) {
      references.yimma.pose = pose.reference;
      resolvedRequest.yimma.poseAssetId = pose.reference.assetId;
      resolvedRequest.yimma.poseReference = pose.reference;
    }

    if (request.yimma.expressionSemantic || request.yimma.expressionAssetId) {
      const expression = run({
        slot: "yimma.expression",
        semanticName: request.yimma.expressionSemantic,
        categories: ["expression"],
        category: "expression",
        characterId: "yimma",
        assetId: request.yimma.expressionAssetId,
        existingReference: request.yimma.expressionReference,
        required: true,
        referenceRole: "yimma_expression",
        forbidLegacyYimma: true,
      });
      if (expression.ok) {
        references.yimma.expression = expression.reference;
        resolvedRequest.yimma.expressionAssetId = expression.reference.assetId;
        resolvedRequest.yimma.expressionReference = expression.reference;
      }
    }

    for (let index = 1; index < (request.yimma.canonicalReferenceIds || []).length; index += 1) {
      const existingReference = request.yimma.canonicalReferences[index] || null;
      const additional = run({
        slot: `yimma.canonicalReferences[${index}]`,
        semanticName: existingReference?.semanticName || request.yimma.canonicalReferenceIds[index],
        categories: ["canonical"],
        category: "canonical",
        characterId: "yimma",
        assetId: request.yimma.canonicalReferenceIds[index],
        existingReference,
        required: true,
        referenceRole: "canonical_identity",
        forbidLegacyYimma: true,
      });
      if (additional.ok) references.yimma.canonicalReferences.push(additional.reference);
    }

    request.yimma.materialReferenceIds.forEach((assetId, index) => {
      const existingReference = request.yimma.materialReferences[index] || null;
      const material = run({
        slot: `yimma.materialReferences[${index}]`,
        semanticName: existingReference?.semanticName || assetId,
        categories: ["canonical"],
        category: "canonical",
        characterId: "yimma",
        assetId,
        existingReference,
        required: true,
        referenceRole: "material_reference",
        forbidLegacyYimma: true,
      });
      if (material.ok) references.yimma.materialReferences.push(material.reference);
    });
    resolvedRequest.yimma.materialReferences = references.yimma.materialReferences;

    const learnerCanonicalExisting = request.learner.canonicalReferences?.[0] || null;
    const learnerCanonical = run({
      slot: "learner.canonicalReferences",
      semanticName: learnerCanonicalExisting?.semanticName || "generic_stylized_child",
      categories: ["learner"],
      category: "learner",
      assetId: learnerCanonicalExisting?.assetId || request.learner.canonicalReferenceIds?.[0] || null,
      existingReference: learnerCanonicalExisting,
      required: true,
      referenceRole: "generic_learner_identity",
      missingCode: DIAGNOSTIC_CODES.LEARNER_NOT_AVAILABLE,
      missingMessage: "No approved generic-stylized-child reference pack exists in YIMMA Studio.",
      learnerAsset: true,
    });
    if (learnerCanonical.ok) {
      references.learner.canonicalReferences = [learnerCanonical.reference];
      resolvedRequest.learner.canonicalReferenceIds = [learnerCanonical.reference.assetId];
      resolvedRequest.learner.canonicalReferences = [learnerCanonical.reference];
    }

    const learnerPoseExisting = request.learner.bodyPoseReferences?.[0] || null;
    const learnerPose = run({
      slot: "learner.poseReferences",
      semanticName: learnerPoseExisting?.semanticName || request.learner.bodyPoseSemantic,
      categories: ["learner_pose"],
      category: "learner_pose",
      assetId: learnerPoseExisting?.assetId || null,
      existingReference: learnerPoseExisting,
      required: true,
      referenceRole: "learner_pose",
      missingCode: DIAGNOSTIC_CODES.LEARNER_NOT_AVAILABLE,
      missingMessage: "No approved learner action-pose reference exists in YIMMA Studio.",
      learnerAsset: true,
    });
    if (learnerPose.ok) {
      references.learner.poseReferences = [learnerPose.reference];
      resolvedRequest.learner.bodyPoseReferences = [learnerPose.reference];
    }

    request.objects.forEach((object, index) => {
      const objectResult = run({
        slot: `objects[${index}]`,
        semanticName: object.reference?.semanticName || object.semanticName,
        categories: ["object"],
        category: "object",
        assetId: object.assetId,
        existingReference: object.reference,
        required: object.required,
        referenceRole: object.role.toLowerCase(),
      });
      if (objectResult.ok) {
        references.objects.push(objectResult.reference);
        resolvedRequest.objects[index].assetId = objectResult.reference.assetId;
        resolvedRequest.objects[index].reference = objectResult.reference;
        const continuityObject = resolvedRequest.continuity.objects.find(
          (entry) => entry.continuityId === object.continuityId
        );
        if (continuityObject) continuityObject.assetId = objectResult.reference.assetId;
      } else if (!object.required) {
        diagnostics.pop();
      }
    });

    if (request.companion) {
      const companion = run({
        slot: "companion",
        semanticName: request.companion.reference?.semanticName || request.companion.semanticName,
        categories: ["companion"],
        category: "companion",
        companionId: request.companion.companionId,
        assetId: request.companion.assetId,
        existingReference: request.companion.reference,
        required: request.companion.required,
        referenceRole: "companion",
      });
      if (companion.ok) {
        references.companion = companion.reference;
        resolvedRequest.companion.assetId = companion.reference.assetId;
        resolvedRequest.companion.reference = companion.reference;
      } else if (!request.companion.required) {
        diagnostics.pop();
      }
    }

    const blockers = diagnostics.filter((entry) => entry.required && entry.code !== DIAGNOSTIC_CODES.RESOLVED);
    if (blockers.length > 0) {
      if (stableStringify(request) !== originalSnapshot) throw new Error("resolveProductionSceneReferences mutated its input");
      return { ok: false, requestId: request.sceneRenderRequestId, referencePackage: null, resolvedRequest: null, diagnostics };
    }

    resolvedRequest.resolutionState = "RESOLVED";
    resolvedRequest.requestRevision += request.resolutionState === "DRAFT" ? 1 : 0;
    const resolvedRequestValidation = validateProductionSceneRenderRequest(resolvedRequest);
    if (!resolvedRequestValidation.valid) {
      diagnostics.push(diagnostic({
        code: DIAGNOSTIC_CODES.PACKAGE_INVALID,
        slot: "resolvedRequest",
        required: true,
        message: `Resolved request is invalid: ${resolvedRequestValidation.errors.map((error) => `${error.path}:${error.code}`).join(", ")}`,
      }));
      return { ok: false, requestId: request.sceneRenderRequestId, referencePackage: null, resolvedRequest: null, diagnostics };
    }

    const resolvedAt = typeof resolveOptions.now === "string"
      ? resolveOptions.now
      : typeof options.now === "string"
        ? options.now
        : new Date().toISOString();
    const referencePackage = sealPackage(resolvedRequest, references, diagnostics, resolvedAt);
    const packageValidation = validateProductionSceneReferencePackage(referencePackage);
    if (!packageValidation.valid) {
      diagnostics.push(diagnostic({
        code: DIAGNOSTIC_CODES.PACKAGE_INVALID,
        slot: "referencePackage",
        required: true,
        message: `Reference package is invalid: ${packageValidation.errors.map((error) => `${error.path}:${error.code}`).join(", ")}`,
      }));
      return { ok: false, requestId: request.sceneRenderRequestId, referencePackage: null, resolvedRequest: null, diagnostics };
    }
    if (stableStringify(request) !== originalSnapshot) throw new Error("resolveProductionSceneReferences mutated its input");
    return { ok: true, requestId: request.sceneRenderRequestId, referencePackage, resolvedRequest, diagnostics };
  }

  return { resolveProductionSceneReferences };
}

function resolveProductionSceneReferences(request, options = {}) {
  return createProductionSceneReferenceResolver(options).resolveProductionSceneReferences(request, options);
}

function explainProductionSceneReferenceResolution(result) {
  const diagnostics = Array.isArray(result?.diagnostics) ? result.diagnostics : [];
  const resolved = diagnostics
    .filter((entry) => entry.code === DIAGNOSTIC_CODES.RESOLVED)
    .sort((left, right) => left.slot.localeCompare(right.slot));
  const blockers = diagnostics
    .filter((entry) => entry.required && entry.code !== DIAGNOSTIC_CODES.RESOLVED)
    .sort((left, right) => left.slot.localeCompare(right.slot) || left.code.localeCompare(right.code));
  return {
    requestId: result?.requestId || result?.referencePackage?.sceneRenderRequestId || result?.resolvedRequest?.sceneRenderRequestId || null,
    resolutionStatus: result?.ok ? "READY" : "BLOCKED",
    resolvedSlots: resolved.map((entry) => entry.slot),
    selectedAssetIds: resolved.map((entry) => ({ slot: entry.slot, assetId: entry.assetId })),
    preferredSelections: resolved
      .filter((entry) => entry.candidatesSearched.some((candidate) => candidate.assetId === entry.assetId && candidate.preferred))
      .map((entry) => entry.assetId),
    rejectedCandidates: diagnostics.flatMap((entry) =>
      entry.candidatesSearched
        .filter((candidate) => candidate.rejectionReasons.length > 0)
        .map((candidate) => ({ slot: entry.slot, assetId: candidate.assetId, reasons: candidate.rejectionReasons }))
    ),
    missingRequiredSlots: blockers.map((entry) => entry.slot),
    renderable: result?.ok === true,
    blockers: blockers.map((entry) => ({ code: entry.code, slot: entry.slot, message: entry.message })),
  };
}

module.exports = {
  DIAGNOSTIC_CODES,
  LEGACY_YIMMA_FILENAMES,
  stableStringify,
  toStudioResolvedReference,
  createProductionSceneReferenceResolver,
  resolveProductionSceneReferences,
  explainProductionSceneReferenceResolution,
};
