import "@tanstack/react-start/server-only";
import {ENERGY_SERIES,energyReceipts,energyHistory,type EnergySymbol} from "../domain/veto-council-energy";
type EnergySnapshot={csv:string;retrievedAt:number};
const cache=new Map<EnergySymbol,EnergySnapshot&{until:number}>();
const pending=new Map<EnergySymbol,Promise<EnergySnapshot|null>>();
const retryAfter=new Map<EnergySymbol,number>();
async function load(symbol:EnergySymbol,now:number):Promise<EnergySnapshot|null>{
  const prior=cache.get(symbol);
  if(prior&&prior.until>now)return prior;
  const current=pending.get(symbol);if(current)return current;
  if((retryAfter.get(symbol)??0)>now)return null;
  const task=(async()=>{
    try{
      const query=new URLSearchParams({id:ENERGY_SERIES[symbol].id,cosd:new Date(now-100*86400000).toISOString().slice(0,10),coed:new Date(now).toISOString().slice(0,10)});
      const res=await fetch("https://fred.stlouisfed.org/graph/fredgraph.csv?"+query,{headers:{Accept:"text/csv"},redirect:"error",signal:AbortSignal.timeout(9000)});
      if(!res.ok||!res.body||Number(res.headers.get("content-length"))>100000){await res.body?.cancel();return null;}
      const reader=res.body.getReader(),decoder=new TextDecoder("utf-8",{fatal:true});let body="",bytes=0;
      try{
        while(true){const chunk=await reader.read();if(chunk.done)break;bytes+=chunk.value.byteLength;if(bytes>100000)return null;body+=decoder.decode(chunk.value,{stream:true});}
        body+=decoder.decode();
      }finally{await reader.cancel().catch(()=>undefined);reader.releaseLock();}
      if(energyReceipts(body,symbol,Date.now())[0]?.status!=="OBSERVED")return null;
      const retrievedAt=Date.now();
      const snapshot={csv:body,retrievedAt};
      cache.set(symbol,{until:retrievedAt+900000,...snapshot});return snapshot;
    }catch{return null;}
  })().then(snapshot=>{if(snapshot)retryAfter.delete(symbol);else retryAfter.set(symbol,Date.now()+60000);return snapshot;}).finally(()=>pending.delete(symbol));
  pending.set(symbol,task);return task;
}
export async function councilEnergyResearch(symbol:EnergySymbol){
  const snapshot=await load(symbol,Date.now());
  return energyReceipts(snapshot?.csv??null,symbol,Date.now()).map(row=>row.status==="OBSERVED"&&snapshot?{...row,retrievedAt:new Date(snapshot.retrievedAt).toISOString()}:row);
}

export async function eyeEnergySnapshot(symbol:EnergySymbol){
  const snapshot=await load(symbol,Date.now()),now=Date.now();
  const receipts=energyReceipts(snapshot?.csv??null,symbol,now).map(row=>row.status==="OBSERVED"&&snapshot?{...row,retrievedAt:new Date(snapshot.retrievedAt).toISOString()}:row);
  const history=energyHistory(snapshot?.csv??null,symbol,now)?.slice(-90).map(row=>({date:row.date,close:row.price}))??[];
  return {receipts,history};
}
