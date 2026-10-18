"use strict";

const fs = require("fs");
const path = require("path");
const { validateArtifactRegistration, createChecksum, clone, validatePipelineArtifacts } = require("./validation");
const { ARTIFACT_CONTRACT_KEYS } = require("./types");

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

function createArtifactRegistry(options = {}) {
  const artifactsRoot = path.resolve(options.artifactsRoot || path.join(process.cwd(), "data", "mission-runtime", "artifacts"));
  ensureDir(artifactsRoot);

  function getRegistryPath(missionId) {
    return path.join(artifactsRoot, `${missionId}.json`);
  }

  function listArtifacts(missionId) {
    const registry = readJson(getRegistryPath(missionId), {
      missionId,
      artifacts: [],
    });
    return registry.artifacts.map((entry) => clone(entry));
  }

  function deriveArtifactId(artifact) {
    return (
      artifact.snapshotId ||
      artifact.growthPlanId ||
      artifact.lessonBlueprintId ||
      artifact.performanceBlueprintId ||
      artifact.sessionId ||
      artifact.directionBlueprintId ||
      artifact.characterPerformanceId ||
      artifact.renderPlanId ||
      artifact.renderRequestId ||
      artifact.timelineId ||
      artifact.qualityReportId ||
      artifact.assetId ||
      artifact.providerExecutionPlanId ||
      artifact.providerExecutionResultId
    );
  }

  function createArtifactEntry(missionId, sourcePipelineRun, artifact, location, artifactKey) {
    const artifactId = deriveArtifactId(artifact);
    return validateArtifactRegistration({
      artifactId,
      contractType: artifact.contractName,
      contractVersion: artifact.contractVersion || artifact.schemaVersion,
      createdAt: artifact.producedAt || artifact.generatedAt || artifact.createdAt || new Date().toISOString(),
      sourceMission: missionId,
      sourcePipelineRun,
      checksum: createChecksum(artifact),
      location,
      artifactKey,
    });
  }

  function writeRegistry(missionId, pipelineRunId, artifacts) {
    writeJson(getRegistryPath(missionId), {
      missionId,
      pipelineRunId,
      artifacts,
      updatedAt: new Date().toISOString(),
    });
  }

  function registerArtifacts(missionId, pipelineRunId, runRoot, artifacts) {
    const validatedArtifacts = validatePipelineArtifacts(artifacts);
    const registered = [];

    for (const key of ARTIFACT_CONTRACT_KEYS) {
      const artifact = validatedArtifacts[key];
      const entry = createArtifactEntry(missionId, pipelineRunId, artifact, path.join(runRoot, "artifacts", `${key}.json`), key);
      registered.push(entry);
    }

    writeRegistry(missionId, pipelineRunId, registered);

    return registered.map((entry) => clone(entry));
  }

  function registerArtifact(missionId, sourcePipelineRun, artifact, location, artifactKey = null) {
    const current = readJson(getRegistryPath(missionId), {
      missionId,
      pipelineRunId: sourcePipelineRun,
      artifacts: [],
    });
    const entry = createArtifactEntry(missionId, sourcePipelineRun, artifact, location, artifactKey);
    const filtered = current.artifacts.filter(
      (existing) =>
        !(
          existing.artifactId === entry.artifactId &&
          existing.contractType === entry.contractType &&
          existing.sourcePipelineRun === entry.sourcePipelineRun
        )
    );
    filtered.push(entry);
    writeRegistry(missionId, sourcePipelineRun, filtered);
    return clone(entry);
  }

  return {
    registerArtifacts,
    registerArtifact,
    listArtifacts,
    _internal: {
      artifactsRoot,
      getRegistryPath,
    },
  };
}

module.exports = {
  createArtifactRegistry,
};
