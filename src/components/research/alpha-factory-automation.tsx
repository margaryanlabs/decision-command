import { useEffect, useState } from "react";
import { ArrowUpRight, Clock3, Database, RadioTower, ShieldAlert, ShieldCheck } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import "./alpha-factory-automation.css";

const RUNS_URL="https://api.github.com/repos/margaryanlabs/decision-command/actions/workflows/alpha-factory-research.yml/runs?per_page=8";
const WORKFLOW_URL="https://github.com/margaryanlabs/decision-command/actions/workflows/alpha-factory-research.yml";

type RemoteRun={
  id:number;created_at:string;status:string;conclusion:string|null;
  event:string;html_url:string;head_sha:string;
};
type State={state:"CHECKING"|"VISIBLE"|"UNAVAILABLE";runs:RemoteRun[];reason:string|null};
const valid=(value:unknown):value is Record<string,unknown>=>!!value&&typeof value==="object"&&!Array.isArray(value);
export function parseAlphaFactoryRuns(value:unknown):RemoteRun[]{
  if(!valid(value)||!Array.isArray(value["workflow_runs"]))throw Error("INVALID_WORKFLOW_RESPONSE");
  return value["workflow_runs"].flatMap((r:unknown):RemoteRun[]=>{
    if(!valid(r)||!Number.isSafeInteger(r["id"])||typeof r["created_at"]!=="string"||
      !Number.isFinite(Date.parse(r["created_at"]))||typeof r["status"]!=="string"||
      (r["conclusion"]!==null&&typeof r["conclusion"]!=="string")||
      typeof r["event"]!=="string"||typeof r["html_url"]!=="string"||
      typeof r["head_sha"]!=="string"||
      !/^https:\/\/github\.com\/margaryanlabs\/decision-command\/actions\/runs\/\d+$/.test(r["html_url"]))return [];
    return [{id:r["id"] as number,created_at:r["created_at"] as string,
      status:r["status"] as string,conclusion:r["conclusion"] as string|null,
      event:r["event"] as string,html_url:r["html_url"] as string,head_sha:r["head_sha"] as string}];
  });
}
export function AlphaFactoryAutomation({compact=false}:{compact?:boolean}){
  const {locale}=useI18n();const ru=locale==="ru";
  const [value,setValue]=useState<State>({state:"CHECKING",runs:[],reason:null});
  useEffect(()=>{
    let mounted=true;
    let current:AbortController|null=null;
    const refresh=async()=>{
      current?.abort();
      const controller=new AbortController();
      current=controller;
      try{
        const response=await fetch(RUNS_URL,{signal:controller.signal,headers:{"Accept":"application/vnd.github+json"}});
        if(!response.ok)throw Error("PUBLIC_ACTIONS_API_"+response.status);
        const runs=parseAlphaFactoryRuns(await response.json());
        if(mounted)setValue({state:"VISIBLE",runs,reason:null});
      }catch(e){
        if(mounted&&!controller.signal.aborted)setValue({
          state:"UNAVAILABLE",runs:[],reason:e instanceof Error?e.message:"RUN_HISTORY_UNAVAILABLE",
        });
      }
    };
    void refresh();
    const interval=window.setInterval(()=>void refresh(),120_000);
    return ()=>{mounted=false;current?.abort();window.clearInterval(interval);};
  },[]);
  const successes=value.runs.filter(x=>x.status==="completed"&&x.conclusion==="success").length;
  const startupFailed=value.runs.filter(x=>x.conclusion==="startup_failure").length;
  const latest=value.runs[0];
  return <section className={"af02-watch"+(compact?" is-compact":"")} aria-label={ru?"История автоматических исследований Alpha Factory":"Alpha Factory automated research runs"}>
    <div className="af02-watch__head">
      <div>
        <div className="af02-watch__tag"><RadioTower size={15}/> AF-02 / RESEARCH AUTOMATION</div>
        <h2>{ru?"Фабрика не должна работать вслепую.":"Automation must leave evidence."}</h2>
        <p>{ru
          ?"Запланирован автономный запуск каждые 6 часов. История отображается только по фактическим запускам GitHub Actions; настройка расписания не означает, что сервер уже выполнил исследования."
          :"A six-hourly research job is configured. This timeline shows only actual GitHub Actions runs; scheduling does not prove that any research worker actually executed."}</p>
      </div>
      <a href={WORKFLOW_URL} target="_blank" rel="noopener noreferrer" className="af02-watch__action">
        {ru?"Открыть журнал GitHub":"Open GitHub run history"}<ArrowUpRight size={15}/>
      </a>
    </div>
    <div className="af02-watch__summary">
      <div><span>{ru?"РАСПИСАНИЕ":"SCHEDULE"}</span><strong>03:17 · 09:17 · 15:17 · 21:17</strong><small>UTC / GitHub best-effort</small></div>
      <div><span>{ru?"УСПЕШНО ЗАВЕРШЁННЫЕ ЗАПУСКИ":"COMPLETED JOBS"}</span><strong>{value.state==="VISIBLE"?String(successes):"—"}</strong><small>{ru?"В загруженной истории, не научная валидация":"In recent history; not scientific proof"}</small></div>
      <div><span>{ru?"НЕ СТАРТОВАЛ РАННЕР":"RUNNER STARTUP FAILURE"}</span><strong>{value.state==="VISIBLE"?String(startupFailed):"—"}</strong><small>{ru?"Проблема платформы, а не проигрыш стратегии":"Platform startup, not trading outcome"}</small></div>
      <div><span>{ru?"ТОРГОВЫЕ ПРАВА":"TRADING AUTHORITY"}</span><strong>DISABLED</strong><small>{ru?"Read-only · artifacts only":"Read-only · artifacts only"}</small></div>
    </div>
    {value.state==="CHECKING"?
      <div className="af02-watch__empty" role="status"><Clock3 size={19}/>{ru?"Получаем историю реальных запусков…":"Checking real workflow runs…"}</div>:
      value.state==="UNAVAILABLE"?
        <div className="af02-watch__empty" role="status"><ShieldAlert size={19}/>{ru?"Публичная история запусков недоступна. Автоматизация не считается подтверждённой.":"Public run history unavailable; automation is NOT verified as operational."}<small>{value.reason}</small></div>:
        value.runs.length===0?
          <div className="af02-watch__empty" role="status"><Database size={19}/>{ru?"Пока нет подтверждённых запусков.":"No observed worker runs yet."}</div>:
          <div className="af02-watch__timeline" aria-label={ru?"Наблюдаемые исполнения исследовательского workflow":"Observed scheduled workflow executions"}>
            {value.runs.map(run=>{
              const status=run.status!=="completed"?"IN PROGRESS":run.conclusion==="success"?"COMPLETED":run.conclusion==="startup_failure"?"RUNNER BLOCKED":(run.conclusion??"UNKNOWN").toUpperCase();
              const kind=run.status!=="completed"?"progress":run.conclusion==="success"?"success":"blocked";
              return <a key={run.id} href={run.html_url} target="_blank" rel="noopener noreferrer" className="af02-watch__run" data-kind={kind}>
                <span className="af02-watch__run-dot"/>
                <strong>{status}</strong>
                <small>{new Date(run.created_at).toLocaleString(ru?"ru-RU":"en-US",{timeZone:"UTC",month:"short",day:"2-digit",hour:"2-digit",minute:"2-digit"})} UTC</small>
                <span>{run.event.toUpperCase()}</span>
                <ArrowUpRight size={13}/>
              </a>;
            })}
          </div>}
    <footer className="af02-watch__foot">
      <ShieldCheck size={16}/>
      <span>{ru
        ?"Только публичные свечи и отчёты JSON/Markdown в артефактах GitHub. Никаких сделок, ключей, автопубликации выгодных результатов или подключения к Paper Trading."
        :"Only public market bars and downloadable JSON/Markdown GitHub artifacts. No trades, keys, cherry-picked auto-publishing, or Paper Trading connection."}</span>
      {latest&&<small>{ru?"Последняя попытка":"Latest attempt"}: {latest.status==="completed"?(latest.conclusion??"UNKNOWN").toUpperCase():latest.status.toUpperCase()}</small>}
    </footer>
  </section>;
}
