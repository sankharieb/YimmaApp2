/* global __dirname */
const fs = require("fs");
const path = require("path");

const POSE_LIBRARY = {
  pose_idle_front: {
    id: "pose_idle_front",
    assetPath: "assets/mascot/poses/mascot_idle.png",
    suitableFor: ["wait", "default"],
    facingDirection: "forward",
    description: "Neutral approved Yimma pose for safe fallback use.",
  },
  pose_pointing_right: {
    id: "pose_pointing_right",
    assetPath: "assets/mascot/poses/mascot_point_right.png",
    suitableFor: ["find_hairbrush", "identify_object", "guide_attention"],
    facingDirection: "right",
    description: "Yimma points to the right to help a child locate an object.",
  },
  pose_look_right: {
    id: "pose_look_right",
    assetPath: "assets/mascot/poses/mascot_look_right.png",
    suitableFor: ["look_at_object", "notice_object"],
    facingDirection: "right",
    description: "Yimma looks toward the right-side object without pointing.",
  },
};

const FALLBACK_POSE_ID = "pose_idle_front";

function resolveWorkspaceAssetPath(relativePath) {
  return path.resolve(__dirname, "..", "..", relativePath);
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function getPoseLibrary() {
  return clone(POSE_LIBRARY);
}

function resolvePose(poseId) {
  const requestedPose = POSE_LIBRARY[poseId];
  const fallbackPose = POSE_LIBRARY[FALLBACK_POSE_ID];
  const requestedAssetExists = requestedPose
    ? fs.existsSync(resolveWorkspaceAssetPath(requestedPose.assetPath))
    : false;
  const selectedPose =
    requestedPose && requestedAssetExists
      ? requestedPose
      : fallbackPose;

  return {
    pose: clone(selectedPose),
    fallbackUsed: !requestedPose || !requestedAssetExists,
    fallbackReason:
      requestedPose && !requestedAssetExists
        ? `Pose asset missing: ${requestedPose.assetPath}`
        : !requestedPose
          ? `Pose id not found: ${poseId}`
          : null,
    assetExists: selectedPose
      ? fs.existsSync(resolveWorkspaceAssetPath(selectedPose.assetPath))
      : false,
  };
}

module.exports = {
  FALLBACK_POSE_ID,
  getPoseLibrary,
  resolvePose,
};
