export const MAX_DRAFTS=20;
export const ASSETS=Object.freeze(["BTC","ETH","SOL"]);
export const INTERVALS=Object.freeze(["15m","1h","4h"]);
export const initialChat=()=>({active:null,drafts:[],text:"",asset:null,interval:null});
export function editChat(s,text){return typeof text==="string"?{...s,text:text.slice(0,4000)}:s}
export function setContext(s,asset,interval){return (asset===null||ASSETS.includes(asset))&&(interval===null||INTERVALS.includes(interval))?{...s,asset,interval}:s}
export function saveDraft(s,id,now){
 const text=s.text.trim();
 if(!text||typeof id!=="string"||!id||!Number.isFinite(now))return s;
 const draft={id:s.active??id,text,asset:s.asset,interval:s.interval,updatedAt:now};
 return {...s,active:draft.id,drafts:[draft,...s.drafts.filter(d=>d.id!==draft.id)].slice(0,MAX_DRAFTS)};
}
export function newChat(s){return {...s,active:null,text:"",asset:null,interval:null}}
export function openDraft(s,id){const d=s.drafts.find(x=>x.id===id);return d?{...s,active:d.id,text:d.text,asset:d.asset,interval:d.interval}:s}
export function searchDrafts(s,query){const q=String(query).trim().toLowerCase();return s.drafts.filter(d=>[d.text,d.asset,d.interval].some(v=>typeof v==="string"&&v.toLowerCase().includes(q)))}
export function deleteDraft(s,id){return {...(s.active===id?newChat(s):s),drafts:s.drafts.filter(d=>d.id!==id)}}
export function coreState(connection){return connection==="offline"?"degraded":"idle"}
