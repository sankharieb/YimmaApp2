import type {CareEpisode} from './careEpisodeLoop';
export function createApprovedBrushPanelsReview(index?:number):{episode:CareEpisode;illustrationFrames:Record<string,Array<{uri:string}>>;gaps:string[];gallery:Array<{id:string;uri:string;status:string;scope:string}>};
