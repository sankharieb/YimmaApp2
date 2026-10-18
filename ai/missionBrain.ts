import {
  getSupportedMissionSkills,
  missionTemplateRegistry,
} from "./missionBrainTemplates";
import type {
  Mission,
  MissionBrainIntent,
  MissionBrainResult,
  MissionSkillId,
  MissionTemplate,
  MissionTemplateRegistryEntry,
} from "../types/mission-brain";

function normalizeRequest(input: string) {
  return String(input || "")
    .toLowerCase()
    .replace(/[^\w\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function uid(prefix: string) {
  return `${prefix}_${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36)}`;
}

function buildIntent(
  normalizedRequest: string,
  skill: MissionSkillId | null,
  confidence: MissionBrainIntent["confidence"]
): MissionBrainIntent {
  return {
    normalizedRequest,
    skill,
    confidence,
  };
}

function findRegistryEntry(normalizedRequest: string): MissionTemplateRegistryEntry | null {
  if (!normalizedRequest) return null;

  for (const entry of missionTemplateRegistry) {
    if (entry.keywords.some((keyword) => normalizedRequest.includes(keyword))) {
      return entry;
    }
  }

  return null;
}

function buildCaregiverNote(baseNote: string, requestText: string) {
  const cleanRequest = String(requestText || "").replace(/\s+/g, " ").trim();
  if (!cleanRequest) return baseNote;
  return `${baseNote} Caregiver request: "${cleanRequest}".`;
}

function buildSensoryNotes(template: MissionTemplate, normalizedRequest: string) {
  const notes = [...template.sensoryNotes];
  if (normalizedRequest.includes("sensitive")) {
    notes.push("Use extra slow pacing and stop between strokes if the child shows discomfort.");
  }
  return notes;
}

function materializeMission(template: MissionTemplate, requestText: string): Mission {
  const normalizedRequest = normalizeRequest(requestText);

  return {
    id: uid("mission"),
    title: template.title,
    skill: template.skill,
    objective: template.objective,
    environment: template.environment,
    requiredItems: [...template.requiredItems],
    ageRange: template.ageRange,
    sensoryLevel: template.sensoryLevel,
    communicationLevel: template.communicationLevel,
    steps: template.steps.map((step, index) => ({
      ...step,
      id: uid(`step${index + 1}`),
      order: index + 1,
    })),
    caregiverNote: buildCaregiverNote(template.caregiverNote, requestText),
    reuseStatus: "draft",
    repetitionGuidance: template.repetitionGuidance,
    sensoryNotes: buildSensoryNotes(template, normalizedRequest),
    category: template.category,
    patternType: template.patternType,
    emotionalGoal: template.emotionalGoal,
    triggerExamples: template.triggerExamples ? [...template.triggerExamples] : undefined,
    coreStrategies: template.coreStrategies ? [...template.coreStrategies] : undefined,
    successSignals: template.successSignals ? [...template.successSignals] : undefined,
    generalizationNote: template.generalizationNote,
  };
}

export function detectMissionSkill(requestText: string): MissionBrainIntent {
  const normalizedRequest = normalizeRequest(requestText);
  const entry = findRegistryEntry(normalizedRequest);

  if (entry) {
    return buildIntent(normalizedRequest, entry.skill, "high");
  }

  if (!normalizedRequest) {
    return buildIntent(normalizedRequest, null, "none");
  }

  return buildIntent(normalizedRequest, null, "low");
}

export function selectMissionTemplate(skill: MissionSkillId | null): MissionTemplate | null {
  if (!skill) return null;
  return missionTemplateRegistry.find((entry) => entry.skill === skill)?.template ?? null;
}

export function generateMissionFromRequest(requestText: string): MissionBrainResult {
  const intent = detectMissionSkill(requestText);
  const template = selectMissionTemplate(intent.skill);

  if (!template) {
    return {
      ok: false,
      intent,
      reason: "This Mission Brain request is not supported yet. Try a registered self-care, getting ready, home skills, emotion regulation, or social skills mission.",
      supportedSkills: getSupportedMissionSkills(),
    };
  }

  return {
    ok: true,
    intent,
    mission: materializeMission(template, requestText),
  };
}
