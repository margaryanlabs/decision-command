import React,{useEffect,useRef,useState} from "react";
import {CommercialPanel} from "./commercial-panel.jsx";
import {IdentityPanel} from "./identity-panel.jsx";
import {projectDecisionMemory} from "./pcc-memory.mjs";
import {reviewProspectiveDecisionMemory} from "./shared/veto-decision-memory-review.ts";
const enabled=import.meta.env.VITE_MOBILE_PCC_ENABLED==="true";
function PrivateMemory({identity,ru}){
 const t=(en,rus)=>ru?rus:en;
 const [memory,setMemory]=useState(null),[load,setLoad]=useState("idle"),[filter,setFilter]=useState("ALL");
 const current=useRef(0);
 useEffect(()=>()=>{current.current++},[]);
 function clear(){current.current++;setMemory(null);setLoad("idle")}
 async function refresh(){
  const id=++current.current;setMemory(null);setLoad("loading");
  try{
   const result=await identity.memoryRequest();
   if(id!==current.current)return;
   const projected=result.state==="received"?projectDecisionMemory(result.data,reviewProspectiveDecisionMemory):null;
   if(!projected){setLoad("error");return}
   setMemory(projected);setLoad("ready");
  }catch{if(id===current.current)setLoad("error")}
 }
 const stats=memory?.review;
 return <section className="pcc-section"><div className="workspace-bar"><h2>{t("Decision Memory","Память решений")}</h2><button className="primary" disabled={load==="loading"} onClick={refresh}>{t("Read once","Прочитать")}</button></div>
 <p className="privacy-note">{t("Latest 20 owner receipts only. No writes, trading returns, execution permissions or AI prompt sharing.","Только последние 20 записей владельца. Без записи, расчёта доходности, разрешения исполнения или передачи в AI.")}</p>
 {load==="loading"&&<p role="status">{t("Checking history…","Проверяем историю…")}</p>}{load==="error"&&<p role="alert">{t("Memory unavailable or access not confirmed.","Память недоступна или доступ не подтверждён.")}</p>}
 {memory&&<><button className="eye-watch" onClick={clear}>{t("Clear local view","Очистить локальное отображение")}</button><div className="pcc-metrics">{[[t("Receipts","Записи"),stats.receiptCount],[t("Pending hypotheses","Ожидают оценки"),stats.pendingCount],[t("Assessed hypotheses","Оценены"),stats.assessedCount],[t("Censored hypotheses","Недостаточно данных"),stats.censoredCount]].map(([label,value])=><div key={label}><small>{label}</small><strong>{value}</strong></div>)}</div>
 <p role="status">{stats.state==="EMPTY"?t("No recorded hypotheses.","Нет записанных гипотез."):stats.state==="PENDING"?t("Awaiting assessment.","Ожидается оценка."):t("Descriptive observations only.","Только описательные наблюдения.")}</p>
 <label>{t("Filter","Фильтр")} <select value={filter} onChange={e=>setFilter(e.target.value)}>{["ALL","BTC","ETH","SOL"].map(s=><option key={s}>{s}</option>)}</select></label>
 {memory.records.filter(x=>filter==="ALL"||x.symbol===filter).map(x=><article className="pcc-record" key={x.id}><strong>{x.symbol} · {x.timeframe}</strong><small>{x.observedAt}</small><p>{t("Observed price","Наблюдаемая цена")}: {x.price}</p><details><summary>{t("Research hypotheses","Исследовательские гипотезы")}</summary>{x.hypotheses.map(h=><p key={h}>{h} · {x.outcomes.find(o=>o.direction===h)?.result??"PENDING"}</p>)}</details></article>)}
 <div className="chart-evidence"><strong>Research Memory V176</strong><p>{memory.researchState}</p><small>{t("Extended records not exposed by the mobile view.","Расширенные записи не отображаются в мобильном интерфейсе.")}</small></div></>}
 </section>
}
export function CommandCenter({identity,ru,onAi,onCharts,onMarkets,active}){
 const t=(en,rus)=>ru?rus:en;
 const verified=identity.status.state==="verified";
 return <section className="workspace pcc-workspace"><div className="workspace-bar"><span className="eyebrow">VETO · COMMAND CENTER</span></div><h1>{t("Your financial command center","Ваш финансовый штаб")}</h1><p className="privacy-note">{t("Account, research and decision history in one place.","Аккаунт, исследования и история решений в одном месте.")}</p>
 <IdentityPanel identity={identity} ru={ru}/>
 <CommercialPanel identity={identity} ru={ru}/>
 {verified&&enabled&&active?<PrivateMemory identity={identity} ru={ru}/>:<div className="chart-evidence"><strong>{t("Decision Memory","Память решений")}</strong><p>{!enabled?t("Mobile memory awaits runtime acceptance.","Мобильная память ожидает приёмки."):t("Verified sign-in required.","Необходим подтверждённый вход.")}</p></div>}
 <section className="pcc-section"><h2>{t("Workspaces","Рабочие пространства")}</h2><div className="pcc-actions"><button className="eye-watch" onClick={onAi}>VETO AI · {t("Dialogue history","История диалогов")}</button><button className="eye-watch" onClick={onCharts}>VETO Charts</button><button className="eye-watch" onClick={onMarkets}>VETO Markets</button></div></section>
 <div className="chart-evidence"><strong>{t("Risk & capital","Риск и капитал")}</strong><p>{t("Portfolio balances and enforced risk budgets are not connected in this mobile build.","Баланс портфеля и установленные лимиты риска в этой мобильной сборке не подключены.")}</p></div>
 <p className="privacy-note">{t("Membership is read-only. No purchase, renewal or cancellation controls are enabled.","Подписка доступна только для чтения. Покупка, продление и отмена не включены.")}</p></section>
}
