"use strict";

const { SCAFFOLDING_LEVELS, GENERALIZATION_DIMENSIONS } = require("../constants");
const { PERFORMANCE_EVIDENCE_TYPES } = require("./derivationConstants");
const SUCCESS_VALUES = new Set(["CORRECT", "OBSERVED_SUCCESS", "SUCCESSFUL"]);
const FAILURE_VALUES = new Set(["INCORRECT", "OBSERVED_FAILURE", "UNSUCCESSFUL"]);
const promptRank = (value) => SCAFFOLDING_LEVELS.indexOf(value);
const isSuccess = (item) => SUCCESS_VALUES.has(item.correctness) || SUCCESS_VALUES.has(item.completionQuality);
const isFailure = (item) => FAILURE_VALUES.has(item.correctness) || FAILURE_VALUES.has(item.completionQuality);
const isPerformance = (item) => PERFORMANCE_EVIDENCE_TYPES.includes(item.evidenceType) && !["EXPOSURE", "SESSION_COMPLETION"].includes(item.evidenceType);
const isExplicitIndependent = (item) => item.evidenceType === "INDEPENDENT_PERFORMANCE" && item.independenceLevel === "INDEPENDENT" && item.promptLevel === "INDEPENDENT";
const typedNovelDimensions = (item) => (item.generalizationDimensions || []).filter((entry) => GENERALIZATION_DIMENSIONS.includes(entry.dimension) && entry.isNovel === true);
module.exports = { promptRank, isSuccess, isFailure, isPerformance, isExplicitIndependent, typedNovelDimensions };
