"use strict";

const { deepFreeze } = require("../contracts");
function evaluateReinforcementPolicy({ policyType, evidence = [] }) {
  if (!['EPISODE_CLOSURE', 'LEARNER_PERFORMANCE_REINFORCEMENT'].includes(policyType)) throw new Error("UNSUPPORTED_REINFORCEMENT_POLICY");
  const performance = evidence.filter((item) => !["EXPOSURE", "SESSION_COMPLETION"].includes(item.evidenceType) && /SUCCESS|CORRECT/.test(`${item.correctness} ${item.completionQuality}`));
  return deepFreeze({ policyType, allowed: policyType === "EPISODE_CLOSURE" || performance.length > 0, impliesLearnerSuccess: policyType === "LEARNER_PERFORMANCE_REINFORCEMENT" && performance.length > 0, supportingEvidenceIds: performance.map((x) => x.evidenceId), productionActive: false });
}
module.exports = { evaluateReinforcementPolicy };
