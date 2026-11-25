import { useEffect, useState } from "react";
import { fetchCandles, type Candle } from "@/data/market/market-intelligence";
import type { VetoMarket } from "@/domain/veto-market-catalog";
import { extendedSpan, extendedVenue, decodeExtendedCandle, extendedHistoryIsCurrent, type ExtendedInterval } from "@/domain/chart-extended-view";
import { aggregateClosedSeconds, isDerivedSecondInterval } from "@/domain/chart-second-aggregation";
import { formingCandleCanFollow } from "@/data/market/chart-open-candle";

type Feed = { key: string; rows: Candle[]; forming: Candle | null; phase: "loading" | "snapshot" | "live" | "reconnecting" | "unavailable" | "stale"; receivedAt: number | null };
const empty = (key: string): Feed => ({key,rows:[],forming:null,phase:"loading",receivedAt:null});
export function useExtendedChartFeed(market: VetoMarket, interval: ExtendedInterval): Feed {
  const key=market.coin+":"+interval;
  const [feed,setFeed]=useState<Feed>(()=>empty(key));
  useEffect(()=>{
    setFeed(empty(key));
    const venue=extendedVenue(market);
    if(!venue) return;
    const span=extendedSpan(venue,interval);
    if(!span)return;
    const derived=isDerivedSecondInterval(interval);
    const streamInterval=derived?"1s":interval;
    const endpoint=venue==="hyperliquid"?"wss://api.hyperliquid.xyz/ws":
      (venue==="binance-spot"?"wss://data-stream.binance.vision/ws/":"wss://fstream.binance.com/market/ws/")+
        market.binanceSymbol!.toLowerCase()+"@kline_"+streamInterval;
    let stopped=false, socket:WebSocket|null=null, controller:AbortController|null=null;
    let pollTimer:number|undefined, retryTimer:number|undefined;
    let lastMessage=0, lastPing=0, receivedAt:number|null=null, retry=0, nextPollFull=true, backoffUntil=0;
    let lastPublishedRows:Candle[]=[];
    let phase:Feed["phase"]="loading", forming:Candle|null=null;
    let history=new Map<number,Candle>(), seconds=new Map<number,Candle>(), finalStream=new Map<number,Candle>();
    const merge=(rows:readonly Candle[])=>{
      for(const row of rows)history.set(row.openTime,row);
      const sorted=[...history.values()].sort((a,b)=>a.openTime-b.openTime).slice(-240);
      history=new Map(sorted.map(row=>[row.openTime,row]));
    };
    const publish=()=>{
      if(stopped)return;
      const now=Date.now();
      const current=forming&&forming.closeTime>=now&&(!lastMessage||now-lastMessage<45000)?forming:null;
      const rows=[...history.values()];
      if(rows.length!==lastPublishedRows.length||rows.some((row,i)=>row!==lastPublishedRows[i]))lastPublishedRows=rows;
      const fresh=extendedHistoryIsCurrent(lastPublishedRows.at(-1)?.closeTime??null,span,now);
      const visiblePhase=(phase==="snapshot"||phase==="live")&&!fresh?"stale":phase;
      const next:Feed={key,rows:lastPublishedRows,forming:current,phase:visiblePhase,receivedAt};
      setFeed(previous=>previous.key===next.key&&previous.rows===next.rows&&previous.forming===next.forming&&previous.phase===next.phase&&previous.receivedAt===next.receivedAt?previous:next);
    };
    const poll=async()=>{
      window.clearTimeout(pollTimer);
      if(stopped||controller||document.hidden||!navigator.onLine)return;
      if(Date.now()<backoffUntil){pollTimer=window.setTimeout(poll,backoffUntil-Date.now());return;}
      const abort=new AbortController(); controller=abort;
      const full=nextPollFull; nextPollFull=false;
      let deadline:number|undefined;
      const timeout=new Promise<never>((_,reject)=>{deadline=window.setTimeout(()=>{abort.abort();reject(Error("EXTENDED_SOURCE_TIMEOUT"));},15000);});
      try{
        const started=Date.now();
        const rows=await Promise.race([fetchCandles(market.coin,interval,full?120:Math.min(120,Math.max(4,Math.ceil(35000/span)+2)),abort.signal),timeout]);
        if(stopped||abort.signal.aborted)return;
        const closed=rows.filter(row=>row.closeTime<started);
        if(!closed.length)throw Error("EMPTY_EXTENDED_HISTORY");
        merge(closed);
        // REST is authoritative for closed history; preserve newer stream bars.
        for(const row of closed)finalStream.delete(row.openTime);
        merge([...finalStream.values()]);
        receivedAt=Date.now();
        if(phase!=="live")phase="snapshot";
        const open=rows.at(-1);
        if(open&&open.closeTime>=started&&open.openTime<=started&&
          (!forming||formingCandleCanFollow(forming,open)))forming=open;
      }catch(error){
        if(!stopped){
          const code=error instanceof Error?error.message.match(/(?:HTTP_|info )(429|451)$/)?.[1]:undefined;
          if(code)backoffUntil=Date.now()+(code==="429"?120000:300000);
          nextPollFull=true;
          if(phase!=="live")phase=history.size?"reconnecting":"unavailable";
        }
      }finally{
        window.clearTimeout(deadline);
        if(controller===abort)controller=null;
        if(!stopped){publish();window.clearTimeout(pollTimer);if(!document.hidden&&navigator.onLine)pollTimer=window.setTimeout(poll,Math.max(30000,backoffUntil-Date.now()));}
      }
    };
    const disconnect=()=>{
      window.clearTimeout(retryTimer);
      const old=socket;socket=null;old?.close();
      forming=null;seconds.clear();
    };
    const reconnect=()=>{
      disconnect();
      if(stopped||document.hidden||!navigator.onLine)return;
      phase="reconnecting";nextPollFull=true;publish();
      retryTimer=window.setTimeout(connect,Math.min(30000,1000*2**Math.min(retry++,5)));
    };
    function connect(){
      if(stopped||socket||document.hidden||!navigator.onLine||typeof WebSocket==="undefined")return;
      let ws:WebSocket;
      try{ws=new WebSocket(endpoint);}catch{reconnect();return;}
      socket=ws;lastMessage=Date.now();lastPing=0;
      ws.onopen=()=>{
        if(socket!==ws)return;
        if(venue==="hyperliquid")ws.send(JSON.stringify({method:"subscribe",subscription:{type:"candle",coin:market.coin,interval:streamInterval}}));
      };
      ws.onmessage=event=>{
        if(socket!==ws||typeof event.data!=="string"||event.data.length>512000)return;
        const now=Date.now();
        let frame:unknown;
        try{frame=JSON.parse(event.data);}catch{return;}
        const decoded=decodeExtendedCandle(frame,market,streamInterval,now);
        if(!decoded)return;
        const {row,closed}=decoded;
        lastMessage=now;retry=0;
        // Socket activity is not itself a completed observation candle.
        if(derived){
          if(!closed)return;
          const previous=seconds.get(row.openTime);
          if(previous&&!formingCandleCanFollow(previous,row))return;
          seconds.set(row.openTime,row);
          const cutoff=row.openTime-120000;
          for(const time of seconds.keys())if(time<cutoff)seconds.delete(time);
          const complete=aggregateClosedSeconds([...seconds.values()].sort((a,b)=>a.openTime-b.openTime),interval,now);
          const fresh=complete.filter(bar=>!history.has(bar.openTime));
          for(const bar of fresh)finalStream.set(bar.openTime,bar);
          if(fresh.length){merge(fresh);receivedAt=now;phase="live";}
        }else if(closed){
          if(!finalStream.has(row.openTime)&&!history.has(row.openTime)){finalStream.set(row.openTime,row);merge([row]);receivedAt=now;phase="live";}
          if(forming?.openTime===row.openTime)forming=null;
        }else if(row.closeTime>=now&&(!forming||formingCandleCanFollow(forming,row))){forming=row;receivedAt=now;phase="live";}
        while(finalStream.size>240)finalStream.delete(finalStream.keys().next().value!);
      };
      ws.onerror=ws.onclose=()=>{if(socket===ws)reconnect();};
    }
    const visibility=()=>{
      if(document.hidden||!navigator.onLine){
        disconnect();controller?.abort();window.clearTimeout(pollTimer);
        phase=history.size?"snapshot":"unavailable";publish();return;
      }
      nextPollFull=true;window.clearTimeout(pollTimer);void poll();connect();
    };
    const heartbeat=window.setInterval(()=>{
      if(socket&&Date.now()-lastMessage>45000)reconnect();
      else if(socket?.readyState===WebSocket.OPEN&&venue==="hyperliquid"&&Date.now()-Math.max(lastMessage,lastPing)>20000){
        lastPing=Date.now();socket.send(JSON.stringify({method:"ping"}));
      }
      publish();
    },1000);
    void poll();connect();
    document.addEventListener("visibilitychange",visibility);
    window.addEventListener("online",visibility);window.addEventListener("offline",visibility);
    return()=>{
      stopped=true;disconnect();controller?.abort();window.clearTimeout(pollTimer);window.clearInterval(heartbeat);
      document.removeEventListener("visibilitychange",visibility);
      window.removeEventListener("online",visibility);window.removeEventListener("offline",visibility);
    };
  },[key,market.coin,market.venue,market.binanceMarket,market.binanceSymbol,interval]);
  return feed.key===key?feed:empty(key);
}
