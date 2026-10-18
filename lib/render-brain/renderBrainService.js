"use strict";

const fs = require("fs");
const path = require("path");
const { createKnowledgeGraphService } = require("../knowledge-graph/knowledgeGraphService");
const { createCharacterBibleLoader } = require("../character-brain/characterBibleLoader");
const { createProviderCapabilityRegistry } = require("./providerCapabilityRegistry");
const { selectMediaType: selectMediaTypeEngine } = require("./mediaTypeEngine");
const { matchCapabilities: matchCapabilitiesEngine } = require("./capabilityMatcher");
const { generateRenderPlan: generateRenderPlanEngine } = require("./renderPlanGenerator");
const { generateRenderRequest: generateRenderRequestEngine } = require("./renderRequestGenerator");
const { generateQualityChecks, generateQualityReport } = require("./qualityValidationEngine");
const { generateFallbackPlan: generateFallbackPlanEngine } = require("./fallbackEngine");
const { createMediaAssetRecord: createMediaAssetRecordEngine } = require("./mediaAssetRecordGenerator");
const {
  clone,
  validateRenderBrainDependencies,
  validateRenderBrainOptions,
  validateRenderPlan,
  validateRenderRequest,
  validateQualityReport,
  validateMediaAssetRecord,
} = require("./validation");

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function readJson(filePath, fallback) {
  if (!fs.existsSync(filePath)) {
    return clone(fallback);
  }
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function writeJson(filePath, value) {
  ensureDir(path.dirname(filePath));
  fs.writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`);
}

function createRenderBrainService(options = {}) {
  const dataRoot = path.resolve(options.dataRoot || path.join(process.cwd(), "data", "render-brain"));
  const renderPlansRoot = path.join(dataRoot, "render-plans");
  const renderRequestsRoot = path.join(dataRoot, "render-requests");
  const qualityReportsRoot = path.join(dataRoot, "quality-reports");
  const assetRecordsRoot = path.join(dataRoot, "asset-records");
  [renderPlansRoot, renderRequestsRoot, qualityReportsRoot, assetRecordsRoot].forEach(ensureDir);

  const knowledgeGraphService = options.knowledgeGraphService || createKnowledgeGraphService();
  const characterBibleLoader = options.characterBibleLoader || createCharacterBibleLoader();
  const capabilityRegistry = options.capabilityRegistry || createProviderCapabilityRegistry();

  function getHistoryPath(rootPath, childId) {
    return path.join(rootPath, `${childId}.json`);
  }

  function loadHistory(rootPath, childId, key) {
    return readJson(getHistoryPath(rootPath, childId), {
      childId,
      [key]: [],
    });
  }

  function saveHistory(rootPath, childId, history) {
    writeJson(getHistoryPath(rootPath, childId), history);
  }

  function validateDependencies(directionBlueprint, characterPerformance, options = {}) {
    return validateRenderBrainDependencies({
      directionBlueprint,
      characterPerformance,
      knowledgeGraphService: options.knowledgeGraphService || knowledgeGraphService,
      characterBibleLoader: options.characterBibleLoader || characterBibleLoader,
    });
  }

  function selectMediaType(directionBlueprint, characterPerformance, options = {}) {
    const validatedOptions = validateRenderBrainOptions(options);
    const validated = validateDependencies(directionBlueprint, characterPerformance);
    return selectMediaTypeEngine(
      validated.directionBlueprint,
      validated.characterPerformance,
      validatedOptions.runtimeConstraints || {}
    );
  }

  function matchCapabilities(directionBlueprint, characterPerformance, options = {}) {
    const validatedOptions = validateRenderBrainOptions(options);
    const validated = validateDependencies(directionBlueprint, characterPerformance);
    const mediaTypeDecision = options.mediaTypeDecision
      ? options.mediaTypeDecision
      : selectMediaType(validated.directionBlueprint, validated.characterPerformance, validatedOptions);
    return matchCapabilitiesEngine({
      mediaType: mediaTypeDecision.mediaType,
      directionBlueprint: validated.directionBlueprint,
      characterPerformance: validated.characterPerformance,
      capabilityRegistry,
      availableCapabilityIds: validatedOptions.availableCapabilityIds || null,
    });
  }

  function generateFallbackPlan(renderPlanOrContext) {
    if (renderPlanOrContext.selectedMediaType && renderPlanOrContext.capabilityRequirements) {
      return generateFallbackPlanEngine({
        mediaType: renderPlanOrContext.selectedMediaType,
        capabilityMatch: renderPlanOrContext.capabilityRequirements,
      });
    }
    return generateFallbackPlanEngine(renderPlanOrContext);
  }

  function generateRenderPlan(directionBlueprint, characterPerformance, options = {}) {
    const validatedOptions = validateRenderBrainOptions(options);
    const validated = validateDependencies(directionBlueprint, characterPerformance);
    const mediaTypeDecision = selectMediaType(
      validated.directionBlueprint,
      validated.characterPerformance,
      validatedOptions
    );
    const capabilityMatch = matchCapabilities(validated.directionBlueprint, validated.characterPerformance, {
      ...validatedOptions,
      mediaTypeDecision,
    });
    const qualityRequirements = generateQualityChecks({
      selectedMediaType: mediaTypeDecision.mediaType,
      capabilityRequirements: capabilityMatch,
    });
    const fallbackPlan = generateFallbackPlanEngine({
      mediaType: mediaTypeDecision.mediaType,
      capabilityMatch,
    });
    const renderPlan = generateRenderPlanEngine({
      directionBlueprint: validated.directionBlueprint,
      characterPerformance: validated.characterPerformance,
      mediaTypeDecision,
      capabilityMatch,
      fallbackPlan,
      qualityRequirements,
    });
    validateRenderPlan(renderPlan);
    const history = loadHistory(renderPlansRoot, renderPlan.childId, "renderPlans");
    history.renderPlans.push(renderPlan);
    saveHistory(renderPlansRoot, renderPlan.childId, history);
    return clone(renderPlan);
  }

  function generateRenderRequest(directionBlueprint, characterPerformance, options = {}) {
    const renderPlan = options.renderPlan || generateRenderPlan(directionBlueprint, characterPerformance, options);
    const validatedPlan = validateRenderPlan(renderPlan);
    const validated = validateDependencies(directionBlueprint, characterPerformance);
    const renderRequest = generateRenderRequestEngine(
      validatedPlan,
      validated.directionBlueprint,
      validated.characterPerformance,
      options
    );
    validateRenderRequest(renderRequest);
    const history = loadHistory(renderRequestsRoot, renderRequest.childId, "renderRequests");
    history.renderRequests.push(renderRequest);
    saveHistory(renderRequestsRoot, renderRequest.childId, history);
    return clone(renderRequest);
  }

  function generateQualityChecksReport(renderPlan, renderRequest) {
    const validatedPlan = validateRenderPlan(renderPlan);
    const validatedRequest = validateRenderRequest(renderRequest);
    const qualityReport = generateQualityReport(validatedPlan, validatedRequest);
    validateQualityReport(qualityReport);
    const history = loadHistory(qualityReportsRoot, validatedPlan.childId, "qualityReports");
    history.qualityReports.push(qualityReport);
    saveHistory(qualityReportsRoot, validatedPlan.childId, history);
    return clone(qualityReport);
  }

  function createMediaAssetRecord(renderPlan, renderRequest, qualityReport) {
    const validatedPlan = validateRenderPlan(renderPlan);
    const validatedRequest = validateRenderRequest(renderRequest);
    const validatedQualityReport = validateQualityReport(qualityReport);
    const assetRecord = createMediaAssetRecordEngine(validatedPlan, validatedRequest, validatedQualityReport);
    validateMediaAssetRecord(assetRecord);
    const history = loadHistory(assetRecordsRoot, validatedPlan.childId, "assetRecords");
    history.assetRecords.push(assetRecord);
    saveHistory(assetRecordsRoot, validatedPlan.childId, history);
    return clone(assetRecord);
  }

  function explainRenderDecision(renderPlanId) {
    const planFiles = fs.readdirSync(renderPlansRoot).filter((entry) => entry.endsWith(".json"));
    for (const fileName of planFiles) {
      const history = readJson(path.join(renderPlansRoot, fileName), { renderPlans: [] });
      const found = (history.renderPlans || []).find((entry) => entry.renderPlanId === renderPlanId);
      if (found) {
        return clone(found.explanation);
      }
    }
    throw new Error(`Render plan not found: ${renderPlanId}`);
  }

  return {
    generateRenderPlan,
    generateRenderRequest,
    selectMediaType,
    matchCapabilities,
    generateQualityChecks: generateQualityChecksReport,
    generateFallbackPlan,
    createMediaAssetRecord,
    validateRenderPlan,
    explainRenderDecision,
    _internal: {
      knowledgeGraphService,
      characterBibleLoader,
      capabilityRegistry,
      dataRoot,
      renderPlansRoot,
      renderRequestsRoot,
      qualityReportsRoot,
      assetRecordsRoot,
    },
  };
}

module.exports = {
  createRenderBrainService,
};
