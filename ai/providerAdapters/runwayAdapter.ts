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
    id: uid("provider_request_runway"),
    provider: "runway",
    promptBundleId,
    promptId: prompt.id,
    requestType: mapRequestType(prompt.promptType),
    translatedPrompt: cleanText(
      `Runway motion-ready educational request for Yimma. Keep the scene flow simple and predictable in ${prompt.environmentRules.location}. ` +
        `Primary motion or action: ${prompt.teachingAction}. Educational action goal: ${prompt.educationalObjective}. ` +
        `Keep the visual focus on ${prompt.visualFocus} and preserve emotional tone ${prompt.emotionalTone}. ` +
        `Use one clear action at a time and keep the duration around ${prompt.durationSeconds} seconds. ` +
        `Maintain low stimulation, preserve autism-friendly rules, and keep all quality guardrails active: ${prompt.qualityGuardrails.join("; ")}. ` +
        `Base prompt: ${prompt.providerNeutralPrompt}.`,
      1200
    ),
    providerSettings: {
      providerIntent: "educational_motion_translation",
      outputMode: mapRequestType(prompt.promptType),
      motionIntent: prompt.teachingAction,
      durationSeconds: prompt.durationSeconds,
      sceneFlow: "predictable_step_sequence",
      preserveQualityGuards: true,
    },
    qualityGuards: [
      ...prompt.qualityGuardrails,
      "preserve scene flow",
      "preserve motion intent",
      "preserve duration",
      "preserve educational action",
    ],
  };
}

export const runwayAdapter: ProviderAdapter = {
  provider: "runway",
  translatePrompt,
  translateBundle(promptBundleId, _title, prompts) {
    return prompts.map((prompt) => translatePrompt(promptBundleId, prompt));
  },
};
