import {setTimeout as wait} from "node:timers/promises";

const host=process.env.VETO_CHARTS_PERPETUAL_WORKER_ORIGIN;
const token=process.env.VETO_CHARTS_PERPETUAL_WORKER_TOKEN;
const origin=host ? new URL(host) : null;
if(!origin||origin.protocol!=="https:"||origin.href!==origin.origin+"/"||
   origin.username||origin.password||!token||!/^[A-Za-z0-9_-]{48,256}$/.test(token)){
 console.error("Perpetual worker requires an HTTPS origin and a worker token");
 process.exit(1);
}
const url=new URL("/api/charts-perpetual-worker",origin);
const shutdown=new AbortController();
for(const signal of ["SIGTERM","SIGINT"])process.once(signal,()=>shutdown.abort());
let nextHeartbeat=0,failures=0;
while(!shutdown.signal.aborted){
 try{
  const response=await fetch(url,{
   method:"POST",headers:{Authorization:"Bearer "+token},redirect:"error",
   signal:AbortSignal.any([shutdown.signal,AbortSignal.timeout(20_000)]),
  });
  await response.body?.cancel();
  if(!response.ok)throw Error("Perpetual worker tick unavailable");
  failures=0;
  if(Date.now()>=nextHeartbeat){
   console.log("Perpetual worker heartbeat");
   nextHeartbeat=Date.now()+60_000;
  }
 }catch{
  if(shutdown.signal.aborted)break;
  failures++;
  if(failures===1||failures%10===0)console.error("Perpetual worker tick unavailable");
 }
 try{await wait(Math.min(60_000,5_000*(1+failures)),undefined,{signal:shutdown.signal});}catch{}
}
