"use strict";

const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const sharp = require("sharp");

const ROOT = path.resolve(__dirname, "..");
const DIAGNOSTICS = path.join(ROOT, "data", "local-visual-runtime", "diagnostics", "identity_6_4j");
const CONTROL = path.join(ROOT, "data", "local-visual-runtime", "control-probe");
const PNG_PATH = path.join(DIAGNOSTICS, "generic_identity_reference.png");
const METADATA_PATH = path.join(CONTROL, "generic_identity_fixture_v1.json");

function sha256(filePath) {
  return crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex");
}

async function prepare() {
  if (fs.existsSync(PNG_PATH) || fs.existsSync(METADATA_PATH)) {
    throw new Error("GENERIC_IDENTITY_FIXTURE_ALREADY_EXISTS_REEXECUTION_REFUSED");
  }
  fs.mkdirSync(DIAGNOSTICS, { recursive: true });
  fs.mkdirSync(CONTROL, { recursive: true });
  const svg = `<svg width="256" height="256" xmlns="http://www.w3.org/2000/svg">
    <rect width="256" height="256" fill="#eef2f5"/>
    <ellipse cx="128" cy="225" rx="77" ry="40" fill="#2f6fb2"/>
    <path d="M88 215 L168 215 L157 256 L99 256 Z" fill="#ffd644"/>
    <rect x="64" y="182" width="128" height="74" rx="26" fill="#2f6fb2"/>
    <ellipse cx="128" cy="118" rx="54" ry="62" fill="#d7a07d"/>
    <path d="M75 104 Q82 39 129 48 Q179 49 183 109 Q153 81 128 85 Q102 82 75 104" fill="#2a2528"/>
    <circle cx="106" cy="119" r="19" fill="none" stroke="#242424" stroke-width="5"/>
    <circle cx="150" cy="119" r="19" fill="none" stroke="#242424" stroke-width="5"/>
    <line x1="125" y1="119" x2="131" y2="119" stroke="#242424" stroke-width="5"/>
    <circle cx="106" cy="119" r="4" fill="#5a4c45"/><circle cx="150" cy="119" r="4" fill="#5a4c45"/>
    <path d="M112 151 Q128 160 144 151" fill="none" stroke="#703e37" stroke-width="4" stroke-linecap="round"/>
  </svg>`;
  await sharp(Buffer.from(svg)).png().toFile(PNG_PATH);
  const metadata = await sharp(PNG_PATH).metadata();
  const fixture = {
    contractName: "GenericIdentityFixture",
    schemaVersion: "1.0.0",
    fixtureId: "generic_identity_fixture_v1",
    path: PNG_PATH,
    sha256: sha256(PNG_PATH),
    width: metadata.width,
    height: metadata.height,
    mimeType: "image/png",
    sourceProvenance: "synthetic_diagnostic_svg_v1",
    artifactClassification: "NON_PRODUCTION_DIAGNOSTIC_IDENTITY_REFERENCE",
    productionEligible: false,
    yimmaAsset: false,
    learnerAsset: false,
    observableTraits: {
      faceShape: "round",
      hairStyle: "short",
      hairColor: "dark",
      glasses: "round dark frames",
      jacketColor: "blue",
      shirtColor: "yellow",
      facialProportions: "wide face with centered round glasses",
    },
  };
  fs.writeFileSync(METADATA_PATH, `${JSON.stringify(fixture, null, 2)}\n`);
  return fixture;
}

if (require.main === module) {
  prepare().then((fixture) => console.log(JSON.stringify(fixture, null, 2))).catch((error) => {
    console.error(error.stack || error.message);
    process.exit(1);
  });
}

module.exports = { prepare, PNG_PATH, METADATA_PATH };
