import { deriveLiveVolume, type LiveVolumeBucket, type LiveVolumeObservation } from "../../domain/veto-live-volume.ts";
import { CHART_DEPTH_SPACING_MS, CHART_FLOW_WINDOW_MS, CHART_MAX_BOOKS, CHART_MAX_PRINTS } from "../../domain/chart-order-flow.ts";
import {
  parseVetoLiveBook, parseVetoLiveTrades, vetoLiveEventForTrade,
  vetoLiveEventForBook, vetoBookImbalance, liveMarketStampCurrent,
  type VetoLiveTrade, type VetoLiveBook, type VetoLiveEvent,
} from "../../domain/veto-live-market.ts";

export type VetoLiveMarketState = {
  status: "CONNECTING" | "LIVE" | "DEGRADED" | "PAUSED";
  tradesCurrent: boolean; bookCurrent: boolean;
  tradesAt: number | null; bookAt: number | null;
  trades: VetoLiveTrade[]; book: VetoLiveBook | null;
  /** Last 3 exact valid exchange L2 snapshots in this connection only. */
  bookHistory: VetoLiveBook[];
  flowPrints: VetoLiveTrade[];
  depthFrames: VetoLiveBook[];
  buyQuote: number; sellQuote: number; tradeCount:number; quote: string;
  volumeObservation: LiveVolumeObservation;
  /** Only uninterrupted observed, non-snapshot executions. Reconnect resets. */
  session: { startedAt:number|null; buyQuote:number; sellQuote:number; tradeCount:number };
  latestEvent: VetoLiveEvent | null; history: VetoLiveEvent[];
};
const EMPTY = (quote: string): VetoLiveMarketState => ({
  status:"CONNECTING",tradesCurrent:false,bookCurrent:false,
  tradesAt:null,bookAt:null,trades:[],book:null,bookHistory:[],flowPrints:[],depthFrames:[],buyQuote:0,sellQuote:0,
  quote,tradeCount:0,volumeObservation:deriveLiveVolume({now:0,latestTradeAt:null,startedAt:null,tradesCurrent:false,quote,buckets:[]}),session:{startedAt:null,buyQuote:0,sellQuote:0,tradeCount:0},latestEvent:null,history:[],
});
const WS_URL = "wss://api.hyperliquid.xyz/ws";
const CONNECT_TIMEOUT_MS = 10_000;
const HEARTBEAT_IDLE_MS = 20_000;
const HEARTBEAT_REPLY_MS = 10_000;

/**
 * V54 scoped feed. One public WebSocket for the verified, visible selected venue market.
 * The chart's OHLCV, scenarios, Watch and Decision Engine are never mutated.
 */
export function connectVetoLiveMarket(
  symbol: string, quote: string, listener: (value: VetoLiveMarketState) => void,
): () => void {
  if (typeof window === "undefined" || typeof WebSocket === "undefined") return () => {};
  let stopped=false, socket:WebSocket|null=null, reconnect:number|null=null;
  let attempts=0, connected=false, tradesAt:number|null=null, bookAt:number|null=null;
  let openedAt=0, lastFrameAt=0, pingAt:number|null=null;
  let book:VetoLiveBook|null=null, bookHistory:VetoLiveBook[]=[], newest:VetoLiveTrade[]=[];
  let flowPrints:VetoLiveTrade[]=[];
  let depthFrames:VetoLiveBook[]=[];
  let buckets:LiveVolumeBucket[]=[]; // bounded 60s observed trade aggregates
  let history:VetoLiveEvent[]=[]; let lastEvent:VetoLiveEvent|null=null;
  let sessionStartedAt:number|null=null,sessionBuy=0,sessionSell=0,sessionCount=0;
  const resetSession=()=>{sessionStartedAt=null;sessionBuy=0;sessionSell=0;sessionCount=0;};
  let lastPrintAlert=0, lastBookAlert=0, bookSide:"A"|"B"|null=null, bookStreak=0;
  const seen=new Set<string>(), seenQueue:string[]=[];
  const clearConnection=()=>{
    const old=socket;
    socket=null;
    connected=false;
    pingAt=null;
    if(!old)return;
    old.onopen=null;old.onclose=null;old.onmessage=null;old.onerror=null;
    try{old.close();}catch{/* already closed */}
  };
  const resetFlow=()=>{
    tradesAt=null;bookAt=null;book=null;bookHistory=[];newest=[];buckets=[];flowPrints=[];depthFrames=[];
    bookSide=null;bookStreak=0;lastEvent=null;
    resetSession();
  };
  // A feed can go silent while the other subscription keeps the socket alive.
  // Retire each observation window independently, not just on disconnect.
  const retireStaleSources=(now:number)=>{
    if(tradesAt!==null&&!liveMarketStampCurrent(tradesAt,now)){
      tradesAt=null;newest=[];buckets=[];flowPrints=[];resetSession();
      if(lastEvent?.source==="HYPERLIQUID_TRADES")lastEvent=null;
    }
    if(bookAt!==null&&!liveMarketStampCurrent(bookAt,now)){
      bookAt=null;book=null;bookHistory=[];depthFrames=[];bookSide=null;bookStreak=0;
      if(lastEvent?.source==="HYPERLIQUID_L2")lastEvent=null;
    }
  };
  const pushEvent=(candidate:VetoLiveEvent,now:number)=>{
    if(candidate.kind==="LARGE_PRINT"){
      if(now-lastPrintAlert<30_000)return;
      lastPrintAlert=now;
    } else {
      if(now-lastBookAlert<90_000)return;
      lastBookAlert=now;
    }
    lastEvent=candidate;
    history=[candidate,...history].slice(0,8);
  };
  const publish=()=>{
    const now=Date.now();
    retireStaleSources(now);
    buckets=buckets.filter(b=>b.second*1_000>=now-60_000 && b.second*1_000<=now+5_000);
    const buyQuote=buckets.reduce((n,b)=>n+b.buy,0);
    const sellQuote=buckets.reduce((n,b)=>n+b.sell,0);
    const tradeCount=buckets.reduce((n,b)=>n+b.count,0);
    const visible=document.visibilityState!=="hidden" && navigator.onLine;
    const tradesCurrent=visible && connected && liveMarketStampCurrent(tradesAt,now);
    const bookCurrent=visible && connected && liveMarketStampCurrent(bookAt,now);
    const status:VetoLiveMarketState["status"]= !visible?"PAUSED":
      !connected?"CONNECTING":bookCurrent && tradesCurrent?"LIVE":
      bookCurrent || tradesCurrent || now-openedAt>=15_000?"DEGRADED":"CONNECTING";
    flowPrints=flowPrints.filter(trade=>trade.time>=now-CHART_FLOW_WINDOW_MS).slice(-CHART_MAX_PRINTS);
    depthFrames=depthFrames.filter(frame=>frame.observedAt>=now-CHART_FLOW_WINDOW_MS);
    listener({status,tradesCurrent,bookCurrent,tradesAt,bookAt,
      trades:tradesCurrent?[...newest]:[],book:bookCurrent?book:null,
      bookHistory:bookCurrent?[...bookHistory]:[],
      flowPrints:tradesCurrent?[...flowPrints]:[],depthFrames:bookCurrent?[...depthFrames]:[],
      buyQuote:tradesCurrent?buyQuote:0,sellQuote:tradesCurrent?sellQuote:0,tradeCount:tradesCurrent?tradeCount:0,quote,
      volumeObservation:deriveLiveVolume({now,latestTradeAt:tradesAt,startedAt:sessionStartedAt,tradesCurrent,quote,buckets}),
      session:{startedAt:sessionStartedAt,buyQuote:sessionBuy,sellQuote:sessionSell,tradeCount:sessionCount},
      latestEvent:lastEvent,history:[...history]});
  };
  const onMessage=(event:MessageEvent)=>{
    try{
      if(typeof event.data!=="string" || event.data.length>512_000)return;
      const payload:unknown=JSON.parse(event.data);
      const now=Date.now();
      retireStaleSources(now);
      if(payload && typeof payload==="object" && "channel" in payload &&
        (payload.channel==="pong" || payload.channel==="subscriptionResponse")){
        lastFrameAt=now;
        pingAt=null;
        return;
      }
      const incoming=parseVetoLiveTrades(payload,symbol,now).filter(trade=>liveMarketStampCurrent(trade.time,now));
      for(const trade of incoming){
        if(seen.has(trade.id))continue;
        if(sessionStartedAt===null)sessionStartedAt=now;
        seen.add(trade.id);seenQueue.push(trade.id);
        flowPrints.push(trade);
        if(flowPrints.length>CHART_MAX_PRINTS)flowPrints.splice(0,flowPrints.length-CHART_MAX_PRINTS);
        if(seenQueue.length>2_000)seen.delete(seenQueue.shift()!);
        // SOURCE event time, not receipt time: delayed frames cannot renew freshness.
        tradesAt=Math.max(tradesAt??0,trade.time);
        newest=[trade,...newest].sort((a,b)=>b.time-a.time||a.id.localeCompare(b.id)).slice(0,12);
        const second=Math.floor(trade.time/1_000);
        let bucket=buckets.find(b=>b.second===second);
        if(!bucket){bucket={second,buy:0,sell:0,count:0};buckets.push(bucket);}
        bucket.count++;
        if(trade.side==="B"){bucket.buy+=trade.quoteNotional;sessionBuy+=trade.quoteNotional;}
        else{bucket.sell+=trade.quoteNotional;sessionSell+=trade.quoteNotional;}
        sessionCount++;
        const candidate=vetoLiveEventForTrade(trade,quote);
        if(candidate)pushEvent(candidate,now);
      }
      const nextBook=parseVetoLiveBook(payload,symbol,now);
      if(nextBook && liveMarketStampCurrent(nextBook.observedAt,now) && (bookAt===null || nextBook.observedAt>bookAt)){
        // Out-of-order or repeated L2 snapshots never advance a three-snapshot alert.
        book=nextBook;bookAt=nextBook.observedAt;
        // Snapshot history belongs to this uninterrupted socket, never to Replay.
        bookHistory=[...bookHistory,nextBook].slice(-3);
        const lastDepthFrame=depthFrames.at(-1);
        if(lastDepthFrame && Math.floor(lastDepthFrame.observedAt/CHART_DEPTH_SPACING_MS)===
           Math.floor(nextBook.observedAt/CHART_DEPTH_SPACING_MS)) depthFrames[depthFrames.length-1]=nextBook;
        else depthFrames=[...depthFrames,nextBook].slice(-CHART_MAX_BOOKS);
        const ratio=vetoBookImbalance(nextBook).buyShare;
        const side=ratio>.7?"B":ratio<.3?"A":null;
        bookStreak=side && side===bookSide?bookStreak+1:side?1:0;
        bookSide=side;
        if(bookStreak===3){
          const candidate=vetoLiveEventForBook(nextBook,quote);
          if(candidate)pushEvent(candidate,now);
        }
      }
      if(incoming.length || nextBook){
        lastFrameAt=now;
        pingAt=null;
        attempts=0;
      }
      // Updates are coalesced to a 1s React tick, not one render per execution.
    }catch{/* Ignore malformed provider messages. No synthetic fallback. */}
  };
  const isVisible=()=>document.visibilityState!=="hidden";
  const retry=()=>{
    if(stopped || reconnect!==null || !isVisible() || !navigator.onLine)return;
    attempts++;
    const delay=Math.min(20_000,1_000*2**Math.min(attempts,4));
    reconnect=window.setTimeout(()=>{reconnect=null;open();},delay);
  };
  const disconnect=()=>{
    clearConnection();
    // A reconnect starts a new continuous observation window.
    resetFlow();
    retry();
    publish();
  };
  const open=()=>{
    if(stopped || socket || !isVisible() || !navigator.onLine)return;
    try{
      const current=new WebSocket(WS_URL);
      socket=current;
      openedAt=Date.now();
      current.onopen=()=>{
        if(stopped || socket!==current)return;
        connected=true;
        lastFrameAt=Date.now();
        // Receipt-time session start; never claim an exchange-wide CVD baseline.
        sessionStartedAt=lastFrameAt;
        try {
          current.send(JSON.stringify({method:"subscribe",subscription:{type:"trades",coin:symbol}}));
          current.send(JSON.stringify({method:"subscribe",subscription:{type:"l2Book",coin:symbol}}));
        } catch {
          disconnect();
          return;
        }
        publish();
      };
      current.onmessage=event=>{if(!stopped&&socket===current&&connected)onMessage(event);};
      current.onerror=()=>{if(!stopped&&socket===current)disconnect();};
      current.onclose=()=>{if(!stopped&&socket===current)disconnect();};
    }catch{
      disconnect();
    }
  };
  const visibility=()=>{
    if(!isVisible() || !navigator.onLine){
      if(reconnect!==null){window.clearTimeout(reconnect);reconnect=null;}
      clearConnection();
      resetFlow();
    }else{
      if(reconnect!==null){window.clearTimeout(reconnect);reconnect=null;}
      open();
    }
    publish();
  };
  const tick=()=>{
    if(stopped||!isVisible()||!navigator.onLine)return;
    const now=Date.now();
    if(socket && isVisible() && navigator.onLine){
      if((!connected && now-openedAt>=CONNECT_TIMEOUT_MS) ||
        (pingAt!==null && now-pingAt>=HEARTBEAT_REPLY_MS)){
        disconnect();
        return;
      }
      if(connected && pingAt===null && now-lastFrameAt>=HEARTBEAT_IDLE_MS){
        try {
          socket.send(JSON.stringify({method:"ping"}));
          pingAt=now;
        } catch {
          disconnect();
          return;
        }
      }
    }
    publish();
  };
  const timer=window.setInterval(tick,1_000);
  document.addEventListener("visibilitychange",visibility);
  window.addEventListener("online",visibility);
  window.addEventListener("offline",visibility);
  publish();open();
  return ()=>{
    stopped=true;window.clearInterval(timer);
    document.removeEventListener("visibilitychange",visibility);
    window.removeEventListener("online",visibility);
    window.removeEventListener("offline",visibility);
    if(reconnect!==null)window.clearTimeout(reconnect);
    clearConnection();resetFlow();history=[];seen.clear();seenQueue.length=0;
  };
}

export function emptyVetoLiveMarket(quote:string):VetoLiveMarketState { return EMPTY(quote); }
