import {HistoricalPaths} from "./eye-research-visuals.jsx";
import {useEffect,useRef,useState} from "react";
import {verifyEyeHistoricalAnalogs} from "./shared/eye-historical-analogs.ts";
import {readHistoricalAnalog} from "./eye-historical-mobile.mjs";
export function EyeHistoricalMobile({symbol,ru}){
 const t=(en,r)=>ru?r:en,fmt=n=>Number.isFinite(n)?new Intl.NumberFormat(ru?"ru":"en",{maximumFractionDigits:2,signDisplay:"exceptZero"}).format(n)+"%":"—";
 const [result,setResult]=useState(null),[state,setState]=useState("idle");
 const request=useRef(null);
 useEffect(()=>()=>{request.current?.abort();request.current=null},[]);
 async function load(){
  if(request.current)return;
  const controller=new AbortController();request.current=controller;
  const timer=setTimeout(()=>controller.abort(),12000);
  setState("loading");setResult(null);
  try{
   const report=await readHistoricalAnalog(fetch,verifyEyeHistoricalAnalogs,symbol,controller.signal);
   if(request.current!==controller)return;
   setResult(report?.status==="OBSERVED"?report:null);
   setState(report?.status==="OBSERVED"?"ready":report?.status==="INSUFFICIENT_HISTORY"?"insufficient":"unavailable");
  }finally{clearTimeout(timer);if(request.current===controller)request.current=null}
 }
 function clear(){request.current?.abort();request.current=null;setState("idle");setResult(null)}
 return <section className="vai-research-card" data-eye-historical="market-patterns">
  <h3>{t("Historical market parallels","Исторические рыночные аналоги")}</h3>
  <small>{symbol} · Hyperliquid Perpetual · 1h</small>
  <p>{t("Compare past completed-candle patterns with recorded outcomes. Not historical macro events or forecasts.","Сравнение прошлых режимов закрытых свечей и наблюдаемых исходов. Не исторические макрособытия и не прогноз.")}</p>
  <div className="research-card-actions"><button className="eye-watch" data-research-primary type="button" disabled={state==="loading"} onClick={load}>{state==="loading"?t("Checking history…","Проверяем историю…"):t("Find historical parallels","Найти исторические аналоги")}</button>
  {state!=="idle"&&<button className="eye-watch" type="button" onClick={clear}>{t("Clear","Очистить")}</button>}</div>
  {state==="loading"&&<small role="status">{t("Checking source…","Проверяем источник…")}</small>}
  {["unavailable","insufficient"].includes(state)&&<p role="status">{state==="insufficient"?t("Insufficient separated samples.","Недостаточно разнесённых исторических эпизодов."):t("Source or validation unavailable.","Источник или проверка недоступны.")}</p>}
  {result&&<><small>{t("Recorded at","Время исследования")}: {new Date(result.observedAt).toISOString()} · {result.sourceBars} {t("bars","свечей")}</small>
   <div className="vai-research-grid"><div><small>{t("Median after 4h","Медиана через 4ч")}</small><strong>{fmt(result.outcomes.median4hPct)}</strong></div><div><small>{t("Median after 24h","Медиана через 24ч")}</small><strong>{fmt(result.outcomes.median24hPct)}</strong></div><div><small>{t("Selected episodes","Отобранные эпизоды")}</small><strong>{result.matches.length}</strong></div></div>
   <HistoricalPaths report={result} ru={ru}/><small>{t("Eligible candidates","Допустимые кандидаты")}: {result.eligibleCandidates} · {t("Sample span","Период выборки")}: {result.sampleSpanDays.toFixed(1)} {t("days","дней")}</small><small>{t("Observed 24h range","Наблюдаемый диапазон 24ч")}: {fmt(result.outcomes.min24hPct)} … {fmt(result.outcomes.max24hPct)}</small>
   {result.matches.map(m=><article key={m.anchorCloseAt} className="evidence-receipt"><small>{new Date(m.anchorCloseAt).toISOString()}</small><p>4h: {fmt(m.outcome4hPct)} · 24h: {fmt(m.outcome24hPct)}</p><small>{t("Feature distance","Дистанция признаков")}: {m.distance.toFixed(3)}</small></article>)}
   <small>{t("Past-only ranking; selected episodes separated by at least 48h. Recorded response, not live-updated. Small selected sample, not probability or expected return.","Отбор только по прошлым признакам; эпизоды разнесены минимум на 48ч. Записанный ответ, без автообновления. Малая выбранная выборка, не вероятность или ожидаемая доходность.")}</small></>}
 </section>
}
