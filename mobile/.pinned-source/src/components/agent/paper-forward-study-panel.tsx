import {useCallback,useEffect,useRef,useState} from "react";
import {Activity,CalendarClock,ClipboardCheck,FlaskConical,LockKeyhole,RefreshCw,ShieldAlert} from "lucide-react";
import {supabase} from "@/lib/supabase";
import {Bar,BarChart,CartesianGrid,Legend,ResponsiveContainer,Tooltip,XAxis,YAxis} from "recharts";
import {parsePaperForwardStatus,forwardMilestones,type PaperForwardProjection,type PaperForwardStatus} from "@/domain/paper-forward-observation";

const fmt=(at:string|undefined)=>at?new Date(at).toLocaleString("en-GB",{day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit",timeZone:"UTC"})+" UTC":"—";
const sum=(n:number|undefined)=>n===undefined?"—":new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",maximumFractionDigits:2}).format(n);

/**
 * An opt-in, server-timestamped research observation window.
 * No browser timestamps are trusted for lock creation; no orders or agent
 * state mutation. A study does NOT certify strategy efficacy.
 */
export function PaperForwardStudyPanel({runId,ru}:{runId:string;ru:boolean}){
 const [data,setData]=useState<PaperForwardProjection|null>(null);
 const [loading,setLoading]=useState(true);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const epoch=useRef(0);
 const fetchStudy=useCallback(async(showSpinner=false)=>{
  if(!supabase){setError("SUPABASE_UNAVAILABLE");setLoading(false);return;}
  const request=++epoch.current;
  if(showSpinner)setLoading(true);
  try{
   const {data:{user},error:authError}=await supabase.auth.getUser();
   if(authError||!user?.id)throw Error("SIGN_IN_REQUIRED");
   const {data:payload,error:rpcError}=await supabase.rpc("veto_paper_forward_status",{p_run_id:runId});
   if(rpcError)throw rpcError;
   const value=parsePaperForwardStatus(payload,runId);
   if(!value)throw Error("INVALID_OWNER_SCOPED_STUDY_RESPONSE");
   if(request!==epoch.current)return;
   setData(value);setError("");
  }catch(err){
   if(request===epoch.current){
    setData(null);
    setError((err instanceof Error?err.message:"UNKNOWN").slice(0,160));
   }
  }finally{if(request===epoch.current)setLoading(false);}
 },[runId]);
 useEffect(()=>{
  setData(null);setLoading(true);setError("");
  void fetchStudy(true);
  const timer=window.setInterval(()=>{if(document.visibilityState==="visible")void fetchStudy();},60000);
  return ()=>{epoch.current++;window.clearInterval(timer);};
 },[fetchStudy]);

 async function lock(){
  if(!supabase||busy||loading||data?.status!=="NOT_REGISTERED")return;
  if(!window.confirm(ru?
   "Зафиксировать неизменяемый серверный протокол на 14 дней для этого Paper-агента? Будут засчитываться только НОВЫЕ наблюдения со следующей UTC-минуты. Существующий бот не остановится. Это не доказательство прибыли.":
   "Lock a 14-day server-timestamped PAPER observation charter? Only NEW observations from the next UTC minute count. Your agent continues unchanged. This is NOT proof of future profitability."))return;
  setBusy(true);setError("");
  try{
   const {data:{user},error:authError}=await supabase.auth.getUser();
   if(authError||!user?.id)throw Error("SIGN_IN_REQUIRED");
   const {data:result,error:e}=await supabase.rpc("veto_paper_forward_lock",{p_run_id:runId});
   if(e)throw e;
   if(!result||typeof result!=="object"||
     !["LOCKED","EXISTING"].includes(String((result as {status?:unknown}).status))||
     (result as {run_id?:unknown}).run_id!==runId)throw Error("SERVER_DID_NOT_CONFIRM_LOCK");
   await fetchStudy(true);
  }catch(err){setError((err instanceof Error?err.message:"UNKNOWN").slice(0,160));}
  finally{setBusy(false);}
 }
 const exists=data&&data.status!=="NOT_REGISTERED";
 const milestones=data?forwardMilestones(data):null;
 const coverage=milestones?.observedCoveragePct??null;
 const pct=milestones?.closedProgressPct??0;
 const flags:Record<PaperForwardStatus,string>={
  NOT_REGISTERED:ru?"НЕ ЗАРЕГИСТРИРОВАН":"NOT REGISTERED",
  OBSERVING:ru?"ЗАПИСЬ НОВОГО ПЕРИОДА":"RECORDING UNSEEN PERIOD",
  WINDOW_FINISHED:ru?"ПЕРИОД ЗАКРЫТ":"WINDOW CLOSED",
  PARAMETER_DRIFT:ru?"ПАРАМЕТРЫ ИЗМЕНЕНЫ":"PARAMETER DRIFT",
  RUN_NOT_ACTIVE:ru?"АГЕНТ НЕАКТИВЕН":"AGENT INACTIVE",
 };
 return <section id="veto-forward-observation-study" className="rounded-[23px] border border-[var(--paper-border)] bg-[var(--paper-panel-deep)] p-5 sm:p-7">
  <div className="flex flex-wrap items-start justify-between gap-4">
   <div className="max-w-2xl">
    <p className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[.16em] text-[color:var(--paper-brand)]"><LockKeyhole size={16}/>VETO / FORWARD STUDY / 09</p>
    <h3 className="mt-3 text-xl font-semibold tracking-tight text-[color:var(--paper-ink)]">{ru?"Зарегистрировать будущий эксперимент":"Lock a future observation window"}</h3>
    <p className="mt-2 text-xs leading-6 text-[color:var(--paper-secondary)]">{ru?
     "Создаём один серверный протокол на выбранный виртуальный эксперимент. Дата регистрации устанавливается сервером, прошлые сделки отсекаются. Правила на момент фиксации сохраняются отдельно от работающего агента.":
     "One server-timestamped record per selected paper agent. No historical trades can count as future observations. A frozen snapshot is stored separately; your running agent is not modified."}</p>
   </div>
   <span className="rounded-xl border border-[var(--paper-border)] bg-[var(--paper-inset)] px-3 py-2 font-mono text-[10px] text-[color:var(--paper-warning)]">
    {loading?"VERIFYING":data?flags[data.status]:"UNVERIFIED"}
   </span>
  </div>
  {exists?<div className="mt-5 space-y-4">
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
     {([
      [ru?"Новых минут":"NEW SERVER MARKS",String(data.observed_marks??0)],
      [ru?"Покрытие":"OBSERVED COVERAGE",coverage===null?"—":coverage.toFixed(1)+"%"],
      [ru?"Закрытий после lock":"POST-LOCK PAIRED CLOSES",String(data.post_lock_paired_closes??0)],
      [ru?"Чистый Paper":"POST-LOCK PAPER NET",sum(data.paired_net_pnl_usd)],
     ] as const).map(([key,value])=><div key={key} className="rounded-xl border border-[var(--paper-border)] bg-[var(--paper-inset)] p-3 sm:p-4">
      <span className="text-[10px] text-[color:var(--paper-secondary)]">{key}</span>
      <strong className="mt-2 block break-words font-mono text-lg text-[color:var(--paper-ink)]">{value}</strong>
     </div>)}
    </div>
    <section className="overflow-hidden rounded-2xl border border-[var(--paper-border)] bg-[var(--paper-panel)] p-4 sm:p-5">
     <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
       <h4 className="text-sm font-semibold text-[color:var(--paper-ink)]">{ru?"Журнал наблюдений по суткам":"14-day source evidence timeline"}</h4>
       <p className="mt-2 max-w-lg text-[11px] leading-5 text-[color:var(--paper-secondary)]">{ru?
        "Каждый столбец — 24 часа от даты фиксации протокола. Серый — уже прошедшие минуты, акцентный — реально записанные сервером снимки. Будущие минуты не засчитываются.":
        "Each bucket is 24 hours since the locked start. Expected elapsed minutes versus actually recorded server minutes. Future time is never counted."}</p>
      </div>
      <span className="rounded-lg border border-[var(--paper-border)] bg-[var(--paper-inset)] px-3 py-2 font-mono text-[10px] text-[color:var(--paper-secondary)]">
       14 × 24H / OBSERVED
      </span>
     </div>
     <div className="mt-5 h-48 min-w-0 sm:h-60">
      <ResponsiveContainer width="100%" height="100%">
       <BarChart data={data.days??[]} margin={{top:5,right:10,bottom:2,left:0}} barGap={1}>
        <CartesianGrid vertical={false} stroke="var(--paper-grid)" strokeDasharray="2 5" opacity={.5}/>
        <XAxis dataKey="day_index" tickFormatter={v=>"D"+(Number(v)+1)}
         tick={{fill:"var(--paper-axis)",fontSize:10}} tickLine={false} axisLine={false}/>
        <YAxis tick={{fill:"var(--paper-axis)",fontSize:10}} tickLine={false}
         axisLine={false} width={43} domain={[0,1440]}/>
        <Tooltip contentStyle={{background:"var(--paper-panel-deep)",border:"1px solid var(--paper-border)",color:"var(--paper-ink)",borderRadius:12}}
         labelFormatter={v=>(ru?"Сутки ":"Day ")+(Number(v)+1)}
         formatter={(v,name)=>[Math.round(Number(v))+" min",String(name)]}/>
        <Legend wrapperStyle={{fontSize:10,color:"var(--paper-ink)"}}/>
        <Bar name={ru?"Прошедшие":"Elapsed"} dataKey="expected_minutes" fill="var(--paper-grid)" radius={[4,4,0,0]} maxBarSize={18} isAnimationActive={false}/>
        <Bar name={ru?"Записано":"Observed"} dataKey="marks" fill="var(--paper-brand)" radius={[4,4,0,0]} maxBarSize={18} isAnimationActive={false}/>
       </BarChart>
      </ResponsiveContainer>
     </div>
     <div className="mt-3 grid grid-cols-3 gap-2">
      {([
       [ru?"Записанных минут":"MARKS",String(data.observed_marks??0)],
       [ru?"Непарные CLOSE":"UNPAIRED",String(data.post_lock_orphan_closes??0)],
       [ru?"Весь журнал":"SOURCE","SERVER"],
      ] as const).map(([label,value])=><div key={label} className="rounded-lg border border-[var(--paper-border)] bg-[var(--paper-inset)] p-3">
       <span className="block text-[10px] text-[color:var(--paper-secondary)]">{label}</span>
       <b className="mt-1 block font-mono text-sm text-[color:var(--paper-ink)]">{value}</b>
      </div>)}
     </div>
    </section>
    <div className="space-y-2">
     <div className="flex items-center justify-between gap-2 font-mono text-xs text-[color:var(--paper-secondary)]">
      <span>{ru?"Цель: 30 закрытий после регистрации":"Milestone: 30 post-lock paired closes"}</span>
      <span>{data.post_lock_paired_closes??0}/{data.required_closes??30}</span>
     </div>
     <div role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} className="h-2 overflow-hidden rounded-full bg-[var(--paper-inset)]">
      <div className="h-full rounded-full bg-[var(--paper-brand)] transition-[width]" style={{width:pct+"%"}}/>
     </div>
    </div>
    <div className="grid grid-cols-1 gap-2 text-[11px] text-[color:var(--paper-secondary)] sm:grid-cols-2">
     <p className="flex items-center gap-2"><CalendarClock size={15}/>{ru?"Начало":"Starts"}: {fmt(data.begins_at)}</p>
     <p className="flex items-center gap-2"><CalendarClock size={15}/>{ru?"Конец":"Ends"}: {fmt(data.expires_at)}</p>
     <p className="flex items-center gap-2"><Activity size={15}/>{ru?"Дней с закрытиями":"Days with closes"}: {data.unique_close_days??0}</p>
     <p className="flex items-center gap-2"><ShieldAlert size={15}/>{ru?"Непарных закрытий":"Unpaired closes"}: {data.post_lock_orphan_closes??0}</p>
    </div>
    <p className="break-all font-mono text-[10px] text-[color:var(--paper-secondary)]">SERVER STUDY ID: {data.study_id}</p>
    {data.ever_parameter_drift===true&&<p role="alert" className="rounded-xl border border-[var(--paper-border)] bg-[var(--paper-inset)] p-3 text-xs text-[color:var(--paper-warning)]">
     {ru?"После фиксации обнаружено изменение параметров или состояния агента. Метка остаётся навсегда, даже если настройки вернули обратно. Это не чистый forward-тест.":
      "A change to agent settings or status was detected after lock. This mark is permanent even if settings are later reverted; the run is no longer a clean forward study."}
     <span className="mt-2 block font-mono text-[10px]">{data.first_parameter_drift_reason??"CURRENT_DRIFT"} · {fmt(data.first_parameter_drift_at??undefined)}</span>
    </p>}
   </div>:<div className="mt-5 rounded-2xl border border-[var(--paper-border)] bg-[var(--paper-inset)] p-4">
    <p className="text-xs leading-6 text-[color:var(--paper-secondary)]">{ru?
     "После фиксации сервер исключит старые сделки, начнёт считать новые минутные наблюдения и сохранит дату начала. Только выбранный аккаунт может создать свою запись.":
     "Once locked, the server ignores pre-lock fills and counts fresh minute observations. Only the authenticated owner can lock their own study."}</p>
    <button type="button" disabled={loading||busy||Boolean(error)||data?.status!=="NOT_REGISTERED"} onClick={()=>void lock()}
     className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--paper-accent-border)] bg-[var(--paper-accent-muted)] px-4 text-xs font-bold text-[color:var(--paper-ink)] disabled:opacity-45">
     <ClipboardCheck size={17}/>{ru?"Зафиксировать протокол на 14 дней":"Lock 14-day paper study"}
    </button>
   </div>}
  <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
   <p className="max-w-2xl text-[10px] leading-5 text-[color:var(--paper-secondary)]">{ru?
    "ВАЖНО: мы теперь постоянно фиксируем изменения параметров и состояния агента после регистрации. Однако изменения самого кода алгоритма, версий исполнения и всех внешних входных данных пока не аттестованы. Это не доказательство прибыли.":
    "OBSERVATION ONLY: changes to tracked agent settings are latched, but runtime code versions, all dependencies and external data are NOT independently attested. No profit guarantee or real trading authority."}</p>
   <button type="button" onClick={()=>void fetchStudy(true)} disabled={loading||busy}
    className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-[var(--paper-border)] bg-[var(--paper-inset)] px-3 text-xs text-[color:var(--paper-secondary)] disabled:opacity-50">
    <RefreshCw size={15}/>{ru?"Обновить":"Refresh"}
   </button>
  </div>
  {error&&<p role="alert" className="mt-3 rounded-xl border border-[var(--paper-border)] bg-[var(--paper-inset)] p-3 text-xs text-[color:var(--paper-warning)]">
   {ru?"Данные не подтверждены сервером: ":"Server study verification failed: "}{error}
  </p>}
 </section>;
}
