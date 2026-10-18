export interface CareFact { value: string | null; status: string; source: string; date: string }
export interface CareEpisode { skillId:string; fictionalFriend?: import('./friendNaming').FictionalFriendName; productionKind?:string; teachingPlan?:any; illustrationJobs?:any[]; mediaBindings?:Record<string,any> }
export interface CareProfile { id: string; name: string; synthetic: boolean; revision: number; updatedAt: string; facts: Record<string, CareFact>; unknowns?: string[]; sourceProfileRevision?: number; caregiverNotes?: string }
export interface CareScene { title?: string; dialogueTurns?: Array<{speaker: string; text: string}>; dialogueScope?: string; mediaCoverage?: string; requiredMediaComplete?: boolean; canonicalAuthoring?: string; quietIntervals?: string[]; mediaAssetId?: string; sceneId: string; order: number; dialogue: string; yimmaAction: string; demonstrationDirection: string; optionalParticipation: string | null; media: string; processingPauseMs: number; durationMs: number; narration: import('../../ai/yimmaNarrationController').YimmaNarration }
export interface CareEpisode { authoredContentId?: string; releaseBlockers?: string[]; personalization?: Record<string, { value: string | null; sourceFact: CareFact | null }>; estimatedRuntime?: string; participationMode?: string; id: string; version: number; goalId: string; learnerId: string; profileRevision: number; profileSnapshot: CareProfile; originalGoal: string; title: string; status: string; unavailableReason: string | null; compositionMode: string; observationIds: string[]; adaptations: Array<{ change: string; profileFacts: Array<CareFact & {key: string}>; observationIds: string[] }>; unknowns: string[]; scenes: CareScene[]; mediaLimitations: string[]; estimatedDurationMs: number; revisionRequest: CareRevision }
export interface CareRevision { productionKind?:string; teachingAnswers?:import('./generalEpisodeProduction').TeachingAnswers; authoredContentId?: string; moreQuiet?: boolean; watchOnly?: boolean; note?: string; dialogueOverrides?: Record<string, string | null>; watchOnlyDialogueReviewed?: boolean }
export interface CareReport { context: string; note: string; support: string; independentAction: string; watchedOnly: boolean | null; watched: boolean | null; attempted: boolean | null; imitated: boolean | null; discomfort: boolean | null; breakTaken: boolean | null; source?: string }
export interface CareObservation extends CareReport { observationSchemaVersion?: number; id: string; learnerId: string; versionId: string; experienceId: string; skillId: string; timestamp: string; source: string; masteryEligible: false; deviceObservedPhysicalPerformance: false }
export interface CareGoal { id: string; learnerId: string; original: string; intent: string | null; latestVersionId: string; approvedVersionId: string | null }
export interface CareExperience { id: string; learnerId: string; versionId: string; skillId: string; startedAt: string; completedAt: string | null; reportStatus: string; evidenceType: string; masteryEligible: false }
export interface CareState { schemaVersion: number; learners: Record<string, CareProfile>; goals: CareGoal[]; versions: CareEpisode[]; approvals: Array<{versionId: string; snapshot: CareEpisode}>; observations: CareObservation[]; experiences: CareExperience[] }
export const SHARED_GOAL: string;
export const FACT_KEYS: string[];
export function syntheticProfiles(date?: string): CareProfile[];
export function syntheticReport(learnerId: string): CareReport;
export function composeEpisode(profile: CareProfile, goal: CareGoal, observations: CareObservation[], revision?: CareRevision, participationSupports?: CareParticipationSupport[]): Omit<CareEpisode, 'id' | 'version'>;
export function toPlaybackScenes(version: CareEpisode, catalog?: unknown): import('../../ai/yimmaCartoonPlaybackModel').YimmaCartoonPlaybackScene[];
export function createCareEpisodeStore(storage: { getItem(key: string): Promise<string | null>; setItem(key: string, value: string): Promise<unknown> }, namespace?: 'synthetic' | 'local', clock?: () => string, keyOverride?:string): {
 assignProduction(learnerId:string,original:string):Promise<CareEpisode>; confirmTeachingPlan(goalId:string,answers:import('./generalEpisodeProduction').TeachingAnswers):Promise<CareEpisode>; bindProductionIllustration(versionId:string,sceneId:string,asset:any,review:any):Promise<CareEpisode>;
 seedExpandedFixtures(): Promise<Record<string, CareProfile>>; assignAuthored(learnerId: string, original?: string): Promise<CareEpisode>;
 confirmParticipationSupport(goalId: string, mode: "watch_only" | "optional_brush"): Promise<CareEpisode>;
 key: string; read(): Promise<CareState>; seedFixtures(): Promise<Record<string, CareProfile>>; saveProfile(profile: CareProfile): Promise<CareProfile>;
 assign(learnerId: string, original: string): Promise<CareEpisode>; revise(goalId: string, revision?: CareRevision): Promise<CareEpisode>; approve(versionId: string): Promise<CareEpisode>; approvedVersion(versionId: string): Promise<CareEpisode>;
 startExperience(versionId: string): Promise<CareExperience>; completeExperience(experienceId: string): Promise<CareExperience>; skipReport(experienceId: string): Promise<CareExperience>; observe(experienceId: string, report: CareReport): Promise<CareObservation>;
 startArchivedExperience(payload:any):Promise<CareExperience>;
};

export function observationView(record: CareObservation): CareObservation & { uncertainty: string };

export interface CareParticipationSupport { id: string; learnerId: string; skillId: string; mode: "watch_only" | "optional_brush"; confirmedAt: string; source: string; masteryEligible: false }
