"use strict";

function sentence(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
}

function buildRelationshipLine(relationship) {
  const subject = relationship.subjectId || relationship.sourceParticipantId || "subject";
  const object = relationship.objectId || relationship.targetParticipantId || relationship.targetBodyRegion || "target";
  const contact = relationship.contactType || relationship.relationshipType || "interacts with";
  const placement = relationship.startPosition ? ` Start position: ${relationship.startPosition}.` : "";
  const visibility = relationship.visibilityRequirement ? ` Visibility: ${relationship.visibilityRequirement}.` : "";
  return `${subject} ${contact} ${object}.${placement}${visibility}`;
}

function referenceInstruction(entry, index) {
  const role = entry.referenceRole;
  const authority = {
    YIMMA_CANONICAL_IDENTITY: "YIMMA PRIMARY IDENTITY AUTHORITY: reproduce this exact character identity",
    LEARNER_CANONICAL_IDENTITY: "LEARNER IDENTITY AUTHORITY: preserve this exact synthetic learner identity",
    LEARNER_POSE_GUIDANCE: "LEARNER POSE/ACTION GUIDANCE ONLY: use action geometry without redefining learner identity",
    YIMMA_POSE_GUIDANCE: "YIMMA POSE GUIDANCE ONLY: use posture only; ignore every facial, anatomical, palette, and material difference from canonical Yimma",
    OBJECT_APPEARANCE: "OBJECT APPEARANCE AUTHORITY: preserve this approved object's appearance exactly once",
    ENVIRONMENT_GUIDANCE: "ENVIRONMENT GUIDANCE ONLY: establish context; do not copy every fixture or prop",
  }[role] || `REFERENCE GUIDANCE (${role})`;
  return `Reference ${index + 1} — ${authority}. Asset ${entry.referenceId}; semantic ${entry.semanticName}.`;
}

function translateOpenAiProductionSceneRequest(executionRequest, generationSpec, resolvedReferences) {
  if (executionRequest.capabilityRequirements?.capabilityId !== "productionIntegratedSceneV1") {
    const error = new Error("Production integrated-scene capability is required.");
    error.code = "OPENAI_PRODUCTION_SCENE_CAPABILITY_MISMATCH";
    throw error;
  }
  if (!Array.isArray(resolvedReferences) || resolvedReferences.length < 6) {
    const error = new Error("The production scene requires the complete multi-reference package.");
    error.code = "OPENAI_PRODUCTION_SCENE_REFERENCE_PACKAGE_INCOMPLETE";
    throw error;
  }
  const referenceGuide = resolvedReferences.map(referenceInstruction);
  const relationshipLines = (generationSpec.action?.relationships || []).map(buildRelationshipLine);
  const direction = generationSpec.scene?.visualDirection || {};
  const lock = executionRequest.identityLock;
  const hierarchy = (direction.visualHierarchy || []).map((entry) => entry.role).join(" > ");
  const adjustmentLines = (direction.regenerationAdjustments || []).map((entry) =>
    `${entry.reason}: ${Object.entries(entry.directives).map(([key, value]) => `${key}=${value}`).join(", ")}.`
  );
  const prompt = [
    "Generate one unified premium 3D educational illustration, not a collage or assembled layout.",
    `Scene: ${sentence(generationSpec.scene?.description)}`,
    `Teaching goal: ${sentence(generationSpec.scene?.educationalIntent?.teachingGoal)}`,
    `Success condition: ${sentence(generationSpec.scene?.educationalIntent?.successCondition)}`,
    `Strict visual hierarchy: ${hierarchy}. Every lower-ranked element must remain subordinate to every higher-ranked element.`,
    `Primary teaching focus: ${sentence(direction.teachingFocus?.focusRegion)}. Communicate START HERE visually without text.`,
    "Use a MEDIUM educational demonstration shot. The learner must dominate the composition; clearly show the face, upper body, raised arm, hand, brush, and top of hair. Make the brush-bristle/hair contact zone large, unobstructed, and immediately readable.",
    "Yimma must remain clearly visible as a smaller secondary supportive instructor. The bathroom must remain a quiet background context.",
    "The learner naturally HOLDS exactly one approved hairbrush in the dominant right hand. Hairbrush BRISTLES_CONTACT the top of the learner's hair. This is the starting position only; do not show a downward stroke.",
    "Treat all uploaded images as identity, pose, object, and environment references for a newly rendered integrated scene; never paste them as rectangular layers.",
    ...referenceGuide,
    "Required relationships:",
    ...relationshipLines,
    `Canonical character lock ${lock.characterLockVersion}: the first reference (${lock.canonicalIdentityAssetId}) is the sole PRIMARY authority for Yimma identity. Preserve exactly: ${lock.protectedTraits.join(", ")}.`,
    `Forbidden Yimma identity changes: ${lock.forbiddenIdentityChanges.join("; ")}.`,
    `The pose reference (${lock.poseGuidanceReference.assetId}) is POSE_GUIDANCE_ONLY. It may influence posture, but it has zero authority over face, eyes, head, gills, appendages, proportions, silhouette, colors, or material appearance.`,
    "Learner, learner-pose, hairbrush, and bathroom references must never influence Yimma's design. Render canonical Yimma in the requested pose; do not blend Yimma with traits from any other reference.",
    "Preserve the canonical learner's face, dark brown hair, skin tone, yellow shirt, blue pants, blue-and-white shoes, body proportions, age band, and right-handed action.",
    "Preserve the approved hairbrush's blue-and-pink shape, handle, bristle area, and proportions; show it exactly once.",
    "Use the bathroom reference only as medium-strength environment guidance. Create a coherent minimal bathroom with soft simple surfaces, open negative space, and at most one restrained sink or mirror cue. Do not copy all source fixtures.",
    `Sensory load: ${direction.sensoryLoad || "LOW"}. Environment complexity: ${direction.environmentComplexity || "MINIMAL"}.`,
    `Discourage these visual categories: ${(direction.negativeVisualConstraints || []).map((entry) => entry.category).join("; ")}. In this bathroom that means avoiding nonessential toys or ducks, emphasized bathtub or toilet, patterned shower curtains or rugs, numerous toiletries, repeated fixtures, and decorative background objects.`,
    ...(adjustmentLines.length ? ["Apply these deterministic regeneration adjustments:", ...adjustmentLines] : []),
    `Forbidden outcomes: ${(generationSpec.constraints?.forbiddenVisualOutcomes || []).join("; ")}.`,
    "Also forbid extra children, extra Yimma characters, a generic substitute character, floating brush, brush away from hair, disconnected hands, malformed anatomy, duplicated fixtures, text, white boxes, and black bars.",
    "Output a single landscape frame with no caption, border, card, poster, or flashcard layout.",
  ].filter(Boolean).join("\n");
  return {
    model: "gpt-image-1",
    prompt,
    size: "1536x1024",
    quality: "high",
    output_format: "png",
    input_fidelity: "high",
    n: 1,
    referenceImages: resolvedReferences.map((entry) => ({ id: entry.referenceId, path: entry.absolutePath })),
    referenceImageType: "production_scene_reference_package",
    primaryReferencePath: resolvedReferences[0].absolutePath,
    primaryReferenceId: resolvedReferences[0].referenceId,
  };
}

module.exports = { translateOpenAiProductionSceneRequest };
