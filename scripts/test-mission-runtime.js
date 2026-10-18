"use strict";

const path = require("path");
const { runWithCoverage } = require(path.resolve(__dirname, "..", "tests", "mission-runtime", "mission-runtime.test.js"));

runWithCoverage()
  .then((coverage) => {
    console.log("Mission Runtime tests PASS");
    for (const file of coverage.files) {
      console.log(
        `${path.relative(process.cwd(), file.path)} | line ${(file.lineCoverage * 100).toFixed(2)}% | funcs ${(
          file.functionCoverage * 100
        ).toFixed(2)}%`
      );
    }
    console.log(`Mission Runtime overall line coverage ${(coverage.lineCoverage * 100).toFixed(2)}%`);
  })
  .catch((error) => {
    console.error("Mission Runtime tests FAIL");
    console.error(error instanceof Error ? error.stack || error.message : error);
    process.exit(1);
  });
