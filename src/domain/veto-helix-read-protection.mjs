import {performance} from "node:perf_hooks";
const headers={"Cache-Control":"private, no-store","Vary":"Authorization","X-Content-Type-Options":"nosniff"};
const reply=(code,status,extra={})=>Response.json({code},{status,headers:{...headers,...extra}});
const range=(x,min,max)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
/** Per-instance protection, not a distributed limiter or interruptible SQLite execution. */
export function createHelixReadProtection({maxConcurrent=4,deadlineMs=8000,ownerBurst=6,ownerWindowMs=10000}={}){
 if(!range(maxConcurrent,1,8)||!range(deadlineMs,1,15000)||!range(ownerBurst,1,32)||!range(ownerWindowMs,1,60000))throw Error("INVALID_READ_PROTECTION");
 let active=0;const owners=new Map();
 function admitOwner(owner){
  const now=performance.now();
  for(const [key,times] of owners){const recent=times.filter(t=>now-t<ownerWindowMs);if(recent.length)owners.set(key,recent);else owners.delete(key);}
  const times=owners.get(owner)??[];
  if(times.length>=ownerBurst)return reply("OWNER_RATE_LIMIT",429,{"Retry-After":String(Math.max(1,Math.ceil((ownerWindowMs-(now-times[0]))/1000)))});
  if(!owners.has(owner)&&owners.size>=128)return reply("RATE_TRACKING_CAPACITY",503,{"Retry-After":"1"});
  owners.set(owner,[...times,now]);return null;
 }
 async function run(request,work){
  if(request.signal.aborted)return reply("REQUEST_ABORTED",408);
  if(active>=maxConcurrent)return reply("READ_CAPACITY",503,{"Retry-After":"1"});
  active++;const controller=new AbortController();let timer,abort;
  const expiresAt=performance.now()+deadlineMs;
  const expired=()=>performance.now()>=expiresAt;
  const deadline=()=>{controller.abort();return reply("READ_DEADLINE",504);};
  const stopped=new Promise(resolve=>{
   abort=()=>{controller.abort();resolve(reply("REQUEST_ABORTED",408));};
   request.signal.addEventListener("abort",abort,{once:true});
   timer=setTimeout(()=>resolve(deadline()),deadlineMs);
  });
  // Keep capacity until actual settlement, even if the client has already received an error.
  const result=Promise.resolve().then(()=>{
   // A client can abort after run() reserves a slot but before this microtask.
   // Do not start auth or charge an owner window for a retired request.
   if(controller.signal.aborted)return reply("REQUEST_ABORTED",408);
   if(expired())return deadline();
   return work({signal:controller.signal,admitOwner:owner=>controller.signal.aborted?reply("REQUEST_ABORTED",408):expired()?deadline():admitOwner(owner)});
  }).then(response=>request.signal.aborted?reply("REQUEST_ABORTED",408):expired()?deadline():response)
   .catch(()=>expired()?deadline():reply("UNAVAILABLE",503)).finally(()=>{active--;});
  try{return await Promise.race([result,stopped]);}finally{clearTimeout(timer);request.signal.removeEventListener("abort",abort);}
 }
 return Object.freeze({run});
}
