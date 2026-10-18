"use strict";

function createStudioVideoRenderer() {
  function renderLesson(renderManifest, outputOptions = {}) {
    const dryRunReport = {
      rendererMode: "dry_run",
      renderAttempted: false,
      format: outputOptions.format || "mp4",
      outputPath: outputOptions.outputPath || "output/yimma-studio/lesson.mp4",
      scenesPlanned: Array.isArray(renderManifest.scenes) ? renderManifest.scenes.length : 0,
      totalDurationMs: renderManifest.totalDurationMs || 0,
      canRender: Boolean(renderManifest.validation?.renderReady),
      notes: [
        "No MP4 renderer is wired in this phase.",
        "Render manifest and timeline were generated successfully.",
      ],
    };
    return {
      renderManifest,
      dryRunReport,
    };
  }

  return {
    renderLesson,
  };
}

module.exports = {
  createStudioVideoRenderer,
};
