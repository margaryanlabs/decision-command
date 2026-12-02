import React,{useEffect,useRef,useState} from "react";
import {Bell,BookOpen,ChevronRight,Radio,ChartCandlestick,Trash2} from "lucide-react";
const enabled=import.meta.env.VITE_MOBILE_ACTIVITY_ENABLED==="true";
const delivery={NOT_QUEUED:["Not queued","Не в очереди"],PENDING:["Queued","В очереди"],DELIVERED:["Sent","Отправлено"],UNCERTAIN:["Uncertain","Не подтверждено"],FAILED:["Failed","Ошибка"],SKIPPED:["Skipped","Пропущено"],UNKNOWN:["Unknown","Неизвестно"]};
function Inbox({identity,ru}){
 const t=(en,rus)=>ru?rus:en;
 const [page,setPage]=useState(null),[unread,setUnread]=useState(false),[cursors,setCursors]=useState([]),[state,setState]=useState("idle");
 const generation=useRef(0),lock=useRef(false);
 useEffect(()=>()=>{generation.current++},[]);
 async function read(filter=unread,stack=cursors){
  if(lock.current)return;
  lock.current=true;const id=++generation.current;setState("loading");setPage(null);
  try{const r=await identity.activityRequest(filter,stack.at(-1)??null);
   if(id!==generation.current||!identity.isCurrentSession())return;
   if(r.state!=="received"){setState("error");return}
   setUnread(filter);setCursors(stack);setPage(r.page);setState("ready");
  }catch{if(id===generation.current)setState("error")}
  finally{lock.current=false}
 }
 const last=page?.rows.at(-1);
 return <section className="pcc-section"><div className="workspace-bar"><h2>{t("Price alert inbox","Ценовые уведомления")}</h2><button className="primary" disabled={state==="loading"} onClick={()=>read()}>{t("Refresh","Обновить")}</button></div>
 <p className="privacy-note">{t("Existing server notifications confirmed by candle close. Read-only, no new rules or execution.","Существующие серверные уведомления по закрытым свечам. Только чтение, без новых правил или исполнения.")}</p>
 <div className="pcc-actions"><button className="eye-watch" disabled={state==="loading"} aria-pressed={!unread} onClick={()=>read(false,[])}>{t("All","Все")}</button><button className="eye-watch" disabled={state==="loading"} aria-pressed={unread} onClick={()=>read(true,[])}>{t("Unread","Непрочитанные")}</button></div>
 {state==="loading"&&<p role="status">{t("Loading…","Загрузка…")}</p>}{state==="error"&&<p role="alert">{t("Notification history unavailable.","Журнал уведомлений недоступен.")}</p>}{state==="idle"&&<p>{t("Refresh to read your notifications.","Обновите, чтобы прочитать уведомления.")}</p>}
 {page&&page.rows.length===0&&<p>{t("No records in this view.","Нет записей в выбранном разделе.")}</p>}
 {page?.rows.map(row=><article className="pcc-record" key={row.id}><div className="workspace-bar"><strong>{row.market} · {row.timeframe}</strong><small>{row.readAt===null?t("Unread","Не прочитано"):t("Read","Прочитано")}</small></div><p>{row.price} {row.direction==="ABOVE"?"≥":"≤"} {row.level}</p><small>{new Date(row.close+1).toISOString()} · {t("Candle close","Закрытие свечи")}</small>{row.telegram&&<small>Telegram · {delivery[row.telegram][ru?1:0]}</small>}</article>)}
 <div className="pcc-actions">{cursors.length>0&&<button className="eye-watch" disabled={state==="loading"} onClick={()=>read(unread,cursors.slice(0,-1))}>{t("Newer","Новее")}</button>}{page?.hasOlder&&last&&<button className="eye-watch" disabled={state==="loading"} onClick={()=>read(unread,[...cursors,{close:last.close,id:last.id}])}>{t("Older","Старее")}</button>}</div></section>
}
export function ActivityWorkspace({identity,ru,active,onMemory,sessionActivity,observer,onClear,onChart}){
 const t=(en,r)=>ru?r:en;
 const [filter,setFilter]=useState("session");
 const label={CHART_READY:t("Chart source ready","Источник графика готов"),PAUSED:t("Chart not visible","График не на экране"),DEGRADED:t("Current observation not verified","Текущее наблюдение не подтверждено"),OFFLINE:t("Connection unavailable","Нет подключения")}[observer];
 return <section className="workspace pcc-workspace activity-product"><div className="product-title"><div><span className="eyebrow">VETO OBSERVER</span><h1>{t("Activity","Активность")}</h1></div><Bell size={23}/></div>
 <div className="observer-strip"><Radio size={21}/><div><strong>{label}</strong><small>{t("Session chart status · not server monitoring","Состояние графика в сессии · не серверный мониторинг")}</small></div><button className="eye-watch" onClick={onChart}>{t("Charts","Графики")}</button></div>
 <div className="market-tabs"><button aria-pressed={filter==="session"} onClick={()=>setFilter("session")}>{t("Session","Сессия")} · {sessionActivity.length}</button><button aria-pressed={filter==="alerts"} onClick={()=>setFilter("alerts")}>{t("Account alerts","Уведомления аккаунта")}</button></div>
 {filter==="session"?<><div className="workspace-bar"><strong>{t("Watch confirmations","Подтверждения наблюдений")}</strong><button className="icon-button" aria-label={t("Clear session activity","Очистить активность сессии")} disabled={!sessionActivity.length} onClick={onClear}><Trash2 size={17}/></button></div>{sessionActivity.length===0?<div className="activity-empty"><Radio size={26}/><h2>{t("No new confirmations","Новых подтверждений нет")}</h2><p>{t("Existing chart Watch conditions can produce a receipt when confirmed by new closed bars.","Условия Watch в оригинальном терминале формируют запись при подтверждении новыми закрытыми свечами.")}</p><button className="primary" onClick={onChart}>{t("Open Charts","Открыть графики")}</button></div>:<div className="observer-timeline">{sessionActivity.map(row=><article className="observer-event" key={row.id}><ChartCandlestick size={19}/><div><strong>{row.symbol} · {row.interval}</strong><p>{row.direction==="ABOVE"?t("Above","Выше"):t("Below","Ниже")} {row.level} · {row.bars} {t("closed bars","закрытых свечей")}</p><small>{t("Candle","Свеча")} · {new Date(row.close+1).toISOString()}</small><small>{t("Recorded in session","Записано в сессии")} · {new Date(row.observedAt).toISOString()}</small></div></article>)}</div>}<p className="privacy-note">{t("Local observations only. No background delivery or trading authority. Records disappear after restart.","Только локальные наблюдения. Без фоновой доставки и права исполнения. Записи исчезают после перезапуска.")}</p></>:enabled&&active&&identity.status.state==="verified"?<Inbox key={identity.sessionEpoch} identity={identity} ru={ru}/>:<p className="privacy-note">{t("Account alert feed is disabled pending acceptance.","Лента уведомлений аккаунта отключена до приёмки.")}</p>}
 <div className="product-links"><button onClick={onMemory}><BookOpen size={20}/><span><strong>{t("Decision history","История решений")}</strong><small>{t("Personal command center","Личный кабинет")}</small></span><ChevronRight size={17}/></button></div><details className="personal-detail"><summary>{t("Monitoring availability","Доступность мониторинга")}</summary><p className="privacy-note">{t("Sentinel remains operator-restricted. Native push is not connected.","Sentinel доступен операторам. Push пока не подключён.")}</p></details></section>
}
