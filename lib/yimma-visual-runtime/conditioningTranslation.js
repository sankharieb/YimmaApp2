"use strict";

const { buildDeterministicHash } = require("../visual-synthesis-conditioning");
const { CHANNEL_SUPPORT } = require("./localExecutorCapability");

const TRANSLATOR_BY_CHANNEL = Object.freeze({
  IDENTITY: "identity_reference_set",
  ENTITY_REGION: "entity_region_layout_plan",
  POSE: "pose_guidance_plan",
  RELATIONSHIP_GRAPH: "relationship_constraint_bundle",
  CONTACT_MAP: "effective_contact_control_plan",
  DEPTH: "depth_layer_plan",
  ATTENTION: "attention_weight_plan",
  STYLE: "style_constraint_bundle",
  CONTINUITY: "continuity_lock_bundle",
  SENSORY: "sensory_limit_bundle",
  NEGATIVE_CONSTRAINTS: "negative_rule_bundle",
  OUTPUT_REQUIREMENTS: "output_shape_bundle",
});

function createTranslationPlan(conditioningPackage, effectiveContacts, adapter) {
  const requiredChannels = conditioningPackage.capabilityManifest.requiredChannels;
  const channelMapping = requiredChannels.map((channel) => {
    const support = adapter.channelSupport[channel] || CHANNEL_SUPPORT.UNSUPPORTED;
    return {
      channel,
      support,
      translator:
        support === CHANNEL_SUPPORT.UNSUPPORTED ? null : TRANSLATOR_BY_CHANNEL[channel] || "generic_structured_translator",
      deterministicArtifact:
        support === CHANNEL_SUPPORT.UNSUPPORTED ? null : `${TRANSLATOR_BY_CHANNEL[channel] || "generic_structured_translator"}_v1`,
    };
  });

  const translationPlan = {
    contractName: "LocalConditioningTranslationPlan",
    schemaVersion: "1.0.0",
    channelMapping,
    effectiveContactCount: effectiveContacts.effectiveContactCount,
    contactTranslator:
      requiredChannels.includes("CONTACT_MAP") && effectiveContacts.effectiveContactCount > 0
        ? "effective_contact_control_plan"
        : null,
    outputShape: conditioningPackage.outputRequirements.targetDimensions,
    renderStrategy: conditioningPackage.renderStrategy,
  };

  return {
    ...translationPlan,
    translationPlanId: `translation_${buildDeterministicHash(translationPlan).slice(0, 16)}`,
  };
}

module.exports = {
  createTranslationPlan,
};
