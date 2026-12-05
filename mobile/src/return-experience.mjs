// Public navigation preference only. No session identifiers, assets, portfolio or research.
export const RETURN_KEY='veto-mobile-return-v1';
const publicTabs=['ai','markets','charts'];
const defaultReturn=()=>({resume:true,tab:'ai'});
export function normalizeReturn(raw){
 if(!raw||typeof raw!=='object'||Array.isArray(raw)||Object.keys(raw).length!==2||typeof raw.resume!=='boolean'||!publicTabs.includes(raw.tab))return defaultReturn();
 return {resume:raw.resume,tab:raw.resume?raw.tab:'ai'};
}
export function readReturn(storage){
 try{return normalizeReturn(JSON.parse(storage.getItem(RETURN_KEY)??'null'))}catch{return defaultReturn()}
}
export function writeReturn(storage,value){
 const next=normalizeReturn(value);
 try{storage?.setItem(RETURN_KEY,JSON.stringify(next))}catch{}
 return next;
}
export function nextPublicReturn(previous,tab){
 const p=normalizeReturn(previous);
 return {resume:p.resume,tab:p.resume&&publicTabs.includes(tab)?tab:'ai'};
}
export function startupTab(preference,welcome){
 return welcome==='done'?normalizeReturn(preference).tab:'ai';
}
// Derived session-only summary of existing admitted activity. No stored prompt or quote.
export function returnSummary(rows,{verified,authorized,current,scope,entryScope}){
 if(verified!==true||authorized!==true||current!==true||typeof scope!=='string'||scope!==entryScope||!Array.isArray(rows))return null;
 const research=rows.filter(r=>r?.kind==='research'&&typeof r.receiptId==='string'&&/^[a-f0-9]{64}$/.test(r.receiptId)&&Number.isSafeInteger(r.observedAt));
 const activity=rows.filter(r=>['watch','observer'].includes(r?.kind)&&Number.isSafeInteger(r.observedAt));
 return {researchCount:research.length,activityCount:activity.length};
}
