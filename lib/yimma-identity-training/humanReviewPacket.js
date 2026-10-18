"use strict";

const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const sharp = require("sharp");

const REVIEW_V2_CRITERIA = Object.freeze(["skinColor", "eyeColor", "gillCount", "gillColor", "freckles", "freckleColor", "cheekBlush", "mouthExpression", "emotionalSafety", "proportions", "background", "resolution", "overallCanonicalIdentity"]);

function hashFile(filePath) { return crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex"); }
function escapeXml(value) { return String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
function createLabel(number, assetId, width) { return Buffer.from(`<svg width="${width}" height="44"><rect width="100%" height="100%" fill="#e8e8e8"/><text x="12" y="20" font-family="Arial" font-size="18" font-weight="bold" fill="#202020">${String(number).padStart(2, "0")}</text><text x="48" y="20" font-family="Arial" font-size="12" fill="#202020">${escapeXml(assetId)}</text><text x="48" y="36" font-family="Arial" font-size="10" fill="#555555">Human review only</text></svg>`); }

function createReviewV2Template(candidate) {
  return {
    reviewVersion: 2,
    reviewAuthority: "PRODUCT_OWNER_HUMAN_REVIEW",
    supersedes: "review_v1",
    candidateId: candidate.assetId,
    decision: "PENDING_HUMAN_REVIEW",
    criteria: Object.fromEntries(REVIEW_V2_CRITERIA.map((criterion) => [criterion, "PENDING"])),
    reviewedBy: null,
    reviewedAt: null,
    notes: [],
  };
}

function createProportionReconciliation() {
  return {
    artifactVersion: "v1",
    authoritativeSource: { path: "data/character-bible/yimma-character-bible-v1.json", field: "bodyCanon.headBodyRatio", exactValue: "1.1_to_1_visual_dominance", surroundingContext: { silhouette: "rounded soft compact child-safe", overallProportionStyle: "baby-like and approachable", headBodyRatio: "1.1_to_1_visual_dominance", limbProportions: "short rounded non-angular" } },
    sourceFacts: { numeratorAndDenominatorExplicitlyDefined: false, explicitlyDefinesHeadWidthOverBodyWidth: false, describesVisualImpressionRatherThanExactGeometry: true, otherRelatedProportionRule: "bodyCanon.overallProportionStyle = baby-like and approachable" },
    previouslyProposedNumericGate: { expression: "head_width / body_width = 0.80-0.84", mathematicalInterpretation: "A ratio of 0.82 means head width is 82% of body width; the head is narrower than the body." },
    mathematicalComparison: { bibleExample: "If head_width / body_width = 1.10, head width is approximately 110% of body width and visually wider than body width.", conflict: "The 0.80-0.84 proposal is mathematically inconsistent with an interpretation of 1.1:1 as head width divided by body width." },
    classification: "CHARACTER_BIBLE_RULE_IS_VISUAL_ONLY",
    proposedNumericRuleStatus: "PROPOSED_NUMERIC_RULE_CONFLICTS_WITH_CHARACTER_BIBLE",
    recommendation: "Michel must approve a measurable geometry definition, measurement landmarks, and tolerance before any proportion scoring begins.",
    finalNumericToleranceEstablished: false,
    approvalRequired: "PRODUCT_OWNER_APPROVAL_OF_MEASUREMENT_GEOMETRY_AND_TOLERANCE",
  };
}

function createProportionMarkdown(reconciliation) {
  const source = reconciliation.authoritativeSource;
  return `# Character Bible Proportion Reconciliation\n\n## Source Fact\n\nAuthoritative source: \`${source.path}\`\n\nField: \`${source.field}\`\n\nValue: \`${source.exactValue}\`\n\nContext: silhouette is \"${source.surroundingContext.silhouette}\"; overall proportion style is \"${source.surroundingContext.overallProportionStyle}\"; limb proportions are \"${source.surroundingContext.limbProportions}\".\n\nThe field does not define numerator/denominator, does not explicitly state \`head_width / body_width\`, and is a visual-dominance statement rather than exact geometry.\n\n## Mathematical Interpretation\n\nIf \`head_width / body_width = 0.82\`, head width is 82% of body width, so the head is narrower than the body. If \`head_width / body_width = 1.10\`, head width is approximately 110% of body width, which is consistent with the head being visually wider.\n\nThe proposed \`0.80-0.84\` gate therefore conflicts with a head-width/body-width reading of \`1.1:1\`.\n\n## Outcome\n\nClassification: \`${reconciliation.classification}\`.\n\nThe existing Character Bible remains authoritative. No numeric tolerance is established. Product-owner approval is required for measurement geometry, landmarks, and tolerance before proportion scoring begins.\n`;
}

async function buildContactSheet({ candidates, registry, projectRoot, outputPath }) {
  const columns = 4; const thumbnailWidth = 320; const thumbnailHeight = 320; const labelHeight = 44; const rows = Math.ceil(candidates.length / columns);
  const registryById = new Map(registry.assets.map((asset) => [asset.assetId, asset])); const metadata = []; const composites = [];
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  for (const [index, candidate] of candidates.entries()) {
    const asset = registryById.get(candidate.assetId); if (!asset) throw new Error(`CONTACT_SHEET_REGISTRY_ASSET_MISSING: ${candidate.assetId}`);
    const sourcePath = path.resolve(projectRoot, candidate.sourcePath); const sourceHashBefore = hashFile(sourcePath);
    const image = await sharp(sourcePath).resize({ width: thumbnailWidth, height: thumbnailHeight, fit: "contain", background: { r: 238, g: 238, b: 238, alpha: 1 } }).png().toBuffer();
    const sourceHashAfter = hashFile(sourcePath); if (sourceHashBefore !== sourceHashAfter) throw new Error(`CONTACT_SHEET_SOURCE_MUTATED: ${candidate.assetId}`);
    const reviewNumber = index + 1; const left = (index % columns) * thumbnailWidth; const top = Math.floor(index / columns) * (thumbnailHeight + labelHeight);
    composites.push({ input: createLabel(reviewNumber, candidate.assetId, thumbnailWidth), left, top }); composites.push({ input: image, left, top: top + labelHeight });
    metadata.push({ reviewNumber, candidateId: candidate.assetId, assetId: candidate.assetId, path: candidate.sourcePath, sha256: sourceHashBefore, width: asset.width, height: asset.height, mimeType: `image/${asset.format}`, hasAlpha: asset.hasAlpha === true, transparentPixelEvidence: asset.hasTransparentPixels === true ? "registry_has_transparent_pixels" : "registry_has_no_transparent_pixel_evidence", existingStudioApproval: asset.approved === true, existingTechnicalUsability: asset.technicallyUsable === true, existingProductionEligibility: asset.productionEligible === true, registeredViewLabel: candidate.viewAngle || "UNKNOWN", registeredPoseLabel: candidate.pose || "UNKNOWN", registeredExpressionLabel: candidate.expression || "UNKNOWN", reviewV1Status: candidate.characterBibleReview?.status || "UNKNOWN", reviewV1Reason: candidate.characterBibleReview?.reasons?.[0] || "UNKNOWN", sourceModified: false });
  }
  await sharp({ create: { width: columns * thumbnailWidth, height: rows * (thumbnailHeight + labelHeight), channels: 4, background: { r: 238, g: 238, b: 238, alpha: 1 } } }).composite(composites).png().toFile(outputPath);
  return { contractName: "YimmaIdentityCandidateContactSheet", version: "v1", contactSheetPath: path.relative(projectRoot, outputPath).replace(/\\/g, "/"), dimensions: { width: columns * thumbnailWidth, height: rows * (thumbnailHeight + labelHeight) }, candidateCount: metadata.length, candidates: metadata };
}

module.exports = { REVIEW_V2_CRITERIA, hashFile, createReviewV2Template, createProportionReconciliation, createProportionMarkdown, buildContactSheet };
