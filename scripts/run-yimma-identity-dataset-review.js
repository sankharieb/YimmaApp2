"use strict";

const fs = require("fs");
const path = require("path");
const training = require("../lib/yimma-identity-training/identityTrainingPackage");
const review = require("../lib/yimma-identity-training/identityDatasetReview");

const ROOT = path.resolve(__dirname, ".."); const DATA = path.join(ROOT, "data", "yimma-identity-training", "v1");
function read(filePath) { return JSON.parse(fs.readFileSync(filePath, "utf8")); }
function write(filePath, data) { fs.mkdirSync(path.dirname(filePath), { recursive: true }); fs.writeFileSync(filePath, `${JSON.stringify(data, null, 2)}\n`); }
async function run() {
  const candidateSource = read(path.join(DATA, "candidate_dataset_records_v1.json"));
  const bible = read(path.join(ROOT, "data", "character-bible", "yimma-character-bible-v1.json"));
  const reviews = await review.buildReviewRecords({ candidates: candidateSource.candidates, bible, projectRoot: ROOT });
  const reviewedCandidates = review.buildReviewedCandidates(candidateSource.candidates, reviews);
  const manifest = training.effectiveManifest(reviewedCandidates);
  const coverage = review.summarizeReviews(reviews);
  const captions = training.validateCaptions(manifest.images);
  const finalStatus = coverage.packageReadiness === "PACKAGE_DATASET_READY_FOR_OWNER_APPROVAL" ? "YIMMA_IDENTITY_TRAINING_PACKAGE_READY_FOR_APPROVAL" : "YIMMA_IDENTITY_TRAINING_PACKAGE_BLOCKED";
  write(path.join(DATA, "candidate_dataset_records_v1.json"), { datasetVersion: training.DATASET_VERSION, candidates: reviewedCandidates });
  write(path.join(DATA, "dataset_manifest_v1.json"), manifest);
  write(path.join(DATA, "dataset_hash_v1.json"), { datasetVersion: training.DATASET_VERSION, datasetHash: manifest.datasetHash, effectiveImageCount: manifest.effectiveImageCount, algorithm: "sha256(canonicalized_effective_manifest)" });
  write(path.join(DATA, "caption_validation_report_v1.json"), captions);
  write(path.join(DATA, "dataset_human_review_report_v1.json"), coverage);
  write(path.join(DATA, "package_state_v1.json"), { sprint: "6.4K.1", finalStatus, packageReadiness: coverage.packageReadiness, trainingExecutionEnabled: false, externalGpuTrainingAuthorized: false, yimmaIdentityLoraV1ApprovedForTraining: false, providerCalls: 0, networkCalls: 0, trainingRuns: 0, inferenceRuns: 0, productionLocksChanged: false, blockers: coverage.missingCanonicalReferenceRequirements });
  for (const item of reviews) write(path.join(DATA, "review", `${item.assetId}.json`), item);
  console.log(JSON.stringify({ finalStatus, packageReadiness: coverage.packageReadiness, candidateCount: coverage.candidateCount, approvedCount: coverage.approvedCount, rejectedCount: coverage.rejectedCount, datasetHash: manifest.datasetHash }, null, 2));
  return { reviews, reviewedCandidates, manifest, coverage, captions, finalStatus };
}
if (require.main === module) run().catch((error) => { console.error(error.stack || error.message); process.exit(1); });
module.exports = { run };
