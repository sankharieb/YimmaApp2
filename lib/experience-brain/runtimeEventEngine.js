"use strict";

const { validateRuntimeEvent, assert } = require("./validation");

function createRuntimeEvent(sessionId, eventInput) {
  return validateRuntimeEvent({
    eventId: eventInput.eventId || `${sessionId}_event_${Date.now()}`,
    sessionId,
    timestamp: eventInput.timestamp || new Date().toISOString(),
    eventType: eventInput.eventType,
    source: eventInput.source || "system",
    payload: eventInput.payload || {},
    severity: eventInput.severity || "info",
    correlationId: eventInput.correlationId || null,
  });
}

function appendRuntimeEvent(session, event, policies) {
  assert(
    !session.runtimeEvents.some((entry) => entry.eventId === event.eventId),
    `Duplicate runtime event rejected: ${event.eventId}`
  );
  const eventTime = Date.parse(event.timestamp);
  const lastEventTime = session.runtimeEvents.length > 0
    ? Date.parse(session.runtimeEvents[session.runtimeEvents.length - 1].timestamp)
    : Date.parse(session.sessionState?.startedAt || session.createdAt);
  const staleWindowMs = (policies.timeoutPolicy?.staleEventWindowSeconds || 0) * 1000;
  assert(
    Number.isNaN(lastEventTime) || eventTime + staleWindowMs >= lastEventTime,
    `Stale runtime event rejected: ${event.eventId}`
  );
  session.runtimeEvents.push(event);
  session.lastUpdatedAt = new Date().toISOString();
  return session;
}

module.exports = {
  createRuntimeEvent,
  appendRuntimeEvent,
};
