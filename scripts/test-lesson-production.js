"use strict";

const { runLessonProductionTests } = require("../tests/lesson-production/lesson-production.test");

runLessonProductionTests()
  .then(() => {
    console.log("Lesson production tests PASS");
  })
  .catch((error) => {
    console.error("Lesson production tests FAIL");
    console.error(error instanceof Error ? error.stack || error.message : error);
    process.exit(1);
  });
