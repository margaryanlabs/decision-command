/** Read-only catalogue integrity. Never grants account or order authority. */
type Scope = {venue:string;segment:string;q:string;offset:number;limit:number};
type Page = Scope & {observedAt:string;total:number;complete:boolean;hasMore:boolean;items:readonly unknown[];liveExecutionAuthorized:false};
const record=(value:unknown):Record<string,unknown>|null=>value!==null&&typeof value==="object"&&!Array.isArray(value)?value as Record<string,unknown>:null;
export function validHelixCataloguePage(raw:unknown,scope:Scope,now=Date.now()):boolean {
  const page=record(raw);
  if(!page||page["ok"]!==true||page["venue"]!==scope.venue||page["segment"]!==scope.segment||page["q"]!==scope.q||page["offset"]!==scope.offset||page["limit"]!==scope.limit||page["liveExecutionAuthorized"]!==false)return false;
  const items=page["items"],total=page["total"],at=page["observedAt"];
  if(!Array.isArray(items)||typeof total!=="number"||!Number.isSafeInteger(total)||total<0||items.length!==Math.min(scope.limit,Math.max(0,total-scope.offset))||page["hasMore"]!==(scope.offset+items.length<total)||typeof page["complete"]!=="boolean"||typeof at!=="string")return false;
  const timestamp=Date.parse(at);
  if(!Number.isFinite(timestamp)||timestamp>now+60000||timestamp<=0)return false;
  const seen=new Set<string>();
  for(const item of items){
    const row=record(item),symbol=row?.["symbol"];
    if(!row||row["venue"]!==scope.venue||row["segment"]!==scope.segment||row["liveExecutionGrant"]!==false||typeof symbol!=="string"||!symbol||seen.has(symbol))return false;
    seen.add(symbol);
  }
  return true;
}
export function canAppendHelixCataloguePage(previous:Page,incoming:Page):boolean {
  return previous.hasMore&&previous.venue===incoming.venue&&previous.segment===incoming.segment&&previous.q===incoming.q&&previous.limit===incoming.limit&&previous.observedAt===incoming.observedAt&&previous.total===incoming.total&&previous.complete===incoming.complete&&incoming.offset===previous.offset+previous.items.length;
}
