"use strict";

const path = require("path");

const {
  runWithCoverage,
} = require(path.resolve(__dirname, "..", "tests", "performance-blueprint", "performance-blueprint.test.js"));

runWithCoverage()
  .then((coverage) => {
    console.log("Performance Blueprint tests PASS");
    for (const file of coverage.files) {
      console.log(
        `${path.relative(process.cwd(), file.path)} | line ${(file.lineCoverage * 100).toFixed(2)}% | funcs ${(
          file.functionCoverage * 100
        ).toFixed(2)}%`
      );
    }
    console.log(`Performance Blueprint overall line coverage ${(coverage.lineCoverage * 100).toFixed(2)}%`);
  })
  .catch((error) => {
    console.error("Performance Blueprint tests FAIL");
    console.error(error instanceof Error ? error.stack || error.message : error);
    process.exit(1);
  });
