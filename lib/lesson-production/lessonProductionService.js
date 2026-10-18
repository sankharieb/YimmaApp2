"use strict";

const fs = require("fs");
const path = require("path");
const sharp = require("sharp");
const { createLessonComposerService } = require("../lesson-composer/lessonComposerService");
const { createCharacterAssetLibrary } = require("../character-library/characterAssetLibrary");
const { generateSceneRenderPackages: generateSceneRenderPackagesEngine } = require("./sceneRenderPackageGenerator");
const { composeScene } = require("./sceneCompositor");
const { summarizeSceneQuality, validateSceneAsset: validateSceneAssetEngine } = require("./sceneQualityCoordinator");
const { buildLessonSequenceManifest } = require("./lessonSequenceManifest");
const { assertContinuityStable } = require("./sceneContinuityContext");
const { validateLessonVisualSequence, validateSceneRenderPackage } = require("./lessonProductionValidation");
const {
  LESSON_PRODUCTION_CONTRACT_TYPE,
  LESSON_PRODUCTION_CONTRACT_VERSION,
  LESSON_PRODUCTION_STATUS,
} = require("./lessonProductionTypes");

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function writeJson(filePath, value) {
  ensureDir(path.dirname(filePath));
  fs.writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`);
}

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function buildSceneAssetPreview(imagePath) {
  return {
    available: true,
    format: "png",
    encoding: "base64",
    data: fs.readFileSync(imagePath).toString("base64"),
  };
}

function isPoseLibraryFailure(error) {
  return (
    error &&
    typeof error === "object" &&
    typeof error.code === "string" &&
    error.code.startsWith("POSE_ASSET_")
  );
}

function buildFailedLessonVisualSequence({
  lessonProductionId,
  lessonPackage,
  missionId,
  continuityContext,
  createdAt,
  poseFailures,
  scenePoseDiagnostics,
}) {
  return {
    contractType: LESSON_PRODUCTION_CONTRACT_TYPE,
    contractVersion: LESSON_PRODUCTION_CONTRACT_VERSION,
    lessonProductionId,
    lessonPackageId: lessonPackage.lessonPackageId,
    missionId: missionId || null,
    childId: lessonPackage.childId,
    skillId: lessonPackage.skillId,
    sceneCount: 6,
    status: LESSON_PRODUCTION_STATUS.FAILED,
    continuityContext: continuityContext || {},
    sceneAssets: [],
    sceneDiagnostics: scenePoseDiagnostics || [],
    sequenceManifest: {
      lessonPackageId: lessonPackage.lessonPackageId,
      lessonProductionId,
      sceneCount: 6,
      status: "failed",
      sceneOrder: lessonPackage.sceneBlueprints.slice(0, 6).map((scene) => ({
        sceneId: scene.sceneId,
        sceneIndex: scene.sceneIndex,
        title: scene.title,
        purpose: scene.purpose,
      })),
      continuityDigest: {},
      createdAt,
    },
    qualitySummary: {
      generatedCount: 0,
      failedScenes: [],
      allScenesGenerated: false,
      sequenceQualityStatus: "failed",
      error: {
        code: "POSE_LIBRARY_NOT_PRODUCTION_READY",
        missingOrInvalidPoses: poseFailures,
        message:
          "Approved transparent Yimma pose assets are required before six-scene production can run.",
      },
    },
    humanReviewSummary: {
      reviewStatus: "not_reviewed",
      officialAssetEligible: false,
      publicationStatus: "NOT_REVIEWED",
    },
    createdAt,
    completedAt: new Date().toISOString(),
    error: {
      code: "POSE_LIBRARY_NOT_PRODUCTION_READY",
      missingOrInvalidPoses: poseFailures,
      message:
        "Approved transparent Yimma pose assets are required before six-scene production can run.",
    },
  };
}

function createLessonProductionService(options = {}) {
  const projectRoot = path.resolve(options.projectRoot || process.cwd());
  const dataRoot = path.resolve(options.dataRoot || path.join(projectRoot, "data", "lesson-production"));
  const lessonsRoot = path.join(dataRoot, "lessons");
  const scenesRoot = path.join(dataRoot, "scenes");
  const manifestsRoot = path.join(dataRoot, "manifests");
  const debugRoot = path.join(dataRoot, "debug");
  for (const dirPath of [lessonsRoot, scenesRoot, manifestsRoot, debugRoot]) {
    ensureDir(dirPath);
  }

  const lessonComposerService =
    options.lessonComposerService ||
    createLessonComposerService({
      dataRoot: path.join(projectRoot, "data", "lesson-composer"),
    });
  const characterAssetLibrary =
    options.characterAssetLibrary ||
    createCharacterAssetLibrary({
      projectRoot,
    });

  function getLessonPath(lessonProductionId) {
    return path.join(lessonsRoot, `${lessonProductionId}.json`);
  }

  function getManifestPath(lessonProductionId) {
    return path.join(manifestsRoot, `${lessonProductionId}.json`);
  }

  function getSceneDirectory(lessonProductionId) {
    return path.join(scenesRoot, lessonProductionId);
  }

  function getSceneMetadataPath(lessonProductionId, sceneAssetId) {
    return path.join(getSceneDirectory(lessonProductionId), `${sceneAssetId}.json`);
  }

  function getSceneImagePath(lessonProductionId, sceneAssetId) {
    return path.join(getSceneDirectory(lessonProductionId), `${sceneAssetId}.png`);
  }

  function getDebugPath(lessonProductionId) {
    return path.join(debugRoot, `${lessonProductionId}.json`);
  }

  function listExistingLessonFiles() {
    return fs.existsSync(lessonsRoot)
      ? fs.readdirSync(lessonsRoot).filter((entry) => entry.endsWith(".json"))
      : [];
  }

  function findExistingLessonByMissionId(missionId) {
    if (!missionId) {
      return null;
    }
    for (const fileName of listExistingLessonFiles()) {
      const lesson = readJson(path.join(lessonsRoot, fileName));
      if (lesson.missionId === missionId) {
        return lesson;
      }
    }
    return null;
  }

  async function renderScene(sceneRenderPackage, optionsForRender = {}) {
    validateSceneRenderPackage(sceneRenderPackage);
    const lessonProductionId = optionsForRender.lessonProductionId;
    const imagePath = optionsForRender.imagePath;
    const sceneBackground = {
      background: sceneRenderPackage.requiredAssets.background,
      mirror: sceneRenderPackage.requiredAssets.mirror,
      sink: sceneRenderPackage.requiredAssets.sink,
      hairbrush: sceneRenderPackage.requiredAssets.hairbrush,
    };
    const yimmaPose = {
      absolutePath: sceneRenderPackage.requiredAssets.yimmaPose,
    };

    const { buffer, diagnostics } = await composeScene(
      sceneBackground,
      yimmaPose,
      {
        ...sceneRenderPackage.compositionPlan,
        sceneIndex: sceneRenderPackage.sceneIndex,
      }
    );
    ensureDir(path.dirname(imagePath));
    await sharp(buffer).png().toFile(imagePath);

    return {
      sceneAssetId: `${lessonProductionId}_scene_${String(sceneRenderPackage.sceneIndex).padStart(2, "0")}`,
      lessonProductionId,
      lessonPackageId: sceneRenderPackage.lessonPackageId,
      sceneRenderPackageId: sceneRenderPackage.sceneRenderPackageId,
      sceneId: sceneRenderPackage.sceneId,
      sceneIndex: sceneRenderPackage.sceneIndex,
      title: sceneRenderPackage.title,
      purpose: sceneRenderPackage.purpose,
      educationalObjective: sceneRenderPackage.educationalObjective,
      poseId: sceneRenderPackage.characterPlan.poseId,
      status: "generated",
      imagePath,
      imageFormat: "png",
      width: sceneRenderPackage.compositionPlan.canvas.width,
      height: sceneRenderPackage.compositionPlan.canvas.height,
      continuitySnapshot: {
        characterAssetVersion:
          sceneRenderPackage.continuityRequirements.characterAssetVersion,
        environmentLayoutVersion:
          sceneRenderPackage.continuityRequirements.environmentLayoutVersion,
        hairbrushAssetId: sceneRenderPackage.continuityRequirements.hairbrushAssetId,
      },
      poseDiagnostics: sceneRenderPackage.poseDiagnostics,
      compositorDiagnostics: diagnostics,
      qualityAssessment: {
        qualityStatus: "generated_for_review",
        integratedScene: true,
        identityLocked: true,
      },
      previewImage: buildSceneAssetPreview(imagePath),
      createdAt: new Date().toISOString(),
    };
  }

  async function composeLessonVisualSequence(input) {
    const existing = input.useCache === true ? findExistingLessonByMissionId(input.missionId || null) : null;
    if (existing) {
      return getLessonVisualSequence(existing.lessonProductionId);
    }

    const lessonPackage =
      input.lessonPackage ||
      lessonComposerService.composeLessonPackage({
        childId: input.childId,
        skillId: input.skillId,
        developmentSnapshot: input.developmentSnapshot || null,
        growthPlan: input.growthPlan || null,
        caregiverContext: input.caregiverContext || {},
        sessionConstraints: input.sessionConstraints || {},
        runtimeContext: input.runtimeContext || {},
      });

    const characterContext = characterAssetLibrary.buildCharacterContext({
      characterId: "yimma",
      requireIdentityLock: true,
    });
    const lessonProductionId = `lesson_production_${lessonPackage.lessonPackageId}`;
    const createdAt = new Date().toISOString();

    let generatedPackages;
    try {
      generatedPackages = await generateSceneRenderPackagesEngine({
        lessonPackage,
        characterContext,
        projectRoot,
      });
    } catch (error) {
      if (!isPoseLibraryFailure(error)) {
        throw error;
      }
      const failedSequence = buildFailedLessonVisualSequence({
        lessonProductionId,
        lessonPackage,
        missionId: input.missionId,
        continuityContext: {},
        createdAt,
        poseFailures: error.details?.missingOrInvalidPoses || [
          {
            code: error.code,
            sceneIndex: error.details?.sceneIndex || null,
            poseId: error.details?.semanticPose || error.details?.approvedPoseId || null,
            semanticPose: error.details?.semanticPose || error.details?.approvedPoseId || null,
            resolvedAssetId: error.details?.assetId || null,
            relativePath: error.details?.relativePath || null,
            detectedFormat: error.details?.detectedFormat || null,
            message: error.message,
          },
        ],
        scenePoseDiagnostics: error.details?.scenePoseDiagnostics || [],
      });
      writeJson(getLessonPath(lessonProductionId), failedSequence);
      writeJson(getManifestPath(lessonProductionId), failedSequence.sequenceManifest);
      writeJson(getDebugPath(lessonProductionId), {
        lessonPackageId: lessonPackage.lessonPackageId,
        error: failedSequence.error,
      });
      return failedSequence;
    }
    const sceneAssets = [];
    for (const sceneRenderPackage of generatedPackages.sceneRenderPackages) {
      const sceneAssetId = `${lessonProductionId}_scene_${String(sceneRenderPackage.sceneIndex).padStart(2, "0")}`;
      const sceneImagePath = getSceneImagePath(lessonProductionId, sceneAssetId);
      const sceneAsset = await renderScene(sceneRenderPackage, {
        lessonProductionId,
        imagePath: sceneImagePath,
      });
      validateSceneAssetEngine(sceneAsset);
      sceneAssets.push(sceneAsset);
      writeJson(getSceneMetadataPath(lessonProductionId, sceneAsset.sceneAssetId), sceneAsset);
    }

    assertContinuityStable(generatedPackages.continuityContext, sceneAssets);
    const qualitySummary = summarizeSceneQuality(sceneAssets);

    const lessonVisualSequence = {
      contractType: LESSON_PRODUCTION_CONTRACT_TYPE,
      contractVersion: LESSON_PRODUCTION_CONTRACT_VERSION,
      lessonProductionId,
      lessonPackageId: lessonPackage.lessonPackageId,
      missionId: input.missionId || null,
      childId: lessonPackage.childId,
      skillId: lessonPackage.skillId,
      sceneCount: sceneAssets.length,
      status:
        qualitySummary.allScenesGenerated
          ? LESSON_PRODUCTION_STATUS.GENERATED
          : LESSON_PRODUCTION_STATUS.PARTIALLY_GENERATED,
      continuityContext: generatedPackages.continuityContext,
      sceneAssets,
      sceneDiagnostics: sceneAssets.map((sceneAsset) => ({
        sceneIndex: sceneAsset.sceneIndex,
        ...sceneAsset.poseDiagnostics,
      })),
      sequenceManifest: {},
      qualitySummary,
      humanReviewSummary: {
        reviewStatus: "not_reviewed",
        officialAssetEligible: false,
        publicationStatus: "NOT_REVIEWED",
      },
      createdAt,
      completedAt: new Date().toISOString(),
    };
    lessonVisualSequence.sequenceManifest = buildLessonSequenceManifest({
      lessonVisualSequence,
    });
    validateLessonVisualSequence(lessonVisualSequence);

    writeJson(getLessonPath(lessonProductionId), lessonVisualSequence);
    writeJson(getManifestPath(lessonProductionId), lessonVisualSequence.sequenceManifest);
    writeJson(getDebugPath(lessonProductionId), {
      lessonPackageId: lessonPackage.lessonPackageId,
      sceneRenderPackages: generatedPackages.sceneRenderPackages,
    });

    return lessonVisualSequence;
  }

  async function generateSceneRenderPackages(lessonPackage) {
    const characterContext = characterAssetLibrary.buildCharacterContext({
      characterId: "yimma",
      requireIdentityLock: true,
    });
    return generateSceneRenderPackagesEngine({
      lessonPackage,
      characterContext,
      projectRoot,
    });
  }

  function validateSceneAsset(sceneAsset) {
    return validateSceneAssetEngine(sceneAsset);
  }

  function generateLessonSequenceManifest(lessonPackageId) {
    for (const fileName of listExistingLessonFiles()) {
      const lesson = readJson(path.join(lessonsRoot, fileName));
      if (lesson.lessonPackageId === lessonPackageId) {
        return buildLessonSequenceManifest({ lessonVisualSequence: lesson });
      }
    }
    throw new Error(`Lesson production not found for lessonPackageId: ${lessonPackageId}`);
  }

  function getLessonVisualSequence(lessonProductionId) {
    const lessonPath = getLessonPath(lessonProductionId);
    if (!fs.existsSync(lessonPath)) {
      throw new Error(`Lesson visual sequence not found: ${lessonProductionId}`);
    }
    const lesson = readJson(lessonPath);
    lesson.sceneAssets = lesson.sceneAssets.map((sceneAsset) =>
      sceneAsset.imagePath
        ? {
            ...sceneAsset,
            previewImage: buildSceneAssetPreview(sceneAsset.imagePath),
          }
        : sceneAsset
    );
    return lesson;
  }

  function getSceneAsset(sceneAssetId) {
    const directories = fs.existsSync(scenesRoot)
      ? fs.readdirSync(scenesRoot, { withFileTypes: true }).filter((entry) => entry.isDirectory())
      : [];
    for (const directory of directories) {
      const metadataPath = path.join(scenesRoot, directory.name, `${sceneAssetId}.json`);
      if (fs.existsSync(metadataPath)) {
        const sceneAsset = readJson(metadataPath);
        return {
          ...sceneAsset,
          previewImage: buildSceneAssetPreview(sceneAsset.imagePath),
        };
      }
    }
    throw new Error(`Scene asset not found: ${sceneAssetId}`);
  }

  function explainLessonProduction(lessonProductionId) {
    const lesson = getLessonVisualSequence(lessonProductionId);
    return {
      lessonProductionId: lesson.lessonProductionId,
      lessonPackageId: lesson.lessonPackageId,
      missionId: lesson.missionId,
      sceneCount: lesson.sceneCount,
      continuityContext: lesson.continuityContext,
      qualitySummary: lesson.qualitySummary,
      humanReviewSummary: lesson.humanReviewSummary,
      sceneOverview: lesson.sceneAssets.map((sceneAsset) => ({
        sceneIndex: sceneAsset.sceneIndex,
        title: sceneAsset.title,
        purpose: sceneAsset.purpose,
        poseId: sceneAsset.poseDiagnostics ? sceneAsset.poseDiagnostics.poseId || null : null,
        qualityStatus: sceneAsset.qualityAssessment?.qualityStatus || "unknown",
      })),
    };
  }

  return {
    composeLessonVisualSequence,
    generateSceneRenderPackages,
    renderScene,
    composeScene,
    validateSceneAsset,
    generateLessonSequenceManifest,
    getLessonVisualSequence,
    getSceneAsset,
    explainLessonProduction,
    _internal: {
      dataRoot,
      lessonsRoot,
      scenesRoot,
      manifestsRoot,
      debugRoot,
      lessonComposerService,
      characterAssetLibrary,
      findExistingLessonByMissionId,
    },
  };
}

module.exports = {
  createLessonProductionService,
};
