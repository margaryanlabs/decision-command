/**
 * VETO Charts V202 — keep unresolved exchange orders visible ahead of the
 * last 50 terminal history records. The server is responsible for authenticated
 * owner and TESTNET filtering before calling this pure presentation policy.
 * No order submission, funds or database privileges live in this module.
 */
export const PENDING_EXCHANGE_STATES=[
 "RESERVED","DISPATCHING","ACKNOWLEDGED","UNKNOWN","OPEN","PARTIALLY_FILLED",
] as const;

export type ExchangeLedgerDisplayRow={
 client_order_id:string;state:string;
};

export function mergeExchangeLedgerForDisplay<T extends ExchangeLedgerDisplayRow>(
 pending:readonly T[],recent:readonly T[],pendingCap=200,
):{orders:T[];pendingHistoryTruncated:boolean}{
 if(!Number.isSafeInteger(pendingCap)||pendingCap<1)
  return {orders:[],pendingHistoryTruncated:true};
 const unique=new Map<string,T>();
 const open=new Set<string>(PENDING_EXCHANGE_STATES);
 // By request contract: pending is owner-scoped, earliest-first; first
 // occurrence wins. A stale duplicate in recent cannot hide UNKNOWN.
 for(const row of pending.slice(0,pendingCap)){
  if(row&&typeof row.client_order_id==="string"&&open.has(row.state))
   unique.set(row.client_order_id,row);
 }
 for(const row of recent){
  if(row&&typeof row.client_order_id==="string"&&!unique.has(row.client_order_id))
   unique.set(row.client_order_id,row);
 }
 // cap-sized pages may conceal more rows: conservative "not complete" flag.
 return {orders:[...unique.values()],
  pendingHistoryTruncated:pending.length>=pendingCap};
}
