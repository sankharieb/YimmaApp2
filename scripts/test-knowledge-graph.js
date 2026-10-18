const fs = require("fs");
const os = require("os");
const path = require("path");
const assert = require("assert");
const { validateKnowledgeGraph } = require("./validate-knowledge-graph");

const SOURCE_ROOT = path.resolve(__dirname, "..", "data", "knowledge-graph");

function copyDirectory(source, destination) {
  fs.mkdirSync(destination, { recursive: true });
  for (const entry of fs.readdirSync(source, { withFileTypes: true })) {
    const srcPath = path.join(source, entry.name);
    const destPath = path.join(destination, entry.name);
    if (entry.isDirectory()) {
      copyDirectory(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

function withTempGraph(mutator) {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "yimma-kg-"));
  copyDirectory(SOURCE_ROOT, tempRoot);
  mutator(tempRoot);
  return tempRoot;
}

function loadBrushHair(tempRoot) {
  const filePath = path.join(tempRoot, "domains", "daily_living", "personal_care", "brush_hair.json");
  return {
    filePath,
    data: JSON.parse(fs.readFileSync(filePath, "utf8")),
  };
}

function saveJson(filePath, data) {
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2));
}

function expectFailure(name, mutator, expectedSubstring) {
  const tempRoot = withTempGraph(mutator);
  const result = validateKnowledgeGraph(tempRoot);
  assert.strictEqual(result.valid, false, `${name} should fail validation`);
  assert(
    result.errors.some((error) => error.includes(expectedSubstring)),
    `${name} should include error containing: ${expectedSubstring}\nActual errors:\n${result.errors.join("\n")}`
  );
}

function run() {
  const validResult = validateKnowledgeGraph(SOURCE_ROOT);
  assert.strictEqual(validResult.valid, true, `Valid seed graph should pass.\n${validResult.errors.join("\n")}`);

  expectFailure(
    "duplicate IDs",
    (tempRoot) => {
      const { filePath, data } = loadBrushHair(tempRoot);
      data.nodes.push({ ...data.nodes[0] });
      saveJson(filePath, data);
    },
    "Duplicate node ID detected"
  );

  expectFailure(
    "missing node reference",
    (tempRoot) => {
      const { filePath, data } = loadBrushHair(tempRoot);
      data.edges[0].toNodeId = "missing_node";
      saveJson(filePath, data);
    },
    "references missing toNodeId"
  );

  expectFailure(
    "invalid edge type",
    (tempRoot) => {
      const { filePath, data } = loadBrushHair(tempRoot);
      data.edges[0].relationshipType = "invalid_relationship";
      saveJson(filePath, data);
    },
    "Invalid edge type"
  );

  expectFailure(
    "non snake case id",
    (tempRoot) => {
      const { filePath, data } = loadBrushHair(tempRoot);
      data.nodes[0].id = "DailyLiving";
      saveJson(filePath, data);
    },
    "must be lowercase snake_case"
  );

  expectFailure(
    "provider contamination",
    (tempRoot) => {
      const { filePath, data } = loadBrushHair(tempRoot);
      data.nodes[0].id = "openai_daily_living";
      saveJson(filePath, data);
    },
    "provider-specific contamination"
  );

  console.log("Knowledge Graph tests PASS");
}

try {
  run();
} catch (error) {
  console.error("Knowledge Graph tests FAIL");
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
