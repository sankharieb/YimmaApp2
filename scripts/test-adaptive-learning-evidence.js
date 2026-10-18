"use strict";
const { runEvidenceSpineTests } = require("../tests/adaptive-learning/evidence-spine.test");
try { runEvidenceSpineTests(); console.log("Adaptive learning evidence spine tests PASS"); }
catch (error) { console.error("Adaptive learning evidence spine tests FAIL"); console.error(error instanceof Error ? error.stack || error.message : error); process.exit(1); }
