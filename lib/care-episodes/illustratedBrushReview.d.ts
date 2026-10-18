import type {CareEpisode} from './careEpisodeLoop';
export function createIllustratedBrushReview(index?: number): {episode: CareEpisode; illustrationFrames: Record<string, Array<{uri: string}>>; gaps: string[]};
