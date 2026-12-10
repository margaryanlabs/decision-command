/** Exact observed OHLCV receipt. No nearest-time matching, inference or network. */
export type EvidenceBar=Readonly<{openTime:number;closeTime:number;open:number;high:number;low:number;close:number;volume:number}>;
export type ExactCandleEvidence=Readonly<EvidenceBar>;
export function exactCandleEvidence(rows:readonly EvidenceBar[],time:number,cutoff:number,span:number|null):ExactCandleEvidence|null{
 if(!Number.isSafeInteger(time)||!Number.isSafeInteger(cutoff)||time>=cutoff||span===null||!Number.isSafeInteger(span)||span<=0)return null;
 const matches=rows.filter(b=>b.closeTime===time);
 if(matches.length!==1)return null;
 const b=matches[0]!;
 if(!Number.isSafeInteger(b.openTime)||b.openTime<0||b.closeTime<b.openTime||
  (b.closeTime-b.openTime!==span-1&&b.closeTime-b.openTime!==span)||
  ![b.open,b.high,b.low,b.close].every(v=>Number.isFinite(v)&&v>0)||
  b.high<Math.max(b.open,b.close,b.low)||b.low>Math.min(b.open,b.close)||!Number.isFinite(b.volume)||b.volume<0)return null;
 return Object.freeze({openTime:b.openTime,closeTime:b.closeTime,open:b.open,high:b.high,low:b.low,close:b.close,volume:b.volume});
}
export type EventEvidence=Readonly<{pivot:ExactCandleEvidence;confirmation:ExactCandleEvidence;event:ExactCandleEvidence}>;
/** Require three actual intervening closed bars and matching anchor/event prices. */
export function exactStructureEvidence(rows:readonly EvidenceBar[],event:{kind:string;time:number;close:number;pivotTime:number;pivotConfirmedAt:number;pivotPrice:number},cutoff:number,span:number|null):EventEvidence|null{
 if(!["BOS_UP","BOS_DOWN","SHIFT_CANDIDATE_UP","SHIFT_CANDIDATE_DOWN"].includes(event.kind)||event.pivotTime>=event.pivotConfirmedAt||event.pivotConfirmedAt>=event.time)return null;
 const pivot=exactCandleEvidence(rows,event.pivotTime,cutoff,span),confirmation=exactCandleEvidence(rows,event.pivotConfirmedAt,cutoff,span),bar=exactCandleEvidence(rows,event.time,cutoff,span);
 if(!pivot||!confirmation||!bar||span===null||bar.close!==event.close||event.pivotPrice!==(event.kind.endsWith("UP")?pivot.high:pivot.low))return null;
 const index=rows.findIndex(b=>b.closeTime===pivot.closeTime);
 const wing=rows.slice(index-3,index+4);
 if(index<3||wing.length!==7||wing[6]?.closeTime!==confirmation.closeTime||!wing.every((b,i)=>exactCandleEvidence(rows,b.closeTime,cutoff,span)!==null&&(i===0||b.openTime-wing[i-1]!.openTime===span)))return null;
 if(!wing.every((b,i)=>i===3||(event.kind.endsWith("UP")?b.high<pivot.high:b.low>pivot.low)))return null;
 return Object.freeze({pivot,confirmation,event:bar});
}
