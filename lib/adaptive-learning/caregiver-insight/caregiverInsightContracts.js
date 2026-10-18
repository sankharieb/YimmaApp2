"use strict";

const { deterministicId } = require("../canonicalSerialization");
const { deepFreeze } = require("../contracts");
const { CAREGIVER_INSIGHT_VERSION } = require("./caregiverInsightConstants");

function createCaregiverLearningInsight(input) {
  const body = { contractName: "CaregiverLearningInsight", contractVersion: CAREGIVER_INSIGHT_VERSION, productionActive: false, persistencePerformed: false, ...JSON.parse(JSON.stringify(input)) };
  body.insightId ||= deterministicId("caregiver_insight", body);
  return deepFreeze(body);
}
function createCaregiverEvidenceRequest(input) {
  const body = { contractName: "CaregiverEvidenceRequest", contractVersion: CAREGIVER_INSIGHT_VERSION, productionActive: false, persistencePerformed: false, ...JSON.parse(JSON.stringify(input)) };
  body.requestId ||= deterministicId("caregiver_evidence_request", body);
  return deepFreeze(body);
}

module.exports = { createCaregiverLearningInsight, createCaregiverEvidenceRequest };
