"use strict";

const path = require("path");
const { runWithCoverage } = require(path.resolve(__dirname, "..", "tests", "provider-adapters", "provider-adapters.test.js"));
const { runOpenAiProviderAdapterTests } = require(path.resolve(
  __dirname,
  "..",
  "tests",
  "provider-adapters",
  "openai-provider-adapter.test.js"
));

runWithCoverage()
  .then(async (coverage) => {
    await runOpenAiProviderAdapterTests();
    console.log("Provider Adapter tests PASS");
    for (const file of coverage.files) {
      console.log(
        `${path.relative(process.cwd(), file.path)} | line ${(file.lineCoverage * 100).toFixed(2)}% | funcs ${(
          file.functionCoverage * 100
        ).toFixed(2)}%`
      );
    }
    console.log(`Provider Adapter overall line coverage ${(coverage.lineCoverage * 100).toFixed(2)}%`);
  })
  .catch((error) => {
    console.error("Provider Adapter tests FAIL");
    console.error(error instanceof Error ? error.stack || error.message : error);
    process.exit(1);
  });
