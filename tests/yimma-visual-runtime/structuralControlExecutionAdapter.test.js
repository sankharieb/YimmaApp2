"use strict";
const assert = require("assert");
const { CHANNEL_MAPPING, createStructuralControlExecutionAdapter } = require("../../lib/yimma-visual-runtime/structuralControlExecutionAdapter");
function inventory(available) { return { capabilities: [{ id: "ov_stable_diffusion_inpaint_pipeline", status: available ? "AVAILABLE" : "NOT_AVAILABLE" }] }; }
function run() {
  assert.strictEqual(CHANNEL_MAPPING.ENTITY_REGION.mode, "DIRECT");
  assert.strictEqual(CHANNEL_MAPPING.POSE.mode, "UNSUPPORTED");
  assert.strictEqual(CHANNEL_MAPPING.ATTENTION.mode, "ADAPTED");
  const adapter = createStructuralControlExecutionAdapter({ inventory: inventory(true) });
  assert.strictEqual(adapter.promptOnlyFallbackAllowed, false);
  assert.strictEqual(adapter.prepareControlArtifact("ENTITY_REGION", { deterministicHash: "x" }).deterministic, true);
  assert.throws(() => adapter.prepareControlArtifact("POSE", { deterministicHash: "x" }), /UNSUPPORTED/);
  assert.throws(() => adapter.prepareExecution({ controlArtifact: {}, modelSource: {} }), /PROVENANCE_BLOCKED/);
  assert.strictEqual(adapter.validateExecutionCompatibility({ modelSource: {}, baseCompatibility: false, intelGpuCompatible: false }).compatible, false);
  const unavailable = createStructuralControlExecutionAdapter({ inventory: inventory(false) });
  assert.throws(() => unavailable.prepareExecution({ controlArtifact: {}, modelSource: { revision: "r", license: "l" } }), /API_UNAVAILABLE/);
  console.log("Structural control execution adapter tests PASS");
}
if (require.main === module) run();
module.exports = { run };
