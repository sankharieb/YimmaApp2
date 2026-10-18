"use strict";

const fs = require("fs");
const path = require("path");
const {
  validateMissionRecord,
  validateMissionInput,
  clone,
  validateMissionState,
} = require("./validation");
const { APPROVAL_STATUS, TERMINAL_MISSION_STATES, MISSION_STATES } = require("./types");
const {
  resolveLearnerVisualIdentityContract,
} = require("../learner-identity/learnerVisualIdentityContract");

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

function normalizeStoredMissionRecord(record) {
  const normalized = clone(record);
  if (
    normalized &&
    typeof normalized === "object" &&
    !Array.isArray(normalized) &&
    normalized.learnerVisualIdentity == null &&
    typeof normalized.childId === "string" &&
    normalized.childId.trim().length > 0
  ) {
    normalized.learnerVisualIdentity = resolveLearnerVisualIdentityContract({
      childId: normalized.childId,
      learnerVisualIdentity: null,
    });
  }
  return normalized;
}

function createMissionRepository(options = {}) {
  const missionsRoot = path.resolve(options.missionsRoot || path.join(process.cwd(), "data", "mission-runtime", "missions"));
  ensureDir(missionsRoot);

  function getMissionPath(missionId) {
    return path.join(missionsRoot, `${missionId}.json`);
  }

  function createMission(input) {
    const validated = validateMissionInput(input);
    const timestamp = new Date().toISOString();
    const mission = {
      missionId: validated.missionId || `mission_${Date.now()}`,
      childId: validated.childId,
      requestedSkill: validated.requestedSkill,
      requestedBy: validated.requestedBy,
      learnerVisualIdentity: clone(validated.learnerVisualIdentity),
      status: MISSION_STATES.CREATED,
      createdAt: timestamp,
      updatedAt: timestamp,
      pipelineRunId: null,
      artifacts: [],
      timeline: [],
      qualityStatus: APPROVAL_STATUS.PENDING,
      retryCount: 0,
      metadata: clone(validated.metadata || {}),
    };
    writeJson(getMissionPath(mission.missionId), mission);
    return clone(mission);
  }

  function getMission(missionId) {
    const mission = readJson(getMissionPath(missionId), null);
    if (!mission) {
      throw new Error(`Mission not found: ${missionId}`);
    }
    return validateMissionRecord(normalizeStoredMissionRecord(mission));
  }

  function saveMission(mission) {
    const validated = validateMissionRecord(mission);
    writeJson(getMissionPath(validated.missionId), validated);
    return clone(validated);
  }

  function updateMission(missionId, updater) {
    const mission = getMission(missionId);
    const updated = typeof updater === "function" ? updater(clone(mission)) : { ...mission, ...clone(updater) };
    return saveMission(updated);
  }

  function listMissions(filters = {}) {
    const files = fs.readdirSync(missionsRoot).filter((entry) => entry.endsWith(".json"));
    return files
      .map((fileName) =>
        validateMissionRecord(
          normalizeStoredMissionRecord(readJson(path.join(missionsRoot, fileName), {}))
        )
      )
      .filter((mission) => {
        if (filters.status && mission.status !== validateMissionState(filters.status, "filters.status")) {
          return false;
        }
        if (filters.childId && mission.childId !== filters.childId) {
          return false;
        }
        if (filters.requestedSkill && mission.requestedSkill !== filters.requestedSkill) {
          return false;
        }
        return true;
      })
      .sort((left, right) => left.createdAt.localeCompare(right.createdAt));
  }

  function appendTimelineEntry(missionId, entry) {
    return updateMission(missionId, (mission) => {
      mission.timeline.push(clone(entry));
      return mission;
    });
  }

  function findActiveDuplicate(childId, requestedSkill, excludeMissionId = null) {
    return listMissions().find(
      (mission) =>
        mission.missionId !== excludeMissionId &&
        mission.childId === childId &&
        mission.requestedSkill === requestedSkill &&
        !TERMINAL_MISSION_STATES.includes(mission.status)
    ) || null;
  }

  return {
    createMission,
    getMission,
    saveMission,
    updateMission,
    listMissions,
    appendTimelineEntry,
    findActiveDuplicate,
    _internal: {
      missionsRoot,
      getMissionPath,
      normalizeStoredMissionRecord,
    },
  };
}

module.exports = {
  createMissionRepository,
};
