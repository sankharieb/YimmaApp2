"use strict";

const XPU_STATUS = Object.freeze({ QUALIFIED: "XPU_CONTROLNET_API_COMPATIBLE", INCOMPATIBLE: "XPU_CONTROLNET_API_INCOMPATIBLE", UNRESOLVED: "XPU_CONTROLNET_COMPATIBILITY_UNRESOLVED" });

function classifyXpuProbe(probe) {
  if (!probe?.torchImport) return XPU_STATUS.UNRESOLVED;
  if (!probe.xpuExists || !probe.xpuAvailable || probe.deviceCount < 1 || !probe.tensorAllocation || !probe.arithmetic || !probe.synchronization) return XPU_STATUS.INCOMPATIBLE;
  if (!probe.controlNetModelAvailable || !probe.pipelineAvailable) return XPU_STATUS.INCOMPATIBLE;
  return XPU_STATUS.QUALIFIED;
}

function createSd15XpuControlNetAdapter(probe) {
  const status = classifyXpuProbe(probe);
  return {
    adapterId: "sd15_xpu_controlnet_adapter_v1",
    backend: "pytorch_xpu",
    controlMechanism: "diffusers_controlnet",
    supportedChannels: { POSE: status === XPU_STATUS.QUALIFIED ? "DIRECT" : "DEFERRED_UNSUPPORTED_BY_CURRENT_EXECUTOR", DEPTH: status === XPU_STATUS.QUALIFIED ? "DIRECT" : "DEFERRED_UNSUPPORTED_BY_CURRENT_EXECUTOR" },
    prepareExecution({ source }) {
      if (status !== XPU_STATUS.QUALIFIED) throw new Error(`XPU_CONTROLNET_EXECUTION_UNAVAILABLE:${status}`);
      if (!source?.revision || !source?.license) throw new Error("CONTROL_MODEL_PROVENANCE_BLOCKED");
      return { pipelineClass: "diffusers.StableDiffusionControlNetPipeline", controlClass: "diffusers.ControlNetModel", device: "xpu", inferenceAuthorized: false };
    },
  };
}

module.exports = { XPU_STATUS, classifyXpuProbe, createSd15XpuControlNetAdapter };
