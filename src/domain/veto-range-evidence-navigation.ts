import {exactCandleEvidence,type ExactCandleEvidence,type EvidenceBar} from "./veto-exact-candle-evidence.ts";
import type {RangeReport} from "./veto-copilot-selected-range.ts";
import type {ChartViewport} from "./chart-viewport.ts";
export type RangeEvidenceRequest=Readonly<{scope:string;nonce:number;bar:ExactCandleEvidence}>;
const sameBar=(a:ExactCandleEvidence,b:ExactCandleEvidence)=>a.openTime===b.openTime&&a.closeTime===b.closeTime&&a.open===b.open&&a.high===b.high&&a.low===b.low&&a.close===b.close&&a.volume===b.volume;
/** Only receipts issued by this active report may initiate a chart jump. */
export function planRangeEvidenceNavigation(rows:readonly EvidenceBar[],visible:readonly EvidenceBar[],viewport:ChartViewport,report:RangeReport|null,scope:string|null,bar:ExactCandleEvidence,cutoff:number,span:number|null,nonce:number):{request:RangeEvidenceRequest;viewport:ChartViewport}|null{
 if(!report||!scope||report.scope!==scope||!Number.isSafeInteger(nonce)||nonce<1||bar.closeTime<report.first||bar.closeTime>report.last)return null;
 const s=report.structure;
 const issued=s&&(s.events.some(e=>e.evidence!==null&&[e.evidence.pivot,e.evidence.confirmation,e.evidence.event].includes(bar))||s.failedBreaks.some(e=>e.breakCandle===bar||e.returnCandle===bar));
 if(!issued)return null;
 const current=exactCandleEvidence(rows,bar.closeTime,cutoff,span);
 if(!current||!sameBar(bar,current))return null;
 const request=Object.freeze({scope,nonce,bar:current});
 if(visible.some(b=>b.closeTime===bar.closeTime))return {request,viewport};
 const i=rows.findIndex(b=>b.closeTime===bar.closeTime);
 const end=Math.min(rows.length-1,i+5);
 const endTime=rows[end]?.closeTime;
 if(endTime==null||!Number.isSafeInteger(endTime)||endTime>=cutoff||endTime<bar.closeTime)return null;
 const count=Math.min(Math.max(20,rows.length),Math.max(20,Number.isFinite(viewport.count)?Math.round(viewport.count):120));
 // Explicit historical end; never advance replay or introduce empty future slots.
 return {request,viewport:{count,endTime}};
}
/** Renderer consumes once, only when the exact receipt is still visible and unchanged. */
export function resolveRangeEvidencePin(request:RangeEvidenceRequest,scope:string|null,rows:readonly EvidenceBar[],visibleStart:number,visibleEnd:number,cutoff:number,span:number|null):number|null{
 if(!scope||request.scope!==scope||!Number.isInteger(visibleStart)||!Number.isInteger(visibleEnd)||visibleStart<0||visibleEnd<visibleStart||visibleEnd>=rows.length)return null;
 const actual=exactCandleEvidence(rows,request.bar.closeTime,cutoff,span);
 if(!actual||!sameBar(actual,request.bar))return null;
 const index=rows.findIndex(b=>b.closeTime===actual.closeTime);
 return index>=visibleStart&&index<=visibleEnd?actual.closeTime:null;
}
