// Q045A: structural validation only, not source authentication or release admission.
import {validationAdmission} from "../q011f/validation.mjs";
import {dailyInterval} from "../q015e/inference.mjs";
const D=86400000,START=Date.UTC(2027,0,1),END=Date.UTC(2027,3,1);
const hex=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
const finite=x=>typeof x==="number"&&Number.isFinite(x);
const out=(reason,extra={})=>({status:"WAIT",reason,...extra,independentValidation:false,sourceAuthentication:"NOT_ATTESTED",selectedStrategy:null,alphaAuthorized:false,paperAuthorized:false,liveAuthorized:false});
export const WINDOW=Object.freeze({start:START,end:END,days:90,observationPilotStart:Date.UTC(2026,11,6)});
export function validationReadiness(input,asOf){
 if(!Number.isSafeInteger(asOf)||asOf<1e12)return out("INVALID_CLOCK");
 if(!input||!input.candidate||!input.plan)return out("NO_LOCKED_CANDIDATE");
 const {candidate,plan,rows,receipt}=input;
 if(candidate.id!=="HELIX_ADAPTIVE_CRISIS"||typeof candidate.version!=="string"||!candidate.version||plan.start!==START||plan.end!==END||!Number.isSafeInteger(plan.lockedAt)||plan.lockedAt<1e12||plan.lockedAt>=WINDOW.observationPilotStart||plan.lockedAt>asOf||!["protocolHash","baselineHash","challengerHash","costModelHash","sourceManifestHash"].every(k=>hex(plan[k]))||plan.baselineHash===plan.challengerHash||plan.noRetuning!==true)return out("INVALID_OR_LATE_PLAN");
 if(asOf<END)return out("PROSPECTIVE_WINDOW_INCOMPLETE");
 if(!receipt||receipt.baselineHash!==plan.baselineHash||receipt.challengerHash!==plan.challengerHash||receipt.protocolHash!==plan.protocolHash||receipt.costModelHash!==plan.costModelHash||receipt.sourceManifestHash!==plan.sourceManifestHash||receipt.start!==START||receipt.end!==END||receipt.lockedAt!==plan.lockedAt||receipt.familySize!==6||receipt.stressBps<38)return out("RECEIPT_PLAN_MISMATCH");
 if(!Array.isArray(rows)||rows.length!==90||!finite(plan.initialEquity)||plan.initialEquity<=0)return out("DAILY_COVERAGE_MISSING");
 const arms=["baseline","challenger"],regimes={UP:0,DOWN:0,RANGE:0,TRANSITION:0},daily={baseline:[],challenger:[],delta:[]},baseDaily=[],prev={baseline:{base:plan.initialEquity,stress:plan.initialEquity},challenger:{base:plan.initialEquity,stress:plan.initialEquity}};
 let count=0;const peaks={baseline:{base:plan.initialEquity,stress:plan.initialEquity},challenger:{base:plan.initialEquity,stress:plan.initialEquity}},closeDD={baseline:0,challenger:0};
 for(let i=0;i<rows.length;i++){
  const r=rows[i],at=START+i*D;
  if(!r||r.at!==at||r.scope!=="BINANCE_USDM:BTCUSDT"||r.coverage!=="COMPLETE"||r.slots!==24||r.sourceClocksVerified!==true||r.costsReconciled!==true||r.pathVerified!==true||!Object.hasOwn(regimes,r.regime)||!hex(r.evidenceHash))return out("DAILY_EVIDENCE_VETO",{day:i});
  regimes[r.regime]++;
  for(const k of arms){
   const a=r[k],p=prev[k];
   if(!a||!Number.isSafeInteger(a.closedEvents)||a.closedEvents<0||![a.baseOpen,a.baseClose,a.stressOpen,a.stressClose].every(x=>finite(x)&&x>0)||a.baseOpen!==p.base||a.stressOpen!==p.stress||a.riskBreach!==false||a.nonoverlap!==true)return out("ARM_LEDGER_VETO",{day:i,arm:k});
   const net=(a.stressClose-a.stressOpen)/plan.initialEquity*10000;
   if(!finite(net))return out("NONFINITE_PNL");
   daily[k].push(net);
   if(k==="challenger"){count+=a.closedEvents;baseDaily.push((a.baseClose-a.baseOpen)/plan.initialEquity*10000);}
   for(const [mode,value] of [["base",a.baseClose],["stress",a.stressClose]]){peaks[k][mode]=Math.max(peaks[k][mode],value);closeDD[k]=Math.max(closeDD[k],100*(1-value/peaks[k][mode]));}
   prev[k]={base:a.baseClose,stress:a.stressClose};
  }
  daily.delta.push(daily.challenger.at(-1)-daily.baseline.at(-1));
 }
 if(new Set(rows.map(r=>r.evidenceHash)).size!==90)return out("DUPLICATE_DAILY_EVIDENCE");
 if(!Number.isSafeInteger(count)||count!==receipt.closedEvents)return out("EVENT_COUNT_MISMATCH");
 const dd=receipt.drawdown;
 if(!dd||!arms.every(k=>finite(dd[k])&&dd[k]>=0&&dd[k]<=6&&dd[k]+1e-9>=closeDD[k])||dd.challenger>dd.baseline||receipt.maxMarkedDrawdownPct!==dd.challenger)return out("PEAK_DRAWDOWN_VETO");
 const stress=dailyInterval(daily.challenger),delta=dailyInterval(daily.delta),baseMean=baseDaily.reduce((a,b)=>a+b,0)/90;
 if(!stress||!delta||!finite(baseMean))return out("DEGENERATE_OR_INVALID_INFERENCE");
 const near=(a,b)=>finite(a)&&Math.abs(a-b)<=1e-7;
 // Q011F expects event means; do not pass daily values as event statistics.
 const original=validationAdmission(candidate,receipt);
 if(original.reason!=="EXTERNAL_VERIFICATION_REQUIRED")return out("ORIGINAL_VALIDATION_VETO",{original});
 if(!near(receipt.dailyBaseMeanBps,baseMean)||!near(receipt.dailyStressMeanBps,stress.meanDailyBps)||!near(receipt.dailyStressLowerBps,stress.adjustedLowerDailyBps)||!near(receipt.dailyDeltaLowerBps,delta.adjustedLowerDailyBps))return out("DAILY_INFERENCE_MISMATCH");
 const diagnostics={regimes,closedEvents:count,baseMean,stress,delta,drawdown:dd,closeDrawdownLowerBound:closeDD};
 if(baseMean<=0||stress.meanDailyBps<=0||stress.adjustedLowerDailyBps<=0||delta.meanDailyBps<=0||delta.adjustedLowerDailyBps<=0)return out("NO_INCREMENTAL_ECONOMIC_EVIDENCE",{diagnostics});
 return out("EXTERNAL_AUTHENTICATION_AND_REVIEW_REQUIRED",{diagnostics,original});
}
