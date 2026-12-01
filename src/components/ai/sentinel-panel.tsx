import {useEffect,useId,useRef,useState,type FormEvent} from "react";
import {SentinelInbox} from "./sentinel-inbox";
import {vetoChartsSupabase} from "@/lib/veto-charts-identity";
import {SENTINEL_SYMBOLS,HOUR,parseSnapshot,monitoringState,draftFor,CreationKey,
  type SentinelSymbol,type SentinelSnapshot,type Direction,type MonitoringState} from "@/domain/veto-ai-sentinel";

const labels:Record<MonitoringState,[string,string]>={
  WATCHING:["Ожидает условия","Watching"],CONFIRMED:["Условие подтверждено","Condition confirmed"],
  INVALIDATED:["Условие отмены достигнуто","Invalidated"],EXPIRED:["Срок истёк","Expired"],
  DATA_GAP:["Пропуск данных","Data gap"],CANCELLED:["Отменено","Cancelled"],
  MONITORING_DISABLED:["Мониторинг отключён","Monitoring disabled"],DATA_OVERDUE:["Данные задерживаются","Data overdue"]
};
type Notice="unavailable"|"conflict"|"limit"|"unknown"|"updated";
// Optional CoPilot preset is a confirmed local intent, not server admission.
import type {WatchIntent} from "@/domain/veto-copilot-watch-intent.mjs";
import {matchesHypothesisAnchor,type HypothesisAnchor} from "@/domain/veto-copilot-hypothesis-watch.mjs";
const presetPrice=(n:number)=>n.toLocaleString("en-US",{useGrouping:false,maximumFractionDigits:8});
export function SentinelPanel({ru,initialSymbol,preset,requiredAnchor,managementOnly=false}:{ru:boolean;initialSymbol:SentinelSymbol;preset?:WatchIntent;requiredAnchor?:HypothesisAnchor;managementOnly?:boolean}){
  const [symbol,setSymbol]=useState(initialSymbol);
  const [snapshot,setSnapshot]=useState<SentinelSnapshot|null>(null);
  const [dir,setDir]=useState<Direction>(preset?.direction??"UP");
  const [confirmation,setConfirmation]=useState(preset?presetPrice(preset.confirmation):""),[invalidation,setInvalidation]=useState(preset?presetPrice(preset.invalidation):""),[hours,setHours]=useState(preset?String(preset.hours):"4");
  const [busy,setBusy]=useState(false),[notice,setNotice]=useState<Notice|null>(null);
  const [now,setNow]=useState(()=>Date.now());
  const [verified,setVerified]=useState(false);
  const [attempted,setAttempted]=useState(false);
  const attemptLock=useRef(false);
  const verifiedActor=useRef<string|null>(null);
  const presetActor=useRef<string|null>(null);
  const [retired,setRetired]=useState(false);
  const [cancelId,setCancelId]=useState<string|null>(null);
  const pending=useRef<AbortController|null>(null);
  const key=useRef(new CreationKey());
  const heading=useId();
  function clear(){
    pending.current?.abort();pending.current=null;key.current.clear();
    setSnapshot(null);setVerified(false);setBusy(false);setNotice(null);setCancelId(null);
    verifiedActor.current=null;
    if(preset)setDir(preset.direction);setConfirmation(preset?presetPrice(preset.confirmation):"");setInvalidation(preset?presetPrice(preset.invalidation):"");if(preset)setHours(String(preset.hours));
  }
  useEffect(()=>{clear();setSymbol(initialSymbol);},[initialSymbol]);
  useEffect(()=>{
    const timer=window.setInterval(()=>setNow(Date.now()),15000);
    let identity:string|null=null;
    const sub=vetoChartsSupabase()?.auth.onAuthStateChange((_event,session)=>{
      const id=session?.user.id??null;
      if(identity!==id){identity=id;if(preset&&presetActor.current!==null&&id!==presetActor.current)setRetired(true);clear();}
    });
    return()=>{window.clearInterval(timer);pending.current?.abort();sub?.data.subscription.unsubscribe();};
  },[]);
  function start(){
    pending.current?.abort();
    const controller=new AbortController();pending.current=controller;
    setBusy(true);setNotice(null);setVerified(false);setCancelId(null);
    return controller;
  }
  async function auth(signal:AbortSignal){
    const {data}=await vetoChartsSupabase()?.auth.getSession()??{data:null};
    if(signal.aborted||!data?.session?.access_token)throw Error("AUTH");
    return {token:data.session.access_token,actor:data.session.user.id};
  }
  async function read(controller:AbortController,session:{token:string;actor:string}){
    const response=await fetch("/api/veto-synapse?"+new URLSearchParams({view:"sentinel",symbol}),
      {signal:controller.signal,headers:{Authorization:"Bearer "+session.token},cache:"no-store"});
    if(!response.ok)throw Error("UNAVAILABLE");
    const time=Date.now();
    const value=parseSnapshot(await response.json(),symbol,session.actor,time);
    if(!value)throw Error("INVALID");
    if(managementOnly){const latest=await auth(controller.signal);if(latest.actor!==session.actor)throw Error("AUTH_CHANGED");}
    if(preset){
      const latest=await auth(controller.signal);
      if(latest.actor!==session.actor||presetActor.current!==null&&presetActor.current!==session.actor){setRetired(true);throw Error("AUTH_CHANGED");}
      presetActor.current=session.actor;
    }
    if(!controller.signal.aborted){verifiedActor.current=session.actor;setSnapshot(value);setNow(time);setVerified(true);}
  }
  async function refresh(){
    const controller=start();
    try{await read(controller,await auth(controller.signal));}
    catch{if(!controller.signal.aborted)setNotice("unavailable");}
    finally{if(!controller.signal.aborted)setBusy(false);}
  }
  const anchorMatches=!requiredAnchor||matchesHypothesisAnchor(requiredAnchor,snapshot,now);
  const draft=verified&&anchorMatches?draftFor(snapshot,symbol,dir,confirmation,invalidation,hours,now):null;
  async function mutate(action:"sentinel_create"|"sentinel_cancel",payload:object){
    if(managementOnly&&action!=="sentinel_cancel")return;
    const actorAtAdmission=verifiedActor.current;
    const controller=start();
    let acknowledged=false;
    try{
      const session=await auth(controller.signal);
      if((preset||managementOnly)&&(!actorAtAdmission||session.actor!==actorAtAdmission)||preset&&(retired||session.actor!==presetActor.current)){if(!controller.signal.aborted)setNotice("conflict");return;}
      if(action==="sentinel_create"&&requiredAnchor&&!matchesHypothesisAnchor(requiredAnchor,snapshot,Date.now())){if(!controller.signal.aborted)setNotice("conflict");return;}
      const response=await fetch("/api/veto-synapse",{method:"POST",signal:controller.signal,
        headers:{"Content-Type":"application/json",Authorization:"Bearer "+session.token},
        body:JSON.stringify({action,payload}),cache:"no-store"});
      if(response.status===409||response.status===429){
        if(!controller.signal.aborted)setNotice(response.status===409?"conflict":"limit");
        return;
      }
      if(!response.ok)throw Error("UNAVAILABLE");
      acknowledged=true;
      if(controller.signal.aborted)return;
      if(action==="sentinel_create"){key.current.clear();if(!preset){setConfirmation("");setInvalidation("");}}
      await read(controller,session);
      if(!controller.signal.aborted)setNotice("updated");
    }catch{
      if(!controller.signal.aborted)setNotice(acknowledged?"unavailable":"unknown");
    }finally{if(!controller.signal.aborted)setBusy(false);}
  }
  function create(event:FormEvent){
    event.preventDefault();
    if(managementOnly)return;
    const current=verified?draftFor(snapshot,symbol,dir,confirmation,invalidation,hours,Date.now()):null;
    if(busy||!current||requiredAnchor&&!matchesHypothesisAnchor(requiredAnchor,snapshot,Date.now()))return;
    if(preset){
      if(retired||attemptLock.current||!verifiedActor.current||preset.symbol!==current.symbol||preset.direction!==current.direction||preset.confirmation!==current.confirmation||preset.invalidation!==current.invalidation||preset.hours!==current.hours)return;
      // One explicit attempt per confirmed draft; no automatic retries on ambiguous outcomes.
      attemptLock.current=true;setAttempted(true);
    }
    void mutate("sentinel_create",{...current,request_key:key.current.forDraft(current,()=>crypto.randomUUID())});
  }
  const date=(ms:number)=>new Intl.DateTimeFormat(ru?"ru":"en",{dateStyle:"short",timeStyle:"short",timeZone:"UTC"}).format(ms)+" UTC";
  const number=(n:number)=>new Intl.NumberFormat(ru?"ru":"en",{maximumSignificantDigits:12}).format(n);
  const anchor=snapshot?.anchor;
  const fresh=verified&&!!anchor&&snapshot?.monitoring_enabled&&now>=anchor.observed_ms&&now<anchor.observed_ms+HOUR;
  const message=notice==="conflict"?(ru?"Условия или исходная свеча изменились. Обновите данные.":"Rules or anchor changed. Refresh before trying again."):
    notice==="limit"?(ru?"Достигнут лимит создания наблюдений. Отмена остаётся доступной.":"Watch creation limit reached. Cancellation remains available."):
    notice==="unknown"?(ru?"Результат запроса неизвестен. Обновите список перед повтором.":"Request outcome unknown. Refresh before retrying."):
    notice==="updated"?(ru?"Список обновлён по данным сервера.":"List refreshed from server."):
    notice==="unavailable"?(ru?"Не удалось получить актуальный список. Последний снимок не является текущим состоянием.":"Current list unavailable. The last snapshot is not current state."):null;
  return <section className="synapse-market-brief synapse-sentinel" data-copilot-sentinel={preset||managementOnly?"true":undefined} data-sentinel-management={managementOnly?"true":undefined} aria-labelledby={heading}>
    <header><h2 id={heading}>Sentinel</h2><span>{ru?"Наблюдение условий":"Condition monitoring"}</span></header>
    <p className="synapse-scope">{ru?"Binance.US Spot · закрытые свечи 1ч. Только исследование, без сделок и push-уведомлений.":"Binance.US Spot · closed 1h candles. Research only, no orders or push notifications."}</p>
    <div className="synapse-brief-controls">
      <label>{ru?"Актив":"Asset"}<select value={symbol} disabled={busy||!!preset} onChange={e=>{clear();setSymbol(e.target.value as SentinelSymbol);}}>
        {SENTINEL_SYMBOLS.map(s=><option key={s}>{s}</option>)}</select></label>
      <button type="button" disabled={busy||!!preset&&retired} onClick={()=>void refresh()}>{busy?(ru?"Обработка…":"Working…"):(ru?"Обновить наблюдения":"Refresh watches")}</button>
    </div>
    {message&&<p role="status">{message}</p>}
    {preset&&retired&&<p role="status">{ru?"Сессия пользователя изменилась. Закройте этот черновик и подтвердите новый.":"Account changed. Discard this draft and confirm a new one."}</p>}
    {(preset||managementOnly)&&<p className="synapse-scope">{ru?"Флаги допуска и сохранённое состояние не доказывают работоспособность фонового worker. Уведомления — только в приложении после обновления списка.":"Admission flags and stored status do not prove worker liveness. Results are in-app only after list refresh."}</p>}
    {(preset||managementOnly)&&!retired&&<SentinelInbox snapshot={snapshot} symbol={symbol} verified={verified} now={now} ru={ru}/>}
    {snapshot&&(!preset||!retired)&&<>
      <p className="synapse-scope">{ru?"Снимок сервера":"Server snapshot"}: {date(snapshot.now_ms)} · {verified?(ru?"Последняя загрузка":"Last refresh"):(ru?"Не актуализирован":"Not refreshed")}</p>
      {!snapshot.monitoring_enabled&&<p>{ru?"Новые наблюдения отключены. Существующие можно отменить.":"New monitoring is disabled. Existing watches can still be cancelled."}</p>}
      {anchor&&<dl className="synapse-brief-metrics"><div><dt>{ru?"Исходное закрытие":"Anchor close"}</dt><dd>{number(anchor.close_price)} USDT</dd></div>
        <div><dt>{ru?"Свеча":"Candle"}</dt><dd>{date(anchor.observed_ms)}</dd></div></dl>}
      {requiredAnchor&&!anchorMatches&&<p role="status">{ru?"Исходная свеча книги недоступна или устарела. Перенос наблюдения на новую свечу запрещён.":"Original hypothesis anchor unavailable or expired. Reanchoring is prohibited."}</p>}
      {!fresh&&snapshot.monitoring_enabled&&<p className="synapse-scope">{ru?"Для создания нужна актуальная подтверждённая свеча. Обновите данные.":"Creation requires a fresh verified candle. Refresh the data."}</p>}
      {!managementOnly&&<form onSubmit={create}>
        <fieldset disabled={busy||!fresh||!anchorMatches} className="synapse-sentinel-fields">
          <legend>{ru?"Новое наблюдение":"New watch"}</legend>
          <label>{ru?"Направление":"Direction"}<select value={dir} disabled={!!preset} onChange={e=>{setDir(e.target.value as Direction);setConfirmation("");setInvalidation("");}}>
            <option value="UP">{ru?"Вверх":"Up"}</option><option value="DOWN">{ru?"Вниз":"Down"}</option></select></label>
          <label>{ru?"Подтверждение":"Confirmation"} {dir==="UP"?">":"<"}<input inputMode="decimal" readOnly={!!preset} value={confirmation} maxLength={32} onChange={e=>setConfirmation(e.target.value)} required/></label>
          <label>{ru?"Отмена":"Invalidation"} {dir==="UP"?"<":">"}<input inputMode="decimal" readOnly={!!preset} value={invalidation} maxLength={32} onChange={e=>setInvalidation(e.target.value)} required/></label>
          <label>{ru?"Число часовых закрытий":"Hourly closes"}<select value={hours} disabled={!!preset} onChange={e=>setHours(e.target.value)}>{Array.from({length:24},(_,i)=>i+1).map(n=><option key={n}>{n}</option>)}</select></label>
          <p className="synapse-scope">{ru?"Условия строго по разные стороны исходной цены. Срок отсчитывается от исходной свечи.":"Levels must strictly surround the anchor price. Horizon starts at the anchor candle."}</p>
          {preset&&<p className="synapse-scope">{ru?"Разрешение на создание действительно только для текущего серверного снимка. Запрос может завершиться на сервере даже после закрытия панели. При неизвестном результате сначала обновите список; повтор автоматически не выполняется.":"Creation uses the current verified server snapshot. A submitted request may finish after closing this panel. If the outcome is unknown, refresh the list first; no automatic retry."}</p>}
          <button type="submit" disabled={!draft||busy||!!preset&&attempted}>{ru?"Создать наблюдение":"Create watch"}</button>
          {preset&&attempted&&<small>{ru?"Попытка уже отправлена. Обновите список, прежде чем подтверждать новый черновик.":"An attempt was made. Refresh the list before confirming a new draft."}</small>}
        </fieldset>
      </form>}
      <h3>{ru?"Мои наблюдения":"My watches"}</h3>
      {!snapshot.watches.length&&<p>{ru?"Нет наблюдений в полученном списке.":"No watches in the returned list."}</p>}
      <ul className="synapse-sentinel-list">{snapshot.watches.map(w=>{
        const state=monitoringState(w,snapshot.monitoring_enabled,now);
        return <li key={w.id}><div className="synapse-model-head"><strong>{w.symbol} · {w.direction==="UP"?(ru?"Вверх":"Up"):(ru?"Вниз":"Down")}</strong><span>{labels[state][ru?0:1]}</span></div>
          <p>{ru?"Подтверждение":"Confirm"} {w.direction==="UP"?">":"<"} {number(w.confirmation)} · {ru?"Отмена":"Invalidate"} {w.direction==="UP"?"<":">"} {number(w.invalidation)}</p>
          <p className="synapse-scope">{ru?"Последнее закрытие":"Last close"}: {number(w.last_close)} · {date(w.last_observed_ms)}</p>
          <p className="synapse-scope">{ru?"Окончание":"Ends"}: {date(w.expires_ms)}</p>
          <details><summary>{ru?"Доказательство":"Evidence"}</summary><code>{w.last_evidence_id}</code></details>
          {w.state==="WATCHING"&&(!(preset||managementOnly)||verified)&&(cancelId===w.id?<div className="synapse-brief-controls">
            <button type="button" disabled={busy} onClick={()=>void mutate("sentinel_cancel",{watch_id:w.id})}>{ru?"Подтвердить отмену":"Confirm cancellation"}</button>
            <button type="button" disabled={busy} onClick={()=>setCancelId(null)}>{ru?"Назад":"Back"}</button>
          </div>:<button type="button" disabled={busy} onClick={()=>setCancelId(w.id)}>{ru?"Отменить наблюдение":"Cancel watch"}</button>)}
        </li>;
      })}</ul>
    </>}
  </section>;
}
