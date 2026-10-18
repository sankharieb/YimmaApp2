"use strict";

const { REINFORCEMENT_TYPES, REINFORCEMENT_TIMING } = require("./types");

function findAdaptiveDifficulty(context) {
  const entries = Array.isArray(context.growthPlan.adaptiveDifficulty) ? context.growthPlan.adaptiveDifficulty : [];
  return entries.find((entry) => entry.skillId === context.objective.skillId) || null;
}

function generateReinforcementPlan(context) {
  const reinforcementProfile = context.developmentSnapshot.reinforcementProfile || {};
  const effectiveReinforcers = reinforcementProfile.effectiveReinforcers || [];
  const preferredReinforcer = effectiveReinforcers[0] || null;
  const adaptiveDifficulty = findAdaptiveDifficulty(context);
  const challengeHigh =
    context.prerequisiteStatus.overallStatus !== "clear" ||
    ["simplify", "pause_new_learning"].includes(adaptiveDifficulty?.recommendation);

  const reinforcementType = preferredReinforcer?.category && Object.values(REINFORCEMENT_TYPES).includes(preferredReinforcer.category)
    ? preferredReinforcer.category
    : REINFORCEMENT_TYPES.SOCIAL;
  const timing = challengeHigh ? REINFORCEMENT_TIMING.AFTER_EACH_SUCCESS : REINFORCEMENT_TIMING.ADAPTIVE;
  const frequency = challengeHigh ? "high_support" : "moderate_support";
  const fadingPlan = challengeHigh
    ? [
        "Begin with immediate calm reinforcement after meaningful success.",
        "Fade to every other success once the learner stays regulated.",
        "Move toward completion-based reinforcement when independence improves.",
      ]
    : [
        "Use reinforcement after meaningful successes rather than every step.",
        "Fade verbal praise as independence becomes consistent.",
      ];
  const rationale = [
    preferredReinforcer
      ? `Selected ${reinforcementType} because it is already effective for this learner.`
      : "Selected social reinforcement as the safest default reinforcement type.",
    challengeHigh
      ? "Increased reinforcement frequency because today's lesson still requires support."
      : "Kept reinforcement adaptive so the lesson can support independence growth.",
  ];

  return {
    reinforcementType,
    timing,
    frequency,
    fadingPlan,
    rationale,
    reason: rationale,
  };
}

module.exports = {
  generateReinforcementPlan,
};
