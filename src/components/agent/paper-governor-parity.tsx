import {useEffect,useState} from "react";
import {Activity,RefreshCw,ShieldAlert} from "lucide-react";
import {supabase} from "@/lib/supabase";

type ParityStatus={
  status:string;run_id:string;engine_version:string;
  parity_executable:false;real_money_authority:false;
  latest_governed_at:string|null;latest_governed_state:string|null;
  latest_governed_direction:string|null;latest_governed_reason:string|null;
  governed_fresh:boolean;
};
const format=(d:string|null)=>d&&Number.isFinite(Date.parse(d))
  ?new Date(d).toLocaleString():"—";
export function PaperGovernorParity({runId,ru}:{runId:string|null;ru:boolean}){
 const [data,setData]=useState<ParityStatus|null>(null);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [revision,setRevision]=useState(0);
 useEffect(()=>{
   let live=true;
   setData(null);setError("");
   if(!runId||!supabase)return;
   setBusy(true);
   void Promise.resolve(supabase.rpc("veto_paper_lab_governance_status",{p_run_id:runId}))
     .then(({data:result,error:e})=>{
       if(!live)return;
       if(e)throw e;
       if(!result||typeof result!=="object"||
         (result as ParityStatus).run_id!==runId)throw Error("BAD_PARITY_EVIDENCE");
       const value=result as ParityStatus;
       // The server must *never* promote shadow evidence into authority.
       if(value.parity_executable!==false||value.real_money_authority!==false)
         throw Error("UNSAFE_PARITY_AUTHORITY");
       setData(value);
     })
     .catch((e:unknown)=>{if(live)setError(e instanceof Error?e.message:"UNAVAILABLE");})
     .finally(()=>{if(live)setBusy(false);});
   return ()=>{live=false;};
 },[runId,revision]);
 const stale=!data?.governed_fresh;
 const evidence=data?.latest_governed_state??"NO GOVERNED DECISION";
 return <section aria-label="VETO governed paper parity" id="paper-governor-parity"
   className="rounded-[23px] border border-[var(--paper-border)] bg-[var(--paper-panel)] p-5 sm:p-6">
   <div className="flex flex-wrap items-start justify-between gap-3">
    <div>
      <p className="flex items-center gap-2 text-[10px] font-bold tracking-[.16em] text-[color:var(--paper-secondary)]"><Activity size={15}/> VETO / GOVERNED EXECUTION PARITY</p>
      <h3 className="mt-2 text-lg font-semibold text-[color:var(--paper-ink)]">{ru?"Сравнение с основным торговым интеллектом":"Main trading intelligence comparison"}</h3>
    </div>
    <button type="button" disabled={busy||!runId} onClick={()=>setRevision(v=>v+1)}
      className="flex min-h-10 items-center gap-2 rounded-lg border border-[var(--paper-border)] px-3 text-xs text-[color:var(--paper-ink)] disabled:opacity-40">
      <RefreshCw size={14}/>{ru?"Проверить":"Refresh"}
    </button>
   </div>
   <div className="mt-4 rounded-xl border border-amber-300/20 bg-amber-300/[.04] p-3 text-xs leading-6 text-[color:var(--paper-warning)]" role="status">
    <span className="flex items-center gap-2 font-semibold"><ShieldAlert size={16}/>
     {ru?"ПОКА НЕ ОДИН И ТОТ ЖЕ ДВИЖОК":"NOT YET THE SAME EXECUTION ENGINE"}</span>
    {ru?"Paper Agent пока использует независимые исследовательские сигналы. Мы проверяем состояние VETO Governance без выдачи разрешения на реальные сделки. Новая поддержка SHORT не означает готовность к торговле настоящим капиталом.":
      "Paper Agent still uses independent research signals. This read-only check shows main VETO governance health; it does not grant live trading authority or certify paper/live decision parity."}
   </div>
   <div className="mt-4 grid gap-3 sm:grid-cols-3">
    {[
      [ru?"Основной governor":"Main governor",busy?"CHECKING":error?"UNAVAILABLE":evidence],
      [ru?"Последняя оценка":"Last governed cycle",format(data?.latest_governed_at??null)],
      [ru?"Источник":"Paper execution source",data?.engine_version??"—"],
    ].map(([k,v])=><div key={k} className="rounded-xl border border-[var(--paper-border)] bg-[var(--paper-inset)] p-3">
      <span className="text-[10px] text-[color:var(--paper-secondary)]">{k}</span>
      <b className="mt-2 block break-words font-mono text-xs text-[color:var(--paper-ink)]">{v}</b>
    </div>)}
   </div>
   <p className="mt-3 text-[11px] leading-5 text-[color:var(--paper-secondary)]">
    {stale?(ru?"Нет подтверждённого свежего решения VETO. Реального паритета пока нет.":"No current governed READY decision. Execution parity is not established."):
     (ru?"Есть свежий результат основного governor, но этот Paper Lab всё ещё отдельный исполнитель.":"Recent governor evidence exists, but this Paper Lab still uses a separate decision engine.")}
    {data?.latest_governed_reason?" · "+data.latest_governed_reason.replaceAll("_"," "):""}
   </p>
 </section>;
}
