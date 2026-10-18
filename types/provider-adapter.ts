import type { GeneratorPrompt } from "./generator-prompt";

export type ProviderName = "leonardo" | "runway" | "openai";

export type ProviderRequestType = "image" | "animation" | "video" | "narration";

export type ProviderRequest = {
  id: string;
  provider: ProviderName;
  promptBundleId: string;
  promptId: string;
  requestType: ProviderRequestType;
  translatedPrompt: string;
  providerSettings: Record<string, string | number | boolean | string[]>;
  qualityGuards: string[];
};

export type ProviderRequestBundle = {
  id: string;
  provider: ProviderName;
  promptBundleId: string;
  missionId: string;
  storyboardId: string;
  sceneScriptId: string;
  mediaBlueprintId: string;
  title: string;
  requests: ProviderRequest[];
  reuseStatus?: "draft" | "approved";
};

export type ProviderAdapter = {
  provider: ProviderName;
  translatePrompt: (promptBundleId: string, prompt: GeneratorPrompt) => ProviderRequest;
  translateBundle: (promptBundleId: string, title: string, prompts: GeneratorPrompt[]) => ProviderRequest[];
};
