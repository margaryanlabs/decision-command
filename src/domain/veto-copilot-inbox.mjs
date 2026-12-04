// COP-014A: projection of already actor-validated Sentinel snapshots. No delivery, polling or persistent inbox.
export function projectSentinelInbox(snapshot,symbol,verified,now){
 const empty=(status)=>Object.freeze({status,items:Object.freeze([])});
 if(!verified||!snapshot||!Number.isSafeInteger(now)||!Number.isSafeInteger(snapshot.now_ms)||Math.abs(now-snapshot.now_ms)>120000)return empty("REFRESH_REQUIRED");
 if(!["BTCUSDT","ETHUSDT","SOLUSDT"].includes(symbol)||!Array.isArray(snapshot.watches)||snapshot.watches.length>40||typeof snapshot.monitoring_enabled!=="boolean")return empty("INVALID");
 const out=[],seen=new Set();
 for(const w of snapshot.watches){
  if(!w||w.symbol!==symbol||typeof w.id!=="string"||!/^[0-9a-f-]{36}$/i.test(w.id)||seen.has(w.id)||!["WATCHING","CONFIRMED","INVALIDATED","EXPIRED","DATA_GAP","CANCELLED"].includes(w.state)||!["UP","DOWN"].includes(w.direction)||!Number.isFinite(w.last_close)||w.last_close<=0||!Number.isFinite(w.confirmation)||!Number.isFinite(w.invalidation)||!(w.direction==="UP"?w.confirmation>w.invalidation:w.confirmation<w.invalidation)||!Number.isSafeInteger(w.last_observed_ms)||!Number.isSafeInteger(w.anchor_ms)||!Number.isSafeInteger(w.expires_ms)||w.last_observed_ms<w.anchor_ms||w.last_observed_ms>snapshot.now_ms||!Number.isSafeInteger(w.created_ms)||w.created_ms<w.anchor_ms||!Number.isInteger(w.hours)||w.hours<1||w.hours>24||w.expires_ms!==w.anchor_ms+w.hours*3600000||typeof w.last_evidence_id!=="string"||!/^[a-f0-9]{64}$/.test(w.last_evidence_id))return empty("INVALID");
  seen.add(w.id);
  const state=w.state,after=w.last_observed_ms>w.created_ms&&w.last_observed_ms<=w.expires_ms;
  const confirms=w.direction==="UP"?w.last_close>w.confirmation:w.last_close<w.confirmation;
  const invalidates=w.direction==="UP"?w.last_close<w.invalidation:w.last_close>w.invalidation;
  if((state==="CONFIRMED"&&(!after||!confirms))||(state==="INVALIDATED"&&(!after||!invalidates))||(state==="EXPIRED"&&(!after||w.last_observed_ms!==w.expires_ms||confirms||invalidates))||(state==="WATCHING"&&(w.last_observed_ms>=w.expires_ms||confirms||invalidates)))return empty("INVALID");
  const kind=state==="WATCHING"?(!snapshot.monitoring_enabled?"MONITORING_DISABLED":now>w.last_observed_ms+3780000?"DATA_OVERDUE":null):state;
  if(!kind)continue;
  const priority=["DATA_GAP","MONITORING_DISABLED","DATA_OVERDUE"].includes(kind)?"ATTENTION":kind==="INVALIDATED"?"CONDITION":kind==="CONFIRMED"?"CONDITION":"INFO";
  // Cancellation has no event timestamp in v1; last close is not cancellation time.
  out.push(Object.freeze({id:JSON.stringify(["sentinel",w.id,kind,w.last_observed_ms,w.last_evidence_id]),watchId:w.id,kind,priority,symbol,source:"Binance.US Spot 1H",lastObservedMs:w.last_observed_ms,snapshotMs:snapshot.now_ms,evidenceId:w.last_evidence_id,lastClose:w.last_close,confirmation:w.confirmation,invalidation:w.invalidation,direction:w.direction}));
 }
 const rank={ATTENTION:0,CONDITION:1,INFO:2};
 out.sort((a,b)=>rank[a.priority]-rank[b.priority]||b.lastObservedMs-a.lastObservedMs||a.id.localeCompare(b.id));
 return Object.freeze({status:"SNAPSHOT",items:Object.freeze(out)});
}
