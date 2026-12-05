// Presentation admission only. The gateway remains the authority for every request.
export function aiAdmission(enabled,status){
 if(enabled!==true)return 'preview-disabled';
 if(status?.state==='disabled')return 'identity-disabled';
 if(status?.state!=='verified')return 'sign-in-required';
 if(status.ai==='authorized')return 'authorized';
 if(status.ai==='restricted')return 'restricted';
 return 'access-unavailable';
}
export function canSubmitResearch({admission,online,busy,question,consent,turnCount,archiveUncertain}){
 return admission==='authorized'&&online===true&&!busy&&typeof question==='string'&&question.trim().length>=3&&question.length<=1600&&(!consent||(Number.isInteger(turnCount)&&turnCount>=0&&turnCount<20&&!archiveUncertain));
}
// Suggestions are unsent questions, never assertions about a market or evidence.
export function researchSuggestions(ru){
 return ru?['Что подтверждено по структуре рынка?','Какие факты опровергают текущую гипотезу?','Какие риски и ограничения у анализа?']:['What is confirmed about market structure?','What evidence challenges the current hypothesis?','What are the risks and limits of this analysis?'];
}

/** A hidden/previous chart is not an active AI conversation context. */
export function showCopilotContext({paired,mode,pinned}){
 return paired===true||(mode==='PIN'&&pinned!=null);
}
