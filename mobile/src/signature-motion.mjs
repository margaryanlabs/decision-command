// Presentation-only: select one existing evidence receipt, never synthesize one.
export function evidenceTargetIndex(rows,number){
 if(!Array.isArray(rows)||!Number.isSafeInteger(number)||number<=0)return -1;
 return rows.findIndex(row=>row?.number===number);
}
export function observerPulseActive(state,active){
 return active===true&&state==="CHART_READY";
}

// Motion never turns archived or unvalidated content into a new receipt.
export function animateReceivedAnswer(turn,receivedId,active){
 return active===true&&!!turn?.reply&&!turn.archived&&typeof receivedId==='string'&&receivedId.length>0&&turn.id===receivedId;
}
// A reader who deliberately scrolls away is not forced to the latest answer.
export function followsLatest({height,top,client,threshold=96}){
 return [height,top,client,threshold].every(Number.isFinite)&&height>=0&&client>=0&&threshold>=0&&height-Math.max(0,top)-client<=threshold;
}
