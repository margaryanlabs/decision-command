/**
 * VETO Sentinel V57 — server-only, always-on independent market observer.
 *
 * Usage (after review + restored DB):
 * VETO_SENTINEL_ENABLED=true VETO_SENTINEL_SUPABASE_URL=... \
 * VETO_SENTINEL_SUPABASE_SERVICE_ROLE_KEY=... node services/veto_sentinel/worker.mjs
 *
 * No order access, wallet, user session, DEX trade actions or browser process.
 * The public read model is durable; Telegram is opt-in, not implied.
 */
import {createServer} from "node:http";
import {fileURLToPath} from "node:url";
import {SentinelEngine,SENTINEL_SYMBOLS,parseSentinelBook} from "./engine.mjs";
import {createSentinelStore} from "./store.mjs";
import {createTelegramNotifier,notificationEligible} from "./telegram.mjs";

const safeLog=(code,symbol="")=>console.log("[VETO_SENTINEL]",code,
  SENTINEL_SYMBOLS.includes(symbol)?symbol:"");
const RECENT_MS=30_000;
export function createSentinelRunner({
  store,telegram=null,now=()=>Date.now(),WebSocketImpl=globalThis.WebSocket,
  delay=(f,ms)=>setTimeout(f,ms),
}){
  if(!store||typeof WebSocketImpl!=="function")throw Error("SENTINEL_SERVER_UNAVAILABLE");
  const engine=new SentinelEngine({now});
  const queue=[];
  const lastBook=new Map(),lastSavedStatus=new Map();
  let ws=null,running=false,retryCount=0,retryTimer=null,flushTimer=null,
    deliveryTimer=null,cleanupTimer=null,busy=false,delivering=false,
    lastStoreSuccess=0,server=null;

  const health=()=>({
    kind:"VETO_SENTINEL_HEALTH_V57",
    state:running&&now()-lastStoreSuccess<RECENT_MS&&
      SENTINEL_SYMBOLS.every(s=>now()-(lastBook.get(s)??0)<RECENT_MS)?"OBSERVING":"DEGRADED",
    checkedAt:new Date(now()).toISOString(),symbols:SENTINEL_SYMBOLS,
    tradingAuthorized:false,notificationsConfigured:!!telegram,
  });
  const status=async(symbol,sourceTime,state="OBSERVING")=>{
    const t=now();
    if(state==="OBSERVING"&&t-(lastSavedStatus.get(symbol)??0)<10_000)return;
    try{
      await store.heartbeat(symbol,sourceTime,state);
      if(state==="OBSERVING"){lastSavedStatus.set(symbol,t);lastStoreSuccess=now();}
    }catch{safeLog("STATUS_WRITE_FAILED",symbol);}
  };
  const flush=async()=>{
    if(busy||!running||!queue.length)return;
    busy=true;
    try{
      for(let n=0;n<15&&queue.length;n++){
        const item=queue[0];
        try{
          await store.append(item,{notify:telegram!==null&&notificationEligible(item)});
          queue.shift();lastStoreSuccess=now();
        }catch{
          safeLog("JOURNAL_WRITE_FAILED");
          break; // Never notify if persistence is not confirmed.
        }
      }
    }finally{busy=false;}
  };
  const deliver=async()=>{
    if(delivering||!telegram||!running)return;
    delivering=true;
    try{
      const rows=await store.pending();
      for(const row of rows.slice(0,12)){
        const age=now()-Date.parse(row.observed_at);
        const attempts=Number(row.delivery_attempts)||0;
        if(!Number.isFinite(age)||age>120_000||age < -2_000){
          await store.delivery(row.event_id,"EXPIRED",attempts);continue;
        }
        if(attempts>=3){await store.delivery(row.event_id,"FAILED",3);continue;}
        try{
          const r=await telegram.send(row);
          await store.delivery(row.event_id,
            r.state==="SENT"?"SENT":"EXPIRED",attempts+1);
        }catch{
          await store.delivery(row.event_id,attempts>=2?"FAILED":"PENDING",attempts+1);
          safeLog("DELIVERY_RETRY_PENDING");
        }
      }
    }catch{safeLog("OUTBOX_READ_FAILED")}
    finally{delivering=false;}
  };
  const add=(events)=>{
    for(const event of events){
      if(queue.length>=100){safeLog("QUEUE_CAP_REACHED");break;}
      queue.push(event);
    }
    void flush();
  };
  const degrade=()=>{
    for(const symbol of SENTINEL_SYMBOLS){
      engine.resetVenue(symbol);lastBook.delete(symbol);
      void status(symbol,null,"DEGRADED");
    }
  };
  const connect=()=>{
    if(!running)return;
    let socket;
    try{socket=new WebSocketImpl("wss://api.hyperliquid.xyz/ws");}
    catch{scheduleReconnect();return;}
    ws=socket;
    socket.addEventListener("open",()=>{
      if(socket!==ws||!running)return;
      retryCount=0;
      for(const symbol of SENTINEL_SYMBOLS)for(const type of ["trades","l2Book"])
        socket.send(JSON.stringify({method:"subscribe",subscription:{type,coin:symbol}}));
      safeLog("SOURCE_CONNECTED");
    });
    socket.addEventListener("message",(event)=>{
      if(socket!==ws||!running||typeof event.data!=="string"||
        event.data.length>300_000)return;
      let packet;try{packet=JSON.parse(event.data);}catch{return;}
      if(!packet||typeof packet!=="object"||!packet.data)return;
      if(packet.channel==="trades"){
        const raw=packet.data;
        if(!Array.isArray(raw)||raw.length>300)return;
        // A mixed symbol batch is not allowed: group only known exact coins.
        for(const symbol of SENTINEL_SYMBOLS){
          const subset=raw.filter(x=>x?.coin===symbol);
          if(subset.length)add(engine.onTrades(subset,symbol,{
            snapshot:packet.isSnapshot===true||packet.data?.isSnapshot===true,
          }));
        }
      }else if(packet.channel==="l2Book"){
        const data=packet.data;
        if(!SENTINEL_SYMBOLS.includes(data?.coin))return;
        const symbol=data.coin;
        const valid=parseSentinelBook(data,symbol,now());
        if(valid){
          lastBook.set(symbol,now());
          void status(symbol,data.time);
        }
        add(engine.onBook(data,symbol));
      }
    });
    const ended=()=>{
      if(socket!==ws)return;
      ws=null;degrade();scheduleReconnect();
    };
    socket.addEventListener("close",ended);
    socket.addEventListener("error",()=>{
      safeLog("SOURCE_DISCONNECTED");
      try{socket.close()}catch{ended();}
    });
  };
  function scheduleReconnect(){
    if(!running||retryTimer)return;
    const delayMs=Math.min(30_000,1_000*2**Math.min(5,retryCount++));
    retryTimer=delay(()=>{retryTimer=null;connect()},delayMs);
  }
  const start=({port=null}={})=>{
    if(running)return;
    running=true;
    for(const symbol of SENTINEL_SYMBOLS)void status(symbol,null,"STARTING");
    connect();
    flushTimer=setInterval(()=>void flush(),1_000);
    deliveryTimer=setInterval(()=>void deliver(),15_000);
    cleanupTimer=setInterval(()=>void store.prune().catch(()=>safeLog("RETENTION_FAILED")),86_400_000);
    if(port!==null){
      server=createServer((request,response)=>{
        if(request.method!=="GET"||request.url!=="/healthz"){
          response.writeHead(404,{"Content-Type":"text/plain"}).end("not found");return;
        }
        const report=health();
        response.writeHead(report.state==="OBSERVING"?200:503,{
          "Content-Type":"application/json","Cache-Control":"no-store",
        }).end(JSON.stringify(report));
      });
      server.listen(port,"0.0.0.0");
    }
    safeLog("STARTED");
  };
  const stop=()=>{
    running=false;
    if(retryTimer!==null)clearTimeout(retryTimer);
    for(const timer of [flushTimer,deliveryTimer,cleanupTimer])if(timer)clearInterval(timer);
    try{ws?.close()}catch{}
    ws=null;server?.close();server=null;
    safeLog("STOPPED");
  };
  return {start,stop,health,flush,deliver};
}

if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1]){
  if(process.env.VETO_SENTINEL_ENABLED!=="true"){
    console.error("SENTINEL_DISABLED: opt-in explicitly with VETO_SENTINEL_ENABLED=true");
    process.exitCode=2;
  }else{
    try{
      const store=createSentinelStore({
        url:process.env.VETO_SENTINEL_SUPABASE_URL,
        key:process.env.VETO_SENTINEL_SUPABASE_SERVICE_ROLE_KEY,
      });
      const telegram=createTelegramNotifier({
        token:process.env.VETO_SENTINEL_TELEGRAM_TOKEN,
        chatId:process.env.VETO_SENTINEL_TELEGRAM_CHAT_ID,
      });
      const runner=createSentinelRunner({store,telegram});
      const port=/^[0-9]{2,5}$/.test(process.env.PORT??"")?Number(process.env.PORT):null;
      runner.start({port});
      process.on("SIGTERM",()=>{runner.stop();process.exit(0)});
      process.on("SIGINT",()=>{runner.stop();process.exit(0)});
    }catch{
      // Never log a URL, bearer token, DSN or raw provider payload.
      console.error("SENTINEL_START_REFUSED: verified server config required");
      process.exitCode=2;
    }
  }
}
