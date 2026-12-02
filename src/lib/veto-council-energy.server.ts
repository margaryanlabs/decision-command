import "@tanstack/react-start/server-only";
import {createHash} from "node:crypto";
import {ASSETS} from "../domain/asset-catalog";
import {researchInstrument} from "../domain/veto-global-instrument-registry";
import {v3RightsAdmission} from "../domain/veto-ai-v3-data-rights";
import {projectCurrentEnergy} from "../domain/veto-financial-energy-research";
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

/** Current capture only. Reuse existing bounded cache, not another acquisition path. */
export async function energyV3CurrentContext(symbol:EnergySymbol){
 const rights=v3RightsAdmission("EIA_FRED_SPOT",process.env,Date.now());
 if(!rights.allowed||!Object.hasOwn(ENERGY_SERIES,symbol))return null;
 const asset=Object.hasOwn(ASSETS,symbol)?ASSETS[symbol]:null;
 const instrument=asset?researchInstrument(asset):null;
 if(!instrument||instrument.kind!=="commodity_reference"||instrument.id!=="commodity_reference:"+symbol)return null;
 const snapshot=await load(symbol,Date.now());
 const now=Date.now(),current=v3RightsAdmission("EIA_FRED_SPOT",process.env,now);
 if(!current.allowed||current.reviewId!==rights.reviewId||!snapshot)return null;
 const rawHash=createHash("sha256").update(snapshot.csv,"utf8").digest("hex");
 const receiptId=createHash("sha256").update(JSON.stringify(["energy-current-capture-v1",instrument.id,snapshot.retrievedAt,rawHash])).digest("hex");
 return projectCurrentEnergy(instrument,snapshot.csv,snapshot.retrievedAt,receiptId,now);
}
