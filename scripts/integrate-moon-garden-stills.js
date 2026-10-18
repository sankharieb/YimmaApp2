"use strict";
// Byte-preserving local packaging of Michel's approved artwork. No generation.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const sharp = require("sharp");
const root = path.resolve(__dirname, "..");
const packageRoot = path.join(root, "data/care-episodes/moon-garden");
const selections = ["01_departure", "03_seed_secured", "04_helper_grip", "05_brush_contact", "07_help_request", "10_first_leaf", "11_rest"];
const sha = (b) => crypto.createHash("sha256").update(b).digest("hex");
async function verifyPackage() {
  const manifest = JSON.parse(fs.readFileSync(path.join(packageRoot, "asset-manifest.json")));
  if (manifest.assets.length !== 11 || manifest.episodeId !== "episode_mukni0s6_7_l9amsz" || manifest.episodeVersion !== 6) throw Error("Unexpected artwork package.");
  const verified = [];
  for (const asset of manifest.assets) {
    const file = path.resolve(packageRoot, asset.file);
    if (!file.startsWith(packageRoot + path.sep)) throw Error("Asset outside package.");
    const bytes = fs.readFileSync(file);
    if (sha(bytes) !== asset.sha256) throw Error(`SHA-256 mismatch: ${asset.file}`);
    const { info } = await sharp(bytes, { failOn: "warning" }).raw().toBuffer({ resolveWithObject: true });
    if (info.width !== asset.width || info.height !== asset.height) throw Error(`Dimensions mismatch: ${asset.file}`);
    verified.push({ ...asset, bytes });
  }
  return { manifest, verified };
}
async function integrate() {
  const { manifest, verified } = await verifyPackage();
  const file = path.join(root, "data/care-episodes/moon-garden-media.json");
  const catalog = JSON.parse(fs.readFileSync(file));
  const now = new Date().toISOString();
  for (const name of selections) {
    const source = verified.find((a) => a.file === `images/${name}.png`);
    const asset = catalog.assets[source.assetId];
    if (!asset || source.sceneIds.some((id) => catalog.bindings[id] !== source.assetId)) throw Error("Stable binding mismatch.");
    Object.assign(asset, { status: "reviewed_storyboard", format: "png", uri: null, encoding: "base64", data: source.bytes.toString("base64"),
      sourceFile: `data/care-episodes/moon-garden/${source.file}`, sha256: source.sha256, width: source.width, height: source.height,
      review: { reviewedBy: "Michel", reviewedAt: now, reviewedAtMeaning: "Integration technical verification time, not historical visual approval time",
        visualApprovalEvidence: source.approval.evidence, historicalApprovalTimestampAsSupplied: source.approval.reviewedAt,
        scope: "Individually approved storyboard still only; no motion or mastery approval" } });
  }
  catalog.approvalScope = "Michel individually approved all 11 package images as storyboard stills. Seven are bound; four alternates remain untouched. No animation approval.";
  catalog.remainingMediaLimitations = manifest.missing;
  catalog.approvedAlternates = verified.filter((a) => !selections.some((s) => a.file === `images/${s}.png`)).map(({ bytes, ...asset }) => asset);
  catalog.technicalVerification = { verifiedAt: now, sha256Matches: 11, decodedPngs: 11, dimensions: "1254x1254", originalImagesModified: false };
  fs.writeFileSync(file, JSON.stringify(catalog, null, 2) + "\n");
  console.log("Verified all 11 PNGs; bound 7 original-byte base64 images; retained 4 alternates.");
}
if (require.main === module) integrate().catch((e) => { console.error(e); process.exitCode = 1; });
module.exports = { verifyPackage, selections };
