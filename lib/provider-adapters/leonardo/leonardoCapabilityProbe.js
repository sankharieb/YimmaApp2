"use strict";

const CAPABILITY_STATES = Object.freeze(["SUPPORTED", "UNSUPPORTED", "UNKNOWN", "PARTIALLY_SUPPORTED", "REQUIRES_LIVE_PROBE"]);

const DOCUMENTATION_SOURCES = Object.freeze([
  { id: "create_generation", url: "https://docs.leonardo.ai/v1.0/reference/creategeneration", verifiedAt: "2026-08-08" },
  { id: "canvas_inpainting", url: "https://docs.leonardo.ai/docs/generate-images-using-canvas-inpainting", verifiedAt: "2026-08-08" },
  { id: "image_guidance", url: "https://docs.leonardo.ai/docs/generate-images-using-image-to-image-guidance", verifiedAt: "2026-08-08" },
  { id: "get_generation", url: "https://docs.leonardo.ai/v1.0/reference/getgenerationbyid", verifiedAt: "2026-08-08" },
  { id: "api_faq", url: "https://docs.leonardo.ai/docs/api-faq", verifiedAt: "2026-08-08" },
  { id: "api_errors", url: "https://docs.leonardo.ai/v1.0/docs/api-error-messages", verifiedAt: "2026-08-08" },
]);

function capability(status, evidence, constraints = []) {
  if (!CAPABILITY_STATES.includes(status)) throw new Error(`Invalid capability state: ${status}`);
  return { status, evidence, constraints };
}

function buildLeonardoCapabilityAudit() {
  return {
    contractName: "ProviderCharacterPreservationCapabilityAudit",
    schemaVersion: "1.0.0",
    providerCandidate: "leonardo",
    researchDate: "2026-08-08",
    evidenceMode: "OFFICIAL_DOCUMENTATION_ONLY",
    networkProbePerformed: false,
    safeCapabilityEndpointAvailable: false,
    requiredCapabilities: {
      characterReference: capability("SUPPORTED", ["image_guidance"]),
      strongCharacterConsistency: capability("PARTIALLY_SUPPORTED", ["image_guidance"], ["Character Reference does not guarantee exact replication"]),
      subjectSpecificEdit: capability("PARTIALLY_SUPPORTED", ["canvas_inpainting"], ["requires an externally authored mask"]),
      maskedImageEdit: capability("SUPPORTED", ["canvas_inpainting"]),
      identityConditioning: capability("PARTIALLY_SUPPORTED", ["image_guidance"], ["reference conditioning is model-specific"]),
      poseConditioning: capability("PARTIALLY_SUPPORTED", ["image_guidance"], ["model-specific and incompatible with the required combined workflow"]),
      compositionPreservation: capability("PARTIALLY_SUPPORTED", ["canvas_inpainting"], ["exact preservation outside the mask is unverified"]),
      referenceStrengthControl: capability("SUPPORTED", ["image_guidance"]),
    },
    capabilities: {
      imageToImage: capability("SUPPORTED", ["create_generation", "image_guidance"], ["uploaded init image ID required"]),
      maskedEdit: capability("SUPPORTED", ["canvas_inpainting"], ["white editable area on black mask", "mask and source dimensions must match", "dimensions divisible by 8"]),
      subjectSpecificEdit: capability("PARTIALLY_SUPPORTED", ["canvas_inpainting"], ["requires an externally authored source-aligned subject mask"]),
      characterReference: capability("SUPPORTED", ["image_guidance"], ["model-specific Character Reference preprocessor"]),
      characterReferenceStrength: capability("SUPPORTED", ["image_guidance"], ["Low, Mid, High for Character Reference"]),
      imageGuidance: capability("SUPPORTED", ["image_guidance"], ["uploaded or generated reference IDs"]),
      poseGuidance: capability("PARTIALLY_SUPPORTED", ["image_guidance"], ["model-specific; documented for SDXL but not Phoenix"]),
      preserveOutsideMask: capability("PARTIALLY_SUPPORTED", ["canvas_inpainting"], ["mask semantics are documented; exact pixel preservation is not guaranteed"]),
      compositionPreservation: capability("PARTIALLY_SUPPORTED", ["canvas_inpainting"], ["init strength controls inpainting; production-level invariance is unverified"]),
      multipleSimultaneousReferences: capability("PARTIALLY_SUPPORTED", ["image_guidance"], ["multiple ControlNets supported only for compatible model/preprocessor combinations"]),
      outputDimensions: capability("SUPPORTED", ["create_generation", "canvas_inpainting"], ["32..1536 and divisible by 8", "source and mask dimensions must match", "upscaling can change final dimensions"]),
      transparentAlphaMask: capability("UNKNOWN", ["canvas_inpainting"], ["PNG is accepted, but documentation specifies white-on-black masks and does not define alpha-channel mask semantics"]),
      asynchronousExecution: capability("SUPPORTED", ["api_faq", "get_generation"], ["generation may remain PENDING"]),
      resultRetrieval: capability("SUPPORTED", ["get_generation"], []),
      generationId: capability("SUPPORTED", ["create_generation", "get_generation"], []),
      moderationFailures: capability("SUPPORTED", ["api_errors"], ["requests can fail content moderation"]),
    },
    combinations: {
      imageToImageAndCharacterReference: capability("PARTIALLY_SUPPORTED", ["image_guidance"], ["documented for compatible models"]),
      maskedEditAndCharacterReference: capability("UNSUPPORTED", ["canvas_inpainting"], ["Canvas documentation says parameters outside its listed inpainting set are incompatible; Character Reference is not in that set"]),
      maskedEditAndPoseGuidance: capability("UNSUPPORTED", ["canvas_inpainting"], ["Pose ControlNet is not in the documented compatible Canvas inpainting parameter set"]),
      characterReferenceAndPoseGuidance: capability("UNSUPPORTED", ["image_guidance"], ["image-to-image with multiple ControlNets is documented as incompatible with most SDXL models except Style and Character Reference"]),
      requiredYimmaPreservationWorkflow: capability("UNSUPPORTED", ["canvas_inpainting", "image_guidance"], ["no documented single request combines mask, strong Character Reference, pose guidance, and composition preservation"]),
    },
    providerCandidateStatus: "BLOCKED",
    blockers: [
      "LEONARDO_CHARACTER_REFERENCE_MASK_COMBINATION_UNSUPPORTED",
      "LEONARDO_POSE_GUIDANCE_INCOMPATIBLE",
      "LEONARDO_COMPOSITION_PRESERVATION_UNVERIFIED",
    ],
    sources: DOCUMENTATION_SOURCES.map((source) => ({ ...source })),
  };
}

function probeLeonardoCharacterPreservationCapabilities() {
  return buildLeonardoCapabilityAudit();
}

module.exports = { CAPABILITY_STATES, DOCUMENTATION_SOURCES, buildLeonardoCapabilityAudit, probeLeonardoCharacterPreservationCapabilities };
