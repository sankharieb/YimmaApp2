import type { GeneratorPrompts } from "../../types/generator-prompt";
import type { ProviderAdapter, ProviderName, ProviderRequestBundle } from "../../types/provider-adapter";
import { leonardoAdapter } from "./leonardoAdapter";
import { openaiAdapter } from "./openaiAdapter";
import { runwayAdapter } from "./runwayAdapter";

function uid(prefix: string) {
  return `${prefix}_${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36)}`;
}

const registry: Record<ProviderName, ProviderAdapter> = {
  leonardo: leonardoAdapter,
  runway: runwayAdapter,
  openai: openaiAdapter,
};

export function getAdapter(provider: ProviderName): ProviderAdapter {
  return registry[provider];
}

export function getAllAdapters(): ProviderAdapter[] {
  return [registry.leonardo, registry.runway, registry.openai];
}

export function translatePromptBundleForProvider(
  promptBundle: GeneratorPrompts,
  provider: ProviderName
): ProviderRequestBundle {
  const adapter = getAdapter(provider);
  return {
    id: uid(`provider_bundle_${provider}`),
    provider,
    promptBundleId: promptBundle.id,
    missionId: promptBundle.missionId,
    storyboardId: promptBundle.storyboardId,
    sceneScriptId: promptBundle.sceneScriptId,
    mediaBlueprintId: promptBundle.mediaBlueprintId,
    title: `${promptBundle.title} ${provider}`,
    requests: adapter.translateBundle(promptBundle.id, promptBundle.title, promptBundle.prompts),
  };
}

export function translatePromptBundleForAllProviders(
  promptBundle: GeneratorPrompts
): ProviderRequestBundle[] {
  return getAllAdapters().map((adapter) =>
    translatePromptBundleForProvider(promptBundle, adapter.provider)
  );
}
