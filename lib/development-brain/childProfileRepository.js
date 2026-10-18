"use strict";

const fs = require("fs");
const path = require("path");
const { clone, validateChildProfileInput } = require("./validation");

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

function nowIso() {
  return new Date().toISOString();
}

function createChildProfileRepository(options = {}) {
  const childrenRoot = path.resolve(options.childrenRoot || path.join(process.cwd(), "data", "development-brain", "children"));
  ensureDir(childrenRoot);

  function getChildDir(childId) {
    return path.join(childrenRoot, childId);
  }

  function getProfilePath(childId) {
    return path.join(getChildDir(childId), "profile.json");
  }

  function getSkillProgressPath(childId) {
    return path.join(getChildDir(childId), "skill-progress.json");
  }

  function loadRecord(childId) {
    return readJson(getProfilePath(childId), null);
  }

  function saveRecord(childId, record) {
    writeJson(getProfilePath(childId), record);
  }

  function ensureSkillProgressFile(childId) {
    const progressPath = getSkillProgressPath(childId);
    if (!fs.existsSync(progressPath)) {
      writeJson(progressPath, {
        childId,
        graphVersion: null,
        updatedAt: null,
        items: {},
        history: [],
      });
    }
  }

  function createChildProfile(input) {
    const validated = validateChildProfileInput(input);
    if (fs.existsSync(getProfilePath(validated.childId || validated.id))) {
      throw new Error(`Child profile already exists: ${validated.childId || validated.id}`);
    }

    const childId = validated.childId || validated.id;
    const timestamp = nowIso();
    const profile = {
      childId,
      displayName: validated.displayName || null,
      birthDate: validated.birthDate || null,
      chronologicalAgeMonths: validated.chronologicalAgeMonths ?? null,
      diagnoses: validated.diagnoses || [],
      supportNeedsSummary: validated.supportNeedsSummary || [],
      communicationProfile: validated.communicationProfile || {},
      sensoryProfile: validated.sensoryProfile || {},
      motorProfile: validated.motorProfile || {},
      executiveFunctionProfile: validated.executiveFunctionProfile || {},
      socialEmotionalProfile: validated.socialEmotionalProfile || {},
      engagementProfile: validated.engagementProfile || {},
      reinforcementProfile: validated.reinforcementProfile || {},
      profileMetadata: validated.profileMetadata || {},
      caregiverNotes: validated.caregiverNotes || [],
      profileNotes: validated.profileNotes || [],
      developmentalAgeEstimates: validated.developmentalAgeEstimates || {},
      createdAt: timestamp,
      updatedAt: timestamp,
      deletedAt: null,
    };

    const record = {
      profile,
      auditHistory: [
        {
          eventId: `${childId}_created_${Date.now()}`,
          eventType: "created",
          at: timestamp,
          changedFields: Object.keys(profile),
        },
      ],
    };

    saveRecord(childId, record);
    ensureSkillProgressFile(childId);
    return clone(profile);
  }

  function getChildProfile(childId) {
    const record = loadRecord(childId);
    if (!record || !record.profile || record.profile.deletedAt) {
      throw new Error(`Child profile not found: ${childId}`);
    }
    return clone(record.profile);
  }

  function updateChildProfile(childId, patch) {
    const validatedPatch = validateChildProfileInput({ ...patch, childId }, { partial: true });
    const record = loadRecord(childId);
    if (!record || !record.profile || record.profile.deletedAt) {
      throw new Error(`Child profile not found: ${childId}`);
    }

    const timestamp = nowIso();
    const nextProfile = {
      ...record.profile,
      ...validatedPatch,
      childId,
      updatedAt: timestamp,
    };

    const changedFields = Object.keys(validatedPatch).filter((field) => field !== "childId" && field !== "id");
    record.profile = nextProfile;
    record.auditHistory = record.auditHistory || [];
    record.auditHistory.push({
      eventId: `${childId}_updated_${Date.now()}`,
      eventType: "updated",
      at: timestamp,
      changedFields,
    });

    saveRecord(childId, record);
    return {
      profile: clone(nextProfile),
      changedFields,
    };
  }

  function deleteChildProfile(childId) {
    const record = loadRecord(childId);
    if (!record || !record.profile || record.profile.deletedAt) {
      throw new Error(`Child profile not found: ${childId}`);
    }

    const timestamp = nowIso();
    record.profile.deletedAt = timestamp;
    record.profile.updatedAt = timestamp;
    record.auditHistory = record.auditHistory || [];
    record.auditHistory.push({
      eventId: `${childId}_deleted_${Date.now()}`,
      eventType: "deleted",
      at: timestamp,
      changedFields: ["deletedAt"],
    });
    saveRecord(childId, record);

    return {
      deleted: true,
      childId,
      deletedAt: timestamp,
    };
  }

  function listChildren() {
    if (!fs.existsSync(childrenRoot)) {
      return [];
    }

    return fs
      .readdirSync(childrenRoot, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => loadRecord(entry.name))
      .filter((record) => record && record.profile && !record.profile.deletedAt)
      .map((record) => clone(record.profile))
      .sort((left, right) => String(left.displayName || left.childId).localeCompare(String(right.displayName || right.childId)));
  }

  function getAuditHistory(childId) {
    const record = loadRecord(childId);
    if (!record) {
      throw new Error(`Child profile not found: ${childId}`);
    }
    return clone(record.auditHistory || []);
  }

  return {
    createChildProfile,
    getChildProfile,
    updateChildProfile,
    deleteChildProfile,
    listChildren,
    getAuditHistory,
    getSkillProgressPath,
  };
}

module.exports = {
  createChildProfileRepository,
};
