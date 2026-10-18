"use strict";

const { synthesizeAdaptiveLearningPlan } = require("../planning/adaptiveLearningPlanSynthesizer");
const { buildPlanningScenarios } = require("../planning/planningFixtures");

function bridgeInput(planningInput, extra = {}) { return Object.freeze({ adaptiveLearningPlan: synthesizeAdaptiveLearningPlan(planningInput), learningGoal: planningInput.learningGoal, ...extra }); }
function buildLessonIntentScenarios() {
  const source = buildPlanningScenarios();
  return Object.freeze({
    brushFade: bridgeInput(source.brushFade), brushNew: bridgeInput(source.brushNew), brushGeneralization: bridgeInput(source.brushGeneralization), brushRegression: bridgeInput(source.brushRegression), additionBeginner: bridgeInput(source.additionBeginner), additionRetrieval: bridgeInput(source.additionRetrieval), algebraPrerequisite: bridgeInput(source.algebraPrerequisite), algebraMisconception: bridgeInput(source.algebraMisconception), interview: bridgeInput(source.interviewGeneralization), relationship: bridgeInput(source.relationship), maintenance: bridgeInput(source.maintenance), humanReview: bridgeInput(source.humanReview),
  });
}

module.exports = { buildLessonIntentScenarios };
