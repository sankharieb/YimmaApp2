"use strict";

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const sharp = require("sharp");

sharp.cache(false);

const PROJECT_ROOT = path.resolve(__dirname, "..");
const LESSON_PATH = path.join(PROJECT_ROOT, "data", "yimma-studio", "brush_hair_basic.json");
const REGISTRY_PATH = path.join(PROJECT_ROOT, "assets", "yimma-studio", "asset-registry.json");
const REPORT_PATH = path.join(PROJECT_ROOT, "data", "yimma-studio", "brush_hair_asset_approval_report.json");
const QUEUE_PATH = path.join(PROJECT_ROOT, "data", "yimma-studio", "brush_hair_human_approval_queue.json");

const ALIAS_RELATIVE_PATHS = [
  "assets/mascot/poses/mascot_idle.png",
  "assets/mascot/poses/mascot_brush.png",
  "assets/mascot/poses/mascot_celebrate.png",
  "assets/mascot/poses/mascot_look_right.png",
  "assets/mascot/poses/mascot_point_right.png",
];

const TEXT_FILE_EXTENSIONS = new Set([".js", ".jsx", ".ts", ".tsx", ".json", ".md", ".txt"]);
const REFERENCE_SCAN_ROOTS = [
  "app",
  "ai",
  "lib",
  "scripts",
  "tests",
  "guide",
  "data/character-bible",
];

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function ensureDir(filePath) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
}

function toRelative(filePath) {
  return path.relative(PROJECT_ROOT, filePath).replace(/\\/g, "/");
}

function normalizeText(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[-\s]+/g, "_");
}

function sha256(filePath) {
  return crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex");
}

async function inspectImage(relativePath) {
  const absolutePath = path.join(PROJECT_ROOT, relativePath);
  const extension = path.extname(relativePath).replace(".", "").toLowerCase();
  if (!fs.existsSync(absolutePath)) {
    return {
      fileExists: false,
      detectedFormat: extension,
      filenameExtension: extension,
      width: null,
      height: null,
      hasAlpha: false,
      hasTransparentPixels: false,
      sha256: null,
    };
  }

  try {
    const metadata = await sharp(absolutePath).metadata();
    const { data, info } = await sharp(absolutePath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    let hasTransparentPixels = false;
    for (let index = 0; index < data.length; index += info.channels) {
      if (data[index + 3] < 255) {
        hasTransparentPixels = true;
        break;
      }
    }
    return {
      fileExists: true,
      detectedFormat: String(metadata.format || extension).toLowerCase(),
      filenameExtension: extension,
      width: metadata.width || null,
      height: metadata.height || null,
      hasAlpha: Boolean(metadata.hasAlpha),
      hasTransparentPixels,
      sha256: sha256(absolutePath),
    };
  } catch {
    return {
      fileExists: true,
      detectedFormat: extension,
      filenameExtension: extension,
      width: null,
      height: null,
      hasAlpha: false,
      hasTransparentPixels: false,
      sha256: sha256(absolutePath),
    };
  }
}

function getSlotRequirements(slotType) {
  if (["pose", "expression", "object", "companion"].includes(slotType)) {
    return {
      opacityRequirement: "transparent_required",
      allowedFormats: ["png"],
      requiresAlpha: true,
      requiresTransparentPixels: true,
    };
  }
  return {
    opacityRequirement: "opaque_allowed",
    allowedFormats: ["png", "jpeg", "jpg", "webp"],
    requiresAlpha: false,
    requiresTransparentPixels: false,
  };
}

function evaluateSlotEligibility(slotType, asset) {
  if (!asset) {
    return {
      formatRequirementsSatisfied: false,
      transparencyRequirementsSatisfied: false,
      extensionTruthful: false,
    };
  }

  const requirements = getSlotRequirements(slotType);
  const detectedFormat = normalizeText(asset.format).replace(/^jpg$/, "jpeg");
  const extension = normalizeText(asset.filenameExtension).replace(/^jpg$/, "jpeg");
  const extensionTruthful =
    detectedFormat === extension || (detectedFormat === "jpeg" && extension === "jpeg");
  const formatRequirementsSatisfied =
    requirements.allowedFormats.length === 0 ||
    (extensionTruthful && requirements.allowedFormats.includes(detectedFormat));
  const transparencyRequirementsSatisfied =
    (requirements.requiresAlpha ? asset.hasAlpha === true : true) &&
    (requirements.requiresTransparentPixels ? asset.hasTransparentPixels === true : true);

  return {
    formatRequirementsSatisfied,
    transparencyRequirementsSatisfied,
    extensionTruthful,
  };
}

function getBlocker(slotType, selectedAsset) {
  if (!selectedAsset) {
    return {
      code: "UNRESOLVED_REQUIRED_ASSET",
      explanation: "No asset is currently selected for this required lesson slot.",
    };
  }

  const slotStatus = evaluateSlotEligibility(slotType, selectedAsset);
  if (!selectedAsset.fileExists) {
    return {
      code: "ASSET_FILE_MISSING",
      explanation: "The selected asset file does not exist at the registered path.",
    };
  }
  if (!slotStatus.extensionTruthful) {
    return {
      code: "ASSET_EXTENSION_MISMATCH",
      explanation: "The filename extension does not truthfully match the detected file payload format.",
    };
  }
  if (!slotStatus.formatRequirementsSatisfied) {
    return {
      code: "ASSET_FORMAT_NOT_ALLOWED_FOR_SLOT",
      explanation: `The selected ${slotType} asset does not satisfy the required format for this slot.`,
    };
  }
  if (getSlotRequirements(slotType).requiresAlpha && !selectedAsset.hasAlpha) {
    return {
      code: "ASSET_NO_ALPHA",
      explanation: `The selected ${slotType} asset requires an alpha channel but none was detected.`,
    };
  }
  if (getSlotRequirements(slotType).requiresTransparentPixels && !selectedAsset.hasTransparentPixels) {
    return {
      code: "ASSET_NO_TRANSPARENT_PIXELS",
      explanation: `The selected ${slotType} asset must include real transparent pixels for compositing.`,
    };
  }
  if (!selectedAsset.technicallyUsable) {
    return {
      code: "ASSET_NOT_TECHNICALLY_USABLE",
      explanation: "The selected asset fails technical production checks.",
    };
  }
  if (!selectedAsset.editoriallyApproved) {
    return {
      code: "ASSET_NOT_EDITORIALLY_APPROVED",
      explanation: "The selected asset is technically usable but still requires Michel's editorial approval.",
    };
  }
  if (!selectedAsset.productionEligible) {
    return {
      code: "ASSET_NOT_PRODUCTION_ELIGIBLE",
      explanation: "The selected asset does not meet the combined editorial and technical production gate.",
    };
  }
  return {
    code: "NONE",
    explanation: "The selected asset is production eligible for this slot.",
  };
}

function buildAssetIndex(registryAssets) {
  const byId = new Map();
  const byPath = new Map();
  for (const asset of registryAssets) {
    byId.set(asset.assetId, asset);
    byPath.set(asset.path, asset);
  }
  return { byId, byPath };
}

function scoreAlternative(asset, request, slotType) {
  const reasons = [];
  let score = 0;
  const semanticName = normalizeText(request.semanticName);
  const assetSemantic = normalizeText(asset.semanticName);
  const aliases = Array.isArray(asset.aliases) ? asset.aliases.map(normalizeText) : [];
  const tags = Array.isArray(asset.tags) ? asset.tags.map(normalizeText) : [];
  const requestTags = Array.isArray(request.tags) ? request.tags.map(normalizeText) : [];

  if (asset.category === request.category) {
    score += 500;
    reasons.push("correct category");
  }
  if (assetSemantic === semanticName) {
    score += 1000;
    reasons.push("exact semantic match");
  } else if (aliases.includes(semanticName)) {
    score += 700;
    reasons.push("alias semantic match");
  } else if (assetSemantic.includes(semanticName) || semanticName.includes(assetSemantic)) {
    score += 300;
    reasons.push("partial semantic match");
  }
  if (request.characterId && asset.characterId === request.characterId) {
    score += 250;
    reasons.push("correct character");
  }
  if (request.companionId && asset.companionId === request.companionId) {
    score += 250;
    reasons.push("correct companion");
  }
  if (asset.editoriallyApproved) {
    score += 180;
    reasons.push("editorially approved");
  }
  if (asset.technicallyUsable) {
    score += 160;
    reasons.push("technically usable");
  }
  if (asset.productionEligible) {
    score += 140;
    reasons.push("production eligible");
  }
  if (asset.preferred) {
    score += 100;
    reasons.push("preferred version");
  }

  const slotStatus = evaluateSlotEligibility(slotType, asset);
  if (slotStatus.extensionTruthful) {
    score += 60;
    reasons.push("truthful format");
  }
  if (slotStatus.transparencyRequirementsSatisfied) {
    score += 60;
    reasons.push("transparency suitable");
  }

  const matchingTags = requestTags.filter((tag) => tags.includes(tag));
  if (matchingTags.length > 0) {
    score += matchingTags.length * 25;
    reasons.push(`matched tags: ${matchingTags.join(",")}`);
  }

  if (asset.width && asset.height) {
    score += Math.min(asset.width, asset.height) / 100;
    reasons.push("usable dimensions");
  }

  score += Number(asset.version || 0);
  reasons.push(`version ${asset.version}`);

  return {
    score,
    reasons,
  };
}

function findAlternatives(registryAssets, request, slotType, selectedAssetId) {
  return registryAssets
    .filter((asset) => asset.category === request.category)
    .filter((asset) => {
      if (request.characterId && asset.characterId !== request.characterId) return false;
      if (request.companionId && asset.companionId !== request.companionId) return false;
      return true;
    })
    .map((asset) => {
      const ranking = scoreAlternative(asset, request, slotType);
      return {
        assetId: asset.assetId,
        path: asset.path,
        semanticName: asset.semanticName,
        version: asset.version,
        preferred: Boolean(asset.preferred),
        editoriallyApproved: Boolean(asset.editoriallyApproved),
        technicallyUsable: Boolean(asset.technicallyUsable),
        productionEligible: Boolean(asset.productionEligible),
        detectedFormat: asset.format,
        filenameExtension: asset.filenameExtension,
        hasAlpha: asset.hasAlpha,
        hasTransparentPixels: asset.hasTransparentPixels,
        score: ranking.score,
        resolutionReason: ranking.reasons.join("; "),
        selected: asset.assetId === selectedAssetId,
      };
    })
    .filter((entry) => entry.score > 0)
    .sort((left, right) => right.score - left.score)
    .slice(0, 12);
}

function collectRegistryVersionInconsistencies(registryAssets) {
  const results = [];
  for (const asset of registryAssets) {
    const baseName = path.basename(asset.path, path.extname(asset.path));
    const baseVersionMatch = baseName.match(/_v(\d+)$/i);
    const pathVersion = baseVersionMatch ? Number(baseVersionMatch[1]) : null;
    if (pathVersion === asset.version) {
      continue;
    }
    let recommendation = "preserve path and correct asset ID";
    if (ALIAS_RELATIVE_PATHS.includes(asset.path)) {
      recommendation = "deprecate alias and select a genuinely versioned asset";
    } else if (pathVersion == null && asset.version > 1) {
      recommendation = "preserve asset ID and schedule a controlled rename";
    } else if (pathVersion == null && asset.version === 1) {
      recommendation = "register the file as an unversioned legacy asset";
    }
    results.push({
      assetId: asset.assetId,
      path: asset.path,
      versionInAssetId: asset.version,
      versionInFilename: pathVersion,
      recommendation,
    });
  }
  return results;
}

function walkTextFiles(dirPath, results = []) {
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const absolutePath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      if (["node_modules", ".git", ".expo", "android", "ios"].includes(entry.name)) {
        continue;
      }
      walkTextFiles(absolutePath, results);
      continue;
    }
    if (TEXT_FILE_EXTENSIONS.has(path.extname(entry.name).toLowerCase())) {
      const stats = fs.statSync(absolutePath);
      if (stats.size > 1024 * 1024) {
        continue;
      }
      results.push(absolutePath);
    }
  }
  return results;
}

function findReferencePaths(targetRelativePath) {
  const results = [];
  const roots = REFERENCE_SCAN_ROOTS.map((relativeRoot) => path.join(PROJECT_ROOT, relativeRoot)).filter((absoluteRoot) =>
    fs.existsSync(absoluteRoot)
  );
  for (const root of roots) {
    for (const absolutePath of walkTextFiles(root)) {
    const content = fs.readFileSync(absolutePath, "utf8");
    if (content.includes(targetRelativePath.replace(/\//g, "\\")) || content.includes(targetRelativePath)) {
      results.push(toRelative(absolutePath));
    }
  }
  }
  return results;
}

function inferAliasSource(aliasPath, allPosePaths) {
  const absoluteAliasPath = path.join(PROJECT_ROOT, aliasPath);
  if (!fs.existsSync(absoluteAliasPath)) {
    return { sourcePath: null, bytesIdentical: false };
  }
  const aliasHash = sha256(absoluteAliasPath);
  const candidates = allPosePaths
    .filter((candidatePath) => candidatePath !== aliasPath)
    .map((candidatePath) => ({
      path: candidatePath,
      sha256: sha256(path.join(PROJECT_ROOT, candidatePath)),
    }))
    .filter((candidate) => candidate.sha256 === aliasHash)
    .sort((left, right) => {
      const leftPreferred = left.path.includes("mascot_pose_") ? 1 : 0;
      const rightPreferred = right.path.includes("mascot_pose_") ? 1 : 0;
      return rightPreferred - leftPreferred || left.path.localeCompare(right.path);
    });

  return {
    sourcePath: candidates[0]?.path || null,
    bytesIdentical: Boolean(candidates[0]),
  };
}

function buildConfidence(scoreDelta) {
  if (scoreDelta >= 200) return "high";
  if (scoreDelta >= 75) return "medium";
  return "low";
}

function computeSummary(requiredSlots, aliasAudit, inconsistentAssets, humanApprovalQueue) {
  return {
    totalRequiredSlots: requiredSlots.length,
    eligibleSlots: requiredSlots.filter((slot) => slot.productionEligibility === true).length,
    technicallyUsableButUnapprovedSlots: requiredSlots.filter(
      (slot) => slot.technicalUsabilityStatus === true && slot.editorialApprovalStatus !== true
    ).length,
    approvedButTechnicallyInvalidSlots: requiredSlots.filter(
      (slot) => slot.editorialApprovalStatus === true && slot.technicalUsabilityStatus !== true
    ).length,
    unresolvedSlots: requiredSlots.filter((slot) => slot.selectedAssetId == null).length,
    temporaryAliasesUsed: aliasAudit.filter((entry) => entry.usedByStudio).map((entry) => entry.aliasPath),
    idPathVersionInconsistencies: inconsistentAssets.length,
    existingAlternativesFound: requiredSlots.filter((slot) => slot.alternativeMatchingAssets.length > 0).length,
    assetsRequiringNewTransparentExport: humanApprovalQueue
      .filter((entry) => entry.newTransparentExportTrulyRequired)
      .map((entry) => entry.semanticRole),
    humanApprovalDecisionsRequired: humanApprovalQueue.length,
    canUnblockWithoutGeneratingNewArtwork:
      humanApprovalQueue.every((entry) => entry.newTransparentExportTrulyRequired === false),
  };
}

async function buildBrushHairAssetApprovalArtifacts() {
  const lessonData = readJson(LESSON_PATH);
  const registry = readJson(REGISTRY_PATH);
  const registryAssets = Array.isArray(registry.assets) ? registry.assets : [];
  const assetIndex = buildAssetIndex(registryAssets);
  const selectedPaths = new Set();
  const requiredSlots = [];

  for (const scene of lessonData.lessonPlan.scenes) {
    const resolvedScene = lessonData.resolvedLesson.scenes.find((entry) => entry.sceneId === scene.sceneId) || null;
    for (const [slotType, request] of Object.entries(scene.assetRequests)) {
      if (request == null) {
        continue;
      }
      const resolved = resolvedScene?.resolvedAssets?.[slotType] || null;
      const registryAsset =
        (resolved?.assetId && assetIndex.byId.get(resolved.assetId)) ||
        (resolved?.path && assetIndex.byPath.get(resolved.path)) ||
        null;
      if (resolved?.path) {
        selectedPaths.add(resolved.path);
      }
      const selectedAsset = registryAsset
        ? {
            ...registryAsset,
            ...((await inspectImage(registryAsset.path)) || {}),
          }
        : null;
      const blocker = getBlocker(slotType, selectedAsset);
      const alternatives = findAlternatives(registryAssets, request, slotType, selectedAsset?.assetId || null);
      requiredSlots.push({
        sceneId: scene.sceneId,
        sequence: scene.sequence,
        slotType,
        semanticRequest: request.semanticName,
        selectedAssetId: selectedAsset?.assetId || null,
        selectedPath: selectedAsset?.path || null,
        version: selectedAsset?.version || null,
        preferredStatus: selectedAsset?.preferred === true,
        editorialApprovalStatus: selectedAsset?.editoriallyApproved === true,
        technicalUsabilityStatus: selectedAsset?.technicallyUsable === true,
        productionEligibility: selectedAsset?.productionEligible === true,
        detectedFormat: selectedAsset?.detectedFormat || selectedAsset?.format || null,
        filenameExtension: selectedAsset?.filenameExtension || null,
        width: selectedAsset?.width || null,
        height: selectedAsset?.height || null,
        hasAlphaChannel: selectedAsset?.hasAlpha === true,
        hasTransparentPixels: selectedAsset?.hasTransparentPixels === true,
        opacityRequirement: getSlotRequirements(slotType).opacityRequirement,
        sha256: selectedAsset?.sha256 || null,
        exactBlockerCode: blocker.code,
        exactBlockerExplanation: blocker.explanation,
        alternativeMatchingAssets: alternatives,
      });
    }
  }

  const posePaths = registryAssets
    .map((asset) => asset.path)
    .filter((assetPath) => assetPath.startsWith("assets/mascot/poses/"));
  const aliasAudit = [];
  for (const aliasPath of ALIAS_RELATIVE_PATHS) {
    const inspected = await inspectImage(aliasPath);
    const source = inferAliasSource(aliasPath, posePaths);
    const references = findReferencePaths(aliasPath).filter(
      (entry) =>
        !entry.startsWith("assets/yimma-studio/") &&
        !entry.startsWith("data/yimma-studio/") &&
        !entry.endsWith("assets-files.txt")
    );
    const usedByStudio = selectedPaths.has(aliasPath);
    const usedOnlyByLegacyTests =
      references.length > 0 &&
      references.every((entry) => entry.includes("/tests/") || entry.includes("scripts/test-"));
    aliasAudit.push({
      aliasPath,
      sourceFileCopiedFrom: source.sourcePath,
      bytesIdentical: source.bytesIdentical,
      detectedRealFormat: inspected.detectedFormat,
      extensionTruthful:
        inspected.detectedFormat === inspected.filenameExtension ||
        (inspected.detectedFormat === "jpeg" && ["jpg", "jpeg"].includes(inspected.filenameExtension)),
      hasAlpha: inspected.hasAlpha,
      hasTransparentPixels: inspected.hasTransparentPixels,
      usedByStudio,
      usedOnlyByLegacyTests,
      shouldBeDeprecated: usedByStudio === false && source.bytesIdentical === true,
      referencePaths: references,
    });
  }

  const inconsistentAssets = collectRegistryVersionInconsistencies(registryAssets);
  const blockedSlots = requiredSlots.filter((slot) => slot.exactBlockerCode !== "NONE");
  const humanApprovalQueue = blockedSlots
    .map((slot) => {
      const viableAlternatives = slot.alternativeMatchingAssets.filter(
        (entry) => entry.productionEligible || (entry.technicallyUsable && entry.editoriallyApproved)
      );
      const recommendedCandidate = viableAlternatives[0] || slot.alternativeMatchingAssets[0] || null;
      const currentScore =
        slot.alternativeMatchingAssets.find((entry) => entry.selected)?.score || 0;
      const recommendedScore = recommendedCandidate?.score || 0;
      const requiresHumanReview =
        slot.technicalUsabilityStatus === true ||
        viableAlternatives.length > 0 ||
        slot.exactBlockerCode === "ASSET_NOT_EDITORIALLY_APPROVED";
      if (!requiresHumanReview) {
        return null;
      }
      return {
        sceneId: slot.sceneId,
        sequence: slot.sequence,
        semanticRole: `${slot.sceneId}:${slot.slotType}`,
        currentSelection: {
          assetId: slot.selectedAssetId,
          path: slot.selectedPath,
          editorialApprovalStatus: slot.editorialApprovalStatus,
          technicalUsabilityStatus: slot.technicalUsabilityStatus,
          productionEligibility: slot.productionEligibility,
        },
        alternativeCandidates: slot.alternativeMatchingAssets.slice(0, 5),
        whyCurrentAssetIsBlocked: {
          code: slot.exactBlockerCode,
          explanation: slot.exactBlockerExplanation,
        },
        whatMustBeVisuallyReviewed:
          slot.technicalUsabilityStatus === true
            ? "Editorial suitability and semantic appropriateness for the pilot scene."
            : "Whether an alternative asset is visually acceptable or a new transparent export is required.",
        recommendedCandidate,
        confidence: buildConfidence(recommendedScore - currentScore),
        newTransparentExportTrulyRequired:
          viableAlternatives.length === 0 && slot.technicalUsabilityStatus !== true,
      };
    })
    .filter(Boolean);

  const summary = computeSummary(requiredSlots, aliasAudit, inconsistentAssets, humanApprovalQueue);

  const report = {
    generatedAt: new Date().toISOString(),
    lessonId: lessonData.lessonPlan.lessonId,
    registryVersion: registry.registryVersion,
    summary,
    requiredSlots,
    aliasAudit,
    idPathVersionInconsistencies: inconsistentAssets,
  };

  ensureDir(REPORT_PATH);
  ensureDir(QUEUE_PATH);
  fs.writeFileSync(REPORT_PATH, `${JSON.stringify(report, null, 2)}\n`);
  const persistedReport = readJson(REPORT_PATH);
  persistedReport.summary = computeSummary(
    persistedReport.requiredSlots || [],
    persistedReport.aliasAudit || [],
    persistedReport.idPathVersionInconsistencies || [],
    humanApprovalQueue
  );
  fs.writeFileSync(REPORT_PATH, `${JSON.stringify(persistedReport, null, 2)}\n`);
  fs.writeFileSync(
    QUEUE_PATH,
    `${JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        lessonId: lessonData.lessonPlan.lessonId,
        decisions: humanApprovalQueue,
      },
      null,
      2
    )}\n`
  );

  return {
    reportPath: toRelative(REPORT_PATH),
    queuePath: toRelative(QUEUE_PATH),
    summary,
  };
}

module.exports = {
  buildBrushHairAssetApprovalArtifacts,
};

if (require.main === module) {
  Promise.resolve()
    .then(() => buildBrushHairAssetApprovalArtifacts())
    .then((result) => {
      console.log(JSON.stringify(result, null, 2));
    })
    .catch((error) => {
      console.error("build-brush-hair-asset-approval-report FAIL");
      console.error(error instanceof Error ? error.stack || error.message : error);
      process.exit(1);
    });
}
