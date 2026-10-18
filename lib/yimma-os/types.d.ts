export type PipelineStage =
  | "development"
  | "growth"
  | "lesson"
  | "performance"
  | "experience"
  | "director"
  | "character"
  | "render";

export interface PipelineOrchestrator {
  runPipeline(options?: object): object;
  validatePipeline(runIdOrArtifacts: string | object): object;
  explainPipeline(runId: string): object;
  getPipelineRun(runId: string): object;
  listPipelineRuns(): object[];
}
