"use strict";

const { runNativeProductionFrameEngineTests } = require("../tests/native-production-frame-engine/native-production-frame-engine.test");
const { runEntityOwnershipTests } = require("../tests/native-production-frame-engine/entity-ownership.test");
const { runInteractionPrimitiveTests } = require("../tests/native-production-frame-engine/interaction-primitives.test");
const { runSemanticGeometryTests } = require("../tests/native-production-frame-engine/semantic-geometry.test");
const { runInteractionOcclusionTests } = require("../tests/native-production-frame-engine/interaction-occlusion.test");

Promise.all([runNativeProductionFrameEngineTests(), runEntityOwnershipTests(), runInteractionPrimitiveTests(), runSemanticGeometryTests(), runInteractionOcclusionTests()])
  .then((summaries) => console.log(`Native Production Frame Engine tests PASS (${summaries.reduce((total, summary) => total + summary.assertionCount, 0)} assertions)`))
  .catch((error) => {
    console.error("Native Production Frame Engine tests FAIL");
    console.error(error instanceof Error ? error.stack || error.message : error);
    process.exit(1);
  });
