/** V117 / read-only Paper event integrity receipts.
 * An in-database SHA-256 chain is NOT an independently immutable archive.
 */
import {useCallback,useEffect,useRef,useState} from "react";
import {AlertTriangle,CheckCircle2,Database,FileCheck2,LockKeyhole,RefreshCcw,ShieldCheck} from "lucide-react";
import {vetoChartsSupabase} from "@/lib/veto-charts-identity";
import {withPaperReadDeadline} from "@/domain/veto-charts-paper-read-deadline";
import {evaluatePaperProofGate,type PaperProofSummary} from "@/domain/veto-paper-proof-gate";
import "./veto-charts-v117-audit.css";

type AuditStatus={
 schema_version:1;mode:"PAPER_AUDIT_CHAIN_V117";run_id:string;public_observer:boolean;
 recorded_events:number;first_recorded_slot:string|null;last_recorded_slot:string|null;
 chain_head_sha256:string|null;invalid_chain_links:number;source_payload_mismatches:number;
 local_integrity:"NO_V117_EVENTS"|"MISMATCH_DETECTED"|"IN_DATABASE_CHAIN_MATCHES";
 execution_policy_versions:number;evaluator_source_versions:number;
 tagged_events:number;unversioned_events:number;
 historical_events_backfilled:false;external_immutable_archive_verified:false;
 eligible_for_real_trading:false;
};
const api=vetoChartsSupabase();
const nonnegative=(v:unknown):v is number=>typeof v==="number"&&Number.isFinite(v)&&v>=0;
function decode(v:unknown,runId:string,publicObserver:boolean):AuditStatus{
 if(!v||typeof v!=="object")throw Error("INVALID_AUDIT_RESPONSE");
 const x=v as Partial<AuditStatus>;
 if(x.schema_version!==1||x.mode!=="PAPER_AUDIT_CHAIN_V117"||
  x.run_id!==runId||x.public_observer!==publicObserver||
  x.historical_events_backfilled!==false||
  x.external_immutable_archive_verified!==false||
  x.eligible_for_real_trading!==false||
  !["NO_V117_EVENTS","MISMATCH_DETECTED","IN_DATABASE_CHAIN_MATCHES"].includes(x.local_integrity??"")||
  !nonnegative(x.recorded_events)||!nonnegative(x.invalid_chain_links)||
  !nonnegative(x.source_payload_mismatches)||!nonnegative(x.execution_policy_versions)||
  !nonnegative(x.evaluator_source_versions)||!nonnegative(x.tagged_events)||
  !nonnegative(x.unversioned_events)||
  (x.chain_head_sha256!==null&&
   (typeof x.chain_head_sha256!=="string"||!/^[a-f0-9]{64}$/.test(x.chain_head_sha256)))
 )throw Error("INVALID_AUDIT_RESPONSE");
 return x as AuditStatus;
}
const when=(v:string|null)=>v&&Number.isFinite(Date.parse(v))?
 new Date(v).toLocaleString("ru-RU",{day:"2-digit",month:"short",hour:"2-digit",
 minute:"2-digit",timeZone:"UTC"})+" UTC":"—";
export function VetoChartsPaperAudit({runId,publicObserver,evidenceSummary}:{
 runId:string;publicObserver:boolean;evidenceSummary:PaperProofSummary;
}){
 const [status,setStatus]=useState<AuditStatus|null>(null);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const epoch=useRef(0);
 const verifiedOwner=useRef<string|null>(null);
 const load=useCallback(async()=>{
  const request=++epoch.current;setBusy(true);setError("");setStatus(null);
  try{
   if(!api)throw Error("PAPER_SERVER_NOT_CONFIGURED");
   const before=await withPaperReadDeadline(()=>api.auth.getUser(),12000);
   if(request!==epoch.current)return;
   const owner=before.error?null:before.data.user?.id??null;
   if(!owner)throw Error("PAPER_OWNER_UNVERIFIED");
   verifiedOwner.current=owner;
   const result=await withPaperReadDeadline(signal=>api.rpc("veto_chart_paper_audit_status",{p_run_id:runId}).abortSignal(signal),12000);
   if(request!==epoch.current)return;
   if(result.error)throw result.error;
   const after=await withPaperReadDeadline(()=>api.auth.getUser(),12000);
   if(request!==epoch.current)return;
   if(after.error||after.data.user?.id!==owner||verifiedOwner.current!==owner)throw Error("PAPER_OWNER_CHANGED");
   const parsed=decode(result.data,runId,publicObserver);
   setStatus(parsed);
  }catch{
   if(request===epoch.current){verifiedOwner.current=null;setStatus(null);setError("Audit unavailable / Проверка архива недоступна.");}
  }finally{if(request===epoch.current)setBusy(false);}
 },[runId,publicObserver]);
 useEffect(()=>{
  const subscription=api?.auth.onAuthStateChange((event,session)=>{
   if(event==="INITIAL_SESSION")return;
   const incoming=event==="SIGNED_OUT"?null:session?.user.id??null;
   if(verifiedOwner.current!==null&&incoming===verifiedOwner.current)return;
   epoch.current++;verifiedOwner.current=null;
   setStatus(null);setBusy(false);setError("Session changed / Сессия изменилась. Обновите журнал.");
  });
  void load();
  return()=>{epoch.current++;verifiedOwner.current=null;subscription?.data.subscription.unsubscribe();};
 },[load]);
 const combined=evaluatePaperProofGate(evidenceSummary,status);
 const mismatch=status?.local_integrity==="MISMATCH_DETECTED";
 const verified=status?.local_integrity==="IN_DATABASE_CHAIN_MATCHES";
 return <section className="vc117-audit" data-v117-audit>
  <header>
   <div><span><FileCheck2 size={16}/> VETO / PROVENANCE LEDGER</span>
    <h4>Цепочка доказательств V117</h4>
    <p>Хеши будущих Paper-решений и виртуальных исполнений — отдельно от результатов торговли.</p>
   </div>
   <button type="button" disabled={busy} onClick={()=>void load()}>
    <RefreshCcw size={15}/>{busy?"Проверяем…":"Проверить"}</button>
  </header>
  {error&&<p role="alert" className="vc117-error"><AlertTriangle size={17}/>{error}</p>}
  {busy&&!status&&!error&&<p role="status" className="vc117-wait">Проверяем цепочку SHA-256 и исходные записи…</p>}
  <section className="vc119-proof-gate" data-v119-paper-proof-gate data-v119-state={combined.state}>
   <div className="vc119-gate-title"><ShieldCheck size={17}/><div>
     <small>VETO / RESEARCH ADMISSION GATES</small>
     <h5>Проверка полноты Paper-доказательств</h5>
   </div></div>
   <div className="vc119-gate-state" data-state={combined.state}>
     {combined.state==="DESCRIPTIVE_ONLY"?"Данные пригодны лишь для описательного исследования":
      combined.state==="INTEGRITY_BLOCKED"?"Блокировка: противоречие или нарушение целостности":
      combined.state==="SOURCE_DEGRADED"?"Источник устарел — заключение отложено":
      combined.state==="EARLY_SAMPLE"?"Недостаточная выборка — заключение отложено":
      "Недостаточно подтверждённых данных"}
   </div>
   <div className="vc119-gate-list">{combined.gates.map(check=>
     <div key={check.id} data-gate-state={check.state}>
       <span><i aria-hidden="true"/>{check.id.replaceAll("_"," ")}</span>
       <strong>{check.state}</strong>
     </div>)}</div>
   <p>Временные окна, число закрытий, доля рыночных наблюдений и внутренняя цепочка
      проверяются совместно. Даже когда все доступные внутренние проверки пройдены,
      это не независимая аттестация, не подтверждённая прибыльность и не допуск к реальной торговле.</p>
  </section>
  {status&&<>
   <div className="vc117-result" data-integrity={status.local_integrity}>
    {verified?<CheckCircle2 size={20}/>:mismatch?<AlertTriangle size={20}/>:<Database size={20}/>}
    <div><strong>{verified?"Внутренняя цепочка и исходные строки совпадают":
       mismatch?"Обнаружено нарушение целостности":"Новые записи ещё не поступили"}</strong>
     <span>{verified?"Проверка действительна на текущий момент — не является независимой подписью.":
       mismatch?"Не используйте эту историю для оценки стратегии до расследования.":
       "Цепочка создаётся только с момента включения V117, без переписывания старой истории."}</span>
    </div>
   </div>
   <div className="vc117-metrics">
    <div><small>Новые события V117</small><strong>{status.recorded_events}</strong></div>
    <div><small>Версий SQL-политики</small><strong>{status.execution_policy_versions}</strong></div>
    <div><small>Версий анализатора</small><strong>{status.evaluator_source_versions}</strong></div>
    <div><small>Ошибки цепочки / источника</small>
     <strong data-negative={status.invalid_chain_links+status.source_payload_mismatches>0}>
      {status.invalid_chain_links} / {status.source_payload_mismatches}</strong></div>
   </div>
   <div className="vc117-hash"><span>КОНТРОЛЬНАЯ СУММА ПОСЛЕДНЕГО СОБЫТИЯ · SHA-256</span>
    <code>{status.chain_head_sha256??"ПОКА НЕТ ЗАПИСЕЙ"}</code>
    <small>Первое: {when(status.first_recorded_slot)} · Последнее: {when(status.last_recorded_slot)}</small>
    <small>С меткой версии: {status.tagged_events}; без метки: {status.unversioned_events}</small>
   </div>
   <p className="vc117-warning"><LockKeyhole size={16}/>
    <span><strong>Это внутренний проверяемый журнал, а не независимый неизменяемый архив.</strong>
     Владелец базы с повышенными правами может изменить и исходные данные, и цепочку.
     Для независимого аудита нужна регулярная внешняя публикация контрольных сумм.
     Устаревшим записям версии не назначались. Real Trading по-прежнему закрыт.</span></p>
  </>}
 </section>;
}
