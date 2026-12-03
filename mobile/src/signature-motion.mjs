// Presentation-only: select one existing evidence receipt, never synthesize one.
export function evidenceTargetIndex(rows,number){
 if(!Array.isArray(rows)||!Number.isSafeInteger(number)||number<=0)return -1;
 return rows.findIndex(row=>row?.number===number);
}
export function observerPulseActive(state,active){
 return active===true&&state==="CHART_READY";
}
