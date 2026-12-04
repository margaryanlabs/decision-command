import { useMemo, useState } from "react";
import { Radar, RefreshCw, ShieldAlert, Target } from "lucide-react";
import { Panel, Tag } from "@/components/shared/primitives";
import { useVetoSession } from "@/data/auth/use-veto-session";
import { useFioWorkspace } from "@/data/intelligence/use-fio-workspace";
import { useI18n } from "@/lib/i18n";
import { PRODUCTION_DECISION_SYMBOLS } from "@/domain/instrument-identity";

const targets=[...PRODUCTION_DECISION_SYMBOLS,"MSTR","COIN","MARA","RIOT","CLSK"] as const;
const priorities=["CAPITAL_PRESERVATION","ASYMMETRIC_OPPORTUNITY","REGIME_CHANGE","THESIS_BREAK","UNKNOWN_UNKNOWN"] as const;
const horizons=["1h","4h","24h","7d","30d"] as const;

type Priority=(typeof priorities)[number];
type Horizon=(typeof horizons)[number];

function toneForImpact(value:string|null){
 if(value==="VETO"||value==="EXIT")return "neg" as const;
 if(value==="WAIT"||value==="REDUCE"||value==="LOWER_CONFIDENCE"||value==="RECONSIDER")return "warn" as const;
 return "neutral" as const;
}
function toneForWarning(value:string|null){
 if(value==="EVENT"||value==="PRE_CRISIS")return "neg" as const;
 if(value==="BUILDING_PRESSURE"||value==="ANOMALY")return "warn" as const;
 if(value==="NORMAL")return "pos" as const;
 return "neutral" as const;
}
function statusLabel(value:string,ru:boolean){
 const key=value.toUpperCase();
 if(key==="LIVE") return ru?"Готово":"Ready";
 if(key==="DEGRADED") return ru?"Частично":"Partial";
 if(key==="CONNECTING") return ru?"Подключается":"Connecting";
 return value.replaceAll("_"," ");
}
function toneForOutcome(value:string|null){
 if(value==="USEFUL_EARLY_SIGNAL"||value==="PREVENTED_LOSS"||value==="DECISION_CHANGING")return "pos" as const;
 if(value==="FALSE_ALARM"||value==="MISSED_OPPORTUNITY")return "warn" as const;
 return "neutral" as const;
}

export function FioMissionControl(){
 const{locale}=useI18n(),ru=locale==="ru",{authenticated}=useVetoSession();
 const{rows,status,error,creating,refresh,createMission}=useFioWorkspace();
 const[target,setTarget]=useState<(typeof targets)[number]>("BTC"),[horizon,setHorizon]=useState<Horizon>("24h"),[priority,setPriority]=useState<Priority>("CAPITAL_PRESERVATION");
 const[objective,setObjective]=useState(ru?"Найди то, что рынок недооценивает и что может изменить решение о капитале.":"Find what the market may be underpricing that should change the capital decision.");
 const[thesis,setThesis]=useState(""),[submitError,setSubmitError]=useState<string>();
 const latest=useMemo(()=>rows[0]??null,[rows]);
 async function submit(){
  if(!objective.trim())return;
  setSubmitError(undefined);
  try{await createMission({target,objective,horizon,priority,...(thesis.trim() ? {userThesis:thesis.trim()} : {})})}
  catch(e){setSubmitError(e instanceof Error?e.message:String(e))}
 }
 return <Panel title="Financial Intelligence Officer" subtitle={ru?"Миссия → гипотезы → evidence → red team → decision impact":"Mission → hypotheses → evidence → red team → decision impact"} action={<div className="flex gap-2"><Tag tone={status==="LIVE"?"pos":status==="DEGRADED"?"warn":"neutral"}>FIO · {statusLabel(status,ru)}</Tag><button onClick={()=>void refresh()} className="grid size-7 place-items-center rounded-lg border border-hairline text-muted-foreground transition hover:text-foreground" aria-label="Refresh FIO"><RefreshCw className="size-3.5"/></button></div>} bodyClassName="space-y-5 p-4 md:p-5">
  <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
   <div className="rounded-2xl border border-hairline bg-background/35 p-4">
    <div className="flex items-center gap-2"><Target className="size-4 text-info"/><span className="veto-eyebrow">INTELLIGENCE MISSION</span></div>
    <div className="mt-4 grid gap-3 sm:grid-cols-3">
     <label className="space-y-1.5 text-xs text-muted-foreground"><span>{ru?"Актив / цель":"Asset / target"}</span><select value={target} onChange={e=>setTarget(e.target.value as typeof target)} className="h-10 w-full rounded-xl border border-hairline bg-background px-3 text-sm text-foreground">{targets.map(v=><option key={v}>{v}</option>)}</select></label>
     <label className="space-y-1.5 text-xs text-muted-foreground"><span>{ru?"Горизонт":"Horizon"}</span><select value={horizon} onChange={e=>setHorizon(e.target.value as Horizon)} className="h-10 w-full rounded-xl border border-hairline bg-background px-3 text-sm text-foreground">{horizons.map(v=><option key={v}>{v}</option>)}</select></label>
     <label className="space-y-1.5 text-xs text-muted-foreground"><span>{ru?"Приоритет":"Priority"}</span><select value={priority} onChange={e=>setPriority(e.target.value as Priority)} className="h-10 w-full rounded-xl border border-hairline bg-background px-3 text-xs text-foreground">{priorities.map(v=><option key={v}>{v.replaceAll("_"," ")}</option>)}</select></label>
    </div>
    <label className="mt-3 block space-y-1.5 text-xs text-muted-foreground"><span>{ru?"Задача":"Objective"}</span><textarea value={objective} onChange={e=>setObjective(e.target.value)} rows={3} className="w-full resize-none rounded-xl border border-hairline bg-background p-3 text-sm leading-5 text-foreground outline-none focus:border-info/40"/></label>
    <label className="mt-3 block space-y-1.5 text-xs text-muted-foreground"><span>{ru?"Твоя гипотеза — необязательно":"Your thesis — optional"}</span><input value={thesis} onChange={e=>setThesis(e.target.value)} placeholder={ru?"Напр.: думаю открыть long, найди что заставит отказаться":"e.g. I want to go long; find what should make me walk away"} className="h-10 w-full rounded-xl border border-hairline bg-background px-3 text-sm text-foreground outline-none focus:border-info/40"/></label>
    <div className="mt-4 flex flex-wrap items-center gap-3"><button disabled={!authenticated||creating||!objective.trim()} onClick={()=>void submit()} className="rounded-xl border border-info/25 bg-info/[.08] px-4 py-2.5 text-xs font-semibold text-info transition hover:bg-info/[.14] disabled:cursor-not-allowed disabled:opacity-40">{creating?(ru?"Создание…":"Creating…"):(ru?"Запустить миссию":"Launch mission")}</button><span className="text-[11px] text-muted-foreground">{authenticated?(ru?"FIO не может самостоятельно разрешить ENTER.":"FIO can restrict a decision; it cannot manufacture ENTER permission."):(ru?"Войди в аккаунт, чтобы сохранить приватную миссию.":"Sign in to create a private mission.")}</span></div>
    {(submitError||error)&&<div className="mt-3 rounded-xl border border-warning/20 bg-warning/[.05] p-3 text-xs text-warning">{submitError||error}</div>}
   </div>
   <div className="rounded-2xl border border-info/10 bg-info/[.025] p-4"><div className="flex items-center gap-2"><Radar className="size-4 text-info"/><span className="veto-eyebrow">LATEST MISSION</span></div>{latest?<div className="mt-4 space-y-3"><div><div className="num text-3xl font-semibold">{latest.target}</div><div className="mt-1 text-xs leading-5 text-muted-foreground">{latest.objective}</div></div><div className="flex flex-wrap gap-2"><Tag tone={toneForWarning(latest.warning_state)}>{latest.warning_state??"AWAITING ASSESSMENT"}</Tag><Tag tone={toneForImpact(latest.decision_impact)}>IMPACT {latest.decision_impact??"PENDING"}</Tag>{latest.fail_closed&&<Tag tone="warn">FAIL CLOSED</Tag>}</div>{latest.assessment_id?<><div className="grid grid-cols-2 gap-2"><div className="rounded-xl border border-hairline p-3"><div className="text-[10px] uppercase tracking-wider text-muted-foreground">Coverage</div><div className="num mt-1 text-xl">{Math.round((latest.overall_coverage??0)*100)}%</div></div><div className="rounded-xl border border-hairline p-3"><div className="text-[10px] uppercase tracking-wider text-muted-foreground">Confidence</div><div className="num mt-1 text-xl">{Math.round((latest.confidence??0)*100)}%</div></div></div><div className="rounded-xl border border-hairline p-3"><div className="flex items-center justify-between gap-2"><div className="text-[10px] uppercase tracking-wider text-muted-foreground">Verified track record</div><Tag tone={latest.verified_outcomes>0?"info":"neutral"}>{latest.verified_outcomes} VERIFIED</Tag></div><div className="mt-2 grid grid-cols-3 gap-2 text-center"><div><div className="num text-lg">{latest.useful_outcomes}</div><div className="text-[9px] uppercase tracking-wider text-muted-foreground">Useful</div></div><div><div className="num text-lg">{latest.false_alarms}</div><div className="text-[9px] uppercase tracking-wider text-muted-foreground">False alarm</div></div><div><div className="num text-lg">{latest.unresolved_outcomes}</div><div className="text-[9px] uppercase tracking-wider text-muted-foreground">Unresolved</div></div></div>{latest.latest_outcome_classification?<div className="mt-3 flex flex-wrap items-center gap-2"><Tag tone={toneForOutcome(latest.latest_outcome_classification)}>{latest.latest_outcome_classification.replaceAll("_"," ")}</Tag><span className="text-[10px] text-muted-foreground">{latest.latest_outcome_horizon} · materiality {Math.round((latest.latest_outcome_materiality??0)*100)}%</span></div>:<p className="mt-3 text-[10px] leading-4 text-muted-foreground">{ru?"Первый проверяемый outcome появится после истечения 1h горизонта при наличии ClickHouse history.":"The first verifiable outcome appears after the 1h horizon when ClickHouse history is available."}</p>}</div></>:<div className="rounded-xl border border-hairline p-3 text-xs leading-5 text-muted-foreground">{ru?"Миссия сохранена. Worker ещё не выпустил assessment — никаких чисел не подставляется.":"Mission saved. The worker has not issued an assessment yet; no placeholder confidence is shown."}</div>}</div>:<div className="mt-4 text-xs leading-5 text-muted-foreground">{ru?"Создай первую intelligence mission. До появления реального assessment здесь не будет синтетических выводов.":"Create the first intelligence mission. No synthetic conclusion is shown before a real assessment exists."}</div>}</div>
  </div>
  {latest?.assessment_id&&<div className="grid gap-3 md:grid-cols-2"><div className="rounded-2xl border border-hairline p-4"><div className="flex items-center gap-2"><ShieldAlert className="size-4 text-warning"/><span className="veto-eyebrow">RED TEAM</span></div><p className="mt-3 text-xs leading-5 text-muted-foreground">{latest.red_team_case??(ru?"Независимое противоречие пока не подтверждено.":"No material independent contradiction has been confirmed yet.")}</p></div><div className="rounded-2xl border border-hairline p-4"><div className="veto-eyebrow">KEY UNKNOWNS</div><div className="mt-3 flex flex-wrap gap-2">{latest.key_unknowns.length?latest.key_unknowns.map(v=><Tag key={v} tone="neutral">{v}</Tag>):<span className="text-xs text-muted-foreground">{ru?"Нет опубликованных unknowns.":"No published unknowns."}</span>}</div></div></div>}
 </Panel>
}
