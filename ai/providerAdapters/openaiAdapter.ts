import type { GeneratorPrompt } from "../../types/generator-prompt";
import type { ProviderAdapter, ProviderRequest, ProviderRequestType } from "../../types/provider-adapter";

function uid(prefix: string) {
  return `${prefix}_${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36)}`;
}

function cleanText(value: string, max = 900) {
  return String(value || "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

function mapRequestType(promptType: GeneratorPrompt["promptType"]): ProviderRequestType {
  if (promptType === "animation_prompt") return "animation";
  if (promptType === "video_prompt") return "video";
  if (promptType === "narration_prompt") return "narration";
  return "image";
}

function translatePrompt(promptBundleId: string, prompt: GeneratorPrompt): ProviderRequest {
  return {
    id: uid("provider_request_openai"),
    provider: "openai",
    promptBundleId,
    promptId: prompt.id,
    requestType: mapRequestType(prompt.promptType),
    translatedPrompt: cleanText(
      `OpenAI-compatible educational request for Yimma. Preserve the environment ${prompt.environmentRules.location} and keep the visual focus on ${prompt.visualFocus}. ` +
        `Educational objective: ${prompt.educationalObjective}. Teaching action: ${prompt.teachingAction}. ` +
        `Maintain mascot consistency with the same Yimma appearance, same colors, same proportions, same personality, and same educational tone. ` +
        `Keep the scene simple, visually clear, predictable, and supportive. Avoid distractions and preserve these quality guardrails: ${prompt.qualityGuardrails.join("; ")}. ` +
        `Base prompt: ${prompt.providerNeutralPrompt}.`,
      1200
    ),
    providerSettings: {
      providerIntent: "educational_general_translation",
      outputMode: mapRequestType(prompt.promptType),
      environmentPriority: prompt.environmentRules.location,
      visualFocus: prompt.visualFocus,
      preserveMascotConsistency: true,
      preserveQualityGuards: true,
    },
    qualityGuards: [
      ...prompt.qualityGuardrails,
      "preserve environment",
      "preserve mascot consistency",
      "preserve educational objective",
      "preserve visual focus",
    ],
  };
}

export const openaiAdapter: ProviderAdapter = {
  provider: "openai",
  translatePrompt,
  translateBundle(promptBundleId, _title, prompts) {
    return prompts.map((prompt) => translatePrompt(promptBundleId, prompt));
  },
};
