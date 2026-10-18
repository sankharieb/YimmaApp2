"use strict";

const { runWithCoverage } = require("../tests/experience-brain/experience-brain.test");

runWithCoverage()
  .then((coverage) => {
    console.log("Experience Brain tests PASS");
    for (const file of coverage.files) {
      console.log(
        `${file.path} | line ${(file.lineCoverage * 100).toFixed(2)}% | funcs ${(
          file.functionCoverage * 100
        ).toFixed(2)}%`
      );
    }
    console.log(`Experience Brain overall line coverage ${(coverage.lineCoverage * 100).toFixed(2)}%`);
  })
  .catch((error) => {
    console.error("Experience Brain tests FAIL");
    console.error(error instanceof Error ? error.stack || error.message : error);
    process.exit(1);
  });
