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
export function researchSuggestions(ru,selected=null){
 const asset=['BTCUSDT','ETHUSDT','SOLUSDT'].includes(selected)?selected.replace('USDT',''):null;
 const [a,b,c]=asset?[asset,asset,asset]:['BTC','ETH','SOL'];
 return ru?[`Что подтверждено по структуре рынка ${a}?`,`Какие факты опровергают текущую гипотезу по ${b}?`,`Какие риски и ограничения у анализа ${c}?`]:[`What is confirmed about ${a} market structure?`,`What evidence challenges the current ${b} hypothesis?`,`What are the risks and limits of ${c} analysis?`];
}

/** A hidden/previous chart is not an active AI conversation context. */
export function showCopilotContext({paired,mode,pinned}){
 return paired===true||(mode==='PIN'&&pinned!=null);
}
