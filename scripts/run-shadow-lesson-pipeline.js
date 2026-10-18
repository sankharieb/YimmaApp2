"use strict";

const { createShadowLessonPipeline, persistShadowLessonArtifacts, hashArtifactSet } = require("../lib/shadow-pipeline");

function runShadowLessonPipeline(options = {}) {
  const projectRoot = options.projectRoot || process.cwd();
  const pipeline = createShadowLessonPipeline({ projectRoot });
  return ["brush_hair", "put_on_shoes"].map((lessonKey) => {
    const result = pipeline.runLesson(lessonKey);
    const artifacts = persistShadowLessonArtifacts(result, { projectRoot, lessonKey });
    return {
      lessonKey,
      lessonId: result.lessonId,
      status: result.validation.status,
      completedScenes: result.validation.completedScenes,
      failedScenes: result.validation.failedScenes,
      artifactSetSha256: hashArtifactSet(artifacts),
      artifacts,
      executionCounts: result.executionCounts,
    };
  });
}

if (require.main === module) {
  try {
    console.log(JSON.stringify({ pipelineVersion: "shadow_lesson_pipeline_v1", lessons: runShadowLessonPipeline(), runtimeIntegration: false }, null, 2));
  } catch (error) {
    console.error(error instanceof Error ? error.stack || error.message : error);
    process.exit(1);
  }
}

module.exports = { runShadowLessonPipeline };
