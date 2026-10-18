"use strict";

function resolveReferenceEntry(entries, sceneIndex) {
  if (!Array.isArray(entries) || entries.length === 0) {
    return null;
  }
  return entries[sceneIndex] || entries[entries.length - 1] || null;
}

function buildYimmaCharacter(context, sceneIndex, sceneSpec) {
  const posePlan = resolveReferenceEntry(context.characterPerformance.posePlan, sceneIndex);
  const gesturePlan = resolveReferenceEntry(context.characterPerformance.gesturePlan, sceneIndex);
  const expressionPlan = resolveReferenceEntry(context.characterPerformance.expressionPlan, sceneIndex);
  const gazePlan = resolveReferenceEntry(context.characterPerformance.gazePlan, sceneIndex);

  return {
    characterId: "yimma",
    assetVersion: context.characterVersion.characterBibleVersion,
    renderProfile: "canonical_yimma_instructional_v1",
    requiredExpression: expressionPlan?.expressionId || "encouraging_smile",
    requiredGesture: gesturePlan?.gestureId || (sceneSpec.stageId === "identify_brush" ? "point_right" : "open_hands"),
    requiredPose: posePlan?.poseId || "pointing_support",
    gazeTarget: gazePlan?.gazeTarget || sceneSpec.attentionTarget,
    identityLockRequired: true,
  };
}

function buildChildCharacter(sceneSpec) {
  return {
    characterId: "learner",
    representation: "neutral_child_reference",
    role: "participant",
    requiredActionReadability: sceneSpec.stageId === "child_practice" ? "high" : "medium",
  };
}

function buildActionByStage(sceneSpec) {
  const actionMap = {
    welcome_predictability: {
      teachingAction: {
        actionType: "introduce_routine",
        description: "Yimma welcomes the child, stands near the mirror, and shows the lesson will be calm and predictable.",
        modeledSteps: ["notice mirror", "notice brush nearby", "prepare body for lesson"],
      },
      learnerAction: {
        actionType: "orient_to_lesson",
        description: "Child looks toward Yimma and the mirror area.",
      },
      characterBlocking: {
        yimmaPosition: "left_of_mirror",
        childPosition: "right_of_yimma",
        objectPositions: ["hairbrush_on_counter"],
      },
      spokenIntent: "We are going to brush hair slowly and gently.",
      soundIntent: "Soft room tone only, no sharp or surprising sounds.",
      attentionTarget: "mirror_and_yimma",
    },
    identify_brush: {
      teachingAction: {
        actionType: "identify_object",
        description: "Yimma points to the hairbrush so the child can find the correct object.",
        modeledSteps: ["scan counter", "look at brush", "point to brush"],
      },
      learnerAction: {
        actionType: "find_object",
        description: "Child looks toward or points to the hairbrush.",
      },
      characterBlocking: {
        yimmaPosition: "left_supporting_focus",
        childPosition: "near_sink",
        objectPositions: ["hairbrush_visible_on_counter"],
      },
      spokenIntent: "This is the brush we need.",
      soundIntent: "Quiet environment that supports visual searching.",
      attentionTarget: "hairbrush",
    },
    demonstrate_starting_position: {
      teachingAction: {
        actionType: "demonstrate_start_position",
        description: "Yimma shows that the hairbrush starts at the top of the hair.",
        modeledSteps: ["hold brush", "move brush to top of hair", "pause to show correct placement"],
      },
      learnerAction: {
        actionType: "watch_position",
        description: "Child watches where the brush touches the hair.",
      },
      characterBlocking: {
        yimmaPosition: "beside_child_hairline",
        childPosition: "facing_mirror",
        objectPositions: ["hairbrush_at_top_of_hair"],
      },
      spokenIntent: "The brush starts at the top of the hair.",
      soundIntent: "Minimal audio so the placement moment stays clear.",
      attentionTarget: "top_of_hair",
    },
    demonstrate_brushing_motion: {
      teachingAction: {
        actionType: "model_downward_brush",
        description: "Yimma brushes down slowly from the top of the hair to the ends.",
        modeledSteps: ["start at top", "brush moves down", "finish at bottom"],
        motionCue: "brush moves down slowly",
      },
      learnerAction: {
        actionType: "watch_motion",
        description: "Child watches the downward brushing motion.",
      },
      characterBlocking: {
        yimmaPosition: "beside_child_with_clear_action_path",
        childPosition: "stable_near_mirror",
        objectPositions: ["brush_motion_from_top_to_bottom"],
      },
      spokenIntent: "Brush goes down slowly.",
      soundIntent: "Gentle movement emphasis without effects or excitement spikes.",
      attentionTarget: "downward_brush_motion",
    },
    child_practice: {
      teachingAction: {
        actionType: "guided_practice",
        description: "Yimma invites the child to try one slow downward brush stroke with support.",
        modeledSteps: ["child holds brush", "child starts near top", "child brushes down"],
      },
      learnerAction: {
        actionType: "practice_brush_down",
        description: "Child practices one or more downward brush strokes with calm support.",
      },
      characterBlocking: {
        yimmaPosition: "slightly_behind_supporting_child",
        childPosition: "primary_action_focus",
        objectPositions: ["brush_in_child_hand", "mirror_secondary"],
      },
      spokenIntent: "Now you can try brushing down slowly.",
      soundIntent: "Supportive silence with space for processing.",
      attentionTarget: "child_brushing_action",
    },
    reinforcement_review: {
      teachingAction: {
        actionType: "review_and_reinforce",
        description: "Yimma checks the mirror with the child, names the success, and celebrates calmly.",
        modeledSteps: ["look in mirror", "notice neat hair", "celebrate self-care"],
      },
      learnerAction: {
        actionType: "review_completion",
        description: "Child looks toward the mirror and participates in calm completion.",
      },
      characterBlocking: {
        yimmaPosition: "near_child_facing_mirror",
        childPosition: "facing_mirror_with_brush_lowered",
        objectPositions: ["mirror_reflection_focus"],
      },
      spokenIntent: "You brushed your hair. Great job.",
      soundIntent: "Calm praise only, no high-energy celebration.",
      attentionTarget: "mirror_and_success",
    },
  };

  return actionMap[sceneSpec.stageId];
}

function buildSceneTeachingData(context, sceneSpec, sceneIndex) {
  const direction = resolveReferenceEntry(context.directionBlueprint.sceneDirections, sceneIndex);
  const cameraPlan = resolveReferenceEntry(context.directionBlueprint.cameraPlans, sceneIndex);
  const compositionPlan = resolveReferenceEntry(context.directionBlueprint.compositionPlans, sceneIndex);
  const action = buildActionByStage(sceneSpec);

  return {
    characters: [buildYimmaCharacter(context, sceneIndex, sceneSpec), buildChildCharacter(sceneSpec)],
    characterBlocking: action.characterBlocking,
    teachingAction: action.teachingAction,
    learnerAction: action.learnerAction,
    cameraPlan: {
      framing: cameraPlan?.framing || "medium",
      shotSize: cameraPlan?.shotSize || "medium",
      cameraAngle: cameraPlan?.cameraAngle || "eye_level",
      movement: cameraPlan?.movement || "static",
      focusDistance: cameraPlan?.focusDistance || "near",
      educationalIntent: direction?.cinematicIntent || "Keep the teaching action readable and calm.",
    },
    composition: {
      primaryFocus: action.attentionTarget,
      visualHierarchy: compositionPlan?.visualHierarchy || [action.attentionTarget, "yimma", "child"],
      yimmaPlacement: compositionPlan?.yimmaPlacement || "left_supporting_focus",
      negativeSpace: compositionPlan?.negativeSpace || "reserve_space_for_clear_action",
      avoid: ["flat_layouts", "floating_labels", "separated_object_panels"],
    },
    spokenIntent: action.spokenIntent,
    soundIntent: action.soundIntent,
    attentionTarget: action.attentionTarget,
  };
}

module.exports = {
  buildSceneTeachingData,
};
