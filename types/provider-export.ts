import type { ProviderName, ProviderRequestType } from "./provider-adapter";

export type ProviderExportedPrompt = {
  requestType: ProviderRequestType;
  translatedPrompt: string;
  providerSettings: Record<string, string | number | boolean | string[]>;
  qualityGuards: string[];
  educationalObjective: string;
  mascotConsistencySummary: string;
  autismFriendlySummary: string;
};

export type ProviderExportValidationCheck = {
  label: string;
  passed: boolean;
  detail: string;
};

export type ProviderExportQualityValidation = {
  passed: boolean;
  checks: ProviderExportValidationCheck[];
};

export type ProviderExportPackage = {
  id: string;
  provider: ProviderName;
  missionId: string;
  storyboardId: string;
  sceneScriptId: string;
  mediaBlueprintId: string;
  promptBundleId: string;
  providerRequestBundleId: string;
  exportVersion: string;
  exportedPrompts: ProviderExportedPrompt[];
  qualityValidation: ProviderExportQualityValidation;
};
