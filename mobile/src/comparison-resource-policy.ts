/** Presentation/runtime policy only; the original source planner owns identities. */
export type ComparisonOwnerSource={kind:string;leader:number|null};
export function comparisonOwnerDemand(sources:readonly ComparisonOwnerSource[],active:boolean,expandedPane:number|null):Set<number>{
 const owners=new Set<number>();
 if(!active)return owners;
 const isolated=expandedPane!==null&&Number.isInteger(expandedPane)&&expandedPane>=0&&expandedPane<=sources.length;
 if(isolated){
  if(expandedPane===0)return owners;
  const source=sources[expandedPane-1];
  const leader=source?.leader;
  if((source?.kind==='FETCH'||source?.kind==='SHARED')&&leader!==null&&leader!==undefined&&Number.isInteger(leader)&&sources[leader]?.kind==='FETCH')owners.add(leader);
  return owners;
 }
 sources.forEach((source,index)=>{if(source.kind==='FETCH')owners.add(index);});
 return owners;
}
/** null means wait for a visibility/connectivity event, not a periodic timer. */
export function comparisonPollDelay(visible:boolean,online:boolean,interrupted:boolean,normalDelay:number,backoffRemaining:number):number|null{
 if(!visible||!online)return null;
 const cadence=Number.isFinite(normalDelay)?Math.max(1000,normalDelay):15000;
 const backoff=Number.isFinite(backoffRemaining)?Math.max(0,backoffRemaining):0;
 return Math.max(backoff,interrupted?0:cadence);
}

// Merge only fields changed by the originating pane action. A callback from
// a retired market/interval must not overwrite a newer scope or another pane.
type ComparisonPaneState={market:string|null;interval:string;end?:number;bars?:number;study?:string;viewCount?:number;futureBars?:number};
export function mergeComparisonPane<T extends ComparisonPaneState>(current:T,expected:T,next:T):T{
 if(current.market!==expected.market||current.interval!==expected.interval)return current;
 const patch:Partial<ComparisonPaneState>={};
 for(const key of ['market','interval','end','bars','study','viewCount','futureBars'] as const){
  if(!Object.is(expected[key],next[key]))Object.assign(patch,{[key]:next[key]});
 }
 if(next.market!==expected.market||next.interval!==expected.interval){patch.end=undefined;patch.futureBars=undefined;}
 if(!Object.keys(patch).length)return current;
 return Object.assign({},current,patch);
}

// Provider limits survive interval, market and history-depth changes for one mounted owner.
// This is not a global quota coordinator across independent owners or tabs.
export function comparisonProviderKey(symbol:string):string{
 return symbol.startsWith('BINANCE:')?'binance':'hyperliquid';
}
export function comparisonProviderBackoff(limits:ReadonlyMap<string,number>,symbol:string,now:number):number{
 const until=limits.get(comparisonProviderKey(symbol));
 return typeof until==='number'&&Number.isFinite(until)&&Number.isFinite(now)&&until>now?until:0;
}
export function recordComparisonBackoff(limits:Map<string,number>,symbol:string,code:string,now:number):number{
 if(!Number.isFinite(now)||!['429','451'].includes(code))return comparisonProviderBackoff(limits,symbol,now);
 const key=comparisonProviderKey(symbol),until=Math.max(comparisonProviderBackoff(limits,symbol,now),now+(code==='429'?120000:300000));
 limits.set(key,until);return until;
}
