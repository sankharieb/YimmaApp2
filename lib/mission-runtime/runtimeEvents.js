"use strict";

const fs = require("fs");
const path = require("path");
const { validateRuntimeEvent, clone, assertPlainObject } = require("./validation");

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function readJson(filePath, fallback) {
  if (!fs.existsSync(filePath)) {
    return clone(fallback);
  }
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function writeJson(filePath, value) {
  ensureDir(path.dirname(filePath));
  fs.writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`);
}

function createRuntimeEventsStore(options = {}) {
  const eventsRoot = path.resolve(options.eventsRoot || path.join(process.cwd(), "data", "mission-runtime", "events"));
  ensureDir(eventsRoot);

  function getEventPath(missionId) {
    return path.join(eventsRoot, `${missionId}.json`);
  }

  function loadEvents(missionId) {
    return readJson(getEventPath(missionId), {
      missionId,
      events: [],
    });
  }

  function appendEvent(event) {
    const validated = validateRuntimeEvent(event);
    const existing = loadEvents(validated.missionId);
    existing.events.push(validated);
    writeJson(getEventPath(validated.missionId), existing);
    return clone(validated);
  }

  function listEvents(missionId) {
    return loadEvents(missionId).events.map((entry) => clone(entry));
  }

  function createEvent(missionId, eventType, payload = {}) {
    assertPlainObject(payload, "event payload");
    return {
      eventId: `${missionId}_${eventType}_${Date.now()}`,
      missionId,
      eventType,
      timestamp: new Date().toISOString(),
      payload: clone(payload),
    };
  }

  return {
    createEvent,
    appendEvent,
    listEvents,
    _internal: {
      eventsRoot,
      getEventPath,
    },
  };
}

module.exports = {
  createRuntimeEventsStore,
};
