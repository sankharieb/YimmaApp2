"use strict";

const { GENERALIZATION_DIMENSIONS } = require("../constants");
const { meaningfulPerformance, isSuccess, isFailure } = require("./masteryRules");

function dimensionResults(evidence) {
  const performance = meaningfulPerformance(evidence);
  return GENERALIZATION_DIMENSIONS.map((dimension) => {
    const matches = performance.filter((item) => (item.generalizationDimensions || []).some((entry) => entry.dimension === dimension && entry.isNovel === true));
    const successes = matches.filter(isSuccess);
    const failures = matches.filter(isFailure);
    const partial = matches.filter((item) => !isSuccess(item) && !isFailure(item));
    let result = "NOT_TESTED";
    if (successes.length >= 2) result = "REPEATED_SUCCESS";
    else if (successes.length === 1 && failures.length === 0) result = "SUCCESSFUL";
    else if (successes.length || partial.length) result = "ATTEMPTED_PARTIAL";
    else if (failures.length) result = "ATTEMPTED_UNSUCCESSFUL";
    return { dimension, result, evidenceIds: matches.map((item) => item.evidenceId), successfulEvidenceIds: successes.map((item) => item.evidenceId), failedEvidenceIds: failures.map((item) => item.evidenceId) };
  });
}

module.exports = { dimensionResults };
