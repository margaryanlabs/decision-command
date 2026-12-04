// R20D presentation admission: no implicit routing, no context or history inheritance.
export function independentNativeAvailable({enabled,authorized,active,busy,context,seed,requestedAsset,historyOpen,attachmentPending,listening}){
 return enabled===true&&authorized===true&&active===true&&!busy&&!context&&!seed&&!requestedAsset&&!historyOpen&&!attachmentPending&&!listening;
}
export function nativeHomeSuggestions(ru){
 return ru?['Анализ BTCUSDT','Обзор ETHUSDT','Риск SOLUSDT']:['Analyze BTCUSDT','Market overview of ETHUSDT','Risk of SOLUSDT'];
}
export function independentNativeInput(question,locale){
 if(typeof question!=='string'||!['en','ru'].includes(locale)||Array.from(question).length>1600||question.trim().length<3)return null;
 return {question:question.trim(),intent:'auto',symbol:null,locale};
}
export function nativeHomeResult(result){
 if(result?.state!=='received')return {state:'error',reason:['unified-closed','signed-out','restricted','busy','cancelled','superseded','limited','invalid-request','rejected','unavailable','invalid-receipt'].includes(result?.state)?result.state:'unavailable'};
 const r=result.receipt;
 if(r?.tradeAuthorized!==false)return {state:'error',reason:'invalid-receipt'};
 if(r.state==='blocked'&&r.coverage==='gap')return {state:'blocked',reason:r.reason};
 if(r.state==='native'&&['partial','unavailable'].includes(r.coverage)&&r.reply)return {state:'native',coverage:r.coverage,symbol:r.symbol,reply:r.reply};
 return {state:'error',reason:'invalid-receipt'};
}

// A single composer may explicitly select Native only with no inherited dialogue or archive context.
export function nativeComposerAvailable(input){
 return independentNativeAvailable(input)&&input.consent!==true&&!input.conversation&&!input.deep&&!input.follow&&!input.archiveUncertain&&!input.planResult&&Array.isArray(input.turns)&&input.turns.every(t=>t?.route==='native'&&!t.archived);
}
export function nativeComposerSubmission({selected,available,question,locale,online,busy}){
 if(selected!==true||available!==true||online!==true||busy)return null;
 return independentNativeInput(question,locale);
}
