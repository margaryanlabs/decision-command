import { useEffect, useState } from "react";
import { Bell, BellOff, CheckCircle2, CircleAlert, Clock3, ShieldCheck } from "lucide-react";
import type { VetoOneLoginState } from "./veto-one-verified";
import {
  DEFAULT_VETO_NOTIFICATION_PREFERENCES,
  notificationStatusText,
  parseVetoNotificationPreferences,
  type VetoNotificationPreferences,
} from "@/domain/veto-one-notifications";

const MESSAGES:Record<string,string>={
  NOTIFICATIONS_NOT_READY:"Настройка уведомлений пока отключена до проверки сервиса.",
  NOTIFICATION_STORAGE_UNAVAILABLE:"Хранилище настроек пока недоступно.",
  NOTIFICATION_PREFERENCES_UNAVAILABLE:"Не получилось сохранить настройки. Попробуй ещё раз.",
  TELEGRAM_SESSION_EXPIRED:"Сессия Telegram устарела. Открой приложение заново.",
  INVALID_NOTIFICATION_REQUEST:"Некорректные настройки. Повтори попытку.",
};
type Remote={
  ok?:unknown;
  preferences?:unknown;
  deliveryEnabled?:unknown;
  code?:unknown;
};
function errorText(remote:Remote){const code=remote.code;
  return typeof code==="string" ? MESSAGES[code]||"Сервис сейчас недоступен." : "Сервис сейчас недоступен.";
}
export function VetoOneNotificationSettings({login}:{login:VetoOneLoginState}) {
  const [current,setCurrent]=useState<VetoNotificationPreferences>(DEFAULT_VETO_NOTIFICATION_PREFERENCES);
  const [draft,setDraft]=useState<VetoNotificationPreferences>(DEFAULT_VETO_NOTIFICATION_PREFERENCES);
  const [confirm,setConfirm]=useState(false);
  const [busy,setBusy]=useState(false);
  const [available,setAvailable]=useState(false);
  const [message,setMessage]=useState("");
  const [delivery,setDelivery]=useState(false);
  const [chatState,setChatState]=useState<"unknown"|"active"|"inactive">("unknown");

  useEffect(()=>{
    if(login!=="verified"){setAvailable(false);return;}
    const controller=new AbortController();
    setBusy(true);
    void fetch("/api/telegram/notifications",{
      method:"POST",headers:{"Content-Type":"application/json"},cache:"no-store",
      body:JSON.stringify({action:"read",initData:window.Telegram?.WebApp?.initData||""}),
      signal:controller.signal,
    }).then(async response=>{
      const data:Remote=await response.json();
      if(controller.signal.aborted)return;
      const parsed=parseVetoNotificationPreferences(data.preferences);
      if(response.ok && data.ok===true && parsed){
        setCurrent(parsed);setDraft(parsed);setDelivery(data.deliveryEnabled===true);
        setAvailable(true);setMessage("");
      } else {setAvailable(false);setMessage(errorText(data));}
    }).catch(()=>{if(!controller.signal.aborted){setAvailable(false);setMessage("Проверить настройки сейчас не удалось.");}})
      .finally(()=>{if(!controller.signal.aborted)setBusy(false);});
    return ()=>controller.abort();
  },[login]);
  useEffect(()=>{
    if(login!=="verified"){setChatState("unknown");return;}
    const controller=new AbortController();
    void fetch("/api/telegram/chat-status",{
      method:"POST",cache:"no-store",
      headers:{"Content-Type":"application/json"},
      body:JSON.stringify({initData:window.Telegram?.WebApp?.initData||""}),
      signal:controller.signal,
    }).then(async response=>{
      const payload:unknown=await response.json();
      if(controller.signal.aborted||!response.ok||!payload||
         typeof payload!=="object"||Array.isArray(payload))return;
      const value=(payload as Record<string,unknown>).chatStarted;
      setChatState(value===true?"active":value===false?"inactive":"unknown");
    }).catch(()=>{ /* The status is unverified; never imply chat access. */ });
    return ()=>controller.abort();
  },[login]);
  const save=async(enabled:boolean)=>{
    if(login!=="verified"){setMessage("Открой приложение из Telegram, чтобы настроить сообщения.");return;}
    if(enabled && !confirm){setMessage("Сначала подтверди согласие на будущую доставку уведомлений.");return;}
    if(busy)return;
    setBusy(true);
    try{
      const response=await fetch("/api/telegram/notifications",{
        method:"POST",headers:{"Content-Type":"application/json"},cache:"no-store",
        body:JSON.stringify({
          initData:window.Telegram?.WebApp?.initData||"",action:"save",
          preferences:{enabled,frequency:draft.frequency},
        }),
      });
      const payload:Remote=await response.json();
      const accepted=parseVetoNotificationPreferences(payload.preferences);
      if(!response.ok || !accepted || payload.ok!==true){
        setMessage(errorText(payload));return;
      }
      setCurrent(accepted);setDraft(accepted);
      setDelivery(payload.deliveryEnabled===true);
      setConfirm(false);setAvailable(true);
      setMessage(accepted.enabled?
        "Согласие записано. Сообщения пока не отправляются: запуск доставки потребует отдельного подтверждения.":
        "Согласие отозвано. Уведомления выключены.");
    }catch{setMessage("Настройки не сохранились. Проверь соединение.");}
    finally{setBusy(false);}
  };
  return <section className="vo-panel vo-notification-settings" aria-labelledby="vo-notification-heading">
    <div className="vo-section-head"><div>
      <span className="vo-kicker">ЛИЧНЫЕ НАСТРОЙКИ</span>
      <h2 id="vo-notification-heading">Уведомления</h2>
    </div>{current.enabled?<Bell size={22}/>:<BellOff size={22}/>}</div>
    <p>Решай сам, нужны ли тебе сообщения от VETO-бота. Избранное не включает рассылку автоматически.</p>
    <div className="vo-notify-state"><ShieldCheck size={16}/><span>{notificationStatusText(current,delivery)}</span></div>
    <div className="vo-notify-chat" role="status">
      <ShieldCheck size={16}/>
      <span>{chatState==="active"?
        "Личный чат с ботом подтверждён. Отправка уведомлений всё ещё выключена.":
        chatState==="inactive"?
        "Личный чат ещё не подтверждён. Напиши /start в чате VETO-бота.":
        "Подтверждение личного чата пока недоступно."}</span>
    </div>
    <p className="vo-footnote">Чтобы подключить личный чат, напиши <code>/start</code> VETO-боту. Для отказа можно написать <code>/stop</code> — бот отзовёт сохранённое согласие. Старое согласие не даёт права на запуск доставки.</p>
    <div className="vo-notification-choices" role="group" aria-label="Будущая частота уведомлений">
      <button type="button" className={draft.frequency==="daily"?"active":""}
        aria-pressed={draft.frequency==="daily"} onClick={()=>setDraft(prev=>({...prev,frequency:"daily"}))}>
        <Clock3 size={16}/> Одна сводка в день
      </button>
      <button type="button" className={draft.frequency==="limited"?"active":""}
        aria-pressed={draft.frequency==="limited"} onClick={()=>setDraft(prev=>({...prev,frequency:"limited"}))}>
        <Bell size={16}/> До 3 событий в день
      </button>
    </div>
    <label className="vo-consent"><input type="checkbox" checked={confirm}
      onChange={e=>setConfirm(e.currentTarget.checked)}/>
      <span>Я согласен получать будущие сообщения от VETO в личном чате Telegram. Понимаю, что бот должен быть запущен мной и что сейчас доставка не работает.</span>
    </label>
    <div className="vo-notification-actions">
      <button className="vo-primary" type="button" disabled={busy||!available||!confirm||login!=="verified"}
        onClick={()=>{void save(true);}}><CheckCircle2 size={16}/> Сохранить согласие</button>
      <button className="vo-notification-stop" type="button"
        disabled={busy||login!=="verified"} onClick={()=>{void save(false);}}>
        <BellOff size={16}/> Отключить уведомления
      </button>
    </div>
    {login!=="verified"&&<p className="vo-footnote">Настройки доступны только после подтверждённого входа через Telegram.</p>}
    {!available&&login==="verified"&&<p className="vo-footnote">Сервис настроек ещё не включён или недоступен. Сообщения не отправляются.</p>}
    {message&&<p className="vo-info" role="status"><CircleAlert size={15}/>{message}</p>}
    <p className="vo-footnote">Это подготовка к будущим уведомлениям. Автоматическая доставка ещё не подключена. При её запуске потребуется повторно подтвердить согласие — сохранение настроек сейчас не включает отправку.</p>
  </section>;
}
