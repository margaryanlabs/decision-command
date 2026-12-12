// Explicit local opt-in, Node >=22.4; no credentials, orders, or automatic deployment.
import {openSync,writeSync,closeSync,fsyncSync,writeFileSync} from "node:fs";
import {createHash,randomUUID} from "node:crypto";
import {createObservation} from "./observation.mjs";
import {completionReason} from "./completion.mjs";
const [symbol,secondsRaw,path]=process.argv.slice(2),seconds=Number(secondsRaw);
if(!["BTCUSDT","ETHUSDT","SOLUSDT"].includes(symbol)||!Number.isInteger(seconds)||seconds<1||seconds>300||!path||typeof WebSocket!=="function")throw Error("Usage: node capture.mjs BTCUSDT 60 new-tape.jsonl");
const session=randomUUID(),c=createObservation(symbol,session),fd=openSync(path,"wx",0o600),hash=createHash("sha256"),sockets=[],abort=new AbortController();
let done=false,opened=new Set(),lastDepth=0,lastTrade=0,started=Date.now(),written=0,storageOK=true;
function finish(reason){if(done)return;done=true;const ended=Date.now();reason=completionReason(reason,{started,ended,durationMs:seconds*1000,depthOpened:opened.has("depth"),tradeOpened:opened.has("aggTrade"),lastDepth,lastTrade});clearTimeout(timer);clearInterval(watchdog);abort.abort();for(const ws of sockets)try{ws.close()}catch{}
 let manifest=c.finish(reason);try{fsyncSync(fd);closeSync(fd)}catch{storageOK=false;}
 if(!storageOK||written!==manifest.bytes)manifest={...manifest,eligible:false,classification:"QUARANTINED_SESSION",reason:"STORAGE_INTEGRITY",description:null};
 manifest={schema:"helix.forward-observation.v1",symbol,session,startedAt:started,endedAt:ended,...manifest,bytesWritten:written,sha256:hash.digest("hex"),bothSocketsOpened:opened.size===2};
 if(opened.size!==2)manifest={...manifest,eligible:false,classification:"QUARANTINED_SESSION",description:null};
 try{writeFileSync(path+".manifest.json",JSON.stringify(manifest,null,2)+"\n",{flag:"wx",mode:0o600});}catch(e){console.error("MANIFEST_WRITE_FAILED",String(e));process.exitCode=2;return;}
 console.error(JSON.stringify(manifest));if(!manifest.eligible)process.exitCode=2;
}
function record(kind,data,at){const x=c.append(kind,data,at);if(!x.ok){finish(x.reason);return;}try{const size=Buffer.byteLength(x.line),n=writeSync(fd,x.line,null,"utf8");if(n!==size)throw Error("SHORT_WRITE");hash.update(x.line);written+=n;}catch{storageOK=false;finish("STORAGE_ERROR");}}
function connect(kind,url){const ws=new WebSocket(url);sockets.push(ws);ws.addEventListener("open",async()=>{if(done)return;opened.add(kind);if(kind==="depth")try{const res=await fetch("https://fapi.binance.com/fapi/v1/depth?symbol="+symbol+"&limit=1000",{signal:AbortSignal.any([abort.signal,AbortSignal.timeout(5000)])});if(!res.ok)throw Error("HTTP_"+res.status);const raw=await res.json(),at=Date.now();if(!done)record("snapshot",raw,at);}catch(e){if(!done)finish("SNAPSHOT_ERROR");}});
 ws.addEventListener("message",ev=>{const at=Date.now();if(done)return;try{if(typeof ev.data!=="string")throw Error("NON_TEXT");const raw=JSON.parse(ev.data);if(kind==="depth")lastDepth=at;else lastTrade=at;record(kind,raw,at);}catch{finish("INVALID_FRAME");}});
 ws.addEventListener("error",()=>finish("SOCKET_ERROR"));ws.addEventListener("close",()=>finish("SOCKET_CLOSED"));}
const timer=setTimeout(()=>finish("DURATION_LIMIT"),seconds*1000);
const watchdog=setInterval(()=>{const now=Date.now();if(now-started>10000&&(opened.size!==2||!lastDepth||!lastTrade||now-lastDepth>10000||now-lastTrade>10000))finish("WATCHDOG_TIMEOUT");},1000);
process.once("SIGINT",()=>finish("SIGINT"));process.once("SIGTERM",()=>finish("SIGTERM"));
try{const s=symbol.toLowerCase();connect("depth","wss://fstream.binance.com/public/ws/"+s+"@depth@100ms");connect("aggTrade","wss://fstream.binance.com/market/ws/"+s+"@aggTrade");}catch{finish("CONNECT_ERROR");}
