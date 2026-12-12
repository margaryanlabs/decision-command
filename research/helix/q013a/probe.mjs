// Public connectivity gate only: no market collection, credentials, orders or retry.
import {pathToFileURL} from 'node:url';
const endpoints=[['depth','wss://fstream.binance.com/public/ws/btcusdt@depth@100ms'],['trade','wss://fstream.binance.com/market/ws/btcusdt@aggTrade']];
export async function probe({Socket=globalThis.WebSocket,timeoutMs=5000}={}){
 if(typeof Socket!=='function'||!Number.isSafeInteger(timeoutMs)||timeoutMs<1||timeoutMs>10000)throw Error('INVALID_PROBE_CONFIG');
 const results=await Promise.all(endpoints.map(([kind,url])=>new Promise(resolve=>{
  let done=false,ws,timer;
  function finish(status,detail=null){if(done)return;done=true;clearTimeout(timer);try{ws?.close()}catch{}resolve({kind,url,status,detail});}
  try{ws=new Socket(url);timer=setTimeout(()=>finish('TIMEOUT'),timeoutMs);ws.addEventListener('open',()=>finish('OPEN'));ws.addEventListener('error',e=>finish('ERROR',typeof e.message==='string'?e.message:null));ws.addEventListener('close',e=>finish('CLOSED',e.code??null));}catch(e){finish('ERROR',String(e.message??e));}
 })));
 const bothSocketsOpened=results.length===2&&results.every(r=>r.status==='OPEN');
 return {classification:'PUBLIC_SOCKET_HANDSHAKE_ONLY',bothSocketsOpened,results,exitCode:bothSocketsOpened?0:2,forwardDatasetCollected:false,paperAuthorized:false,liveAuthorized:false};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const result=await probe();await new Promise(resolve=>process.stdout.write(JSON.stringify(result,null,2)+'\n',resolve));process.exit(result.exitCode);
}
