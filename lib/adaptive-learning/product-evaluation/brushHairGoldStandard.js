"use strict";

const { deepFreeze } = require("../contracts");

const BRUSH_HAIR_GOLD_STANDARD = deepFreeze({
  specificationId: "brush_hair_gold_standard_v1",
  status: "PRODUCT_EVALUATION_REFERENCE_ONLY",
  targetSkillId: "brush_hair",
  principle: "Use the least instructional help that allows meaningful learning while preserving accessibility supports.",
  capabilities: [
    { capabilityId: "OBJECT_UNDERSTANDING", concept: "Recognize a hairbrush across representations and distinguish it from non-examples.", evidenceBoundary: "Recognition evidence does not prove motor performance." },
    { capabilityId: "FUNCTION_PURPOSE", concept: "Connect a hairbrush with brushing hair.", evidenceBoundary: "Observable selection or use may be sufficient; abstract explanation is not mandatory." },
    { capabilityId: "BODY_TARGET_LOCATION", concept: "Understand that the brush is used on hair.", evidenceBoundary: "Location language must be semantically explicit." },
    { capabilityId: "ACTION_DIRECTION", concept: "Start appropriately, contact hair, and brush through hair with an appropriate action.", evidenceBoundary: "Recognition does not prove fine-motor execution." },
    { capabilityId: "MODELING", concept: "Observe a demonstration when modeling is indicated.", evidenceBoundary: "Watching is exposure, not performance." },
    { capabilityId: "ACTIVE_PRACTICE", concept: "Receive a meaningful opportunity to respond or perform.", evidenceBoundary: "Session progression is not learner performance." },
    { capabilityId: "PROMPTING", concept: "Use the canonical ordered support hierarchy only.", evidenceBoundary: "Accessibility support is not instructional prompting." },
    { capabilityId: "PROMPT_FADING", concept: "Try one lower support level only when supported by evidence.", evidenceBoundary: "A trial does not commit learner state." },
    { capabilityId: "ERROR_NON_RESPONSE", concept: "Respond to observed difficulty without diagnosis.", evidenceBoundary: "Non-response is an observation, not incompetence." },
    { capabilityId: "CHECK_UNDERSTANDING", concept: "Observe identification, location, action discrimination, or performance.", evidenceBoundary: "Watching alone cannot establish understanding." },
    { capabilityId: "REINFORCEMENT", concept: "Reinforce meaningful learner behavior where appropriate.", evidenceBoundary: "Screen transition is not success evidence." },
    { capabilityId: "GENERALIZATION", concept: "Probe one typed novel dimension while holding others stable.", evidenceBoundary: "One familiar context does not prove transfer." },
    { capabilityId: "RETENTION_MAINTENANCE", concept: "Separate time-delayed evidence from same-session repetition.", evidenceBoundary: "Maintenance need not trigger full reteaching." },
    { capabilityId: "INDEPENDENCE", concept: "Require explicit independent performance evidence.", evidenceBoundary: "Exposure, completion, missing prompt data, and one success do not establish independence." },
  ],
  canonicalPromptLevels: ["FULL_MODEL", "GUIDED_MODEL", "VISUAL_PROMPT", "VERBAL_PROMPT", "MINIMAL_PROMPT", "INDEPENDENT"],
  canonicalGeneralizationDimensions: ["environment", "person", "wording", "materials", "representation", "sequenceVariation", "time"],
});

const CURRENT_BRUSH_HAIR_EPISODE = deepFreeze({
  artifactType: "CURRENT_PRODUCTION_TEACHING_EXPERIENCE_SUMMARY",
  targetSkillId: "brush_hair",
  lessonPurpose: "INTRODUCE_AND_MODEL_TARGET",
  primaryStrategy: "DEMONSTRATION",
  supportingStrategies: ["MODELING", "SEQUENCING"],
  practicePlan: { learnerResponseRequired: false, passiveExposureOnly: true },
  assessmentRequired: false,
  generalizationIncluded: false,
  generalizationVariations: [],
  accessibilityConstraints: [],
  presentationConstraints: {},
  acceptableExperienceModalities: ["VISUAL_EPISODE", "SHORT_ANIMATION"],
  caregiverRoleRequired: false,
  requiresHumanReview: false,
  executionAllowed: true,
  beats: [
    { beat: "INTRODUCE", narration: "This is my hairbrush!" },
    { beat: "PICK_UP", narration: "Let's pick it up." },
    { beat: "PLACE", narration: "Put the brush up here." },
    { beat: "BRUSH", narration: "Brush down... nice and gentle." },
    { beat: "CHECK", narration: "Let's look in the mirror." },
    { beat: "CELEBRATE", narration: "All done! Great job!" },
  ],
  explicitConcepts: ["hairbrush label", "pick up brush", "place brush near hair", "brush downward gently", "look in mirror", "routine completion"],
  impliedConcepts: ["brush purpose", "hair as target location", "appropriate starting position", "successful grooming outcome"],
  unobservedLearnerBehaviors: ["object discrimination", "purpose recognition", "body-location selection", "learner brushing performance", "prompted versus independent performance", "error correction", "generalization", "retention"],
  cannotEstablish: ["understanding", "skill acquisition", "independence", "generalization", "retention", "mastery"],
  missingSemantics: ["explicit learner response opportunity", "recorded prompt level", "observable assessment", "typed transfer probe", "time-separated evidence"],
});

module.exports = { BRUSH_HAIR_GOLD_STANDARD, CURRENT_BRUSH_HAIR_EPISODE };
