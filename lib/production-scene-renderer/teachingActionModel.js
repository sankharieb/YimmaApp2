"use strict";

const {
  ACTION_PHASES,
  PARTICIPANT_TYPES,
  EFFECTORS,
  CONTACT_TYPES,
  VISIBILITY_REQUIREMENTS,
} = require("./types");
const {
  createCollector,
  isPlainObject,
  requireArray,
  requireBoolean,
  requireEnum,
  requireObject,
  requireString,
  requireStringArray,
} = require("./validationUtils");

function validateActionState(state, path, collector) {
  if (!requireObject(collector, state, path)) return;
  for (const field of ["actorPose", "effectorState", "objectPosition", "objectOrientation", "targetState"]) {
    collector.require(
      state[field] === null || typeof state[field] === "string" || isPlainObject(state[field]),
      `${path}.${field}`,
      "INVALID_ACTION_STATE_FIELD",
      `${path}.${field} must be null, a string, or an object`
    );
  }
  requireBoolean(collector, state.contactEstablished, `${path}.contactEstablished`);
  requireBoolean(collector, state.motionComplete, `${path}.motionComplete`);
}

function validateMotionVector(value, path, collector) {
  if (value === null) return;
  if (!requireObject(collector, value, path)) return;
  for (const axis of ["x", "y"]) {
    collector.require(
      typeof value[axis] === "number" && Number.isFinite(value[axis]) && value[axis] >= -1 && value[axis] <= 1,
      `${path}.${axis}`,
      "INVALID_MOTION_VECTOR",
      `${path}.${axis} must be within -1..1`
    );
  }
}

function hasRelationship(action, predicate) {
  return Array.isArray(action.relationships) && action.relationships.some(predicate);
}

function validateBrushHairRules(action, collector) {
  if (action.actionSemantic !== "brush_hair") return;
  const hold = hasRelationship(
    action,
    (relationship) =>
      relationship.contactType === "HOLDS" &&
      relationship.contactRequired === true &&
      relationship.actorId === "learner" &&
      relationship.objectId === "hairbrush"
  );
  collector.require(hold, "action.relationships", "BRUSH_HAIR_HOLD_REQUIRED", "brush_hair requires the learner to hold the hairbrush");

  const hairContact = hasRelationship(
    action,
    (relationship) =>
      relationship.contactType === "BRISTLES_CONTACT" &&
      relationship.contactRequired === true &&
      relationship.objectId === "hairbrush" &&
      relationship.targetId === "learner_hair" &&
      relationship.targetBodyRegion === "hair" &&
      relationship.visibilityRequirement === "CLEAR"
  );
  collector.require(
    hairContact,
    "action.relationships",
    "BRUSH_HAIR_CONTACT_REQUIRED",
    "brush_hair requires clearly visible brush-bristle contact with learner hair"
  );

  if (action.phase === "START") {
    const topContact = hasRelationship(
      action,
      (relationship) =>
        relationship.contactType === "BRISTLES_CONTACT" &&
        relationship.targetId === "learner_hair" &&
        relationship.startPosition === "top_of_hair" &&
        relationship.motionVector === null &&
        relationship.visibilityRequirement === "CLEAR"
    );
    collector.require(
      topContact,
      "action.relationships",
      "BRUSH_HAIR_START_CONTACT_INVALID",
      "brush_hair START requires clear contact at the top of hair with no motion vector"
    );
  }

  if (action.phase === "MOVE") {
    const downwardContact = hasRelationship(
      action,
      (relationship) =>
        relationship.contactType === "BRISTLES_CONTACT" &&
        relationship.targetId === "learner_hair" &&
        relationship.startPosition === "top_of_hair" &&
        relationship.endPosition === "lower_hair" &&
        isPlainObject(relationship.motionVector) &&
        relationship.motionVector.y > 0 &&
        relationship.visibilityRequirement === "CLEAR"
    );
    collector.require(
      downwardContact,
      "action.relationships",
      "BRUSH_HAIR_DOWNWARD_MOTION_REQUIRED",
      "brush_hair MOVE requires clear continuous downward motion from top to lower hair"
    );
  }
}

function validateTeachingAction(action) {
  const collector = createCollector();
  if (!requireObject(collector, action, "action")) return collector.result();
  requireString(collector, action.actionId, "action.actionId");
  requireString(collector, action.actionSemantic, "action.actionSemantic");
  requireEnum(collector, action.phase, ACTION_PHASES, "action.phase");

  const participantIds = new Set();
  if (requireArray(collector, action.participants, "action.participants")) {
    action.participants.forEach((participant, index) => {
      const path = `action.participants[${index}]`;
      if (!requireObject(collector, participant, path)) return;
      requireString(collector, participant.participantId, `${path}.participantId`);
      requireEnum(collector, participant.participantType, PARTICIPANT_TYPES, `${path}.participantType`);
      requireString(collector, participant.semanticRole, `${path}.semanticRole`);
      if (participantIds.has(participant.participantId)) {
        collector.add(`${path}.participantId`, "DUPLICATE_PARTICIPANT_ID", "participant IDs must be unique");
      }
      participantIds.add(participant.participantId);
    });
  }

  if (requireArray(collector, action.relationships, "action.relationships")) {
    action.relationships.forEach((relationship, index) => {
      const path = `action.relationships[${index}]`;
      if (!requireObject(collector, relationship, path)) return;
      for (const field of ["relationshipId", "actorId", "objectId", "targetId", "targetBodyRegion"]) {
        requireString(collector, relationship[field], `${path}.${field}`);
      }
      requireEnum(collector, relationship.effector, EFFECTORS, `${path}.effector`);
      requireEnum(collector, relationship.contactType, CONTACT_TYPES, `${path}.contactType`);
      requireBoolean(collector, relationship.contactRequired, `${path}.contactRequired`);
      requireEnum(
        collector,
        relationship.visibilityRequirement,
        VISIBILITY_REQUIREMENTS,
        `${path}.visibilityRequirement`
      );
      collector.require(
        relationship.startPosition === null || typeof relationship.startPosition === "string",
        `${path}.startPosition`,
        "INVALID_START_POSITION",
        `${path}.startPosition must be null or a string`
      );
      collector.require(
        relationship.endPosition === null || typeof relationship.endPosition === "string",
        `${path}.endPosition`,
        "INVALID_END_POSITION",
        `${path}.endPosition must be null or a string`
      );
      validateMotionVector(relationship.motionVector, `${path}.motionVector`, collector);
      collector.require(
        relationship.orientation === null || typeof relationship.orientation === "string",
        `${path}.orientation`,
        "INVALID_ORIENTATION",
        `${path}.orientation must be null or a string`
      );
      requireString(collector, relationship.occlusionPolicy, `${path}.occlusionPolicy`);
      for (const referencedId of [relationship.actorId, relationship.objectId, relationship.targetId]) {
        collector.require(
          participantIds.has(referencedId),
          path,
          "UNKNOWN_ACTION_PARTICIPANT",
          `${path} references unknown participant ${referencedId}`
        );
      }
    });
  }

  validateActionState(action.startState, "action.startState", collector);
  validateActionState(action.endState, "action.endState", collector);
  requireStringArray(collector, action.visibilityRequirements, "action.visibilityRequirements");
  requireStringArray(collector, action.forbiddenStates, "action.forbiddenStates");
  if (action.successRequirement !== undefined) {
    requireString(collector, action.successRequirement, "action.successRequirement");
  }
  validateBrushHairRules(action, collector);
  return collector.result();
}

function buildBrushHairParticipants() {
  return [
    { participantId: "learner", participantType: "LEARNER", semanticRole: "actor" },
    { participantId: "hairbrush", participantType: "OBJECT", semanticRole: "teaching_object" },
    { participantId: "learner_hair", participantType: "BODY_REGION", semanticRole: "target" },
    { participantId: "yimma", participantType: "YIMMA", semanticRole: "demonstrates_and_encourages" },
  ];
}

function buildBrushHairHoldRelationship() {
  return {
    relationshipId: "learner_holds_hairbrush",
    actorId: "learner",
    effector: "RIGHT_HAND",
    objectId: "hairbrush",
    targetId: "hairbrush",
    contactType: "HOLDS",
    contactRequired: true,
    visibilityRequirement: "CLEAR",
    targetBodyRegion: "right_hand",
    startPosition: null,
    endPosition: null,
    motionVector: null,
    orientation: "bristles_toward_hair",
    occlusionPolicy: "hand_contact_must_remain_visible",
  };
}

function buildBrushHairScene3TeachingAction() {
  return {
    actionId: "brush_hair_scene_3_start",
    actionSemantic: "brush_hair",
    phase: "START",
    participants: buildBrushHairParticipants(),
    relationships: [
      buildBrushHairHoldRelationship(),
      {
        relationshipId: "brush_bristles_contact_top_of_hair",
        actorId: "learner",
        effector: "RIGHT_HAND",
        objectId: "hairbrush",
        targetId: "learner_hair",
        contactType: "BRISTLES_CONTACT",
        contactRequired: true,
        visibilityRequirement: "CLEAR",
        targetBodyRegion: "hair",
        startPosition: "top_of_hair",
        endPosition: null,
        motionVector: null,
        orientation: "bristles_in_contact_with_hair",
        occlusionPolicy: "contact_point_must_be_visible",
      },
    ],
    startState: {
      actorPose: "brush_raised_to_head",
      effectorState: "right_hand_holds_brush",
      objectPosition: "top_of_hair",
      objectOrientation: "bristles_toward_hair",
      targetState: "hair_ready_for_first_stroke",
      contactEstablished: true,
      motionComplete: false,
    },
    endState: {
      actorPose: "brush_at_top_of_hair",
      effectorState: "right_hand_holds_brush",
      objectPosition: "top_of_hair",
      objectOrientation: "bristles_contact_hair",
      targetState: "starting_position_demonstrated",
      contactEstablished: true,
      motionComplete: true,
    },
    visibilityRequirements: ["learner hand visibly holds brush", "bristles visibly touch top of hair"],
    forbiddenStates: ["floating brush", "brush away from hair", "duplicate brush"],
    successRequirement: "brush is visibly held and bristles touch the top of the learner's hair",
  };
}

function buildBrushHairScene4TeachingAction() {
  return {
    actionId: "brush_hair_scene_4_downward_stroke",
    actionSemantic: "brush_hair",
    phase: "MOVE",
    participants: buildBrushHairParticipants(),
    relationships: [
      buildBrushHairHoldRelationship(),
      {
        relationshipId: "brush_bristles_move_down_hair",
        actorId: "learner",
        effector: "RIGHT_HAND",
        objectId: "hairbrush",
        targetId: "learner_hair",
        contactType: "BRISTLES_CONTACT",
        contactRequired: true,
        visibilityRequirement: "CLEAR",
        targetBodyRegion: "hair",
        startPosition: "top_of_hair",
        endPosition: "lower_hair",
        motionVector: { x: 0, y: 1 },
        orientation: "bristles_maintain_contact",
        occlusionPolicy: "brush_path_and_contact_must_be_visible",
      },
    ],
    startState: {
      actorPose: "brush_at_top_of_hair",
      effectorState: "right_hand_holds_brush",
      objectPosition: "top_of_hair",
      objectOrientation: "bristles_contact_hair",
      targetState: "stroke_ready",
      contactEstablished: true,
      motionComplete: false,
    },
    endState: {
      actorPose: "brush_lowered_along_hair",
      effectorState: "right_hand_holds_brush",
      objectPosition: "lower_hair",
      objectOrientation: "bristles_maintain_contact",
      targetState: "downward_stroke_complete",
      contactEstablished: true,
      motionComplete: true,
    },
    visibilityRequirements: ["continuous downward brush path is visible", "bristles remain in contact with hair"],
    forbiddenStates: ["floating brush", "upward motion", "lost hair contact", "duplicate brush"],
    successRequirement: "one continuous downward brushing action is visually understandable",
  };
}

module.exports = {
  validateTeachingAction,
  buildBrushHairScene3TeachingAction,
  buildBrushHairScene4TeachingAction,
};
