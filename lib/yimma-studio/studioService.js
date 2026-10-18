"use strict";

const path = require("path");
const { createStudioAssetRegistry } = require("./asset-registry");
const { createStudioAssetQueryService } = require("./asset-query");
const { createStudioLessonComposer } = require("./lesson-composer");
const { createStudioProductionResolver } = require("./production-resolver");
const { createStudioAnimationMapper } = require("./animation-mapper");
const { createStudioNarrationPlanner } = require("./narration-planner");
const { createStudioRenderManifestBuilder } = require("./render-manifest");
const { createStudioProductionValidator } = require("./production-validator");
const { createStudioVideoRenderer } = require("./video-renderer");

function createYimmaStudioService(options = {}) {
  const projectRoot = path.resolve(options.projectRoot || process.cwd());
  const assetRegistry = options.assetRegistry || createStudioAssetRegistry({ projectRoot });
  const assetQueryService = options.assetQueryService || createStudioAssetQueryService({ assetRegistry });
  const lessonComposer = options.lessonComposer || createStudioLessonComposer();
  const productionResolver =
    options.productionResolver || createStudioProductionResolver({ assetQueryService });
  const animationMapper = options.animationMapper || createStudioAnimationMapper();
  const narrationPlanner = options.narrationPlanner || createStudioNarrationPlanner();
  const renderManifestBuilder =
    options.renderManifestBuilder || createStudioRenderManifestBuilder();
  const productionValidator =
    options.productionValidator || createStudioProductionValidator({ projectRoot, assetRegistry });
  const videoRenderer = options.videoRenderer || createStudioVideoRenderer();

  function buildTrainingLesson(input = {}, outputOptions = {}) {
    const lessonPlan = lessonComposer.composeLesson(input);
    const resolvedLesson = productionResolver.resolveLessonPlan(lessonPlan);
    const animationPlan = animationMapper.mapResolvedLesson(resolvedLesson);
    const narrationPlan = narrationPlanner.planLesson(resolvedLesson);
    const renderManifest = renderManifestBuilder.buildRenderManifest({
      lessonPlan,
      resolvedLesson,
      animationPlan,
      narrationPlan,
    });
    const productionStatus = productionValidator.validate({
      lessonPlan,
      resolvedLesson,
      animationPlan,
      narrationPlan,
      renderManifest,
    });
    renderManifest.validation.renderReady = productionStatus.ready;
    const renderer = videoRenderer.renderLesson(renderManifest, outputOptions);

    return {
      lessonPlan,
      resolvedLesson,
      animationPlan,
      narrationPlan,
      renderManifest,
      productionStatus,
      renderer,
    };
  }

  return {
    buildTrainingLesson,
    _internal: {
      projectRoot,
      assetRegistry,
      assetQueryService,
    },
  };
}

module.exports = {
  createYimmaStudioService,
};
