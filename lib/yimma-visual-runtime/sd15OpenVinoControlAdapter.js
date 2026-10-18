"use strict";

const { CHANNELS, CONTROL_STATUS } = require("./structuredControlTranslation");

function createSd15OpenVinoControlAdapter(options = {}) {
  return {
    adapterId: "sd15_openvino_control_adapter",
    adapterVersion: "1.0.0",
    runtimeBackend: "openvino_gpu",
    modelPackageId: "sd15_openvino_int8_official_v1",
    controlModelId: options.controlModelId || "lllyasviel/control_v11p_sd15_openpose",
    supportedChannels: CHANNELS,
    deferredChannels: [],
    unsupportedChannels: [],
    channelCapabilityMatrix(memoryAdmitted) {
      return Object.fromEntries(
        CHANNELS.map((channel) => [
          channel,
          channel === "POSE" && !memoryAdmitted
            ? CONTROL_STATUS.MEMORY_BLOCKED
            : CONTROL_STATUS.TRANSLATION_READY_BUT_NOT_EXECUTED,
        ])
      );
    },
  };
}

module.exports = { createSd15OpenVinoControlAdapter };
