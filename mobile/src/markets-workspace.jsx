import {EyeRelationshipMobile} from "./eye-relationship-mobile.jsx";
import {EyeHistoricalMobile} from "./eye-historical-mobile.jsx";
import React,{useEffect,useRef,useState} from "react";
import {parseVerifiedEyeMarketReport,eyePrice,eyeUsdCompact} from "./shared/eye-lite-market.ts";
import {readEyeSourceReceipts,EYE_SOURCE_REGISTRY} from "./shared/eye-lite-context.ts";
import {MOBILE_SYMBOLS,toggleWatch,spotHandoff,selectRows,sourceFreshness,projectContext,readEye,eyeSourceRequestState,eyeContextFreshness} from "./eye-mobile.mjs";
import {eyeComparisonDraft} from "./global-intelligence-bridge.mjs";
const enabled=import.meta.env.VITE_MOBILE_EYE_ENABLED==="true";
export function MarketsWorkspace({ru,onAsset,onCharts,onAi,onResearch,active}){
 const t=(en,rus)=>ru?rus:en;
 const [report,setReport]=useState(null),[context,setContext]=useState(null),[load,setLoad]=useState("idle"),[sourceLoad,setSourceLoad]=useState("idle"),[query,setQuery]=useState(""),[watch,setWatch]=useState(["BTC","ETH","SOL"]),[onlyWatch,setOnlyWatch]=useState(false),[selected,setSelected]=useState("BTC"),[now,setNow]=useState(Date.now());
 const running=useRef(null);
 function cancelRequest(reason){const task=running.current;if(!task)return;running.current=null;clearTimeout(task.timer);task.controller.abort();const next=eyeSourceRequestState(task.states,reason);setLoad(next.market);setSourceLoad(next.context);setNow(Date.now())}
 useEffect(()=>{if(!active)return;setNow(Date.now());const timer=setInterval(()=>setNow(Date.now()),15000);return()=>clearInterval(timer)},[active]);
 useEffect(()=>{if(!active){setLoad(v=>v==="loading"?"cancelled":v);setSourceLoad(v=>v==="loading"?"cancelled":v)}return()=>{const task=running.current;running.current=null;if(task){clearTimeout(task.timer);task.controller.abort()}}},[active]);
 function refresh(){
  if(!enabled||!active||running.current)return;
  const controller=new AbortController(),task={controller,states:eyeSourceRequestState(null,'start'),timer:null};running.current=task;
  setLoad("loading");setSourceLoad("loading");
  task.timer=setTimeout(()=>{if(running.current===task)cancelRequest("timeout")},15000);
  const settle=(kind,value)=>{
   if(running.current!==task||controller.signal.aborted)return;
   const ok=!!value&&(kind!=="market"||value.status!=="UNAVAILABLE");
   task.states=eyeSourceRequestState(task.states,{kind,state:ok?"ready":"error"});
   if(kind==="market"){if(ok)setReport(value);setLoad(task.states.market)}else{if(ok)setContext(value);setSourceLoad(task.states.context)}
   setNow(Date.now());
   if(task.states.market!=="loading"&&task.states.context!=="loading"){clearTimeout(task.timer);running.current=null}
  };
  void readEye("market",fetch,parseVerifiedEyeMarketReport,controller.signal,selected).then(v=>settle("market",v),()=>settle("market",null));
  void readEye("context",fetch,x=>projectContext(x,readEyeSourceReceipts),controller.signal).then(v=>settle("context",v),()=>settle("context",null));
 }
 const state=sourceFreshness(report,load,now),rows=selectRows(report,query,onlyWatch?watch:null),contextState=eyeContextFreshness(context,sourceLoad,now);
 const states={loading:t("Loading","Загрузка"),unavailable:t("Unavailable","Недоступно"),cached:t("Cached · upstream unavailable","Кэш · источник недоступен"),stale:t("Stale snapshot","Устаревший снимок"),partial:t("Partial","Частичные данные"),recent:t("Recent snapshot","Недавний снимок"),retained:t("Earlier snapshot · refresh incomplete","Предыдущий снимок · обновление не завершено"),timeout:t("Source timed out","Источник не ответил вовремя"),cancelled:t("Request stopped","Запрос остановлен")};
 function handoff(symbol,destination){const s=spotHandoff(symbol);if(!s)return;onAsset(s);destination()}
 function compare(symbol){const draft=eyeComparisonDraft(report,load,symbol,ru);if(draft&&active&&enabled)onResearch?.(draft)}
 return <section className="workspace eye-workspace"><div className="workspace-bar"><span className="eyebrow">VETO EYE · MARKETS</span><button className="primary" disabled={!enabled||!active||load==="loading"||sourceLoad==="loading"} onClick={refresh}>{t("Refresh","Обновить")}</button></div>{(load==="loading"||sourceLoad==="loading")&&<button type="button" className="eye-watch" onClick={()=>cancelRequest("cancelled")}>{t("Stop waiting","Остановить ожидание")}</button>}
 <h2>{t("Global market overview","Обзор рынков")}</h2><p className="privacy-note">{enabled?t("Read-only market observations, not an execution feed.","Рыночные наблюдения без торгового исполнения."):t("Mobile market display awaits data-rights and runtime acceptance.","Мобильное отображение ожидает проверки прав на данные и среды выполнения.")}</p>
 <div className="chart-evidence"><strong>Hyperliquid · {t("Perpetuals","Бессрочные контракты")}</strong><p role="status">{states[state]}</p>{report?.observedAt>0&&<small>{new Date(report.observedAt).toISOString()}</small>}</div>
 <div className="eye-controls"><label>{t("Search","Поиск")}<input value={query} onChange={e=>setQuery(e.target.value)} placeholder="BTC, ETH, SOL"/></label><label><input type="checkbox" checked={onlyWatch} onChange={e=>setOnlyWatch(e.target.checked)}/>{t("Watchlist","Избранное")}</label></div>
 {MOBILE_SYMBOLS.map(symbol=><button className="eye-watch" key={symbol} aria-pressed={watch.includes(symbol)} onClick={()=>setWatch(v=>toggleWatch(v,symbol))}>{watch.includes(symbol)?"★":"☆"} {symbol}</button>)}
 {rows.length===0&&<p className="privacy-note">{t("No matching observations.","Нет подходящих наблюдений.")}</p>}
 {rows.map(row=><article className="eye-row" key={row.symbol}><div><strong>{row.symbol}</strong><small>{t("Mark price","Цена маркировки")}</small></div><div><strong>{eyePrice(row.markPx,ru)}</strong><small>{row.change24hPct.toFixed(2)}% · 24h</small></div><details><summary>{t("Market details","Детали рынка")}</summary><p>OI: {eyeUsdCompact(row.openInterestUsd,ru)} · {t("Volume","Объём")}: {eyeUsdCompact(row.volume24hUsd,ru)}</p><p>Funding: {(row.fundingRate*100).toFixed(5)}%</p><p>RV 24h: {row.realizedVol24hPct===null?"—":row.realizedVol24hPct.toFixed(2)+"%"} {row.volObservedAt!==null&&new Date(row.volObservedAt).toISOString()}</p>{MOBILE_SYMBOLS.includes(row.symbol)&&<><button className="eye-watch" onClick={()=>setSelected(row.symbol)} aria-pressed={selected===row.symbol}>{t("Select for next refresh","Выбрать для обновления")}</button><p className="privacy-note">{t("AI uses separate Binance.US spot context; Charts opens the Hyperliquid contract.","AI использует отдельный спотовый контекст Binance.US, а Charts открывает контракт Hyperliquid.")}</p><button className="eye-watch" onClick={()=>onCharts(row.symbol)}>Charts · Hyperliquid Perp</button><button className="eye-watch" onClick={()=>handoff(row.symbol,onAi)}>AI · Spot</button>{onResearch&&<button className="eye-watch" disabled={!active||!enabled||!eyeComparisonDraft(report,load,row.symbol,ru,now)} onClick={()=>compare(row.symbol)}>{t("Prepare comparative research","Подготовить сравнительное исследование")}</button>}</>}</details></article>)}
 {active&&enabled&&<EyeHistoricalMobile key={"historical:"+selected} symbol={selected} ru={ru}/>}
 {active&&enabled&&<EyeRelationshipMobile key={"relationship:"+selected} base={selected} ru={ru}/>}
 <h2>{t("Macro & source desk","Макроэкономика и источники")}</h2><p className="privacy-note">{t("Source health only. Headlines and sentiment withheld pending rights review.","Только статусы источников. Новости и сентимент скрыты до проверки прав.")}</p>
 <p role="status">{contextState==="recent"?t("Source snapshot","Снимок источников"):states[contextState]}</p>
 {context&&<><small>{new Date(context.asOf).toISOString()}</small>{context.receipts.map(x=><div className="eye-source" key={x.id}><span>{EYE_SOURCE_REGISTRY[x.id].name}</span><small>{x.status} · {new Date(x.checkedAt).toISOString()} · {t("Rights under review","Права на данные проверяются")}</small></div>)}</>}
 <div className="chart-evidence"><strong>{t("Cross-asset coverage","Покрытие классов активов")}</strong><p>{t("Equities, FX, gold, economic calendar and opportunity radar: no accepted mobile feed.","Акции, FX, золото, экономический календарь и радар возможностей: мобильные источники ещё не приняты.")}</p></div>
 </section>
}
