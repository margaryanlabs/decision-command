/**
 * PAPER SOURCE INTEGRITY / observed server evidence only.
 *
 * Everything here describes the bounded last-240-mark dashboard snapshot,
 * never lifetime uptime, execution quality, or actual trading profitability.
 * No writes, no raw account identifiers, and no extrapolated prices.
 */
import {runMarkFresh,type PaperArenaRun} from "./paper-strategy-comparison.ts";
import {PAPER_FEE_BPS,PAPER_SLIPPAGE_BPS} from "./paper-session.ts";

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

/**
 * Costed passive *counterfactual*, not an executed or validated strategy.
 * Mirror the paper agent's fixed 19% per-entry sizing; leave 81% in cash.
 * On the first observed minute, hypothetically BUY with adverse slippage and
 * modeled fee; each later point asks what liquidation would yield after
 * additional adverse slippage and fee. No funding, depth or actual orders.
 *
 * This is explicitly a RECENT OBSERVED WINDOW benchmark — not lifetime ROI.
 */
export function paperPassiveReference(run:PaperArenaRun):{
  firstAt:number;lastAt:number;minutes:number;
  allocationPct:19;roundTripFeeBps:number;roundTripSlipBps:number;
  agentReturnPct:number;passiveReturnPct:number;relativePctPoints:number;
  rows:Array<{at:number;agent:number;passive:number}>;
}|null{
 const audit=diagnosePaperEvidence(run,Number.MAX_SAFE_INTEGER);
 // Use a source-only audit without age checking; future timestamps are
 // validated below independently and the resulting period is explicit.
 if(audit.invalidMarks||audit.duplicateMinutes)return null;
 const points=run.marks.map(m=>({
   at:Date.parse(m.slot),equity:m.equity_usd,price:m.price,
 })).sort((a,b)=>a.at-b.at);
 if(points.length<MIN_WINDOW||points.length>LIMIT)return null;
 let current:typeof points=[];
 for(const point of points){
   if(!finite(point.at)||point.at<=0||point.at%60_000!==0||
      !finite(point.price)||point.price<=0||
      !finite(point.equity)||point.equity<=0)return null;
   if(current.length&&point.at-current[current.length-1]!.at!==60_000)current=[];
   current.push(point);
 }
 const observed=current.slice(-LIMIT);
 if(observed.length<MIN_WINDOW)return null;
 const first=observed[0]!,last=observed.at(-1)!;
 const initial=first.equity;
 const stake=initial*.19;
 const fee=PAPER_FEE_BPS/10_000,slip=PAPER_SLIPPAGE_BPS/10_000;
 const quantity=(stake*(1-fee))/(first.price*(1+slip));
 if(!finite(quantity)||quantity<=0)return null;
 const rows=observed.map(m=>{
   const passiveValue=initial-stake+quantity*m.price*(1-slip)*(1-fee);
   return {at:m.at,agent:(m.equity/initial-1)*100,
     passive:(passiveValue/initial-1)*100};
 });
 if(rows.some(p=>!finite(p.passive)||!finite(p.agent)))return null;
 const recent=rows.at(-1)!;
 return {firstAt:first.at,lastAt:last.at,minutes:rows.length,
   allocationPct:19,roundTripFeeBps:2*PAPER_FEE_BPS,
   roundTripSlipBps:2*PAPER_SLIPPAGE_BPS,
   agentReturnPct:recent.agent,passiveReturnPct:recent.passive,
   relativePctPoints:recent.agent-recent.passive,rows};
}
