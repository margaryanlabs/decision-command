import { useEffect, useRef, useState } from "react";
import { BadgeCheck, BookOpen, RefreshCw, Copy, Fingerprint, LockKeyhole, Send, ShieldAlert } from "lucide-react";
import type { VetoOneCheck } from "@/domain/veto-one-miniapp";
import type { TradePreviewInput } from "@/domain/veto-trade-risk-preview";
import { VetoOneCommunity } from "./veto-one-community";
import { buildVetoOneShareText, makeVetoOneShareUrl } from "@/domain/veto-one-miniapp";

export type VetoOneLoginState = "browser" | "checking" | "verified" | "unavailable";
type Receipt = {
  id: string; title: string; issuedAt: string; summary: string;
  summaryHash: string; fingerprint: string; proofType: "SERVER_TIMESTAMP_ONLY";
  publicationStatus?: "CHANNEL_POST_OBSERVED"|"NOT_OBSERVED"|"STATUS_UNAVAILABLE";
  publication?: {channelId:string; messageId:number;postedAt:string;observedAt:string;messageHash:string}|null;
};
const ERROR_LABELS: Record<string,string> = {
  BOT_NOT_CONFIGURED:"Бот пока не настроен для квитанций.",
  RECEIPTS_DISABLED:"Публикация квитанций пока отключена.",
  STORAGE_NOT_CONFIGURED:"Хранилище квитанций не настроено.",
  CHANNEL_ADMIN_NOT_VERIFIED:"Не подтверждены права администратора. Добавь VETO-бота администратором канала и повтори.",
  INVALID_OR_EXPIRED_TELEGRAM_IDENTITY:"Нужно заново открыть Mini App из Telegram.",
  RECEIPT_SAVE_FAILED:"Сохранение не завершено. Повтори попытку позже.",
  RECEIPT_STORAGE_UNAVAILABLE:"Сервис квитанций временно недоступен.",
  RECEIPT_CONFLICT:"Эта попытка уже зарегистрирована с другими данными.",
  NOT_FOUND:"Квитанция с таким номером не найдена.",
  INVALID_RECEIPT_ID:"Неверный номер квитанции.",
};
const receiptIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const dateRu = (iso:string) => {
  const date=new Date(iso);
  return Number.isNaN(date.valueOf()) ? "Дата не определена" :
    date.toLocaleString("ru-RU",{timeZone:"UTC",day:"2-digit",month:"long",year:"numeric",hour:"2-digit",minute:"2-digit"})+" UTC";
};
function readReceipt(value:unknown):Receipt|null {
  if(!value||typeof value!=="object"||Array.isArray(value))return null;
  const p=value as Record<string,unknown>;
  if(typeof p.id!=="string"||!receiptIdPattern.test(p.id)||typeof p.title!=="string"||
      typeof p.issuedAt!=="string"||typeof p.summary!=="string"||
      typeof p.summaryHash!=="string"||typeof p.fingerprint!=="string"||
      p.proofType!=="SERVER_TIMESTAMP_ONLY")return null;
  return p as Receipt;
}
function codeOrFallback(code:unknown) {
  return typeof code==="string" ? ERROR_LABELS[code] || "Запрос не прошёл проверку. Повтори попытку позже." :
    "Сервис не ответил. Повтори попытку позже.";
}
export function VetoOneVerified({ check, scenario, login }: {check:VetoOneCheck|null;scenario:TradePreviewInput|null;login:VetoOneLoginState}) {
  const [view,setView]=useState<"receipts"|"community">("receipts");
  const [channel,setChannel]=useState("");
  const [title,setTitle]=useState("Проверка торгового риска");
  const [consent,setConsent]=useState(false);
  const [saving,setSaving]=useState(false);
  const [message,setMessage]=useState("");
  const [receipt,setReceipt]=useState<Receipt|null>(null);
  const [lookup,setLookup]=useState(false);
  const requestId=useRef<string|null>(null);
  useEffect(()=>{requestId.current=null;setReceipt(null);setConsent(false);},[check]);

  useEffect(()=>{
    const id=new URLSearchParams(window.location.search).get("receipt");
    if(!id)return;
    if(!receiptIdPattern.test(id)){setMessage("Ссылка на квитанцию некорректна.");return;}
    const controller=new AbortController();
    setLookup(true);
    void fetch("/api/telegram/receipt?id="+encodeURIComponent(id),{signal:controller.signal,cache:"no-store"})
      .then(async response=>{
        const body:unknown=await response.json();
        if(controller.signal.aborted)return;
        if(!body||typeof body!=="object")throw Error("INVALID_RESPONSE");
        const obj=body as Record<string,unknown>;
        const parsed=readReceipt(obj.receipt);
        if(response.ok&&parsed){setReceipt(parsed);setMessage("");}
        else setMessage(codeOrFallback(obj.code));
      })
      .catch(()=>{if(!controller.signal.aborted)setMessage("Не удалось загрузить квитанцию.");})
      .finally(()=>{if(!controller.signal.aborted)setLookup(false);});
    return ()=>controller.abort();
  },[]);

  const save=async()=>{
    if(saving)return;
    if(login!=="verified"){setMessage("Для регистрации записи открой VETO ONE внутри Telegram и подтверди вход.");return;}
    if(!check||!scenario){setMessage("Сначала выполни проверку риска на первой вкладке.");return;}
    if(!/^-100[1-9][0-9]{5,13}$/.test(channel.trim())){setMessage("Нужен числовой ID канала, начинающийся с -100.");return;}
    if(title.trim().length<5||title.trim().length>100){setMessage("Название должно содержать от 5 до 100 символов.");return;}
    if(!consent){setMessage("Подтверди публикацию обезличенного резюме проверки.");return;}
    const initData=window.Telegram?.WebApp?.initData;
    if(!initData){setMessage("Telegram не предоставил данные для проверки пользователя.");return;}
    if(!requestId.current){if(!window.crypto?.randomUUID){setMessage("Требуется безопасное соединение HTTPS.");return;}requestId.current=window.crypto.randomUUID();}
    setSaving(true);setMessage("");
    try{
      const response=await fetch("/api/telegram/receipt",{
        method:"POST",cache:"no-store",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify({
          initData,
          draft:{channelId:channel.trim(),title:title.trim(),
            scenario,requestId:requestId.current},
        }),
      });
      const payload:unknown=await response.json();
      const obj=payload&&typeof payload==="object"&&!Array.isArray(payload) ? payload as Record<string,unknown>: {};
      const parsed=readReceipt(obj.receipt);
      if(response.ok&&parsed){setReceipt(parsed);setMessage("Запись зарегистрирована. Это не подтверждение публикации в канале или прибыльности.");}
      else setMessage(codeOrFallback(obj.code));
    }catch{setMessage("Соединение недоступно. Проверь интернет и повтори попытку.");}
    finally{setSaving(false);}
  };
  const refreshPublication=async()=>{
    if(!receipt||lookup)return;
    setLookup(true);
    try {
      const response=await fetch("/api/telegram/receipt?id="+encodeURIComponent(receipt.id),{cache:"no-store"});
      const data:unknown=await response.json();
      const payload=data&&typeof data==="object" ? data as Record<string,unknown>:{};
      const newest=readReceipt(payload.receipt);
      if(response.ok&&newest){setReceipt(newest);setMessage(
        newest.publicationStatus==="CHANNEL_POST_OBSERVED" ? "Telegram подтвердил публикацию именно этой записи в указанном канале." :
        newest.publicationStatus==="STATUS_UNAVAILABLE" ? "Не удалось проверить статус публикации." :
        "Публикация ещё не подтверждена ботом. Проверь, что сообщение отправлено целиком.");}
      else setMessage(codeOrFallback(payload.code));
    }catch{setMessage("Не удалось обновить статус публикации.");}
    finally{setLookup(false);}
  };
  const copyChannelMessage=async()=>{
    if(!receipt)return;
    try{
      await navigator.clipboard.writeText(receipt.summary+"\nКвитанция VETO: "+receipt.id);
      setMessage("Текст публикации скопирован. Размести его без изменений в выбранном канале.");
    }catch{setMessage("Не удалось скопировать сообщение.");}
  };
  const shareReceipt=()=>{
    if(!receipt)return;
    try{
      const publicUrl=new URL("/telegram?receipt="+encodeURIComponent(receipt.id),window.location.origin).toString();
      const share=makeVetoOneShareUrl(publicUrl,
        "VETO ONE · Квитанция о регистрации проверки риска\n"+
        receipt.title+"\n"+dateRu(receipt.issuedAt)+
        "\nНе является торговым сигналом или подтверждением результата.");
      if(window.Telegram?.WebApp?.openTelegramLink)window.Telegram.WebApp.openTelegramLink(share);
      else window.open(share,"_blank","noopener,noreferrer");
    }catch{setMessage("Поделиться не удалось. Скопируй номер квитанции.");}
  };
  const copyId=async()=>{
    if(!receipt)return;
    try{await navigator.clipboard.writeText(receipt.id);setMessage("Номер квитанции скопирован.");}
    catch{setMessage("Не удалось скопировать номер.");}
  };

  return <section className="vo-view vo-tab" aria-labelledby="vo-verified-title">
    <div className="vo-eyebrow"><BadgeCheck size={15}/> ИСТОРИЯ И ПРОВЕРКА</div>
    <h1 id="vo-verified-title">Доверие строится <em>на фактах.</em></h1>
    <p>Регистрируй риск-сценарии с серверной отметкой времени. Никаких придуманных результатов, накрученных рейтингов и обещаний доходности.</p>
    <div className="vo-history-tabs" role="group" aria-label="Режим истории">
      <button type="button" className={view==="receipts"?"active":""} aria-pressed={view==="receipts"} onClick={()=>setView("receipts")}>Квитанции</button>
      <button type="button" className={view==="community"?"active":""} aria-pressed={view==="community"} onClick={()=>setView("community")}>Сообщества</button>
    </div>
    {view==="community" ? <VetoOneCommunity login={login}/> : <>
    {receipt&&<section className="vo-panel vo-receipt" aria-label="Квитанция о регистрации">
      <div className="vo-section-head"><div><span className="vo-kicker">ЗАПИСЬ С СОХРАНЁННОЙ ДАТОЙ</span><h2>{receipt.title}</h2></div><Fingerprint size={22}/></div>
      <p className="vo-receipt-date">{dateRu(receipt.issuedAt)}</p>
      {receipt.publicationStatus==="CHANNEL_POST_OBSERVED" && receipt.publication ?
        <div className="vo-publication-state vo-publication-state--confirmed" role="status">
          <BadgeCheck size={20}/>
          <span>Публикация подтверждена Telegram-ботом · сообщение №{receipt.publication.messageId} · {dateRu(receipt.publication.postedAt)}</span>
        </div> :
        <div className="vo-publication-state" role="status"><ShieldAlert size={18}/>
          <span>{receipt.publicationStatus==="STATUS_UNAVAILABLE" ? "Статус публикации временно недоступен" : "Публикация в канале ещё не подтверждена"}</span>
        </div>}
      <p className="vo-receipt-content">{receipt.summary}</p>
      <div className="vo-receipt-hash"><span>Контрольный отпечаток</span><code>{receipt.fingerprint}</code></div>
      <div className="vo-share">
        <button className="vo-primary vo-primary--secondary" type="button" onClick={shareReceipt}><Send size={16}/> Отправить квитанцию</button>
        <button className="vo-copy" type="button" onClick={()=>{void copyId();}} aria-label="Скопировать номер квитанции"><Copy size={17}/></button>
      </div>
      <div className="vo-share">
        <button className="vo-primary vo-primary--secondary" type="button" onClick={()=>{void copyChannelMessage();}}><Copy size={16}/> Скопировать для канала</button>
        <button className="vo-copy" type="button" onClick={()=>{void refreshPublication();}} disabled={lookup} title="Обновить статус публикации" aria-label="Обновить статус публикации"><RefreshCw size={17}/></button>
      </div>
      <p className="vo-footnote">{receipt.publicationStatus==="CHANNEL_POST_OBSERVED"
        ? "Бот подтвердил исходное сообщение в выбранном канале с точно совпадающим текстом. Это не подтверждает правдивость исходных цен или результаты торговли."
        : "Запись зарегистрирована, но сообщение ещё не подтверждено. Опубликуй скопированный текст целиком, затем нажми кнопку проверки. Без включённого webhook подтверждение не сработает."}</p>
    </section>}
    {!receipt&&<div className="vo-panel vo-feature">
      <Fingerprint size={28}/><h2>Создать запись с отметкой времени</h2>
      <p>Сначала рассчитай риск на вкладке «Проверка». Затем подтверди права администратора канала. Для создания публичной квитанции исходные числа отправляются на сервер, который сам пересчитывает результат и сохраняет только обезличенное резюме.</p>
      <label className="vo-field vo-field--wide" htmlFor="vo-channel">
        <span>ID Telegram-канала</span>
        <input id="vo-channel" type="text" inputMode="numeric" placeholder="-1001234567890" value={channel} onChange={e=>{setChannel(e.currentTarget.value);requestId.current=null;}}/>
        <small>Числовой ID начинается с −100. Добавь VETO-бота администратором канала. При запуске мы добавим удобный выбор канала.</small>
      </label>
      <label className="vo-field vo-field--wide" htmlFor="vo-public-title">
        <span>Название записи</span>
        <input id="vo-public-title" type="text" maxLength={100} value={title} onChange={e=>{setTitle(e.currentTarget.value);requestId.current=null;}}/>
      </label>
      <label className="vo-consent"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.currentTarget.checked)}/><span>Согласен отправить введённые числа на сервер для пересчёта риска и сделать обезличенное резюме общедоступным. Размер капитала и позиции не сохраняются.</span></label>
      <button className="vo-primary" type="button" onClick={()=>{void save();}} disabled={saving||!check||!scenario||login!=="verified"||!consent}>
        <LockKeyhole size={17}/>{saving?"Сохраняем…":"Зарегистрировать квитанцию"}
      </button>
      {login!=="verified"&&<p className="vo-footnote">Для записи требуется подтверждённый вход через Telegram. Гостевой режим доступен только для расчётов и просмотра публичных квитанций.</p>}
      {!check&&<p className="vo-footnote">Проверка риска ещё не выполнена. Открой первую вкладку, введи свои числа и получи расчёт.</p>}
    </div>}
    {lookup&&<p className="vo-info" role="status">Проверяем номер квитанции…</p>}
    {message&&<p className="vo-info" role="status"><ShieldAlert size={16}/>{message}</p>}
    <div className="vo-panel vo-guide"><BookOpen size={19}/><div><h2>Что подтверждает квитанция?</h2><p>Сначала — серверную дату регистрации и контрольный отпечаток. Если подключён Telegram webhook и бот увидел исходное сообщение с точным текстом в выбранном канале, это показывается отдельно. Доходность и правильность торговой идеи не проверяются.</p></div></div>
    </>}
  </section>;
}
