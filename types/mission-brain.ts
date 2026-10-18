export type MissionSkillId =
  | "brush_hair"
  | "brush_teeth"
  | "wash_hands"
  | "taking_deep_breaths"
  | "need_a_break"
  | "ask_for_help"
  | "wash_face"
  | "use_toilet"
  | "take_shower"
  | "put_on_shoes"
  | "put_on_shirt"
  | "put_on_jacket"
  | "make_bed"
  | "clean_room"
  | "pack_backpack"
  | "put_toys_away";

export type MissionCategoryId =
  | "self_care"
  | "getting_ready"
  | "home_skills"
  | "emotion_regulation"
  | "social_skills";

export type MissionPatternType =
  | "task_sequence"
  | "emotion_regulation"
  | "social_response";

export type MissionStepType =
  | "notice"
  | "label"
  | "regulate"
  | "communicate"
  | "recover"
  | "practice";

export type MissionReuseStatus = "draft" | "approved";

export type MissionStep = {
  id: string;
  order: number;
  instruction: string;
  mascotAction: string;
  childAction: string;
  visualCue: string;
  encouragement: string;
  completionCheck: string;
  repeatCount: number;
  stepType?: MissionStepType;
  bodyCue?: string;
  caregiverPrompt?: string;
  strategyUsed?: string;
  successMarker?: string;
};

export type Mission = {
  id: string;
  title: string;
  skill: MissionSkillId;
  objective: string;
  environment: string;
  requiredItems: string[];
  ageRange: string;
  sensoryLevel: string;
  communicationLevel: string;
  steps: MissionStep[];
  caregiverNote: string;
  reuseStatus: MissionReuseStatus;
  repetitionGuidance: string;
  sensoryNotes: string[];
  category?: MissionCategoryId;
  patternType?: MissionPatternType;
  emotionalGoal?: string;
  triggerExamples?: string[];
  coreStrategies?: string[];
  successSignals?: string[];
  generalizationNote?: string;
};

export type MissionTemplate = {
  skill: MissionSkillId;
  title: string;
  objective: string;
  environment: string;
  requiredItems: string[];
  ageRange: string;
  sensoryLevel: string;
  communicationLevel: string;
  repetitionGuidance: string;
  sensoryNotes: string[];
  caregiverNote: string;
  steps: Array<Omit<MissionStep, "id" | "order">>;
  category?: MissionCategoryId;
  patternType?: MissionPatternType;
  emotionalGoal?: string;
  triggerExamples?: string[];
  coreStrategies?: string[];
  successSignals?: string[];
  generalizationNote?: string;
};

export type MissionTemplateRegistryEntry = {
  category: MissionCategoryId;
  skill: MissionSkillId;
  label: string;
  keywords: string[];
  template: MissionTemplate;
};

export type MissionBrainIntent = {
  normalizedRequest: string;
  skill: MissionSkillId | null;
  confidence: "high" | "low" | "none";
};

export type MissionBrainResult =
  | {
      ok: true;
      intent: MissionBrainIntent;
      mission: Mission;
    }
  | {
      ok: false;
      intent: MissionBrainIntent;
      reason: string;
      supportedSkills: MissionSkillId[];
    };
