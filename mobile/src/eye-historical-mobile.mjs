import {settleOnAbort} from "./abortable-request.mjs";
// Read-only mobile transport for the existing public EYE historical analogue API.
const allowed=new Set(['BTC','ETH','SOL']);
export async function readHistoricalAnalog(fetcher,decode,symbol,signal,clock=Date.now){
 if(!allowed.has(symbol)||signal?.aborted||typeof fetcher!=='function'||typeof decode!=='function')return null;
 try{
 const admitted=await settleOnAbort(signal,async()=>{
  const response=await fetcher('https://vetointelligence.com/api/eye-historical-analogs?symbol='+symbol,{method:'GET',credentials:'omit',redirect:'error',cache:'no-store',headers:{Accept:'application/json'},signal});
  if(signal?.aborted||response.status!==200)return null;
  const body=await response.text();
  if(signal?.aborted||typeof body!=='string'||body.length>100000)return null;
  const result=decode(JSON.parse(body),symbol,clock());
  if(signal?.aborted||result?.symbol!==symbol||result.source!=='Hyperliquid'||result.instrumentType!=='PERPETUAL')return null;
  return result;
 });
 return signal?.aborted?null:admitted;
 }catch{return null}
}
