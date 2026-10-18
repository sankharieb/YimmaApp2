"use strict";

const { runYimmaOsApiTests } = require("../tests/yimma-os-api/yimma-os-api.test");

runYimmaOsApiTests()
  .then(() => {
    console.log("Yimma OS API tests PASS");
  })
  .catch((error) => {
    console.error("Yimma OS API tests FAIL");
    console.error(error instanceof Error ? error.stack || error.message : error);
    process.exit(1);
  });
