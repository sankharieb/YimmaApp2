"use strict";
// Preserve the existing voice engine while allowing authored quiet beats between turns.
function createSequencedNarrationController(speech, schedule = setTimeout, cancel = clearTimeout, onSegment) {
 let operation = 0, timer = null, finishWait = null;
 function stopWait() { if (timer !== null) cancel(timer); timer = null; if (finishWait) finishWait(false); finishWait = null; }
 const wait = ms => new Promise(resolve => { finishWait = resolve; timer = schedule(() => { timer = null; finishWait = null; resolve(true); }, ms); });
 async function speak(method, key, narration) {
  const request = ++operation;
  stopWait();
  if (!narration?.segments?.length) return speech[method](key, narration);
  for (let i = 0; i < narration.segments.length; i++) {
   if (operation !== request) return false;
   const segment = narration.segments[i];
   if (segment.quietBeforeMs && !await wait(segment.quietBeforeMs)) return false;
   if (operation !== request) return false;
   if (onSegment) onSegment(i, segment.text);
   const ok = segment.text ? await speech[method](`${key}:turn:${i}`, { ...narration, text: segment.text, segments: undefined }) : true;
   if (!ok || operation !== request) return false;
   if (segment.quietAfterMs && !await wait(segment.quietAfterMs)) return false;
  }
  return true;
 }
 return { autoPlay: (key, narration) => speak('autoPlay', key, narration), replay: (key, narration) => speak('replay', key, narration),
  stop(reason) { operation++; stopWait(); return speech.stop(reason); },
  dispose() { operation++; stopWait(); return speech.dispose(); } };
}
module.exports = { createSequencedNarrationController };
