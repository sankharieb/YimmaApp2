"use strict";

const fs = require("fs");
const path = require("path");
const sharp = require("sharp");
const training = require("./identityTrainingPackage");

const REVIEW_VERSION = "yimma_identity_dataset_human_review_v1";
const REQUIRED_GATES = Object.freeze(["skinColor", "eyeColor", "gillCount", "gillColor", "frecklesCount", "freckleColor", "cheekBlush", "mouthExpression", "emotionalSafety", "proportions", "background", "resolution"]);
const COVERAGE_REQUIREMENTS = Object.freeze({ viewAngle: { FRONT: 3, THREE_QUARTER: 2, SIDE: 1 }, expression: { WELCOMING_NEUTRAL: 3, ENCOURAGING: 2, CELEBRATING: 2, PATIENT_CALM: 1 }, pose: { IDLE_STANDING: 3, ACTIVE_DEMONSTRATING: 2 } });
const NUMERIC_GATES = Object.freeze({ skinColor: { target: "#F7B4C4", tolerance: 15 }, eyeColor: { target: "#9B72CF", tolerance: 10 }, gillColor: { target: "#C8A8E8", tolerance: 10 }, freckleColor: { target: "#E895AD", tolerance: 10 }, freckles: { minimum: 5, maximum: 9 }, proportions: { minimum: 0.8, maximum: 0.84 }, resolution: { minimum: 512 } });

function colorDistance(left, right) { return Math.sqrt(((left[0] - right[0]) ** 2) + ((left[1] - right[1]) ** 2) + ((left[2] - right[2]) ** 2)); }
function hexToRgb(hex) { const value = hex.replace("#", ""); return [parseInt(value.slice(0, 2), 16), parseInt(value.slice(2, 4), 16), parseInt(value.slice(4, 6), 16)]; }
function classifyViewAngle(value) { if (String(value).startsWith("side")) return "SIDE"; if (String(value).startsWith("three_quarter")) return "THREE_QUARTER"; return "FRONT"; }
function classifyExpression(value) { if (["neutral"].includes(value)) return "WELCOMING_NEUTRAL"; if (["calm", "focused", "curious"].includes(value)) return "PATIENT_CALM"; if (value === "celebrating" || value === "proud") return "CELEBRATING"; if (value === "encouraging") return "ENCOURAGING"; return "OTHER"; }
function classifyPose(value) { return ["idle", "looking_right"].includes(value) ? "IDLE_STANDING" : "ACTIVE_DEMONSTRATING"; }
function countCoverage(records, type) { return Object.fromEntries(Object.keys(COVERAGE_REQUIREMENTS[type]).map((category) => [category, records.filter((record) => record.normalizedLabels[type] === category).length])); }
function missingCoverage(records) { return Object.entries(COVERAGE_REQUIREMENTS).flatMap(([type, requirements]) => Object.entries(requirements).flatMap(([category, required]) => { const actual = countCoverage(records, type)[category]; return actual < required ? [{ type: type.toUpperCase(), category, required, actual, missing: required - actual }] : []; })); }
function validateReviewDecision(record) {
  const mandatoryPass = REQUIRED_GATES.every((gate) => record.criteria?.[gate]?.status === "PASS");
  const valid = record.finalDecision === "APPROVED" ? mandatoryPass && record.autoFailReasons.length === 0 && record.trainingEligible === true : record.trainingEligible === false;
  if (!valid) throw new Error(`INVALID_DATASET_REVIEW_DECISION: ${record.assetId}`);
  return true;
}
function approveIfAllMandatoryPass(record) { return REQUIRED_GATES.every((gate) => record.criteria?.[gate]?.status === "PASS") && record.autoFailReasons.length === 0; }

function evaluateMeasuredCriteria(measurements) {
  const colorGate = (name) => colorDistance(measurements[`${name}Rgb`], hexToRgb(NUMERIC_GATES[name].target)) <= NUMERIC_GATES[name].tolerance;
  const gillsPass = measurements.leftGillCount === 3 && measurements.rightGillCount === 3;
  const frecklesPass = measurements.freckleCount >= NUMERIC_GATES.freckles.minimum && measurements.freckleCount <= NUMERIC_GATES.freckles.maximum;
  const proportionsPass = measurements.headToBodyWidthRatio >= NUMERIC_GATES.proportions.minimum && measurements.headToBodyWidthRatio <= NUMERIC_GATES.proportions.maximum;
  const resolutionPass = measurements.width >= NUMERIC_GATES.resolution.minimum && measurements.height >= NUMERIC_GATES.resolution.minimum;
  return {
    skinColor: colorGate("skinColor"), eyeColor: colorGate("eyeColor"), gillCount: gillsPass, gillColor: colorGate("gillColor"), frecklesCount: frecklesPass,
    freckleColor: colorGate("freckleColor"), cheekBlush: measurements.cheekBlushPresent === true && measurements.cheekBlushSymmetric === true,
    mouthExpression: measurements.mouthExpressionAllowed === true, emotionalSafety: measurements.emotionallySafe === true,
    proportions: proportionsPass, background: measurements.hasAlpha === true || measurements.backgroundIsolatable === true, resolution: resolutionPass,
  };
}

async function inspectImage(sourcePath, projectRoot) {
  const absolutePath = path.resolve(projectRoot, sourcePath);
  const { data, info } = await sharp(absolutePath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let transparentPixels = 0; let foregroundPixels = 0;
  for (let index = 3; index < data.length; index += info.channels) { if (data[index] === 0) transparentPixels += 1; if (data[index] > 0) foregroundPixels += 1; }
  return { dimensions: { width: info.width, height: info.height }, alphaStatus: { hasAlpha: info.channels === 4, hasTransparentPixels: transparentPixels > 0, visibleForeground: foregroundPixels > 0 }, sourceHash: training.sha256(fs.readFileSync(absolutePath)) };
}

function unresolvedCriteria(bible, machine) {
  return {
    skinColor: { status: "UNCLEAR", target: "#F7B4C4 +/-15", evidence: "The current Character Bible palette uses #F4C7D3 and does not define this requested target/tolerance." },
    eyeColor: { status: "UNCLEAR", target: "#9B72CF +/-10", evidence: `The current Character Bible eye iris is ${bible.canonicalPalette.eyeIris.hex}; no conversion authority exists for the requested target.` },
    gillCount: { status: "UNCLEAR", target: "3 per side", evidence: "No authoritative per-image gill-count review artifact exists." },
    gillColor: { status: "UNCLEAR", target: "#C8A8E8 +/-10", evidence: `The current Character Bible frill accent is ${bible.canonicalPalette.frillAccent.hex}; no approved tolerance record exists.` },
    frecklesCount: { status: "UNCLEAR", target: "5-9", evidence: "No authoritative per-image freckle-count review artifact exists." },
    freckleColor: { status: "UNCLEAR", target: "#E895AD +/-10", evidence: "The Character Bible does not define a dedicated freckle color." },
    cheekBlush: { status: "UNCLEAR", target: "present and symmetric", evidence: "No human review artifact verifies symmetry per image." },
    mouthExpression: { status: "UNCLEAR", target: "gentle closed smile or approved positive expression", evidence: "No human review artifact confirms the expression per image." },
    emotionalSafety: { status: "UNCLEAR", target: "emotionally safe", evidence: "No human review artifact exists for this individual candidate." },
    proportions: { status: "UNCLEAR", target: "head/body width ratio 0.80-0.84", evidence: `Character Bible defines '${bible.bodyCanon.headBodyRatio}' rather than a measurable 0.80-0.84 ratio.` },
    background: { status: machine.alphaStatus.hasAlpha && machine.alphaStatus.hasTransparentPixels ? "PASS" : "FAIL", evidence: machine.alphaStatus },
    resolution: { status: machine.dimensions.width >= 512 && machine.dimensions.height >= 512 ? "PASS" : "FAIL", evidence: machine.dimensions },
  };
}

async function buildReviewRecords({ candidates, bible, projectRoot }) {
  const records = [];
  for (const candidate of candidates) {
    const machine = await inspectImage(candidate.sourcePath, projectRoot);
    const criteria = unresolvedCriteria(bible, machine);
    const autoFailReasons = REQUIRED_GATES.filter((gate) => criteria[gate].status === "UNCLEAR").length > 0 ? ["UNVERIFIABLE_REQUIRED_TRAIT"] : [];
    if (criteria.background.status === "FAIL") autoFailReasons.push("NON_ISOLATABLE_WHITE_OR_SOLID_BACKGROUND");
    if (criteria.resolution.status === "FAIL") autoFailReasons.push("RESOLUTION_BELOW_512x512");
    const finalDecision = approveIfAllMandatoryPass({ criteria, autoFailReasons }) ? "APPROVED" : "REJECTED";
    const review = {
      reviewVersion: REVIEW_VERSION,
      candidateId: candidate.assetId,
      assetId: candidate.assetId,
      path: candidate.sourcePath,
      sha256: machine.sourceHash,
      dimensions: machine.dimensions,
      alphaStatus: machine.alphaStatus,
      criteria,
      autoFailReasons,
      humanReviewStatus: "REJECTED_PENDING_HUMAN_EVIDENCE",
      finalDecision,
      trainingEligible: finalDecision === "APPROVED",
      normalizedLabels: { viewAngle: classifyViewAngle(candidate.viewAngle), expression: classifyExpression(candidate.expression), pose: classifyPose(candidate.pose) },
      reviewNotes: "No human-authoritative per-image Character Bible review artifact exists. Required visual gates remain unclear; candidate is excluded fail-closed.",
    };
    validateReviewDecision(review); records.push(review);
  }
  return records;
}

function buildReviewedCandidates(candidates, reviews) {
  const byAssetId = new Map(reviews.map((review) => [review.assetId, review]));
  return candidates.map((candidate) => {
    const review = byAssetId.get(candidate.assetId);
    return { ...candidate, characterBibleReview: { status: review.finalDecision, reviewArtifact: `data/yimma-identity-training/v1/review/${candidate.assetId}.json`, reasons: review.autoFailReasons, validationEvidence: review.criteria }, trainingEligible: review.trainingEligible, normalizedLabels: review.normalizedLabels };
  });
}

function summarizeReviews(reviews) {
  const approved = reviews.filter((review) => review.finalDecision === "APPROVED"); const rejected = reviews.filter((review) => review.finalDecision === "REJECTED");
  const failures = Object.fromEntries([...REQUIRED_GATES, "identityDrift"].map((gate) => [gate, reviews.filter((review) => review.criteria?.[gate]?.status === "FAIL" || (gate === "identityDrift" && review.autoFailReasons.includes("IDENTITY_DRIFT"))).length]));
  const coverage = { viewAngle: countCoverage(approved, "viewAngle"), expression: countCoverage(approved, "expression"), pose: countCoverage(approved, "pose") };
  const missing = missingCoverage(approved);
  return { reviewVersion: REVIEW_VERSION, candidateCount: reviews.length, approvedCount: approved.length, rejectedCount: rejected.length, pendingCount: reviews.filter((review) => review.finalDecision !== "APPROVED" && review.finalDecision !== "REJECTED").length, effectiveImageCount: approved.length, minimumRequired: 15, countGate: approved.length >= 15 ? "PASS" : "FAIL", coverage, missingCoverage: missing, coverageStatus: missing.length === 0 ? "PASS" : "FAIL", identityFailures: failures, approvedAssetIds: approved.map((review) => review.assetId), rejectedAssets: rejected.map((review) => ({ assetId: review.assetId, reasons: review.autoFailReasons })), missingCanonicalReferenceRequirements: ["Explicit human-authoritative per-image evidence for all mandatory visual gates.", "A reconciled, approved numerical head-to-body proportion criterion aligned with the existing Character Bible."], packageReadiness: "PACKAGE_DATASET_BLOCKED" };
}

module.exports = { REVIEW_VERSION, REQUIRED_GATES, COVERAGE_REQUIREMENTS, NUMERIC_GATES, colorDistance, hexToRgb, classifyViewAngle, classifyExpression, classifyPose, countCoverage, missingCoverage, validateReviewDecision, approveIfAllMandatoryPass, evaluateMeasuredCriteria, inspectImage, buildReviewRecords, buildReviewedCandidates, summarizeReviews };
