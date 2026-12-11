import {exactCandleEvidence,type EvidenceBar} from "./veto-exact-candle-evidence.ts";
/** Validate the exact selected prefix or comparison interval without reading later prices. */
export function nativeInspectorWindow<T extends EvidenceBar>(rows:readonly T[],first:number,last:number,cutoff:number,span:number|null):T[]|null{
 if(span===null||!Number.isSafeInteger(span)||span<=0||first>last)return null;
 if(!exactCandleEvidence(rows,first,cutoff,span)||!exactCandleEvidence(rows,last,cutoff,span))return null;
 const a=rows.findIndex(r=>r.closeTime===first),b=rows.findIndex(r=>r.closeTime===last);
 if(a<0||b<a)return null;
 const slice=rows.slice(a,b+1),counts=new Map<number,number>();
 for(const r of rows)counts.set(r.closeTime,(counts.get(r.closeTime)??0)+1);
 if(!slice.every((r,i)=>counts.get(r.closeTime)===1&&exactCandleEvidence([r],r.closeTime,cutoff,span)!==null&&(i===0||r.openTime-slice[i-1]!.openTime===span&&r.closeTime>slice[i-1]!.closeTime)))return null;
 return slice;
}
export function nativeInspectorHistory<T extends EvidenceBar>(rows:readonly T[],time:number,cutoff:number,span:number|null):T[]|null{
 const i=rows.findIndex(r=>r.closeTime===time);
 if(i<20)return null;
 const slice=nativeInspectorWindow(rows,rows[i-20]!.closeTime,time,cutoff,span);
 return slice?.length===21?slice:null;
}
export function nativeInspectorRvol(history:readonly EvidenceBar[]|null):number|null{
 if(!history||history.length!==21)return null;
 const mean=history.slice(0,20).reduce((sum,r)=>sum+r.volume,0)/20;
 const ratio=history[20]!.volume/mean;
 return mean>0&&Number.isFinite(mean)&&Number.isFinite(ratio)&&ratio>=0?ratio:null;
}
