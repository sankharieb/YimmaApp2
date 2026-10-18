const fs = require("fs");
const path = require("path");
const { generateProviderResponse, listSupportedFamilies } = require("./index");
const FIXTURES_DIR = path.resolve(__dirname, "fixtures");

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (!arg.startsWith("--")) continue;
    const key = arg.slice(2);
    const next = argv[i + 1];
    if (next && !next.startsWith("--")) {
      out[key] = next;
      i += 1;
    } else {
      out[key] = true;
    }
  }
  return out;
}

function fixturePayloadForFamily(family) {
  const fixturePath = path.join(FIXTURES_DIR, `${family}.json`);
  if (!fs.existsSync(fixturePath)) {
    throw new Error(`unsupported_preview_family:${family}`);
  }
  return JSON.parse(fs.readFileSync(fixturePath, "utf8"));
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const baseUrl = String(args.baseUrl || "http://127.0.0.1:3344");
  const families = args.all
    ? listSupportedFamilies()
    : [String(args.family || "rainbow").toLowerCase()];
  const results = [];

  for (const family of families) {
    const payloadPath = args.payload && !args.all ? path.resolve(String(args.payload)) : "";
    const payload = payloadPath
      ? JSON.parse(fs.readFileSync(payloadPath, "utf8"))
      : fixturePayloadForFamily(family);
    const output = await generateProviderResponse(payload, baseUrl);
    if (!output) {
      throw new Error(`preview_generation_failed:${family}`);
    }
    results.push({
      family,
      video_url: output.video_url,
      poster_url: output.poster_url,
      title: output.title,
    });
  }

  process.stdout.write(
    JSON.stringify(
      args.all
        ? {
            supportedFamilies: listSupportedFamilies(),
            results,
          }
        : {
            family: results[0].family,
            supportedFamilies: listSupportedFamilies(),
            video_url: results[0].video_url,
            poster_url: results[0].poster_url,
            title: results[0].title,
          },
      null,
      2
    )
  );
}

main().catch((error) => {
  console.error(String(error && error.stack ? error.stack : error));
  process.exitCode = 1;
});
