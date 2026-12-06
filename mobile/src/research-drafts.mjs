const fields=['baseFcff','growth','discount','terminalGrowth','years','netDebt','target'];
const symbols=['AAPL','MSFT','NVDA','SPY','IWM','TLT','GLD'];
const raw=v=>typeof v==='string'&&v.length<=128;
const record=v=>v&&typeof v==='object'&&!Array.isArray(v);
export function researchDraftKey(room){
 if(!['invest','portfolio'].includes(room?.kind)||room.symbol!==undefined&&(typeof room.symbol!=='string'||room.symbol.length>64||!room.symbol.trim()))return null;
 if(room.kind==='portfolio'&&room.symbol!==undefined&&!symbols.includes(room.symbol))return null;
 return JSON.stringify([room.kind,room.symbol??'']);
}
export function readResearchDraft(store,room){const k=researchDraftKey(room);return k&&Array.isArray(store)?store.find(x=>x.key===k)?.draft??null:null}
export function updateResearchDraft(store,room,patch){
 const k=researchDraftKey(room);if(!k||!record(patch)||!Array.isArray(store))return store;
 const keys=Object.keys(patch);if(!keys.length)return store;
 const valid=room.kind==='invest'?keys.every(x=>x==='form'?record(patch.form)&&Object.keys(patch.form).length===fields.length&&fields.every(f=>raw(patch.form[f])):x==='sensitivityStep'&&[.5,1,2].includes(patch[x])):keys.every(x=>x==='feeBps'?raw(patch[x]):x==='rows'&&Array.isArray(patch.rows)&&patch.rows.length<=7&&new Set(patch.rows.map(r=>r?.symbol)).size===patch.rows.length&&patch.rows.every(r=>record(r)&&Object.keys(r).length===4&&symbols.includes(r.symbol)&&['baseUsd','proposedUsd','shockPct'].every(f=>raw(r[f]))));
 if(!valid)return store;
 const previous=readResearchDraft(store,room)??{};
 return [...store.filter(x=>x.key!==k).slice(-11),{key:k,draft:{...previous,...structuredClone(patch)}}];
}
export function clearResearchDraft(store,room){const k=researchDraftKey(room);return k?store.filter(x=>x.key!==k):store}

// Recent-room index only. Never copy amounts, assumptions, questions or account data.
export function recentResearchRooms(store,scope,entryScope,allowed=true){
 if(allowed!==true||typeof scope!=='string'||!scope||scope!==entryScope||!Array.isArray(store)||store.length>12)return [];
 const result=[],seen=new Set();
 for(const entry of [...store].reverse()){
  if(!record(entry)||typeof entry.key!=='string'||entry.key.length>160||seen.has(entry.key)||!record(entry.draft))continue;
  let parts;try{parts=JSON.parse(entry.key)}catch{continue}
  if(!Array.isArray(parts)||parts.length!==2||!['invest','portfolio'].includes(parts[0])||typeof parts[1]!=='string'||(parts[1]&&!/^[A-Za-z0-9][A-Za-z0-9._:/-]{0,63}$/.test(parts[1])))continue;
  const room={kind:parts[0],...(parts[1]?{symbol:parts[1]}:{})};
  if(researchDraftKey(room)!==entry.key)continue;
  if(updateResearchDraft([],room,entry.draft).length!==1)continue;
  seen.add(entry.key);result.push({key:entry.key,...room});
 }
 return result;
}
