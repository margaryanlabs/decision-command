import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, BadgeCheck, CircleAlert, Copy, ExternalLink, Fingerprint, RefreshCcw, ShieldCheck, Users } from "lucide-react";
import type { VetoOneLoginState } from "./veto-one-verified";
import type { PublicVetoCommunityChannel, PublicVetoCommunityPublication } from "@/domain/veto-one-community";

type Directory={channels:PublicVetoCommunityChannel[]};
type Detail={channel:PublicVetoCommunityChannel;publicationWindow:PublicVetoCommunityPublication[];hasMore:boolean;countWindow:number};
const translations:Record<string,string>={
  COMMUNITY_DISABLED:"Каталог пока не включён. Код готовится к внутреннему тестированию.",
  COMMUNITY_STORAGE_UNAVAILABLE:"Данные сообщества временно недоступны.",
  COMMUNITY_WRITE_UNAVAILABLE:"Не удалось обновить настройки канала.",
  CHANNEL_ADMIN_NOT_VERIFIED:"Не удалось подтвердить, что ты и VETO-бот — администраторы этого канала.",
  CHANNEL_TITLE_NOT_VERIFIED:"Telegram не подтвердил название канала.",
  INVALID_TELEGRAM_IDENTITY:"Открой Mini App заново через Telegram.",
  CHANNEL_NOT_LISTED:"Этот канал пока не участвует в публичном каталоге.",
  INVALID_CHANNEL_ID:"Укажи корректный числовой ID Telegram-канала.",
};
const dateRu=(value:string)=>new Date(value).toLocaleString("ru-RU",{
  day:"numeric",month:"long",year:"numeric",hour:"2-digit",minute:"2-digit",timeZone:"UTC",
})+" UTC";
function responseCode(obj:unknown){
  if(!obj||typeof obj!=="object"||Array.isArray(obj))return "Ошибка при получении данных.";
  const value=(obj as Record<string,unknown>).code;
  return typeof value==="string" ? (translations[value]||"Сервис временно недоступен.") : "Сервис временно недоступен.";
}
function isChannel(value:unknown):value is PublicVetoCommunityChannel {
  if(!value||typeof value!=="object"||Array.isArray(value))return false;
  const v=value as Record<string,unknown>;
  return typeof v.channelId==="string" && /^-100[1-9][0-9]{5,13}$/.test(v.channelId) &&
    typeof v.title==="string" && v.title.length>0 && v.title.length<=120 && typeof v.listedAt==="string";
}
function isPublication(value:unknown):value is PublicVetoCommunityPublication {
  if(!value||typeof value!=="object"||Array.isArray(value))return false;
  const v=value as Record<string,unknown>;
  return typeof v.receiptId==="string" && /^[0-9a-f-]{36}$/i.test(v.receiptId) &&
    typeof v.title==="string"&&typeof v.issuedAt==="string"&&
    typeof v.publishedAt==="string"&&typeof v.summary==="string"&&
    typeof v.messageId==="number";
}

export function VetoOneCommunity({login}:{login:VetoOneLoginState}) {
  const [directory,setDirectory]=useState<PublicVetoCommunityChannel[]>([]);
  const [selected,setSelected]=useState<string|null>(null);
  const [detail,setDetail]=useState<Detail|null>(null);
  const [channelId,setChannelId]=useState("");
  const [consent,setConsent]=useState(false);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const [refresh,setRefresh]=useState(0);

  useEffect(()=>{
    const controller=new AbortController();
    setBusy(true);
    const url=selected ? "/api/telegram/community?channelId="+encodeURIComponent(selected) : "/api/telegram/community";
    void fetch(url,{signal:controller.signal,cache:"no-store"})
      .then(async response=>{
        const raw:unknown=await response.json();
        if(controller.signal.aborted)return;
        if(!response.ok) {setMessage(responseCode(raw));setDetail(null);if(!selected)setDirectory([]);return;}
        if(!raw||typeof raw!=="object"||Array.isArray(raw))throw Error("INVALID_PAYLOAD");
        const payload=raw as Record<string,unknown>;
        if(selected){
          if(!isChannel(payload.channel) || !Array.isArray(payload.publicationWindow) ||
             payload.publicationWindow.length>20)throw Error("INVALID_PAYLOAD");
          const data=payload.publicationWindow.filter(isPublication);
          setDetail({channel:payload.channel,publicationWindow:data,hasMore:payload.hasMore===true,countWindow:data.length});
        }else{
          if(!Array.isArray(payload.channels)||payload.channels.length>20)throw Error("INVALID_PAYLOAD");
          setDirectory(payload.channels.filter(isChannel));setDetail(null);
        }
        setMessage("");
      })
      .catch(()=>{if(!controller.signal.aborted){setMessage("Не удалось загрузить каталог сообществ.");setDetail(null);}})
      .finally(()=>{if(!controller.signal.aborted)setBusy(false);});
    return ()=>controller.abort();
  },[selected,refresh]);

  const changeVisibility=async(action:"join"|"leave")=>{
    if(busy)return;
    if(login!=="verified"){setMessage("Чтобы управлять каналом, открой VETO ONE из Telegram.");return;}
    if(!/^-100[1-9][0-9]{5,13}$/.test(channelId) ||
       !Number.isSafeInteger(Number(channelId))){
      setMessage("Укажи числовой ID канала, начинающийся с −100.");return;
    }
    if(action==="join"&&!consent){setMessage("Для добавления канала нужно явно подтвердить его публичность.");return;}
    const initData=window.Telegram?.WebApp?.initData;
    if(!initData){setMessage("Не удалось подтвердить Telegram-вход.");return;}
    setBusy(true);
    try{
      const response=await fetch("/api/telegram/community",{
        method:"POST",headers:{"Content-Type":"application/json"},cache:"no-store",
        body:JSON.stringify({initData,action:{action,channelId}}),
      });
      const raw:unknown=await response.json();
      if(!response.ok){setMessage(responseCode(raw));return;}
      setMessage(action==="join" ?
        "Канал добавлен в публичный каталог. Это подтверждает права администратора при регистрации, а не результаты торговли." :
        "Канал убран из каталога. Ранее опубликованные публичные квитанции могут оставаться доступными по ссылке.");
      setRefresh(n=>n+1);
    }catch{setMessage("Не удалось обновить каталог. Проверь соединение.");}
    finally{setBusy(false);}
  };
  const copyChannelId=async(id:string)=>{
    try{await navigator.clipboard.writeText(id);setMessage("Номер канала скопирован.");}
    catch{setMessage("Не удалось скопировать номер канала.");}
  };

  return <div className="vo-community" lang="ru">
    <header className="vo-community-heading">
      <div className="vo-eyebrow"><Users size={16}/> VETO · СООБЩЕСТВА</div>
      <h2>Прозрачность <em>начинается здесь.</em></h2>
      <p>Открытый каталог каналов, которые добровольно подключили проверку публикаций VETO. Не рейтинг доходности и не список рекомендаций.</p>
    </header>
    {selected ?
      <section className="vo-community-section" aria-label="Публикации сообщества">
        <button type="button" className="vo-community-back" onClick={()=>{setSelected(null);setDetail(null);}}><ArrowLeft size={17}/> Все сообщества</button>
        {detail&&<div className="vo-panel vo-community-profile">
          <span className="vo-kicker">КАНАЛ · ПУБЛИЧНЫЕ ЗАПИСИ</span>
          <h3>{detail.channel.title}</h3>
          <p>{detail.channel.channelId}</p>
          <div className="vo-publication-state vo-publication-state--confirmed"><ShieldCheck size={18}/>
            <span>Владелец или администратор добровольно добавил канал. Статус был проверен при регистрации.</span>
          </div>
          <strong className="vo-community-count">{detail.countWindow} <span>подтверждённых публикаций среди последних 20 проверенных записей</span></strong>
          {detail.publicationWindow.length===0 ? <p className="vo-community-muted">Бот ещё не подтвердил ни одной публикации в этом канале.</p> :
            <div className="vo-community-posts">{detail.publicationWindow.map(post=>
              <article className="vo-community-post" key={post.receiptId}>
                <div className="vo-community-post-heading"><BadgeCheck size={17}/><strong>{post.title}</strong></div>
                <time dateTime={post.publishedAt}>{dateRu(post.publishedAt)}</time>
                <p>{post.summary}</p>
                <a href={"/telegram?receipt="+encodeURIComponent(post.receiptId)}>Открыть квитанцию <ArrowRight size={15}/></a>
              </article>)}</div>}
          {detail.hasMore&&<p className="vo-community-muted">Показаны только последние 20 записей. Это не вся история канала.</p>}
          <p className="vo-footnote">Наблюдение сообщения не подтверждает реальное исполнение сделки, доходность, отсутствие последующих правок или достоверность введённых пользователем чисел.</p>
        </div>}
      </section>
    : <section className="vo-community-section" aria-label="Каталог сообществ">
      <div className="vo-community-section-top"><h3>Подключённые сообщества</h3><button type="button" disabled={busy} onClick={()=>setRefresh(n=>n+1)} aria-label="Обновить каталог"><RefreshCcw size={18}/></button></div>
      {directory.length>0 ?
        <div className="vo-community-list">{directory.map(channel=>
          <button className="vo-community-item" type="button" key={channel.channelId} onClick={()=>setSelected(channel.channelId)}>
            <span className="vo-community-avatar"><Users size={19}/></span>
            <span className="vo-community-title"><strong>{channel.title}</strong><small>Подключён добровольно · {dateRu(channel.listedAt)}</small></span>
            <ArrowRight size={17}/>
          </button>)}</div> :
        <div className="vo-panel vo-community-empty"><Users size={29}/><h3>Список пока пуст</h3><p>Когда администраторы подключат каналы и появятся разрешённые публичные записи, они будут доступны здесь.</p></div>}
    </section>}
    <section className="vo-panel vo-community-manage" aria-label="Управление публичностью канала">
      <div className="vo-section-head"><div><span className="vo-kicker">ДЛЯ АДМИНИСТРАТОРОВ</span><h3>Подключить свой канал</h3></div><Fingerprint size={24}/></div>
      <p>Для подключения нужны права администратора у тебя и VETO-бота. Название канала система получает от Telegram, а не из заявки.</p>
      <label className="vo-field" htmlFor="vo-community-id">
        <span>Числовой ID канала</span>
        <input type="text" id="vo-community-id" value={channelId} inputMode="numeric" placeholder="-1001234567890" onChange={e=>setChannelId(e.currentTarget.value.trim())}/>
        <small>Права проверяются при каждом включении или отключении публичности.</small>
      </label>
      <label className="vo-consent"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.currentTarget.checked)}/>
        <span>Хочу, чтобы название моего канала появилось в общедоступном каталоге VETO.</span></label>
      <button type="button" disabled={busy||login!=="verified"} className="vo-primary" onClick={()=>{void changeVisibility("join");}}>
        <Users size={16}/> Опубликовать канал
      </button>
      <div className="vo-community-actions">
        <button type="button" disabled={busy||login!=="verified"} onClick={()=>{void changeVisibility("leave");}}>Скрыть мой канал</button>
        <button type="button" onClick={()=>{void copyChannelId(channelId);}} disabled={!channelId} aria-label="Скопировать ID канала"><Copy size={16}/></button>
      </div>
      {login!=="verified"&&<p className="vo-footnote">Управление доступно только после проверенного входа через Telegram.</p>}
    </section>
    {busy&&<p role="status" className="vo-info"><RefreshCcw size={15}/> Получаем проверенные данные…</p>}
    {message&&<p role="status" className="vo-info"><CircleAlert size={15}/>{message}</p>}
    <p className="vo-footnote vo-community-disclaimer">В каталоге отображаются только каналы, которые сами разрешили публикацию. VETO не оценивает успешность трейдеров и не продаёт места в рейтингах.</p>
  </div>;
}
