"use strict";
const assert = require("assert");
const { XPU_STATUS, classifyXpuProbe, createSd15XpuControlNetAdapter } = require("../../lib/yimma-visual-runtime/xpuControlNetProbe");
const { buildDecision, RESERVE_BYTES } = require("../../scripts/qualify-xpu-control-runtime");
function run() {
  assert.strictEqual(classifyXpuProbe({ torchImport: false }), XPU_STATUS.UNRESOLVED);
  assert.strictEqual(classifyXpuProbe({ torchImport: true, xpuExists: true, xpuAvailable: false, deviceCount: 0 }), XPU_STATUS.INCOMPATIBLE);
  const ready = { torchImport: true, xpuExists: true, xpuAvailable: true, deviceCount: 1, tensorAllocation: true, arithmetic: true, synchronization: true, controlNetModelAvailable: true, pipelineAvailable: true };
  assert.strictEqual(classifyXpuProbe(ready), XPU_STATUS.QUALIFIED);
  const adapter = createSd15XpuControlNetAdapter({ torchImport: false });
  assert.strictEqual(adapter.supportedChannels.POSE, "DEFERRED_UNSUPPORTED_BY_CURRENT_EXECUTOR");
  assert.throws(() => adapter.prepareExecution({ source: { revision: "r", license: "openrail" } }), /UNAVAILABLE/);
  const good = createSd15XpuControlNetAdapter(ready);
  assert.strictEqual(good.prepareExecution({ source: { revision: "r", license: "openrail" } }).inferenceAuthorized, false);
  assert.throws(() => good.prepareExecution({ source: {} }), /PROVENANCE_BLOCKED/);
  const qualified = buildDecision(ready, { status: "PASS" }, { status: "PASS", pipelineConstruction: "PASS", afterCombinedXpuLoad: { availableRamBytes: RESERVE_BYTES } }, false);
  assert.strictEqual(qualified.finalStatus, "XPU_CONTROLNET_EXECUTION_PATH_QUALIFIED");
  assert.strictEqual(qualified.identityConditioningEnabled, false);
  const blocked = buildDecision(ready, { status: "PASS" }, { status: "FAILED", error: "BASE_SOURCE_UNAVAILABLE" }, false);
  assert.strictEqual(blocked.finalStatus, "NO_LOCAL_POSE_CONTROL_EXECUTOR_QUALIFIED");
  assert.strictEqual(blocked.options.OPTION_A_PARTIAL_LOCAL_CONTROL.recommended, true);
  console.log("XPU control runtime probe tests PASS");
}
if (require.main === module) run();
module.exports = { run };
