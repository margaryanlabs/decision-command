// COP-018A: compare canonical Scenario Research and V96 source-backed explanations only.
export function compareScenarioEvidence(records,context,projection){
 const fail=()=>Object.freeze({status:"UNAVAILABLE",cases:Object.freeze([]),decision:"WAIT",tradeAuthorized:false});
 if(projection?.status!=="READY_LOCAL"||context?.result?.status!=="READY"||context.asOf!==context.result.lastCloseTime+1||projection.scope?.anchor_close_ms!==context.asOf||projection.scope.replay!==context.replaying||projection.scope.timeframe!==context.interval||projection.source!=="Hyperliquid/candleSnapshot"||!Array.isArray(records)||records.length!==3)return fail();
 const price=n=>typeof n==="number"&&Number.isFinite(n)&&n>0;
 const ids=new Set(),cases=[];
 for(const row of records){
  const item=row?.item,proof=row?.proof,dir=item?.direction;
  if(!["bullish","bearish","neutral"].includes(dir)||ids.has(dir))return fail();
  ids.add(dir);
  const unavailable=()=>Object.freeze({direction:dir,status:"UNAVAILABLE",reason:"UNVERIFIED_BOUNDARIES"});
  if(item.state!=="CONDITIONAL"||proof?.status!=="SOURCE_BACKED"||item.horizonBars!==12||item.probability!==null||item.historicalPerformance!==null||proof.probability!==null||proof.historicalPerformance!==null||!Array.isArray(item.evidenceIds)||!Array.isArray(proof.evidence)||proof.evidence.length!==item.evidenceIds.length||new Set(item.evidenceIds).size!==item.evidenceIds.length){cases.push(unavailable());continue;}
  const evidence=proof.evidence.map(e=>context.objects.filter(o=>o.id===e.id&&o.symbol===context.symbol&&o.interval===context.interval&&o.source===projection.source&&o.asOf===context.asOf&&o.confirmedAt===e.confirmedAt&&o.confirmedAt<=context.result.lastCloseTime&&o.price===e.price&&o.kind===e.kind&&(o.state==="ACTIVE"||o.state==="CONFIRMED")&&price(o.price)));
  if(evidence.some(x=>x.length!==1)||!item.evidenceIds.every(id=>proof.evidence.some(e=>e.id===id&&e.source===projection.source))){cases.push(unavailable());continue;}
  const s=item.scenario,neutral=dir==="neutral";
  if(neutral){
   if(s!==null||!price(item.lower)||!price(item.upper)||!(item.lower<context.result.latestPrice&&context.result.latestPrice<item.upper)||!evidence.some(([o])=>o.kind==="support_zone"&&o.price===item.lower)||!evidence.some(([o])=>o.kind==="resistance_zone"&&o.price===item.upper)){cases.push(unavailable());continue;}
  }else if(!s||s.createdAt!==context.asOf||s.direction!==(dir==="bullish"?"ABOVE":"BELOW")||s.confirmation!=="TWO_FUTURE_CONSECUTIVE_CLOSES"||s.horizonBars!==12||s.historicalOutcome!==null||!["PRIMARY","ALTERNATIVE"].includes(s.category)||s.state!=="CONDITIONAL"||!price(s.trigger)||!evidence.some(([o])=>o.id===s.evidenceObjectId&&o.price===s.trigger&&o.kind===(dir==="bullish"?"resistance_zone":"support_zone"))||(s.invalidation!==null&&(!price(s.invalidation)||!(dir==="bullish"?s.invalidation<s.trigger:s.invalidation>s.trigger)||!evidence.some(([o])=>o.id===s.opposingEvidenceObjectId&&o.price===s.invalidation&&o.kind===(dir==="bullish"?"support_zone":"resistance_zone"))))||(s.invalidation===null&&s.opposingEvidenceObjectId!==null)){cases.push(unavailable());continue;}
  cases.push(Object.freeze({direction:dir,status:"CONDITIONAL",category:neutral?"RANGE":s.category,lower:item.lower,upper:item.upper,trigger:neutral?null:s.trigger,invalidation:neutral?null:s.invalidation,confirmation:neutral?"ALL_12_STRICTLY_INSIDE":"TWO_FUTURE_CONSECUTIVE_CLOSES",horizonBars:12,scheduledReviewAt:item.scheduledReviewAt,evidence:Object.freeze(proof.evidence.map(e=>Object.freeze({id:e.id,source:e.source,price:e.price,confirmedAt:e.confirmedAt,kind:e.kind}))),probability:null}));
 }
 const valid=cases.filter(c=>c.status==="CONDITIONAL");
 return Object.freeze({status:"LOCAL_COMPARISON",source:projection.source,asOf:context.asOf,replaying:context.replaying,cases:Object.freeze(cases),coverage:valid.length,decision:"WAIT",tradeAuthorized:false,exclusive:false});
}
