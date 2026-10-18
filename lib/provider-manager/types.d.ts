export type ProviderExecutionStatus =
  | "PLANNED"
  | "INELIGIBLE"
  | "REQUIRES_FALLBACK"
  | "REQUIRES_MANUAL_REVIEW";

export interface ProviderManagerService {
  registerProviderProfile(profile: object): object;
  listProviderProfiles(): object[];
  getProviderProfile(profileId: string): object;
  resolveRequiredCapabilities(renderPlan: object, renderRequest: object): object;
  findEligibleProviders(renderPlan: object, renderRequest: object): object[];
  rankEligibleProviders(renderPlan: object, renderRequest: object, options?: object): object[];
  generateProviderExecutionPlan(renderPlan: object, renderRequest: object, options?: object): object;
  generateProviderFallbackPlan(executionPlan: object, reason: string): object;
  validateProviderExecutionPlan(executionPlan: object): object;
  explainProviderDecision(executionPlanId: string): object;
}
