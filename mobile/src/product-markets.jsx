import React,{useEffect,useMemo,useRef,useState} from "react";
import {ArrowUpRight,Search,Star,RefreshCw,Globe2,ChartCandlestick} from "lucide-react";
import {fetchChartMarkets} from "./production/data/market/market-intelligence.ts";
import {searchMarkets,marketDisplayName} from "./production/domain/veto-market-catalog.ts";
const origin="https://vetointelligence.com";
const categories=["all","watch","crypto","equity","index","commodity"];
export function ProductMarkets({ru,active,onOpenChart}){
 const t=(en,r)=>ru?r:en;
 const [catalog,setCatalog]=useState(null),[status,setStatus]=useState("idle"),[query,setQuery]=useState(""),[category,setCategory]=useState("all"),[watch,setWatch]=useState([]),[limit,setLimit]=useState(40),[observed,setObserved]=useState(null);
 const running=useRef(null);
 async function refresh(){
  if(running.current||!active)return;
  const controller=new AbortController();running.current=controller;setStatus("loading");
  try{const next=await fetchChartMarkets(controller.signal,{includeBinance:false});if(controller.signal.aborted)return;setCatalog(next);setObserved(Date.now());setStatus(next.markets.length?"ready":"unavailable")}
  catch{if(!controller.signal.aborted)setStatus("unavailable")}finally{if(running.current===controller)running.current=null}
 }
 useEffect(()=>{if(active&&!catalog)void refresh();return()=>{running.current?.abort();running.current=null}},[active]);
 const names={all:t("All","Все"),watch:t("Watchlist","Избранное"),crypto:t("Crypto","Крипто"),equity:t("Equity perps","Акции · перп."),index:t("Index perps","Индексы · перп."),commodity:t("Commodity perps","Сырьё · перп.")};
 const rows=useMemo(()=>{const base=(catalog?.markets??[]).filter(m=>category==="all"||(category==="watch"?watch.includes(m.coin):category==="crypto"?(!m.assetClass||m.assetClass==="crypto"):m.assetClass===category));return searchMarkets(base,query,'all',base.length)},[catalog,query,category,watch]);
 return <section className="workspace product-markets"><div className="product-title"><div><span className="eyebrow">VETO</span><h1>{t("Markets","Рынки")}</h1></div><button className="icon-button" aria-label={t("Refresh markets","Обновить рынки")} disabled={status==="loading"} onClick={refresh}><RefreshCw size={19}/></button></div>
 <label className="search"><Search size={17}/><input value={query} onChange={e=>{setQuery(e.target.value);setLimit(40)}} placeholder={t("Find an instrument","Найти инструмент")} aria-label={t("Search markets","Поиск рынков")}/></label>
 <div className="market-tabs" aria-label={t("Market categories","Категории рынков")}>{categories.map(k=><button key={k} aria-pressed={category===k} onClick={()=>{setCategory(k);setLimit(40)}}>{names[k]}</button>)}</div>
 <div className="source-line"><span>Hyperliquid</span><span role="status">{status==="loading"?t("Connecting…","Подключение…"):status==="ready"?t("Catalog received","Каталог получен"):t("Source unavailable","Источник недоступен")}</span></div>
 {observed&&<small className="market-time">{t("Catalog checked","Каталог проверен")} · {new Date(observed).toLocaleTimeString(ru?"ru":"en",{hour:"2-digit",minute:"2-digit"})} · {t("Not a price feed","Не поток котировок")}</small>}
 <div className="market-list">{rows.slice(0,limit).map(m=><div className="market-instrument" key={m.coin}><button className="instrument-main" onClick={()=>onOpenChart(m)}><span className="ticker-mark">{m.base.slice(0,2)}</span><span><strong>{m.base}/{m.quote}</strong><small>{marketDisplayName(m)} · {m.kind==="perp"?"Perp":"Spot"}{m.dex?" · "+m.dex:""}</small></span><ArrowUpRight size={16}/></button><button className="icon-button" aria-label={t("Watch ","Следить ")+m.coin} aria-pressed={watch.includes(m.coin)} onClick={()=>setWatch(v=>v.includes(m.coin)?v.filter(x=>x!==m.coin):[...v,m.coin])}><Star size={18} fill={watch.includes(m.coin)?"currentColor":"none"}/></button></div>)}</div>
 {rows.length>limit&&<button className="eye-watch" onClick={()=>setLimit(v=>v+40)}>{t("Show more","Показать ещё")}</button>}
 {!rows.length&&<p className="privacy-note">{status==="loading"?t("Waiting for the exchange.","Ожидаем ответ биржи."):t("No verified listings in this view.","Нет подтверждённых инструментов в этом разделе.")}</p>}
 <div className="product-links"><a href={origin+"/eye"}><Globe2 size={19}/><span><strong>VETO EYE</strong><small>{t("Global intelligence · web","Глобальный анализ · веб")}</small></span><ArrowUpRight size={16}/></a><a href={origin+"/veto-charts"}><ChartCandlestick size={19}/><span><strong>VETO Charts</strong><small>{t("Full professional terminal · web","Полный терминал · веб")}</small></span><ArrowUpRight size={16}/></a></div>
 </section>
}
