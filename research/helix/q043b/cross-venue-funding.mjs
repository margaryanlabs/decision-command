// Synthetic/offline funding reconciliation diagnostic. No market source or order authority.
// Main BTC/ETH/SOL perps only. Caller-supplied schedule and FX require external provenance review.
export function compareVenueFunding(left,right,policy){
 const fail=reason=>({status:"REJECTED",reason,alphaAuthorized:false,paperAuthorized:false,liveAuthorized:false});
 const H=3600000;
 if(!policy||!Number.isSafeInteger(policy.start)||!Number.isSafeInteger(policy.end)||policy.start<0||policy.start%H!==0||policy.end%H!==0||policy.end<=policy.start||policy.end-policy.start>31*24*H||!["BTC","ETH","SOL"].includes(policy.asset)||!Number.isFinite(policy.baseQuantity)||policy.baseQuantity<=0)return fail("POLICY");
 const specs={BINANCE:{quote:"USDT",settlement:"USDT",priceKind:"MARK",quanto:false},HYPERLIQUID:{quote:"USDT",settlement:"USDC",priceKind:"ORACLE",quanto:true}};
 if(left?.venue!=="BINANCE"||right?.venue!=="HYPERLIQUID")return fail("VENUE");
 const results=[];
 for(const v of [left,right]){
  const s=specs[v.venue];
  if(v.asset!==policy.asset||v.instrument!=="LINEAR_PERPETUAL"||v.quote!==s.quote||v.settlement!==s.settlement||v.priceKind!==s.priceKind||v.quanto!==s.quanto||!v.scheduleSource||typeof v.scheduleSource!=="string"||!Array.isArray(v.expectedTimes)||!v.expectedTimes.length||v.expectedTimes.length>744||!Array.isArray(v.records)||v.records.length!==v.expectedTimes.length)return fail("CONTRACT_OR_COVERAGE");
  let last=policy.start,total=0;const ids=new Set();
  for(let i=0;i<v.records.length;i++){
   const e=v.expectedTimes[i],r=v.records[i];
   if(!Number.isSafeInteger(e)||e<=last||e>policy.end||!r||r.nominalTime!==e||!Number.isSafeInteger(r.actualTime)||Math.abs(r.actualTime-e)>60000||r.actualTime<=policy.start||r.actualTime>policy.end||ids.has(r.actualTime)||i>0&&r.actualTime<=v.records[i-1].actualTime||r.priceKind!==s.priceKind||!Number.isFinite(r.rate)||!Number.isFinite(r.referencePrice)||r.referencePrice<=0||!Number.isFinite(r.settlementUsd)||r.settlementUsd<=0||!Number.isSafeInteger(r.fxObservedAt)||r.fxObservedAt>r.actualTime||r.actualTime-r.fxObservedAt>60000)return fail("SETTLEMENT_RECORD");
   if(v.venue==="HYPERLIQUID"&&(e%H!==0||e!==policy.start+(i+1)*H))return fail("HOURLY_GRID");
   ids.add(r.actualTime);last=e;
   // Positive rates imply a long pays. Hyperliquid uses oracle notional, settled numerically in USDC.
   total-=policy.baseQuantity*r.referencePrice*r.rate*r.settlementUsd;
  }
  if(v.venue==="HYPERLIQUID"&&last!==policy.end)return fail("HOURLY_GRID");
  if(!Number.isFinite(total))return fail("NUMERIC_OVERFLOW");
  results.push({venue:v.venue,settlement:v.settlement,priceKind:v.priceKind,count:v.records.length,longFundingUsd:total,shortFundingUsd:-total});
 }
 return {status:"FUNDING_DIAGNOSTIC_ONLY",asset:policy.asset,results,longFundingDifferenceUsd:results[1].longFundingUsd-results[0].longFundingUsd,externalScheduleCompletenessProven:false,fxProvenanceVerified:false,fillOrderingProven:false,executionCostsIncluded:false,independentReplication:false,alphaAuthorized:false,paperAuthorized:false,liveAuthorized:false};
}
