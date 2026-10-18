function planMotion(analysis, family, scenePlan) {
  const familyPlan =
    typeof family.planMotion === "function" ? family.planMotion(analysis, scenePlan) : {};
  return {
    durationMs: Number(familyPlan.durationMs || 6500),
    loop: familyPlan.loop !== false,
    style: familyPlan.style || "gentle_reveal",
    motions: Array.isArray(familyPlan.motions) ? familyPlan.motions : [],
  };
}

module.exports = {
  planMotion,
};
