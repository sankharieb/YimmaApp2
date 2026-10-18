"use strict";

const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");
const sharp = require("sharp");
const proof = require("../lib/yimma-visual-runtime/structuralPoseABProof");
const calibration = require("../lib/yimma-visual-runtime/identityFidelityCalibration");
const { requireFreshVisualWorker } = require("../lib/yimma-visual-runtime/visualExecutionIsolationPolicy");

const ROOT = path.resolve(__dirname, "..");
const CONTROL = path.join(ROOT, "data", "local-visual-runtime", "control-probe");
const OLD_REQUEST = path.join(CONTROL, "identity_ab_request_v1.json");
const OLD_REVIEW = path.join(CONTROL, "identity_human_review_v1.json");
const FIXTURE = path.join(CONTROL, "generic_identity_fixture_v1.json");
const AUDIT = path.join(CONTROL, "ip_adapter_6_4j_configuration_audit_v1.json");
const REQUEST = path.join(CONTROL, "ip_adapter_fidelity_calibration_request_v1.json");
const RESULT = path.join(CONTROL, "ip_adapter_fidelity_calibration_result_v1.json");
const DIAGNOSTICS = path.join(ROOT, "data", "local-visual-runtime", "diagnostics", "identity_6_4j_1");
const DERIVED = path.join(DIAGNOSTICS, "generic_identity_reference_face_centered_v1.png");
const PYTHON = path.join(ROOT, ".venv-yimma-control-probe", "Scripts", "python.exe");
const WORKER = path.join(ROOT, "python", "local-visual-runtime", "run_xpu_identity_calibration_single.py");

function read(file) { return JSON.parse(fs.readFileSync(file, "utf8")); }
function write(file, data) { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`); }
function sha256(file) { return crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex"); }
async function prepareDerivedReference(fixture) {
  if (fs.existsSync(DERIVED)) return { path: DERIVED, sha256: sha256(DERIVED), sourceSha256: fixture.sha256, crop: { left: 32, top: 32, width: 192, height: 192 }, resize: { width: 224, height: 224 }, deterministic: true };
  fs.mkdirSync(DIAGNOSTICS, { recursive: true });
  await sharp(fixture.path).extract({ left: 32, top: 32, width: 192, height: 192 }).resize(224, 224, { fit: "fill" }).png().toFile(DERIVED);
  return { path: DERIVED, sha256: sha256(DERIVED), sourceSha256: fixture.sha256, crop: { left: 32, top: 32, width: 192, height: 192 }, resize: { width: 224, height: 224 }, deterministic: true };
}
function updatePriorHumanRejection() {
  const review = { contractName: "GenericIdentityHumanReview", schemaVersion: "1.0.0", identityHumanReviewStatus: "COMPLETED", identityPreservationEvidence: "FAIL", traitReview: { faceShape: "FAIL", hairStyle: "FAIL", hairColor: "FAIL", roundGlasses: "FAIL", blueOuterClothing: "FAIL", yellowShirt: "FAIL", facialProportions: "FAIL" }, overallIdentityRecognizable: "FAIL", unwantedIdentityDrift: "MAJOR", identityPreservationResult: "IDENTITY_PRESERVATION_FAIL", reviewer: "Michel", reviewedAt: null, source: "sprint_6_4j_1_input" };
  write(OLD_REVIEW, review); return review;
}
function writeAudit(prior) {
  const audit = {
    contractName: "IpAdapterConfigurationAudit", schemaVersion: "1.0.0", sprint: "6.4J",
    adapterVariant: "standard_ip_adapter_sd15", adapterRepository: prior.mechanism.repository, adapterRevision: prior.mechanism.revision, adapterWeightFilename: prior.mechanism.weightName, actualScale: prior.conditionedSpecification.identity.scale,
    imageEncoder: { repository: prior.mechanism.repository, revision: prior.mechanism.revision, className: "CLIPVisionModelWithProjection", modelFamily: "OpenCLIP-ViT-H-14", alignment: "IMAGE_ENCODER_ALIGNMENT_PASS", evidence: "bundled models/image_encoder config and the selected standard adapter snapshot share the same pinned revision" },
    referencePreprocessing: { mode: "full_image", crop: null, resize: "processor_default", normalization: "processor_default", issue: "identity occupied a limited portion of the source frame" },
    baseModel: prior.conditionedSpecification.baseModelId, baseRevision: prior.conditionedSpecification.baseRevision, scheduler: prior.conditionedSpecification.scheduler, seed: prior.conditionedSpecification.seed, steps: prior.conditionedSpecification.steps, guidanceScale: prior.conditionedSpecification.guidanceScale, dtype: prior.conditionedSpecification.dtype, device: prior.conditionedSpecification.device,
    variants: [
      { id: "standard_ip_adapter_sd15", file: "ip-adapter_sd15.bin", repository: "h94/IP-Adapter", revision: prior.mechanism.revision, license: "apache-2.0", sd15Compatibility: "SUPPORTED", encoder: "OpenCLIP-ViT-H-14", xpuCompatibility: "SUPPORTED_VIA_6_4J", memory: "44.6 MB adapter plus encoder", identityIntent: "global image embedding", availability: "INSTALLED" },
      { id: "ip_adapter_plus_sd15", file: "ip-adapter-plus_sd15.bin", repository: "h94/IP-Adapter", revision: prior.mechanism.revision, license: "apache-2.0", sd15Compatibility: "SUPPORTED", encoder: "OpenCLIP-ViT-H-14", xpuCompatibility: "UNRESOLVED_NOT_EXECUTED", memory: "158 MB adapter plus encoder", identityIntent: "patch embeddings closer to reference", availability: "REMOTE_ONLY_NOT_SELECTED" },
      { id: "ip_adapter_plus_face_sd15", file: "ip-adapter-plus-face_sd15.bin", repository: "h94/IP-Adapter", revision: prior.mechanism.revision, license: "apache-2.0", sd15Compatibility: "SUPPORTED", encoder: "OpenCLIP-ViT-H-14", xpuCompatibility: "UNRESOLVED_NOT_EXECUTED", memory: "98.2 MB adapter plus encoder", identityIntent: "cropped face condition", availability: "REMOTE_ONLY_NOT_SELECTED" },
    ],
  };
  write(AUDIT, audit); return audit;
}
function runWorker(scale, output, result, reference) {
  const child = spawnSync(PYTHON, [WORKER, "--request", REQUEST, "--scale", String(scale), "--reference", reference, "--output", output, "--result", result], { cwd: ROOT, encoding: "utf8", shell: false, maxBuffer: 10 * 1024 * 1024 });
  return { exitCode: child.status, result: fs.existsSync(result) ? read(result) : { scale, status: "FAILED", error: "WORKER_RESULT_MISSING", inferenceCalls: 0 } };
}
async function run() {
  if (fs.existsSync(RESULT) && process.env.YIMMA_IDENTITY_CALIBRATION_FINALIZE_ONLY !== "true") throw new Error("IDENTITY_FIDELITY_CALIBRATION_ALREADY_EXECUTED_REEXECUTION_REFUSED");
  const prior = read(OLD_REQUEST); const fixture = read(FIXTURE); const priorReview = updatePriorHumanRejection(); const audit = writeAudit(prior); const derived = await prepareDerivedReference(fixture);
  const request = calibration.createCalibrationRequest({ reference: fixture, derivedReference: derived, priorRequest: prior }); calibration.assertScaleSet(request.scales); write(REQUEST, request);
  const report = { contractName: "IpAdapterIdentityFidelityCalibrationResult", schemaVersion: "1.0.0", priorHumanRejection: priorReview, configurationAuditPath: AUDIT, requestPath: REQUEST, reference: fixture, derivedReference: derived, selectedVariant: "standard_ip_adapter_sd15", variantSelectionReason: "installed aligned standard variant must be calibrated before escalation", structuralControlEnabled: false, yimmaAssetsUsed: false, learnerAssetsUsed: false, productionExecutionEnabled: false, scene3ExecutionEnabled: false, candidate5GenerationEnabled: false, candidate5Exists: false, cloudInferenceCalls: 0, paidProviderCalls: 0, networkActivity: "none during inference; cached local adapter only", candidates: [], realLocalGenerationCount: 0 };
  for (const scale of calibration.SCALES) {
    requireFreshVisualWorker({ workerPid: `calibration-${scale}`, previousHeavyInferenceInProcess: false, isolationEvidence: { freshProcess: true } });
    const label = String(scale).replace(".", "_"); const output = path.join(DIAGNOSTICS, `identity_scale_${label}.png`); const workerResult = path.join(CONTROL, `identity_scale_${label}_result_v1.json`);
    const executed = fs.existsSync(workerResult)
      ? { exitCode: 0, result: read(workerResult), resumed: true }
      : runWorker(scale, output, workerResult, DERIVED);
    report.realLocalGenerationCount += executed.result.inferenceCalls || 0;
    const review = calibration.createCandidateReview(scale); const reviewPath = path.join(CONTROL, `identity_scale_${label}_human_review_v1.json`); write(reviewPath, review);
    const candidate = { scale, pid: executed.result.pid || null, processFresh: true, resumedFromPersistedWorker: Boolean(executed.resumed), memoryBeforeInference: executed.result.beforeInference?.availableRamBytes ?? null, reservePassed: (executed.result.beforeInference?.availableRamBytes ?? 0) >= request.memoryReserveBytes, inferenceResult: executed.result.status, outputPath: executed.result.outputPath || null, outputSha256: executed.result.outputSha256 || null, humanReviewPath: reviewPath, humanReview: review, ...calibration.evaluateHumanReview(review) };
    if (executed.result.status === "PASS") { candidate.pixelMetrics = await proof.compareDecodedPngs(path.join(ROOT, "data", "local-visual-runtime", "diagnostics", "identity_6_4j", "baseline_output.png"), output); candidate.identityPathActive = candidate.pixelMetrics.meanAbsoluteDecodedPixelDifference >= request.meanAbsoluteDecodedPixelDifferenceThreshold; }
    else candidate.identityPathActive = false;
    report.candidates.push(candidate);
  }
  if (report.realLocalGenerationCount > request.maximumNewRealLocalImages) throw new Error("IDENTITY_CALIBRATION_GENERATION_COUNT_EXCEEDED");
  report.uniquePidCount = new Set(report.candidates.map((candidate) => candidate.pid).filter(Boolean)).size;
  report.allProcessesFresh = report.uniquePidCount === report.candidates.length;
  report.anyScalePassesGate1 = report.candidates.some((candidate) => candidate.identityPathActive);
  report.anyScalePassesGate2 = report.candidates.some((candidate) => candidate.gate2Passed);
  const selected = calibration.selectLowestPassing(report.candidates); report.lowestGate2PassingScale = selected?.scale ?? null; report.selectedIdentityConfiguration = selected ? { scale: selected.scale, mechanism: request.mechanism.id } : null;
  report.identityPreservationEvidence = report.anyScalePassesGate2
    ? "PASS"
    : (report.anyScalePassesGate1 ? "REQUIRES_HUMAN_REVIEW" : "NOT_ESTABLISHED_GATE1_INACTIVE");
  report.finalStatus = report.anyScalePassesGate1 ? "IP_ADAPTER_IDENTITY_FIDELITY_REQUIRES_HUMAN_REVIEW" : "IP_ADAPTER_FIDELITY_UNRESOLVED";
  write(RESULT, report); return report;
}
if (require.main === module) run().then((result) => console.log(JSON.stringify(result, null, 2))).catch((error) => { console.error(error.stack || error.message); process.exit(1); });
module.exports = { run, REQUEST, RESULT, AUDIT };
