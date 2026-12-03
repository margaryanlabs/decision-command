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
