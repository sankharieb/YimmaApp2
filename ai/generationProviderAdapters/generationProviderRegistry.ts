import { falGenerationAdapter } from "./falGenerationAdapter";
import { openaiGenerationAdapter } from "./openaiGenerationAdapter";
import { replicateGenerationAdapter } from "./replicateGenerationAdapter";
import { runpodGenerationAdapter } from "./runpodGenerationAdapter";
import { yimmaGpuWorkerAdapter } from "./yimmaGpuWorkerAdapter";
import type {
  GenerationProviderAdapter,
  GenerationProviderPayloadEnvelope,
  GenerationRequest,
  GenerationServiceProvider,
} from "../../types/generation-service";

const generationProviderAdapters: Record<
  Exclude<GenerationServiceProvider, "manual">,
  GenerationProviderAdapter
> = {
  openai: openaiGenerationAdapter,
  replicate: replicateGenerationAdapter,
  fal: falGenerationAdapter,
  runpod: runpodGenerationAdapter,
  yimma_gpu_worker: yimmaGpuWorkerAdapter,
};

export function getGenerationProviderAdapter(
  provider: Exclude<GenerationServiceProvider, "manual">
): GenerationProviderAdapter {
  return generationProviderAdapters[provider];
}

export function buildProviderPayload(
  request: GenerationRequest,
  provider: Exclude<GenerationServiceProvider, "manual">
): GenerationProviderPayloadEnvelope {
  return getGenerationProviderAdapter(provider).buildPayload(request);
}
