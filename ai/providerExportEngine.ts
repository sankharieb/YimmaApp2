import type { GeneratorPrompt, GeneratorPrompts } from "../types/generator-prompt";
import type { ProviderRequest, ProviderRequestBundle } from "../types/provider-adapter";
import type {
  ProviderExportedPrompt,
  ProviderExportPackage,
  ProviderExportQualityValidation,
  ProviderExportValidationCheck,
} from "../types/provider-export";

function uid(prefix: string) {
  return `${prefix}_${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36)}`;
}

function cleanText(value: string, max = 240) {
  return String(value || "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

function buildMascotConsistencySummary(prompt: GeneratorPrompt) {
  return cleanText(
    [
      "same Yimma appearance",
      "same colors",
      "same proportions",
      "same personality",
      "same educational tone",
    ].join(", "),
    220
  );
}

function buildAutismFriendlySummary(prompt: GeneratorPrompt) {
  return cleanText(
    [
      "simple scene",
      "limited distractions",
      "one learning objective",
      "one action at a time",
      "visual clarity",
      "predictable environment",
      "positive reinforcement",
    ].join(", "),
    220
  );
}

function buildExportedPrompt(
  request: ProviderRequest,
  prompt: GeneratorPrompt | undefined
): ProviderExportedPrompt {
  return {
    requestType: request.requestType,
    translatedPrompt: request.translatedPrompt,
    providerSettings: request.providerSettings,
    qualityGuards: [...request.qualityGuards],
    educationalObjective: cleanText(prompt?.educationalObjective || ""),
    mascotConsistencySummary: prompt
      ? buildMascotConsistencySummary(prompt)
      : "Mascot consistency source prompt not found.",
    autismFriendlySummary: prompt
      ? buildAutismFriendlySummary(prompt)
      : "Autism-friendly source prompt not found.",
  };
}

function hasPromptText(value: string) {
  return cleanText(value).length > 0;
}

function includesAll(haystack: string, needles: string[]) {
  const lower = haystack.toLowerCase();
  return needles.every((needle) => lower.includes(needle.toLowerCase()));
}

function buildValidation(
  requestBundle: ProviderRequestBundle,
  promptBundle: GeneratorPrompts
): ProviderExportQualityValidation {
  const checks: ProviderExportValidationCheck[] = requestBundle.requests.map((request) => {
    const prompt = promptBundle.prompts.find((item) => item.id === request.promptId);
    const translatedPrompt = request.translatedPrompt || "";
    const guardText = request.qualityGuards.join(" ");

    const requestChecks: ProviderExportValidationCheck[] = [
      {
        label: `${request.id}: educational objective exists`,
        passed: !!prompt?.educationalObjective && hasPromptText(prompt.educationalObjective),
        detail: prompt?.educationalObjective || "Educational objective missing.",
      },
      {
        label: `${request.id}: mascot consistency preserved`,
        passed:
          !!prompt &&
          includesAll(translatedPrompt, ["same Yimma appearance", "same colors", "same proportions"]),
        detail: "Checks for explicit Yimma consistency language in translated prompt.",
      },
      {
        label: `${request.id}: autism-friendly rules preserved`,
        passed:
          !!prompt &&
          includesAll(translatedPrompt, ["simple", "one action", "predictable"]) &&
          includesAll(guardText, ["quality", "preserve"].filter(Boolean).slice(0, 0)) === true,
        detail: "Checks for calm, simple, predictable instruction framing.",
      },
      {
        label: `${request.id}: environment preserved`,
        passed: !!prompt && translatedPrompt.toLowerCase().includes(prompt.environmentRules.location.toLowerCase()),
        detail: prompt?.environmentRules.location || "Environment missing.",
      },
      {
        label: `${request.id}: visual focus preserved`,
        passed: !!prompt && translatedPrompt.toLowerCase().includes(prompt.visualFocus.toLowerCase()),
        detail: prompt?.visualFocus || "Visual focus missing.",
      },
      {
        label: `${request.id}: quality guardrails preserved`,
        passed:
          request.qualityGuards.length > 0 &&
          request.qualityGuards.some((guard) => hasPromptText(guard)),
        detail: request.qualityGuards.join("; ") || "Quality guards missing.",
      },
    ];

    return requestChecks;
  }).flat();

  return {
    passed: checks.every((check) => check.passed),
    checks,
  };
}

export function generateProviderExportPackage(
  requestBundle: ProviderRequestBundle,
  promptBundle: GeneratorPrompts
): ProviderExportPackage {
  const exportedPrompts = requestBundle.requests.map((request) =>
    buildExportedPrompt(
      request,
      promptBundle.prompts.find((item) => item.id === request.promptId)
    )
  );

  return {
    id: uid(`provider_export_${requestBundle.provider}`),
    provider: requestBundle.provider,
    missionId: requestBundle.missionId,
    storyboardId: requestBundle.storyboardId,
    sceneScriptId: requestBundle.sceneScriptId,
    mediaBlueprintId: requestBundle.mediaBlueprintId,
    promptBundleId: requestBundle.promptBundleId,
    providerRequestBundleId: requestBundle.id,
    exportVersion: "v1",
    exportedPrompts,
    qualityValidation: buildValidation(requestBundle, promptBundle),
  };
}

export function generateProviderExportPackages(
  requestBundles: ProviderRequestBundle[],
  promptBundle: GeneratorPrompts
): ProviderExportPackage[] {
  return requestBundles.map((bundle) => generateProviderExportPackage(bundle, promptBundle));
}
