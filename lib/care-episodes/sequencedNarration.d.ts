import type { YimmaNarrationController } from '../../ai/yimmaNarrationController';
export function createSequencedNarrationController(speech: YimmaNarrationController, schedule?: typeof setTimeout, cancel?: typeof clearTimeout, onSegment?: (index: number, text: string) => void): YimmaNarrationController;
