/**
 * Owner-scoped HELIX runtime pulse.
 * Reads the existing Charts live endpoints; does not send commands, assume a
 * RUNNING record is an exchange fill, or assert that a globally enabled host
 * authorizes any individual exchange account to trade.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { Activity, RefreshCw, ShieldCheck } from "lucide-react";
import { vetoChartsSupabase } from "@/lib/veto-charts-identity";
import { summarizeHelixReadiness } from "@/domain/veto-helix-readiness-diagnostics";
import "./veto-helix-runtime-pulse.css";

type Account = {id:string;venue:string;mode:string;status:string};
type BotRun = {id:string;strategy:string;market:string;state:string;accountId:string};
type LedgerEvent = {id:string;strategy:string;instrument:string;state:string;side:string;action:string;filled:string;orderId:string|null};
type Reply = {ok?:boolean; accounts?:Account[]; runs?:BotRun[]; executions?:unknown[];
  hostDispatch?:{spot?:boolean;futures?:boolean}};
type PulseData = {accounts:Account[];runs:BotRun[];hostDispatch:Reply["hostDispatch"];
  checkedAt:number; botAvailable:boolean;ledgerAvailable:boolean;recent:LedgerEvent[];ledgerCount:number};
type Phase = "loading" | "ready" | "error" | "signed-out";

const client = vetoChartsSupabase();

export function VetoHelixRuntimePulse({ru}:{ru:boolean}) {
  const [phase,setPhase] = useState<Phase>("loading");
  const [data,setData] = useState<PulseData|null>(null);
  const [refresh,setRefresh] = useState(0);
  const fetchLock=useRef<AbortController|null>(null);
  const load=useCallback(async(signal:AbortSignal) => {
    if(!client){setPhase("error");return;}
    let token:string|null=null;
    try { token=(await client.auth.getSession()).data.session?.access_token??null; }
    catch { if(!signal.aborted){setData(null);setPhase("error");}return; }
    if(signal.aborted)return;
    if(!token){setData(null);setPhase("signed-out");return;}
    const request=async(path:string):Promise<Reply>=>{
      const result=await fetch("/api/charts-live"+path,{
        headers:{Authorization:"Bearer "+token},
        credentials:"same-origin",cache:"no-store",signal,
      });
      if(!result.ok)throw Error("RUNTIME_UNAVAILABLE");
      const content:Reply=await result.json();
      if(content.ok!==true)throw Error("RUNTIME_UNAVAILABLE");
      return content;
    };
    try{
      // No coercion of failures to "zero connected accounts".
      const accounts=await request("");
      if(!Array.isArray(accounts.accounts))throw Error("ACCOUNTS_UNAVAILABLE");
      const confirmedAccounts=accounts.accounts.filter((a):a is Account=>
        !!a&&typeof a==="object"&&typeof a.id==="string"&&
        typeof a.venue==="string"&&typeof a.mode==="string"&&typeof a.status==="string");
      let botAvailable=false;
      let botRuns:BotRun[]=[];
      let hostDispatch:Reply["hostDispatch"]=undefined;
      let ledgerAvailable=false;
      let recent:LedgerEvent[]=[];
      let ledgerCount=0;
      const checks=await Promise.allSettled([
        request("?view=bots"),request("?view=futures-ledger"),
      ]);
      if(signal.aborted)return;
      const botResult=checks[0];
      if(botResult?.status==="fulfilled"&&Array.isArray(botResult.value.runs)){
        botRuns=botResult.value.runs.filter((r):r is BotRun=>
          !!r&&typeof r==="object"&&typeof r.strategy==="string"&&
          typeof r.state==="string"&&typeof r.market==="string"&&
          typeof r.accountId==="string"&&typeof r.id==="string");
        const host=botResult.value.hostDispatch;
        hostDispatch=host&&typeof host.spot==="boolean"&&
          typeof host.futures==="boolean"?host:undefined;
        botAvailable=true;
      }
      const ledgerResult=checks[1];
      if(ledgerResult?.status==="fulfilled"&&Array.isArray(ledgerResult.value.executions)){
        ledgerAvailable=true;
        const entries=ledgerResult.value.executions.filter((row):row is LedgerEvent=>{
          if(!row||typeof row!=="object")return false;
          const event=row as Record<string,unknown>;
          return event["strategy"]==="HELIX"&&typeof event["id"]==="string"&&
            typeof event["instrument"]==="string"&&typeof event["action"]==="string"&&
            typeof event["side"]==="string"&&typeof event["state"]==="string"&&
            typeof event["filled"]==="string"&&
            (event["orderId"]===null||typeof event["orderId"]==="string");
        });
        ledgerCount=entries.length;
        recent=entries.slice(0,3);
      }
      if(signal.aborted)return;
      setData({accounts:confirmedAccounts,runs:botRuns,hostDispatch,
        botAvailable,ledgerAvailable,ledgerCount,recent,checkedAt:Date.now()});
      setPhase("ready");
    }catch{if(!signal.aborted){setData(null);setPhase("error");}}
  },[]);
  useEffect(()=>{
    fetchLock.current?.abort();
    const controller=new AbortController();
    fetchLock.current=controller;
    setPhase("loading");setData(null);
    void load(controller.signal);
    return ()=>controller.abort();
  },[load,refresh]);
  useEffect(()=>{
    if(!client)return;
    const {data:{subscription}}=client.auth.onAuthStateChange((event)=>{
      // Ignore token refreshes within this short read-only status request.
      // New authenticated users or a sign-out trigger a fresh owner-scoped read.
      if(event==="SIGNED_IN"||event==="SIGNED_OUT"||event==="USER_UPDATED")
        setRefresh(v=>v+1);
    });
    return ()=>subscription.unsubscribe();
  },[]);
  const totalMainnet=data?.accounts.filter(a=>a.mode==="live"&&a.status!=="REVOKED").length??0;
  const helixRuns=data?.runs.filter(r=>r.strategy==="HELIX")??[];
  const diagnostics=data?summarizeHelixReadiness(data.accounts,data.runs,data.hostDispatch,data.botAvailable):[];
  const host=data?.botAvailable && data.hostDispatch
    ? (data.hostDispatch.spot&&data.hostDispatch.futures ? "SPOT + FUTURES" :
       data.hostDispatch?.spot ? "SPOT" :
       data.hostDispatch?.futures ? "FUTURES" : "INACTIVE") : "UNVERIFIED";
  const time=data?.checkedAt
    ? new Date(data.checkedAt).toLocaleString(ru?"ru-RU":"en-GB",{
      year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",second:"2-digit",timeZone:"UTC"})+" UTC" : null;
  const recordedStates=data?.botAvailable ? Array.from(new Set(helixRuns.map(run=>run.state))).map(state=>({state,count:helixRuns.filter(run=>run.state===state).length})) : [];
  return <section className="vhp-pulse" aria-labelledby="vhp-pulse-title" data-helix-runtime-pulse aria-busy={phase==="loading"}>
    <header>
      <div><span className="vhp-pulse-kicker"><Activity size={13} aria-hidden="true"/> HELIX / LIVE OPERATIONS</span>
        <h3 id="vhp-pulse-title">{ru?"Операционный статус":"Operational status"}</h3>
      </div>
      <button type="button" disabled={phase==="loading"} onClick={()=>setRefresh(v=>v+1)}>
        <RefreshCw size={14} aria-hidden="true"/>{ru?"Обновить":"Refresh"}
      </button>
    </header>
    {phase==="loading"&&<p role="status">{ru?"Проверяем подключения и состояние HELIX…":"Checking exchange connections and HELIX status…"}</p>}
    {phase==="signed-out"&&<p role="status">{ru?"Сессия завершена. Войдите заново в кабинет.":"Your session ended. Sign in again from Account."}</p>}
    {phase==="error"&&<p role="alert">{ru?"Не удалось подтвердить текущие данные. Состояние торговли не определено.":"Current runtime state is unavailable. No trading status is inferred."}</p>}
    {phase==="ready"&&data&&<>
      <div className="vh-master-runtime-source" data-helix-read-time>
        <span>{ru?"Последнее получение ответа":"Last response received"} · <time dateTime={new Date(data.checkedAt).toISOString()}>{time}</time></span>
        <small>{ru?"Время получения в браузере, не время биржевой синхронизации или рыночного наблюдения.":"Browser receipt time, not exchange sync or market observation time."}</small>
      </div>
      {totalMainnet===0 && <div className="vhp-pulse-start">
        <div>
          <strong>{ru?"Подключите торговый счёт":"Connect a trading account"}</strong>
          <p>{ru
            ? "В текущей выборке нет активных записей Mainnet. Проверьте подключение биржи и доступные торговые рынки."
            : "No active Mainnet accounts were returned for this session. Review your exchange connection and available trading markets."}</p>
        </div>
        <a href="/helix-private?view=exchanges&mode=live">{ru?"Открыть биржи":"Open Exchange Hub"}</a>
      </div>}
      <div className="vhp-pulse-grid">
        <div><small>{ru?"Счета Mainnet":"Mainnet accounts"}</small>
          <strong>{totalMainnet}</strong>
          <span>{ru?"Не подтверждает право торговли":"Not proof of trade permission"}</span>
        </div>
        <div><small>{ru?"HELIX · запуски":"HELIX · strategy runs"}</small>
          <strong>{data.botAvailable?String(helixRuns.length):"—"}</strong>
          <span>{data.botAvailable
            ? (helixRuns.length?helixRuns.map(r=>r.state).slice(0,3).join(" / "):(ru?"Запусков нет":"No runs recorded"))
            : (ru?"Состояние недоступно":"Status unavailable")}</span>
        </div>
        <div><small>{ru?"Маршруты хоста":"Host dispatch routes"}</small>
          <strong className="vhp-pulse-text">{host}</strong>
          <span>{ru?"Допуск счёта проверяется отдельно":"Per-account permission checked separately"}</span>
        </div>
      </div>
      <div className="vh-master-runtime-states" aria-label={ru?"Зарегистрированные состояния HELIX":"Recorded HELIX run states"}>
        <strong>{ru?"Состояния конфигураций":"Recorded run states"}</strong>
        {!data.botAvailable ? <span>{ru?"Недоступно":"Unavailable"}</span> : recordedStates.length===0 ? <span>{ru?"Запусков не найдено":"No runs returned"}</span> :
          <ul>{recordedStates.map(({state,count})=><li key={state}><code>{state}</code><span>{count}</span></li>)}</ul>}
        <p>{ru?"ARMED не означает RUNNING. Запись RUNNING не подтверждает исполнение ордера. Остановка бота не закрывает позицию.":"ARMED is not RUNNING. A RUNNING record does not confirm an order fill. Stopping a bot does not close a position."}</p>
      </div>
      <details className="vhp-pulse-collapse">
        <summary>{ru?"Подробности по счетам":"Account diagnostics"}
          <span>{diagnostics.length} · {ru?"Смотреть":"Explore"}</span>
        </summary>
      <section className="vhp-pulse-readiness" aria-label={ru?"Проверка HELIX по счетам":"HELIX account diagnostics"}>
        <div className="vhp-pulse-ledger-head">
          <strong>{ru?"Диагностика по торговым счетам":"Per-account execution diagnostics"}</strong>
          <small>{ru?"Только серверные записи · не торговый допуск":"Server-reported records · not trade authorization"}</small>
        </div>
        {diagnostics.length===0
          ? <p>{ru?"Подключения Mainnet не обнаружены в полученной выборке. Откройте Exchange Hub."
            :"No Mainnet accounts were returned in this listing. Check Exchange Hub."}</p>
          : diagnostics.slice(0,8).map(account=><div key={account.id} className="vhp-pulse-readiness-row">
            <div><strong>{account.venue.toUpperCase()} <small>{account.market?.toUpperCase()??"—"}</small></strong>
              <span>{ru?"Подключение":"Connection"}: {account.accountStatus==="LIVE_APPROVED"?(ru?"Зарегистрировано":"Registered"):
                account.accountStatus==="LIVE_PENDING"?(ru?"Ожидает проверки":"Pending verification"):
                account.accountStatus==="REVOKED"?(ru?"Отозвано":"Revoked"):
                account.accountStatus} · HELIX: {account.runState??"—"}</span></div>
            <div className="vhp-pulse-readiness-status">
              <strong>{account.state==="REVOKED"?(ru?"Отозван":"Revoked"):
                account.state==="EMERGENCY"?(ru?"Аварийная остановка":"Emergency stop"):
                account.state==="UNVERIFIED"?(ru?"Нет ответа бота":"Bot state unknown"):
                account.state==="RESEARCH_ONLY"?(ru?"Исследовательский режим":"Research pathway"):
                account.state==="NO_HELIX_RUN"?(ru?"Запуск не настроен":"No HELIX run"):
                (ru?"Нужны проверки допуска":"Further checks required")}</strong>
              <span>{ru?"Исполняющий хост":"Dispatch host"}: {account.hostState}</span>
            </div>
          </div>)}
        {diagnostics.length>8&&<p>{ru
          ? "Показаны первые 8 записей; остальные подключения доступны в Exchange Hub."
          : "Showing first 8 records. See Exchange Hub for other connections."}</p>}
        <p>{ru
          ? "Ни один из этих статусов не является разрешением торговать: проверка ключа, разрешение стратегии, Risk Firewall, доступ и согласие выполняются отдельно."
          : "None of these statuses grants an order. Key permission, strategy release, Risk Firewall, membership and explicit consent are checked separately."}</p>
      </section>
      </details>
      <section className="vhp-pulse-ledger" aria-label={ru?"Последние исполнения HELIX":"Recent HELIX futures order records"}>
        <div className="vhp-pulse-ledger-head">
          <strong>{ru?"Последняя активность HELIX · Futures":"Recent HELIX futures activity"}</strong>
          <small>{data.ledgerAvailable
            ? (ru?"Записей в журнале: ":"Ledger rows: ")+data.ledgerCount
            : (ru?"Журнал недоступен":"Ledger unavailable")}</small>
        </div>
        {data.ledgerAvailable&&data.recent.length===0&&
          <p>{ru?"Подтверждённых записей HELIX Futures пока нет.":"No HELIX futures ledger entries returned."}</p>}
        {data.recent.map(entry=><div className="vhp-pulse-ledger-row" key={entry.id}>
          <span>{entry.instrument} · {entry.action} {entry.side}</span>
          <strong>{entry.state.replaceAll("_"," ")}</strong>
          <small>{ru?"Исполненный объём":"Reported filled quantity"}: {entry.filled}</small>
        </div>)}
        <p>{ru
          ? "Записи журнала не доказывают чистую доходность. Spot-ордеры отображаются отдельно в Exchange Hub."
          : "Ledger records do not prove net trading performance. Spot orders are shown separately in Exchange Hub."}</p>
      </section>
      <div className="vhp-pulse-foot"><ShieldCheck size={14} aria-hidden="true"/>
        <span>{ru?"Источник: сервер Charts":"Source: Charts server"} ·
          {ru?"Статус конфигурации не означает исполненную сделку.":"A configured run is not an executed order."}</span>
      </div>
    </>}
  </section>;
}
