// Offline temporal contract; no trade or independent receipt authority.
export function temporal(records,decisionAt,embargoMs=0){
 const H=300000,S=["REST_TAKER","CSV_TAKER","TRADE_KLINE"],ok=(v,m)=>{if(!v)throw Error(m)},ts=x=>Number.isSafeInteger(x)&&x>=0;
 ok(Array.isArray(records)&&records.length>0&&ts(decisionAt)&&ts(embargoMs),"CONFIG");
 const seen=new Set(),rows=[];
 for(const r of records){
 ok(r&&S.includes(r.source)&&typeof r.symbol==="string"&&/^[A-Z0-9]+$/.test(r.symbol)&&["START","END"].includes(r.convention)&&ts(r.labelAt)&&r.labelAt%H===0&&r.durationMs===H&&typeof r.revision==="string"&&r.revision.length>0&&Number.isFinite(r.value)&&r.value>0,"RECORD");
 ok(!r.executionAuthorized&&!r.paperAuthorized&&!r.liveAuthorized&&!r.holdoutActivated,"AUTHORITY");
 const start=r.convention==="START"?r.labelAt:r.labelAt-H,end=start+H;
 ok(ts(start)&&ts(end)&&ts(end+embargoMs),"INTERVAL");
 const key=[r.source,r.symbol,start,end].join("/");
 ok(!seen.has(key),"DUPLICATE_OR_REVISION");seen.add(key);
 const assumed=end+embargoMs,received=r.receivedAt;
 ok(received===null||ts(received)&&received>=end,"RECEIPT");
 let reason;
 if(end>decisionAt)reason="INTERVAL_NOT_CLOSED";
 else if(assumed>decisionAt)reason="EMBARGO";
 else if(received===null)reason="HISTORICAL_AVAILABILITY_ASSUMED";
 else if(received>decisionAt)reason="LATE_RECEIPT";
 else reason="CLAIMED_RECEIPT_STRUCTURE_ONLY";
 rows.push({source:r.source,symbol:r.symbol,convention:r.convention,start,end,receivedAt:received,assumedEarliestAt:assumed,reason,observedReceiptStructurallyTimely:reason==="CLAIMED_RECEIPT_STRUCTURE_ONLY",availabilityVerified:false,diagnosticAsOfEligible:reason==="HISTORICAL_AVAILABILITY_ASSUMED"||reason==="CLAIMED_RECEIPT_STRUCTURE_ONLY",status:"WAIT",executionAuthorized:false});
 }
 return {classification:"TEMPORAL_STRUCTURE_ONLY",decisionAt,embargoMs,rows,trustedClockVerified:false,custodyVerified:false,forwardEvidenceEligible:false,executionAuthorized:false,paperAuthorized:false,liveAuthorized:false,holdoutActivated:false};
}
