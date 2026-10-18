"use strict";

const { validateProductionSceneRenderRequest } = require("./productionSceneRequestValidation");
const { validateProductionSceneReferencePackage } = require("./productionSceneReferenceValidation");
const { buildProductionSceneExecutionRequest } = require("./productionSceneExecutionRequest");
const { buildProductionScenePromptSpec } = require("./productionScenePromptSpec");
const { normalizeProductionSceneRenderResult } = require("./productionSceneExecutionResult");
const { createProductionSceneProviderBridge } = require("./productionSceneProviderBridge");
const { createProductionSceneArtifactRepository } = require("./productionSceneArtifactRepository");
const { PRODUCTION_SCENE_RENDERER_DIAGNOSTICS, createRendererDiagnostic } = require("./productionSceneRendererDiagnostics");
const { buildCharacterIdentityDiagnostic } = require("./characterIdentityDiagnostic");
const { createYimmaCharacterEngine } = require("../yimma-character-engine/yimmaCharacterEngine");
const { resolveProductionYimmaCharacterLayer } = require("./productionYimmaCharacterIntegration");

function createProductionSceneRenderer(options = {}) {
  const providerBridge = options.providerBridge || createProductionSceneProviderBridge(options);
  const artifactRepository = options.artifactRepository || createProductionSceneArtifactRepository(options);
  const characterEngine = options.characterEngine || createYimmaCharacterEngine(options);

  function validateRequest(request) {
    return validateProductionSceneRenderRequest(request);
  }

  function prepareSceneExecution(request, referencePackage, prepareOptions = {}) {
    const requestValidation = validateRequest(request);
    if (!requestValidation.valid) return { ok: false, code: PRODUCTION_SCENE_RENDERER_DIAGNOSTICS.REQUEST_INVALID, diagnostics: requestValidation.errors };
    if (request.resolutionState !== "RESOLVED") {
      return { ok: false, code: PRODUCTION_SCENE_RENDERER_DIAGNOSTICS.REQUEST_UNRESOLVED, diagnostics: [createRendererDiagnostic(PRODUCTION_SCENE_RENDERER_DIAGNOSTICS.REQUEST_UNRESOLVED, "Request must be resolved before execution preparation.")] };
    }
    const packageValidation = validateProductionSceneReferencePackage(referencePackage);
    if (!packageValidation.valid) return { ok: false, code: PRODUCTION_SCENE_RENDERER_DIAGNOSTICS.REFERENCE_PACKAGE_INVALID, diagnostics: packageValidation.errors };
    if (referencePackage.sceneRenderRequestId !== request.sceneRenderRequestId) {
      return { ok: false, code: PRODUCTION_SCENE_RENDERER_DIAGNOSTICS.REFERENCE_PACKAGE_MISMATCH, diagnostics: [createRendererDiagnostic(PRODUCTION_SCENE_RENDERER_DIAGNOSTICS.REFERENCE_PACKAGE_MISMATCH, "Reference package does not match request.")] };
    }
    let yimmaCharacterResolution = null;
    if (prepareOptions.yimmaCharacterState) {
      yimmaCharacterResolution = resolveProductionYimmaCharacterLayer(characterEngine, prepareOptions.yimmaCharacterState, {
        sceneId: request.sceneId,
        sceneIndex: request.sceneIndex,
        previousResolvedState: prepareOptions.previousYimmaCharacterState || null,
      });
      if (!yimmaCharacterResolution.resolved) {
        return { ok: false, code: yimmaCharacterResolution.code || "PRODUCTION_YIMMA_CHARACTER_STATE_NOT_READY", diagnostics: yimmaCharacterResolution.diagnostics || [] };
      }
    }
    const executionRequest = buildProductionSceneExecutionRequest(request, referencePackage, {
      ...prepareOptions,
      yimmaCharacterLayer: yimmaCharacterResolution?.layer || null,
    });
    const generationSpec = buildProductionScenePromptSpec(executionRequest);
    return {
      ok: true,
      request,
      referencePackage,
      yimmaCharacterLayer: yimmaCharacterResolution?.layer || null,
      executionRequest,
      generationSpec,
      diagnostics: [createRendererDiagnostic(PRODUCTION_SCENE_RENDERER_DIAGNOSTICS.READY_FOR_EXECUTION, "Production scene execution specification is ready.")],
    };
  }

  async function renderScene(request, referencePackage, renderOptions = {}) {
    const prepared = prepareSceneExecution(request, referencePackage, renderOptions);
    if (!prepared.ok) return prepared;
    const providerResult = await providerBridge.execute(prepared.executionRequest, prepared.generationSpec);
    if (!providerResult.ok) return { ...providerResult, prepared };
    const result = normalizeProductionSceneRenderResult(providerResult.rawExecutionResult, {
      request,
      referencePackage,
      executionRequest: prepared.executionRequest,
      providerProfileId: providerResult.selectedProviderProfileId,
      diagnostics: providerResult.diagnostics,
      now: renderOptions.now,
      createdAt: prepared.executionRequest.preparedAt,
    });
    const identityDiagnostic = buildCharacterIdentityDiagnostic({ result, executionRequest: prepared.executionRequest });
    result.identityDiagnosticId = identityDiagnostic.identityDiagnosticId;
    if (renderOptions.persist !== false) {
      artifactRepository.persistPreparedExecution(prepared);
      artifactRepository.persistRenderResult(result);
      artifactRepository.persistIdentityDiagnostic(identityDiagnostic);
    }
    return { ok: true, result, identityDiagnostic, prepared };
  }

  function normalizeRenderResult(rawExecutionResult, context) {
    return normalizeProductionSceneRenderResult(rawExecutionResult, context);
  }

  function persistRenderResult(result) {
    return artifactRepository.persistRenderResult(result);
  }

  function explain(resultId) {
    return artifactRepository.explain(resultId);
  }

  return { validateRequest, prepareSceneExecution, renderScene, normalizeRenderResult, persistRenderResult, explain, providerBridge, artifactRepository, characterEngine };
}

const defaultRenderer = createProductionSceneRenderer();

module.exports = {
  createProductionSceneRenderer,
  validateRequest: defaultRenderer.validateRequest,
  prepareSceneExecution: defaultRenderer.prepareSceneExecution,
  renderScene: defaultRenderer.renderScene,
  normalizeRenderResult: defaultRenderer.normalizeRenderResult,
  persistRenderResult: defaultRenderer.persistRenderResult,
  explain: defaultRenderer.explain,
};
