function planCommunication(analysis, family, scenePlan) {
  const familyPlan =
    typeof family.planCommunication === "function"
      ? family.planCommunication(analysis, scenePlan)
      : {};
  return {
    title: familyPlan.title || `${scenePlan.heroLabel} Story`,
    storyLine:
      familyPlan.storyLine ||
      `Your ${scenePlan.heroLabel} becomes part of a gentle story world.`,
    promptLine: familyPlan.promptLine || `I drew a ${scenePlan.heroLabel}.`,
  };
}

module.exports = {
  planCommunication,
};
