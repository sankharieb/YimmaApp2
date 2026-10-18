"use strict";

const { runLearningEpisodeTimelineTests } = require("../tests/learning-episode-timeline/learning-episode-timeline.test");

try {
  runLearningEpisodeTimelineTests();
  console.log("Learning episode timeline contract tests PASS");
} catch (error) {
  console.error("Learning episode timeline contract tests FAIL");
  console.error(error instanceof Error ? error.stack || error.message : error);
  process.exit(1);
}
