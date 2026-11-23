import {
  CHART_FLOW_WINDOW_MS, CHART_MAX_BOOKS, CHART_MAX_PRINTS,
} from "../../domain/chart-order-flow.ts";
import {
  createVenueFlowReducer, vetoVenueFeed,
  type VetoFlowVenue, type VetoFlowQuality, type VetoVenueFeed,
} from "../../domain/veto-multivenue-flow.ts";
import {parseKrakenPrecisionFrame} from "../../domain/veto-kraken-venue-flow.ts";
import {connectVetoLiveMarket,emptyVetoLiveMarket,type VetoLiveMarketState} from "./veto-live-market-stream.ts";
import type {VetoLiveBook,VetoLiveTrade} from "../../domain/veto-live-market.ts";

export type VetoMultiVenueState = VetoLiveMarketState & {
  venue:VetoFlowVenue;
  quality:VetoFlowQuality;
  issue:string|null;
};
export function emptyVetoMultiVenueMarket(feed:VetoVenueFeed):VetoMultiVenueState {
  return {...emptyVetoLiveMarket(feed.quote),venue:feed.venue,quality:feed.quality,issue:null};
}

/**
 * A read-only, per-venue public browser stream. No API keys, account
 * permissions, trading or hidden fallback to another market. Connection-local
 * observations are reset on reconnect and on tab suspension.
 *
 * Production fanout still requires a separately licensed server gateway.
 */
export function connectVetoMultiVenueMarket(
  feed:VetoVenueFeed,
  listener:(state:VetoMultiVenueState)=>void,
):()=>void {
  if (feed.venue==="hyperliquid")
    return connectVetoLiveMarket(feed.base,feed.quote,state=>{
      listener({...state,venue:feed.venue,quality:feed.quality,issue:null});
    });
  if(typeof window==="undefined"||typeof WebSocket==="undefined")return ()=>{};
  let stopped=false,ws:WebSocket|null=null,tradeWs:WebSocket|null=null,retry:number|null=null;
  let tick:number|null=null,aborter:AbortController|null=null;
  let openedAt=0,bookAt:number|null=null,tradesAt:number|null=null,online=false;
  let book:VetoLiveBook|null=null,bookHistory:VetoLiveBook[]=[],depthFrames:VetoLiveBook[]=[];
  let prints:VetoLiveTrade[]=[],newest:VetoLiveTrade[]=[];
  let count=0,buy=0,sell=0,sessionStartedAt:number|null=null;
  let attempts=0,issue:string|null=null,receivedAt=0;
  const seen=new Set<string>(),fifo:string[]=[];
  let reducer=createVenueFlowReducer(feed);
  const clearObserved=()=>{
    reducer.reset();book=null;bookAt=null;tradesAt=null;bookHistory=[];depthFrames=[];
    prints=[];newest=[];count=0;buy=0;sell=0;sessionStartedAt=null;
    seen.clear();fifo.length=0;
  };
  const visible=()=>document.visibilityState!=="hidden"&&navigator.onLine;
  const publish=()=>{
    const now=Date.now(),active=online&&visible();
    prints=prints.filter(p=>p.time>=now-CHART_FLOW_WINDOW_MS && p.time<=now+5_000).slice(-CHART_MAX_PRINTS);
    depthFrames=depthFrames.filter(f=>f.observedAt>=now-CHART_FLOW_WINDOW_MS).slice(-CHART_MAX_BOOKS);
    bookHistory=bookHistory.filter(f=>f.observedAt>=now-CHART_FLOW_WINDOW_MS).slice(-CHART_MAX_BOOKS);
    const bookCurrent=active&&bookAt!==null&&now-bookAt<=15_000;
    const tradesCurrent=active&&tradesAt!==null&&now-tradesAt<=15_000;
    const status:VetoLiveMarketState["status"]= !visible()?"PAUSED":
      !online?(issue?"DEGRADED":"CONNECTING"):
      bookCurrent&&tradesCurrent?"LIVE":now-openedAt>=15_000?"DEGRADED":"CONNECTING";
    listener({
      status,venue:feed.venue,quality:feed.quality,issue,
      tradesCurrent,bookCurrent,tradesAt,bookAt,
      trades:tradesCurrent?[...newest]:[],
      book:bookCurrent?book:null,
      bookHistory:bookCurrent?[...bookHistory]:[],
      flowPrints:tradesCurrent?[...prints]:[],
      depthFrames:bookCurrent?[...depthFrames]:[],
      buyQuote:buy,sellQuote:sell,tradeCount:count,quote:feed.quote,
      session:{startedAt:sessionStartedAt,buyQuote:buy,sellQuote:sell,tradeCount:count},
      latestEvent:null,history:[],
    });
  };
  const close=()=>{
    const sockets=[ws,tradeWs];ws=null;tradeWs=null;
    for(const s of sockets)if(s){
      s.onmessage=null;s.onerror=null;s.onclose=null;s.onopen=null;s.close();
    }
    online=false;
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
      if(row.instId!==feed.exchangeSymbol||row.instType!=="SWAP"||
        row.ctType!=="linear"||row.ctValCcy!==feed.base||row.state!=="live"||
        typeof row.ctVal!=="string"|| !/^(?:[0-9]+)(?:\.[0-9]+)?$/.test(row.ctVal))
        throw Error("CONTRACT_UNIT_NOT_VERIFIED");
      const val=Number(row.ctVal);
      if(!Number.isFinite(val)||val<=0)throw Error("CONTRACT_UNIT_NOT_VERIFIED");
      return val;
    } finally {window.clearTimeout(timeout);aborter=null;}
  };
  async function open(){
    if(stopped||ws||!visible()||!feed.wsUrl)return;
    try {
      const multiplier=await contractMultiplier();
      if(stopped||!visible())return;
      reducer=createVenueFlowReducer(feed,multiplier);
      const socket=new WebSocket(feed.wsUrl);
      ws=socket;
      tradeWs=feed.tradesWsUrl?new WebSocket(feed.tradesWsUrl):null;
      receivedAt=Date.now();
      const sockets=tradeWs?[socket,tradeWs]:[socket];
      const connected=()=>sockets.every(s=>s.readyState===WebSocket.OPEN);
      const timeouts=new Map<WebSocket,number>();
      for(const current of sockets){
        const timeout=window.setTimeout(()=>{
          if(ws===socket&&!connected())stopWithError("CONNECT_TIMEOUT");
        },10_000);
        timeouts.set(current,timeout);
        current.onopen=()=>{
          window.clearTimeout(timeout);
          if(stopped||ws!==socket)return;
          if(current===socket&&feed.subscribe){
            for(const request of Array.isArray(feed.subscribe)?feed.subscribe:[feed.subscribe])
              socket.send(JSON.stringify(request));
          }
          if(!connected())return;
          online=true;attempts=0;issue=null;openedAt=Date.now();
          clearObserved();publish();
        };
        current.onmessage=(event)=>{
        if(stopped||ws!==socket||!online)return;
        if(typeof event.data!=="string"||event.data.length>600_000){stopWithError("FRAME_TOO_LARGE");return;}
        receivedAt=Date.now();
        if(event.data==="pong")return;
        let payload:unknown;
        try{payload=feed.venue==="kraken-spot"?parseKrakenPrecisionFrame(event.data):JSON.parse(event.data);}
        catch{stopWithError("INVALID_JSON");return;}
        if(payload&&typeof payload==="object"&&!Array.isArray(payload)){
          const ack=payload as Record<string,unknown>;
          if(ack.success===false||ack.event==="error"){
            stopWithError("SUBSCRIPTION_REJECTED");return;
          }
        }
        const result=reducer.push(payload,receivedAt);
        if(!result)return;
        if(result.kind==="gap"){stopWithError(result.reason);return;}
        if(result.kind==="book"){
          book=result.book;bookAt=result.book.observedAt;
          bookHistory=[...bookHistory,result.book].slice(-CHART_MAX_BOOKS);
          depthFrames=[...depthFrames,result.book].slice(-CHART_MAX_BOOKS);
        }else{
          for(const trade of result.trades){
            if(seen.has(trade.id))continue;
            seen.add(trade.id);fifo.push(trade.id);
            if(fifo.length>5_000)seen.delete(fifo.shift()!);
            if(sessionStartedAt===null)sessionStartedAt=trade.time;
            if(trade.side==="B")buy+=trade.quoteNotional;
            else sell+=trade.quoteNotional;
            count++;
            tradesAt=Math.max(tradesAt??0,trade.time);
            newest=[trade,...newest].slice(0,24);
            prints.push(trade);
          }
        }
        publish();
      };
        current.onerror=()=>{if(ws===socket)stopWithError("WEBSOCKET_ERROR");};
        current.onclose=()=>{
          window.clearTimeout(timeout);
          if(ws!==socket||stopped)return;
          stopWithError("WEBSOCKET_DISCONNECTED");
        };
      }
    } catch {
      close();
      if(!stopped){issue="VENUE_OR_CONTRACT_METADATA_UNAVAILABLE";publish();attempts++;schedule();}
    }
  }
  const onState=()=>{
    if(!visible()){
      if(retry!==null){window.clearTimeout(retry);retry=null;}
      close();clearObserved();publish();
    }else if(!ws){void open();}
  };
  const onTick=()=>{
    if(stopped)return;
    if(online&&Date.now()-receivedAt>30_000){stopWithError("FEED_IDLE");return;}
    if(online&&ws?.readyState===WebSocket.OPEN&&
      feed.venue.startsWith("bybit-")&&Date.now()-receivedAt>15_000){
      ws.send(JSON.stringify({op:"ping"}));
    }
    if(online&&ws?.readyState===WebSocket.OPEN&&
      feed.venue.startsWith("okx-")&&Date.now()-receivedAt>15_000)ws.send("ping");
    publish();
  };
  document.addEventListener("visibilitychange",onState);
  window.addEventListener("online",onState);window.addEventListener("offline",onState);
  tick=window.setInterval(onTick,3_000);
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
