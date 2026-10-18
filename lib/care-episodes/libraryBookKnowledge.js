"use strict";
const skill=require('../../data/care-episodes/teaching-knowledge/library-book-put-away-v1.json');
const clean=v=>typeof v==='string'?v.trim():'';
function matchesLibraryBookGoal(request){
 const goal=String(request).toLowerCase();
 return /\bbook\b/.test(goal)&&/\b(put\s+away|put\s+.*\s+away|stor(?:e|ing)|shelv(?:e|ing)|find\s+.*next)\b/.test(goal);
}
function libraryBookKnowledge(context={}){
 const personal=Object.fromEntries(skill.personalConfirmations.map(q=>[q.key,clean(context[q.key])]));
 return {status:'reviewed_skill_knowledge_requires_personal_confirmation',knowledgeId:skill.id,
  source:skill.label,review:skill.review,scope:skill.scope,sources:skill.sources,
  answers:JSON.parse(JSON.stringify(skill.generalAnswers)),
  personalConfirmations:skill.personalConfirmations.map(q=>({...q,value:personal[q.key],confirmed:!!personal[q.key]}))};
}
module.exports={matchesLibraryBookGoal,libraryBookKnowledge};
