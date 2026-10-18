"use strict";

const os = require("os");

function createResourceSnapshot(overrides = {}) {
  return {
    totalRamBytes: os.totalmem(),
    freeRamBytes: os.freemem(),
    processWorkingSetBytes: process.memoryUsage().rss,
    availableAfterLoadBytes: overrides.availableAfterLoadBytes ?? "NOT_AVAILABLE",
    availableAfterInferenceBytes: overrides.availableAfterInferenceBytes ?? "NOT_AVAILABLE",
    peakObservedMemoryBytes: overrides.peakObservedMemoryBytes ?? "NOT_AVAILABLE",
    diskCacheSizeBytes: overrides.diskCacheSizeBytes ?? "NOT_AVAILABLE",
    thermalWarning: overrides.thermalWarning ?? "NOT_AVAILABLE",
  };
}

module.exports = {
  createResourceSnapshot,
};
