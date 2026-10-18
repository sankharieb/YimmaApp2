export type YimmaPromptLevel =
  | "independent"
  | "gesture"
  | "verbal"
  | "visual"
  | "partial_physical"
  | "full_physical";

export type YimmaRoutineDomain =
  | "morning"
  | "school"
  | "mealtime"
  | "hygiene"
  | "toileting"
  | "bedtime"
  | "calming"
  | "community"
  | "communication"
  | "custom";

export type YimmaCommunicationMode =
  | "drawing"
  | "speech"
  | "emotion"
  | "choice_board"
  | "gesture"
  | "text";

export type YimmaVoiceLanguage = "en-US" | "fi-FI";
export type YimmaRoutinePace = "extra_gentle" | "steady" | "standard";
export type YimmaSensoryMode = "low_stimulation" | "balanced";
export type YimmaInstructionStyle = "balanced" | "visual_first";
export type YimmaFadeCadence = 2 | 3 | 4 | 5;
export type YimmaTeachingStrictness =
  | "more_concrete"
  | "balanced"
  | "more_natural";
export type YimmaMagicPlaybackStyle =
  | "more_story"
  | "more_calming"
  | "more_teaching"
  | "less_words";
export type YimmaToolbarAlignment = "left" | "center" | "right";
export type YimmaCompanionWarningRule =
  | "abstract_language"
  | "too_many_words"
  | "unclear_completion"
  | "not_enough_body_movement_language"
  | "too_many_ideas_in_teach_line";
export type YimmaCompanionWarningPreference = "accept" | "dismiss";

export type YimmaStoryGoal =
  | "routine_support"
  | "emotional_regulation"
  | "social_learning"
  | "communication_support"
  | "confidence_building"
  | "bedtime"
  | "custom";

export type YimmaChildProfile = {
  id: string;
  displayName: string;
  ageYears?: number;
  diagnoses?: string[];
  communicationPreferences: {
    primaryModes: YimmaCommunicationMode[];
    usesVisualSupports: boolean;
    usesSpeechSupport: boolean;
    preferredVoiceRate?: number;
    voiceLanguage?: YimmaVoiceLanguage;
    routinePace?: YimmaRoutinePace;
    instructionStyle?: YimmaInstructionStyle;
  };
  regulationProfile: {
    sensoryTriggers: string[];
    calmingSupports: string[];
    preferredTransitions: string[];
    sensoryMode?: YimmaSensoryMode;
  };
  motivationProfile: {
    favoriteTopics: string[];
    favoriteCharacters: string[];
    motivators: string[];
  };
  learningProfile: {
    focusAreas: string[];
    promptDefaultsByDomain?: Partial<Record<YimmaRoutineDomain, YimmaPromptLevel>>;
    strengths: string[];
    companionAdaptation?: {
      moreVisual: boolean;
      fewerWords: boolean;
      moreBodyCues: boolean;
      moreReassurance: boolean;
      kidCanvasMode?: boolean;
      toddlerCanvasMode?: boolean;
      blankCanvasMode?: boolean;
      toolbarAlignment?: YimmaToolbarAlignment;
      teachingStrictness?: YimmaTeachingStrictness;
      magicPlaybackStyle?: YimmaMagicPlaybackStyle;
      warningPreferences?: Partial<
        Record<YimmaCompanionWarningRule, YimmaCompanionWarningPreference>
      >;
    };
    supportFadingEnabled?: boolean;
    fadeAfterIndependentSteps?: YimmaFadeCadence;
    restoreSupportAfterStruggles?: YimmaFadeCadence;
  };
  caregiverNotes?: string;
  updatedAt: number;
};

export type YimmaRoutineStep = {
  id: string;
  title: string;
  description?: string;
  promptText?: string;
  successCriteria?: string;
  estimatedMinutes: number;
  promptLevel: YimmaPromptLevel;
  visualCueUri?: string;
  narration?: string;
};

export type YimmaRoutine = {
  id: string;
  childId: string;
  title: string;
  domain: YimmaRoutineDomain;
  goal?: string;
  active: boolean;
  steps: YimmaRoutineStep[];
  createdAt: number;
  updatedAt: number;
};

export type YimmaRoutineStepResult = {
  stepId: string;
  status: "todo" | "done" | "skipped";
  promptLevelUsed?: YimmaPromptLevel;
  completedAt?: number;
  note?: string;
};

export type YimmaRoutineSession = {
  id: string;
  childId: string;
  routineId: string;
  startedAt: number;
  completedAt?: number;
  stepResults: YimmaRoutineStepResult[];
  caregiverPresent?: boolean;
  childAffect?: "calm" | "happy" | "frustrated" | "tired" | "overwhelmed";
};

export type YimmaCommunicationArtifact = {
  id: string;
  childId: string;
  source: "drawing";
  createdAt: number;
  summary?: string;
  emotionHint?: string;
  subjectLabel?: string;
  caregiverReviewed: boolean;
  drawingData?: {
    strokeCount: number;
    dominantColors: string[];
    savedCollectionId?: string;
    pieceId?: string;
  };
  derivedStoryPlanId?: string;
};

export type YimmaStoryPlan = {
  id: string;
  childId: string;
  title: string;
  goal: YimmaStoryGoal;
  prompt: string;
  basedOnRoutineId?: string;
  basedOnArtifactId?: string;
  tone: "calm" | "playful" | "gentle" | "confidence";
  targetSkill?: string;
  scenes: Array<{
    id: string;
    title: string;
    narration: string;
    visualFocus?: string;
  }>;
  createdAt: number;
  updatedAt: number;
};

export type YimmaStorySession = {
  id: string;
  childId: string;
  storyPlanId: string;
  startedAt: number;
  completedAt?: number;
  response?: "engaged" | "neutral" | "avoided" | "requested_again";
};

export type YimmaProgressSnapshot = {
  childId: string;
  generatedAt: number;
  routineProgress: Array<{
    routineId: string;
    completionRate: number;
    independenceRate: number;
    lastCompletedAt?: number;
  }>;
  communicationProgress: {
    artifactCount: number;
    reviewedArtifactCount: number;
    lastArtifactAt?: number;
  };
  storyProgress: {
    sessionCount: number;
    requestedAgainCount: number;
    lastStoryAt?: number;
  };
};

export type YimmaCaregiverSettings = {
  childId: string;
  reducedStimulationMode: boolean;
  storyGenerationEnabled: boolean;
  drawingInterpretationEnabled: boolean;
  localOnlyMode: boolean;
  allowCloudProcessing: boolean;
  updatedAt: number;
};
