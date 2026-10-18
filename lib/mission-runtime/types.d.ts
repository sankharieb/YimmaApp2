export type MissionState =
  | "CREATED"
  | "QUEUED"
  | "PIPELINE_RUNNING"
  | "PIPELINE_COMPLETE"
  | "WAITING_FOR_PROVIDER"
  | "GENERATING"
  | "QUALITY_REVIEW"
  | "APPROVED"
  | "REJECTED"
  | "RETRY_PENDING"
  | "DELIVERED"
  | "RUNNING_LESSON"
  | "LESSON_COMPLETE"
  | "OBSERVATIONS_RECORDED"
  | "COMPLETED"
  | "FAILED"
  | "CANCELLED";

export interface MissionRuntimeService {
  createMission(input: object): object;
  queueMission(missionId: string, options?: object): object;
  startMission(missionId: string, options?: object): object;
  runPipeline(missionId: string, options?: object): object;
  runProviderPlanning(missionId: string, renderPlan: object, renderRequest: object, options?: object): object;
  executeProviderPlan(missionId: string, providerExecutionPlan: object, renderRequest: object, options?: object): object;
  runMissionToCompletion(missionInput: object, options?: object): Promise<object>;
  registerArtifacts(missionId: string, pipelineResult: object): object;
  approveMission(missionId: string, options?: object): object;
  rejectMission(missionId: string, options?: object): object;
  retryMission(missionId: string, options?: object): object;
  completeMission(missionId: string, options?: object): object;
  cancelMission(missionId: string, options?: object): object;
  getMission(missionId: string): object;
  listMissions(filters?: object): object[];
  getMissionTimeline(missionId: string): object[];
  explainMission(missionId: string): object;
}
