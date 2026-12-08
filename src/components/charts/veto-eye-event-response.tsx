import {useEffect,useState} from "react";
import {Activity,Clock3,Info,ShieldCheck,X} from "lucide-react";
import type {EyePulseEvidence} from "@/domain/eye-market-pulse";
import {verifyEyeEventStudy,type EyeEventStudy} from "@/domain/eye-event-reaction";

/** On-demand research tool. Never starts automatically or produces trade instructions. */
type StudyState="loading"|"ready"|"unavailable";
const stamp=(value:number,ru:boolean)=>new Date(value).toLocaleString(ru?"ru-RU":"en-GB",{
  day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit",timeZone:"UTC"
})+" UTC";
const signed=(n:number)=>(n>=0?"+":"")+n.toFixed(2)+"%";
const timeBasisLabel=(basis:EyePulseEvidence["timestampBasis"],ru:boolean)=>
  basis==="PUBLISHER_PUBLISHED"?(ru?"Время публикации издателя":"Publisher release time"):
  basis==="INDEX_FIRST_SEEN"?(ru?"Первое обнаружение в индексе":"First indexed time"):
  ru?"Время источника не уточнено":"Source time basis unspecified";
export function VetoEyeEventResponse({
  event,symbol,ru,onClose,onMeasured
}:{
  event:EyePulseEvidence;symbol:string;ru:boolean;onClose:()=>void;
  onMeasured?:(study:EyeEventStudy)=>void;
}){
  const [study,setStudy]=useState<EyeEventStudy|null>(null);
  const [state,setState]=useState<StudyState>("loading");
  const [retry,setRetry]=useState(0);
  useEffect(()=>{
    let active=true;
    const controller=new AbortController();
    setState("loading");setStudy(null);
    void (async()=>{
      try{
        const url="/api/eye-event-reaction?symbol="+encodeURIComponent(symbol)+
          "&eventId="+encodeURIComponent(event.id);
        const response=await fetch(url,{cache:"no-store",signal:AbortSignal.any([
          controller.signal,AbortSignal.timeout(11000)
        ])});
        if(!response.ok)throw Error("EVENT_REACTION_UNAVAILABLE");
        const raw:unknown=await response.json();
        const result=verifyEyeEventStudy(raw,symbol,event.id,Date.now(),
          event.publishedAt,event.timestampBasis);
        if(active&&!controller.signal.aborted){
          setStudy(result);
          setState(result?"ready":"unavailable");
          if(result&&result.status!=="NOT_MEASURED")onMeasured?.(result);
        }
      }catch{
        if(active&&!controller.signal.aborted)setState("unavailable");
      }
    })();
    return()=>{active=false;controller.abort();};
  },[event.id,event.publishedAt,event.timestampBasis,symbol,retry,onMeasured]);
  return <aside className="vel-event-study" aria-label={ru?"Измеренная реакция на событие":"Observed event-window reaction"}>
    <div className="vel-event-study-top">
      <span><Activity size={15} aria-hidden="true"/>{ru?"РЫНОЧНАЯ РЕАКЦИЯ / ИССЛЕДОВАНИЕ":"EVENT WINDOW / INVESTIGATION"}</span>
      <button type="button" onClick={onClose} aria-label={ru?"Закрыть исследование":"Close investigation"}>
        <X size={16} aria-hidden="true"/>
      </button>
    </div>
    <strong className="vel-event-study-title">{event.title}</strong>
    <div className="vel-event-study-timestamp"><Clock3 size={13} aria-hidden="true"/>
      {timeBasisLabel(event.timestampBasis,ru)} · {stamp(event.publishedAt,ru)}
    </div>
    {state==="loading"?<p role="status" className="vel-event-study-wait">
      {ru?"Проверяем закрытые минутные свечи на Hyperliquid…":"Checking closed Hyperliquid minute candles…"}
    </p>:null}
    {state==="unavailable"?<div className="vel-event-study-unavailable" role="status">
      <p>{ru?"Не удалось подтвердить рыночное измерение. Числа не подставляются.":"Market observation could not be verified. No figures substituted."}</p>
      <button type="button" onClick={()=>setRetry(n=>n+1)}>{ru?"Повторить":"Retry"}</button>
    </div>:null}
    {state==="ready"&&study?<>
      <div className="vel-event-study-grid">
        {study.windows.map(window=><div className="vel-event-study-row" key={window.minutes}>
          <strong>{window.minutes} MIN</strong>
          <div><span>{ru?"До":"Before"}</span><b data-direction={window.beforePct===null?"unknown":window.beforePct>=0?"up":"down"}>
            {window.beforePct!==null?signed(window.beforePct):"—"}</b></div>
          <div><span>{ru?"После":"After"}</span><b data-direction={window.afterPct===null?"unknown":window.afterPct>=0?"up":"down"}>
            {window.afterPct!==null?signed(window.afterPct):"—"}</b></div>
        </div>)}
      </div>
      {study.status==="NOT_MEASURED"?<p className="vel-event-study-wait" role="status">
        {ru?"На выбранных интервалах нет достаточной непрерывной истории свечей.":"Not enough continuous closed bars to measure the selected windows."}
      </p>:null}
      <div className="vel-event-study-evidence"><ShieldCheck size={14} aria-hidden="true"/>
        {ru?"Изменение цены измерено относительно последней закрытой минуты перед временем источника; не доказательство влияния новости.":"Measured close-to-close moves around the source-record timestamp; not proof that the headline caused them."}
      </div>
      <small className="vel-event-study-note">
        {ru?"Контракт Hyperliquid perpetual · свечи 1 мин · без торгового сигнала":"Hyperliquid perpetual · 1m closes · no trading signal"}
        {study.observedAt>0?" · "+stamp(study.observedAt,ru):""}
      </small>
      {study.sourceReceipt?<details className="vel-event-study-note"><summary>{ru?"Метаданные измерения":"Measurement metadata"}</summary><p>{ru?"Граница запроса":"Request cutoff"}: {new Date(study.sourceReceipt.cutoff).toISOString()}</p><p>{ru?"Ответ получен":"Response received"}: {new Date(study.sourceReceipt.receivedAt).toISOString()}</p><p>{ru?"Хеш ответа":"Response hash"}: {study.sourceReceipt.decodedTextSha256}</p><p>{ru?"Хеш квитанции":"Receipt hash"}: {study.sourceReceipt.receiptSha256}</p><p>{ru?"Свечи, не закрытые к моменту запроса, исключены. Метаданные проверены по структуре; независимая проверка источника, хешей и прав не выполнена.":"Candles not closed at request cutoff are excluded. Receipt shape checked; independent source, hash and rights verification not established."}</p></details>:study.status!=="NOT_MEASURED"?<p className="vel-event-study-note">{ru?"Квитанция источника отсутствует.":"Source receipt missing."}</p>:null}
    </>:null}
    <div className="vel-event-study-guard"><Info size={14} aria-hidden="true"/>
      {event.timestampBasis==="INDEX_FIRST_SEEN"
        ?(ru?"Первое обнаружение в GDELT не означает начало события. Реакция измерена вокруг времени индексации.":"GDELT first-seen is not the event's start. The window is anchored to indexing time.")
        :(ru?"Время публикации не гарантирует, что информация впервые стала известна рынку именно тогда.":"Publication time does not guarantee that markets first learned the information at that moment.")}
    </div>
  </aside>;
}
