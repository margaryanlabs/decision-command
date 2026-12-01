import { useEffect, useState } from "react";
import { Activity, BellOff, ChevronDown, CircleAlert, History, Radio } from "lucide-react";
import { fetchPublicReadModelRows,publicReadModelConfigured } from "@/lib/public-read-model";
import { useEvidenceClock } from "@/hooks/use-evidence-clock";
import { parseSentinelPublicEvents,parseSentinelReceipt } from "@/domain/veto-sentinel-public";
import "./veto-sentinel-journal.css";

const SYMBOLS=new Set(["BTC","ETH","SOL"]);
const price=(n:number)=>new Intl.NumberFormat("en-US",{
  maximumFractionDigits:n<1?6:n<10?4:2,
}).format(n);
const short=(n:number)=>new Intl.NumberFormat("en-US",{
  maximumFractionDigits:1,
}).format(n>=1e6?n/1e6:n/1e3)+(n>=1e6?"M":"K");
const utc=(t:number,ru:boolean)=>new Date(t).toLocaleString(ru?"ru-RU":"en-US",{
  timeZone:"UTC",month:"short",day:"numeric",hour:"2-digit",minute:"2-digit",
})+" UTC";

/** Historical server journal, never a customer watch or a strategy signal. */
export function VetoSentinelJournal({symbol,ru,enabled}:{
  symbol:string;ru:boolean;enabled:boolean;
}){
  const [expanded,setExpanded]=useState(false);
  const valid=enabled&&SYMBOLS.has(symbol);
  const active=valid&&expanded&&publicReadModelConfigured;
  const stamp=useEvidenceClock();
  // This review shell intentionally has NO QueryClientProvider. V57 uses
  // the existing public read model directly, isolated to an explicit tap.
  const [statusRows,setStatusRows]=useState<unknown[]>([]);
  const [eventRows,setEventRows]=useState<unknown[]>([]);
  const [checking,setChecking]=useState(false);
  useEffect(()=>{
    setStatusRows([]);setEventRows([]);
    if(!active)return;
    let stopped=false;
    const controllers=new Set<AbortController>();
    const inFlight=new Set<"status"|"events">();
    const run=async(kind:"status"|"events")=>{
      if(stopped||inFlight.has(kind)||document.visibilityState==="hidden")return;
      inFlight.add(kind);
      const controller=new AbortController();
      controllers.add(controller);
      if(kind==="status")setChecking(true);
      const url=kind==="status"?
        "/veto_sentinel_status?select=symbol,venue,source_channel,state,last_message_at,checked_at,source_rule,trading_authorized&symbol=eq."+
          symbol+"&limit=1":
        "/veto_sentinel_events?select=event_id,venue,symbol,kind,side,price,quote_notional,source_time,observed_at&symbol=eq."+
          symbol+"&order=observed_at.desc&limit=12";
      try{
        const rows=await fetchPublicReadModelRows<unknown>(url,controller.signal);
        if(!stopped)(kind==="status"?setStatusRows:setEventRows)(rows);
      }catch{
        if(!stopped)(kind==="status"?setStatusRows:setEventRows)([]);
      }finally{
        inFlight.delete(kind);controllers.delete(controller);
        if(!stopped&&kind==="status")setChecking(false);
      }
    };
    void run("status");void run("events");
    const pollStatus=window.setInterval(()=>void run("status"),10_000);
    const pollEvents=window.setInterval(()=>void run("events"),20_000);
    const resume=()=>{if(document.visibilityState==="visible"){
      void run("status");void run("events");
    }else{for(const controller of controllers)controller.abort();}};
    document.addEventListener("visibilitychange",resume);
    return()=>{
      stopped=true;for(const controller of controllers)controller.abort();
      window.clearInterval(pollStatus);window.clearInterval(pollEvents);
      document.removeEventListener("visibilitychange",resume);
    };
  },[active,symbol]);
  const receipt=active?parseSentinelReceipt(statusRows[0],symbol,stamp):null;
  const observing=receipt?.status==="OBSERVING";
  const rows=active?parseSentinelPublicEvents(eventRows,symbol,stamp):[];
  return <section className="v57-journal" data-v57-sentinel
      data-v57-server={observing?"OBSERVING":"UNVERIFIED"}>
    <button type="button" className="v57-journal-toggle" aria-expanded={expanded}
      onClick={()=>setExpanded(value=>!value)}>
      <span className="v57-journal-title"><Radio size={15} aria-hidden="true"/>
        <strong>VETO / AUTONOMOUS SENTINEL</strong></span>
      <span className="v57-journal-state">{!expanded?(ru?"Проверить сервер":"Inspect server"):
        observing?"SERVER LIVE":active&&checking?(ru?"Проверка":"Checking"):
        (ru?"НЕ ПОДТВЕРЖДЕН":"UNVERIFIED")}</span>
      <ChevronDown size={15} aria-hidden="true"/>
    </button>
    {expanded&&<div className="v57-journal-body">
      {!valid?<p className="v57-journal-warning"><CircleAlert size={14}/>
        {ru?"Фоновый монитор только для BTC, ETH, SOL perpetual.":"Background monitoring is limited to BTC, ETH, SOL perpetual."}</p>:
      !publicReadModelConfigured?<p className="v57-journal-warning"><CircleAlert size={14}/>
        {ru?"Публичное хранилище не подключено. Фоновая работа не подтверждена.":
          "Public read model not connected. Background observation unverified."}</p>:
      !observing?<p className="v57-journal-warning"><CircleAlert size={14}/>
        {ru?"Нет свежего подтверждения работающего серверного наблюдателя. Не считайте мониторинг активным.":
          "No recent server heartbeat. Do not assume the 24/7 observer is operating."}</p>:
      <p className="v57-journal-active"><Activity size={14}/>
        {ru?"Есть свежий серверный L2 heartbeat. Непрерывность 24/7 и полнота сделок не гарантированы.":
          "Fresh server L2 heartbeat. No guarantee of 24/7 uptime or complete trade capture."}</p>}
      <div className="v57-journal-meta">
        <span>{ru?"СЕРВЕРНЫЙ ИСТОЧНИК":"SERVER SOURCE"}</span>
        <strong>Hyperliquid · {receipt?.sourceAt?utc(receipt.sourceAt,ru):"—"}</strong>
      </div>
      <div className="v57-journal-events-head">
        <span><History size={14}/>{ru?"Журнал подтверждённых событий":"Persisted event journal"}</span>
        <strong>{rows.length}</strong>
      </div>
      {rows.length>0?<ol className="v57-journal-list">
        {rows.map(e=><li key={e.id}>
          <div className="v57-journal-event-head">
            <b>{e.kind==="LARGE_PRINT"?
              (e.side==="B"?(ru?"Исполненная покупка":"Executed buy"):(ru?"Исполненная продажа":"Executed sell")):
              (e.side==="B"?(ru?"Перекос bid-заявок":"Resting bid imbalance"):(ru?"Перекос ask-заявок":"Resting ask imbalance"))}</b>
            <time dateTime={new Date(e.sourceTime).toISOString()}>{utc(e.sourceTime,ru)}</time>
          </div>
          <small>{short(e.quoteNotional)} USD · {ru?"Цена":"Price"} {price(e.price)} · Hyperliquid</small>
        </li>)}
      </ol>:<p className="v57-journal-empty">
        {ru?"События не загружены или отсутствуют. Мы не создаём демонстрационные записи.":
          "No archived events loaded or available; no synthetic records."}</p>}
      <div className="v57-journal-disclaimer"><BellOff size={13}/>
        <p>{ru?"Уведомления Telegram требуют включённого серверного бота и явной настройки получателя. Локальные Watch на этом экране не передаются на сервер.":
          "Telegram requires a configured server-side bot and opt-in recipient. Browser-local Watch records are not uploaded."}</p>
      </div>
    </div>}
  </section>;
}
