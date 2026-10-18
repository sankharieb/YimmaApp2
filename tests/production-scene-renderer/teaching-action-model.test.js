"use strict";

const { validateTeachingAction } = require("../../lib/production-scene-renderer");
const {
  clone,
  buildBrushHairScene3TeachingAction,
  buildBrushHairScene4TeachingAction,
} = require("./fixtures");
const { assertValid, assertInvalid } = require("./testAssertions");

function runTeachingActionTests() {
  assertValid(validateTeachingAction(buildBrushHairScene3TeachingAction()), "valid Brush Hair Scene 3 action");
  assertValid(validateTeachingAction(buildBrushHairScene4TeachingAction()), "valid Brush Hair Scene 4 action");

  const noHold = clone(buildBrushHairScene3TeachingAction());
  noHold.relationships = noHold.relationships.filter((relationship) => relationship.contactType !== "HOLDS");
  assertInvalid(validateTeachingAction(noHold), "BRUSH_HAIR_HOLD_REQUIRED", "missing hand hold relationship");

  const noContact = clone(buildBrushHairScene3TeachingAction());
  noContact.relationships = noContact.relationships.filter((relationship) => relationship.contactType !== "BRISTLES_CONTACT");
  assertInvalid(validateTeachingAction(noContact), "BRUSH_HAIR_CONTACT_REQUIRED", "missing hair contact");

  const wrongTarget = clone(buildBrushHairScene3TeachingAction());
  const contact = wrongTarget.relationships.find((relationship) => relationship.contactType === "BRISTLES_CONTACT");
  contact.targetId = "hairbrush";
  assertInvalid(validateTeachingAction(wrongTarget), "BRUSH_HAIR_CONTACT_REQUIRED", "wrong contact target");

  const noDownwardMotion = clone(buildBrushHairScene4TeachingAction());
  noDownwardMotion.relationships.find((relationship) => relationship.contactType === "BRISTLES_CONTACT").motionVector = null;
  assertInvalid(validateTeachingAction(noDownwardMotion), "BRUSH_HAIR_DOWNWARD_MOTION_REQUIRED", "missing downward motion");

  const hiddenContact = clone(buildBrushHairScene4TeachingAction());
  hiddenContact.relationships.find((relationship) => relationship.contactType === "BRISTLES_CONTACT").visibilityRequirement = "INFERRED_ALLOWED";
  assertInvalid(validateTeachingAction(hiddenContact), "BRUSH_HAIR_CONTACT_REQUIRED", "required relationship not visible");
}

module.exports = { runTeachingActionTests };
