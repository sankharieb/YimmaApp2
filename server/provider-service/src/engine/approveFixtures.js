const fs = require("fs");
const path = require("path");
const { generateProviderResponse, listSupportedFamilies } = require("./index");

const FIXTURES_DIR = path.resolve(__dirname, "fixtures");
const DEFAULT_BASE_URL = "http://127.0.0.1:3344";

function loadFixture(family) {
  const filePath = path.join(FIXTURES_DIR, `${family}.json`);
  if (!fs.existsSync(filePath)) {
    throw new Error(`missing_fixture:${family}`);
  }
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

async function main() {
  const families = listSupportedFamilies();
  const outputs = [];
  for (const family of families) {
    const payload = loadFixture(family);
    const rendered = await generateProviderResponse(payload, DEFAULT_BASE_URL);
    if (!rendered) {
      throw new Error(`fixture_render_failed:${family}`);
    }
    outputs.push({
      family,
      title: rendered.title,
      video_url: rendered.video_url,
      poster_url: rendered.poster_url,
      visualStyle: rendered.storyWorld?.visualStyle || "",
      worldFamily: rendered.storyWorld?.worldFamily || "",
    });
  }
  process.stdout.write(JSON.stringify({ generatedAt: new Date().toISOString(), outputs }, null, 2));
}

main().catch((error) => {
  console.error(String(error && error.stack ? error.stack : error));
  process.exitCode = 1;
});
