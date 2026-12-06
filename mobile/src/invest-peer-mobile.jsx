import React,{useEffect,useRef,useState} from "react";
import {compareAnnualPeers} from "../../src/domain/veto-invest-peers.ts";
import {peerChoices,compareMobilePeers} from "./invest-peer-view.mjs";
import {readInvestFilings} from "./invest-filings-mobile.mjs";
export function InvestPeerMobile({base,ru,active}){
 const t=(en,r)=>ru?r:en,choices=peerChoices(base.symbol);
 const [symbol,setSymbol]=useState(()=>choices[0]),[peer,setPeer]=useState(null),[state,setState]=useState("idle");
 const request=useRef(null);
 const stop=reason=>{const task=request.current;request.current=null;if(task){clearTimeout(task.timer);task.controller.abort()}setState(reason)};
 useEffect(()=>{if(!active)setState(s=>s==="loading"?"cancelled":s);return()=>{const task=request.current;request.current=null;if(task){clearTimeout(task.timer);task.controller.abort()}}},[active]);
 async function load(){
  if(!active||request.current||!choices.includes(symbol))return;
  const controller=new AbortController(),task={controller,timer:null};request.current=task;setPeer(null);setState("loading");
  task.timer=setTimeout(()=>{if(request.current===task)stop("timeout")},20000);
  try{const v=await readInvestFilings(fetch,symbol,controller.signal);if(request.current!==task||controller.signal.aborted)return;setPeer(v);setState(v?"ready":"unavailable")}
  finally{clearTimeout(task.timer);if(request.current===task)request.current=null}
 }
 const v=peer?.symbol===symbol?compareMobilePeers(base,peer,Date.now(),compareAnnualPeers):null;
 const labels={operatingMargin:t("Operating margin","Операционная маржа"),netMargin:t("Net margin","Чистая маржа"),freeCashFlowMargin:t("OCF less capex / revenue","(OCF − Capex) / выручка"),liabilitiesToAssets:t("Liabilities / assets","Обязательства / активы")};
 const fmt=n=>n===null?"—":new Intl.NumberFormat(ru?"ru":"en",{style:"percent",maximumFractionDigits:2}).format(n);
 const pp=n=>n===null?"—":new Intl.NumberFormat(ru?"ru":"en",{maximumFractionDigits:2,signDisplay:"exceptZero"}).format(n)+" "+t("pp","п. п.");
 if(!choices.length||!base.annual.length)return null;
 return <details className="invest-peer-mobile"><summary>{t("Compare companies","Сравнить компании")}</summary><p>{t("Annual reported USD ratios only. Fiscal year ends must be within 45 days. Not a valuation or sector ranking.","Только годовые отчётные коэффициенты в USD. Разница концов финансовых лет — не более 45 дней. Не оценка стоимости и не рейтинг сектора.")}</p>
 <label>{t("Second company","Вторая компания")}<select value={symbol} onChange={e=>{stop("idle");setPeer(null);setSymbol(e.target.value)}}>{choices.map(s=><option key={s}>{s}</option>)}</select></label>
 <div className="research-card-actions"><button type="button" className="eye-watch" disabled={!active||state==="loading"} onClick={load}>{t("Read comparable filings","Получить сопоставимую отчётность")}</button>{state==="loading"&&<button type="button" className="eye-watch" onClick={()=>stop("cancelled")}>{t("Stop waiting","Остановить ожидание")}</button>}</div>
 <small role="status">{{idle:t("Choose and request a company","Выберите и запросите компанию"),loading:t("Reading filings…","Читаем отчётность…"),ready:v?t("Comparable annual periods","Сопоставимые годовые периоды"):t("No comparable annual periods","Нет сопоставимых годовых периодов"),unavailable:t("Source unavailable","Источник недоступен"),timeout:t("Request timed out","Время ожидания истекло"),cancelled:t("Request stopped","Запрос остановлен")}[state]}</small>
 {v&&<><div className="invest-peer-sources">{[[base.symbol,v.base],[symbol,v.peer]].map(([name,r])=><div key={name}><strong>{name}</strong><small>{r.start} — {r.end}</small><small>{t("Filed","Подано")}: {r.filed}</small><a href={r.filingUrl} target="_blank" rel="noopener noreferrer">SEC filing</a></div>)}</div><small>{t("Fiscal end difference","Разница концов периода")}: {v.periodGapDays} {t("days","дней")}</small><div className="invest-peer-table"><table><thead><tr><th>{t("Metric","Показатель")}</th><th>{base.symbol}</th><th>{symbol}</th><th>Δ</th></tr></thead><tbody>{v.rows.map(r=><tr key={r.metric}><th scope="row">{labels[r.metric]}</th><td>{fmt(r.base)}</td><td>{fmt(r.peer)}</td><td>{pp(r.difference)}</td></tr>)}</tbody></table></div><small>{t("Difference = first company minus second. Missing values are not zero. No live market multiples or trading recommendation.","Разница = первая компания минус вторая. Пропуски не равны нулю. Без текущих рыночных мультипликаторов и торговой рекомендации.")}</small></>}
 </details>;
}
