/**
 * PAPER SOURCE INTEGRITY / observed server evidence only.
 *
 * Everything here describes the bounded last-240-mark dashboard snapshot,
 * never lifetime uptime, execution quality, or actual trading profitability.
 * No writes, no raw account identifiers, and no extrapolated prices.
 */
import {runMarkFresh,type PaperArenaRun} from "./paper-strategy-comparison.ts";

export type PaperEvidenceStatus=
  "NO_MARKS"|"INVALID_MARKS"|"SOURCE_LAG"|"STALE_RUNNING"|
  "GAPPED_WINDOW"|"WARMING_UP"|"OBSERVED"|"INACTIVE_HISTORY";
export type PaperEvidenceDiagnostic={
  status:PaperEvidenceStatus;
  observedMinutes:number;
  missingMinutes:number;
  duplicateMinutes:number;
  invalidMarks:number;
  lastMarkAt:number|null;
  firstMarkAt:number|null;
  coveragePct:number|null;
  sampleCapped:boolean;
  freshTick:boolean;
  latestMarkFresh:boolean;
  decisionCounts:Record<"WAIT"|"BUY"|"CLOSE"|"BLOCKED",number>;
};
const finite=(x:unknown):x is number=>typeof x==="number"&&Number.isFinite(x);
const LIMIT=240;
const MIN_WINDOW=30;

/** Transparent observed-minute audit. Missing minutes remain missing. */
export function diagnosePaperEvidence(run:PaperArenaRun,now:number):PaperEvidenceDiagnostic{
 const unique=new Set<number>();
 const counts={WAIT:0,BUY:0,CLOSE:0,BLOCKED:0};
 let invalidMarks=0,duplicateMinutes=0;
 for(const m of run.marks){
   const at=Date.parse(m.slot);
   if(!finite(at)||at<=0||at%60_000!==0||at>now+5000||
     !finite(m.equity_usd)||m.equity_usd<=0||
     !finite(m.price)||m.price<=0){
     invalidMarks++;continue;
   }
   if(unique.has(at)){duplicateMinutes++;continue;}
   unique.add(at);
   if(m.decision==="WAIT"||m.decision==="BUY"||
      m.decision==="CLOSE"||m.decision==="BLOCKED"){
     counts[m.decision]++;
   }
 }
 const sorted=[...unique].sort((a,b)=>a-b);
 const earliest=sorted[0]??null,latest=sorted.at(-1)??null;
 const expected=earliest!==null&&latest!==null?
   Math.floor((latest-earliest)/60_000)+1:0;
 const missingMinutes=Math.max(0,expected-sorted.length);
 const coveragePct=expected>0?sorted.length/expected*100:null;
 const lastTick=Date.parse(run.last_tick??"");
 const tickFresh=runMarkFresh(run,now);
 const markFresh=latest!==null&&latest<=now+5000&&now-latest>=-5000&&now-latest<180_000;
 const sourceLag=tickFresh&&latest!==null&&finite(lastTick)&&lastTick-latest>90_000;
 let status:PaperEvidenceStatus;
 if(invalidMarks||duplicateMinutes)status="INVALID_MARKS";
 else if(!sorted.length)status="NO_MARKS";
 else if(sourceLag)status="SOURCE_LAG";
 else if(run.status!=="RUNNING")status="INACTIVE_HISTORY";
 else if(!tickFresh||!markFresh)status="STALE_RUNNING";
 else if(missingMinutes>0)status="GAPPED_WINDOW";
 else if(sorted.length<MIN_WINDOW)status="WARMING_UP";
 else status="OBSERVED";
 return {
   status,observedMinutes:sorted.length,missingMinutes,duplicateMinutes,
   invalidMarks,lastMarkAt:latest,firstMarkAt:earliest,
   coveragePct,sampleCapped:run.marks.length>=LIMIT,
   freshTick:tickFresh,latestMarkFresh:markFresh,decisionCounts:counts,
 };
}
