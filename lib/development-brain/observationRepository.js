"use strict";

const fs = require("fs");
const path = require("path");
const { clone } = require("./validation");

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

function createObservationRepository(options = {}) {
  const observationsRoot = path.resolve(options.observationsRoot || path.join(process.cwd(), "data", "development-brain", "observations"));
  ensureDir(observationsRoot);

  function getObservationsPath(childId) {
    return path.join(observationsRoot, `${childId}.json`);
  }

  function loadChildObservations(childId) {
    return readJson(getObservationsPath(childId), {
      childId,
      observations: [],
    });
  }

  function saveChildObservations(childId, state) {
    writeJson(getObservationsPath(childId), state);
  }

  function recordObservation(observation) {
    const state = loadChildObservations(observation.childId);
    state.observations.push(clone(observation));
    state.observations.sort((left, right) => String(left.observedAt).localeCompare(String(right.observedAt)));
    saveChildObservations(observation.childId, state);
    return clone(observation);
  }

  function getObservation(observationId) {
    const files = fs.readdirSync(observationsRoot).filter((entry) => entry.endsWith(".json"));
    for (const fileName of files) {
      const state = readJson(path.join(observationsRoot, fileName), { observations: [] });
      const found = (state.observations || []).find((entry) => entry.id === observationId);
      if (found) {
        return clone(found);
      }
    }
    throw new Error(`Observation not found: ${observationId}`);
  }

  function listObservations(filters = {}) {
    const files = fs.readdirSync(observationsRoot).filter((entry) => entry.endsWith(".json"));
    const observations = files.flatMap((fileName) => {
      const state = readJson(path.join(observationsRoot, fileName), { observations: [] });
      return state.observations || [];
    });
    return applyFilters(observations, filters);
  }

  function applyFilters(observations, filters) {
    const filtered = observations.filter((observation) => {
      if (filters.childId && observation.childId !== filters.childId) {
        return false;
      }
      if (filters.skillId && !(observation.relatedSkillIds || []).includes(filters.skillId)) {
        return false;
      }
      if (filters.observerType && observation.observerType !== filters.observerType) {
        return false;
      }
      if (filters.from && String(observation.observedAt) < String(filters.from)) {
        return false;
      }
      if (filters.to && String(observation.observedAt) > String(filters.to)) {
        return false;
      }
      return true;
    });

    return filtered
      .map(clone)
      .sort((left, right) => String(left.observedAt).localeCompare(String(right.observedAt)));
  }

  function listObservationsForSkill(skillId, filters = {}) {
    return listObservations({
      ...filters,
      skillId,
    });
  }

  function listObservationsForChild(childId, filters = {}) {
    const state = loadChildObservations(childId);
    return applyFilters(state.observations || [], {
      ...filters,
      childId,
    });
  }

  return {
    recordObservation,
    getObservation,
    listObservations,
    listObservationsForSkill,
    listObservationsForChild,
  };
}

module.exports = {
  createObservationRepository,
};
