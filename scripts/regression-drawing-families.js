const fs = require("fs");
const path = require("path");
const vm = require("vm");

const ROOT = process.cwd();
const ENGINE_DIR = path.join(ROOT, "server", "provider-service", "src", "engine");
const GENERATED_DIR = path.join(ROOT, "server", "provider-service", "data", "generated-media");
const DRAWING_SCREEN = path.join(ROOT, "app", "(tabs)", "drawing.tsx");

const { generateProviderResponse } = require(path.join(ENGINE_DIR, "index.js"));

const FAMILY_CASES = [
  {
    key: "flower",
    fixture: "flower",
    familyFile: "flowerFamily.js",
    expectedFamily: "flower",
    expectedRenderFamily: "flower",
    expectedWorldFamily: "garden_world",
    expectedWorldVariant: "flower",
    expectedTitle: "Garden Bloom",
  },
  {
    key: "car",
    fixture: "car",
    familyFile: "carFamily.js",
    expectedFamily: "car",
    expectedRenderFamily: "car",
    expectedWorldFamily: "transport_world",
    expectedWorldVariant: "car",
    expectedTitle: "Road Trip",
  },
  {
    key: "cloud",
    fixture: "cloud",
    familyFile: "cloudFamily.js",
    expectedFamily: "cloud",
    expectedRenderFamily: "cloud",
    expectedWorldFamily: "sky_world",
    expectedWorldVariant: "cloud",
    expectedTitle: "Cloud Day",
  },
  {
    key: "bird",
    fixture: "bird",
    familyFile: "birdFamily.js",
    expectedFamily: "bird",
    expectedRenderFamily: "bird",
    expectedWorldFamily: "sky_world",
    expectedWorldVariant: "bird",
    expectedTitle: "Bird Sky",
  },
  {
    key: "plane",
    fixture: "plane",
    familyFile: "planeFamily.js",
    expectedFamily: "plane",
    expectedRenderFamily: "plane",
    expectedWorldFamily: "sky_travel_world",
    expectedWorldVariant: "plane",
    expectedTitle: "Plane Trip",
  },
  {
    key: "fish",
    fixture: "fish",
    familyFile: "fishFamily.js",
    expectedFamily: "fish",
    expectedRenderFamily: "fish",
    expectedWorldFamily: "underwater_world",
    expectedWorldVariant: "fish",
    expectedTitle: "Fish Sea",
  },
  {
    key: "rocket",
    fixture: "rocket",
    familyFile: "rocketFamily.js",
    expectedFamily: "rocket",
    expectedRenderFamily: "rocket",
    expectedWorldFamily: "space_world",
    expectedWorldVariant: "rocket",
    expectedTitle: "Rocket Space",
  },
  {
    key: "abstract_magic",
    fixture: "abstract-magic",
    familyFile: "abstractMagicFamily.js",
    expectedFamily: "abstract_magic",
    expectedRenderFamily: "abstract_magic",
    expectedWorldFamily: "magic_world",
    expectedWorldVariant: "abstract_magic",
    expectedTitle: "Magic Shapes",
  },
  {
    key: "tree",
    fixture: "tree",
    familyFile: "treeFamily.js",
    expectedFamily: "tree",
    expectedRenderFamily: "tree",
    expectedWorldFamily: "nature_world",
    expectedWorldVariant: "tree",
    expectedTitle: "Tree Day",
  },
  {
    key: "house",
    fixture: "house",
    familyFile: "houseFamily.js",
    expectedFamily: "house",
    expectedRenderFamily: "house",
    expectedWorldFamily: "cozy_world",
    expectedWorldVariant: "house",
    expectedTitle: "Home Day",
  },
  {
    key: "person",
    fixture: "person",
    familyFile: "personFamily.js",
    expectedFamily: "person",
    expectedRenderFamily: "person",
    expectedWorldFamily: "playground_world",
    expectedWorldVariant: "person",
    expectedTitle: "Friend Park",
  },
];

function runNodeCheck(relativeFile) {
  const fullPath = path.join(ENGINE_DIR, "families", relativeFile);
  const source = fs.readFileSync(fullPath, "utf8");
  new vm.Script(source, { filename: fullPath });
}

function fixturePath(name) {
  return path.join(ENGINE_DIR, "fixtures", `${name}.json`);
}

function toGeneratedFile(url) {
  const clean = String(url || "").replace(/^https?:\/\/[^/]+\//, "");
  if (!clean.startsWith("provider-generated-media/")) return "";
  return path.join(GENERATED_DIR, clean.replace(/^provider-generated-media\//, ""));
}

function fileSizeSafe(file) {
  try {
    return fs.statSync(file).size;
  } catch {
    return 0;
  }
}

function assert(condition, message, failures) {
  if (!condition) failures.push(message);
}

async function validateFamily(config) {
  const payload = JSON.parse(fs.readFileSync(fixturePath(config.fixture), "utf8"));
  const result = await generateProviderResponse(payload, "http://127.0.0.1:3333");
  const failures = [];

  const familyLabel = result?.recognizedObjects?.[0]?.label || "";
  const renderFamily = result?.provider_meta?.drawingBrain?.renderFamily || "";
  const worldFamily = result?.storyWorld?.worldFamily || "";
  const worldVariant = result?.provider_meta?.drawingBrain?.worldVariant || result?.storyWorld?.worldVariant || "";
  const title = result?.title || "";
  const videoUrl = result?.video_url || "";
  const posterUrl = result?.poster_url || "";
  const frameUrl = Array.isArray(result?.frame_urls) ? result.frame_urls[0] || "" : "";

  const videoFile = toGeneratedFile(videoUrl);
  const posterFile = toGeneratedFile(posterUrl);
  const frameFile = toGeneratedFile(frameUrl);

  const videoSize = fileSizeSafe(videoFile);
  const posterSize = fileSizeSafe(posterFile);
  const frameSize = fileSizeSafe(frameFile);

  assert(familyLabel === config.expectedFamily, `family expected ${config.expectedFamily} got ${familyLabel || "<empty>"}`, failures);
  assert(renderFamily === config.expectedRenderFamily, `renderFamily expected ${config.expectedRenderFamily} got ${renderFamily || "<empty>"}`, failures);
  assert(worldFamily === config.expectedWorldFamily, `worldFamily expected ${config.expectedWorldFamily} got ${worldFamily || "<empty>"}`, failures);
  assert(worldVariant === config.expectedWorldVariant, `worldVariant expected ${config.expectedWorldVariant} got ${worldVariant || "<empty>"}`, failures);
  assert(title === config.expectedTitle, `title expected ${config.expectedTitle} got ${title || "<empty>"}`, failures);
  assert(worldVariant !== "rainbow", "worldVariant collapsed to rainbow", failures);
  assert(worldFamily !== "generic_world", "worldFamily collapsed to generic_world", failures);
  assert(Boolean(videoUrl), "missing video_url", failures);
  assert(Boolean(posterUrl), "missing poster_url", failures);
  assert(Boolean(frameUrl), "missing frame_url", failures);
  assert(videoSize > 0, `video file missing or empty: ${path.basename(videoFile || "missing")}`, failures);
  assert(posterSize > 0, `poster file missing or empty: ${path.basename(posterFile || "missing")}`, failures);
  assert(frameSize > 0, `frame file missing or empty: ${path.basename(frameFile || "missing")}`, failures);

  return {
    key: config.key,
    pass: failures.length === 0,
    failures,
    familyLabel,
    renderFamily,
    worldFamily,
    worldVariant,
    title,
    posterSize,
    frameSize,
    videoSize,
  };
}

function validateMagicShapesLabel() {
  const source = fs.readFileSync(DRAWING_SCREEN, "utf8");
  return source.includes('if (clean === "abstract_magic") return "Magic Shapes";');
}

async function main() {
  const nodeCheckResults = [];
  for (const family of FAMILY_CASES) {
    try {
      runNodeCheck(family.familyFile);
      nodeCheckResults.push({ file: family.familyFile, pass: true });
    } catch (error) {
      nodeCheckResults.push({
        file: family.familyFile,
        pass: false,
        error: error && error.message ? error.message : String(error),
      });
    }
  }

  const familyResults = [];
  for (const family of FAMILY_CASES) {
    familyResults.push(await validateFamily(family));
  }

  const magicShapesLabelOk = validateMagicShapesLabel();
  const allNodeChecksPass = nodeCheckResults.every((item) => item.pass);
  const allFamiliesPass = familyResults.every((item) => item.pass);
  const overallPass = allNodeChecksPass && allFamiliesPass && magicShapesLabelOk;

  console.log("Yimma Drawing Families Regression");
  console.log(`node --check: ${allNodeChecksPass ? "PASS" : "FAIL"}`);
  for (const item of nodeCheckResults) {
    console.log(`- ${item.file}: ${item.pass ? "PASS" : `FAIL (${item.error})`}`);
  }

  console.log(`Magic Shapes label: ${magicShapesLabelOk ? "PASS" : "FAIL"}`);

  for (const item of familyResults) {
    console.log(
      `- ${item.key}: ${item.pass ? "PASS" : "FAIL"} | family=${item.familyLabel} renderFamily=${item.renderFamily} worldFamily=${item.worldFamily} worldVariant=${item.worldVariant} poster=${item.posterSize} frame=${item.frameSize} mp4=${item.videoSize}`
    );
    if (!item.pass) {
      for (const failure of item.failures) {
        console.log(`  * ${failure}`);
      }
    }
  }

  console.log(`SUMMARY: ${overallPass ? "PASS" : "FAIL"}`);
  if (!overallPass) {
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error("SUMMARY: FAIL");
  console.error(error);
  process.exit(1);
});
