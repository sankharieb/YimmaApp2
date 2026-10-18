"use strict";

const { CHANNEL_SUPPORT } = require("./localExecutorCapability");

function buildSd15CandidateReview() {
  return {
    candidateId: "sd15_control_path_v1",
    modelIdentifier: "echarlaix/stable-diffusion-v1-5-openvino",
    revision: "9b7517ede5501c5c1dcf0303fc89b026391832f3",
    modelFamily: "stable_diffusion_1_x",
    source: "huggingface_hub",
    sourceType: "openvino_export_of_sd15",
    sourceReviewNotes:
      "HF model card identifies this repo as a fork/export of runwayml/stable-diffusion-v1-5 for OpenVINO.",
    license: {
      identifier: "creativeml-openrail-m",
      commercialUse: "ALLOWED_WITH_LICENSE_RESTRICTIONS",
      redistribution: "ALLOWED_WITH_LICENSE_RESTRICTIONS",
    },
    expectedDownloadSizeBytes: 4280000000,
    expectedDiskFootprintBytes: 4280000000,
    requiredLibraries: ["openvino", "optimum-intel", "huggingface_hub", "pillow"],
    runtimeBackend: "openvino_gpu",
    precisionStrategy: "fp16",
    compatibility: {
      backend: "openvino_gpu",
      supportedOnWindows11IntelArc: true,
    },
    conditioningChannelSupport: {
      IDENTITY: CHANNEL_SUPPORT.ADAPTED,
      ENTITY_REGION: CHANNEL_SUPPORT.ADAPTED,
      POSE: CHANNEL_SUPPORT.ADAPTED,
      RELATIONSHIP_GRAPH: CHANNEL_SUPPORT.ADAPTED,
      CONTACT_MAP: CHANNEL_SUPPORT.ADAPTED,
      DEPTH: CHANNEL_SUPPORT.ADAPTED,
      ATTENTION: CHANNEL_SUPPORT.ADAPTED,
      CONTINUITY: CHANNEL_SUPPORT.ADAPTED,
      STYLE: CHANNEL_SUPPORT.DIRECT,
      SENSORY: CHANNEL_SUPPORT.DIRECT,
      NEGATIVE_CONSTRAINTS: CHANNEL_SUPPORT.DIRECT,
      OUTPUT_REQUIREMENTS: CHANNEL_SUPPORT.DIRECT,
    },
  };
}

module.exports = {
  buildSd15CandidateReview,
};
