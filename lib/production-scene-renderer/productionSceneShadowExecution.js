"use strict";

const { createProductionSceneReferenceResolver } = require("./productionSceneReferenceResolver");
const { createProductionSceneRenderer } = require("./productionSceneRenderer");
const { PRODUCTION_SCENE_RENDERER_DIAGNOSTICS, createRendererDiagnostic } = require("./productionSceneRendererDiagnostics");
const { deriveNextSceneContinuityFromResolvedScene } = require("./sceneContinuityState");

function prepareBrushHairShadowExecution(inputRequest, options = {}) {
  let request = JSON.parse(JSON.stringify(inputRequest));
  if (request.teachingAction?.actionSemantic !== "brush_hair" || ![3, 4].includes(request.sceneIndex)) {
    return {
      status: "BLOCKED",
      code: PRODUCTION_SCENE_RENDERER_DIAGNOSTICS.SHADOW_SCENE_UNSUPPORTED,
      diagnostics: [createRendererDiagnostic(PRODUCTION_SCENE_RENDERER_DIAGNOSTICS.SHADOW_SCENE_UNSUPPORTED, "Shadow preparation supports only Brush Hair Scenes 3 and 4.")],
    };
  }
  if (request.sceneIndex === 4 && options.previousSceneResolution) {
    request = deriveNextSceneContinuityFromResolvedScene(request, options.previousSceneResolution);
  }
  const resolver = options.referenceResolver || createProductionSceneReferenceResolver(options);
  const resolution = resolver.resolveProductionSceneReferences(request, options);
  if (!resolution.ok) {
    const firstBlocker = resolution.diagnostics.find(
      (entry) => entry.required === true && entry.code !== "PRODUCTION_REFERENCE_RESOLVED"
    );
    return { status: "BLOCKED", code: firstBlocker?.code || "PRODUCTION_REFERENCE_NOT_FOUND", resolution, diagnostics: resolution.diagnostics };
  }
  const renderer = options.renderer || createProductionSceneRenderer(options);
  const prepared = renderer.prepareSceneExecution(resolution.resolvedRequest, resolution.referencePackage, options);
  if (!prepared.ok) return { status: "BLOCKED", code: prepared.code, resolution, prepared, diagnostics: prepared.diagnostics };
  const provider = renderer.providerBridge.selectProvider(prepared.executionRequest);
  if (!provider.ok) return { status: "PROVIDER_NOT_AVAILABLE", code: provider.code, resolution, prepared, provider, diagnostics: provider.diagnostics };
  return { status: "READY", code: PRODUCTION_SCENE_RENDERER_DIAGNOSTICS.READY_FOR_EXECUTION, resolution, prepared, provider, diagnostics: [] };
}

module.exports = { prepareBrushHairShadowExecution };
