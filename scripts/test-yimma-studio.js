"use strict";

const { buildYimmaAssetRegistry } = require("./build-yimma-asset-registry");
const { runYimmaStudioTests } = require("../tests/yimma-studio/studio.test");

Promise.resolve()
  .then(() => buildYimmaAssetRegistry())
  .then(() => runYimmaStudioTests())
  .then(() => {
    console.log("Yimma Studio tests PASS");
    process.exit(0);
  })
  .catch((error) => {
    console.error("Yimma Studio tests FAIL");
    console.error(error instanceof Error ? error.stack || error.message : error);
    process.exit(1);
  });
