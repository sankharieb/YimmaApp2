"use strict";
// Bound the callback-based native API when Android has shut down its TTS connection.
function createSpeechReadinessGuard(engine, {schedule=setTimeout,cancel=clearTimeout}={}) {
 let pending=null;
 return {
  getAvailableVoices:()=>engine.getAvailableVoices(),
  speak(text,options){
   // Never start the review with an absent selected voice / disconnected engine.
   if(!options?.voice)return Promise.resolve(false);
   return new Promise(resolve=>{
    let timer=null,settled=false;
    const finish=ok=>{if(settled)return;settled=true;if(timer!==null)cancel(timer);if(pending===finish)pending=null;resolve(ok!==false);};
    pending=finish;
    const words=String(text).trim().split(/\s+/).length;
    const timeout=Math.max(15000,Math.ceil(words/(1.5*(options.rate||0.86))*1000)+10000);
    timer=schedule(()=>{finish(false);void Promise.resolve().then(()=>engine.stop()).catch(()=>{});},timeout);
    Promise.resolve().then(()=>engine.speak(text,options)).then(finish,()=>finish(false));
   });
  },
  stop(){if(pending)pending(false);return engine.stop();},
 };
}
module.exports={createSpeechReadinessGuard};
