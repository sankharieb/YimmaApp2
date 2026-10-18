"use strict";

const { createLeonardoClient } = require("./leonardoClient");
const { probeLeonardoCharacterPreservationCapabilities } = require("./leonardoCapabilityProbe");
const { translateLeonardoCharacterPreservationRequest } = require("./leonardoCharacterPreservationTranslator");

function createError(code, message) {
  const error = new Error(message);
  error.code = code;
  return error;
}

function createLeonardoCharacterPreservationAdapter(options = {}) {
  const client = options.client || createLeonardoClient(options);
  return {
    adapterId: "leonardo_character_preservation_adapter_v1",
    candidateStatus: "BLOCKED",
    productionEligible: false,
    capabilityProbeOnly: true,
    supportedCapabilities: ["characterReference", "referenceStrengthControl", "maskedImageEdit", "subjectSpecificEdit", "poseConditioning", "compositionPreservation"],
    probeCapabilities() {
      return probeLeonardoCharacterPreservationCapabilities();
    },
    translate(request, context) {
      return translateLeonardoCharacterPreservationRequest(request, context);
    },
    async executePreservation(request, context = {}) {
      const translation = context.prepared?.translation || translateLeonardoCharacterPreservationRequest(request, context);
      if (!translation.executionReady || translation.mustNotSubmit || !translation.documentedProviderOperations.generationRequest) {
        throw createError(translation.blockers[0] || "LEONARDO_CHARACTER_PRESERVATION_NOT_READY", "Leonardo character preservation is blocked by the capability audit.");
      }
      if (context.executionAuthorized !== true || context.paidGenerationAuthorized !== true) {
        throw createError("LEONARDO_PAID_GENERATION_NOT_AUTHORIZED", "Explicit paid-generation authorization is required.");
      }
      return client.createGeneration(translation.documentedProviderOperations.generationRequest);
    },
  };
}

module.exports = { createLeonardoCharacterPreservationAdapter };
