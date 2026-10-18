"use strict";

const path = require("path");
const { runOpenAiProviderAdapterTests } = require(path.resolve(
  __dirname,
  "..",
  "tests",
  "provider-adapters",
  "openai-provider-adapter.test.js"
));

runOpenAiProviderAdapterTests()
  .then(() => {
    console.log("OpenAI Provider Adapter tests PASS");
  })
  .catch((error) => {
    console.error("OpenAI Provider Adapter tests FAIL");
    console.error(error instanceof Error ? error.stack || error.message : error);
    process.exit(1);
  });
