"use strict";

const FORBIDDEN_PROMPT_TERMS = Object.freeze([
  "yimma",
  "mascot",
  "character",
  "axolotl",
  "creature",
  "animal",
]);
const OPENAI_SCENE_IDENTITY_LINES = Object.freeze([
  "IMAGE 1 is the authoritative canonical identity sheet for Yimma.",
  "The multiple depictions inside IMAGE 1 are different views of ONE exact character, not multiple characters.",
  "Use all views together to preserve one consistent Yimma identity.",
  "Render exactly one Yimma in the scene unless explicitly required otherwise.",
  "Do not reproduce the identity-sheet layout.",
  "Do not render multiple Yimmas because multiple views appear in the reference.",
  "Do not redesign Yimma.",
  "Preserve the exact canonical head, eyes, mouth design language, external gills, skin and color, belly, body proportions, limbs, hands, feet, tail, silhouette, dimensionality, and rendering style.",
  "Choose the appropriate canonical geometry from the sheet for the requested scene angle and pose.",
  "No action guidance, learner reference, expression instruction, or scene instruction may redefine Yimma's identity, anatomy, proportions, palette, or rendering style.",
  "Do not create a new axolotl, animal, creature, or mascot.",
  "Do not add extra characters unless explicitly requested.",
]);
const REFERENCE_ROLE_INSTRUCTIONS = Object.freeze({
  CANONICAL_IDENTITY: "AUTHORITATIVE YIMMA CANONICAL IDENTITY SHEET. Every depiction in this single image is a different view of one exact Yimma identity. Use the views together; do not interpret them as multiple characters or reproduce the sheet layout.",
  IDENTITY_FACE: "AUTHORITATIVE FACE IDENTITY. Preserve Yimma's face, eyes, head shape, and gill identity from this image.",
  ACTION_POSE: "ACTION/POSE REFERENCE ONLY. Use its body action and pose while preserving identity from the canonical and face references. Do not treat identity variation in this image as permission to redesign Yimma.",
  ACTION_GUIDANCE_ONLY: "ACTION GUIDANCE ONLY. Use only its action and body configuration. Do not copy or reinterpret its face, anatomy, proportions, color, gills, tail, or character identity. Canonical Yimma identity from IMAGE 1 overrides every visual identity trait.",
  EXPRESSION: "EXPRESSION REFERENCE ONLY. Use its expression while preserving canonical identity.",
  LEARNER_CANONICAL_IDENTITY: "AUTHORITATIVE LEARNER IDENTITY ONLY. Preserve this learner's face, hair, presentation, apparent age, skin tone, clothing, and body proportions across every lesson scene. Scene instructions may change pose or action, but this reference must not influence Yimma's identity or action.",
});

function normalizeWhitespace(value) {
  return String(value || "")
    .replace(/\s+/g, " ")
    .trim();
}

function validateEnvironmentPrompt(prompt) {
  const normalized = normalizeWhitespace(prompt).toLowerCase();
  const hit = FORBIDDEN_PROMPT_TERMS.find((term) => normalized.includes(term));
  if (hit) {
    const error = new Error(`OpenAI environment prompt contains forbidden character language: ${hit}`);
    error.code = "FORBIDDEN_PROMPT_TERM";
    error.term = hit;
    throw error;
  }
  return normalizeWhitespace(prompt);
}

function requireSingleSceneRequest(renderRequest) {
  const sceneRequests = Array.isArray(renderRequest?.sceneRequests) ? renderRequest.sceneRequests : [];
  if (sceneRequests.length !== 1) {
    const error = new Error(
      `OpenAI request translation requires exactly one sceneRequest; received ${sceneRequests.length}. Fan out the RenderRequest before translation.`
    );
    error.code = "OPENAI_SCENE_FAN_OUT_REQUIRED";
    throw error;
  }
  return sceneRequests[0];
}

function buildEnvironmentPrompt(renderRequest) {
  const primaryScene = requireSingleSceneRequest(renderRequest);

  const environmentObjects = (primaryScene.objectIds || [])
    .filter((objectId) => typeof objectId === "string")
    .filter((objectId) => !objectId.toLowerCase().includes("yimma"));

  const prompt = [
    "Create a child-safe educational environment image only.",
    `Scene goal: ${normalizeWhitespace(primaryScene.renderGoal)}`,
    `Scene template: ${normalizeWhitespace(primaryScene.sceneTemplateId)}`,
    environmentObjects.length > 0
      ? `Include only environment objects: ${environmentObjects.join(", ")}.`
      : "Include only room elements and learning objects.",
    "No people, no living beings, and no faces or bodies.",
    "Low-stimulation, clear composition, soft lighting, and provider-neutral educational style.",
    `Constraints: ${(primaryScene.constraints || []).join(", ") || "none"}.`,
  ]
    .filter(Boolean)
    .join(" ");

  return validateEnvironmentPrompt(prompt);
}

function buildReferenceRoleContract(reference) {
  const selectedReferences = Array.isArray(reference?.selectedReferences) ? reference.selectedReferences : [];
  if (selectedReferences.length === 0) {
    return ["Use all uploaded Yimma references only for their canonical identity, pose, or expression purpose."];
  }
  return selectedReferences.map((entry, index) => {
    const instruction = REFERENCE_ROLE_INSTRUCTIONS[entry.role] ||
      `SUPPORTING REFERENCE (${entry.role || "UNSPECIFIED"}). It must not override canonical Yimma identity.`;
    return `IMAGE ${index + 1} (${entry.id || entry.assetId || "reference"}): ${instruction}`;
  });
}

function buildStructuredActionInstruction(primaryScene) {
  const actionSemantic = normalizeWhitespace(primaryScene.actionSemantic || primaryScene.poseSemantic).toLowerCase();
  const demonstration = primaryScene.instructionalDemonstration;
  if (demonstration?.episodeModel === "yimma_led") {
    const owner = demonstration.objectRelationships?.hairbrush?.owner;
    const target = demonstration.objectRelationships?.hairbrush?.target;
    return `Structured YIMMA-led action (${actionSemantic}): Yimma performs this action as the sole demonstrator.${owner === "yimma" ? " Yimma owns and holds the hairbrush." : ""}${target === "yimma_head" ? " The hairbrush visibly targets Yimma's head." : ""}${demonstration.teachingMotion === "TOP_TO_DOWN" ? " Show one gentle top-to-down conceptual brushing motion." : ""}`;
  }
  if (actionSemantic === "point_right") {
    return "Structured action instruction (point_right): Yimma points clearly to the right and toward the intended object while preserving the exact canonical Yimma identity from IMAGE 1.";
  }
  if (actionSemantic === "brush_hair") {
    const demonstration = primaryScene.instructionalDemonstration;
    if (demonstration?.demonstrationTarget === "helper_hair" && demonstration.demonstrationRegion) {
      return `Structured action instruction (brush_hair): the helper demonstrator uses the hairbrush on their own ${demonstration.demonstrationRegion.replace(/_/g, "-")} hair while Yimma coaches without holding the brush. Preserve both canonical identities.`;
    }
    return "Structured action instruction (brush_hair): preserve the structured instructor and demonstrator roles without assigning the self-care action to Yimma.";
  }
  if (actionSemantic) {
    return `Structured action instruction (${actionSemantic}): Yimma performs only this structured action while preserving the exact canonical Yimma identity from IMAGE 1.`;
  }
  return "No structured Yimma action semantic is available; preserve the exact canonical Yimma identity from IMAGE 1.";
}

function buildInstructionalDemonstrationContract(primaryScene) {
  const demonstration = primaryScene.instructionalDemonstration;
  if (!demonstration) return [];
  if (demonstration.episodeModel === "yimma_led") {
    return [
      `Instructional role implementation: ${normalizeWhitespace(demonstration.implementationVersion)}; beat ${normalizeWhitespace(demonstration.beatId)}.`,
      "Yimma is the only teaching character, instructor, demonstrator, and narrator.",
      `Action owner: Yimma. Instructional target: ${normalizeWhitespace(demonstration.demonstrationTarget)}.`,
      `Narrator: Yimma. Authoritative line: ${normalizeWhitespace(demonstration.narration?.text)} Source: ${normalizeWhitespace(demonstration.narration?.source)} version ${normalizeWhitespace(demonstration.narration?.version)}.`,
      "Do not add a child, learner avatar, helper, human, second character, extra mascot, mannequin, or practice head.",
      "Preserve canonical Yimma identity. Yimma owns and holds the brush only when specified by the structured relationship.",
      "Keep the child-friendly bathroom setting and do not embed text, dialogue, labels, or captions in the artwork.",
    ];
  }
  const lines = [
    `Instructional role implementation: ${normalizeWhitespace(demonstration.implementationVersion)}.`,
    "Yimma is the instructor and coach. The existing learner visual identity is the helper demonstrator.",
    `Action owner: ${normalizeWhitespace(demonstration.actionOwner)}. Instructional target: ${normalizeWhitespace(demonstration.demonstrationTarget)}.`,
    `Narrator: Yimma. Instructor line: ${normalizeWhitespace(demonstration.narration?.text)} Source: ${normalizeWhitespace(demonstration.narration?.source)}.`,
    "Do not introduce a mannequin, practice head, hair-practice model, third character, or another person.",
    "Do not put hair on Yimma.",
    "Do not put the hairbrush in Yimma's hand and do not show Yimma brushing Yimma or the helper.",
  ];
  if (demonstration.demonstrationTarget === "helper_hair") {
    const region = normalizeWhitespace(demonstration.demonstrationRegion).replace(/_/g, "-").toUpperCase();
    lines.push(
      `Demonstration region: ${region} hair.`,
      "The helper owns, holds, and uses the hairbrush to brush their own hair while following Yimma's instruction.",
      `Show anatomically plausible brush-to-hair contact on the helper's ${region} hair section.`,
      "Yimma watches, points, or gestures supportively and does not perform the self-care action."
    );
  } else if (demonstration.demonstrationTarget === "hairbrush") {
    lines.push("Yimma points to the hairbrush; the helper finds or looks toward it. No actor holds it and no brushing occurs.");
  } else if (demonstration.demonstrationTarget === "mirror") {
    lines.push("Yimma directs attention to the mirror while the helper checks their own hair. No actor holds the brush and no brushing occurs.");
  }
  return lines;
}

function buildTextualExpressionInstruction(primaryScene) {
  const expressionSemantic = normalizeWhitespace(primaryScene.expressionSemantic || "calm").toLowerCase();
  if (expressionSemantic === "encouraging") {
    return "Text-only expression instruction (encouraging): Yimma has a warm, encouraging expression while preserving the exact canonical identity. Expression may change facial affect only, never anatomy, proportions, gills, color, or character design.";
  }
  return `Text-only expression instruction (${expressionSemantic}): show this facial affect while preserving the exact canonical Yimma identity. Expression may change facial affect only, never anatomy, proportions, gills, color, or character design.`;
}

function buildSceneRoleContract(primaryScene) {
  const purpose = normalizeWhitespace(primaryScene.teachingIntent?.purpose || primaryScene.renderGoal);
  const purposeLower = purpose.toLowerCase();
  const actionSemantic = normalizeWhitespace(primaryScene.actionSemantic || primaryScene.poseSemantic || "support");
  const expressionSemantic = normalizeWhitespace(primaryScene.expressionSemantic || "calm");
  const attentionTarget = normalizeWhitespace(primaryScene.direction?.attention?.target || "the teaching target");
  const upstreamYimmaAction = normalizeWhitespace(primaryScene.teachingIntent?.yimmaAction);
  const learnerActions = (primaryScene.teachingIntent?.learnerActions || []).map(normalizeWhitespace).filter(Boolean);
  let yimmaRole;
  let learnerRole;
  let visualPriority;
  const demonstration = primaryScene.instructionalDemonstration;

  if (demonstration?.episodeModel === "yimma_led") {
    return [
      `Teaching purpose: ${purpose}.`,
      `Episode beat: ${normalizeWhitespace(demonstration.beatId)}.`,
      `Resolved Yimma action semantic: ${actionSemantic}.`,
      `Resolved Yimma expression semantic: ${expressionSemantic}.`,
      "Participants: exactly one Yimma. Yimma teaches and demonstrates; no learner/helper is on screen.",
      `Visual priority: ${normalizeWhitespace(demonstration.compositionTarget)} and Yimma's action must be immediately readable.`,
    ];
  }

  if (demonstration?.demonstrationTarget === "helper_hair") {
    const region = normalizeWhitespace(demonstration.demonstrationRegion).replace(/_/g, "-");
    yimmaRole = "Yimma is the instructor/coach, watches the helper, and points or gestures supportively. Yimma does not hold or use the hairbrush.";
    learnerRole = `The helper demonstrator, using the existing learner canonical identity, holds and uses the hairbrush to brush their own ${region} hair.`;
    visualPriority = `Show the helper's brush first, the helper's ${region} hair second, unmistakable brush-to-hair contact and motion third, and Yimma coaching fourth.`;
  } else if (purposeLower.includes("check mirror")) {
    yimmaRole = "Yimma points toward and directs attention to the mirror and the learner's finished hair. Yimma does not hold a hairbrush and does not demonstrate brushing again.";
    learnerRole = "The learner looks at and checks their finished hair in the mirror. The learner's hands are empty and at rest. The learner does not hold a hairbrush and is not brushing.";
    visualPriority = "The mirror and visible finished result are the primary instructional focus. Omit the hairbrush. Show no brushing motion by any actor.";
  } else if (purposeLower.includes("find") || purposeLower.includes("identify")) {
    yimmaRole = "Yimma clearly points toward the hairbrush so the learner can find it. Yimma does not brush hair in this scene.";
    learnerRole = "The learner looks toward or identifies the hairbrush. The learner's hands remain empty; the learner does not hold the brush or demonstrate brushing.";
    visualPriority = "Make the hairbrush clearly discoverable and Yimma's pointing gesture visually unmistakable.";
  } else if (purposeLower.includes("brush front")) {
    yimmaRole = "Yimma coaches and gestures toward the front hair region without holding the hairbrush.";
    learnerRole = "The helper demonstrator holds the hairbrush and brushes their own front hair.";
    visualPriority = "Make the front-of-hair brushing path distinct and easy to understand.";
  } else if (purposeLower.includes("brush left")) {
    yimmaRole = "Yimma coaches and gestures toward the left hair region without holding the hairbrush.";
    learnerRole = "The helper demonstrator holds the hairbrush and brushes their own left-side hair.";
    visualPriority = "Make the left-side brushing path distinct and easy to understand.";
  } else if (purposeLower.includes("brush right")) {
    yimmaRole = "Yimma coaches and gestures toward the right hair region without holding the hairbrush.";
    learnerRole = "The helper demonstrator holds the hairbrush and brushes their own right-side hair.";
    visualPriority = "Make the right-side brushing path distinct and easy to understand.";
  } else if (actionSemantic === "point_right") {
    yimmaRole = `Yimma visibly points and directs attention toward ${attentionTarget}.`;
    learnerRole = learnerActions.length > 0 ? `The learner role is: ${learnerActions.join(" ")}` : "The learner observes the target Yimma indicates.";
    visualPriority = `Make Yimma's pointing action and ${attentionTarget} visually clear.`;
  } else if (actionSemantic === "brush_hair") {
    yimmaRole = "Yimma coaches the self-care action without holding or using the hairbrush.";
    learnerRole = "The helper demonstrator holds the hairbrush and performs the brushing motion on their own hair.";
    visualPriority = "Make Yimma's modeled brushing action visually clear without relying on text labels.";
  } else {
    yimmaRole = upstreamYimmaAction ? `Yimma visibly performs this teaching action: ${upstreamYimmaAction}.` : "Yimma visibly leads the teaching action described by the scene purpose.";
    learnerRole = learnerActions.length > 0 ? `The learner role is: ${learnerActions.join(" ")}` : "The learner observes and responds to Yimma's teaching action.";
    visualPriority = `Keep ${attentionTarget} as the clearest instructional focus.`;
  }

  return [
    `Teaching purpose: ${purpose}.`,
    `Resolved Yimma action semantic: ${actionSemantic}.`,
    `Resolved Yimma expression semantic: ${expressionSemantic}. Show Yimma with an ${expressionSemantic} expression.`,
    `Yimma role: ${yimmaRole}`,
    `Learner role: ${learnerRole}`,
    `Visual priority: ${visualPriority}`,
  ];
}

function buildDirectionInstructions(primaryScene) {
  const direction = primaryScene.direction;
  if (!direction) {
    const constraints = (primaryScene.constraints || []).map(normalizeWhitespace).filter(Boolean);
    return constraints.length > 0 ? [`Legacy scene constraints: ${constraints.join(", ")}.`] : [];
  }
  const camera = direction.camera || {};
  const composition = direction.composition || {};
  const attention = direction.attention || {};
  const pacing = direction.pacing || {};
  const sensory = direction.sensorySafety || {};
  return [
    `Camera: ${normalizeWhitespace(camera.angle || "eye_level")} angle, ${normalizeWhitespace(camera.shotSize || camera.framing || "medium")} shot, ${normalizeWhitespace(camera.movement || "static")} movement, ${normalizeWhitespace(camera.focusDistance || "moderate")} focus distance.`,
    `Composition: primary focus ${normalizeWhitespace(composition.primaryFocus || attention.target || "teaching action")}; secondary focus ${(composition.secondaryFocus || []).join(", ") || "none"}; Yimma placement ${normalizeWhitespace(composition.yimmaPlacement || "supporting focus")}; background complexity ${normalizeWhitespace(composition.backgroundComplexity || "low")}.`,
    `Attention: guide attention to ${normalizeWhitespace(attention.target || composition.primaryFocus || "the teaching action")} using ${(attention.methods || []).join(", ") || "clear placement"}; motion priority ${normalizeWhitespace(attention.motionPriority || "primary")}.`,
    `Pacing and sensory safety: ${normalizeWhitespace(pacing.tempo || "slow")} tempo, ${normalizeWhitespace(pacing.motionIntensity || sensory.motionDensity || "low")} motion, ${normalizeWhitespace(sensory.contrastLevel || "low")} contrast, ${normalizeWhitespace(sensory.cameraMotionLimit || "static_or_gentle_only")} camera motion, and no more than ${Number(sensory.simultaneousStimuliLimit || 3)} simultaneous stimuli.`,
  ];
}

function buildSceneImagePrompt(renderRequest, options = {}) {
  const primaryScene = requireSingleSceneRequest(renderRequest);
  const learningObjects = (primaryScene.objectIds || []).filter((objectId) => typeof objectId === "string" && objectId.toLowerCase() !== "yimma");
  const sensorySafety = (renderRequest.qualityRequirements?.sensorySafety || []).map(normalizeWhitespace).filter(Boolean);
  const educationalFidelity = (renderRequest.qualityRequirements?.educationalFidelity || []).map(normalizeWhitespace).filter(Boolean);
  const learnerIdentity = primaryScene.learnerOnScreenRequired === false ? null : (renderRequest.learnerVisualIdentity || primaryScene.learnerVisualIdentity);
  const learningObjectsText = learningObjects.length > 0 ? `Learning objects available in the scene: ${learningObjects.join(", ")}.` : null;

  return [
    "Create one calm, child-friendly educational teaching scene for the requested lesson skill.",
    ...buildReferenceRoleContract(options.reference),
    ...OPENAI_SCENE_IDENTITY_LINES,
    buildStructuredActionInstruction(primaryScene),
    buildTextualExpressionInstruction(primaryScene),
    ...buildInstructionalDemonstrationContract(primaryScene),
    ...buildSceneRoleContract(primaryScene),
    learningObjectsText,
    learnerIdentity
      ? `LEARNER CANONICAL CONTINUITY ${learnerIdentity.learnerContinuityId}: the learner reference ${learnerIdentity.canonicalLearnerAssetId} defines the learner's visual identity for the entire lesson. Preserve the same face, hair, presentation, apparent age, skin tone, clothing, and body proportions across every scene. Appearance fingerprint ${learnerIdentity.appearanceFingerprint}; clothing continuity ${learnerIdentity.clothingContinuityId}. Use scene instructions only to change pose or action, never identity. Do not infer appearance from name, diagnosis, ethnicity, communication, sensory, or clinical data.`
      : primaryScene.learnerOnScreenRequired === false
        ? "Do not depict a learner, child, helper, human, or second character in this scene."
        : "Depict the same generic learner consistently across the lesson. Do not infer appearance from clinical or profile data.",
    "Yimma must be visible, recognizable, and actively fulfill the stated Yimma role.",
    "Use a calm bathroom or bedroom mirror setting with a simple sensory-safe background.",
    ...buildDirectionInstructions(primaryScene),
    "Avoid posters, flashcards, labels, signs, isolated object layouts, embedded text, and extra mascots or extra characters.",
    "Do not create only a hairbrush. Do not create a poster. Do not create a training card.",
    "Visual style: warm, calm, uncluttered, autism-friendly, soft lighting, simple background, no busy patterns, no scary expression.",
    sensorySafety.length > 0 ? `Sensory safety requirements: ${sensorySafety.join(", ")}.` : "Sensory safety requirements: low stimulation, calm pacing, clear composition.",
    educationalFidelity.length > 0 ? `Educational fidelity: ${educationalFidelity.join(", ")}.` : null,
  ].filter(Boolean).join(" ");
}

function translateOpenAiImageRequest(providerExecutionPlan, renderRequest) {
  void providerExecutionPlan;
  const prompt = buildEnvironmentPrompt(renderRequest);

  return {
    model: "gpt-image-1",
    prompt,
    size: "1024x1024",
    quality: "high",
    output_format: "png",
    n: 1,
  };
}

function translateOpenAiSceneImageRequest(providerExecutionPlan, renderRequest, options = {}) {
  void providerExecutionPlan;
  const reference = options.reference;
  if (!reference || !Array.isArray(reference.selectedReferences) || reference.selectedReferences.length === 0) {
    const error = new Error("[openaiAdapter] Missing canonical Yimma reference image");
    error.code = "OPENAI_MASCOT_REFERENCE_MISSING";
    throw error;
  }

  return {
    model: "gpt-image-1",
    prompt: buildSceneImagePrompt(renderRequest, { reference }),
    size: "1024x1024",
    quality: "high",
    output_format: "png",
    n: 1,
    input_fidelity: "high",
    referenceImages: reference.selectedReferences.map((entry) => ({
      id: entry.id,
      path: entry.absolutePath,
      role: entry.role,
    })),
    referenceImageType: reference.referenceImageType,
    primaryReferencePath: reference.primaryReferenceAbsolutePath,
    primaryReferenceId: reference.primaryReferenceId,
  };
}

module.exports = {
  FORBIDDEN_PROMPT_TERMS,
  OPENAI_SCENE_IDENTITY_LINES,
  REFERENCE_ROLE_INSTRUCTIONS,
  requireSingleSceneRequest,
  validateEnvironmentPrompt,
  buildEnvironmentPrompt,
  buildReferenceRoleContract,
  buildStructuredActionInstruction,
  buildTextualExpressionInstruction,
  buildInstructionalDemonstrationContract,
  buildSceneRoleContract,
  buildDirectionInstructions,
  buildSceneImagePrompt,
  translateOpenAiImageRequest,
  translateOpenAiSceneImageRequest,
};
