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
 return Math.max(0,backoffRemaining,interrupted?0:normalDelay);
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
