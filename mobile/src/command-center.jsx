import {MobileProductHeading} from "./mobile-product-heading.jsx";
import {PersonalExperience} from "./personal-experience.jsx";
import {AccountPrivacy} from "./account-privacy.jsx";
import {JourneyDiagnostics} from "./journey-diagnostics.jsx";
import {VETO_PRODUCTS,VETO_BRAND} from "./mobile-brand.mjs";
import "./account-privacy.css";
import React,{useEffect,useRef,useState} from "react";
import {UserRound,Wallet,BookOpen,ShieldCheck,ChevronRight,BrainCircuit,ChartCandlestick,Layers} from "lucide-react";
import {membershipPresentation} from "./product-presentation.mjs";
import {CommercialPanel} from "./commercial-panel.jsx";
import {DecisionReview} from "./decision-review.jsx";
import {projectDecisionMemory} from "./pcc-memory.mjs";
import {reviewProspectiveDecisionMemory} from "./shared/veto-decision-memory-review.ts";
const enabled=import.meta.env.VITE_MOBILE_PCC_ENABLED==="true";
function PrivateMemory({identity,ru}){
 const t=(en,rus)=>ru?rus:en;
 const [memory,setMemory]=useState(null),[load,setLoad]=useState("idle"),[filter,setFilter]=useState("ALL");
 const current=useRef(0),requestRef=useRef(null);
 useEffect(()=>()=>{current.current++;requestRef.current?.abort()},[]);
 function clear(){current.current++;requestRef.current?.abort();requestRef.current=null;setMemory(null);setFilter("ALL");setLoad("idle")}
 async function refresh(){
  if(requestRef.current)return;
  const controller=new AbortController();requestRef.current=controller;
  const id=++current.current;setMemory(null);setFilter("ALL");setLoad("loading");
  try{
   const result=await identity.memoryRequest(controller.signal);
   if(id!==current.current||controller.signal.aborted||!identity.isCurrentSession())return;
   const projected=result.state==="received"?projectDecisionMemory(result.data,reviewProspectiveDecisionMemory):null;
   if(!projected){setLoad(result.state==="signed-out"?"signed-out":result.state==="restricted"?"restricted":result.state==="busy"?"busy":result.state==="cancelled"?"idle":"error");return}
   setMemory(projected);setLoad("ready");
  }catch{if(id===current.current&&!controller.signal.aborted&&identity.isCurrentSession())setLoad("error")}
  finally{if(requestRef.current===controller)requestRef.current=null}
 }
 const stats=memory?.review;
 return <section className="pcc-section"><div className="workspace-bar"><h2>{t("Decision Memory","Память решений")}</h2><button className="primary" disabled={load==="loading"} onClick={refresh}>{t("Read once","Прочитать")}</button></div>
 <p className="privacy-note">{t("Latest 20 owner receipts only. No writes, trading returns, execution permissions or AI prompt sharing.","Только последние 20 записей владельца. Без записи, расчёта доходности, разрешения исполнения или передачи в AI.")}</p>
 {load==="loading"&&<><p role="status">{t("Checking history…","Проверяем историю…")}</p><button type="button" className="eye-watch" onClick={clear}>{t("Stop waiting","Остановить ожидание")}</button></>}{load==="busy"&&<p role="status">{t("Another account request is in progress. Read again after it finishes.","Выполняется другой запрос аккаунта. Повторите чтение после завершения.")}</p>}{["error","signed-out","restricted"].includes(load)&&<p role="alert">{load==="restricted"?t("Decision Memory access not authorized.","Доступ к памяти решений не разрешён."):load==="signed-out"?t("Verify your VETO ID again.","Повторно подтвердите VETO ID."):t("Memory unavailable or receipt validation failed.","Память недоступна или проверка записей не пройдена.")}</p>}
 {memory&&<><button className="eye-watch" onClick={clear}>{t("Clear local view","Очистить локальное отображение")}</button><div className="pcc-metrics">{[[t("Receipts","Записи"),stats.receiptCount],[t("Pending hypotheses","Ожидают оценки"),stats.pendingCount],[t("Assessed hypotheses","Оценены"),stats.assessedCount],[t("Censored hypotheses","Недостаточно данных"),stats.censoredCount]].map(([label,value])=><div key={label}><small>{label}</small><strong>{value}</strong></div>)}</div>
 <p role="status">{stats.state==="EMPTY"?t("No recorded hypotheses.","Нет записанных гипотез."):stats.state==="PENDING"?t("Awaiting assessment.","Ожидается оценка."):t("Descriptive observations only.","Только описательные наблюдения.")}</p>
 <label>{t("Filter","Фильтр")} <select value={filter} onChange={e=>setFilter(e.target.value)}>{["ALL","BTC","ETH","SOL"].map(s=><option key={s}>{s}</option>)}</select></label>
 {memory.records.filter(x=>filter==="ALL"||x.symbol===filter).map(x=><article className="pcc-record" key={x.id}><strong>{x.symbol} · {x.timeframe}</strong><small>{x.observedAt}</small><p>{t("Observed price","Наблюдаемая цена")}: {x.price}</p><details><summary>{t("Research hypotheses","Исследовательские гипотезы")}</summary>{x.hypotheses.map(h=><p key={h}>{h} · {x.outcomes.find(o=>o.direction===h)?.result??"PENDING"}</p>)}</details></article>)}
 <div className="chart-evidence"><strong>Research Memory V176</strong><p>{memory.researchState}</p><small>{t("Extended records not exposed by the mobile view.","Расширенные записи не отображаются в мобильном интерфейсе.")}</small></div></>}
 </section>
}
export function CommandCenter({onIdentity,identity,ru,onAi,onCharts,onMarkets,onOpenRoom,onActivity,active,reviewMarket,onReviewAi,researchCount=0,recentRooms=[],personalScope=null,preferences=null,onPreferences,firstValue=null,devicePreferences,onResetDevice,journeyDiagnostics}){
 const t=(en,rus)=>ru?rus:en,verified=identity.status.state==="verified",membership=membershipPresentation(identity);
 const [memoryOpen,setMemoryOpen]=useState(false),[membershipOpen,setMembershipOpen]=useState(false),[privacyOpen,setPrivacyOpen]=useState(false);
 function openDetail(id){const detail=document.getElementById(id);if(detail){detail.open=true;detail.scrollIntoView({block:"nearest"})}}
 return <section className="workspace pcc-workspace personal-workspace"><MobileProductHeading kicker={VETO_BRAND.short} title={t("Personal","Личный кабинет")} action={<UserRound size={24} aria-hidden="true"/>}/>
 <div className="profile-hero profile-hero-v2"><div className="profile-symbol"><UserRound size={24}/></div><div><span className="mobile-section-kicker">VETO ID</span><strong>{verified?t("Verified account","Подтверждённый аккаунт"):t("Guest workspace","Гостевое пространство")}</strong><small>{membership.tier?t("Charts plan","Тариф Charts")+" · "+membership.tier:t("Membership not verified","Подписка не подтверждена")}</small></div><button className="eye-watch" onClick={onIdentity}>{verified?t("Account","Аккаунт"):t("Sign in / Create account","Войти / Регистрация")}</button></div><div className="personal-overview"><button onClick={onAi}><BrainCircuit size={19}/><small>{t("Research receipts","Исследования")}</small><strong>{researchCount}</strong></button><button onClick={()=>openDetail("mobile-membership-detail")}><Layers size={19}/><small>{t("Membership","Подписка")}</small><strong>{membership.tier??"—"}</strong></button></div><div className="mobile-section-kicker">{t("Workspaces","Рабочие пространства")}</div>
 <div className="product-links"><button onClick={onIdentity}><UserRound size={20}/><span><strong>{t("Account & security","Аккаунт и безопасность")}</strong><small>VETO ID</small></span><ChevronRight size={17}/></button><button onClick={()=>onOpenRoom("portfolio")}><Wallet size={20}/><span><strong>{t("Portfolio","Портфель")}</strong><small>{t("What-if research","Сценарное исследование")}</small></span><ChevronRight size={17}/></button><button onClick={onAi}><BrainCircuit size={20}/><span><strong>{t("Research","Исследования")}</strong><small>VETO AI · {researchCount} {t("session receipts","записей сессии")}</small></span><ChevronRight size={17}/></button></div>
 <div className="product-links"><button onClick={onCharts}><ChartCandlestick size={20}/><span><strong>{VETO_PRODUCTS.charts}</strong><small>{t("Technical workspace","Технический терминал")}</small></span><ChevronRight size={17}/></button><button onClick={onActivity}><BookOpen size={20}/><span><strong>{t("Observer & activity","Наблюдения и активность")}</strong><small>{t("Session and account receipts","Записи сессии и аккаунта")}</small></span><ChevronRight size={17}/></button></div>
 {active&&<section className="pcc-recent-research"><div className="workspace-bar"><h2>{t("Continue research","Продолжить исследования")}</h2><small>{recentRooms.length} / 12</small></div><p className="privacy-note">{t("Edited Invest and Portfolio rooms in this session only. No saved amounts shown here; not server Financial Memory.","Изменённые разделы Invest и Portfolio только этой сессии. Суммы здесь не отображаются; это не серверная Financial Memory.")}</p>{recentRooms.length?<div className="product-links">{recentRooms.map(room=><button type="button" key={room.key} onClick={()=>onOpenRoom(room.kind,room.symbol)}>{room.kind==="portfolio"?<Wallet size={20}/>:<BrainCircuit size={20}/>}<span><strong>{room.kind==="invest"?VETO_PRODUCTS.invest:VETO_PRODUCTS.portfolio}{room.symbol?" · "+room.symbol:""}</strong><small>{t("Resume session inputs","Продолжить ввод сессии")}</small></span><ChevronRight size={17}/></button>)}</div>:<p>{t("No edited research rooms yet.","Пока нет изменённых исследований.")}</p>}<div className="pcc-actions"><button type="button" className="eye-watch" onClick={()=>onOpenRoom("global")}>{t("Browse markets","Обзор рынков")}</button><button type="button" className="eye-watch" onClick={()=>onOpenRoom("eye")}>VETO EYE</button><button type="button" className="eye-watch" onClick={()=>onOpenRoom("invest")}>{t("Valuation lab","Лаборатория оценки")}</button></div></section>}
 {verified&&active&&personalScope!==null&&<PersonalExperience key={personalScope} ru={ru} entry={preferences} onChange={onPreferences} onExplore={tab=>tab==='markets'?onMarkets():onAi()}/>}
 {verified&&firstValue&&<p className="privacy-note">{t("First observed research this session","Первое исследование с подтверждённым наблюдением за сессию")} · {(firstValue.elapsedMs/1000).toFixed(1)} {t("s","с")}</p>}
 <div className="mobile-section-kicker">{t("Account & intelligence","Аккаунт и интеллект")}</div>
 {active&&<JourneyDiagnostics view={journeyDiagnostics} ru={ru}/>}

 <details className="personal-detail" onToggle={e=>setPrivacyOpen(e.currentTarget.open)}><summary><ShieldCheck size={19}/><span>{t("Privacy & data controls","Конфиденциальность и данные")}</span></summary>{active&&privacyOpen&&<AccountPrivacy key={identity.sessionEpoch} identity={identity} ru={ru} active={active} device={devicePreferences} profile={preferences?.profile??null} onResetDevice={onResetDevice}/>}</details>
 <details id="mobile-membership-detail" className="personal-detail" onToggle={event=>setMembershipOpen(event.currentTarget.open)}><summary><Wallet size={19}/><span>{t("Membership & credits","Подписка и кредиты")}</span></summary><CommercialPanel identity={identity} ru={ru} active={active&&membershipOpen}/></details>
 <details className="personal-detail"><summary><BrainCircuit size={19}/><span>{t("Decision intelligence","Интеллект решений")}</span></summary>{verified&&active&&reviewMarket?<DecisionReview key={identity.sessionEpoch} market={reviewMarket} epoch={identity.sessionEpoch} ru={ru} onAi={onReviewAi} onMemory={()=>{const d=document.getElementById("mobile-decision-memory");if(d){d.open=true;d.scrollIntoView({block:"nearest"})}}}/>:<p className="privacy-note">{t("Requires an admitted AI session.","Требуется допущенная сессия AI.")}</p>}</details>
 <details id="mobile-decision-memory" className="personal-detail" onToggle={event=>setMemoryOpen(event.currentTarget.open)}><summary><BookOpen size={19}/><span>{t("Decision Memory","Память решений")}</span></summary>{verified&&enabled&&active&&memoryOpen?<PrivateMemory key={identity.sessionEpoch} identity={identity} ru={ru}/>:<p className="privacy-note">{!enabled?t("Mobile memory is disabled pending acceptance.","Мобильная память отключена до приёмки."):!verified?t("Verify VETO ID to read your account receipts.","Подтвердите VETO ID для чтения записей аккаунта."):t("Open Decision Memory to read account receipts.","Откройте память решений для чтения записей аккаунта.")}</p>}</details>
 </section>
}
