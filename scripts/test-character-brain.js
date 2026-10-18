"use strict";

const { runWithCoverage } = require("../tests/character-brain/character-brain.test");

runWithCoverage()
  .then((coverage) => {
    console.log("Character Brain tests PASS");
    for (const file of coverage.files) {
      console.log(
        `${file.path} | line ${(file.lineCoverage * 100).toFixed(2)}% | funcs ${(
          file.functionCoverage * 100
        ).toFixed(2)}%`
      );
    }
    console.log(`Character Brain overall line coverage ${(coverage.lineCoverage * 100).toFixed(2)}%`);
  })
  .catch((error) => {
    console.error("Character Brain tests FAIL");
    console.error(error instanceof Error ? error.stack || error.message : error);
    process.exit(1);
  });
