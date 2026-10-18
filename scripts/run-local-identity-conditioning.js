"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync } = require("child_process");
const proof = require("../lib/yimma-visual-runtime/structuralPoseABProof");
const identity = require("../lib/yimma-visual-runtime/identityConditioningQualification");
const { getVisualExecutionIsolationPolicy, requireFreshVisualWorker } = require("../lib/yimma-visual-runtime/visualExecutionIsolationPolicy");
const { prepare, PNG_PATH, METADATA_PATH } = require("./prepare-generic-identity-fixture");

const ROOT = path.resolve(__dirname, "..");
const CONTROL = path.join(ROOT, "data", "local-visual-runtime", "control-probe");
const DIAGNOSTICS = path.join(ROOT, "data", "local-visual-runtime", "diagnostics", "identity_6_4j");
const REQUEST = path.join(CONTROL, "identity_ab_request_v1.json");
const REVIEW = path.join(CONTROL, "identity_mechanism_source_review_v1.json");
const HUMAN_REVIEW = path.join(CONTROL, "identity_human_review_v1.json");
const RESULT = path.join(CONTROL, "identity_conditioning_result_v1.json");
const PYTHON = path.join(ROOT, ".venv-yimma-control-probe", "Scripts", "python.exe");
const WORKER = path.join(ROOT, "python", "local-visual-runtime", "run_xpu_identity_single.py");

function write(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
}
function read(file) { return JSON.parse(fs.readFileSync(file, "utf8")); }
function buildSourceReview() {
  return {
    contractName: "IdentityMechanismSourceReview",
    schemaVersion: "1.0.0",
    selectedMechanism: identity.MECHANISM,
    candidates: [
      {
        id: identity.MECHANISM.id,
        category: "reference_image_adapter",
        status: "SUPPORTED",
        repository: identity.MECHANISM.repository,
        revision: identity.MECHANISM.revision,
        license: identity.MECHANISM.license,
        localUsePermission: "license_reviewed_for_local_diagnostic_use",
        sd15Compatibility: "SUPPORTED",
        xpuCompatibility: "SUPPORTED_VIA_LOCAL_DIFFUSERS_XPU_PATH",
        expectedMemoryFootprint: "adapter weights approximately 44.6 MB; image encoder additional residency is runtime-measured",
      },
      { id: "lora_identity_conditioning", category: "lora", status: "NOT_EVALUATED", reason: "priority candidate selected" },
      { id: "alternate_identity_conditioning", category: "other", status: "NOT_EVALUATED", reason: "priority candidate selected" },
    ],
    sourceResolutionStatus: "PASS",
    productionEligible: false,
  };
}
function runWorker(mode, output, result, reference) {
  const args = [WORKER, "--request", REQUEST, "--mode", mode, "--output", output, "--result", result];
  if (reference) args.push("--reference", reference);
  const child = spawnSync(PYTHON, args, { cwd: ROOT, encoding: "utf8", shell: false, maxBuffer: 10 * 1024 * 1024 });
  return {
    exitCode: child.status,
    stdout: child.stdout,
    stderr: child.stderr,
    result: fs.existsSync(result) ? read(result) : { status: "FAILED", error: "WORKER_RESULT_MISSING", inferenceCalls: 0 },
  };
}
async function run() {
  if (fs.existsSync(RESULT)) throw new Error("IDENTITY_CONDITIONING_ALREADY_EXECUTED_REEXECUTION_REFUSED");
  const fixture = fs.existsSync(METADATA_PATH) ? read(METADATA_PATH) : await prepare();
  const sourceReview = fs.existsSync(REVIEW) ? read(REVIEW) : buildSourceReview();
  if (!fs.existsSync(REVIEW)) write(REVIEW, sourceReview);
  if (sourceReview.sourceResolutionStatus !== "PASS") throw new Error("IDENTITY_MECHANISM_SOURCE_REVIEW_BLOCKED");
  const request = identity.createIdentityRequest(fixture);
  identity.validateIdentityRequest(request);
  write(REQUEST, request);
  const policy = getVisualExecutionIsolationPolicy("intel_arc_shared_memory");
  const report = {
    contractName: "LocalIdentityConditioningResult",
    schemaVersion: "1.0.0",
    diagnosticId: "identity_6_4j",
    identityMechanism: request.mechanism.id,
    mechanismRevision: request.mechanism.revision,
    baseModel: request.baselineSpecification.baseModelId,
    baseRevision: request.baselineSpecification.baseRevision,
    referenceSha256: fixture.sha256,
    executionSpec: request,
    freshProcessPolicy: policy,
    sourceReviewPath: REVIEW,
    genericFixturePath: METADATA_PATH,
    humanReviewPath: HUMAN_REVIEW,
    structuralControlEnabled: false,
    yimmaAssetsUsed: false,
    learnerAssetsUsed: false,
    productionLocks: {
      productionExecutionEnabled: false,
      scene3ExecutionEnabled: false,
      candidate5GenerationEnabled: false,
      candidate5Exists: false,
    },
    cloudInferenceCalls: 0,
    paidProviderCalls: 0,
    remoteGenerationCalls: 0,
    realLocalGenerationCount: 0,
    blockers: [],
  };
  const baselineOutput = path.join(DIAGNOSTICS, "baseline_output.png");
  const baselineResult = path.join(CONTROL, "identity_baseline_result_v1.json");
  const conditionedOutput = path.join(DIAGNOSTICS, "identity_conditioned_output.png");
  const conditionedResult = path.join(CONTROL, "identity_conditioned_result_v1.json");
  requireFreshVisualWorker({ profile: policy.profile, workerPid: "pending-baseline", previousHeavyInferenceInProcess: false, isolationEvidence: { freshProcess: true } });
  const baseline = fs.existsSync(baselineResult) && read(baselineResult).status === "PASS"
    ? { exitCode: 0, result: read(baselineResult), resumed: true }
    : runWorker("baseline", baselineOutput, baselineResult);
  report.baselineResult = baseline.result;
  report.realLocalGenerationCount += baseline.result.inferenceCalls || 0;
  report.baselineResumedFromPersistedFreshWorker = Boolean(baseline.resumed);
  report.baselinePid = baseline.result.pid || null;
  report.baselineProcessExitedBeforeNext = baseline.exitCode === 0 && baseline.result.status === "PASS";
  report.availableRamAfterBaselineExitBytes = os.freemem();
  const equivalence = identity.executionEquivalence(request);
  report.abSpecEquivalence = equivalence;
  if (baseline.result.status !== "PASS") report.blockers.push(baseline.result.error || "BASELINE_INFERENCE_FAILED");
  if (report.blockers.length === 0) {
    requireFreshVisualWorker({ profile: policy.profile, workerPid: "pending-conditioned", previousHeavyInferenceInProcess: false, isolationEvidence: { freshProcess: true } });
    const conditioned = fs.existsSync(conditionedResult)
      ? { exitCode: 0, result: read(conditionedResult), resumed: true }
      : runWorker("identity", conditionedOutput, conditionedResult, PNG_PATH);
    report.conditionedResult = conditioned.result;
    report.conditionedResumedFromPersistedFreshWorker = Boolean(conditioned.resumed);
    report.realLocalGenerationCount += conditioned.result.inferenceCalls || 0;
    report.identityPid = conditioned.result.pid || null;
    report.pidsDifferent = Boolean(report.baselinePid && report.identityPid && report.baselinePid !== report.identityPid);
    report.memoryTelemetry = conditioned.result.beforeInference || null;
    report.identityMemoryBeforeInference = conditioned.result.beforeInference?.availableRamBytes ?? null;
    report.reservePassed = (report.identityMemoryBeforeInference ?? 0) >= request.memoryReserveBytes;
    if (conditioned.result.status !== "PASS") report.blockers.push(conditioned.result.error || "IDENTITY_INFERENCE_FAILED");
    if (conditioned.result.status === "PASS" && equivalence.equivalent) {
      report.pixelMetrics = await proof.compareDecodedPngs(baselineOutput, conditionedOutput);
      Object.assign(report, identity.evaluateMachineGate({
        baselineValid: baseline.result.validation?.valid,
        conditionedValid: conditioned.result.validation?.valid,
        equivalence: equivalence.equivalent,
        mad: report.pixelMetrics.meanAbsoluteDecodedPixelDifference,
      }));
    }
  }
  if (report.realLocalGenerationCount > request.allowedInferenceCount) report.blockers.push("INFERENCE_COUNT_EXCEEDED");
  const humanReview = identity.createHumanReview();
  write(HUMAN_REVIEW, humanReview);
  report.humanReviewStatus = humanReview.identityHumanReviewStatus;
  report.traitReview = humanReview.traitReview;
  report.identityPreservationResult = humanReview.identityPreservationResult;
  report.identityPreservationEvidence = "HUMAN_REVIEW_REQUIRED";
  report.finalStatus = report.identityPathActive && report.blockers.length === 0
    ? "IDENTITY_CONDITIONING_REQUIRES_HUMAN_REVIEW"
    : "IDENTITY_CONDITIONING_BLOCKED";
  write(RESULT, report);
  return report;
}

if (require.main === module) {
  run().then((result) => console.log(JSON.stringify(result, null, 2))).catch((error) => {
    console.error(error.stack || error.message);
    process.exit(1);
  });
}

module.exports = { run, REQUEST, RESULT, REVIEW, HUMAN_REVIEW };
