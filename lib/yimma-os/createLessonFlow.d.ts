import type {
  YimmaOsMissionInspector,
  YimmaOsMissionRunSummary,
  YimmaOsSceneOutput,
} from "./yimmaOsClient";
import type { LearnerVisualIdentityContract } from "../learner-identity/types";
export type { LearnerVisualIdentityContract } from "../learner-identity/types";

export type CreateLessonClient = {
  createMission(input: {
    childId: string;
    requestedSkill: string;
    requestedBy: string;
    learnerVisualIdentity: LearnerVisualIdentityContract;
    metadata?: Record<string, unknown>;
  }): Promise<{ missionId: string; status: string }>;
  runMission(missionId: string): Promise<YimmaOsMissionRunSummary>;
  inspectMission(missionId: string): Promise<YimmaOsMissionInspector>;
};

export function canonicalizeCaregiverLessonRequest(requestText: string): "brush_hair" | null;

export function createProductionLesson(
  input: {
    childId: string;
    requestText: string;
    requestedBy?: string;
    learnerVisualIdentity?: LearnerVisualIdentityContract;
  },
  client: CreateLessonClient,
  callbacks?: { onPhase?: (phase: "preparing" | "generating") => void }
): Promise<{
  missionId: string;
  requestedSkill: "brush_hair";
  learnerVisualIdentity: LearnerVisualIdentityContract;
  runResult: YimmaOsMissionRunSummary;
  inspector: YimmaOsMissionInspector;
  learningEpisodeTimeline: YimmaOsMissionInspector["learningEpisodeTimeline"];
  sceneOutputs: YimmaOsSceneOutput[];
}>; 
