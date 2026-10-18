"use strict";

const { runCharacterAssetLibraryTests } = require("../tests/character-library/character-asset-library.test");

try {
  runCharacterAssetLibraryTests();
  console.log("Character Asset Library tests PASS");
} catch (error) {
  console.error("Character Asset Library tests FAIL");
  console.error(error instanceof Error ? error.stack || error.message : error);
  process.exit(1);
}
