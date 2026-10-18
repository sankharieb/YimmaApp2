"use strict";
const { runAdaptiveLearningTests } = require("../tests/adaptive-learning/adaptive-learning.test");
try { runAdaptiveLearningTests(); console.log("Adaptive learning foundation contract tests PASS"); }
catch (error) { console.error("Adaptive learning foundation contract tests FAIL"); console.error(error instanceof Error ? error.stack || error.message : error); process.exit(1); }
