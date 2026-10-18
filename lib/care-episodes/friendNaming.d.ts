import type {CareProfile, CareFact} from './careEpisodeLoop';
export interface FictionalFriendName {name:string; speechName:string; mode:'learner_preferred'|'fictional_name'|'our_friend'; requestedChoice:string|null; sourceFact:CareFact|null; fictional:true; learnerPerformanceClaim:false}
export function resolveFriendName(profile:CareProfile):FictionalFriendName;
