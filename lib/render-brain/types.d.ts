export type RenderMediaType =
  | "STATIC_IMAGE"
  | "IMAGE_SEQUENCE"
  | "SHORT_ANIMATION"
  | "VIDEO"
  | "MULTIMODAL";

export interface RenderBrainService {
  generateRenderPlan(directionBlueprint: object, characterPerformance: object, options?: object): object;
  generateRenderRequest(directionBlueprint: object, characterPerformance: object, options?: object): object;
  selectMediaType(directionBlueprint: object, characterPerformance: object, options?: object): object;
  matchCapabilities(directionBlueprint: object, characterPerformance: object, options?: object): object;
  generateQualityChecks(renderPlan: object, renderRequest: object): object;
  generateFallbackPlan(renderPlanOrContext: object): object;
  createMediaAssetRecord(renderPlan: object, renderRequest: object, qualityReport: object): object;
  validateRenderPlan(renderPlan: object): object;
  explainRenderDecision(renderPlanId: string): object;
}
