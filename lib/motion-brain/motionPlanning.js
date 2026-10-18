"use strict";

const { SPEED_POLICY, SENSORY_LIMITS, REPETITION_POLICY } = require("./types");

function clone(value) { return JSON.parse(JSON.stringify(value)); }

function planRepetition(teachingAction) {
  return { strategy: teachingAction.teachingStrategy, ...clone(REPETITION_POLICY[teachingAction.teachingStrategy]) };
}

function planTiming(teachingAction, repetitionPlan) {
  const baseMotionDurationMs = Math.max(...teachingAction.motorComponents.map((component) => component.offsetMs + component.durationMs));
  const passCount = repetitionPlan.mode === "FINITE" ? repetitionPlan.passes.length : 1;
  const betweenPassHoldMs = passCount > 1 ? 400 : 0;
  const actionDurationMs = baseMotionDurationMs * passCount + betweenPassHoldMs * (passCount - 1);
  const importantContact = teachingAction.contactRelationships.some((contact) => contact.visibilityPriority === "VERY_HIGH" || contact.terminal);
  const preActionHoldMs = 600;
  const observationHoldMs = importantContact ? SENSORY_LIMITS.minimumImportantContactObservationHoldMs : 500;
  const transitionDurationMs = 400;
  return { preActionHoldMs, actionDurationMs, observationHoldMs, transitionDurationMs, totalDurationMs: preActionHoldMs + actionDurationMs + observationHoldMs + transitionDurationMs, baseMotionDurationMs, betweenPassHoldMs };
}

function applySensoryPolicy(teachingAction) {
  const corrections = [];
  const components = teachingAction.motorComponents.map((component, index) => {
    const requested = SPEED_POLICY[component.speed];
    const applied = Math.min(requested, SENSORY_LIMITS.maxSpeedMultiplier);
    if (applied !== requested) corrections.push({ code: "MOTION_SPEED_CEILING_APPLIED", source: `teachingAction.motorComponents[${index}].speed`, requested, applied });
    return { ...clone(component), speedMultiplier: applied };
  });
  return {
    components,
    policy: {
      maximumSpeedMultiplier: SENSORY_LIMITS.maxSpeedMultiplier,
      maximumSpeedChangePerSecond: SENSORY_LIMITS.maxSpeedChangePerSecond,
      minimumImportantContactObservationHoldMs: SENSORY_LIMITS.minimumImportantContactObservationHoldMs,
      unnecessaryRapidRepetitionForbidden: true,
      flashingForbidden: true,
      abruptIndependentCompetingMotionsForbidden: true,
      requiredCoordinatedMotionAllowed: true,
      corrections,
    },
  };
}

function planParticipantMotions(components) {
  return components.map((component) => ({
    participantId: component.participantId,
    participantType: component.participantType,
    bodyPart: component.bodyPart,
    motionIntent: component.primitive,
    targetObjectId: component.targetObjectId,
    path: clone(component.path),
    speedIntent: component.speed,
    speedMultiplier: component.speedMultiplier,
    startOffsetMs: component.offsetMs,
    durationMs: component.durationMs,
    synchronizationGroupId: component.synchronizationGroupId,
  }));
}

function planObjectMotions(components) {
  const byObject = new Map();
  for (const component of components) {
    const existing = byObject.get(component.targetObjectId) || { objectInstanceId: component.targetObjectId, motionSegments: [], attachedParticipants: [] };
    existing.motionSegments.push({ drivenByParticipantId: component.participantId, drivenByBodyPart: component.bodyPart, motionIntent: component.primitive, path: clone(component.path), startOffsetMs: component.offsetMs, durationMs: component.durationMs, synchronizationGroupId: component.synchronizationGroupId });
    const attachment = `${component.participantId}:${component.bodyPart}`;
    if (!existing.attachedParticipants.includes(attachment)) existing.attachedParticipants.push(attachment);
    byObject.set(component.targetObjectId, existing);
  }
  return [...byObject.values()].sort((a, b) => a.objectInstanceId.localeCompare(b.objectInstanceId));
}

function planCoordinatedMotionGroups(components) {
  const groups = new Map();
  for (const component of components) {
    const group = groups.get(component.synchronizationGroupId) || { groupId: component.synchronizationGroupId, participants: [], synchronization: "LOCKED_TEMPORAL_COORDINATION", contactConstraints: [], startMs: component.offsetMs, durationMs: 0 };
    for (const participant of [`${component.participantId}:${component.bodyPart}`, `object:${component.targetObjectId}`]) if (!group.participants.includes(participant)) group.participants.push(participant);
    group.startMs = Math.min(group.startMs, component.offsetMs);
    group.durationMs = Math.max(group.durationMs, component.offsetMs + component.durationMs - group.startMs);
    groups.set(group.groupId, group);
  }
  return [...groups.values()].sort((a, b) => a.groupId.localeCompare(b.groupId));
}

function planContactEvents(teachingAction, timing) {
  const events = [];
  for (const contact of teachingAction.contactRelationships) {
    const base = { contactId: contact.contactId, sourceParticipantId: contact.sourceParticipantId || null, sourceObjectId: contact.sourceObjectId || null, sourceRegion: contact.sourceRegion, targetParticipantId: contact.targetParticipantId || null, targetObjectId: contact.targetObjectId || null, targetRegion: contact.targetRegion, contactType: contact.contactType, visibilityPriority: contact.visibilityPriority };
    events.push({ ...base, eventType: "START", spatialIntent: contact.startSpatialIntent, timeMs: timing.preActionHoldMs });
    if (contact.maintained) events.push({ ...base, eventType: "MAINTAIN", spatialIntent: `${contact.startSpatialIntent}_TO_${contact.endSpatialIntent}`, startMs: timing.preActionHoldMs, endMs: timing.preActionHoldMs + timing.actionDurationMs });
    events.push({ ...base, eventType: contact.terminal ? "TERMINAL" : contact.maintained ? "CHANGE" : "END", spatialIntent: contact.endSpatialIntent, timeMs: timing.preActionHoldMs + timing.actionDurationMs });
  }
  return events;
}

function attachContactConstraints(groups, teachingAction) {
  return groups.map((group) => ({ ...group, contactConstraints: teachingAction.contactRelationships.map((contact) => ({ contactId: contact.contactId, maintained: contact.maintained, terminal: contact.terminal })) }));
}

function planAttentionIntent(teachingAction, timing) {
  const targets = teachingAction.contactRelationships.map((contact) => ({ targetSemantic: `${contact.targetRegion}_contact_zone`, priority: contact.visibilityPriority, startMs: timing.preActionHoldMs, endMs: timing.preActionHoldMs + timing.actionDurationMs, reason: "required_contact_visibility" }));
  targets.push({ targetSemantic: teachingAction.observableSuccess[0], priority: "HIGH", startMs: timing.preActionHoldMs + timing.actionDurationMs, endMs: timing.preActionHoldMs + timing.actionDurationMs + timing.observationHoldMs, reason: "observable_success_state" });
  return { targets };
}

module.exports = { planRepetition, planTiming, applySensoryPolicy, planParticipantMotions, planObjectMotions, planCoordinatedMotionGroups, planContactEvents, attachContactConstraints, planAttentionIntent };
