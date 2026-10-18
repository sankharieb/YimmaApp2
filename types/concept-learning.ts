export type ConceptId = "brush_hair";

export type LearningStageType =
  | "connect"
  | "identify"
  | "feel_safe"
  | "model"
  | "imitate"
  | "practice"
  | "celebrate";

export type CoreConcept = {
  id: string;
  label: string;
  meaningForChild: string;
  visualExample: string;
  commonConfusion: string;
  yimmaExplanation: string;
};

export type LearningStage = {
  id: string;
  order: number;
  stageType: LearningStageType;
  title: string;
  childGoal: string;
  yimmaAction: string;
  childAction: string;
  visualCue: string;
  spokenLine: string;
  reinforcement: string;
  repeatCount: number;
  completionSignal: string;
};

export type ConceptLearningBlueprint = {
  id: string;
  requestText: string;
  conceptId: ConceptId;
  title: string;
  ageRange: string;
  learningGoal: string;
  whyItMatters: string;
  coreConcepts: CoreConcept[];
  prerequisites: string[];
  sensoryConsiderations: string[];
  emotionalSupports: string[];
  engagementHook: string;
  storyFrame: string;
  learningStages: LearningStage[];
  successSignals: string[];
  caregiverCoaching: string;
  nextStepRecommendation: string;
};

export type ConceptLearningTemplate = Omit<
  ConceptLearningBlueprint,
  "id" | "requestText" | "coreConcepts" | "learningStages"
> & {
  coreConcepts: Array<Omit<CoreConcept, "id">>;
  learningStages: Array<Omit<LearningStage, "id" | "order">>;
  keywords: string[];
};

export type ConceptLearningResult =
  | {
      ok: true;
      blueprint: ConceptLearningBlueprint;
    }
  | {
      ok: false;
      reason: string;
      supportedConcepts: ConceptId[];
    };
