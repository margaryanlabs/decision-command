import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight, Database, RefreshCw, Search } from "lucide-react";
import type { HelixInstrument,HelixSegment,HelixVenue } from "@/domain/veto-helix-market-universe";
import { helixExecutionPath,helixExecutionPathMatrix } from "@/domain/veto-helix-execution-path";
import "./veto-helix-market-universe.css";

type Result = {ok:true;venue:HelixVenue;segment:HelixSegment;
  q:string;items:HelixInstrument[];total:number;offset:number;limit:number;
  complete:boolean;hasMore:boolean;observedAt:string;liveExecutionAuthorized:false};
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
  if(!response.ok)throw Error("UNIVERSE_UNAVAILABLE");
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
  return x as Result;
}

export function VetoHelixMarketUniverse({ru}:{ru:boolean}) {
  const [venue,setVenue]=useState<HelixVenue>("binance");
  const [segment,setSegment]=useState<HelixSegment>("spot");
  const [search,setSearch]=useState("");
  const [query,setQuery]=useState("");
  const [status,setStatus]=useState<Load>("loading");
  const [result,setResult]=useState<Result|null>(null);
  const [rows,setRows]=useState<HelixInstrument[]>([]);
  const [append,setAppend]=useState(false);
  const [revision,setRevision]=useState(0);
  const [selectedSymbol,setSelectedSymbol]=useState<string|null>(null);
  const appendController=useRef<AbortController|null>(null);

  const request=useCallback((offset:number,signal:AbortSignal)=>
    fetchUniverse(venue,segment,query,offset,signal),[venue,segment,query]);
  useEffect(()=>{
    const abort=new AbortController();
    appendController.current?.abort();
    setAppend(false);setSelectedSymbol(null);
    setRows([]);setResult(null);setStatus("loading");
    void request(0,abort.signal).then(incoming=>{
      if(abort.signal.aborted)return;
      setRows(incoming.items);setResult(incoming);setStatus("ready");
    }).catch(()=>{
      if(!abort.signal.aborted)setStatus("failed");
    });
    return ()=>{abort.abort();appendController.current?.abort();};
  },[request,revision]);
  const more=async()=>{
    if(!result?.hasMore||append)return;
    const abort=new AbortController();
    appendController.current=abort;
    setAppend(true);
    try{
      const incoming=await request(result.offset+result.items.length,abort.signal);
      if(abort.signal.aborted)return;
      setRows(prev=>[...prev,...incoming.items.filter(x=>!prev.some(y=>y.symbol===x.symbol))]);
      setResult(incoming);
    }catch{if(!abort.signal.aborted)setStatus("failed");}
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
        <h2 id="vhp-universe-title">{ru?"Рынки и торговые инструменты":"Explore instruments across exchanges"}</h2>
        <p>{ru
          ? "Открытый каталог действующих биржевых инструментов. Он показывает рынки для исследования, а не автоматический допуск к торговле HELIX."
          : "A live public listing of exchange instruments for research. Market discovery does not imply that HELIX is authorized to trade the selected instrument."}</p>
      </div>
      <button className="vhp-universe-refresh" type="button" onClick={()=>setRevision(n=>n+1)} disabled={status==="loading"||append}>
        <RefreshCw size={14} aria-hidden="true"/>{ru?"Обновить":"Refresh"}
      </button>
    </header>
    <div className="vhp-universe-coverage" aria-label={ru?"Поддержка режима HELIX":"HELIX market support"}>
      <span className="vhp-universe-coverage-label">{ru?"Статус торгового режима HELIX":"HELIX execution pathway"}</span>
      <strong>{coverage?.path==="CONDITIONAL"
        ? (ru?"Серверный маршрут · требуется проверка счёта":"Server pathway · account checks required")
        : (ru?"Исследование · реальные ордера ещё не сертифицированы":"Research only · live orders not certified")}</strong>
      <small>{ru
        ? "Наличие API биржи и торговой пары само по себе не разрешает HELIX отправлять ордера."
        : "A listed market or available exchange API never grants trading permission on its own."}</small>
    </div>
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
    {status==="failed"&&<p className="vhp-universe-state" role="alert">
      {ru?"Биржа или сервер не подтвердили каталог. Повторите запрос.":"The exchange or server did not confirm this market catalogue. Retry."}</p>}
    {result&&<>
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
          <span>{ru?"Реальная торговля HELIX":"HELIX live execution"}</span>
          <strong>{selectedPath?.status==="CONDITIONAL_SERVER_PATH"
            ? (ru?"Есть серверный путь · допуск не подтверждён":"Server path available · NOT authorized")
            : (ru?"Только исследование · исполнение не включено":"Research only · execution not enabled")}</strong>
          <small>{selectedPath?.status==="CONDITIONAL_SERVER_PATH"
            ? (ru
              ? "Для реальных сделок потребуются действующая подписка, ключ биржи, проверенный аккаунт, допуск стратегии, Risk Firewall и разрешение исполняющего сервера."
              : "Live orders require active membership, approved exchange credentials, verified account, strategy release, Risk Firewall and server execution permission.")
            : (ru
              ? "Этот инструмент пока доступен для изучения рыночных данных, но не для запуска торгового HELIX."
              : "This instrument is discoverable for market research, but does not have a certified HELIX managed-bot order path.")}</small>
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
        <p>{ru
          ? "Это справочные биржевые параметры, не подтверждение разрешения реальных сделок HELIX."
          : "Public contract metadata only; not an authorization for HELIX live orders."}</p>
      </section>}
      {result.total===0&&<p className="vhp-universe-state">{ru?"По заданному запросу инструменты не найдены.":"No instruments match this query."}</p>}
      {result.hasMore&&<button type="button" className="vhp-universe-more"
        disabled={append} onClick={()=>void more()}>
        {append?(ru?"Загружаем…":"Loading…"):(ru?"Показать ещё":"Load more")}
      </button>}
    </>}
    <p className="vhp-universe-disclaimer">{ru
      ? "Биржевой статус TRADING означает наличие инструмента на площадке. Разрешение реальных ордеров определяется отдельно: биржа, права счёта, поддержка продукта, стратегия и Risk Firewall. COIN-M отличается от USDⓈ-M маржой, размером контрактов и расчётами."
      : "Exchange-listed TRADING markets are not HELIX-approved order destinations. Live permission requires separate venue, owner-account, strategy release and Risk Firewall checks. COIN-M uses different collateral and contract-sizing semantics from USDⓈ-M."}</p>
  </section>;
}
