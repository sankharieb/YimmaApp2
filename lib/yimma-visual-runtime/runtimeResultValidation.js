"use strict";

function validateLockedExecutionState(result) {
  if (result.productionExecutionEnabled !== false) {
    throw new Error("PRODUCTION_EXECUTION_MUST_REMAIN_DISABLED");
  }
  if (result.scene3ExecutionEnabled !== false) {
    throw new Error("SCENE3_EXECUTION_MUST_REMAIN_DISABLED");
  }
  if (result.candidate5GenerationEnabled !== false) {
    throw new Error("CANDIDATE5_GENERATION_MUST_REMAIN_DISABLED");
  }
  return true;
}

module.exports = {
  validateLockedExecutionState,
};
