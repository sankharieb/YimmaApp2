"use strict";

const { runYimmaCertificationTests } = require("../tests/yimma-certification/yimma-certification.test");

runYimmaCertificationTests()
  .then(() => {
    console.log("Yimma certification tests PASS");
  })
  .catch((error) => {
    console.error("Yimma certification tests FAIL");
    console.error(error instanceof Error ? error.stack || error.message : error);
    process.exit(1);
  });
