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
    id: uid("provider_request_leonardo"),
    provider: "leonardo",
    promptBundleId,
    promptId: prompt.id,
    requestType: mapRequestType(prompt.promptType),
    translatedPrompt: cleanText(
      `Leonardo educational render request for Yimma. Preserve the educational objective "${prompt.educationalObjective}". ` +
        `Keep the visual focus on ${prompt.visualFocus}. Show Yimma performing ${prompt.teachingAction}. ` +
        `Maintain mascot consistency with the same Yimma appearance, same colors, same proportions, same personality, and same educational tone. ` +
        `Use the environment ${prompt.environmentRules.location} with only relevant elements such as ${prompt.environmentRules.mustInclude.join(", ")}. ` +
        `Preserve autism-friendly rules: simple scene, limited distractions, one learning objective, one action at a time, visual clarity, predictable environment, positive reinforcement. ` +
        `Quality guardrails: ${prompt.qualityGuardrails.join("; ")}. Base prompt: ${prompt.providerNeutralPrompt}.`,
      1200
    ),
    providerSettings: {
      providerIntent: "educational_visual_translation",
      outputMode: mapRequestType(prompt.promptType),
      visualPriority: prompt.visualFocus,
      tone: prompt.emotionalTone,
      lowStimulus: true,
      preserveMascotConsistency: true,
    },
    qualityGuards: [
      ...prompt.qualityGuardrails,
      "preserve educational objective",
      "preserve focus object",
      "preserve mascot consistency",
      "preserve autism-friendly rules",
    ],
  };
}

export const leonardoAdapter: ProviderAdapter = {
  provider: "leonardo",
  translatePrompt,
  translateBundle(promptBundleId, _title, prompts) {
    return prompts.map((prompt) => translatePrompt(promptBundleId, prompt));
  },
};
