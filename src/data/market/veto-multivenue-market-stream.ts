import { binanceSpotSnapshotTopic, createBinanceSpotSession } from "./veto-binance-spot-depth.ts";
import {
  CHART_DEPTH_SPACING_MS, CHART_FLOW_WINDOW_MS, CHART_MAX_BOOKS, CHART_MAX_PRINTS,
} from "../../domain/chart-order-flow.ts";
import {
  createVenueFlowReducer, venueWebSocketHeartbeat, vetoVenueFeed,
  type VetoFlowVenue, type VetoFlowQuality, type VetoVenueFeed,
} from "../../domain/veto-multivenue-flow.ts";
import {parseKrakenPrecisionFrame} from "../../domain/veto-kraken-venue-flow.ts";
import {connectVetoLiveMarket,emptyVetoLiveMarket,type VetoLiveMarketState} from "./veto-live-market-stream.ts";
import {liveMarketStampCurrent,type VetoLiveBook,type VetoLiveTrade} from "../../domain/veto-live-market.ts";

export type VetoMultiVenueState = VetoLiveMarketState & {
  venue:VetoFlowVenue;
  quality:VetoFlowQuality;
  issue:string|null;
};
export function emptyVetoMultiVenueMarket(feed:VetoVenueFeed):VetoMultiVenueState {
  return {...emptyVetoLiveMarket(feed.quote),venue:feed.venue,quality:feed.quality,issue:null};
}

type MarketListener = (state: VetoMultiVenueState) => void;
type BrowserMarketSubscription = {
  listeners: Set<MarketListener>;
  latest: VetoMultiVenueState | null;
  idleSince: number | null;
  stop: () => void;
};
const browserMarkets = new Map<string, BrowserMarketSubscription>();
const BROWSER_MARKET_IDLE_MS = 1_500;

export function connectVetoMultiVenueMarket(feed: VetoVenueFeed, listener: MarketListener): () => void {
  if (typeof window === "undefined" || typeof WebSocket === "undefined") return () => {};
  const key = feed.venue + ":" + feed.base;
  let stream = browserMarkets.get(key);
  if (!stream) {
    const created: BrowserMarketSubscription = {
      listeners: new Set(), latest: null, idleSince: null, stop: () => {},
    };
    browserMarkets.set(key, created);
    created.stop = openVenueMarket(feed, state => {
      created.latest = state;
      for (const subscriber of created.listeners) subscriber(state);
    });
    stream = created;
  }
  const current = stream;
  const publish = (state: VetoMultiVenueState) => listener(state);
  current.listeners.add(publish);
  current.idleSince = null;
  if (current.latest) publish(current.latest);
  return () => {
    if (!current.listeners.delete(publish) || current.listeners.size) return;
    const idleSince = performance.now();
    current.idleSince = idleSince;
    window.setTimeout(() => {
      if (current.idleSince !== idleSince) return;
      browserMarkets.delete(key);
      current.stop();
    }, BROWSER_MARKET_IDLE_MS);
  };
}

/**
 * A read-only, per-venue public browser stream. No API keys, account
 * permissions, trading or hidden fallback to another market. Connection-local
 * observations are reset on reconnect and on tab suspension.
 *
 * Production fanout still requires a separately licensed server gateway.
 */
function openVenueMarket(
  feed:VetoVenueFeed,
  listener:(state:VetoMultiVenueState)=>void,
):()=>void {
  if (feed.venue==="hyperliquid")
    return connectVetoLiveMarket(feed.base,feed.quote,state=>{
      listener({...state,venue:feed.venue,quality:feed.quality,issue:null});
    });
  let stopped=false,opening=false,ws:WebSocket|null=null,tapeSocket:WebSocket|null=null,retry:number|null=null;
  let connectDeadline:number|null=null;
  let spotSession:ReturnType<typeof createBinanceSpotSession>|null=null;
  let tick:number|null=null,aborter:AbortController|null=null;
  let openedAt=0,bookAt:number|null=null,tradesAt:number|null=null,online=false;
  let waitingForBookSince=0,quality:VetoFlowQuality=feed.quality;
  let book:VetoLiveBook|null=null,bookHistory:VetoLiveBook[]=[],depthFrames:VetoLiveBook[]=[];
  let prints:VetoLiveTrade[]=[],newest:VetoLiveTrade[]=[];
  let count=0,buy=0,sell=0,sessionStartedAt:number|null=null;
  let attempts=0,issue:string|null=null,receivedAt=0,lastPingAt=0;
  const seen=new Set<string>(),fifo:string[]=[];
  let reducer=createVenueFlowReducer(feed);
  const clearDepth=()=>{
    book=null;bookAt=null;bookHistory=[];depthFrames=[];
    waitingForBookSince=Date.now();
  };
  const clearObserved=()=>{
    reducer.reset();clearDepth();tradesAt=null;quality=feed.quality;
    prints=[];newest=[];count=0;buy=0;sell=0;sessionStartedAt=null;
    seen.clear();fifo.length=0;
  };
  const visible=()=>document.visibilityState!=="hidden"&&navigator.onLine;
  const publish=()=>{
    const now=Date.now(),active=online&&visible();
    prints=prints.filter(p=>p.time>=now-CHART_FLOW_WINDOW_MS && p.time<=now+5_000).slice(-CHART_MAX_PRINTS);
    depthFrames=depthFrames.filter(f=>f.observedAt>=now-CHART_FLOW_WINDOW_MS).slice(-CHART_MAX_BOOKS);
    bookHistory=bookHistory.filter(f=>f.observedAt>=now-CHART_FLOW_WINDOW_MS).slice(-CHART_MAX_BOOKS);
    const bookCurrent=active&&liveMarketStampCurrent(bookAt,now);
    const tradesCurrent=active&&liveMarketStampCurrent(tradesAt,now);
    const status:VetoLiveMarketState["status"]= !visible()?"PAUSED":
      !online?(issue?"DEGRADED":"CONNECTING"):
      bookCurrent&&tradesCurrent?"LIVE":now-openedAt>=15_000?"DEGRADED":"CONNECTING";
    listener({
      status,venue:feed.venue,quality,issue,
      tradesCurrent,bookCurrent,tradesAt,bookAt,
      trades:tradesCurrent?[...newest]:[],
      book:bookCurrent?book:null,
      bookHistory:bookCurrent?[...bookHistory]:[],
      flowPrints:tradesCurrent?[...prints]:[],
      depthFrames:bookCurrent?[...depthFrames]:[],
      buyQuote:buy,sellQuote:sell,tradeCount:count,quote:feed.quote,
      // Other venues do not yet provide the uninterrupted per-second baseline.
      // Never infer it from their capped trade tape or label it as observed.
      volumeObservation:emptyVetoLiveMarket(feed.quote).volumeObservation,
      session:{startedAt:sessionStartedAt,buyQuote:buy,sellQuote:sell,tradeCount:count},
      latestEvent:null,history:[],
    });
  };
  const close=()=>{
    if(connectDeadline!==null){window.clearTimeout(connectDeadline);connectDeadline=null;}
    spotSession?.close();
    spotSession=null;
    const sockets=[ws,tapeSocket];
    ws=null;tapeSocket=null;online=false;
    for(const socket of sockets){
      if(!socket)continue;
      socket.onmessage=null;socket.onerror=null;socket.onclose=null;socket.onopen=null;
      try { socket.close(); } catch { /* already closed */ }
    }
  };
  const schedule=()=>{
    if(stopped||retry!==null||!visible())return;
    const wait=Math.min(20_000,1_000*(2**Math.min(attempts,4)));
    retry=window.setTimeout(()=>{retry=null;void open();},wait);
  };
  const stopWithError=(code:string)=>{
    issue=code;close();clearObserved();publish();attempts++;schedule();
  };
  const contractMultiplier=async():Promise<number>=>{
    if(feed.venue!=="okx-swap")return 1;
    aborter=new AbortController();
    const url="https://www.okx.com/api/v5/public/instruments?instType=SWAP&instId="+
      encodeURIComponent(feed.exchangeSymbol);
    const timeout=window.setTimeout(()=>aborter?.abort(),7_000);
    try {
      const r=await fetch(url,{signal:aborter.signal,cache:"no-store"});
      if(!r.ok)throw Error("SOURCE_HTTP_"+r.status);
      const j:unknown=await r.json();
      if(!j||typeof j!=="object"||Array.isArray(j))throw Error("BAD_METADATA");
      const data=(j as {data?:unknown;code?:unknown});
      if(data.code!=="0"||!Array.isArray(data.data)||data.data.length!==1)throw Error("BAD_METADATA");
      const row=data.data[0] as Record<string,unknown>;
      if(row["instId"]!==feed.exchangeSymbol||row["instType"]!=="SWAP"||
        row["ctType"]!=="linear"||row["ctValCcy"]!==feed.base||row["state"]!=="live"||
        typeof row["ctVal"]!=="string"|| !/^(?:[0-9]+)(?:\.[0-9]+)?$/.test(row["ctVal"]))
        throw Error("CONTRACT_UNIT_NOT_VERIFIED");
      const val=Number(row["ctVal"]);
      if(!Number.isFinite(val)||val<=0)throw Error("CONTRACT_UNIT_NOT_VERIFIED");
      return val;
    } finally {window.clearTimeout(timeout);aborter=null;}
  };
  function onMessage(event:MessageEvent){
    if(typeof event.data!=="string"||event.data.length>600_000){stopWithError("FRAME_TOO_LARGE");return;}
    receivedAt=Date.now();
    if(event.data==="pong")return;
    let payload:unknown;
    try{payload=feed.venue==="kraken-spot"?parseKrakenPrecisionFrame(event.data):JSON.parse(event.data);}
    catch{stopWithError("INVALID_JSON");return;}
    if(payload&&typeof payload==="object"&&!Array.isArray(payload)){
      const ack=payload as Record<string,unknown>;
      if(ack["success"]===false||ack["event"]==="error"){
        stopWithError("SUBSCRIPTION_REJECTED");return;
      }
    }
    const result=spotSession ? spotSession.read(payload,receivedAt) : reducer.push(payload,receivedAt);
    if(!result)return;
    if(result.kind==="gap"){
      if (spotSession) {
        clearDepth();
        publish();
      } else stopWithError(result.reason);
      return;
    }
    if(result.kind==="book"){
      if (quality !== result.quality) clearDepth();
      quality=result.quality;
      book=result.book;bookAt=result.book.observedAt;
      const previous=depthFrames.at(-1);
      if(!previous || Math.floor(previous.observedAt/CHART_DEPTH_SPACING_MS)
        <Math.floor(result.book.observedAt/CHART_DEPTH_SPACING_MS)){
        bookHistory.push(result.book);
        depthFrames.push(result.book);
      }
      attempts=0;
      return;
    }
    for(const trade of result.trades){
      if(seen.has(trade.id))continue;
      seen.add(trade.id);fifo.push(trade.id);
      if(fifo.length>5_000)seen.delete(fifo.shift()!);
      if(sessionStartedAt===null)sessionStartedAt=trade.time;
      if(trade.side==="B")buy+=trade.quoteNotional;
      else sell+=trade.quoteNotional;
      count++;
      tradesAt=Math.max(tradesAt??0,trade.time);
      newest.unshift(trade);
      if(newest.length>24)newest.pop();
      prints.push(trade);
    }
    if(prints.length>CHART_MAX_PRINTS*2)prints=prints.slice(-CHART_MAX_PRINTS);
  }

  async function open(){
    if(stopped||opening||ws||!visible()||!feed.wsUrl)return;
    opening=true;
    try {
      const multiplier=await contractMultiplier();
      if(stopped||!visible())return;
      clearObserved();
      reducer=createVenueFlowReducer(feed,multiplier);
      spotSession=feed.venue==="binance-spot" ? createBinanceSpotSession(feed, true) : null;
      const primary=new WebSocket(spotSession ? feed.wsUrl + "/" + binanceSpotSnapshotTopic(feed) : feed.wsUrl);
      ws=primary;
      tapeSocket=feed.tradesWsUrl ? new WebSocket(feed.tradesWsUrl) : null;
      const sockets=tapeSocket?[primary,tapeSocket]:[primary];
      receivedAt=Date.now();
      connectDeadline=window.setTimeout(()=>{
        if(ws===primary&&!online)stopWithError("CONNECT_TIMEOUT");
      },10_000);
      for(const socket of sockets){
        socket.onopen=()=>{
          if(stopped||ws!==primary)return;
          if(socket===primary&&feed.subscribe){
            try{
              const subscriptions=Array.isArray(feed.subscribe)?feed.subscribe:[feed.subscribe];
              for(const subscription of subscriptions)socket.send(JSON.stringify(subscription));
            }
            catch{stopWithError("SUBSCRIPTION_FAILED");return;}
          }
          if(sockets.every(current=>current.readyState===WebSocket.OPEN)){
            if(connectDeadline!==null)window.clearTimeout(connectDeadline);
            connectDeadline=null;
            online=true;issue=null;openedAt=Date.now();lastPingAt=openedAt;waitingForBookSince=openedAt;
            publish();
          }
        };
        socket.onmessage=event=>{if(ws===primary&&!stopped)onMessage(event);};
        socket.onerror=()=>{if(ws===primary)stopWithError("WEBSOCKET_ERROR");};
        socket.onclose=()=>{if(ws===primary&&!stopped)stopWithError("WEBSOCKET_DISCONNECTED");};
      }
    } catch {
      if(!stopped)stopWithError("VENUE_OR_CONTRACT_METADATA_UNAVAILABLE");
    } finally {
      opening=false;
    }
  }
  const onState=()=>{
    if(!visible()){
      if(retry!==null){window.clearTimeout(retry);retry=null;}
      aborter?.abort();close();clearObserved();publish();
    }else if(!ws){void open();}
  };
  const onTick=()=>{
    if(stopped)return;
    const now = Date.now();
    if (online && now - receivedAt > 30_000) {
      stopWithError("FEED_IDLE");
      return;
    }
    const depthUnavailable = spotSession
      ? now - (bookAt ?? waitingForBookSince) > 20_000
      : bookAt === null && now - openedAt > 20_000;
    if (online && depthUnavailable) {
      stopWithError("SNAPSHOT_UNAVAILABLE");
      return;
    }
    if (online && ws?.readyState === WebSocket.OPEN) {
      const heartbeat = venueWebSocketHeartbeat(feed.venue, now, lastPingAt, receivedAt);
      if (heartbeat) {
        try {
          ws.send(heartbeat);
          lastPingAt = now;
        } catch {
          stopWithError("HEARTBEAT_FAILED");
          return;
        }
      }
    }
    publish();
  };
  document.addEventListener("visibilitychange",onState);
  window.addEventListener("online",onState);window.addEventListener("offline",onState);
  tick=window.setInterval(onTick,1_000);
  void open();
  return ()=>{
    stopped=true;
    document.removeEventListener("visibilitychange",onState);
    window.removeEventListener("online",onState);window.removeEventListener("offline",onState);
    if(retry!==null)window.clearTimeout(retry);
    if(tick!==null)window.clearInterval(tick);
    aborter?.abort();close();clearObserved();
  };
}

export {vetoVenueFeed};
export type {VetoFlowVenue,VetoFlowQuality,VetoVenueFeed};
