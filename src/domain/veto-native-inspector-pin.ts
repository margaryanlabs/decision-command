import {exactCandleEvidence,type EvidenceBar} from "./veto-exact-candle-evidence.ts";
export type NativeInspectorPin=Readonly<{scope:string;time:number}>;
/** Selection belongs to the exact admitted source slice, not a renderer mount. */
export function nativeInspectorPin(scope:string|null,time:number,blocked:boolean):NativeInspectorPin|null{
 return scope&&!blocked&&Number.isSafeInteger(time)?{scope,time}:null;
}
export function nativeInspectorReceipt(rows:readonly EvidenceBar[],pin:NativeInspectorPin|null,scope:string|null,visibleTime:number|null,cutoff:number,span:number|null,blocked:boolean){
 if(blocked||!scope||!pin||pin.scope!==scope||pin.time!==visibleTime)return null;
 return exactCandleEvidence(rows,pin.time,cutoff,span);
}
