/**
 * Owner-scoped protective-only control when HELIX membership cannot be
 * established. A paid term is required to start live trading, not to stop an
 * existing run. Does not allow configuration, start or live order dispatch.
 * Existing /api/charts-live remains the sole authoritative server control.
 */
import { useCallback, useEffect, useState } from "react";
import { ShieldAlert, RefreshCw } from "lucide-react";
import "./veto-helix-protective-access.css";

type Owner = { owner: string; token: string };
type Run = {id:string;accountId:string;market:"spot"|"futures";strategy:"HELIX";state:string};
type Payload = {ok?:boolean;code?:string;runs?:unknown[]};
type Phase = "loading"|"ready"|"error";
const relevantStates = ["RUNNING","ARMED","PAUSED"] as const;

function validRun(row:unknown):row is Run {
  if(!row||typeof row!=="object"||Array.isArray(row))return false;
  const data=row as Record<string,unknown>;
  return typeof data["id"]==="string"&&typeof data["accountId"]==="string"&&
    data["strategy"]==="HELIX"&&
    (data["market"]==="spot"||data["market"]==="futures")&&
    typeof data["state"]==="string";
}
export function VetoHelixProtectiveAccess({ru,identity}:{ru:boolean;identity:Owner}) {
  const [phase,setPhase]=useState<Phase>("loading");
  const [runs,setRuns]=useState<Run[]>([]);
  const [revision,setRevision]=useState(0);
  const [busyId,setBusyId]=useState<string|null>(null);
  const [notice,setNotice]=useState("");
  const reload=useCallback(async(signal:AbortSignal)=>{
    setPhase("loading");setRuns([]);setNotice("");
    try{
      const response=await fetch("/api/charts-live?view=bots",{
        headers:{Authorization:"Bearer "+identity.token},
        credentials:"same-origin",cache:"no-store",signal,
      });
      const payload:Payload=await response.json();
      if(!response.ok||payload.ok!==true||!Array.isArray(payload.runs))throw Error("READ_FAILED");
      if(signal.aborted)return;
      setRuns(payload.runs.filter(validRun).filter(run=>relevantStates.some(x=>x===run.state)));
      setPhase("ready");
    }catch{
      if(!signal.aborted)setPhase("error");
    }
  },[identity.token]);
  useEffect(()=>{
    const pending=new AbortController();
    void reload(pending.signal);
    return ()=>pending.abort();
  },[reload,revision,identity.owner]);
  const emergency=async(run:Run)=>{
    if(busyId)return;
    setBusyId(run.id);setNotice("");
    try{
      const response=await fetch("/api/charts-live",{
        method:"POST",credentials:"same-origin",cache:"no-store",
        headers:{Authorization:"Bearer "+identity.token,"Content-Type":"application/json"},
        body:JSON.stringify({action:"bot-emergency",accountId:run.accountId,market:run.market,revision:0}),
      });
      const result:{ok?:boolean;code?:string}=await response.json();
      if(!response.ok||result.ok!==true)throw Error(result.code??"UNCONFIRMED");
      setNotice(ru?"Аварийная команда принята сервером. Проверьте биржевые ордера и позиции."
        :"Emergency command accepted by the server. Check outstanding exchange orders and positions.");
      setRevision(v=>v+1);
    }catch{
      setNotice(ru?"Остановка не подтверждена. Проверьте журнал и подключение в Exchange Hub."
        :"Stop not confirmed. Check order records and the connection in Exchange Hub.");
    }finally{setBusyId(null);}
  };
  return <section className="vhp-protect" aria-label={ru?"Защитное управление HELIX":"HELIX protective access"}>
    <div className="vhp-protect-head">
      <div><span>HELIX / SAFETY CONTROLS</span>
        <strong>{ru?"Защита ранее настроенных запусков":"Protect previously configured runs"}</strong>
      </div>
      <button type="button" disabled={phase==="loading"||!!busyId} onClick={()=>setRevision(v=>v+1)}>
        <RefreshCw size={14} aria-hidden="true"/>{ru?"Обновить":"Refresh"}
      </button>
    </div>
    <p>{ru
      ? "Защитная остановка доступна отдельно от подписки. Она блокирует новые отправки, но не подтверждает закрытие существующих позиций. Проверяйте биржу."
      : "Protective stop is separate from membership. It blocks new submissions but does not confirm that existing exchange positions are closed. Verify at the venue."}</p>
    {phase==="loading"&&<small role="status">{ru?"Проверяем ваши HELIX-запуски…":"Checking your HELIX runs…"}</small>}
    {phase==="error"&&<small role="alert">{ru?"Состояние запусков не получено. Используйте Exchange Hub."
      :"Run state unavailable. Use Exchange Hub."}</small>}
    {phase==="ready"&&runs.length===0&&<small>{ru?"Активных или приостановленных запусков в журнале не найдено."
      :"No armed, running or paused HELIX runs were reported."}</small>}
    {phase==="ready"&&runs.map(run=><div className="vhp-protect-run" key={run.id}>
      <span>HELIX · {run.market.toUpperCase()} · {run.state}</span>
      <button type="button" disabled={!!busyId} onClick={()=>void emergency(run)}>
        <ShieldAlert size={15} aria-hidden="true"/>
        {busyId===run.id?(ru?"Отправляем…":"Sending…"):(ru?"Аварийная остановка":"Emergency stop")}
      </button>
    </div>)}
    {notice&&<p role="status">{notice}</p>}
    <a href="/account?view=exchange">{ru?"Управление подключениями и ключами":"Manage exchange connections & keys"}</a>
  </section>;
}
