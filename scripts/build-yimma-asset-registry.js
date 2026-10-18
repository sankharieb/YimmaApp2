"use strict";
/* global __dirname */

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const sharp = require("sharp");
const { createCharacterAssetRegistry } = require("../lib/character-library/characterAssetRegistry");
const { buildBrushHairAssetApprovalArtifacts } = require("./build-brush-hair-asset-approval-report");
const { LEARNER_ASSET_CATEGORIES, validateLearnerAssetSafety } = require("../lib/yimma-studio/learner-reference-pack");
const { buildBrushHairAssetReadinessArtifacts } = require("./build-brush-hair-asset-readiness-report");

sharp.cache(false);

const PROJECT_ROOT = path.resolve(__dirname, "..");
const OUTPUT_DIR = path.join(PROJECT_ROOT, "assets", "yimma-studio");
const REGISTRY_PATH = path.join(OUTPUT_DIR, "asset-registry.json");
const UNRESOLVED_PATH = path.join(OUTPUT_DIR, "unresolved-assets.json");
const AUDIT_REPORT_PATH = path.join(OUTPUT_DIR, "asset-audit-report.json");

const INCLUDED_ROOTS = [
  "assets/mascot",
  "assets/children/companions",
  "assets/environments",
  "assets/audio",
  "assets/sfx",
  "assets/lottie",
  "assets/video",
  "assets/lesson-scenes",
  "assets/animations",
  "assets/learners",
];

const APPROVED_MASCOT_REFERENCE_PACK_ROOT = "assets/mascot/reference-pack/";

// Reference roles are editorial metadata, not filename-derived behavior. Multiple
// versions may intentionally share a role; Studio preference/version ranking
// decides which eligible version is selected at runtime.
const MASCOT_REFERENCE_ROLE_BY_PATH = Object.freeze({
  "assets/mascot/reference-pack/mascot_color_reference.png": "IDENTITY_COLOR",
  "assets/mascot/reference-pack/mascot_expression_happy.png": "IDENTITY_FACE_HAPPY",
  "assets/mascot/reference-pack/mascot_expression_neutral.png": "IDENTITY_FACE_NEUTRAL",
  "assets/mascot/reference-pack/mascot_face_closeup.png": "IDENTITY_FACE",
  "assets/mascot/reference-pack/mascot_feet_v1.png": "IDENTITY_FEET",
  "assets/mascot/reference-pack/mascot_feet_v2.png": "IDENTITY_FEET",
  "assets/mascot/reference-pack/mascot_feet_v3.png": "IDENTITY_FEET",
  "assets/mascot/reference-pack/mascot_feet_v4_.png": "IDENTITY_FEET",
  "assets/mascot/reference-pack/mascot_reference_close_up_smile_v2.png": "IDENTITY_FACE_HAPPY",
  "assets/mascot/reference-pack/mascot_reference_eyes_v1.png": "IDENTITY_EYES",
  "assets/mascot/reference-pack/mascot_reference_face_closeup_v1.png": "IDENTITY_FACE",
  "assets/mascot/reference-pack/mascot_reference_face_closeup_v2.png": "IDENTITY_FACE",
  "assets/mascot/reference-pack/mascot_reference_feet_v3.png": "IDENTITY_FEET",
  "assets/mascot/reference-pack/mascot_reference_feet_v4.png": "IDENTITY_FEET",
  "assets/mascot/reference-pack/mascot_reference_feet_v5.png": "IDENTITY_FEET",
  "assets/mascot/reference-pack/mascot_reference_feet_v6.png": "IDENTITY_FEET",
  "assets/mascot/reference-pack/mascot_reference_feet_v9.png": "IDENTITY_FEET",
  "assets/mascot/reference-pack/mascot_reference_fist_v1.png": "IDENTITY_HANDS",
  "assets/mascot/reference-pack/mascot_reference_gills_v1.png": "IDENTITY_GILLS",
  "assets/mascot/reference-pack/mascot_reference_hands_cross_v1.png": "IDENTITY_HANDS",
  "assets/mascot/reference-pack/mascot_reference_hands_holding_another_hands'v1.png": "IDENTITY_HANDS",
  "assets/mascot/reference-pack/mascot_reference_hands_pams-upv1.png": "IDENTITY_HANDS",
  "assets/mascot/reference-pack/mascot_reference_hands_v2.png": "IDENTITY_HANDS",
  "assets/mascot/reference-pack/mascot_reference_hands_v5.png": "IDENTITY_HANDS",
  "assets/mascot/reference-pack/mascot_reference_point_finger_v1.png": "IDENTITY_HANDS",
  "assets/mascot/reference-pack/mascot_reference_skin_tone_v1.png": "IDENTITY_SKIN_TONE",
  "assets/mascot/reference-pack/mascot_reference_tail_v2.png": "IDENTITY_TAIL",
  "assets/mascot/reference-pack/mascot_skin_tone_v2.png": "IDENTITY_SKIN_TONE",
  "assets/mascot/reference-pack/mascot_smile_v1.png": "IDENTITY_FACE_HAPPY",
});

const MANUAL_TRUSTED_OVERRIDES = {
  "assets/mascot/canonical/yimma_canonical_identity_sheet_v1.png": {
    approved: true,
    preferred: true,
    approvalBasis: "PRODUCT_OWNER_HUMAN_VISUAL_REVIEW",
    approvedSha256: "03844f1a1142ab0e3fc488728d9c03b879b4f88a705c80ea9eda6d2d335470c7",
    provenanceType: "DETERMINISTIC_DERIVED_CANONICAL_COMPOSITE",
    providerRole: "CANONICAL_IDENTITY_SHEET",
    identityArchitecture: "canonical_identity_sheet_v1",
    implementationVersion: "yimma_canonical_identity_sheet_v1",
    sourceManifest: "data/yimma-studio/canonical-identity-sheets/yimma_canonical_identity_sheet_v1.manifest.json",
    sourceAssetIds: [
      "canonical_front_v1",
      "canonical_three_quarter_left_v1",
      "canonical_three_quarter_right_v1",
    ],
    sourceAssetSha256s: [
      "10e77f6b0e863e61aebfc6d18443b8c169f79bd642edf3ba335c3c7f0bbeb382",
      "056dfdc22552e497eedc79c694d70880b9e60998be71cf082ae976fc936f553a",
      "6fe3e1fcbc0cf076ea5627dcefac6f7d68f19d9e2d0a53d1df20e8eba2ac00ed",
    ],
    semanticMeaning: "Human-approved canonical Yimma identity sheet containing three authoritative views of one character.",
    usage: ["provider_identity", "canonical_identity", "continuity_reference"],
    tags: ["yimma", "canonical_identity_sheet", "human_approved", "provider_identity"],
  },
  "assets/learners/generic_stylized_child_v1/canonical/generic_stylized_child_v1.png": {
    approved: true,
    preferred: true,
    learnerPackId: "generic_stylized_child_v1",
    provenanceType: "STUDIO_ORIGINAL_SYNTHETIC",
    privacyClassification: "SYNTHETIC_NON_PERSONAL",
    representsRealPerson: false,
    containsBiometricIdentity: false,
    privateSource: false,
    identityLockCompatible: true,
    semanticMeaning: "Canonical synthetic, non-personal generic stylized learner identity for YIMMA V1.",
    usage: ["lesson_scene", "learner_identity", "continuity_reference"],
    tags: ["generic_learner", "synthetic", "non_personal", "canonical_identity"],
  },
  "assets/learners/generic_stylized_child_v1/poses/learner_pose_brush_hair_start_v1.png": {
    approved: true,
    preferred: true,
    learnerPackId: "generic_stylized_child_v1",
    provenanceType: "STUDIO_ORIGINAL_SYNTHETIC",
    privacyClassification: "SYNTHETIC_NON_PERSONAL",
    representsRealPerson: false,
    containsBiometricIdentity: false,
    privateSource: false,
    identityLockCompatible: true,
    semanticMeaning: "Approved starting pose for the synthetic generic learner brushing-hair action.",
    usage: ["lesson_scene", "learner_action_pose", "brush_hair_scene_3", "continuity_reference"],
    tags: ["generic_learner", "synthetic", "non_personal", "brush_hair", "action_start", "hair_contact"],
  },
  "assets/learners/generic_stylized_child_v1/poses/learner_pose_brush_hair_downward_v1.png": {
    approved: true,
    preferred: true,
    learnerPackId: "generic_stylized_child_v1",
    provenanceType: "STUDIO_ORIGINAL_SYNTHETIC",
    privacyClassification: "SYNTHETIC_NON_PERSONAL",
    representsRealPerson: false,
    containsBiometricIdentity: false,
    privateSource: false,
    identityLockCompatible: true,
    semanticMeaning: "Approved downward-motion pose for the synthetic generic learner brushing-hair action.",
    usage: ["lesson_scene", "learner_action_pose", "brush_hair_scene_4", "continuity_reference"],
    tags: ["generic_learner", "synthetic", "non_personal", "brush_hair", "action_downward", "hair_contact"],
  },
  "assets/learners/generic_stylized_child_v1/poses/learner_pose_right_hand_near_head_v1.png": {
    approved: true,
    preferred: true,
    approvalBasis: "PRODUCT_OWNER_PRIMITIVE_REVIEW",
    learnerPackId: "generic_stylized_child_v1",
    identityContinuityId: "learner_continuity_generic_stylized_child_v1",
    provenanceType: "STUDIO_ORIGINAL_SYNTHETIC",
    privacyClassification: "SYNTHETIC_NON_PERSONAL",
    representsRealPerson: false,
    containsBiometricIdentity: false,
    privateSource: false,
    identityLockCompatible: true,
    semanticMeaning: "Reusable object-free learner state with the right hand naturally available near the head for independent object attachment.",
    usage: ["lesson_scene", "learner_interaction_primitive", "continuity_reference", "external_object_attachment"],
    tags: ["generic_learner", "synthetic", "non_personal", "right_hand", "near_head", "object_free", "external_object_compatible"],
  },
  "assets/learners/generic_stylized_child_v1/poses/learner_pose_right_hand_grip_ready_near_head_v1.png": {
    approved: true,
    preferred: true,
    approvalBasis: "PRODUCT_OWNER_PRIMITIVE_REVIEW",
    learnerPackId: "generic_stylized_child_v1",
    identityContinuityId: "learner_continuity_generic_stylized_child_v1",
    provenanceType: "STUDIO_ORIGINAL_SYNTHETIC",
    privacyClassification: "SYNTHETIC_NON_PERSONAL",
    representsRealPerson: false,
    containsBiometricIdentity: false,
    privateSource: false,
    identityLockCompatible: true,
    semanticMeaning: "Reusable object-free learner state with an empty right-hand grip channel near the head for an independently controlled external object.",
    usage: ["lesson_scene", "learner_interaction_primitive", "continuity_reference", "external_object_grip"],
    tags: ["generic_learner", "synthetic", "non_personal", "right_hand", "grip_ready", "near_head", "object_free", "external_object_compatible"],
  },
  "assets/mascot/poses/mascot_pose_point_right.png": {
    approved: true,
    preferred: true,
    usage: ["lesson_scene", "instruction", "demonstration"],
    tags: ["point", "direction", "guidance"],
    semanticMeaning: "Yimma points to the right to guide attention.",
  },
  "assets/environments/background/background_bathroom.png": {
    approved: true,
    productionReady: true,
    preferred: true,
    usage: ["lesson_scene", "background"],
    semanticMeaning: "Bathroom background for hygiene routines.",
    tags: ["bathroom", "hygiene", "mirror"],
  },
  "assets/environments/bathroom/object_mirror.png": {
    approved: true,
    preferred: true,
    semanticMeaning: "Bathroom mirror object.",
    usage: ["lesson_scene", "instruction"],
    tags: ["mirror", "bathroom"],
  },
  "assets/environments/bathroom/object_sink.png": {
    approved: true,
    preferred: true,
    semanticMeaning: "Bathroom sink object.",
    usage: ["lesson_scene", "instruction"],
    tags: ["sink", "bathroom"],
  },
  "assets/environments/hygiene/object_hair_brush_v2.png": {
    approved: true,
    preferred: true,
    semanticMeaning: "Hair brush object for brushing lessons.",
    usage: ["lesson_scene", "instruction", "demonstration"],
    tags: ["hair_brush", "hygiene", "brush_hair"],
  },
  "assets/mascot/poses/mascot_pose_idle.png": {
    approved: true,
    preferred: true,
    semanticMeaning: "Yimma calm neutral standing pose.",
    usage: ["lesson_scene", "instruction", "demonstration"],
    tags: ["idle", "neutral", "intro"],
  },
  "assets/mascot/poses/mascot_pose_look_right.png": {
    approved: true,
    preferred: true,
    semanticMeaning: "Yimma looks toward the right.",
    usage: ["lesson_scene", "instruction", "demonstration"],
    tags: ["look_right", "find_object"],
  },
  "assets/mascot/poses/mascot_pose_pick_up_object_v5.png": {
    approved: true,
    preferred: true,
    semanticMeaning: "Yimma picks up an object.",
    usage: ["lesson_scene", "instruction", "demonstration"],
    tags: ["pick_up_object", "brush_hair"],
  },
  "assets/mascot/poses/mascot_pose_brush_hair_v1.png": {
    approved: true,
    preferred: true,
    semanticMeaning: "Yimma demonstrates brushing hair.",
    usage: ["lesson_scene", "instruction", "demonstration"],
    tags: ["brush_hair", "hygiene", "grooming"],
  },
  "assets/mascot/poses/mascot_pose_celebrate_v4.png": {
    approved: true,
    preferred: true,
    semanticMeaning: "Yimma celebrates calmly.",
    usage: ["lesson_scene", "reinforcement", "celebration"],
    tags: ["celebrate", "success"],
  },
  "assets/mascot/expressions/mascot_expression_encouraging_v2.png": {
    approved: true,
    preferred: true,
    semanticMeaning: "Yimma encouraging expression.",
    usage: ["lesson_scene", "instruction"],
    tags: ["encouraging", "supportive"],
  },
  "assets/mascot/expressions/mascot_expression_calm_v2.png": {
    approved: true,
    preferred: true,
    semanticMeaning: "Yimma calm expression.",
    usage: ["lesson_scene", "instruction"],
    tags: ["calm", "gentle"],
  },
  "assets/mascot/expressions/mascot_expression_celebrating_v2.png": {
    approved: true,
    preferred: true,
    semanticMeaning: "Yimma celebrating expression.",
    usage: ["lesson_scene", "celebration"],
    tags: ["celebrating", "success"],
  },
  "assets/mascot/expressions/mascot_expression_curious_v2.png": {
    approved: true,
    preferred: true,
    semanticMeaning: "Yimma curious expression.",
    usage: ["lesson_scene", "instruction"],
    tags: ["curious", "focus"],
  },
  "assets/mascot/expressions/mascot_expression_focused_v1.png": {
    approved: true,
    preferred: true,
    semanticMeaning: "Yimma focused expression.",
    usage: ["lesson_scene", "instruction"],
    tags: ["focused", "guided"],
  },
  "assets/mascot/expressions/mascot_expression_proud_v1.png": {
    approved: true,
    preferred: true,
    semanticMeaning: "Yimma proud expression.",
    usage: ["lesson_scene", "completion"],
    tags: ["proud", "check"],
  },
  "assets/children/companions/capybara_learning_companion_01_neutral_v2.png": {
    approved: true,
    preferred: true,
    semanticMeaning: "Neutral capybara learning companion.",
    usage: ["lesson_scene", "supporting_character"],
    tags: ["capybara", "companion", "neutral"],
  },
  "assets/lesson-scenes/brush-hair/scene-01-walk-to-mirror.png": {
    approved: true,
    productionReady: true,
    preferred: true,
    semanticMeaning: "Brush Hair scene 1 full-scene visual.",
    usage: ["lesson_scene", "full_scene"],
    tags: ["brush_hair", "mirror", "walk"],
  },
};

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function walkFiles(dirPath) {
  const results = [];
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const absolutePath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(absolutePath));
    } else {
      results.push(absolutePath);
    }
  }
  return results;
}

function toRelative(filePath) {
  return path.relative(PROJECT_ROOT, filePath).replace(/\\/g, "/");
}

function sha256(filePath) {
  return crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex");
}

function extensionFromPath(relativePath) {
  return path.extname(relativePath).replace(".", "").toLowerCase();
}

function parseVersion(baseName) {
  const match = baseName.match(/_v(\d+)$/i);
  return match ? Number(match[1]) : 1;
}

function stripVersion(baseName) {
  return baseName.replace(/_v\d+$/i, "");
}

function classifyCategory(relativePath) {
  if (relativePath.includes("/learners/") && relativePath.includes("/canonical/")) return "learner";
  if (relativePath.includes("/learners/") && relativePath.includes("/poses/")) return "learner_pose";
  if (relativePath.includes("/learners/") && relativePath.includes("/expressions/")) return "learner_expression";
  if (relativePath.includes("/mascot/reference-pack/")) return "reference";
  if (relativePath.includes("/canonical/")) return "canonical";
  if (relativePath.includes("/children/companions/")) return "companion";
  if (relativePath.includes("/mascot/expressions/")) return "expression";
  if (relativePath.includes("/mascot/poses/")) return "pose";
  if (relativePath.includes("/mascot/character/")) return "character";
  if (relativePath.includes("/lesson-scenes/")) return "lesson_scene";
  if (relativePath.includes("/audio/")) return "audio";
  if (relativePath.includes("/sfx/")) return "sound_effect";
  if (relativePath.includes("/lottie/")) return "lottie";
  if (relativePath.includes("/video/")) return "video_reference";
  if (relativePath.includes("/animations/") || relativePath.includes("/mascot/animations/")) return "animation";
  if (relativePath.includes("/environments/background/")) return "environment";
  if (relativePath.includes("/environments/") && path.basename(relativePath).startsWith("object_")) return "object";
  if (relativePath.includes("/environments/")) return "environment";
  return "unresolved";
}

function semanticFromFilename(relativePath, category) {
  const fileName = path.basename(relativePath, path.extname(relativePath));
  let normalized = stripVersion(fileName)
    .replace(/^learner_pose_/, "")
    .replace(/^learner_expression_/, "")
    .replace(/^learner_/, "")
    .replace(/^mascot_pose_/, "")
    .replace(/^mascot_expression_/, "")
    .replace(/^object_/, "")
    .replace(/^background_/, "")
    .replace(/^scene-\d+-/, "")
    .replace(/^capybara_learning_companion_01_/, "")
    .replace(/^yimma_teacher_/, "")
    .replace(/__/g, "_")
    .replace(/[-\s]+/g, "_")
    .replace(/[()']/g, "")
    .replace(/_+$/g, "")
    .toLowerCase();

  if (category === "environment" && normalized.includes("bathroom")) return "bathroom";
  if (category === "learner_pose" && normalized.includes("brush_hair_start")) return "brush_hair_start";
  if (category === "learner_pose" && normalized.includes("brush_hair_downward")) return "brush_hair_downward";
  if (normalized === "object_hairbrush" || normalized === "hairbrush") return "hair_brush";
  if (normalized.includes("brush_hair")) return "brush_hair";
  if (normalized.includes("point_right")) return "point_right";
  if (normalized.includes("pick_up_object")) return "pick_up_object";
  if (normalized.includes("look_right")) return "look_right";
  if (normalized.includes("encouraging")) return "encouraging";
  if (normalized.includes("celebrating")) return "celebrating";
  if (normalized.includes("neutral")) return "neutral";
  if (normalized.includes("calm")) return "calm";
  if (normalized.includes("curious")) return "curious";
  if (normalized.includes("focused")) return "focused";
  if (normalized.includes("proud")) return "proud";
  if (normalized.includes("capybara")) return "neutral";
  return normalized;
}

function inferTags(relativePath, semanticName) {
  const text = `${relativePath} ${semanticName}`.toLowerCase();
  const tags = new Set();
  if (text.includes("bathroom")) tags.add("bathroom");
  if (text.includes("hygiene")) tags.add("hygiene");
  if (text.includes("brush")) tags.add("brush_hair");
  if (text.includes("mirror")) tags.add("mirror");
  if (text.includes("sink")) tags.add("sink");
  if (text.includes("hair")) tags.add("hair");
  if (text.includes("companion")) tags.add("companion");
  if (text.includes("/learners/") || text.includes("learner")) tags.add("generic_learner");
  return Array.from(tags);
}

function inferAliases(semanticName) {
  const aliases = [];
  if (semanticName === "hair_brush") aliases.push("hairbrush");
  if (semanticName === "brush_hair") aliases.push("hair_brushing", "comb_hair");
  if (semanticName === "point_right") aliases.push("guide_right");
  if (semanticName === "pick_up_object") aliases.push("pick_up_brush");
  return aliases;
}

function inferMeaning(category, semanticName) {
  return `${category} asset for ${semanticName.replace(/_/g, " ")}`;
}

async function inspectImage(relativePath) {
  const absolutePath = path.join(PROJECT_ROOT, relativePath);
  try {
    const metadata = await sharp(absolutePath).metadata();
    const { data, info } = await sharp(absolutePath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    let hasTransparentPixels = false;
    for (let index = 0; index < data.length; index += info.channels) {
      if (data[index + 3] === 0) {
        hasTransparentPixels = true;
        break;
      }
    }
    return {
      format: metadata.format || path.extname(relativePath).replace(".", "").toLowerCase(),
      width: metadata.width || null,
      height: metadata.height || null,
      hasAlpha: Boolean(metadata.hasAlpha),
      hasTransparentPixels,
      fileExists: true,
    };
  } catch {
    return {
      format: path.extname(relativePath).replace(".", "").toLowerCase(),
      width: null,
      height: null,
      hasAlpha: false,
      hasTransparentPixels: false,
      fileExists: fs.existsSync(absolutePath),
    };
  }
}

function determineEditorialApproval(relativePath, trustedCharacterMaps) {
  return (
    relativePath.startsWith(APPROVED_MASCOT_REFERENCE_PACK_ROOT) ||
    trustedCharacterMaps.approvedPaths.has(relativePath) ||
    Boolean(MANUAL_TRUSTED_OVERRIDES[relativePath]?.approved)
  );
}

function determineTechnicalRequirements(category) {
  if (["pose", "expression", "reference", "companion", "character", "canonical", "object", ...LEARNER_ASSET_CATEGORIES].includes(category)) {
    return {
      requiresTruthyFormat: true,
      requiresAlpha: true,
      requiresTransparentPixels: true,
      allowedFormats: ["png"],
    };
  }
  if (["environment", "audio", "sound_effect", "video_reference", "lesson_scene", "lottie", "animation"].includes(category)) {
    return {
      requiresTruthyFormat: true,
      requiresAlpha: false,
      requiresTransparentPixels: false,
      allowedFormats: ["png", "jpeg", "jpg", "webp", "mp3", "mp4", "json"],
    };
  }
  return {
    requiresTruthyFormat: true,
    requiresAlpha: false,
    requiresTransparentPixels: false,
    allowedFormats: [],
  };
}

function determineTechnicalUsability(category, metadata, relativePath) {
  const requirements = determineTechnicalRequirements(category);
  const fileExists = Boolean(metadata.fileExists);
  const detectedFormat = String(metadata.format || "").toLowerCase();
  const ext = extensionFromPath(relativePath);
  const truthfulFormat = detectedFormat === ext || (detectedFormat === "jpeg" && (ext === "jpg" || ext === "jpeg"));
  const allowedFormat =
    requirements.allowedFormats.length === 0 || requirements.allowedFormats.includes(detectedFormat);
  const alphaSatisfied = requirements.requiresAlpha ? metadata.hasAlpha === true : true;
  const transparencySatisfied = requirements.requiresTransparentPixels
    ? metadata.hasTransparentPixels === true
    : true;

  return {
    fileExists,
    truthfulFormat,
    allowedFormat,
    formatRequirementsSatisfied:
      requirements.requiresTruthyFormat === false ? true : truthfulFormat && allowedFormat,
    transparencyRequirementsSatisfied: alphaSatisfied && transparencySatisfied,
    technicallyUsable:
      fileExists &&
      (requirements.requiresTruthyFormat === false || (truthfulFormat && allowedFormat)) &&
      alphaSatisfied &&
      transparencySatisfied,
  };
}

function determineProductionEligible(category, metadata, relativePath, editoriallyApproved) {
  const technical = determineTechnicalUsability(category, metadata, relativePath);
  return {
    ...technical,
    productionEligible:
      technical.technicallyUsable === true &&
      editoriallyApproved === true &&
      technical.fileExists === true &&
      technical.formatRequirementsSatisfied === true &&
      technical.transparencyRequirementsSatisfied === true,
  };
}

function determineProductionReady(category, metadata, override, relativePath, editoriallyApproved) {
  return determineProductionEligible(category, metadata, relativePath, editoriallyApproved).productionEligible;
}

function transparencyStatus(category, metadata) {
  if (["environment", "audio", "sound_effect", "video_reference", "lesson_scene"].includes(category)) {
    return metadata.hasAlpha && metadata.hasTransparentPixels ? "transparent" : "opaque";
  }
  return metadata.hasAlpha && metadata.hasTransparentPixels ? "transparent" : "opaque";
}

function createTrustedCharacterMaps() {
  const characterRegistry = createCharacterAssetRegistry({ projectRoot: PROJECT_ROOT });
  const character = characterRegistry.getCharacter("yimma");
  const approvedPaths = new Set([
    ...character.approvedPoses.map((entry) => entry.relativePath),
    ...character.approvedReferenceImages.map((entry) => entry.relativePath),
  ]);
  return {
    approvedPaths,
  };
}

function mergeManualFields(existingEntry, generatedEntry) {
  const merged = {
    ...generatedEntry,
    ...existingEntry,
    ...MANUAL_TRUSTED_OVERRIDES[generatedEntry.path],
  };
  merged.assetId = generatedEntry.assetId;
  merged.path = generatedEntry.path;
  merged.category = generatedEntry.category;
  merged.semanticName = generatedEntry.semanticName;
  merged.version = generatedEntry.version;
  merged.format = generatedEntry.format;
  merged.fileExists = generatedEntry.fileExists;
  merged.filenameExtension = generatedEntry.filenameExtension;
  merged.extensionMatchesDetectedFormat = generatedEntry.extensionMatchesDetectedFormat;
  merged.width = generatedEntry.width;
  merged.height = generatedEntry.height;
  merged.hasAlpha = generatedEntry.hasAlpha;
  merged.hasTransparentPixels = generatedEntry.hasTransparentPixels;
  merged.transparencyStatus = generatedEntry.transparencyStatus;
  merged.sha256 = generatedEntry.sha256;
  merged.editoriallyApproved = Boolean(
    MANUAL_TRUSTED_OVERRIDES[generatedEntry.path]?.editoriallyApproved ??
      MANUAL_TRUSTED_OVERRIDES[generatedEntry.path]?.approved ??
      generatedEntry.editoriallyApproved
  );
  merged.technicallyUsable = Boolean(
    MANUAL_TRUSTED_OVERRIDES[generatedEntry.path]?.technicallyUsable ?? generatedEntry.technicallyUsable
  );
  merged.productionEligible = Boolean(
    MANUAL_TRUSTED_OVERRIDES[generatedEntry.path]?.productionEligible ??
      generatedEntry.productionEligible
  );
  merged.approved = Boolean(merged.editoriallyApproved);
  merged.productionReady = Boolean(merged.productionEligible);
  merged.preferred = Boolean(merged.preferred);
  merged.tags = Array.from(new Set([...(existingEntry?.tags || []), ...generatedEntry.tags, ...(MANUAL_TRUSTED_OVERRIDES[generatedEntry.path]?.tags || [])]));
  merged.aliases = Array.from(new Set([...(existingEntry?.aliases || []), ...generatedEntry.aliases]));
  merged.usage = Array.from(new Set([...(existingEntry?.usage || []), ...(MANUAL_TRUSTED_OVERRIDES[generatedEntry.path]?.usage || generatedEntry.usage || [])]));
  merged.semanticMeaning =
    MANUAL_TRUSTED_OVERRIDES[generatedEntry.path]?.semanticMeaning ||
    existingEntry?.semanticMeaning ||
    generatedEntry.semanticMeaning;
  merged.referenceRole = MASCOT_REFERENCE_ROLE_BY_PATH[generatedEntry.path] || null;
  return merged;
}

function assignUniqueAssetIds(assets, unresolvedAssets, warnings) {
  const grouped = new Map();
  for (const asset of assets) {
    if (!grouped.has(asset.assetId)) {
      grouped.set(asset.assetId, []);
    }
    grouped.get(asset.assetId).push(asset);
  }

  for (const [assetId, entries] of grouped.entries()) {
    if (entries.length <= 1) {
      continue;
    }
    warnings.push({
      type: "asset_id_collision_preserved_as_variants",
      assetId,
      paths: entries.map((entry) => entry.path),
    });
    unresolvedAssets.push({
      reason: "ASSET_ID_COLLISION_VARIANTS",
      assetId,
      paths: entries.map((entry) => entry.path),
    });
    entries
      .sort((left, right) => left.path.localeCompare(right.path))
      .forEach((entry, index) => {
        entry.assetId = `${assetId}_var${index + 1}`;
      });
  }
}

async function buildYimmaAssetRegistry() {
  ensureDir(OUTPUT_DIR);
  const existingRegistry = fs.existsSync(REGISTRY_PATH)
    ? JSON.parse(fs.readFileSync(REGISTRY_PATH, "utf8"))
    : { assets: [] };
  const existingByPath = new Map((existingRegistry.assets || []).map((entry) => [entry.path, entry]));
  const trustedCharacterMaps = createTrustedCharacterMaps();
  const warnings = [];
  const unresolvedAssets = [];
  const assets = [];

  for (const root of INCLUDED_ROOTS) {
    const absoluteRoot = path.join(PROJECT_ROOT, root);
    if (!fs.existsSync(absoluteRoot)) {
      warnings.push({ type: "missing_root", root });
      continue;
    }
    for (const absolutePath of walkFiles(absoluteRoot)) {
      const relativePath = toRelative(absolutePath);
      const category = classifyCategory(relativePath);
      const ext = path.extname(relativePath).replace(".", "").toLowerCase();
      const baseName = path.basename(relativePath, path.extname(relativePath));
      const version = parseVersion(baseName);
      const semanticName = semanticFromFilename(relativePath, category);
      const metadata = /^(png|jpg|jpeg|webp)$/i.test(ext)
        ? await inspectImage(relativePath)
        : { format: ext, width: null, height: null, hasAlpha: false, hasTransparentPixels: false, fileExists: true };
      const editoriallyApproved = determineEditorialApproval(relativePath, trustedCharacterMaps);
      const technicalStatus = determineTechnicalUsability(category, metadata, relativePath);
      const productionEligibility = determineProductionEligible(category, metadata, relativePath, editoriallyApproved);
      const generatedEntry = {
        assetId: `${category}_${semanticName}_v${version}`.replace(/[^a-z0-9_]/gi, "_").toLowerCase(),
        category,
        semanticName,
        semanticMeaning: inferMeaning(category, semanticName),
        version,
        path: relativePath,
        format: metadata.format,
        tags: inferTags(relativePath, semanticName),
        approved: editoriallyApproved,
        editoriallyApproved,
        technicallyUsable: technicalStatus.technicallyUsable,
        productionEligible: determineProductionReady(
          category,
          metadata,
          MANUAL_TRUSTED_OVERRIDES[relativePath],
          relativePath,
          editoriallyApproved
        ),
        productionReady: determineProductionReady(
          category,
          metadata,
          MANUAL_TRUSTED_OVERRIDES[relativePath],
          relativePath,
          editoriallyApproved
        ),
        transparencyStatus: transparencyStatus(category, metadata),
        aliases: inferAliases(semanticName),
        fileExists: Boolean(metadata.fileExists),
        filenameExtension: ext,
        extensionMatchesDetectedFormat: productionEligibility.truthfulFormat,
        width: metadata.width,
        height: metadata.height,
        hasAlpha: metadata.hasAlpha,
        hasTransparentPixels: metadata.hasTransparentPixels,
        preferred: false,
        usage: [],
        sha256: sha256(absolutePath),
      };
      const approvedSha256 = MANUAL_TRUSTED_OVERRIDES[relativePath]?.approvedSha256;
      if (approvedSha256 && generatedEntry.sha256 !== approvedSha256) {
        throw new Error(`[yimma-studio] Human-approved asset SHA mismatch: ${relativePath}`);
      }

      if (LEARNER_ASSET_CATEGORIES.includes(category)) {
        generatedEntry.learnerPackId = "generic_stylized_child_v1";
        generatedEntry.provenanceType = "UNVERIFIED";
        generatedEntry.privacyClassification = "UNVERIFIED";
        generatedEntry.representsRealPerson = false;
        generatedEntry.containsBiometricIdentity = false;
        generatedEntry.privateSource = false;
        generatedEntry.identityLockCompatible = false;
      }

      if (category === "companion") {
        generatedEntry.companionId = semanticName === "neutral" && relativePath.includes("capybara") ? "capybara" : semanticName;
      }
      if (["pose", "expression", "reference", "canonical", "character"].includes(category)) {
        generatedEntry.characterId = "yimma";
      }
      if (category === "environment") {
        generatedEntry.environmentId = semanticName;
      }
      if (category === "object") {
        generatedEntry.objectId = semanticName;
      }

      const merged = mergeManualFields(existingByPath.get(relativePath), generatedEntry);
      if (LEARNER_ASSET_CATEGORIES.includes(category)) {
        const learnerSafety = validateLearnerAssetSafety(merged);
        if (!learnerSafety.valid) {
          merged.productionEligible = false;
          merged.productionReady = false;
          warnings.push({
            type: "learner_asset_safety_blocked",
            path: relativePath,
            assetId: merged.assetId,
            reasons: learnerSafety.errors.map((error) => error.code),
          });
          unresolvedAssets.push({
            reason: "LEARNER_ASSET_SAFETY_BLOCKED",
            path: relativePath,
            assetId: merged.assetId,
            safetyErrors: learnerSafety.errors,
          });
        }
      }
      if (merged.preferred && !merged.editoriallyApproved) {
        warnings.push({
          type: "preferred_but_not_approved",
          path: relativePath,
        });
        unresolvedAssets.push({
          reason: "PREFERRED_REQUIRES_APPROVAL",
          path: relativePath,
          assetId: merged.assetId,
        });
      }
      assets.push(merged);

      if (category === "unresolved") {
        unresolvedAssets.push({
          path: relativePath,
          reason: "UNRESOLVED_CATEGORY",
          detectedCategory: category,
        });
      }
      if (ext === "png" && metadata.format !== "png") {
        warnings.push({
          type: "mislabeled_png_payload",
          path: relativePath,
          detectedFormat: metadata.format,
        });
      }
    }
  }

  const preferredCollisions = new Map();
  assignUniqueAssetIds(assets, unresolvedAssets, warnings);
  for (const asset of assets.filter((entry) => entry.preferred && entry.approved)) {
    const key = [asset.category, asset.semanticName, asset.characterId || asset.companionId || "none", (asset.usage || []).sort().join("|")].join("::");
    if (!preferredCollisions.has(key)) {
      preferredCollisions.set(key, []);
    }
    preferredCollisions.get(key).push(asset);
  }
  for (const [key, entries] of preferredCollisions.entries()) {
    if (entries.length > 1) {
      unresolvedAssets.push({
        key,
        reason: "MULTIPLE_PREFERRED_VERSIONS",
        assetIds: entries.map((entry) => entry.assetId),
      });
      warnings.push({
        type: "multiple_preferred_versions",
        key,
        assetIds: entries.map((entry) => entry.assetId),
      });
    }
  }

  const countsByCategory = {};
  let approvedCount = 0;
  let productionReadyCount = 0;
  let editoriallyApprovedCount = 0;
  let technicallyUsableCount = 0;
  let productionEligibleCount = 0;
  for (const asset of assets) {
    countsByCategory[asset.category] = (countsByCategory[asset.category] || 0) + 1;
    if (asset.approved) approvedCount += 1;
    if (asset.productionReady) productionReadyCount += 1;
    if (asset.editoriallyApproved) editoriallyApprovedCount += 1;
    if (asset.technicallyUsable) technicallyUsableCount += 1;
    if (asset.productionEligible) productionEligibleCount += 1;
  }

  fs.writeFileSync(
    REGISTRY_PATH,
    `${JSON.stringify(
      {
        registryVersion: "1.0.0",
        generatedAt: new Date().toISOString(),
        assets,
      },
      null,
      2
    )}\n`
  );
  fs.writeFileSync(
    UNRESOLVED_PATH,
    `${JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        unresolvedAssets,
      },
      null,
      2
    )}\n`
  );
  fs.writeFileSync(
    AUDIT_REPORT_PATH,
    `${JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        assetCount: assets.length,
        countsByCategory,
        approvedCount,
        productionReadyCount,
        editoriallyApprovedCount,
        technicallyUsableCount,
        productionEligibleCount,
        unresolvedCount: unresolvedAssets.length,
        warnings,
      },
      null,
      2
    )}\n`
  );

  const brushHairApprovalArtifacts = await buildBrushHairAssetApprovalArtifacts();
  const brushHairReadinessArtifacts = buildBrushHairAssetReadinessArtifacts();

  const summary = {
    registryPath: toRelative(REGISTRY_PATH),
    unresolvedPath: toRelative(UNRESOLVED_PATH),
    auditReportPath: toRelative(AUDIT_REPORT_PATH),
    brushHairApprovalReportPath: brushHairApprovalArtifacts.reportPath,
    brushHairApprovalQueuePath: brushHairApprovalArtifacts.queuePath,
    brushHairReadinessReportPath: brushHairReadinessArtifacts.reportPath,
    brushHairRemediationQueuePath: brushHairReadinessArtifacts.queuePath,
    assetCount: assets.length,
    countsByCategory,
    approvedCount,
    productionReadyCount,
    editoriallyApprovedCount,
    technicallyUsableCount,
    productionEligibleCount,
    unresolvedCount: unresolvedAssets.length,
    warningCount: warnings.length,
  };
  console.log(
    JSON.stringify(
      summary,
      null,
      2
    )
  );
  return summary;
}

module.exports = {
  buildYimmaAssetRegistry,
  _internal: {
    classifyCategory,
    semanticFromFilename,
    determineTechnicalRequirements,
    determineTechnicalUsability,
  },
};

if (require.main === module) {
  buildYimmaAssetRegistry()
    .then(() => {
      process.exit(0);
    })
    .catch((error) => {
      console.error("build-yimma-asset-registry FAIL");
      console.error(error instanceof Error ? error.stack || error.message : error);
      process.exit(1);
    });
}
