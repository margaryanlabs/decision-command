import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, CheckCircle2, ExternalLink, Eye, EyeOff, RefreshCw, ShieldAlert, ShieldCheck } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useI18n } from "@/lib/i18n";
import { RestrictedWorkspaceState } from "@/components/shared/restricted-workspace-state";

export const Route = createFileRoute("/_shell/operator-genesis")({
  head:()=>({meta:[{title:"VETO / GENESIS — Operator Idea Review"}]}),
  component:GenesisOperatorReview,
});

type Status = "received"|"reviewing"|"investigating"|"planned"|"shipped"|"declined";
type Idea = { id:string;kind:string;problem:string;suggestion:string;author_alias:string;status:Status;created_at:string;public_opt_in:boolean;published_at:string|null };
type Change = { status:Status; publish:boolean; note:string };
const STATUS:Status[]=["received","reviewing","investigating","planned","shipped","declined"];

function GenesisOperatorReview(){
  const {locale}=useI18n();
  const ru=locale==="ru";
  const [ideas,setIdeas]=useState<Idea[]>([]);
  const [state,setState]=useState<"loading"|"ready"|"denied"|"unavailable">("loading");
  const [changes,setChanges]=useState<Record<string,Change>>({});
  const [filter,setFilter]=useState<"all"|"received"|"public">("all");
  const [busyId,setBusyId]=useState<string|null>(null);
  const [error,setError]=useState<string|null>(null);
  const [success,setSuccess]=useState<string|null>(null);
  const load=useCallback(async()=>{
    if(!supabase){setState("unavailable");return;}
    setState("loading");
    try{
      const {data,error:loadError}=await supabase.rpc("veto_genesis_operator_queue",{p_limit:100});
      if(loadError){setState(loadError.message.toLowerCase().includes("operator access required")||loadError.code==="42501"?"denied":"unavailable");return;}
      const rows=Array.isArray(data)?data as Idea[]:[];
      setIdeas(rows);
      setChanges(Object.fromEntries(rows.map(v=>[v.id,{status:v.status,publish:!!v.published_at,note:""}])));
      setState("ready");
    }catch{setState("unavailable");}
  },[]);
  useEffect(()=>{void load()},[load]);
  const filtered=useMemo(()=>ideas.filter(item=>filter==="all"||filter==="received"&&item.status==="received"||filter==="public"&&!!item.published_at),[ideas,filter]);
  const published=ideas.filter(x=>!!x.published_at).length;
  const pending=ideas.filter(x=>x.status==="received").length;

  function edit(id:string,part:Partial<Change>){
    setChanges(prev=>({...prev,[id]:{status:prev[id]?.status??"received",publish:prev[id]?.publish??false,note:prev[id]?.note??"",...part}}));
    setError(null);setSuccess(null);
  }
  async function apply(item:Idea){
    const change=changes[item.id];
    if(!change||busyId||!supabase)return;
    if(change.note.trim().length<8||change.note.trim().length>500){setError(ru?"Для каждого решения нужна причина от 8 до 500 символов.":"A review note of 8–500 characters is required.");return;}
    if(change.publish&&!item.public_opt_in){setError(ru?"Нельзя опубликовать без разрешения автора.":"You cannot publish without author consent.");return;}
    setBusyId(item.id);setError(null);setSuccess(null);
    try{
      const {data,error:reviewError}=await supabase.rpc("veto_genesis_operator_review",{p_idea_id:item.id,p_status:change.status,p_publish:change.publish,p_note:change.note.trim()});
      if(reviewError||data!==true){setError(reviewError?.message||(ru?"Решение не подтверждено сервером.":"Server did not confirm the decision."));return;}
      setSuccess(ru?"Решение сохранено и записано в журнал.":"Decision saved and audit-recorded.");
      await load();
    }catch{setError(ru?"Не удалось подтвердить решение.":"Could not verify the review decision.");}
    finally{setBusyId(null);}
  }

  return <div className="mx-auto max-w-[1370px] space-y-6 px-2 pb-14 sm:px-5">
    <div className="rounded-[1.6rem] border border-white/10 bg-[#101216] p-5 sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-3 text-[11px] font-semibold uppercase tracking-[.13em] text-primary">
        <span className="flex items-center gap-2"><ShieldCheck size={15}/> VETO / GENESIS / OPERATOR DESK</span>
        <Link to="/genesis" className="flex items-center gap-2 text-foreground/65 hover:text-foreground"><ArrowLeft size={14}/>{ru?"Публичный Genesis":"Public Genesis"}</Link>
      </div>
      <h1 className="mt-5 max-w-3xl text-3xl font-semibold tracking-[-.055em] sm:text-5xl">{ru?"Идеи, которые достойны проверки.":"Ideas worth a closer look."}</h1>
      <p className="mt-4 max-w-3xl text-sm leading-7 text-muted-foreground">{ru?"Закрытая очередь предложений Genesis. Здесь можно менять статус, фиксировать решение и отдельно разрешать публичное отображение — но только если автор согласился.":"Private Genesis ideas review. Set statuses, record reasons and curate the public gallery only with author permission."}</p>
    </div>
    {state==="loading"&&<section className="rounded-xl border border-white/10 p-7 text-sm text-muted-foreground" role="status">{ru?"Проверяем операторский доступ...":"Verifying operator access..."}</section>}
    {state==="denied"&&<RestrictedWorkspaceState title="Genesis operator access required" message="Access is controlled by existing VETO enterprise operator membership, not frontend roles or a founder purchase."/>}
    {state==="unavailable"&&<RestrictedWorkspaceState title="Genesis operator desk unavailable" message="Could not verify the private idea queue. No local or simulated records are shown."/>}
    {state==="ready"&&<>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {[[ru?"Всего":"All",ideas.length],[ru?"Новые":"New",pending],[ru?"Опубликовано":"Public",published]].map(([label,value])=><div key={label} className="rounded-xl border border-white/10 bg-[#14171b] p-4 sm:p-5"><div className="text-xs text-muted-foreground">{label}</div><div className="mt-2 text-3xl font-semibold tabular-nums">{value}</div></div>)}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          {(["all","received","public"] as const).map(v=><button key={v} type="button" onClick={()=>setFilter(v)} aria-pressed={filter===v} className={"min-h-10 rounded-lg border px-4 text-xs font-semibold "+(filter===v?"border-primary/50 bg-primary/10 text-foreground":"border-white/10 bg-[#14171b] text-muted-foreground")}>{v==="all"?(ru?"Все":"All"):v==="received"?(ru?"Новые":"New"):(ru?"Опубликовано":"Published")}</button>)}
        </div>
        <button type="button" onClick={()=>void load()} className="flex min-h-10 items-center gap-2 rounded-lg border border-white/10 px-4 text-xs"><RefreshCw size={15}/>{ru?"Обновить":"Refresh"}</button>
      </div>
      {error&&<p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200">{error}</p>}
      {success&&<p role="status" className="flex items-center gap-2 rounded-lg border border-green-500/25 bg-green-500/10 p-4 text-sm text-green-100"><CheckCircle2 size={17}/>{success}</p>}
      <div className="grid gap-4">{filtered.map(item=>{
        const current=changes[item.id]??{status:item.status,publish:!!item.published_at,note:""};
        return <article key={item.id} className="rounded-[1.2rem] border border-white/10 bg-[#12151a] p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3"><span className="text-[10px] font-bold tracking-[.14em] text-primary">{item.kind.toUpperCase()}</span><span className="text-xs text-muted-foreground">{new Date(item.created_at).toLocaleDateString(ru?"ru-RU":"en-US")}</span><span className="rounded-md border border-white/10 px-2 py-1 text-[10px] font-semibold uppercase">{item.status}</span></div>
            <span className={"flex items-center gap-2 text-[11px] "+(item.public_opt_in?"text-green-300":"text-muted-foreground")}>{item.public_opt_in?<Eye size={15}/>:<EyeOff size={15}/>} {item.public_opt_in?(ru?"Автор разрешил публикацию":"Author opted in"):(ru?"Без публичного согласия":"No public consent")}</span>
          </div>
          <h2 className="mt-5 text-xl font-semibold leading-snug tracking-[-.035em]">{item.problem}</h2>
          <p className="mt-3 text-sm leading-7 text-muted-foreground">{item.suggestion}</p>
          <p className="mt-3 text-xs text-foreground/55">{item.author_alias}</p>
          <div className="mt-6 grid gap-3 border-t border-white/10 pt-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
            <div className="space-y-3">
              <label className="block text-xs text-foreground/75" htmlFor={"status-"+item.id}>{ru?"Статус":"Status"}</label>
              <select id={"status-"+item.id} value={current.status} onChange={e=>edit(item.id,{status:e.target.value as Status,publish:e.target.value==="received"||e.target.value==="declined"?false:current.publish})} className="min-h-11 w-full rounded-lg border border-white/15 bg-[#0b0d11] px-3 text-sm text-foreground">
                {STATUS.map(v=><option key={v} value={v}>{v}</option>)}
              </select>
              <label className={"flex cursor-pointer items-start gap-3 rounded-lg border border-white/10 p-3 text-xs "+(!item.public_opt_in?"cursor-not-allowed opacity-50":"")}>
                <input type="checkbox" checked={current.publish} disabled={!item.public_opt_in||current.status==="received"||current.status==="declined"} onChange={e=>edit(item.id,{publish:e.target.checked})} className="mt-0.5 accent-primary"/>
                <span>{ru?"Показать в публичном Genesis после моего решения":"Publish to Genesis after my approval"}</span>
              </label>
            </div>
            <div className="space-y-3">
              <label className="block text-xs text-foreground/75" htmlFor={"note-"+item.id}>{ru?"Причина решения (внутренний журнал)":"Review note (internal audit)"}</label>
              <textarea id={"note-"+item.id} rows={3} maxLength={500} value={current.note} onChange={e=>edit(item.id,{note:e.target.value})} placeholder={ru?"Почему мы приняли именно это решение?":"Why is this the correct review decision?"} className="w-full rounded-lg border border-white/15 bg-[#0b0d11] px-3 py-3 text-sm text-foreground"/>
              <button type="button" disabled={!!busyId||current.note.trim().length<8||current.publish&&!item.public_opt_in} onClick={()=>void apply(item)} className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-primary px-5 text-xs font-semibold text-primary-foreground disabled:opacity-40">{busyId===item.id?(ru?"Сохраняем...":"Saving..."):(ru?"Сохранить решение":"Save review")}<ArrowRight size={16}/></button>
            </div>
          </div>
          {item.published_at&&<p className="mt-4 flex items-center gap-2 text-xs text-green-300"><ExternalLink size={14}/>{ru?"Опубликовано после согласия автора":"Published with author consent"}</p>}
        </article>;
      })}</div>
      {filtered.length===0&&<div className="rounded-xl border border-white/10 p-8 text-center text-muted-foreground"><ShieldAlert className="mx-auto mb-3 size-7"/><p>{ru?"В этой очереди пока нет предложений.":"There are no ideas in this view yet."}</p></div>}
      <p className="text-xs leading-6 text-muted-foreground">{ru?"Доступ ограничен существующей таблицей операторов VETO. Каждый статус и решение записываются на сервере. Платный статус Genesis не даёт доступ к этому кабинету.":"Existing VETO enterprise operator membership controls access. Each review decision is audited server-side. A paid Genesis status grants no access here."}</p>
    </>}
  </div>;
}
