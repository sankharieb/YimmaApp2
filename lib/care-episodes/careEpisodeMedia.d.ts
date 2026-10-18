import type { YimmaOsSceneOutput } from '../yimma-os/yimmaOsClient';
export function sceneImageSource(output: Partial<YimmaOsSceneOutput> | null | undefined): { uri: string } | null;
export function isMoonGarden(episode: { storyKey?: string; title: string }): boolean;
export const moonGarden: Record<string, unknown>;
