import {CorrelationScale} from "./eye-research-visuals.jsx";
import {useEffect,useRef,useState} from "react";
import {verifyEyeCrossMarketRelationship} from "./shared/eye-cross-market-relationship.ts";
import {readRelationship} from "./eye-relationship-mobile.mjs";
const assets=["BTC","ETH","SOL"];
export function EyeRelationshipMobile({base,ru}){
 const t=(en,r)=>ru?r:en;
 const [peer,setPeer]=useState(()=>assets.find(s=>s!==base)),[state,setState]=useState("idle"),[report,setReport]=useState(null);
 const request=useRef(null);
 const fmt=n=>Number.isFinite(n)?new Intl.NumberFormat(ru?"ru":"en",{minimumFractionDigits:3,maximumFractionDigits:3,signDisplay:"exceptZero"}).format(n):"—";
 useEffect(()=>()=>{request.current?.abort();request.current=null},[]);
 function clear(){request.current?.abort();request.current=null;setReport(null);setState("idle")}
 async function load(){
  if(request.current)return;
  const controller=new AbortController();request.current=controller;
  const timer=setTimeout(()=>controller.abort(),12000);
  setReport(null);setState("loading");
  try{
   const result=await readRelationship(fetch,verifyEyeCrossMarketRelationship,base,peer,controller.signal);
   if(request.current!==controller)return;
   const valid=result&&result.status!=="UNAVAILABLE";
   setReport(valid?result:null);setState(valid?"ready":"unavailable");
  }finally{clearTimeout(timer);if(request.current===controller)request.current=null}
 }
 return <section className="vai-research-card" data-eye-relationship="perpetual-only">
  <h3>{t("Relationship Lab","Лаборатория рыночных связей")}</h3>
  <small>{base} × {peer} · Hyperliquid Perpetual · 1h</small>
  <label>{t("Compare with","Сравнить с")} <select value={peer} onChange={e=>{clear();setPeer(e.target.value)}}>{assets.filter(s=>s!==base).map(s=><option key={s}>{s}</option>)}</select></label>
  <p>{t("Correlation of aligned closed hourly log returns, not price levels or causality.","Корреляция совпадающих закрытых часовых лог-доходностей, не уровней цен и не причинности.")}</p>
  <div className="research-card-actions"><button type="button" className="eye-watch" data-research-primary disabled={state==="loading"} onClick={load}>{state==="loading"?t("Checking paired candles…","Проверяем парные свечи…"):t("Measure relationship","Измерить связь")}</button>
  {state!=="idle"&&<button type="button" className="eye-watch" onClick={clear}>{t("Clear","Очистить")}</button>}</div>
  {state==="loading"&&<small role="status">{t("Checking source…","Проверяем источник…")}</small>}
  {state==="unavailable"&&<p role="status">{t("Source or validation unavailable. No values substituted.","Источник или проверка недоступны. Значения не подставляются.")}</p>}
  {report&&report.base===base&&report.peer===peer&&<>
   <small>{report.status==="PARTIAL"?t("Partial sample","Частичная выборка"):t("Recorded sample","Записанная выборка")} · {new Date(report.lastAlignedCloseAt).toISOString()}</small>
   <small>{t("Measured at","Измерено")}: {new Date(report.observedAt).toISOString()}</small>
   {[["recent24h","Last 24h","Последние 24ч"],["previous24h","Previous 24h","Предыдущие 24ч"],["sevenDays","Last 7 days","Последние 7 дней"]].map(([id,en,rus])=>{const w=report.windows[id];return <article className="evidence-receipt" key={id}><div className="vai-level-row"><span>{t(en,rus)}</span><strong>r = {fmt(w.correlation)}</strong></div><CorrelationScale window={w} ru={ru}/><small>n = {w.samples} / {w.hours} · {w.status==="MEASURED"?t("Measured","Измерено"):w.status==="ZERO_VARIANCE"?t("Undefined: zero variance","Не определено: нулевая вариация"):t("Insufficient history","Недостаточно истории")}</small></article>})}
   <p>{t("24h correlation change","Изменение корреляции 24ч")}: {fmt(report.difference24h)}</p>
   <details><summary>{t("Fixed lead/lag offsets","Фиксированные временные сдвиги")}</summary>{report.lagResearch?report.lagResearch.points.map(p=><div className="vai-level-row" key={p.lagHours}><span>{p.lagHours}h · n={p.samples}</span><strong>r = {fmt(p.correlation)}</strong></div>):<small>{t("Insufficient paired data","Недостаточно парных данных")}</small>}<small>{t("Peer shift relative to base: −1h earlier, +1h later. Not predictive leadership.","Сдвиг второго инструмента: −1ч раньше, +1ч позже. Не доказательство опережения.")}</small></details>
  </>}
  <small>{t("One venue, two crypto contracts, recorded response without auto-refresh. No event attribution, cross-asset causal inference or trading authority.","Одна площадка, два криптоконтракта, записанный ответ без автообновления. Без атрибуции событий, межклассовой причинности или торговых полномочий.")}</small>
 </section>
}
