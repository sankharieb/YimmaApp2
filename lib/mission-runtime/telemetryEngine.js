"use strict";

const fs = require("fs");
const path = require("path");
const { clone, assertPlainObject } = require("./validation");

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

function createTelemetryEngine(options = {}) {
  const telemetryRoot = path.resolve(options.telemetryRoot || path.join(process.cwd(), "data", "mission-runtime", "telemetry"));
  ensureDir(telemetryRoot);

  function getTelemetryPath(missionId) {
    return path.join(telemetryRoot, `${missionId}.json`);
  }

  function recordTelemetry(missionId, metricsPatch) {
    assertPlainObject(metricsPatch, "telemetry metrics");
    const current = readJson(getTelemetryPath(missionId), {
      missionId,
      history: [],
      current: {},
    });
    const snapshot = {
      timestamp: new Date().toISOString(),
      ...clone(metricsPatch),
    };
    current.current = {
      ...current.current,
      ...clone(metricsPatch),
    };
    current.history.push(snapshot);
    writeJson(getTelemetryPath(missionId), current);
    return clone(current);
  }

  function getTelemetry(missionId) {
    return readJson(getTelemetryPath(missionId), {
      missionId,
      history: [],
      current: {},
    });
  }

  return {
    recordTelemetry,
    getTelemetry,
    _internal: {
      telemetryRoot,
      getTelemetryPath,
    },
  };
}

module.exports = {
  createTelemetryEngine,
};
