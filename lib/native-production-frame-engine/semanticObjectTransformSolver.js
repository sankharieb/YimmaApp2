"use strict";

const SOLVER_VERSION = "1.0.0";

function pointFromNormalized(point, dimensions) { return { x: point.x * dimensions.width, y: point.y * dimensions.height }; }
function subtract(a, b) { return { x: a.x - b.x, y: a.y - b.y }; }
function length(vector) { return Math.hypot(vector.x, vector.y); }
function distance(a, b) { return length(subtract(a, b)); }
function degrees(value) { return value * 180 / Math.PI; }
function radians(value) { return value * Math.PI / 180; }
function rotatePoint(point, angleDegrees) {
  const angle = radians(angleDegrees);
  return { x: Math.cos(angle) * point.x - Math.sin(angle) * point.y, y: Math.sin(angle) * point.x + Math.cos(angle) * point.y };
}

function transformedSourcePoint(metadata, normalizedPosition, transform) {
  const source = pointFromNormalized(normalizedPosition, metadata.sourceDimensions);
  const bounds = metadata.alphaBoundsPx;
  const scale = transform.resizeHeight / bounds.height;
  const local = { x: (source.x - bounds.left) * scale, y: (source.y - bounds.top) * scale };
  if (!transform.rotateDegrees) return { x: transform.left + local.x, y: transform.top + local.y };
  const width = bounds.width * scale;
  const height = bounds.height * scale;
  const corners = [{ x: 0, y: 0 }, { x: width, y: 0 }, { x: 0, y: height }, { x: width, y: height }].map((point) => rotatePoint(point, transform.rotateDegrees));
  const minX = Math.min(...corners.map((point) => point.x));
  const minY = Math.min(...corners.map((point) => point.y));
  const rotated = rotatePoint(local, transform.rotateDegrees);
  return { x: transform.left + rotated.x - minX, y: transform.top + rotated.y - minY };
}

function solveSemanticObjectTransform(input) {
  const blockers = [];
  const actorGrip = transformedSourcePoint(input.actorMetadata, input.actorGripAnchor.normalizedPosition, input.actorTransform);
  const actorContact = transformedSourcePoint(input.actorMetadata, input.actorContactRegion.preferredContactPoint, input.actorTransform);
  const objectGripSource = pointFromNormalized(input.objectGripAnchor.normalizedPosition, input.objectMetadata.sourceDimensions);
  const objectContactSource = pointFromNormalized(input.objectContactAnchor.normalizedPosition, input.objectMetadata.sourceDimensions);
  const actorVector = subtract(actorContact, actorGrip);
  const objectVector = subtract(objectContactSource, objectGripSource);
  const objectDistance = length(objectVector);
  const actorDistance = length(actorVector);
  if (objectDistance === 0 || actorDistance === 0) blockers.push("CONTACT_CONSTRAINT_UNSATISFIABLE");
  const requestedScale = objectDistance === 0 ? 0 : actorDistance / objectDistance;
  const policy = input.allowedTransformPolicy || {};
  if (policy.uniformScale === false || policy.rotation === false || policy.translation === false) blockers.push("CONTACT_CONSTRAINT_UNSATISFIABLE");
  if (requestedScale < (policy.minScale ?? 0.05) || requestedScale > (policy.maxScale ?? 1)) blockers.push("CONTACT_CONSTRAINT_UNSATISFIABLE");
  const angle = degrees(Math.atan2(actorVector.y, actorVector.x) - Math.atan2(objectVector.y, objectVector.x));
  if (Math.abs(angle) > (policy.maxAbsRotationDegrees ?? 180)) blockers.push("CONTACT_CONSTRAINT_UNSATISFIABLE");
  if (blockers.length) return { solverVersion: SOLVER_VERSION, status: "BLOCKED", blockerCodes: [...new Set(blockers)] };

  const bounds = input.objectMetadata.alphaBoundsPx;
  const resizeHeight = Math.max(1, Math.round(bounds.height * requestedScale));
  const actualScale = resizeHeight / bounds.height;
  const width = bounds.width * actualScale;
  const height = bounds.height * actualScale;
  const sourceGripLocal = { x: (objectGripSource.x - bounds.left) * actualScale, y: (objectGripSource.y - bounds.top) * actualScale };
  const corners = [{ x: 0, y: 0 }, { x: width, y: 0 }, { x: 0, y: height }, { x: width, y: height }].map((point) => rotatePoint(point, angle));
  const minX = Math.min(...corners.map((point) => point.x));
  const minY = Math.min(...corners.map((point) => point.y));
  const rotatedGrip = rotatePoint(sourceGripLocal, angle);
  const left = Math.round(actorGrip.x - (rotatedGrip.x - minX));
  const top = Math.round(actorGrip.y - (rotatedGrip.y - minY));
  const transform = { trim: true, resizeHeight, rotateDegrees: Number(angle.toFixed(6)), left, top, uniformScaleOnly: true };
  const transformedGripAnchor = transformedSourcePoint(input.objectMetadata, input.objectGripAnchor.normalizedPosition, transform);
  const transformedContactAnchor = transformedSourcePoint(input.objectMetadata, input.objectContactAnchor.normalizedPosition, transform);
  const gripResidualPx = distance(transformedGripAnchor, actorGrip);
  const contactResidualPx = distance(transformedContactAnchor, actorContact);
  const attachmentConstraintSatisfied = gripResidualPx <= input.attachmentConstraint.tolerancePx;
  const contactConstraintSatisfied = contactResidualPx <= input.contactConstraint.tolerancePx;
  const constraintsSatisfied = attachmentConstraintSatisfied && contactConstraintSatisfied;
  return {
    solverVersion: SOLVER_VERSION,
    status: constraintsSatisfied ? "READY" : "BLOCKED",
    blockerCodes: constraintsSatisfied ? [] : ["CONTACT_CONSTRAINT_UNSATISFIABLE"],
    transform,
    scale: actualScale,
    requestedScale,
    rotationDegrees: transform.rotateDegrees,
    translation: { x: left, y: top },
    actorGripAnchor: actorGrip,
    targetContactPoint: actorContact,
    transformedGripAnchor,
    transformedContactAnchor,
    gripResidualPx,
    contactResidualPx,
    attachmentConstraintSatisfied,
    contactConstraintSatisfied,
    constraintsSatisfied,
    distortion: { uniformScale: true, nonUniformScaleApplied: false },
  };
}

module.exports = { SOLVER_VERSION, pointFromNormalized, transformedSourcePoint, solveSemanticObjectTransform };
