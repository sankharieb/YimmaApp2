"use strict";

const { runHumanReviewTests } = require("../tests/human-review/human-review.test");

runHumanReviewTests()
  .then(() => {
    console.log("Human Review tests PASS");
  })
  .catch((error) => {
    console.error("Human Review tests FAIL");
    console.error(error instanceof Error ? error.stack || error.message : error);
    process.exit(1);
  });
