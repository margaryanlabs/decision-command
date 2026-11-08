import {
  parseVetoLiveBook, parseVetoLiveTrades, vetoLiveEventForTrade,
  vetoLiveEventForBook, vetoBookImbalance,
  type VetoLiveTrade, type VetoLiveBook, type VetoLiveEvent,
} from "@/domain/veto-live-market";

export type VetoLiveMarketState = {
  status: "CONNECTING" | "LIVE" | "DEGRADED" | "PAUSED";
  tradesCurrent: boolean; bookCurrent: boolean;
  tradesAt: number | null; bookAt: number | null;
  trades: VetoLiveTrade[]; book: VetoLiveBook | null;
  /** Last 3 exact valid exchange L2 snapshots in this connection only. */
  bookHistory: VetoLiveBook[];
  buyQuote: number; sellQuote: number; tradeCount:number; quote: string;
  /** Only uninterrupted observed, non-snapshot executions. Reconnect resets. */
  session: { startedAt:number|null; buyQuote:number; sellQuote:number; tradeCount:number };
  latestEvent: VetoLiveEvent | null; history: VetoLiveEvent[];
};
const EMPTY = (quote: string): VetoLiveMarketState => ({
  status:"CONNECTING",tradesCurrent:false,bookCurrent:false,
  tradesAt:null,bookAt:null,trades:[],book:null,bookHistory:[],buyQuote:0,sellQuote:0,
  quote,tradeCount:0,session:{startedAt:null,buyQuote:0,sellQuote:0,tradeCount:0},latestEvent:null,history:[],
});
const WS_URL = "wss://api.hyperliquid.xyz/ws";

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
  let book:VetoLiveBook|null=null, bookHistory:VetoLiveBook[]=[], newest:VetoLiveTrade[]=[];
  let buckets:Array<{second:number;buy:number;sell:number;count:number}>=[]; // bounded 60s observed trade aggregates
  let history:VetoLiveEvent[]=[]; let lastEvent:VetoLiveEvent|null=null;
  let sessionStartedAt:number|null=null,sessionBuy=0,sessionSell=0,sessionCount=0;
  const resetSession=()=>{sessionStartedAt=null;sessionBuy=0;sessionSell=0;sessionCount=0;};
  let lastPrintAlert=0, lastBookAlert=0, bookSide:"A"|"B"|null=null, bookStreak=0;
  const seen=new Set<string>(), seenQueue:string[]=[];
  const clearConnection=()=>{if(socket){const old=socket;socket=null;
    old.onclose=null;old.onmessage=null;old.onerror=null;old.close();}connected=false;};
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
    buckets=buckets.filter(b=>b.second*1_000>=now-60_000 && b.second*1_000<=now+5_000);
    const buyQuote=buckets.reduce((n,b)=>n+b.buy,0);
    const sellQuote=buckets.reduce((n,b)=>n+b.sell,0);
    const tradeCount=buckets.reduce((n,b)=>n+b.count,0);
    const visible=document.visibilityState!=="hidden" && navigator.onLine;
    const tradesCurrent=visible && connected && tradesAt!==null && now-tradesAt<=15_000;
    const bookCurrent=visible && connected && bookAt!==null && now-bookAt<=15_000;
    const status:VetoLiveMarketState["status"]= !visible?"PAUSED":
      !connected?"CONNECTING":bookCurrent && tradesCurrent?"LIVE":
      bookCurrent || tradesCurrent?"DEGRADED":"CONNECTING";
    listener({status,tradesCurrent,bookCurrent,tradesAt,bookAt,
      trades:[...newest],book:bookCurrent?book:null,
      bookHistory:bookCurrent?[...bookHistory]:[],
      buyQuote,sellQuote,tradeCount,quote,
      session:{startedAt:sessionStartedAt,buyQuote:sessionBuy,sellQuote:sessionSell,tradeCount:sessionCount},
      latestEvent:lastEvent,history:[...history]});
  };
  const onMessage=(event:MessageEvent)=>{
    try{
      if(typeof event.data!=="string" || event.data.length>512_000)return;
      const payload:unknown=JSON.parse(event.data);
      const now=Date.now();
      const incoming=parseVetoLiveTrades(payload,symbol,now);
      for(const trade of incoming){
        if(seen.has(trade.id))continue;
        seen.add(trade.id);seenQueue.push(trade.id);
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
      if(nextBook && (bookAt===null || nextBook.observedAt>bookAt)){
        // Out-of-order or repeated L2 snapshots never advance a three-snapshot alert.
        book=nextBook;bookAt=nextBook.observedAt;
        // Snapshot history belongs to this uninterrupted socket, never to Replay.
        bookHistory=[...bookHistory,nextBook].slice(-3);
        const ratio=vetoBookImbalance(nextBook).buyShare;
        const side=ratio>.7?"B":ratio<.3?"A":null;
        bookStreak=side && side===bookSide?bookStreak+1:side?1:0;
        bookSide=side;
        if(bookStreak===3){
          const candidate=vetoLiveEventForBook(nextBook,quote);
          if(candidate)pushEvent(candidate,now);
        }
      }
      // Updates are coalesced to a 1s React tick, not one render per execution.
    }catch{/* Ignore malformed provider messages. No synthetic fallback. */}
  };
  const isVisible=()=>document.visibilityState!=="hidden";
  const open=()=>{
    if(stopped || socket || !isVisible() || !navigator.onLine)return;
    try{
      socket=new WebSocket(WS_URL);
      socket.onopen=()=>{
        if(stopped)return;
        connected=true;attempts=0;
        // Receipt-time session start; never claim an exchange-wide CVD baseline.
        sessionStartedAt=Date.now();sessionBuy=0;sessionSell=0;sessionCount=0;
        // One venue/market. Exact Spot @index is preserved.
        socket?.send(JSON.stringify({method:"subscribe",subscription:{type:"trades",coin:symbol}}));
        socket?.send(JSON.stringify({method:"subscribe",subscription:{type:"l2Book",coin:symbol}}));
        publish();
      };
      socket.onmessage=onMessage;
      socket.onerror=()=>{socket?.close();};
      socket.onclose=()=>{
        socket=null;connected=false;
        // A reconnect starts a new continuous observation window. Never carry
        // old book/trade health or partial flow across an unobserved gap.
        tradesAt=null;bookAt=null;book=null;bookHistory=[];newest=[];buckets=[];resetSession();
        bookSide=null;bookStreak=0;
        publish();
        if(stopped || document.visibilityState==="hidden" || !navigator.onLine)return;
        attempts++;
        const ms=Math.min(20_000,1_000*2**Math.min(attempts,4));
        reconnect=window.setTimeout(()=>{reconnect=null;open();},ms);
      };
    }catch{
      socket=null;connected=false;
      if(!stopped && isVisible() && navigator.onLine){
        attempts++;
        reconnect=window.setTimeout(()=>{reconnect=null;open();},
          Math.min(20_000,1_000*2**Math.min(attempts,4)));
      }
      publish();
    }
  };
  const visibility=()=>{
    if(document.visibilityState==="hidden" || !navigator.onLine){
      if(reconnect){window.clearTimeout(reconnect);reconnect=null;}
      clearConnection();
      // Old observations are retained only in history, never marked current.
      book=null;bookHistory=[];bookAt=null;tradesAt=null;buckets=[];newest=[];bookSide=null;bookStreak=0;
      resetSession();
      publish();
    }else{open();publish();}
  };
  const timer=window.setInterval(publish,1_000);
  document.addEventListener("visibilitychange",visibility);
  window.addEventListener("online",visibility);
  window.addEventListener("offline",visibility);
  publish();open();
  return ()=>{
    stopped=true;window.clearInterval(timer);
    document.removeEventListener("visibilitychange",visibility);
    window.removeEventListener("online",visibility);
    window.removeEventListener("offline",visibility);
    if(reconnect)window.clearTimeout(reconnect);
    clearConnection();
  };
}

export function emptyVetoLiveMarket(quote:string):VetoLiveMarketState { return EMPTY(quote); }
