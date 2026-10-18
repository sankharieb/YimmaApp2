"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const crypto = require("node:crypto");
const { verifyPackage } = require("../../scripts/integrate-moon-garden-stills");
const { toPlaybackScenes } = require("../../lib/care-episodes/careEpisodeLoop");
const catalog = require("../../data/care-episodes/moon-garden-media.json");
const source = require("../../docs/moon-garden-approved-source.json");
const hash = b => crypto.createHash("sha256").update(b).digest("hex");
async function run() {
  const { verified } = await verifyPackage();
  assert.equal(verified.length, 11);
  const expected = ["01_departure", "01_departure", "03_seed_secured", "04_helper_grip", "05_brush_contact", "07_help_request", "01_departure", "10_first_leaf", "11_rest"];
  const playback = toPlaybackScenes(source.episode);
  playback.forEach((scene, index) => {
    const input = verified.find(a => a.file === `images/${expected[index]}.png`);
    assert.equal(scene.status, "ready_storyboard");
    assert.equal(scene.encoding, "base64");
    assert.equal(scene.uri, null);
    assert.equal(hash(Buffer.from(scene.data, "base64")), input.sha256, `${scene.sceneId}: exact approved artwork bytes`);
    assert.equal(scene.processingPauseMs, source.approval.snapshot.scenes[index].processingPauseMs);
    assert.equal(scene.narration.text, source.approval.snapshot.scenes[index].narration.text);
    assert.equal(scene.provenance.representsMotion, false);
    assert.equal(scene.provenance.review.reviewedBy, "Michel");
    assert.match(scene.provenance.review.reviewedAtMeaning, /technical verification/);
    assert.equal(scene.provenance.review.historicalApprovalTimestampAsSupplied, input.approval.reviewedAt);
  });
  assert.deepEqual(catalog.approvedAlternates.map(a => a.file), ["images/02_seed_tipping.png", "images/06_brush_release.png", "images/08_arrival.png", "images/09_planting.png"]);
  assert.equal(hash(fs.readFileSync(require.resolve("../../docs/moon-garden-approved-source.json"))), "8d0b36e9537a80798735c417e6c62cb36ecfa186be6e1b1114c91e9b71024768", "approved source file byte-preserved");
  assert.deepEqual(source.episode, source.approval.snapshot);
  console.log("Moon-Garden artwork PASS: 11 hashes/full decodes, 9 exact scene mappings, 4 untouched alternates, approval provenance, unchanged approved snapshot/narration/quiet intervals.");
}
run().catch(e => { console.error(e); process.exitCode = 1; });
