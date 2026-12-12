// Opt-in finite public depth capture. Node >=22.4 with native WebSocket.
import {openSync,writeSync,closeSync} from "node:fs";
import {createDepthSync} from "./depth-sync.mjs";
const [symbol,secondsRaw,file]=process.argv.slice(2);
const seconds=Number(secondsRaw);
if(!["BTCUSDT","ETHUSDT","SOLUSDT"].includes(symbol)||!Number.isInteger(seconds)||seconds<1||seconds>300||!file||typeof WebSocket!=="function")throw Error("Usage: node capture.mjs BTCUSDT 60 new-output.jsonl (Node with native WebSocket)");
const fd=openSync(file,"wx",0o600),deadline=Date.now()+seconds*1000,maxRecords=20000,maxBytes=64*1024*1024;
let records=0,bytes=0,finished=false,ws=null,watchdog=null,retry=null,attempt=0,generation=0,abort=null;
const sync=createDepthSync(symbol);
function finish(reason){if(finished)return;finished=true;generation++;clearTimeout(retry);clearInterval(watchdog);clearTimeout(timer);abort?.abort();try{ws?.close();}catch{}sync.disconnect();try{closeSync(fd);}catch{}console.error(JSON.stringify({reason,records,bytes,attempt,liveAuthorized:false,paperAuthorized:false}));}
function record(kind,data){if(finished)return false;const line=JSON.stringify({kind,symbol,session:generation,receivedAt:Date.now(),data})+"\n",size=Buffer.byteLength(line);if(records>=maxRecords||bytes+size>maxBytes){finish("CAPTURE_LIMIT");return false;}try{const written=writeSync(fd,line,null,"utf8");if(written!==size)throw Error("SHORT_WRITE");records++;bytes+=written;return true;}catch{finish("STORAGE_ERROR");return false;}}
function reconnect(reason,g){if(finished||g!==generation)return;sync.disconnect();if(!record("resync",{reason}))return;generation++;abort?.abort();try{ws?.close();}catch{}clearInterval(watchdog);if(Date.now()>=deadline||attempt>=8){finish("RECONNECT_LIMIT");return;}retry=setTimeout(connect,Math.min(1000*2**Math.min(attempt-1,3),8000));}
function connect(){if(finished||Date.now()>=deadline){finish("DURATION_LIMIT");return;}const g=++generation;attempt++;sync.reset();abort=new AbortController();const controller=abort;const active=()=>!finished&&generation===g;
 try{ws=new WebSocket("wss://fstream.binance.com/public/ws/"+symbol.toLowerCase()+"@depth");}catch{reconnect("CONNECT_ERROR",g);return;}
 let lastMessage=Date.now(),opened=lastMessage;
 ws.addEventListener("open",async()=>{if(!active())return;opened=Date.now();if(!record("socket_open",{}))return;
 try{const res=await fetch("https://fapi.binance.com/fapi/v1/depth?symbol="+symbol+"&limit=1000",{signal:AbortSignal.any([controller.signal,AbortSignal.timeout(5000)])});if(!res.ok)throw Error("HTTP_"+res.status);const raw=await res.json();if(!active())return;if(!record("snapshot",raw))return;const state=sync.anchor(raw,Date.now());if(!record("state",state))return;if(state.state==="RESYNC_REQUIRED")reconnect(state.reason,g);
 }catch(e){if(active())reconnect("SNAPSHOT_"+String(e.message).slice(0,80),g);}});
 ws.addEventListener("message",ev=>{if(!active())return;try{lastMessage=Date.now();if(typeof ev.data!=="string")throw Error("NON_TEXT_FRAME");const raw=JSON.parse(ev.data);if(!record("depth",raw))return;const state=sync.push(raw,lastMessage);if(state.state==="RESYNC_REQUIRED")reconnect(state.reason,g);}catch(e){reconnect("MESSAGE_"+String(e.message).slice(0,80),g);}});
 ws.addEventListener("close",()=>reconnect("SOCKET_CLOSED",g));ws.addEventListener("error",()=>reconnect("SOCKET_ERROR",g));
 watchdog=setInterval(()=>{if(!active())return;const now=Date.now(),state=sync.view(now);if(state.state==="RESYNC_REQUIRED"||now-lastMessage>10000||(state.state!=="SYNCED"&&now-opened>10000))reconnect(state.reason??"WATCHDOG_TIMEOUT",g);},1000);
}
const timer=setTimeout(()=>finish("DURATION_LIMIT"),seconds*1000);
process.once("SIGINT",()=>finish("SIGINT"));process.once("SIGTERM",()=>finish("SIGTERM"));
if(record("capture_start",{seconds,maxRecords,maxBytes,mode:"PUBLIC_DEPTH_ONLY",liveAuthorized:false,paperAuthorized:false}))connect();
