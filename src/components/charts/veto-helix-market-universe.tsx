import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight, Database, RefreshCw, Search, Compass, MoveUpRight } from "lucide-react";
import type { HelixInstrument,HelixSegment,HelixVenue } from "@/domain/veto-helix-market-universe";
import { helixExecutionPath,helixExecutionPathMatrix } from "@/domain/veto-helix-execution-path";
import {validHelixCataloguePage,canAppendHelixCataloguePage} from "@/domain/veto-helix-catalogue-page";
import {catalogueRetryUntil} from "@/domain/veto-helix-catalogue-retry";
import "./veto-helix-market-universe.css";
class CatalogueCooldown extends Error { constructor(readonly until:number){super("CATALOGUE_COOLDOWN");} }

type Result = {ok:true;venue:HelixVenue;segment:HelixSegment;
  q:string;items:HelixInstrument[];total:number;offset:number;limit:number;
  complete:boolean;hasMore:boolean;observedAt:string;liveExecutionAuthorized:false;
  stale?:boolean;retryAfterSeconds?:number|null};
type Load = "loading"|"ready"|"failed";
const segmentLabels:Record<HelixSegment,readonly [string,string]>={
  spot:["Spot","Spot"],
  usd_m:["USDⓈ-M · USDT / USDC","USDⓈ-M · USDT / USDC"],
  coin_m:["COIN-M · inverse","COIN-M · inverse"],
};
const venues:readonly {id:HelixVenue;name:string}[]=[
  {id:"binance",name:"Binance"},
  {id:"bybit",name:"Bybit"},
  {id:"okx",name:"OKX"},
];
const isItem=(x:unknown):x is HelixInstrument=>
  !!x&&typeof x==="object"&&
  typeof (x as HelixInstrument).symbol==="string"&&
  typeof (x as HelixInstrument).base==="string"&&
  typeof (x as HelixInstrument).quote==="string"&&
  (x as HelixInstrument).liveExecutionGrant===false;

async function fetchUniverse(
  venue:HelixVenue,segment:HelixSegment,q:string,offset:number,signal:AbortSignal,
):Promise<Result>{
  const query=new URLSearchParams({venue,segment,q:q.trim().toUpperCase(),
    offset:String(offset),limit:"60"});
  const response=await fetch("/api/helix-market-universe?"+query.toString(),{
    signal,cache:"no-store",headers:{Accept:"application/json"},
  });
  if(!response.ok){
    const until=catalogueRetryUntil(response.status,response.headers.get("Retry-After"),Date.now());
    if(until!==null)throw new CatalogueCooldown(until);
    throw Error("UNIVERSE_UNAVAILABLE");
  }
  const raw:unknown=await response.json();
  if(!raw||typeof raw!=="object")throw Error("UNIVERSE_INVALID");
  const x=raw as Partial<Result>;
  if(x.ok!==true||x.venue!==venue||x.segment!==segment||!Array.isArray(x.items)||
    !x.items.every(isItem)||!Number.isSafeInteger(x.total)||Number(x.total)<0||
    !Number.isSafeInteger(x.offset)||x.offset!==offset||
    typeof x.complete!=="boolean"||typeof x.hasMore!=="boolean"||
    x.liveExecutionAuthorized!==false||typeof x.observedAt!=="string"||
    !Number.isFinite(Date.parse(x.observedAt)))
    throw Error("UNIVERSE_INVALID");
  if(!validHelixCataloguePage(x,{venue,segment,q:q.trim().toUpperCase(),offset,limit:60}))throw Error("UNIVERSE_INVALID");
  if(x.stale===true&&(venue!=="binance"||typeof x.retryAfterSeconds!=="number"||!Number.isSafeInteger(x.retryAfterSeconds)||x.retryAfterSeconds<=0||x.retryAfterSeconds>999999))throw Error("UNIVERSE_INVALID");
  return x as Result;
}

export function VetoHelixMarketUniverse({ru}:{ru:boolean}) {
  const [venue,setVenue]=useState<HelixVenue>("binance");
  const [segment,setSegment]=useState<HelixSegment>("spot");
  const [search,setSearch]=useState("");
  const [query,setQuery]=useState("");
  const [status,setStatus]=useState<Load>("loading");
  const [loadedResult,setResult]=useState<Result|null>(null);
  const result=loadedResult?.venue===venue&&loadedResult.segment===segment&&loadedResult.q===query.trim().toUpperCase()?loadedResult:null;
  const [rows,setRows]=useState<HelixInstrument[]>([]);
  const [append,setAppend]=useState(false);
  const [appendIssue,setAppendIssue]=useState(false);
  const [revision,setRevision]=useState(0);
  const [cooldowns,setCooldowns]=useState<Record<string,number>>({});
  const scopeKey=venue+":"+segment;
  const retryUntil=cooldowns[scopeKey]??0;
  const blocked=retryUntil>Date.now();
  useEffect(()=>{
    if(!blocked)return;
    const timer=setTimeout(()=>setCooldowns(previous=>{
      if(previous[scopeKey]!==retryUntil)return previous;
      const next={...previous};delete next[scopeKey];return next;
    }),Math.max(0,retryUntil-Date.now())+10);
    return ()=>clearTimeout(timer);
  },[scopeKey,retryUntil,blocked]);
  const [selectedSymbol,setSelectedSymbol]=useState<string|null>(null);
  const appendController=useRef<AbortController|null>(null);

  const request=useCallback((offset:number,signal:AbortSignal)=>
    fetchUniverse(venue,segment,query,offset,signal),[venue,segment,query]);
  useEffect(()=>{
    const abort=new AbortController();
    appendController.current?.abort();
    setAppend(false);setAppendIssue(false);setSelectedSymbol(null);
    setRows([]);setResult(null);setStatus("loading");
    if(blocked){setStatus("failed");return ()=>abort.abort();}
    void request(0,abort.signal).then(incoming=>{
      if(abort.signal.aborted)return;
      setRows(incoming.items);setResult(incoming);setStatus("ready");
    }).catch(error=>{
      if(!abort.signal.aborted){
        if(error instanceof CatalogueCooldown)setCooldowns(previous=>({...previous,[scopeKey]:error.until}));
        setStatus("failed");
      }
    });
    return ()=>{abort.abort();appendController.current?.abort();};
  },[request,revision]);
  const more=async()=>{
    if(!result?.hasMore||append||blocked)return;
    const abort=new AbortController();
    appendController.current=abort;
    setAppend(true);setAppendIssue(false);
    try{
      const incoming=await request(result.offset+result.items.length,abort.signal);
      if(abort.signal.aborted)return;
      if(!canAppendHelixCataloguePage(result,incoming)){
        setRevision(n=>n+1);
        return;
      }
      if(incoming.items.some(x=>rows.some(y=>y.symbol===x.symbol)))throw Error("DUPLICATE_INSTRUMENT");
      setRows(prev=>[...prev,...incoming.items]);
      setResult(incoming);
    }catch(error){if(!abort.signal.aborted){
      if(error instanceof CatalogueCooldown)setCooldowns(previous=>({...previous,[scopeKey]:error.until}));
      setAppendIssue(true);
    }}
    finally{
      if(appendController.current===abort){appendController.current=null;setAppend(false);}
    }
  };
  const selected=rows.find(row=>row.symbol===selectedSymbol);
  const selectedPath=selected?helixExecutionPath(selected):null;
  const coverage=helixExecutionPathMatrix().find(entry=>entry.venue===venue&&entry.segment===segment);
  return <section className="vhp-universe" aria-labelledby="vhp-universe-title" data-helix-market-universe>
    <header className="vhp-universe-head">
      <div>
        <span className="vhp-universe-kicker"><Database size={13} aria-hidden="true"/> HELIX / MARKET UNIVERSE</span>
        <h2 id="vhp-universe-title">{ru?"Весь рынок. Один исследовательский центр.":"Explore the markets in one place."}</h2>
        <p>{ru
          ? "Откройте спот и бессрочные рынки Binance, Bybit и OKX. Выбирайте биржу, находите инструменты и изучайте их параметры."
          : "Discover spot and perpetual markets across Binance, Bybit and OKX. Find instruments, compare venues and explore market details."}</p>
      </div>
      <button className="vhp-universe-refresh" type="button" onClick={()=>setRevision(n=>n+1)} disabled={status==="loading"||append||blocked}>
        <RefreshCw size={14} aria-hidden="true"/>{ru?"Обновить":"Refresh"}
      </button>
    </header>
    <div className="vh248-market-highlights" aria-label={ru?"Возможности каталога":"Market catalogue highlights"}>
      <span><Compass size={15} aria-hidden="true"/> {ru?"3 биржи":"3 venues"}</span>
      <span>{ru?"Спот и деривативы":"Spot & derivatives"}</span>
      <span>{ru?"Поиск реальных инструментов":"Real instrument discovery"}</span>
    </div>
    <details className="vhp-universe-coverage">
      <summary>{ru?"Поддержка торговых режимов":"Market execution information"}</summary>
      <div className="vh248-market-coverage-details">
        <span className="vhp-universe-coverage-label">{ru?"Маршрут HELIX":"HELIX execution pathway"}</span>
        <strong>{coverage?.path==="CONDITIONAL"
          ? (ru?"Работа со счётом после подключения":"Account-connected execution path")
          : (ru?"Каталог для изучения рынков":"Research catalogue")}</strong>
        <small>{ru
          ?"Доступность реальных сделок определяется подключением, правами счёта и проверками риска."
          :"Actual order access depends on connected-account permissions and risk controls."}</small>
      </div>
    </details>
    <details className="vhp-market-matrix">
      <summary>{ru?"Карта рынков и поддержки":"Exchange market coverage matrix"}</summary>
      <div className="vhp-market-matrix-grid">
        {helixExecutionPathMatrix().map(entry=><button type="button"
          key={entry.venue+":"+entry.segment}
          aria-pressed={venue===entry.venue&&segment===entry.segment}
          onClick={()=>{
            setVenue(entry.venue);setSegment(entry.segment);
            setSearch("");setQuery("");
          }}>
          <span>{venues.find(v=>v.id===entry.venue)?.name??entry.venue}</span>
          <strong>{segmentLabels[entry.segment][ru?0:1]}</strong>
          <small>{entry.path==="CONDITIONAL"
            ? (ru?"Маршрут · проверка допуска":"Server path · authorization required")
            : (ru?"Для исследования":"Research discovery")}</small>
        </button>)}
      </div>
    </details>
    <div className="vhp-universe-controls">
      <label>{ru?"Биржа":"Venue"}
        <select value={venue} onChange={e=>setVenue(e.target.value as HelixVenue)}>
          {venues.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}
        </select>
      </label>
      <label>{ru?"Рынок":"Market type"}
        <select value={segment} onChange={e=>setSegment(e.target.value as HelixSegment)}>
          {(Object.keys(segmentLabels) as HelixSegment[]).map(key=>
            <option key={key} value={key}>{segmentLabels[key][ru?0:1]}</option>)}
        </select>
      </label>
      <form onSubmit={e=>{e.preventDefault();setQuery(search.trim().toUpperCase());}}>
        <label htmlFor="vhp-universe-q">{ru?"Найти инструмент":"Find instruments"}</label>
        <div>
          <Search size={15} aria-hidden="true"/>
          <input id="vhp-universe-q" value={search} autoComplete="off" maxLength={24}
            onChange={e=>setSearch(e.target.value.toUpperCase().replace(/[^A-Z0-9._-]/g,""))}
            placeholder={ru?"BTC, ETH, SOL, USDT…":"BTC, ETH, SOL, USDT…"} />
          <button type="submit" aria-label={ru?"Искать":"Search"}><ArrowRight size={15}/></button>
        </div>
      </form>
    </div>
    {status==="loading"&&<p className="vhp-universe-state" role="status">
      {ru?"Получаем актуальный каталог биржи…":"Retrieving exchange market metadata…"}</p>}
    {status==="failed"&&<section className="vh248-market-recovery" role="alert">
      <div className="vh248-market-recovery-symbol"><Database size={24} aria-hidden="true"/></div>
      <div className="vh248-market-recovery-copy">
        <strong>{blocked?(ru?"Биржа ограничила частоту запросов":"Exchange request limit"):(ru?"Каталог обновляется":"This catalogue is refreshing")}</strong>
        {blocked&&<p>{ru?"Следующая попытка после ":"Try again after "}{new Date(retryUntil).toLocaleString(ru?"ru-RU":"en-GB",{timeZone:"UTC"})} UTC.</p>}
        <p>{ru?"Данные выбранной биржи сейчас недоступны. Повторите запрос или откройте другую площадку."
          :"The selected exchange catalogue is temporarily unavailable. Retry or choose another venue."}</p>
        <div className="vh248-market-recovery-actions">
          <button type="button" disabled={blocked} onClick={()=>setRevision(n=>n+1)}>
            <RefreshCw size={14} aria-hidden="true"/>{ru?"Повторить":"Retry"}
          </button>
          {venues.filter(v=>v.id!==venue).map(v=><button type="button" key={v.id}
            onClick={()=>{setVenue(v.id);setSegment("spot");setSelectedSymbol(null);}}>
            {v.name} <MoveUpRight size={13} aria-hidden="true"/>
          </button>)}
        </div>
      </div>
    </section>}
    {result&&<>
      {result.stale===true&&<div className="vh248-market-recovery" role="status"><div className="vh248-market-recovery-copy"><strong>{ru?"Сохранённый каталог Binance":"Last available Binance catalogue"}</strong><p>{ru?"Биржа временно ограничила запросы. Показаны ранее полученные параметры инструментов, не текущие котировки и не подтверждение торгового доступа.":"The exchange is temporarily limiting requests. Previously retrieved instrument metadata is shown, not current quotes or trading authorization."}</p><small>{ru?"Получено: ":"Observed: "}{new Date(result.observedAt).toLocaleString(ru?"ru-RU":"en-GB",{timeZone:"UTC"})} UTC</small></div></div>}
      <div className="vhp-universe-meta" role="status">
        <strong>{ru?"Найдено инструментов":"Instruments found"}: {result.total.toLocaleString(ru?"ru-RU":"en-US")}</strong>
        <span>{ru?"Снимок метаданных":"Exchange snapshot"} · {new Date(result.observedAt).toLocaleString(ru?"ru-RU":"en-GB",{timeZone:"UTC"})} UTC</span>
        {!result.complete&&<span>{ru?"Выборка неполная: ограничение страниц биржи":"Partial listing: exchange pagination limit"}</span>}
      </div>
      <div className="vhp-universe-table" role="region" tabIndex={0} aria-label={ru?"Список инструментов":"Instrument listings"}>
        <table>
          <thead><tr>{(ru?["Инструмент","Контракт","Маржа","Шаг цены","Шаг объёма"]:["Instrument","Contract","Settlement","Price tick","Qty step"])
            .map(x=><th key={x} scope="col">{x}</th>)}</tr></thead>
          <tbody>{rows.map(x=><tr key={x.symbol}>
            <th scope="row"><button type="button" className="vhp-universe-symbol" aria-pressed={selectedSymbol===x.symbol}
              onClick={()=>setSelectedSymbol(current=>current===x.symbol?null:x.symbol)}>{x.symbol}</button><small>{x.base}/{x.quote}</small></th>
            <td>{x.contractType}</td>
            <td>{x.settlement??"—"}</td>
            <td>{x.priceTick??"—"}</td>
            <td>{x.quantityStep??"—"} <small>{x.quantityUnit}</small></td>
          </tr>)}</tbody>
        </table>
      </div>
      {selected&&<section className="vhp-universe-details" aria-label={ru?"Правила инструмента":"Instrument contract rules"}>
        <strong>{selected.symbol} <small>{ru?"Биржевые параметры":"Exchange metadata"}</small></strong>
        <div className="vhp-universe-certification">
          <span>HELIX / INSTRUMENT INTELLIGENCE</span>
          <strong>{ru?"Рыночные параметры и сценарии":"Market context & instrument research"}</strong>
          <details className="vh248-market-eligibility">
            <summary>{ru?"Возможности торговли этим инструментом":"Trading capabilities for this instrument"}</summary>
            <strong>{selectedPath?.status==="CONDITIONAL_SERVER_PATH"
              ? (ru?"Проверка подключения":"Server path available · NOT authorized")
              : (ru?"Для исследования":"Research only · execution not enabled")}</strong>
            <small>{selectedPath?.status==="CONDITIONAL_SERVER_PATH"
              ? (ru
                ?"Перед исполнением необходимо подтвердить конкретный счёт, торговый режим, стратегию и параметры риска."
                :"Live orders require confirmed account permissions, venue support, strategy release and risk checks.")
              : (ru
                ?"Этот инструмент доступен для изучения рыночных условий. Отдельного торгового маршрута HELIX сейчас нет."
                :"Research only. No confirmed HELIX managed-order route is currently available for this instrument.")}</small>
          </details>
        </div>
        <dl>
          {(ru?[
            ["Тип контракта",selected.contractType],["Шаг цены",selected.priceTick??"—"],
            ["Шаг объёма",selected.quantityStep??"—"],["Минимальное количество",selected.minQuantity??"—"],
            ["Минимальный номинал",selected.minNotional??"—"],["Размер контракта",selected.contractSize??"—"],
          ]:[
            ["Contract type",selected.contractType],["Price tick",selected.priceTick??"—"],
            ["Quantity step",selected.quantityStep??"—"],["Minimum quantity",selected.minQuantity??"—"],
            ["Minimum notional",selected.minNotional??"—"],["Contract size",selected.contractSize??"—"],
          ]).map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
        </dl>
      </section>}
      {result.total===0&&<div className="vh248-market-empty" role="status">
        <Search size={20} aria-hidden="true"/>
        <strong>{ru?"Ничего не найдено":"No matching instruments"}</strong>
        <p>{ru?"Попробуйте другой тикер или сбросьте поиск.":"Try another symbol or clear your search."}</p>
        <button type="button" onClick={()=>{setSearch("");setQuery("");}}>{ru?"Показать все":"Show all"}</button>
      </div>}
      {appendIssue&&<div className="vh248-market-pagination-warning" role="alert">
        <span>{ru?"Не удалось загрузить следующую страницу. Показанные инструменты сохранены.":"Could not load the next page. Existing results are preserved."}</span>
        <button type="button" disabled={blocked} onClick={()=>void more()}>{ru?"Попробовать снова":"Try again"}</button>
      </div>}
      {result.hasMore&&<button type="button" className="vhp-universe-more"
        disabled={append||blocked} onClick={()=>void more()}>
        {append?(ru?"Загружаем…":"Loading…"):(ru?"Показать ещё":"Load more")}
      </button>}
    </>}
    <details className="vh248-market-terms">
      <summary>{ru?"О типах контрактов и доступе к торговле":"About contract types and trading access"}</summary>
      <p>{ru
        ?"Котировки и биржевые спецификации используются для исследования. Разрешение на торговлю, права подключённого счёта и параметры риска проверяются отдельно. Для COIN-M и USDⓈ-M различаются расчётная валюта и размер контракта."
        :"Market listings and specifications support research. Trade permissions and risk controls are checked for each connected account. COIN-M and USDⓈ-M use different settlement and contract sizes."}</p>
    </details>
  </section>;
}
