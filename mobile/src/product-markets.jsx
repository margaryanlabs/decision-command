import {MobileProductHeading} from "./mobile-product-heading.jsx";
import {VETO_BRAND,VETO_PRODUCTS} from "./mobile-brand.mjs";
import React,{useEffect,useMemo,useRef,useState} from "react";
import {ArrowUpRight,Search,Star,RefreshCw,Globe2,ChartCandlestick,Building2,Layers} from "lucide-react";
import {fetchChartMarkets} from "./production/data/market/market-intelligence.ts";
import {searchMarkets,marketDisplayName} from "./production/domain/veto-market-catalog.ts";
import {catalogPresentation,marketCatalogEmptyState} from "./product-presentation.mjs";
const categories=["all","watch","crypto","equity","index","commodity"];
export function ProductMarkets({ru,active,onOpenChart,onOpenRoom}){
 const t=(en,r)=>ru?r:en;
 const [catalog,setCatalog]=useState(null),[status,setStatus]=useState("idle"),[query,setQuery]=useState(""),[category,setCategory]=useState("all"),[watch,setWatch]=useState([]),[limit,setLimit]=useState(40),[observed,setObserved]=useState(null),[now,setNow]=useState(Date.now());
 const running=useRef(null);
 const stop=()=>{const task=running.current;if(!task)return;running.current=null;clearTimeout(task.timer);task.controller.abort();setStatus("cancelled")};
 async function refresh(){
  if(running.current||!active)return;
  const controller=new AbortController(),task={controller,timer:null};running.current=task;setStatus("loading");
  task.timer=setTimeout(()=>{if(running.current!==task)return;running.current=null;controller.abort();setStatus("timeout")},15000);
  try{const next=await fetchChartMarkets(controller.signal,{includeBinance:false});if(running.current!==task||controller.signal.aborted)return;if(next.markets.length){const at=Date.now();setCatalog(next);setObserved(at);setNow(at);setStatus(next.coverageComplete===true?"ready":"partial")}else setStatus("unavailable")}
  catch{if(running.current===task&&!controller.signal.aborted)setStatus("unavailable")}finally{clearTimeout(task.timer);if(running.current===task)running.current=null}
 }
 useEffect(()=>{if(active&&!catalog)void refresh();if(!active)setStatus(v=>v==="loading"?(catalog?(catalog.coverageComplete===true?"ready":"partial"):"idle"):v);return()=>{const task=running.current;running.current=null;if(task){clearTimeout(task.timer);task.controller.abort()}}},[active]);
 useEffect(()=>{if(!active)return;setNow(Date.now());const timer=setInterval(()=>setNow(Date.now()),30000);return()=>clearInterval(timer)},[active]);
 const catalogState=catalogPresentation(status,observed,now),emptyState=marketCatalogEmptyState({status,hasCatalog:catalog!==null,category,query});
 const catalogLabels={idle:t("Awaiting catalog","Ожидание каталога"),loading:t("Connecting…","Подключение…"),received:t("Catalog received","Каталог получен"),partial:t("Partial catalog · missing sources","Частичный каталог · не все источники"),stale:t("Earlier catalog · refresh","Каталог устарел · обновите"),retained:t("Retained catalog · source unavailable","Сохранённый каталог · источник недоступен"),unavailable:t("Source unavailable","Источник недоступен"),timeout:t("Source timed out","Источник не ответил вовремя"),cancelled:t("Request stopped","Запрос остановлен")};
 const names={all:t("All","Все"),watch:t("Watchlist","Избранное"),crypto:t("Crypto","Крипто"),equity:t("Equity perps","Акции · перп."),index:t("Index perps","Индексы · перп."),commodity:t("Commodity perps","Сырьё · перп.")};
 const rows=useMemo(()=>{const base=(catalog?.markets??[]).filter(m=>category==="all"||(category==="watch"?watch.includes(m.coin):category==="crypto"?(!m.assetClass||m.assetClass==="crypto"):m.assetClass===category));return searchMarkets(base,query,'all',base.length)},[catalog,query,category,watch]);
 return <section className="workspace product-markets"><MobileProductHeading kicker={VETO_BRAND.short} title={t("Markets","Рынки")} action={<button className="icon-button" aria-label={t("Refresh markets","Обновить рынки")} disabled={status==="loading"} onClick={refresh}><RefreshCw size={20}/></button>}/>
 <div className="mobile-section-kicker">{t("Research workspaces","Исследовательские пространства")}</div><div className="market-research-entry"><button onClick={()=>onOpenRoom("global")}><Layers size={20}/><strong>{t("Global registry","Мировой реестр")}</strong><small>Equities · ETF · FX</small></button><button onClick={()=>onOpenRoom("invest")}><Building2 size={20}/><strong>{VETO_PRODUCTS.invest}</strong><small>DCF · Reverse DCF</small></button><button onClick={()=>onOpenRoom("eye")}><Globe2 size={20}/><strong>{VETO_PRODUCTS.eye}</strong><small>{t("Market observations","Наблюдения рынка")}</small></button><button onClick={()=>onOpenRoom("portfolio")}><ChartCandlestick size={20}/><strong>{VETO_PRODUCTS.portfolio}</strong><small>{t("Scenario analysis","Анализ сценариев")}</small></button></div>
 <div className="mobile-section-kicker">{t("Exchange instruments","Биржевые инструменты")}</div><label className="search"><Search size={17}/><input value={query} onChange={e=>{setQuery(e.target.value);setLimit(40)}} placeholder={t("Find an instrument","Найти инструмент")} aria-label={t("Search markets","Поиск рынков")}/></label>
 <div className="market-tabs" aria-label={t("Market categories","Категории рынков")}>{categories.map(k=><button key={k} aria-pressed={category===k} onClick={()=>{setCategory(k);setLimit(40)}}>{names[k]}</button>)}</div>
 <div className="source-line market-catalog-status" data-catalog-state={catalogState}><span>Hyperliquid{catalog?` · ${rows.length} ${t("listings","инструментов")}`:""}</span><span role="status">{catalogLabels[catalogState]}</span></div>
 {status==="loading"&&<button type="button" className="eye-watch market-cancel" onClick={stop}>{t("Stop waiting","Остановить ожидание")}</button>}
 {observed&&<small className="market-time">{t("Catalog checked","Каталог проверен")} · {new Date(observed).toLocaleTimeString(ru?"ru":"en",{hour:"2-digit",minute:"2-digit"})} · {t("Not a price feed","Не поток котировок")}</small>}
 <div className="market-list">{rows.slice(0,limit).map(m=><div className="market-instrument" key={m.coin}><button className="instrument-main" onClick={()=>onOpenChart(m)}><span className="ticker-mark">{m.base.slice(0,2)}</span><span><strong>{m.base}/{m.quote}</strong><small>{marketDisplayName(m)} · {m.kind==="perp"?"Perp":"Spot"}{m.dex?" · "+m.dex:""}</small></span><ArrowUpRight size={16}/></button><button className="icon-button" aria-label={t("Watch ","Следить ")+m.coin} aria-pressed={watch.includes(m.coin)} onClick={()=>setWatch(v=>v.includes(m.coin)?v.filter(x=>x!==m.coin):[...v,m.coin])}><Star size={18} fill={watch.includes(m.coin)?"currentColor":"none"}/></button></div>)}</div>
 {rows.length>limit&&<button className="eye-watch" onClick={()=>setLimit(v=>v+40)}>{t("Show more","Показать ещё")}</button>}
 {!rows.length&&<p className="privacy-note" role="status">{{loading:t("Waiting for the exchange.","Ожидаем ответ биржи."),idle:t("Catalogue not requested yet.","Каталог ещё не запрошен."),timeout:t("No catalogue received within 15 seconds. Refresh to retry.","Каталог не получен за 15 секунд. Обновите для повторной попытки."),cancelled:t("Request stopped. Refresh to retry.","Запрос остановлен. Обновите для повторной попытки."),unavailable:t("No catalogue received. This does not mean the exchange has no listings.","Каталог не получен. Это не означает отсутствие инструментов на бирже."),watch:t("Add instruments with the star button.","Добавьте инструменты кнопкой со звездой."),"no-match":t("No matching entries in the received catalogue.","Нет совпадений в полученном каталоге.")}[emptyState]}</p>}

 </section>
}
