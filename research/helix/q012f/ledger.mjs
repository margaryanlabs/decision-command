export function validatePlan(p){
 const hash=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x),time=x=>Number.isSafeInteger(x)&&x>0,day=86400000;
 return !!p&&(p.schema==="helix.prospective-plan.v1"||p.schema==="helix.prospective-plan.v2"&&p.startToleranceMs===1000)&&typeof p.id==="string"&&!!p.id.trim()&&["BTCUSDT","ETHUSDT","SOLUSDT"].includes(p.symbol)&&["FLOW_ALIGNMENT","FLOW_DIVERGENCE"].includes(p.hypothesis)&&typeof p.codeCommit==="string"&&/^[a-f0-9]{40}$/.test(p.codeCommit)&&hash(p.costModelHash)&&hash(p.developmentEvidenceHash)&&Array.isArray(p.developmentHashes)&&p.developmentHashes.length>=10&&p.developmentHashes.every(hash)&&new Set(p.developmentHashes).size===p.developmentHashes.length&&typeof p.reviewerId==="string"&&!!p.reviewerId.trim()&&time(p.lockedAt)&&time(p.startDay)&&p.startDay%day===0&&p.startDay>p.lockedAt&&Number.isSafeInteger(p.days)&&p.days>=90&&p.days<=365&&Number.isSafeInteger(p.offsetMs)&&p.offsetMs>=0&&p.offsetMs<=day-(p.schema==="helix.prospective-plan.v2"?62000:60000)&&p.durationMs===60000&&p.developmentGatePassed===true;
}
export function verifyLedger(plan,entries,hash,asOf){
 const out=(reason,extra={})=>({status:"WAIT",reason,verifiedOrigin:false,independentValidation:false,probability:null,paperAuthorized:false,liveAuthorized:false,...extra});
 if(!validatePlan(plan)||typeof hash!=="function"||!Number.isSafeInteger(asOf)||asOf<plan.lockedAt||!Array.isArray(entries)||entries.length>plan.days)return out("INVALID_PLAN_OR_LEDGER");
 const tolerance=plan.schema==="helix.prospective-plan.v2"?1000:0,receiptDelay=tolerance?62000:60000;
 const day=86400000,planHash=hash(JSON.stringify(plan)),seen=new Set(plan.developmentHashes),sessions=new Set(),daily=[];let prev=planHash,events=0,failed=0,missing=0;
 for(let i=0;i<entries.length;i++){
 const e=entries[i],scheduled=plan.startDay+i*day+plan.offsetMs;
 if(!e||e.index!==i||e.scheduledAt!==scheduled||e.planHash!==planHash||e.previousHash!==prev||!["CAPTURED","FAILED","MISSED"].includes(e.outcome)||!Number.isSafeInteger(e.recordedAt)||e.recordedAt<scheduled+receiptDelay||e.recordedAt>asOf||(i&&e.recordedAt<entries[i-1].recordedAt))return out("LEDGER_SEQUENCE_VETO");
 const {entryHash,...body}=e;if(typeof entryHash!=="string"||hash(JSON.stringify(body))!==entryHash)return out("CHAIN_HASH_VETO");
 prev=entryHash;
 if(e.outcome!=="CAPTURED"){if(typeof e.reason!=="string"||!e.reason.trim()||e.capture!==null)return out("INVALID_FAILURE_RECEIPT");failed++;daily.push({scheduled,baseNetBps:null,stressNetBps:null,events:0});continue;}
 const c=e.capture,hex=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
 if(!c||c.classification!=="LOCAL_REPLAY_INTEGRITY_ONLY"||c.symbol!==plan.symbol||typeof c.session!=="string"||!c.session||sessions.has(c.session)||!hex(c.rawHash)||!hex(c.manifestHash)||c.rawHash===c.manifestHash||seen.has(c.rawHash)||seen.has(c.manifestHash)||!Number.isSafeInteger(c.start)||!Number.isSafeInteger(c.end)||c.start<scheduled||c.start>scheduled+tolerance||c.end-c.start<60000||c.end-c.start>61000||c.end>e.recordedAt||!Array.isArray(c.events)||c.events.length>20000)return out("CAPTURE_RECEIPT_VETO");
 sessions.add(c.session);seen.add(c.rawHash);seen.add(c.manifestHash);
 let b=0,s=0,n=0,lastExit=-1;
 for(const x of c.events){
 if(!x||!Number.isSafeInteger(x.signalAt)||x.signalAt<c.start||x.signalAt>c.end||x.signalAt<=lastExit)return out("EVENT_TIME_VETO");
 if(x.status!=="QUOTE_PROXY"){missing++;lastExit=x.signalAt+6500;continue;}
 if(!Number.isSafeInteger(x.entryAt)||!Number.isSafeInteger(x.exitAt)||x.entryAt<x.signalAt+250||x.entryAt>x.signalAt+1000||x.exitAt<x.entryAt+5000||x.exitAt>x.entryAt+5500||x.exitAt>c.end||!Array.isArray(x.costs)||x.costs.length!==2||x.costs[0].bps!==5||x.costs[1].bps!==10||!Number.isFinite(x.costs[0].netBps)||!Number.isFinite(x.costs[1].netBps)||x.costs[1].netBps>=x.costs[0].netBps)return out("EVENT_ECONOMICS_VETO");
 lastExit=x.exitAt;n++;b+=x.costs[0].netBps;s+=x.costs[1].netBps;
 }
 if(!Number.isFinite(b)||!Number.isFinite(s))return out("NONFINITE_OUTCOME");
 events+=n;daily.push({scheduled,baseNetBps:b,stressNetBps:s,events:n});
 }
 const due=Array.from({length:plan.days},(_,i)=>plan.startDay+i*day+plan.offsetMs+receiptDelay).filter(t=>t<=asOf).length,stats={planHash,headHash:prev,recordedDays:entries.length,dueDays:due,plannedDays:plan.days,failedDays:failed,missingOutcomes:missing,completedEvents:events};
 if(entries.length!==due)return out("MISSING_OR_PREMATURE_DAILY_RECEIPT",stats);
 if(due<plan.days)return out("EXPERIMENT_NOT_COMPLETE",stats);
 if(failed||missing||events<100)return out("INSUFFICIENT_COMPLETE_EVIDENCE",stats);
 const base=daily.reduce((a,x)=>a+x.baseNetBps,0)/plan.days,stress=daily.reduce((a,x)=>a+x.stressNetBps,0)/plan.days;
 return out("EXTERNAL_INDEPENDENT_REVIEW_REQUIRED",{...stats,descriptiveDailyMeanBaseBps:base,descriptiveDailyMeanStressBps:stress,positiveEconomics:base>0&&stress>0,daily});
}
