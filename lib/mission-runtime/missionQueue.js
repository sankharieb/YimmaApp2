"use strict";

const fs = require("fs");
const path = require("path");
const { validateQueueEntry, clone, assert } = require("./validation");
const { QUEUE_TYPES } = require("./types");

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

function createMissionQueue(options = {}) {
  const queueRoot = path.resolve(options.queueRoot || path.join(process.cwd(), "data", "mission-runtime", "queue"));
  ensureDir(queueRoot);
  const queuePath = path.join(queueRoot, "queue.json");

  function loadQueueState() {
    return readJson(queuePath, {
      paused: false,
      items: [],
    });
  }

  function saveQueueState(state) {
    writeJson(queuePath, state);
  }

  function enqueueMission(missionId, optionsForEntry = {}) {
    const state = loadQueueState();
    assert(!state.items.some((entry) => entry.missionId === missionId), `Mission already queued: ${missionId}`);
    const entry = validateQueueEntry({
      missionId,
      priority: Number.isInteger(optionsForEntry.priority) ? optionsForEntry.priority : 0,
      queueType: optionsForEntry.queueType || QUEUE_TYPES.PRIMARY,
      enqueuedAt: optionsForEntry.enqueuedAt || new Date().toISOString(),
      availableAt: optionsForEntry.availableAt || new Date().toISOString(),
      retryReason: optionsForEntry.retryReason || null,
    });
    state.items.push(entry);
    saveQueueState(state);
    return entry;
  }

  function removeMission(missionId) {
    const state = loadQueueState();
    const before = state.items.length;
    state.items = state.items.filter((entry) => entry.missionId !== missionId);
    saveQueueState(state);
    return before !== state.items.length;
  }

  function dequeueNext(now = new Date()) {
    const state = loadQueueState();
    if (state.paused) {
      return null;
    }
    const nowIso = now.toISOString();
    const eligible = state.items
      .filter((entry) => entry.availableAt <= nowIso)
      .sort((left, right) => {
        if (left.priority !== right.priority) {
          return right.priority - left.priority;
        }
        if (left.availableAt !== right.availableAt) {
          return left.availableAt.localeCompare(right.availableAt);
        }
        return left.enqueuedAt.localeCompare(right.enqueuedAt);
      });
    if (eligible.length === 0) {
      return null;
    }
    const next = eligible[0];
    state.items = state.items.filter((entry) => entry.missionId !== next.missionId);
    saveQueueState(state);
    return next;
  }

  function listQueueItems() {
    return loadQueueState().items.map((entry) => clone(entry));
  }

  function pauseQueue() {
    const state = loadQueueState();
    state.paused = true;
    saveQueueState(state);
  }

  function resumeQueue() {
    const state = loadQueueState();
    state.paused = false;
    saveQueueState(state);
  }

  function isPaused() {
    return loadQueueState().paused;
  }

  return {
    enqueueMission,
    dequeueNext,
    removeMission,
    listQueueItems,
    pauseQueue,
    resumeQueue,
    isPaused,
    _internal: {
      queueRoot,
      queuePath,
      loadQueueState,
    },
  };
}

module.exports = {
  createMissionQueue,
};
