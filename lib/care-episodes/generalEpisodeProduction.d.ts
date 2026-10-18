import type {CareProfile,CareGoal,CareEpisode,CareRevision,CareObservation} from './careEpisodeLoop';
export const GENERAL_PROFILE_KEYS:string[];
export const QUESTIONS:Record<string,string>;
export interface TeachingAnswers {purpose:string;benefits:string[];tools:string[];prerequisites:string[];concern:string;result:string;assistance:string;usesHands:boolean|null;demonstrationHand:'right'|'left'|'either'|null;routineConfirmed:boolean;skillContext:Record<string,string>;steps:Array<{action:string;why:string;before:string;after:string}>;difficulties:Array<{condition:string;stop:string;help:string;break:string}>}
export interface GeneralEpisode extends CareEpisode {productionKind:'general_illustrated_v1';teachingPlan:any;illustrationJobs:any[];mediaBindings:Record<string,any>}
export function normalizeAnswers(input?:Partial<TeachingAnswers>):TeachingAnswers;
export function buildTeachingPlan(profile:CareProfile,goal:CareGoal,input?:Partial<TeachingAnswers>):any;
export function composeGeneralEpisode(profile:CareProfile,goal:CareGoal,input?:Partial<TeachingAnswers>,revision?:CareRevision,observations?:CareObservation[]):GeneralEpisode;
export function canApproveGeneral(episode:CareEpisode):boolean;
export function bindIllustration(episode:GeneralEpisode,sceneId:string,asset:any,review:any):GeneralEpisode;
export function runIllustrationJobs(episode:GeneralEpisode,adapters?:any[]):Promise<any[]>;
