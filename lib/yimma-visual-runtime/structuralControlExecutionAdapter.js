"use strict";

const EXECUTION_STATUS = Object.freeze({ AVAILABLE: "AVAILABLE", NOT_AVAILABLE: "NOT_AVAILABLE", PARTIAL: "PARTIAL", UNSUPPORTED: "UNSUPPORTED" });
const CHANNEL_MAPPING = Object.freeze({
  ENTITY_REGION: { mode: "DIRECT", artifact: "binary_region_mask", reason: "OpenVINO inpainting accepts a deterministic mask image." },
  POSE: { mode: "UNSUPPORTED", artifact: null, reason: "The installed OpenVINO runtime exposes no ControlNet control-image input." },
  DEPTH: { mode: "UNSUPPORTED", artifact: null, reason: "No installed depth-conditioned OpenVINO diffusion API was found." },
  ATTENTION: { mode: "ADAPTED", artifact: "attention_region_mask", reason: "A deterministic attention region can constrain an inpainting mask, not latent attention weights." },
  CONTACT_MAP: { mode: "ADAPTED", artifact: "contact_region_mask", reason: "Effective contact regions can be deterministically merged into an inpainting mask." },
});

function createStructuralControlExecutionAdapter(options = {}) {
  const inventory = options.inventory || {};
  const inpaint = inventory.capabilities?.find((item) => item.id === "ov_stable_diffusion_inpaint_pipeline");
  const available = inpaint?.status === EXECUTION_STATUS.AVAILABLE;
  return {
    adapterId: "openvino_inpaint_mask_structural_control_v1",
    adapterVersion: "1.0.0",
    backend: "openvino_gpu",
    controlMechanism: "openvino_inpainting_mask",
    supportedChannels: CHANNEL_MAPPING,
    promptOnlyFallbackAllowed: false,
    prepareControlArtifact(channel, sourceArtifact) {
      const mapping = CHANNEL_MAPPING[channel];
      if (!mapping || mapping.mode === "UNSUPPORTED") throw new Error(`STRUCTURAL_CHANNEL_UNSUPPORTED:${channel}`);
      if (!sourceArtifact) throw new Error(`STRUCTURAL_CONTROL_ARTIFACT_REQUIRED:${channel}`);
      return { channel, mapping, sourceDeterministicHash: sourceArtifact.deterministicHash || null, deterministic: true };
    },
    prepareExecution({ controlArtifact, modelSource }) {
      if (!available) throw new Error("OPENVINO_INPAINT_EXECUTION_API_UNAVAILABLE");
      if (!modelSource?.revision || !modelSource?.license) throw new Error("STRUCTURAL_CONTROL_MODEL_PROVENANCE_BLOCKED");
      return {
        expectedPipelineClass: "optimum.intel.OVStableDiffusionInpaintPipeline",
        requiredInputs: ["prompt", "image", "mask_image"],
        controlArtifact,
        device: "GPU",
        executionReadiness: "READY_FOR_SEPARATE_MEMORY_PROBE",
      };
    },
    validateExecutionCompatibility({ modelSource, baseCompatibility, intelGpuCompatible }) {
      const blockers = [];
      if (!available) blockers.push("OPENVINO_INPAINT_EXECUTION_API_UNAVAILABLE");
      if (!modelSource?.revision || !modelSource?.license) blockers.push("CONTROL_MODEL_PROVENANCE_BLOCKED");
      if (!baseCompatibility) blockers.push("BASE_MODEL_COMPATIBILITY_UNRESOLVED");
      if (!intelGpuCompatible) blockers.push("INTEL_GPU_COMPATIBILITY_UNRESOLVED");
      return { compatible: blockers.length === 0, blockers };
    },
  };
}

module.exports = { EXECUTION_STATUS, CHANNEL_MAPPING, createStructuralControlExecutionAdapter };
