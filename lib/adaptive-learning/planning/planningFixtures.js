"use strict";

const { orchestrateAdaptiveLearning } = require("../orchestrator/adaptiveLearningOrchestrator");
const { buildOrchestratorScenarios } = require("../orchestrator/orchestratorFixtures");

function planningInput(orchestratorInput, extra = {}) { return Object.freeze({ recommendationBundle: orchestrateAdaptiveLearning(orchestratorInput), learningGoal: orchestratorInput.learningGoal, learnerPreferences: orchestratorInput.learnerPreferences, accessibilityConstraints: orchestratorInput.accessibilityConstraints, ...extra }); }
function buildPlanningScenarios() {
  const source = buildOrchestratorScenarios();
  return Object.freeze({
    brushNew: planningInput(source.brushNew),
    brushFade: planningInput(source.brushFade),
    brushGeneralization: planningInput(source.brushContextBound),
    brushRegression: planningInput(source.brushRegression),
    additionBeginner: planningInput(source.additionBeginner),
    additionRetrieval: planningInput(source.additionRetention),
    algebraPrerequisite: planningInput(source.algebraPrerequisite),
    algebraMisconception: planningInput(source.algebraMisconception),
    interviewGeneralization: planningInput(source.interviewLater, { domainMetadata: { presentationMaturity: "VOCATIONAL_ADULT_APPROPRIATE" } }),
    relationship: planningInput(source.relationship, { domainMetadata: { presentationMaturity: "MATURE_RELATIONSHIP_JUDGMENT" } }),
    maintenance: planningInput(source.maintenance),
    humanReview: planningInput(source.relationship, { domainMetadata: { presentationMaturity: "MATURE_RELATIONSHIP_JUDGMENT" } }),
  });
}

module.exports = { buildPlanningScenarios };
