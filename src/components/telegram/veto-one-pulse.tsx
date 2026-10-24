import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowRight, BadgeCheck, BellOff, CircleAlert, Clock3, RefreshCw, Radar, ShieldCheck, Star } from "lucide-react";
import type { VetoOneLoginState } from "./veto-one-verified";
import { VetoOneNotificationSettings } from "./veto-one-notification-settings";
type EventRow={
  receiptId:string;channelId:string;channelTitle:string;title:string;summary:string;
  observedAt:string;issuedAt:string;source:"TELEGRAM_CHANNEL_POST";
  status:"Публикация подтверждена ботом";
};
type Mode="all"|"followed";
const PULSE_ERROR:Record<string,string>={
  PULSE_DISABLED:"Лента событий ещё не подключена. Когда сервис будет готов, здесь появятся подтверждённые записи.",
  PULSE_READ_FAILED:"Не удалось получить проверенные публикации. Попробуй обновить ленту.",
  PULSE_STORAGE_UNAVAILABLE:"Источник данных сейчас недоступен.",
  PULSE_FOLLOW_UNAVAILABLE:"Не удалось сохранить подписку. Попробуй позже.",
  PULSE_FOLLOW_LIMIT:"Можно добавить не более десяти каналов.",
  CHANNEL_NOT_LISTED:"Этот канал больше не участвует в каталоге.",
  TELEGRAM_SESSION_EXPIRED:"Время Telegram-сессии истекло. Открой приложение заново.",
};
const prettyTime=(value:string)=>{
  const date=new Date(value);
  if(!Number.isFinite(date.valueOf()))return "Время неизвестно";
  return new Intl.DateTimeFormat("ru-RU",{
    day:"numeric",month:"short",hour:"2-digit",minute:"2-digit",timeZone:"UTC",
  }).format(date)+" UTC";
};
const isEvent=(value:unknown):value is EventRow=>{
  if(!value||typeof value!=="object"||Array.isArray(value))return false;
  const x=value as Record<string,unknown>;
  return typeof x.receiptId==="string"&&/^[a-f0-9-]{36}$/i.test(x.receiptId)&&
    typeof x.channelId==="string"&&/^-100[1-9][0-9]{5,13}$/.test(x.channelId)&&
    typeof x.title==="string"&&typeof x.channelTitle==="string"&&
    typeof x.summary==="string"&&x.summary.length<=750&&
    typeof x.observedAt==="string"&&x.source==="TELEGRAM_CHANNEL_POST"&&
    x.status==="Публикация подтверждена ботом";
};
const reason=(value:unknown)=>{
  const obj=value&&typeof value==="object"&&!Array.isArray(value)?value as Record<string,unknown>:{};
  const code=obj.code;
  return typeof code==="string"?PULSE_ERROR[code]||"Сервис временно недоступен.":"Сервис временно недоступен.";
};

export function VetoOnePulse({login}:{login:VetoOneLoginState}){
  const [rows,setRows]=useState<EventRow[]>([]);
  const [followed,setFollowed]=useState<string[]>([]);
  const [mode,setMode]=useState<Mode>("all");
  const [revision,setRevision]=useState(0);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const [available,setAvailable]=useState(false);
  const initData=()=>window.Telegram?.WebApp?.initData || "";

  const loadFollows=useCallback(async(signal?:AbortSignal)=>{
    if(login!=="verified")return;
    try{
      const response=await fetch("/api/telegram/pulse",{
        method:"POST",headers:{"Content-Type":"application/json"},cache:"no-store",
        body:JSON.stringify({action:"list",initData:initData()}),signal,
      });
      const payload:unknown=await response.json();
      if(signal?.aborted||!response.ok||!payload||typeof payload!=="object")return;
      const result=payload as Record<string,unknown>;
      if(Array.isArray(result.channels))setFollowed(result.channels.filter(x=>
        typeof x==="string"&&/^-100[1-9][0-9]{5,13}$/.test(x)).slice(0,10));
    }catch{ /* Safe guest experience on session/network failures. */ }
  },[login]);

  useEffect(()=>{
    const controller=new AbortController();
    setBusy(true);
    void fetch("/api/telegram/pulse",{signal:controller.signal,cache:"no-store"})
      .then(async response=>{
        const value:unknown=await response.json();
        if(controller.signal.aborted)return;
        if(!response.ok){setAvailable(false);setRows([]);setMessage(reason(value));return;}
        if(!value||typeof value!=="object"||Array.isArray(value))throw Error("INVALID_RESPONSE");
        const record=value as Record<string,unknown>;
        if(!Array.isArray(record.events)||record.events.length>20)throw Error("INVALID_EVENTS");
        setRows(record.events.filter(isEvent));
        setAvailable(true);setMessage("");
      })
      .catch(()=>{if(!controller.signal.aborted){setRows([]);setAvailable(false);setMessage("Не удалось загрузить подтверждённые события.");}})
      .finally(()=>{if(!controller.signal.aborted)setBusy(false);});
    void loadFollows(controller.signal);
    return ()=>controller.abort();
  },[revision,loadFollows]);

  const toggle=async(id:string)=>{
    if(login!=="verified"){setMessage("Чтобы сохранить канал, открой VETO ONE через Telegram.");return;}
    if(busy)return;
    const follow=!followed.includes(id);
    setBusy(true);
    try{
      const response=await fetch("/api/telegram/pulse",{
        method:"POST",headers:{"Content-Type":"application/json"},cache:"no-store",
        body:JSON.stringify({action:follow?"follow":"unfollow",channelId:id,initData:initData()}),
      });
      const payload:unknown=await response.json();
      if(!response.ok){setMessage(reason(payload));return;}
      setFollowed(items=>follow?[...new Set([...items,id])]:items.filter(x=>x!==id));
      setMessage(follow?
        "Канал добавлен в избранное. Уведомления в чат пока выключены.":
        "Канал убран из избранного.");
    }catch{setMessage("Не удалось обновить избранное.");}
    finally{setBusy(false);}
  };

  const events=useMemo(()=>mode==="all"?rows:rows.filter(x=>followed.includes(x.channelId)),[rows,mode,followed]);
  const uniqueChannels=useMemo(()=>[...new Map(rows.map(row=>[row.channelId,{channelId:row.channelId,title:row.channelTitle}])).values()], [rows]);
  return <section className="vo-view vo-tab vo-pulse" aria-labelledby="vo-pulse-title">
    <div className="vo-eyebrow"><Radar size={15}/> VETO · СОБЫТИЯ</div>
    <h1 id="vo-pulse-title">Важное — <em>без шума.</em></h1>
    <p>Подтверждённые публикации из добровольно подключённых Telegram-каналов. Здесь нет прогнозов, вымышленных сигналов или торговых рекомендаций.</p>

    <div className="vo-pulse-info"><ShieldCheck size={16}/>
      <span>Источник: сообщения, полученные VETO-ботом. Период: последние 72 часа. Только доступные подтверждения.</span>
    </div>
    <div className="vo-history-tabs" role="group" aria-label="Фильтр ленты">
      <button type="button" className={mode==="all"?"active":""} aria-pressed={mode==="all"} onClick={()=>setMode("all")}>Все события</button>
      <button type="button" className={mode==="followed"?"active":""} aria-pressed={mode==="followed"} onClick={()=>setMode("followed")}>Избранное</button>
    </div>
    <div className="vo-community-section-top"><h3>Проверенные события</h3>
      <button type="button" disabled={busy} aria-label="Обновить события" onClick={()=>setRevision(v=>v+1)}><RefreshCw size={18}/></button>
    </div>
    {busy&&<p className="vo-info" role="status"><Clock3 size={15}/> Проверяем события…</p>}
    {events.length>0&&<div className="vo-pulse-events">{events.map(event=>
      <article className="vo-panel vo-pulse-event" key={event.receiptId}>
        <div className="vo-pulse-event-header"><span><BadgeCheck size={15}/> Публикация подтверждена</span><time dateTime={event.observedAt}>{prettyTime(event.observedAt)}</time></div>
        <h2>{event.title}</h2>
        <div className="vo-pulse-source">{event.channelTitle}</div>
        <p>{event.summary}</p>
        <div className="vo-pulse-event-actions">
          <a href={"/telegram?receipt="+encodeURIComponent(event.receiptId)}>Открыть доказательство <ArrowRight size={15}/></a>
          <button type="button" disabled={busy||login!=="verified"} aria-label={followed.includes(event.channelId)?"Убрать из избранного":"Добавить в избранное"} onClick={()=>{void toggle(event.channelId);}}>
            <Star size={17} fill={followed.includes(event.channelId)?"currentColor":"none"}/>
          </button>
        </div>
      </article>)}</div>}
    {!busy&&events.length===0&&<div className="vo-panel vo-feature"><Radar size={29}/>
      <h2>{!available?"Лента ещё не подключена":mode==="followed"?"Нет событий от избранных каналов":"Подтверждённых событий пока нет"}</h2>
      <p>{!available?"Сервис ленты отключён до проверки данных и запуска.":mode==="followed"?
        "Добавь канал в избранное — его будущие подтверждённые публикации будут отображаться здесь.":
        "За последние 72 часа среди последних наблюдаемых каналов нет подходящих публикаций. Мы не заменяем отсутствие данных выдуманными карточками."}</p>
    </div>}
    {available&&uniqueChannels.length>0&&
      <div className="vo-panel vo-pulse-follows"><h2>Каналы в этой ленте</h2>
        <p>Добавь интересные каналы в избранное. Подписка доступна после входа через Telegram.</p>
        {uniqueChannels.map(channel=><div className="vo-pulse-follow" key={channel.channelId}>
          <span>{channel.title}</span>
          <button type="button" disabled={busy||login!=="verified"} onClick={()=>{void toggle(channel.channelId);}}>
            {followed.includes(channel.channelId)?"В избранном":"Добавить"}
          </button>
        </div>)}
      </div>}
    <VetoOneNotificationSettings login={login}/>
    <div className="vo-pulse-notifications"><BellOff size={17}/><span>Сообщения в личный Telegram не отправляются. Избранное влияет только на ленту VETO.</span></div>
    {message&&<p className="vo-info" role="status"><CircleAlert size={15}/>{message}</p>}
    <p className="vo-footnote">Подтверждается регистрация исходного сообщения в канале, а не успешность сделки. Последующие правки или удаление сообщения пока не отслеживаются.</p>
  </section>;
}
