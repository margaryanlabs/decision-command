import {settleOnAbort} from "./abortable-request.mjs";
const assets=['BTC','ETH','SOL'];
export async function readRelationship(fetcher,verify,base,peer,signal,clock=Date.now){
 if(!assets.includes(base)||!assets.includes(peer)||base===peer||signal?.aborted)return null;
 try{
 const admitted=await settleOnAbort(signal,async()=>{
  const r=await fetcher('https://vetointelligence.com/api/eye-cross-market-relationship?base='+base+'&peer='+peer,{method:'GET',credentials:'omit',redirect:'error',cache:'no-store',headers:{Accept:'application/json'},signal});
  if(signal?.aborted||r.status!==200)return null;
  const body=await r.text();
  if(signal?.aborted||typeof body!=='string'||body.length>50000)return null;
  const v=verify(JSON.parse(body),base,peer,clock());
  if(signal?.aborted||v?.base!==base||v.peer!==peer||v.source!=='Hyperliquid'||v.instrumentType!=='PERPETUAL')return null;
  return v;
 });
 return signal?.aborted?null:admitted;
 }catch{return null}
}
