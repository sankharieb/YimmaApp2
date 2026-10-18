"use strict";

const fs = require("fs");
const path = require("path");
const training = require("../lib/yimma-identity-training/identityTrainingPackage");

const ROOT = path.resolve(__dirname, "..");
const DATA = path.join(ROOT, "data", "yimma-identity-training", "v1");
const HANDOFF = path.join(ROOT, "external-training", "yimma_identity_lora_v1");
function write(filePath, data) { fs.mkdirSync(path.dirname(filePath), { recursive: true }); fs.writeFileSync(filePath, `${JSON.stringify(data, null, 2)}\n`); }
function writeText(filePath, text) { fs.mkdirSync(path.dirname(filePath), { recursive: true }); fs.writeFileSync(filePath, text); }

function run() {
  const result = training.buildPackage({ projectRoot: ROOT });
  const approval = { ...result.authorization, approvalArtifactVersion: "v1", datasetVersion: training.DATASET_VERSION, adapterVersion: training.ADAPTER_VERSION };
  const datasetHash = { datasetVersion: training.DATASET_VERSION, datasetHash: result.manifest.datasetHash, effectiveImageCount: result.manifest.effectiveImageCount, algorithm: "sha256(canonicalized_effective_manifest)" };
  const packageState = { sprint: "6.4K", finalStatus: result.finalStatus, datasetStatus: result.coverageReport.datasetStatus, trainingExecutionEnabled: false, externalGpuTrainingAuthorized: false, yimmaIdentityLoraV1ApprovedForTraining: false, providerCalls: 0, networkCalls: 0, trainingRuns: 0, inferenceRuns: 0, productionLocksChanged: false, blockers: [result.coverageReport.blockedReason, "Explicit human approvals and training specification approvals are required before training."].filter(Boolean) };
  write(path.join(DATA, "candidate_dataset_records_v1.json"), { datasetVersion: training.DATASET_VERSION, candidates: result.candidates });
  write(path.join(DATA, "dataset_manifest_v1.json"), result.manifest);
  write(path.join(DATA, "dataset_coverage_report_v1.json"), result.coverageReport);
  write(path.join(DATA, "dataset_hash_v1.json"), datasetHash);
  write(path.join(DATA, "caption_validation_report_v1.json"), result.captionReport);
  write(path.join(DATA, "training_approval_v1.json"), approval);
  write(path.join(DATA, "yimma_lora_training_specification_v1.json"), result.specification);
  write(path.join(DATA, "package_state_v1.json"), packageState);
  for (const candidate of result.candidates) write(path.join(DATA, "approval", `${candidate.assetId}.json`), candidate);
  for (const image of result.manifest.images) writeText(path.join(DATA, "captions", `${image.assetId}.txt`), `${image.caption}\n`);
  write(path.join(HANDOFF, "dataset_manifest.json"), result.manifest);
  write(path.join(HANDOFF, "training_specification.json"), result.specification);
  write(path.join(HANDOFF, "training_approval.json"), approval);
  writeText(path.join(HANDOFF, "requirements.txt"), "# Resolve and approve exact CUDA/PyTorch training dependencies before authorization.\n# This package intentionally contains no executable training dependencies.\n");
  writeText(path.join(HANDOFF, "README.md"), `# Yimma Identity LoRA External Training Handoff\n\nThis package is compute-only and is **not authorized to train**. It contains no application or provider credentials.\n\n## Preflight\n\n\`python verify_dataset.py --dataset dataset_manifest.json --spec training_specification.json --approval training_approval.json --project-root ../.. --output-dir ./output\`\n\nThe current result is expected to fail with \`YIMMA_IDENTITY_TRAINING_NOT_AUTHORIZED\`.\n\n## Future command after explicit approval\n\n\`python train.py --dataset dataset_manifest.json --spec training_specification.json --approval training_approval.json --project-root ../.. --output-dir ./output\`\n\nThe approved external environment must provide Python, CUDA-enabled PyTorch, and a GPU appropriate for the final approved batch/precision plan. Training configuration fields marked \`REQUIRES_APPROVAL\` must be resolved before the command can perform work.\n\nExpected adapter: \`${training.ADAPTER_VERSION}.safetensors\`, safetensors, maximum 200 MB.\n`);
  console.log(JSON.stringify({ finalStatus: result.finalStatus, effectiveApprovedImageCount: result.manifest.effectiveImageCount, candidateCount: result.candidates.length, datasetHash: result.manifest.datasetHash, trainingExecutionEnabled: false }, null, 2));
  return { ...result, packageState };
}
if (require.main === module) run();
module.exports = { run };
