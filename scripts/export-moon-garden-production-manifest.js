"use strict";
// Local packaging only: no provider, image generation, or phone writes.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { toPlaybackScenes } = require("../lib/care-episodes/careEpisodeLoop");
const { moonGarden, isMoonGarden } = require("../lib/care-episodes/careEpisodeMedia");
const { DEFAULT_PLAYBACK_CONFIG } = require("../ai/yimmaCartoonPlaybackController");
const root = path.resolve(__dirname, "..");
const hash = (value) => crypto.createHash("sha256").update(value).digest("hex");
function buildManifest(source, catalog = moonGarden) {
  const { episode, approval } = source;
  if (!episode?.profileSnapshot?.synthetic || !isMoonGarden(episode) || approval?.versionId !== episode.id || JSON.stringify(approval.snapshot) !== JSON.stringify(episode)) throw new Error("Exact approved synthetic moon-garden snapshot required; do not recompose an approved script.");
  const playback = toPlaybackScenes(episode, catalog);
  let offset = 0;
  const scenes = episode.scenes.map((scene, index) => {
    const media = playback.find((p) => p.sceneId === scene.sceneId);
    const row = { sceneId: scene.sceneId, order: scene.order, dialogue: scene.dialogue, narration: scene.narration,
      timing: { estimatedStartMs: offset, approvedEstimatedDurationMs: scene.durationMs, sceneEntryDelayMs: DEFAULT_PLAYBACK_CONFIG.sceneEntryDelayMs,
        processingPauseMs: media.processingPauseMs, transitionDurationMs: media.transitionDurationMs, transitionAppliesAfterScene: index < episode.scenes.length - 1,
        timingBasis: scene.timingBasis, measuredSpeechDurationMs: null },
      visualAction: scene.yimmaAction, visualDirection: scene.demonstrationDirection, optionalParticipation: scene.optionalParticipation,
      mediaContract: { sceneId: media.sceneId, sceneOrder: media.sceneOrder, sceneIndex: media.sceneIndex, assetId: media.assetId, status: media.status,
        mediaType: media.mediaType, format: media.format, uri: media.uri, encoding: media.encoding, data: media.data, kind: media.kind, provenance: media.provenance,
        providerExecutionResultId: media.providerExecutionResultId, containsMascotReference: media.containsMascotReference },
    };
    offset += scene.durationMs; return row;
  });
  const references = [
    ["assets/mascot/canonical/yimma_canonical_identity_sheet_v1.png", "Identity conditioning reference only; never the scene opening frame."],
    ["assets/mascot/canonical/front.png", "Canonical front identity; not an action demonstration."],
    ["assets/environments/hygiene/object_hair_brush_v2.png", "Existing brush design reference; not grip/contact evidence."],
    ["assets/learners/generic_stylized_child_v1/motion-layers/brush_hair_downward_stroke_v1/body_base.png", "Existing stylized helper body reference. Not an approved complete grip/contact scene for this episode."],
  ].map(([file, role]) => ({ path: file, sha256: hash(fs.readFileSync(path.join(root, file))), role }));
  const identity = JSON.parse(fs.readFileSync(path.join(root, "data/yimma-studio/canonical-identity-sheets/yimma_canonical_identity_sheet_v1.manifest.json")));
  if (references[0].sha256 !== identity.humanApproval.approvedSha256) throw new Error("Canonical identity differs from approved hash.");
  return { schemaVersion: 1, artifact: "moon_garden_scene_production_manifest", status: playback.every((s) => s.status === "ready_storyboard") ? "SCRIPT_AND_STORYBOARD_STILLS_APPROVED_MOTION_INCOMPLETE" : "SCRIPT_APPROVED_VISUALS_UNRESOLVED",
    source: { path: "docs/moon-garden-approved-source.json", capturedFrom: source.captureSource, capturedAt: source.capturedAt,
      episodeId: episode.id, version: episode.version, title: episode.title, approvedAt: approval.approvedAt, approvedBy: approval.approvedBy,
      approvalScope: approval.scope, approvedSnapshotSha256: hash(JSON.stringify(episode)) },
    compositionMode: episode.compositionMode, estimatedDurationMs: episode.estimatedDurationMs,
    timingPolicy: { driver: "Serialized device TTS completion → scene quiet interval → transition → next scene entry delay", defaultSceneEntryDelayMs: DEFAULT_PLAYBACK_CONFIG.sceneEntryDelayMs,
      fixedVideoTimeline: false, note: "Offsets and total are approved estimates, not measured audio or MP4 timings. Final scene completes after quiet without an outgoing transition. Pause stops narration; resume restarts the current scene. Participation never gates story advance." },
    playerContract: { adapter: "lib/care-episodes/careEpisodeLoop.js:toPlaybackScenes", sharedModel: "ai/yimmaCartoonPlaybackModel.js:buildYimmaCartoonPlaybackScenes", renderer: "components/caregiver/CareEpisodePlayer.tsx",
      supportedNow: "Reviewed image URI or inline base64 image via uri/data/encoding/format/mediaType. Existing stable sceneId/order are retained.",
      assetCatalog: "data/care-episodes/moon-garden-media.json", missingBehavior: "Explicit scene-artwork-unavailable panel; no standing Yimma substitution. Image load errors also show an unavailable panel.",
      videoPlayback: "NOT CONNECTED in this care player. MP4 catalog entries remain unresolved; a reviewed PNG is a storyboard still, never motion." },
    existingSourceReferences: references,
    existingMotionWorkNotSubstituted: [
      { path: "data/motion-assets/helper_brush_hair_option_a_v1.motion-asset-package.json", scope: "Existing approval is limited to Option A decomposition and isolated motion-proof use, not this episode's complete demonstration." },
      { path: "data/motion-assets/helper_closed_grip_brush_v1.static-composite.json", recordedBlocker: "SOURCE_OCCLUSION_VOID_REQUIRES_HUMAN_ART_EDIT; approvedForMotion=false." },
      { path: "data/motion-assets/helper_three_pose_brushing_kinematics_v1.json", recordedBlocker: "References human-rejected forearm motion and contact calibration." },
      { path: "data/motion-assets/previews/yimma_brush_hair_authored_candidate_v1/visual_review.md", recordedBlocker: "Endpoint visual gate failed; no approved temporal clip. Not a source for the human-hair demonstration." }
    ],
    remainingMediaLimitations: catalog.remainingMediaLimitations || [],
    storyboardAssetSources: Object.entries(catalog.assets).map(([assetId, asset]) => ({ assetId, sourceFile: asset.sourceFile || null, sha256: asset.sha256 || null, review: asset.review })),
    minimumMissingSourceAssets: Object.entries(catalog.assets).filter(([, asset]) => asset.status !== "reviewed_storyboard").map(([assetId, asset]) => ({ assetId, sceneIds: scenes.filter((s) => s.mediaContract.assetId === assetId).map((s) => s.sceneId),
      status: asset.status, requiredSource: asset.requiredSource, motionRequirement: asset.motionRequirement })),
    visualAcceptance: ["One canonical Yimma with consistent identity, geometry, lighting and scale across the sequence.", "Same spaceship, seed/pot/box, helper, brush and setting continuity across scene boundaries.", "Grip, contact, bristle orientation and gentle downward direction must be visible in the demonstration source; no disconnected brush.", "Story endings and delivery remain independent of participation.", "New images require review metadata before playback; script approval does not approve visuals.", "Rejected cutout-arm work and unapproved brushing candidates are not substitutes for human-hair demonstration sources."],
    scenes,
  };
}
if (require.main === module) {
  const source = JSON.parse(fs.readFileSync(path.join(root, "docs/moon-garden-approved-source.json"), "utf8"));
  const out = path.join(root, "docs/moon-garden-production-manifest.json");
  fs.writeFileSync(out, JSON.stringify(buildManifest(source), null, 2) + "\n");
  console.log(out);
}
module.exports = { buildManifest };
