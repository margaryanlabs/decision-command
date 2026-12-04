import {useEffect,useState} from "react";
import {formatVetoPrice} from "@/domain/veto-price-format";
import {telegramMarkets,type TelegramQuote} from "@/domain/veto-telegram-markets";
import {words,type Lang} from "./client";
export function useMarketFeed<T>(query:string){
  const [state,setState]=useState<{query:string;value:T|null;failed:boolean}>({query,value:null,failed:false});
  const [retry,setRetry]=useState(0);
  useEffect(()=>{
    let running=false,active=true;
    let controller:AbortController|undefined;
    async function load(){
      if(running||document.hidden||!navigator.onLine)return;
      running=true;controller=new AbortController();
      const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(10_000)]);
      try{
        const result=await fetch("/api/veto-telegram?"+query,{signal});
        if(!result.ok)throw Error("MARKET_UNAVAILABLE");
        const value=await result.json() as T;
        if(active)setState({query,value,failed:false});
      }catch{
        if(active)setState(previous=>({query,value:previous.query===query?previous.value:null,failed:true}));
      }finally{running=false;}
    }
    const timer=window.setInterval(()=>void load(),65_000);
    const resume=()=>void load();
    document.addEventListener("visibilitychange",resume);
    window.addEventListener("online",resume);
    void load();
    return ()=>{active=false;controller?.abort();clearInterval(timer);
      document.removeEventListener("visibilitychange",resume);window.removeEventListener("online",resume);};
  },[query,retry]);
  return {value:state.query===query?state.value:null,failed:state.query===query&&state.failed,retry:()=>setRetry(n=>n+1)};
}
export function useTelegramQuotes(){
  return useMarketFeed<{quotes:TelegramQuote[]}>("view=quotes");
}

export function marketPref<T>(key:string,fallback:T):T{
  try{return JSON.parse(localStorage.getItem(key)??"null") as T??fallback;}catch{return fallback;}
}
export function persistMarketPref(key:string,value:unknown){
  try{localStorage.setItem(key,JSON.stringify(value));}catch{/* Telegram webviews may disable persistent storage. */}
}
const currency=(value:number)=>"$"+formatVetoPrice(value);
export function MarketList({lang,quotes,open}:{lang:Lang;quotes:TelegramQuote[];open:()=>void}){
  return <div className="tg-market-list">{telegramMarkets.slice(0,3).map(m=>{
    const q=quotes.find(x=>x.id===m.id);
    return <button type="button" className="tg-market-row" key={m.id} onClick={()=>{
      persistMarketPref("veto-tg-selected-market",m.id);open();
    }}>
      <span className="tg-symbol-avatar">{m.symbol.slice(0,1)}</span>
      <span><b>{m.symbol} <small>/ USD</small></b><small>{m.venue} · {m.name}</small></span>
      <span className="tg-market-numbers"><b>{q?currency(q.price):"—"}</b>
        <small data-direction={q?.change24h!=null&&!q.stale?q.change24h>=0?"up":"down":undefined}>{q?.stale?words(lang,"Delayed","Задержка"):
          q?.change24h!=null?(q.change24h>=0?"+":"")+q.change24h.toFixed(2)+"%":"—"}</small></span>
    </button>;
  })}</div>;
}
