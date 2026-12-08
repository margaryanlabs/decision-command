import {observeSentinelLiquidity} from './veto-sentinel-liquidity.mjs';
const URL='https://api.hyperliquid.xyz/info',TIMEOUT=6500,MAX_BYTES=65536;
const stamp=x=>Number.isSafeInteger(x)&&x>0;
const symbolOk=x=>typeof x==='string'&&/^[A-Za-z0-9_][A-Za-z0-9_-]{0,21}$/.test(x);
const denied=reason=>({component:'LCX',source:'Hyperliquid/l2Book',status:'UNAVAILABLE',reason,observation:null,admission:'NOT_ADMITTED',rightsStatus:'UNREVIEWED',providerAttested:false,score:null,probability:null,tradeAuthorized:false});
// Trusted server-side caller supplies an already obtained Eye tape. No public route.
function eligible(report,symbol,now){
 if(!report||report.source!=='Hyperliquid'||report.upstreamStatus!=='CURRENT'||!['READY','PARTIAL'].includes(report.status)||!stamp(report.observedAt)||report.observedAt>now||now-report.observedAt>180000||!Array.isArray(report.markets)||report.markets.length<1||report.markets.length>60)return false;
 const names=report.markets.map(m=>m?.symbol);
 return names.every(symbolOk)&&new Set(names).size===names.length&&names.includes(symbol);
}
async function boundedText(response){
 const length=response.headers.get('content-length');
 if(length!==null&&(!/^\d+$/.test(length)||Number(length)>MAX_BYTES))throw Error('PAYLOAD_LIMIT');
 if(!response.body)throw Error('MISSING_BODY');
 const reader=response.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});let size=0,text='';
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>MAX_BYTES)throw Error('PAYLOAD_LIMIT');text+=decoder.decode(value,{stream:true});}return text+decoder.decode();}
 catch(e){try{await reader.cancel();}catch{}throw e;}finally{reader.releaseLock();}
}
/** QA only; one instance per process recommended. No cache, polling or credential use. */
export function createSentinelLiquidityAcquisition({env={},fetcher,clock=Date.now}={}){
 const active=new Map();let starts=[],lastClock=0;
 const enabled=()=>['development','test'].includes(env.NODE_ENV)&&env.VETO_SENTINEL_L2_MODE==='LOCAL_QA'&&env.VETO_SENTINEL_L2_ENABLED==='true';
 return {async read(symbol,report){
  if(!enabled()||typeof fetcher!=='function')return denied('QA_DISABLED');
  const now=clock();if(!stamp(now)||now<lastClock)return denied('INVALID_CLOCK');lastClock=now;
  if(!symbolOk(symbol)||!eligible(report,symbol,now))return denied('INSTRUMENT_NOT_ADMITTED');
  if(active.has(symbol))return active.get(symbol);
  starts=starts.filter(t=>now-t<10000);
  if(active.size>=2||starts.length>=4)return denied('LOCAL_LIMIT');
  starts.push(now);
  const job=(async()=>{
   try{
    const response=await fetcher(URL,{method:'POST',headers:{'content-type':'application/json','accept':'application/json'},body:JSON.stringify({type:'l2Book',coin:symbol}),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(TIMEOUT)});
    if(!response.ok)return denied('UPSTREAM_HTTP');
    const text=await boundedText(response),receivedAt=clock();
    if(!enabled())return denied('QA_DISABLED');
    if(!eligible(report,symbol,receivedAt))return denied('INSTRUMENT_NOT_ADMITTED');
    return observeSentinelLiquidity(text,symbol,now,receivedAt,receivedAt);
   }catch{return denied('UPSTREAM_UNAVAILABLE');}
  })();
  active.set(symbol,job);
  try{return await job;}finally{active.delete(symbol);}
 }};
}
