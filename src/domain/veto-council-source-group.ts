/** Isolate slow or failed research groups without losing the requested evidence schema. */
export async function settleCouncilGroup<T>(load:()=>Promise<T>,fallback:T,timeoutMs=22000):Promise<T>{
  let timer:ReturnType<typeof setTimeout>|undefined;
  try{
    return await Promise.race([
      Promise.resolve().then(load).catch(()=>fallback),
      new Promise<T>(resolve=>{timer=setTimeout(()=>resolve(fallback),timeoutMs);}),
    ]);
  }finally{if(timer!==undefined)clearTimeout(timer);}
}
export function unavailableCouncilRows<const T extends string>(ids:readonly T[],source:string){
  return ids.map(id=>({id,status:"UNAVAILABLE" as const,source,sourceUrl:null,period:null,retrievedAt:null,value:null,unit:null,detail:null}));
}
