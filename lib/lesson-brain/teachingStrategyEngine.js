"use strict";

function scoreStrategy(strategyNode, context) {
  let score = 0.4;
  const reasons = [];
  const strategyType = strategyNode.metadata?.strategyType || "teaching";
  const preferredPromptStyles = context.developmentSnapshot.communicationProfile?.preferredPromptStyles || [];
  const receptiveSupportNeeds = context.developmentSnapshot.communicationProfile?.receptiveSupportNeeds || [];
  const transitionTolerance = context.developmentSnapshot.engagementProfile?.transitionTolerance || "medium";
  const sensoryTolerance = context.developmentSnapshot.sensoryProfile?.sensoryLoadTolerance || "medium";

  if (preferredPromptStyles.includes(strategyNode.id)) {
    score += 0.22;
    reasons.push(`${strategyNode.id} matches the learner's preferred prompt style.`);
  }

  if (receptiveSupportNeeds.includes(strategyNode.id)) {
    score += 0.18;
    reasons.push(`${strategyNode.id} directly supports receptive learning needs.`);
  }

  if (strategyType === "teaching") {
    score += 0.15;
    reasons.push(`${strategyNode.id} is a direct teaching strategy for the target skill.`);
  }

  if (strategyType === "prompting" && context.prerequisiteStatus.overallStatus !== "clear") {
    score += 0.16;
    reasons.push(`${strategyNode.id} helps maintain support while prerequisites stabilize.`);
  }

  if (transitionTolerance === "low" && strategyNode.id === "step_by_step_guidance") {
    score += 0.2;
    reasons.push("Step-by-step guidance lowers transition burden for this learner.");
  }

  if (sensoryTolerance !== "high" && strategyNode.id === "visual_modeling") {
    score += 0.12;
    reasons.push("Visual modeling supports low-language, lower-stimulation teaching.");
  }

  if (context.caregiverContext?.preferredLessonStyle?.includes(strategyNode.id)) {
    score += 0.1;
    reasons.push(`${strategyNode.id} aligns with caregiver lesson style preferences.`);
  }

  return {
    strategyId: strategyNode.id,
    score,
    reasons,
  };
}

function selectTeachingStrategy(context) {
  const strategies = context.knowledgeGraphService.getTeachingStrategies(context.objective.skillId);
  if (strategies.length === 0) {
    throw new Error(`No teaching strategies found in Knowledge Graph for ${context.objective.skillId}`);
  }

  const ranked = strategies
    .map((strategy) => ({
      node: strategy,
      ...scoreStrategy(strategy, context),
    }))
    .sort((left, right) => right.score - left.score);

  const primary = ranked[0];
  const secondary = ranked.slice(1, 3);
  const reasons = [
    ...primary.reasons,
    ...secondary.flatMap((entry) => entry.reasons),
  ];

  return {
    primaryStrategyId: primary.strategyId,
    secondaryStrategyIds: secondary.map((entry) => entry.strategyId),
    primaryStrategy: primary.strategyId,
    secondaryStrategy: secondary.map((entry) => entry.strategyId),
    reasons: reasons.length > 0 ? reasons : [`${primary.strategyId} had the strongest graph-aligned instructional fit.`],
    reason: primary.reasons[0] || `${primary.strategyId} is the strongest instructional fit for today's lesson.`,
    graphReferences: ranked.map((entry) => entry.node.id),
  };
}

module.exports = {
  selectTeachingStrategy,
};
