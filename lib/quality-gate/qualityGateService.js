"use strict";

const { createQualityAssessment } = require("./qualityAssessment");

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function createQualityGateService() {
  function assess(providerExecutionResult, providerExecutionPlan) {
    const qualityAssessment = createQualityAssessment(providerExecutionResult, providerExecutionPlan);
    return {
      ...clone(providerExecutionResult),
      qualityAssessment,
    };
  }

  return {
    assess,
  };
}

module.exports = {
  createQualityGateService,
};

