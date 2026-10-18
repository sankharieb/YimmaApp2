import { conceptLearningTemplates, getSupportedConceptIds } from "./conceptLearningTemplates";
import type {
  ConceptLearningBlueprint,
  ConceptLearningResult,
  ConceptLearningTemplate,
} from "../types/concept-learning";

function uid(prefix: string) {
  return `${prefix}_${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36)}`;
}

function normalizeRequest(input: string) {
  return String(input || "")
    .toLowerCase()
    .replace(/[^\w\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function matchTemplate(requestText: string): ConceptLearningTemplate | null {
  const normalized = normalizeRequest(requestText);
  if (!normalized) return null;

  return (
    conceptLearningTemplates.find((template) =>
      template.keywords.some((keyword) => normalized.includes(keyword))
    ) ?? null
  );
}

function materializeBlueprint(
  template: ConceptLearningTemplate,
  requestText: string
): ConceptLearningBlueprint {
  return {
    id: uid("concept_blueprint"),
    requestText: String(requestText || "").trim(),
    conceptId: template.conceptId,
    title: template.title,
    ageRange: template.ageRange,
    learningGoal: template.learningGoal,
    whyItMatters: template.whyItMatters,
    coreConcepts: template.coreConcepts.map((concept, index) => ({
      id: uid(`core_concept_${index + 1}`),
      ...concept,
    })),
    prerequisites: [...template.prerequisites],
    sensoryConsiderations: [...template.sensoryConsiderations],
    emotionalSupports: [...template.emotionalSupports],
    engagementHook: template.engagementHook,
    storyFrame: template.storyFrame,
    learningStages: template.learningStages.map((stage, index) => ({
      id: uid(`learning_stage_${index + 1}`),
      order: index + 1,
      ...stage,
    })),
    successSignals: [...template.successSignals],
    caregiverCoaching: template.caregiverCoaching,
    nextStepRecommendation: template.nextStepRecommendation,
  };
}

export function generateConceptLearningBlueprint(
  requestText: string
): ConceptLearningResult {
  const template = matchTemplate(requestText);

  if (!template) {
    return {
      ok: false,
      reason:
        "This concept learning request is not supported yet. Try a registered concept like Brush Hair.",
      supportedConcepts: getSupportedConceptIds(),
    };
  }

  return {
    ok: true,
    blueprint: materializeBlueprint(template, requestText),
  };
}
