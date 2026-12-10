/** A selection is scoped to the currently visible, validated receipt index.
 * No fallback to a hidden, stale, or unrelated receipt. */
export function resolveLibrarySelection<T extends {receipt_id:string}>(visible:readonly T[]|null,id:string|null):T|null{
 if(!visible||!id)return null;
 return visible.find(row=>row.receipt_id===id)??null;
}
export function libraryReceiptStatus(row:{outcomes:readonly {result:string}[]}):"PENDING"|"ASSESSED"|"CENSORED"|"MIXED"{
 if(!row.outcomes.length)return "PENDING";
 const censored=row.outcomes.some(o=>o.result==="CENSORED");
 const assessed=row.outcomes.some(o=>o.result!=="CENSORED");
 return censored?(assessed?"MIXED":"CENSORED"):"ASSESSED";
}
