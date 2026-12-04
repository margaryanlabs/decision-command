// Session-only personalization. No access, model, billing or server preference authority.
export const INTERESTS=Object.freeze(['crypto','stocks','forex','commodities','etfs','macro','portfolio']);
export const LEVELS=Object.freeze(['beginner','intermediate','advanced','professional']);
export const GOALS=Object.freeze(['understand','trading','investment','portfolio','education']);
export const emptyPreferences=()=>({interests:[],level:null,goal:null});
export function personalScope(epoch,verified){return verified===true&&Number.isSafeInteger(epoch)&&epoch>=0?epoch:null}
export function normalizePreferences(input){
 if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).length!==3||!['interests','level','goal'].every(k=>Object.hasOwn(input,k))||!Array.isArray(input.interests)||input.interests.length>INTERESTS.length||input.interests.some(v=>!INTERESTS.includes(v))||new Set(input.interests).size!==input.interests.length||!(input.level===null||LEVELS.includes(input.level))||!(input.goal===null||GOALS.includes(input.goal)))return null;
 return {interests:INTERESTS.filter(v=>input.interests.includes(v)),level:input.level,goal:input.goal};
}
export function preferenceView(entry,scope){return scope!==null&&entry?.scope===scope?entry:null}
export function applyPreference(entry,scope,current,action,input){
 if(scope===null||scope!==current)return entry;
 if(action==='skip'&&entry?.scope===scope&&entry.profile)return entry;
 if(action==='skip'||action==='delete')return {scope,choice:action,profile:null};
 const profile=action==='save'?normalizePreferences(input):null;
 return profile?{scope,choice:'save',profile}:entry;
}
export function prioritizedQuestions(questions,profile,selected){
 if(!Array.isArray(questions)||questions.length!==3||selected)return questions;
 const p=normalizePreferences(profile);if(!p)return questions;
 const order=p.goal==='trading'?[1,2,0]:p.goal==='portfolio'||p.goal==='investment'?[2,0,1]:[0,1,2];
 return order.map(i=>questions[i]);
}
export function activationStart(scope,now){return scope!==null&&Number.isFinite(now)&&now>=0?{scope,started:now,first:null}:null}
export function activationResult(entry,scope,now,receipt,archived){
 if(scope===null||entry?.scope!==scope||entry.first!==null||archived!==false||receipt?.kind!=='research'||typeof receipt.receiptId!=='string'||!/^[a-f0-9]{64}$/.test(receipt.receiptId)||!Number.isFinite(now)||now<entry.started)return entry;
 const elapsedMs=Math.round(now-entry.started);
 return {...entry,first:{elapsedMs,within60s:elapsedMs<=60000}};
}
